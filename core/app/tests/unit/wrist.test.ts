import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clockPlan } from "@/engine/clockPlan";
import { DEFAULT_COACH_INPUT } from "@/engine/fuelingEngine";
import { hashInstallSecret } from "@/lib/push/auth";
import { PUSH_AUTH_HEADERS } from "@/lib/push/identity";
import { sendPushRecordsWithStore } from "@/lib/push/delivery";
import { setQStashClientForTesting } from "@/lib/session/qstash";
import { setServerSessionStoreForTesting } from "@/lib/session/sessionStore";
import {
  getServerSessionStatus, startServerSession, stopServerSession, triggerServerSessionEvent
} from "@/lib/session/sessionActions";

const origin = "https://fuelplan.example";
const secret = "abcdefghijklmnopqrstuvwxyz123456";
const headers = {
  [PUSH_AUTH_HEADERS.installId]: "install_test123",
  [PUSH_AUTH_HEADERS.deviceId]: "device_test123",
  [PUSH_AUTH_HEADERS.installSecret]: secret
};
const nonce = "fedcba9876543210".repeat(2);
const mobilePlanId = "mobile_" + nonce;
const tag = "fuelplan-watch-garmin-" + nonce;
const key = "/__wrist/" + tag;
const valid = { watchTest: "garmin", mobilePlanId };
const publishJSON = vi.fn(async () => ({ messageId: "test-message" }));
const cancel = vi.fn();
const post = (body: unknown, path = "start") => new Request(origin + "/api/session/" + path, {
  method: "POST", headers, body: JSON.stringify(body)
});

vi.mock("@/lib/push/subscriptions", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/push/subscriptions")>(),
  getPushSubscriptionStore: () => ({
    getByOwner: async () => ({
      secretHash: hashInstallSecret(secret), status: "active", subscription: { expirationTime: null }
    })
  })
}));
vi.mock("@/lib/push/delivery", () => ({
  sendPushRecordsWithStore: vi.fn(async () => ({
    successful: 1, total: 1, failed: 0, removed: 0, errors: []
  }))
}));

describe("closed-app watch test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const name of ["QSTASH_URL", "QSTASH_TOKEN", "QSTASH_CURRENT_SIGNING_KEY",
      "QSTASH_NEXT_SIGNING_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"]) {
      vi.stubEnv(name, "test");
    }
    for (const name of ["VERCEL", "VERCEL_ENV", "BLOB_READ_WRITE_TOKEN",
      "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) vi.stubEnv(name, undefined);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", origin);
    setServerSessionStoreForTesting(null);
    setQStashClientForTesting({ publishJSON, messages: { cancel } } as never);
  });

  afterEach(() => {
    setQStashClientForTesting(null);
    setServerSessionStoreForTesting(null);
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it.each(["garmin", "coros", "galaxy", "apple", "mirror"])("schedules exactly one %s test and delivers a local code", async watchTest => {
    const started = Date.now();
    const request = { watchTest, mobilePlanId };
    const result = await startServerSession(post(request));
    const watchTag = `fuelplan-watch-${watchTest}-${nonce}`;
    const triggerAt = started + 30_000;
    expect(result.body).toMatchObject({
      ok: true, sessionId: mobilePlanId, scheduledEventCount: 1, failedScheduleCount: 0,
      events: [{ eventType: "watch-test", delaySeconds: 30, tag: watchTag, url: "/#log", triggerAt }]
    });
    const callback = { sessionId: mobilePlanId, eventId: result.body.events![0].eventId };
    expect(publishJSON).toHaveBeenCalledWith(expect.objectContaining({ delay: 30, body: callback }));
    expect((await startServerSession(post(request))).status).toBe(409);
    expect(publishJSON).toHaveBeenCalledTimes(1);
    expect((await triggerServerSessionEvent(callback)).status).toBe(425);
    vi.setSystemTime(triggerAt);
    await Promise.all([triggerServerSessionEvent(callback), triggerServerSessionEvent(callback)]);
    expect(sendPushRecordsWithStore).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(sendPushRecordsWithStore).mock.calls[0][1];
    expect(payload).toMatchObject({ tag: watchTag, url: "/#log", expiresAt: triggerAt + 120_000 });
    expect(payload).not.toHaveProperty("code");
    const status = await getServerSessionStatus(new Request(origin + "/api/session/status?sessionId=" + mobilePlanId, { headers }));
    expect(status.body).toMatchObject({ sentCount: 1, session: { status: "finished" } });
    expect(status.body.session).not.toHaveProperty("ownerHash");
    const worker = loadWorker();
    await Promise.all([worker.push(payload), worker.push(payload)]);
    expect(worker.notify).toHaveBeenCalledTimes(1);
    const [title, options] = worker.notify.mock.calls[0];
    const receipt = await worker.records.get("/__wrist/" + watchTag)?.clone().json();
    expect(receipt).toEqual({ code: expect.stringMatching(/^\d{4}$/), at: triggerAt });
    expect(title.startsWith(receipt.code)).toBe(true);
    if (watchTest === "apple") expect(title).toContain("Apple Watch");
    expect(options).toMatchObject({ tag: watchTag, data: { url: "/#log" } });
    const restarted = loadWorker(worker.records);
    await restarted.push(payload);
    expect(restarted.notify).not.toHaveBeenCalled();
  });

  it("delivers hydration, food and combined reminders once with no open app", async () => {
    const plan = clockPlan({
      ...DEFAULT_COACH_INPUT, segmentDurationMin: 120, plannedCarbsPerHour: 60,
      drinkInterval: 20, drinkMl: 150
    });
    const timeline = plan.triggers.map(({ minute, title, body, tag }) => ({
      delaySeconds: minute * 60, title, body, tag, eventType: tag.split("-")[1], url: "/live-session"
    }));
    const request = { mobilePlanId, timeline };
    expect((await startServerSession(post({ ...request, simulation: true }))).status).toBe(400);
    expect(publishJSON).not.toHaveBeenCalled();
    const start = await startServerSession(post(request));
    expect(start.body).toMatchObject({ ok: true, scheduledEventCount: 7, failedScheduleCount: 0 });
    const worker = loadWorker();
    const events = start.body.events!;
    expect(events.map(e => e.tag)).toEqual([
      "fuelplan-drink-20", "fuelplan-carb-30", "fuelplan-drink-40", "fuelplan-both-60",
      "fuelplan-drink-80", "fuelplan-carb-90", "fuelplan-drink-100"
    ]);
    for (const [i, event] of events.entries()) {
      vi.setSystemTime(event.triggerAt);
      const callback = { sessionId: mobilePlanId, eventId: event.eventId };
      await Promise.all([triggerServerSessionEvent(callback), triggerServerSessionEvent(callback)]);
      expect(sendPushRecordsWithStore).toHaveBeenCalledTimes(i + 1);
      const payload = vi.mocked(sendPushRecordsWithStore).mock.calls[i][1];
      await worker.push(payload);
      expect(worker.notify).toHaveBeenCalledTimes(i + 1);
      const [title, options] = worker.notify.mock.calls[i];
      expect(options).toMatchObject({ tag: event.tag, data: { url: "/live-session" } });
      const visible = title + " " + options.body;
      expect(/30\s*g\b/i.test(visible)).toBe(event.eventType !== "drink");
      expect(/150\s*ml\b/i.test(visible)).toBe(event.eventType !== "carb");
      // The push service can still forward a stale message after a network interruption.
      vi.setSystemTime(event.triggerAt + 120_000);
      await worker.push(payload);
      expect(worker.notify).toHaveBeenCalledTimes(i + 1);
    }
    expect(worker.records.size).toBe(0);
  });

  it("rejects unauthenticated, forged and mixed tests", async () => {
    const unauthorized = post(valid);
    unauthorized.headers.delete(PUSH_AUTH_HEADERS.installSecret);
    expect((await startServerSession(unauthorized)).status).toBe(401);
    for (const invalid of [
      { watchTest: "garmin" }, { ...valid, watchTest: "other" }, { ...valid, watchTest: ["garmin"] },
      { ...valid, mobilePlanId: "mobile_" + nonce.toUpperCase() }, { ...valid, mobilePlanId: nonce },
      { ...valid, delaySeconds: 1 }, { ...valid, timeline: [{ minute: 5 }] },
      { ...valid, simulation: true }, { ...valid, title: "Test" }, { ...valid, scope: "all" },
      { triggers: [{ minute: 1, tag: " " + tag }] }, { timeline: [{ minute: 1, eventType: "watch-test" }] }
    ]) expect((await startServerSession(post(invalid))).status).toBe(400);
    expect(publishJSON).not.toHaveBeenCalled();
  });

  it.each(["stopped", "expired"])("skips a %s test even if the callback still arrives", async state => {
    const result = await startServerSession(post(valid));
    const event = result.body.events![0];
    if (state === "stopped") {
      await stopServerSession(post({ sessionId: mobilePlanId }, "stop"));
      expect(cancel).toHaveBeenCalledWith("test-message");
    }
    vi.setSystemTime(event.triggerAt + (state === "expired" ? 120_000 : 0));
    const reply = await triggerServerSessionEvent({ sessionId: mobilePlanId, eventId: event.eventId });
    expect(reply.body.result).toBe("skipped");
    expect(sendPushRecordsWithStore).not.toHaveBeenCalled();
  });
});

// Run the actual service worker without any open app clients, network or push provider.
function loadWorker(records = new Map<string, Response>()) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const notify = vi.fn(async (_title: string, _options: NotificationOptions) => {});
  const cache = {
    keys: async () => [...records.keys()],
    match: async (key: string) => records.get(key)?.clone(),
    delete: async (key: string) => records.delete(key),
    put: async (key: string, value: Response) => records.set(key, value)
  };
  const caches = {
    keys: async () => ["fuelplan-pwa-v4-static", "fuelplan-wrist-v1"],
    delete: vi.fn(),
    open: vi.fn(async () => cache)
  };
  const clients = { claim: vi.fn(), matchAll: vi.fn(async () => [] as unknown[]), openWindow: vi.fn() };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: {
      addEventListener: (type: string, handler: (event: unknown) => void) => { handlers[type] = handler; },
      location: { origin }, crypto, clients, registration: { showNotification: notify }
    },
    Date, URL, Response, caches
  });
  const dispatch = (name: string, event = {}) => {
    const tasks: Promise<unknown>[] = [];
    handlers[name]({ ...event, waitUntil: (task: Promise<unknown>) => tasks.push(task) });
    return Promise.all(tasks);
  };
  const push = (payload: unknown) => dispatch("push", { data: { json: () => payload } });
  return { push, dispatch, records, notify, caches, clients };
}

describe("watch receipts in the service worker", () => {
  it("writes a receipt only after a successful display and allows a retry after failure", async () => {
    const worker = loadWorker();
    const payload = { tag, url: "/#log", expiresAt: Date.now() + 60_000 };
    worker.notify.mockRejectedValueOnce(new Error("denied"));
    await expect(worker.push(payload)).rejects.toThrow("denied");
    expect(worker.records.size).toBe(0);
    worker.notify.mockImplementationOnce(async () => { expect(worker.records.size).toBe(0); });
    await worker.push(payload);
    expect(worker.caches.open).toHaveBeenCalledWith("fuelplan-wrist-v1");
    expect(worker.records.has(key)).toBe(true);
  });

  it("ignores expired and malformed tests while preserving normal alerts", async () => {
    const worker = loadWorker();
    const payload = { tag, url: "/#log", expiresAt: Date.now() + 60_000 };
    for (const invalid of [
      { ...payload, expiresAt: Date.now() }, { ...payload, expiresAt: undefined },
      { ...payload, url: "/" }, { ...payload, tag: tag.replace("garmin", "other") },
      { ...payload, tag: tag.slice(0, -1) }
    ]) await worker.push(invalid);
    expect(worker.notify).not.toHaveBeenCalled();
    await worker.push({ tag: "fuelplan-carb-16", title: "Fuel now", body: "Neem 30g carbs" });
    expect(worker.notify).toHaveBeenCalledWith("Fuel now", expect.objectContaining({ body: "Neem 30g carbs" }));
    expect(worker.records.size).toBe(0);
  });

  it("preserves fresh receipts on activation, prunes expired ones and bypasses the API", async () => {
    const worker = loadWorker();
    worker.records.set(key, Response.json({ code: "1111", at: Date.now() }));
    worker.records.set("old", Response.json({ code: "2222", at: Date.now() - 300_000 }));
    await worker.dispatch("activate");
    expect([...worker.records.keys()]).toEqual([key]);
    expect(worker.caches.delete).toHaveBeenCalledExactlyOnceWith("fuelplan-pwa-v4-static");
    const respondWith = vi.fn();
    for (const path of [key, "/api/session/status", "/api/test.js"]) {
      await worker.dispatch("fetch", { request: { url: origin + path, method: "GET", mode: "navigate" }, respondWith });
    }
    expect(respondWith).not.toHaveBeenCalled();
  });

  it("opens the log on notification tap, including when Home is already open", async () => {
    const worker = loadWorker();
    const notification = { close: vi.fn(), data: { url: "/#log" } };
    await worker.dispatch("notificationclick", { notification });
    expect(worker.clients.openWindow).toHaveBeenCalledWith(origin + "/#log");
    const focus = vi.fn();
    const navigate = vi.fn(async () => ({ focus }));
    worker.clients.matchAll.mockResolvedValueOnce([{ url: origin + "/", focus, navigate }]);
    await worker.dispatch("notificationclick", { notification });
    expect(navigate).toHaveBeenCalledWith(origin + "/#log");
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

describe("explicit push answers on supported devices", () => {
  it("only queues an explicit live action, expires it and never opens a second page", async () => {
    const w = loadWorker();
    const data = {url:"/live-session", planId:mobilePlanId, tag:"fuelplan-both-60", expiresAt:Date.now()+60_000};
    await w.push({...data,title:"Eten en drinken",body:"30 g · 150 ml"});
    expect(w.notify.mock.calls[0][1]).toMatchObject({
      data, actions:[{action:"taken",title:"Beide genomen"},{action:"skip"}]
    });
    expect(w.records.size).toBe(0);
    const click = (action: string, value: typeof data) =>
      w.dispatch("notificationclick", {action, notification:{close:vi.fn(), data:value}});
    await click("taken",{...data,expiresAt:Date.now()-1});
    await click("taken",{...data,tag:"fuelplan-watch-garmin-"+nonce});
    expect(w.records.size).toBe(0);
    await click("taken",data);
    await click("skip",data);
    expect(w.records.size).toBe(1);
    expect(await [...w.records.values()][0].json()).toMatchObject({planId:mobilePlanId,answer:"taken",tag:data.tag});
    expect(w.clients.openWindow).not.toHaveBeenCalled();
  });
});
