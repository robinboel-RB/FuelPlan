import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/coros/route";
import { corosCourse, type WorkoutPlan } from "@/integrations/watch/corosWorkout";

const used = new Set<string>();
vi.mock("@/lib/push/rateLimit", () => ({
  checkPushRateLimit: async (key: string, limit: number) => {
    if (limit !== 1) return { ok: true };
    if (used.has(key)) return { ok: false };
    used.add(key);
    return { ok: true };
  }
}));

const origin = "https://app-phi-flame-83.vercel.app";
const route = origin + "/api/coros";
const host = "https://mcpeu.coros.com";
const draft: WorkoutPlan = { duration: 180, interval: 30, drinkInterval: 20, drinkMl: 150, sport: "cycling" };
const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const post = (action: string, body: object, cookie = "", from = origin) => POST(new NextRequest(route + "?workout=" + action, {
  method: "POST", headers: { origin: from, cookie, "content-type": "application/json" }, body: JSON.stringify(body)
}));

// Only the subset we consume. Never contact an athlete's account in tests.
function provider(mode: "ok" | "paged" | "timeout" | "missing" | "drift" | "error" = "ok") {
  const integer = { type: "integer" };
  const string = { type: "string" };
  const section = { type: "object", properties: {
    sectionType: integer, targetType: integer, targetValue: mode === "drift" ? string : integer,
    intervalGroup: { type: "boolean" }, repeats: integer, sets: { type: "array" }
  }};
  const course = { type: "object", properties: {
    sportType: integer, courseName: string, courseDescription: string,
    sections: { type: "array", items: { $ref: "#/$defs/Section" } }
  }};
  const tools = mode === "missing" ? [] : [
    { name: "createScheduledWorkout", inputSchema: { properties: { date: string, course }, $defs: { Section: section } } },
    { name: "createSingleWorkout", inputSchema: { properties: { course: { ...course, $defs: { Section: section } } } } }
  ];
  const writes: object[] = [];
  const mock = vi.fn(async (url: string, options: RequestInit) => {
    expect(options.redirect).toBe("error");
    if (url === host + "/oauth2/token") return Response.json({ access_token: "mock-token" });
    expect(url).toBe(host + "/mcp");
    expect(new Headers(options.headers).get("authorization")).toBe("Bearer mock-token");
    const { id, method, params } = JSON.parse(String(options.body));
    const result = (data: object) => Response.json({ jsonrpc: "2.0", id, result: data });
    if (method === "initialize") return result({ protocolVersion: "2025-06-18" });
    if (method === "notifications/initialized") return new Response(null, { status: 202 });
    if (method === "tools/list") {
      if (mode === "paged" && !params.cursor) return result({ tools: [], nextCursor: "second" });
      if (mode === "paged") expect(params.cursor).toBe("second");
      return result({ tools });
    }
    expect(method).toBe("tools/call");
    writes.push(params);
    if (mode === "timeout") throw Error("connection lost after write");
    return result({ content: [{ type: "text", text: "private provider message" }], isError: mode === "error" });
  });
  vi.stubGlobal("fetch", mock);
  return { mock, writes };
}

async function authorize() {
  const start = await post("begin", draft);
  expect(start.status).toBe(200);
  const url = new URL((await start.json()).authorize);
  expect(url.origin).toBe(host);
  const ticket = url.searchParams.get("state")!;
  const back = await GET(new NextRequest(route + "?code=mock-code&state=" + ticket, {
    headers: { cookie: start.cookies.toString() }
  }));
  expect(back.headers.get("location")).toBe(origin + "/?start=watch&corosWorkout=review#log");
  expect(back.cookies.get("__Host-fpCorosWorkout")).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict", maxAge: 120 });
  expect(back.cookies.get("__Host-fpCorosFlow")?.maxAge).toBe(0);
  return { cookie: back.cookies.toString(), save: { ...draft, ticket, date: null, confirm: true } };
}

afterEach(() => { used.clear(); vi.unstubAllGlobals(); });

describe("COROS account workout creation", () => {
  it.each([null, day])("requires a separate confirmation and creates only once for %s", async date => {
    const { mock, writes } = provider(date ? "paged" : "ok");
    const { cookie, save } = await authorize();
    const review = await post("review", draft, cookie);
    expect(await review.json()).toEqual({ region: "eu", ticket: save.ticket });
    expect(mock).not.toHaveBeenCalled();
    const payload = { ...save, date, arbitraryText: "private extra", url: "https://example.com", age: 99 };
    const responses = await Promise.all([post("save", payload, cookie), post("save", payload, cookie)]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const created = responses.find(r => r.ok)!;
    expect(await created.json()).toEqual({ status: "submitted" });
    expect(created.cookies.get("__Host-fpCorosWorkout")?.maxAge).toBe(0);
    expect(created.headers.get("set-cookie")).not.toMatch(/mock-token|mock-code|private/);
    expect(writes).toEqual([{
      name: date ? "createScheduledWorkout" : "createSingleWorkout",
      arguments: { course: corosCourse(draft), ...(date && { date: date.replaceAll("-", "") }) }
    }]);
    expect(mock).toHaveBeenCalledTimes(date ? 6 : 5);
  });

  it("rejects foreign, altered, unsafe, cancelled, expired and unconfirmed requests before the token exchange", async () => {
    const { mock } = provider();
    expect((await post("begin", { ...draft, drinkInterval: 15, drinkMl: 200 })).status).toBe(400);
    const { cookie, save } = await authorize();
    expect((await post("save", save, cookie, "https://example.org")).status).toBe(403);
    expect((await post("review", { ...draft, duration: 100 }, cookie)).status).toBe(409);
    expect((await post("save", { ...save, sport: "running" }, cookie)).status).toBe(409);
    expect((await post("save", { ...save, ticket: "wrong" }, cookie)).status).toBe(409);
    expect((await post("save", { ...save, confirm: false }, cookie)).status).toBe(400);
    for (const date of ["2099-01-01", "2024-01-01", "2026-02-29", "", 0]) {
      expect((await post("save", { ...save, date }, cookie)).status).toBe(400);
    }
    const cancel = await post("cancel", { ticket: save.ticket }, cookie);
    expect(cancel.cookies.get("__Host-fpCorosWorkout")?.maxAge).toBe(0);
    expect((await post("save", save, cancel.cookies.toString())).status).toBe(410);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 121000);
    try { expect((await post("save", save, cookie)).status).toBe(410); }
    finally { clock.mockRestore(); }
    expect(mock).not.toHaveBeenCalled();
  });

  it.each(["missing", "drift", "timeout", "error"] as const)("fails safely for %s, without retrying", async mode => {
    const { writes } = provider(mode);
    const { cookie, save } = await authorize();
    const response = await post("save", save, cookie);
    const supported = mode === "timeout" || mode === "error";
    expect(await response.json()).toEqual({ status: supported ? "unknown" : "unsupported" });
    expect(writes).toHaveLength(supported ? 1 : 0);
    expect(response.cookies.get("__Host-fpCorosWorkout")?.maxAge).toBe(0);
  });
});
