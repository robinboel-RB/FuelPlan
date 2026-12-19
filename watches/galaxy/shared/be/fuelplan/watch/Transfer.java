package be.fuelplan.watch;

import java.nio.ByteBuffer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only two user values. Never accept a command, profile or reminder mode from a link. */
final class Transfer {
    static final String CAPABILITY = "fuelplan_timer_v1";
    static final String PATH = "/fuelplan/timer/v1";
    static final byte RECEIVED = 1, UNAVAILABLE = 2;
    static final long WINDOW_MS = 60_000;
    private static final Pattern LINK = Pattern.compile(
        "fuelplan://plan/v1[?]duration=([1-9][0-9]{1,2})&interval=(0|30|60)");

    final int duration, interval;

    private Transfer(int duration, int interval) {
        this.duration = duration;
        this.interval = interval;
    }

    private static Transfer validate(int minutes, int step) {
        if (minutes < 15 || minutes > 720) return null;
        if (step != 0 && (minutes <= 75 || (step != 30 && step != 60))) return null;
        return new Transfer(minutes, step);
    }

    static Transfer parse(String link) {
        if (link == null || link.length() > 64) return null;
        Matcher m = LINK.matcher(link);
        if (!m.matches()) return null;
        return validate(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)));
    }

    String summary() {
        return duration + " min · " + (interval == 0 ? "seintjes uit" : "30 g om de " + interval + " min");
    }

    byte[] encode(long utc) {
        return ByteBuffer.allocate(16).putLong(utc).putInt(duration).putInt(interval).array();
    }

    static Transfer decode(byte[] bytes, long utc) {
        if (bytes == null || bytes.length != 16) return null;
        ByteBuffer data = ByteBuffer.wrap(bytes);
        long sent = data.getLong();
        if (sent < utc - 15_000 || sent > utc + 5_000) return null;
        return validate(data.getInt(), data.getInt());
    }

    // All events on the watch UI thread. Closing or leaving the screen discards the offer.
    static final class Window {
        private long until;
        private long lastReceived = -1;
        private Transfer pending;

        void open(long now) {
            pending = null;
            until = now + WINDOW_MS;
        }

        void close() {
            pending = null;
            until = 0;
        }

        boolean openAt(long now) { return now < until; }
        Transfer preview() { return pending; }

        boolean offer(String path, byte[] bytes, long utc, long now, boolean idle) {
            if (!idle || !openAt(now) || pending != null || !PATH.equals(path)) return false;
            Transfer proposal = decode(bytes, utc);
            if (proposal == null) return false;
            long sent = ByteBuffer.wrap(bytes).getLong();
            if (sent <= lastReceived) return false;
            lastReceived = sent;
            pending = proposal;
            until = now + WINDOW_MS;
            return true;
        }

        Transfer accept(long now, boolean idle) {
            Transfer result = idle && openAt(now) ? pending : null;
            close();
            return result;
        }
    }
}
