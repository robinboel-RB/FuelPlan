package be.fuelplan.watch;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class CorosTransferTest {
    private static final PhonePlan PLAN = new PhonePlan(180,35,30,20,150,true);

    private static JSONObject type(String t) throws org.json.JSONException { return new JSONObject().put("type",t); }

    private static class Fixture implements CorosGateway.Transport {
        int calls;
        JSONObject created;
        boolean loseReply, malformed, missingField;
        String tool = "createScheduledWorkout";

        @Override public CorosGateway.Response post(String url,String content,boolean form,String token,String session)
                throws IOException {
            assertEquals("https://mcpeu.coros.com/mcp",url);
            assertEquals("synthetic",token);
            assertFalse(form);
            try {
                JSONObject input = new JSONObject(content);
                String method = input.getString("method");
                if (!method.equals("initialize")) assertEquals("s1",session);
                JSONObject result = new JSONObject();
                switch (method) {
                    case "initialize":
                        result.put("protocolVersion","2025-06-18"); break;
                    case "notifications/initialized":
                        assertFalse(input.has("id"));
                        return new CorosGateway.Response("",null);
                    case "tools/list":
                        JSONObject step = new JSONObject().put("sectionType",type("integer")).put("targetType",type("integer"))
                            .put("targetValue",type(malformed ? "string" : "integer"));
                        JSONObject fields = new JSONObject().put("courseName",type("string")).put("sportType",type("integer"))
                            .put("courseDescription",type("string")).put("sections",type("array")
                                .put("items",new JSONObject().put("$ref","#/$defs/Section")));
                        JSONObject schema = type("object").put("$defs",new JSONObject().put("Section",type("object").put("properties",step)))
                            .put("properties",new JSONObject().put("course",type("object").put("properties",fields)).put("date",type("string")));
                        if (missingField) schema.put("required",new JSONArray().put("extra"));
                        result.put("tools",new JSONArray().put(new JSONObject().put("name",tool).put("inputSchema",schema)));
                        break;
                    case "tools/call":
                        calls++;
                        created = input.getJSONObject("params");
                        if (loseReply) throw new IOException();
                        result.put("content",new JSONArray().put(new JSONObject().put("type","text").put("text","ok")));
                        break;
                    default: fail(method);
                }
                JSONObject envelope = new JSONObject().put("jsonrpc","2.0").put("id",input.getInt("id")).put("result",result);
                return new CorosGateway.Response("event: message\r\ndata: " + envelope + "\r\n\r\n","s1");
            } catch (org.json.JSONException e) { throw new AssertionError(e); }
        }
    }

    @Test public void calendarAndLibraryOnlySendTheSelectedWorkout() throws Exception {
        for (boolean calendar : new boolean[]{true,false}) {
            Fixture f = new Fixture();
            if (!calendar) f.tool = "createSingleWorkout";
            LocalDate day = LocalDate.now().plusDays(2);
            new CorosGateway(0,f).send("synthetic",PLAN,calendar ? day : null,() -> true);
            assertEquals(1,f.calls);
            assertEquals(f.tool,f.created.getString("name"));
            JSONObject args = f.created.getJSONObject("arguments");
            assertEquals(calendar ? 2 : 1,args.length());
            if (calendar) assertEquals(day.format(DateTimeFormatter.BASIC_ISO_DATE),args.getString("date"));
            JSONObject course = args.getJSONObject("course");
            assertEquals(4,course.length());
            assertEquals(2,course.getInt("sportType"));
            JSONArray sections = course.getJSONArray("sections");
            assertEquals(PLAN.total()+1,sections.length());
            int sum = 0;
            for (int i=0;i<sections.length();i++) {
                JSONObject step = sections.getJSONObject(i);
                assertEquals(3,step.length());
                assertEquals(2,step.getInt("targetType"));
                assertEquals(2,step.getInt("sectionType"));
                sum += step.getInt("targetValue");
                assertEquals(new int[]{20,30,40,60,80,90,100,120,140,150,160,180}[i]*60,sum);
            }
        }
    }

    @Test public void noUnsafeWritesOrAutomaticRetries() throws Exception {
        Fixture f = new Fixture();
        CorosGateway g = new CorosGateway(0,f);
        LocalDate now = LocalDate.now();
        assertThrows(IllegalArgumentException.class,() -> CorosGateway.course(new PhonePlan(180,17,30,20,150,true)));
        assertThrows(IllegalArgumentException.class,() -> g.send("synthetic",PLAN,now.plusDays(91),() -> true));
        assertThrows(IOException.class,() -> g.send("synthetic",PLAN,now,() -> false));
        f.malformed = true;
        assertThrows(CorosGateway.Unsupported.class,() -> g.send("synthetic",PLAN,now,() -> true));
        assertEquals(0,f.calls);
        f.malformed = false;
        f.missingField = true;
        assertThrows(CorosGateway.Unsupported.class,() -> g.send("synthetic",PLAN,now,() -> true));
        assertEquals(0,f.calls);
        f.missingField = false;
        f.loseReply = true;
        assertThrows(CorosGateway.UnknownResult.class,() -> g.send("synthetic",PLAN,now,() -> true));
        assertEquals(1,f.calls);
    }

    @Test public void loginBindsTheCallbackAndRefreshRotatesCredentials() throws Exception {
        String good = "GET /callback?code=abc&state=s HTTP/1.1\r\nHost: 127.0.0.1:43123\r\n\r\n";
        assertEquals("abc",CorosLogin.callback(good,"s"));
        assertNull(CorosLogin.callback(good,"other"));
        assertNull(CorosLogin.callback(good.replace("abc","abc&code=def"),"s"));
        assertNull(CorosLogin.callback(good.replace("127.0.0.1","invalid.test"),"s"));
        CorosGateway g = new CorosGateway(1,(url,body,form,token,session) -> {
            assertEquals("https://mcpus.coros.com/oauth2/token",url);
            assertTrue(form);
            assertTrue(body.contains("grant_type=refresh_token"));
            assertTrue(body.contains("refresh_token=old%26x"));
            assertNull(token);
            return new CorosGateway.Response("{\"access_token\":\"new\",\"refresh_token\":\"rotated\"}",null);
        });
        assertEquals("S256",g.authorize("client","challenge","s").getQueryParameter("code_challenge_method"));
        assertEquals("rotated",g.token("client","old&x",null).getString("refresh"));
    }
}
