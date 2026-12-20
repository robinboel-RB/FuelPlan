package be.fuelplan.watch;

import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import javax.net.ssl.HttpsURLConnection;

/** One authenticated workout write, never a generic tool or URL supplied by a link. */
final class CorosGateway {
    static final String[] REGIONS = {"Europa", "Verenigde Staten", "China"};
    private static final String[] HOSTS = {"mcpeu.coros.com","mcpus.coros.com","mcpcn.coros.com"};
    static final String CALLBACK = "http://127.0.0.1:43123/callback";
    private static final String SCOPE = "openid offline_access mcp.tools";
    private static final String PROTOCOL = "2025-06-18";
    private final String origin;
    final int region;
    private String session;
    private final Transport transport;
    private int sequence;

    static final class LoginRequired extends IOException { }
    static final class Unsupported extends IOException { }
    static final class UnknownResult extends IOException { }
    interface Transport {
        Response post(String url, String content, boolean form, String token, String session) throws IOException;
    }
    static final class Response {
        final String body, session;
        Response(String body, String session) { this.body = body; this.session = session; }
    }

    CorosGateway(int region) { this(region, CorosGateway::request); }
    CorosGateway(int region, Transport transport) {
        if (region < 0 || region >= HOSTS.length) throw new IllegalArgumentException();
        this.region = region;
        this.origin = "https://" + HOSTS[region];
        this.transport = transport;
    }

    private static Response request(String url, String body, boolean form, String token, String session) throws IOException {
        HttpsURLConnection http = (HttpsURLConnection) new URL(url).openConnection();
        try {
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            http.setConnectTimeout(12000);
            http.setReadTimeout(18000);
            http.setRequestMethod("POST");
            http.setDoOutput(true);
            http.setRequestProperty("Content-Type", form ? "application/x-www-form-urlencoded" : "application/json");
            http.setRequestProperty("Accept", token == null ? "application/json" : "application/json, text/event-stream");
            if (token != null) {
                http.setRequestProperty("Authorization", "Bearer " + token);
                http.setRequestProperty("MCP-Protocol-Version", PROTOCOL);
                if (session != null) http.setRequestProperty("Mcp-Session-Id", session);
            }
            byte[] data = body.getBytes(StandardCharsets.UTF_8);
            // Do not buffer and replay a write following a redirect or auth challenge.
            http.setFixedLengthStreamingMode(data.length);
            try (OutputStream out = http.getOutputStream()) { out.write(data); }
            int status = http.getResponseCode();
            if (status == 401 || (form && status == 400)) throw new LoginRequired();
            if (status < 200 || status >= 300) throw new IOException();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = http.getInputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (n == 0) continue;
                    if (out.size() + n > 1024 * 1024) throw new IOException();
                    out.write(buffer,0,n);
                    int size = out.size();
                    if (http.getContentType() != null && http.getContentType().startsWith("text/event-stream")
                            && size > 1 && (buffer[n-1] == '\n')) {
                        String events = out.toString("UTF-8").replace("\r","");
                        if (events.contains("data:") && events.endsWith("\n\n") && events.contains("\"jsonrpc\"")) break;
                    }
                }
            }
            return new Response(out.toString("UTF-8"),http.getHeaderField("Mcp-Session-Id"));
        } finally { http.disconnect(); }
    }

    String register() throws Exception {
        JSONObject body = new JSONObject().put("client_name","FuelPlan Android")
            .put("redirect_uris",new JSONArray().put(CALLBACK))
            .put("grant_types",new JSONArray().put("authorization_code").put("refresh_token"))
            .put("response_types",new JSONArray().put("code")).put("scope",SCOPE)
            .put("token_endpoint_auth_method","none");
        String id = new JSONObject(transport.post(origin + "/connect/register",body.toString(),false,null,null).body)
            .getString("client_id");
        if (id.isEmpty() || id.length() > 256 || "null".equals(id)) throw new IOException();
        return id;
    }

    Uri authorize(String client, String challenge, String state) {
        return Uri.parse(origin + "/oauth2/authorize").buildUpon()
            .appendQueryParameter("response_type","code").appendQueryParameter("client_id",client)
            .appendQueryParameter("redirect_uri",CALLBACK).appendQueryParameter("scope",SCOPE)
            .appendQueryParameter("code_challenge",challenge).appendQueryParameter("code_challenge_method","S256")
            .appendQueryParameter("resource",origin + "/mcp").appendQueryParameter("state",state).build();
    }

    JSONObject token(String client, String grant, String verifier) throws Exception {
        boolean refresh = verifier == null;
        Uri.Builder form = new Uri.Builder().appendQueryParameter("client_id",client)
            .appendQueryParameter("grant_type",refresh ? "refresh_token" : "authorization_code");
        if (refresh) form.appendQueryParameter("refresh_token",grant);
        else form.appendQueryParameter("code",grant).appendQueryParameter("code_verifier",verifier)
            .appendQueryParameter("redirect_uri",CALLBACK);
        String payload = form.build().getEncodedQuery();
        JSONObject result = new JSONObject(transport.post(origin + "/oauth2/token",payload,true,null,null).body);
        String access = result.getString("access_token");
        String next = result.optString("refresh_token",refresh ? grant : "");
        if (!access.matches("[!-~]{1,16384}") || "null".equals(access) ||
                next.isEmpty() || "null".equals(next)) throw new LoginRequired();
        long ttl = Math.max(0,Math.min(2592000L,result.optLong("expires_in",3600)));
        return new JSONObject().put("access",access).put("refresh",next).put("client",client)
            .put("region",region).put("expires",System.currentTimeMillis() + ttl * 1000L);
    }

    static JSONObject course(PhonePlan plan) throws Exception {
        if (plan.total() == 0) throw new IllegalArgumentException();
        WatchSchedule schedule = new WatchSchedule(plan);
        JSONArray sections = new JSONArray();
        for (int minutes : schedule.stages) sections.put(new JSONObject().put("sectionType",2)
                .put("targetType",2).put("targetValue",minutes * 60));
        String text = (plan.count() > 0 ? "Om de " + plan.interval + " min 30 g koolhydraten. " : "") +
            (plan.drinks() > 0 ? "Om de " + plan.drink + " min " +
                (plan.ml > 0 ? plan.ml + " ml bij dorst. " : "je dorst controleren. ") : "");
        return new JSONObject().put("sportType",plan.cycling ? 2 : 1)
            .put("courseName",schedule.title() +
                (plan.count() > 0 ? " · eten om de " + plan.interval + " min" : "") +
                (plan.drinks() > 0 ? " · drinken om de " + plan.drink + " min" : ""))
            .put("courseDescription",text + "Alleen vóór de finish. Haal niets in. Laat Nutrition Alert uit.")
            .put("sections",sections);
    }

    private JSONObject rpc(String token,String method,JSONObject params) throws Exception {
        int id = ++sequence;
        boolean notice = method.startsWith("notifications/");
        JSONObject message = new JSONObject().put("jsonrpc","2.0").put("method",method).put("params",params);
        if (!notice) message.put("id",id);
        Response response = transport.post(origin + "/mcp",message.toString(),false,token,session);
        if (notice) return new JSONObject();
        if (method.equals("initialize")) session = response.session;
        String raw = response.body.trim();
        for (String event : raw.replace("\r","").split("\n\n")) {
            StringBuilder data = new StringBuilder();
            if (raw.startsWith("{")) data.append(raw);
            else for (String line : event.split("\n")) {
                if (line.startsWith("data:")) data.append(line.substring(5).trim()).append('\n');
            }
            if (data.length() == 0) continue;
            JSONObject item = new JSONObject(data.toString());
            if (!"2.0".equals(item.optString("jsonrpc")) || item.optInt("id",-1) != id) continue;
            JSONObject r = item.optJSONObject("result");
            if (item.has("error") || r == null || r.optBoolean("isError")) throw new IOException();
            return r;
        }
        throw new IOException();
    }

    private static boolean requiredKnown(JSONObject schema,String... names) throws Exception {
        if (!schema.has("required")) return true;
        JSONArray required = schema.getJSONArray("required");
        java.util.List<String> allowed = java.util.Arrays.asList(names);
        for (int i = 0; i < required.length(); i++)
            if (!allowed.contains(required.getString(i))) return false;
        return true;
    }

    private static boolean accepts(JSONObject schema, boolean calendar, int count) {
        try {
            JSONObject props = schema.getJSONObject("properties");
            if (calendar && !"string".equals(props.getJSONObject("date").getString("type"))) return false;
            JSONObject course = props.getJSONObject("course");
            JSONObject fields = course.getJSONObject("properties");
            JSONObject list = fields.getJSONObject("sections");
            JSONObject step = list.getJSONObject("items");
            if (step.has("$ref")) {
                String ref = step.getString("$ref");
                if (!ref.equals("#/$defs/Section") && !ref.equals("#/properties/course/$defs/Section")) return false;
                step = (schema.has("$defs") ? schema : course).getJSONObject("$defs").getJSONObject("Section");
            }
            if (!(calendar ? requiredKnown(schema,"course","date") : requiredKnown(schema,"course")) ||
                    !requiredKnown(course,"sportType","courseName","courseDescription","sections") ||
                    !requiredKnown(step,"sectionType","targetType","targetValue")) return false;
            JSONObject types = step.getJSONObject("properties");
            for (String key : new String[]{"sectionType","targetType","targetValue"})
                if (!"integer".equals(types.getJSONObject(key).getString("type"))) return false;
            return "integer".equals(fields.getJSONObject("sportType").getString("type")) &&
                "string".equals(fields.getJSONObject("courseName").getString("type")) &&
                "string".equals(fields.getJSONObject("courseDescription").getString("type")) &&
                "array".equals(list.getString("type")) && count <= list.optInt("maxItems",Integer.MAX_VALUE);
        } catch (Exception e) { return false; }
    }

    interface Gate { boolean begin(); }
    void send(String token,PhonePlan plan,LocalDate day,Gate gate) throws Exception {
        if (day != null && (day.isBefore(LocalDate.now()) || day.isAfter(LocalDate.now().plusDays(90))))
            throw new IllegalArgumentException();
        JSONObject args = new JSONObject().put("course",course(plan));
        String tool = day == null ? "createSingleWorkout" : "createScheduledWorkout";
        if (day != null) args.put("date",day.format(DateTimeFormatter.BASIC_ISO_DATE));
        JSONObject init = rpc(token,"initialize",new JSONObject().put("protocolVersion",PROTOCOL)
            .put("capabilities",new JSONObject()).put("clientInfo",new JSONObject().put("name","FuelPlan Android")
            .put("version","0.8.0")));
        if (!PROTOCOL.equals(init.optString("protocolVersion"))) throw new Unsupported();
        rpc(token,"notifications/initialized",new JSONObject());
        String cursor = null;
        for (int page = 0; page < 10; page++) {
            JSONObject result = rpc(token,"tools/list",new JSONObject().put("cursor",cursor));
            JSONArray tools = result.getJSONArray("tools");
            for (int i = 0; i < tools.length(); i++) {
                JSONObject entry = tools.getJSONObject(i);
                if (!tool.equals(entry.optString("name"))) continue;
                if (!accepts(entry.getJSONObject("inputSchema"),day != null,plan.total()+1)) throw new Unsupported();
                if (!gate.begin()) throw new IOException();
                // Do not retry a create, even if the response is lost.
                try {
                    JSONObject reply = rpc(token,"tools/call",new JSONObject().put("name",tool).put("arguments",args));
                    if (reply.getJSONArray("content").length() == 0) throw new IOException();
                    return;
                } catch (Exception uncertain) { throw new UnknownResult(); }
            }
            cursor = result.optString("nextCursor","");
            if (cursor.isEmpty()) break;
        }
        throw new Unsupported();
    }
}
