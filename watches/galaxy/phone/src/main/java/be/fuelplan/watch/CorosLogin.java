package be.fuelplan.watch;

import android.net.Uri;
import android.os.SystemClock;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/** OAuth public client with PKCE. The loopback port exists only while linking. */
final class CorosLogin implements Closeable {
    private final ServerSocket server;
    private final String state = random();
    final String verifier = random();

    CorosLogin() throws IOException {
        server = new ServerSocket();
        try {
            server.setReuseAddress(false);
            server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"),43123));
            server.setSoTimeout(1000);
        } catch (IOException e) { close(); throw e; }
    }

    private static String random() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    Uri url(CorosGateway gateway,String client) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
        return gateway.authorize(client,Base64.getUrlEncoder().withoutPadding().encodeToString(digest),state);
    }

    static String callback(String request,String state) {
        String[] lines = request.split("\r\n");
        String[] first = lines[0].split(" ");
        if (first.length != 3 || !"GET".equals(first[0]) || !first[1].startsWith("/callback?") ||
                first[1].contains("#")) return null;
        int hosts = 0;
        for (String line : lines) if (line.regionMatches(true,0,"Host:",0,5)) {
            if (!"127.0.0.1:43123".equals(line.substring(5).trim())) return null;
            hosts++;
        }
        Uri uri = Uri.parse("http://127.0.0.1:43123" + first[1]);
        if (hosts != 1 || uri.getQueryParameters("state").size() != 1 ||
                !state.equals(uri.getQueryParameter("state"))) return null;
        if (uri.getQueryParameter("error") != null) return "";
        if (uri.getQueryParameters("code").size() != 1) return null;
        return uri.getQueryParameter("code");
    }

    String awaitCode() throws IOException {
        long end = SystemClock.elapsedRealtime() + 180000;
        while (!server.isClosed() && SystemClock.elapsedRealtime() < end) {
            try (Socket peer = server.accept()) {
                peer.setSoTimeout(1400);
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                int tail = 0;
                long deadline = SystemClock.elapsedRealtime() + 2500;
                while (b.size() < 8192 && SystemClock.elapsedRealtime() < deadline) {
                    int value = peer.getInputStream().read();
                    if (value < 0) break;
                    b.write(value);
                    tail = tail << 8 | value;
                    if (tail == 0x0d0a0d0a) break;
                }
                if (tail != 0x0d0a0d0a) continue;
                String code = callback(b.toString("US-ASCII"),state);
                String response = "HTTP/1.1 " + (code == null ? "400 Bad Request" : "200 OK") +
                    "\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\n" +
                    "Referrer-Policy: no-referrer\r\nConnection: close\r\n\r\n" +
                    "Sluit dit venster en keer terug naar FuelPlan om de koppeling te controleren.";
                peer.getOutputStream().write(response.getBytes(StandardCharsets.UTF_8));
                if (code != null && !code.isEmpty()) return code;
                if (code != null) break;
            } catch (SocketTimeoutException ignored) { /* enforce the absolute deadline */ }
        }
        throw new IOException();
    }

    @Override public void close() {
        try { server.close(); } catch (IOException ignored) { }
    }
}
