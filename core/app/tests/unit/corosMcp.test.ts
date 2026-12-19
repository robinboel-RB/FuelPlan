import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { Encoder, Profile, type FileIdMesg, type SessionMesg } from "@garmin/fitsdk";
import { GET, POST } from "@/app/api/coros/route";
import { beginCoros, finishCoros } from "@/integrations/watch/corosMcp";

vi.mock("@/lib/push/rateLimit", () => ({ checkPushRateLimit: async () => ({ ok: true }) }));
const host = "https://app-phi-flame-83.vercel.app";
const callback = host + "/api/coros";
const gateway = "https://mcpeu.coros.com";
const now = new Date("2025-02-25T13:05:00Z");
const asJson = (x: unknown) => Response.json(x);
const request = (query: string, method = "POST", cookie = "", origin = host) =>
  new NextRequest(callback + query, { method, headers: { origin, cookie } });

function sample() {
  const encoder = new Encoder();
  const file: FileIdMesg = { type: "activity", manufacturer: "coros", product: 1, timeCreated: now };
  const session: SessionMesg = {
    startTime: now, totalTimerTime: 3599.8, sport: "running", totalDistance: 9000, avgHeartRate: 157
  };
  encoder.onMesg(Profile.MesgNum.FILE_ID, file);
  encoder.onMesg(Profile.MesgNum.SESSION, session);
  return Buffer.from(encoder.close()).toString("base64");
}

function provider(content: unknown[]) {
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    if (url === gateway + "/connect/register") return asJson({ client_id: "example" });
    if (url === gateway + "/oauth2/token") return asJson({ access_token: "mock-access", refresh_token: "mock-refresh" });
    expect(url).toBe(gateway + "/mcp");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer mock-access");
    const body = JSON.parse(String(init.body));
    if (body.method === "initialize") return Response.json({
      jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-06-18" }
    }, { headers: { "Mcp-Session-Id": "my-session" } });
    expect(headers.get("Mcp-Session-Id")).toBe("my-session");
    if (body.method === "notifications/initialized") return new Response(null, {status: 202});
    expect(body.method).toBe("tools/call");
    expect(body.params).toEqual({
      name: "downloadActivityFitFiles", arguments: { startDate: "20250225", endDate: "20250225", limit: 1 }
    });
    const data = JSON.stringify({ jsonrpc: "2.0", id: 2, result: { content } });
    return new Response("event: message\r\ndata: " + data + "\r\n\r\n", { headers: { "content-type": "text/event-stream" } });
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe("one-off COROS import", () => {
  it("reuses public regional registrations without contacting COROS before consent", async () => {
    const calls = provider([]);
    const ids = new Set<string>();
    for (const region of ["eu", "us", "cn"]) {
      const first = await beginCoros(callback, "20250225", region);
      const next = await beginCoros(callback, "20250225", region);
      const url = new URL(first.authorize);
      expect(url.origin).toBe("https://mcp" + region + ".coros.com");
      expect(url.searchParams.get("redirect_uri")).toBe(callback);
      expect(url.searchParams.get("client_id")).toBe(first.flow.client);
      expect(first.flow.client).toBe(next.flow.client);
      expect(first.flow.state).not.toBe(next.flow.state);
      expect(first.flow.verifier).not.toBe(next.flow.verifier);
      ids.add(first.flow.client);
    }
    expect(ids.size).toBe(3);
    expect(calls).not.toHaveBeenCalled();
    const preview = await beginCoros("https://preview.example/api/coros", "20250225", "eu");
    expect(calls).toHaveBeenCalledTimes(1);
    expect(ids.has(preview.flow.client)).toBe(false);
    expect(ids.has((await beginCoros(callback, "20250225", "eu")).flow.client)).toBe(true);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("exchanges PKCE, obtains one FIT, limits the preview and discards all credentials", async () => {
    const fetches = provider([{ type: "resource", resource: { blob: sample() } }]);
    const start = await POST(request("?day=2025-02-25"));
    expect(start.status).toBe(200);
    const auth = new URL((await start.json()).authorize);
    expect(auth.origin + auth.pathname).toBe(gateway + "/oauth2/authorize");
    expect(auth.searchParams.get("redirect_uri")).toBe(callback);
    expect(auth.searchParams.get("scope")).not.toContain("offline_access");
    const pending = start.cookies.get("__Host-fpCorosFlow")!;
    expect(pending).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", maxAge: 600 });
    const { state, verifier } = JSON.parse(pending.value);
    expect(auth.searchParams.get("state")).toBe(state);
    expect(auth.searchParams.get("code_challenge")).toBe(createHash("sha256").update(verifier).digest("base64url"));
    const back = await GET(request("?code=code123&state=" + state, "GET", start.cookies.toString()));
    expect(back.status).toBe(303);
    expect(back.headers.get("location")).toBe(host + "/?coros=review#history");
    expect(back.headers.get("cache-control")).toContain("no-store");
    expect(back.headers.get("set-cookie")).not.toMatch(/mock-|code123|heartRate|blob/);
    const body = fetches.mock.calls.find(([url]) => url.endsWith("/token"))![1].body as URLSearchParams;
    expect(body.get("code_verifier")).toBe(verifier);
    const preview = await POST(request("?review=1", "POST", back.cookies.toString()));
    expect(await preview.json()).toEqual({ sport:"Running", durationSeconds:3600, startMs:now.getTime(), distanceMeters:9000 });
    expect(preview.cookies.get("__Host-fpCorosSummary")?.maxAge).toBe(0);
  });

  it("does not call COROS for foreign requests, bad dates, expired state, cancellation or missing cookie", async () => {
    const calls = provider([]);
    expect((await POST(request("?day=2025-02-25", "POST", "", "https://example.org"))).status).toBe(403);
    expect((await POST(request("?day=2025-02-30"))).status).toBe(400);
    expect((await POST(request("?day=2025-02-25&region=evil.test"))).status).toBe(400);
    expect((await POST(request("?review=1"))).status).toBe(410);
    const state = "a".repeat(43);
    const cookie = (expires: number) => "__Host-fpCorosFlow=" + encodeURIComponent(JSON.stringify({
      state, region:"eu", verifier:"b".repeat(43), day:"20250225", client:"abc", expires
    }));
    for (const [q, value, reason] of [
      ["?state=" + state + "&code=bad", cookie(123), "failed"],
      ["?state=" + state + "&error=access_denied", cookie(Date.now()+60000), "cancel"],
      ["?state=" + state + "&code=x&iss=https://example.org", cookie(Date.now()+60000), "failed"],
      ["?state=bad&code=x", cookie(Date.now()+60000), "failed"],
      ["?state=" + state + "&code=x", "", "failed"]
    ]) {
      const result = await GET(request(q, "GET", value));
      expect(result.headers.get("location")).toBe(host + "/?coros=" + reason + "#history");
    }
    expect(calls).not.toHaveBeenCalled();
  });

  it("never follows arbitrary download links or accepts empty or ambiguous files", async () => {
    const resource = { type: "resource", resource: { blob: sample() } };
    for (const content of [[], [resource, resource], [{ type: "text", text: "https://example.org/test.fit" }],
      [{ type: "resource", resource: { blob: "abcd" } }]]) {
      const calls = provider(content);
      await expect(finishCoros(callback, { state:"", region:"eu", verifier:"", client:"", expires:0, day:"20250225" }, "mock")).rejects.toThrow();
      expect(calls).toHaveBeenCalledTimes(4);
    }
  });
});
