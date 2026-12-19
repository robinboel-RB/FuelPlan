import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUSH_AUTH_HEADERS } from "@/lib/push/identity";
import { hashInstallSecret } from "@/lib/push/auth";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as unsubscribe } from "@/app/api/push/unsubscribe/route";
import { POST as startRoutePost } from "@/app/api/session/start/route";
import { GET as qstashReadinessGet } from "@/app/api/session/qstash-readiness/route";
import {
  createServerSessionRecord,
  createSessionEvents,
  assertPersistentSessionStorage,
  setServerSessionStoreForTesting,
  type ServerFuelingSession,
  type ServerSessionStore
} from "@/lib/session/sessionStore";
import { pushTimeToLive } from "@/lib/push/webpush";
import { getServerSessionStatus, stopServerSession, triggerServerSessionEvent } from "@/lib/session/sessionActions";
import {
  getQStashDeliveryHeaders,
  getQStashReadiness,
  setQStashClientForTesting
} from "@/lib/session/qstash";
import { sendPushRecordsWithStore } from "@/lib/push/delivery";

const mocks = vi.hoisted(() => ({
  pushRecord: null as unknown,
  sendSummary: {
    total: 1,
    successful: 1,
    failed: 0,
    removed: 0,
    errors: []
  },
  pushStore: {
    getByOwner: vi.fn(),
    markSuccess: vi.fn(),
    markFailure: vi.fn(),
    removeByEndpoint: vi.fn()
  },
  qstashClient: {
    publishJSON: vi.fn(),
    messages: {
      cancel: vi.fn()
    }
  }
}));

vi.mock("@/lib/push/subscriptions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/push/subscriptions")>();

  return {
    ...actual,
    getPushSubscriptionStorageMode: () => "memory",
    getPushSubscriptionStore: () => mocks.pushStore
  };
});

vi.mock("@/lib/push/delivery", () => ({
  sendPushRecordsWithStore: vi.fn(() => Promise.resolve(mocks.sendSummary))
}));

describe("server-driven Level 2 sessions", () => {
  let sessions: Map<string, ServerFuelingSession>;

  beforeEach(() => {
    vi.unstubAllGlobals();
    sessions = new Map();
    mocks.pushStore.getByOwner.mockReset();
    mocks.pushStore.markSuccess.mockReset();
    mocks.pushStore.markFailure.mockReset();
    mocks.pushStore.removeByEndpoint.mockReset();
    mocks.qstashClient.publishJSON.mockReset();
    mocks.qstashClient.messages.cancel.mockReset();
    vi.mocked(sendPushRecordsWithStore).mockClear();
    vi.mocked(sendPushRecordsWithStore).mockImplementation(() =>
      Promise.resolve(mocks.sendSummary)
    );
    setServerSessionStoreForTesting(createTestSessionStore(sessions));
    setQStashClientForTesting(mocks.qstashClient as never);
    process.env.QSTASH_URL = "https://qstash.upstash.io";
    process.env.QSTASH_TOKEN = "qstash-token";
    process.env.QSTASH_CURRENT_SIGNING_KEY = "current-signing-key";
    process.env.QSTASH_NEXT_SIGNING_KEY = "next-signing-key";
    process.env.NEXT_PUBLIC_APP_URL = "https://fuelplan.example";
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "public-key";
    process.env.VAPID_PRIVATE_KEY = "private-key";
    process.env.VAPID_SUBJECT = "mailto:test@example.com";
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  });

  it("creates session timeline events from fueling triggers", () => {
    const events = createSessionEvents(
      [
        {
          minute: 16,
          eventType: "carb",
          title: "Fuel now",
          body: "Neem 30g carbs",
          tag: "fuelplan-carb-16"
        }
      ],
      1_000
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: "carb",
      delaySeconds: 960,
      status: "scheduled",
      attempts: 0
    });
    expect(events[0].triggerAt).toBe(961_000);
  });

  it("never creates demo alerts for an empty or invalid plan", async () => {
    expect(createSessionEvents([])).toEqual([]);
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    for (const timeline of [[], [{}], [{minute: -1}], [{minute: 30}, {minute: 30}]]) {
      const response = await startRoutePost(new Request("https://fuelplan.example/api/session/start", {
        method: "POST", headers: { "Content-Type": "application/json", ...createAuthHeaders() },
        body: JSON.stringify({timeline})
      }));
      expect(response.status).toBe(400);
    }
    expect(mocks.qstashClient.publishJSON).not.toHaveBeenCalled();
    expect(sessions.size).toBe(0);
  });

  it("rejects memory session storage in production", () => {
    process.env.VERCEL = "1";
    setServerSessionStoreForTesting(null);

    expect(() => assertPersistentSessionStorage()).toThrow(
      "Level 2 requires persistent storage"
    );
  });

  it("/api/session/start returns a clear error without an active subscription", async () => {
    mocks.pushStore.getByOwner.mockResolvedValue(null);

    const response = await startRoutePost(
      new Request("https://fuelplan.example/api/session/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...createAuthHeaders()
        },
        body: JSON.stringify({
          timeline: [{ minute: 16, tag: "fuelplan-carb-16" }]
        })
      })
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("No active subscription for this device");
  });

  it("/api/session/start fails with event errors when QStash returns no messageId", async () => {
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    mocks.qstashClient.publishJSON.mockResolvedValue({});

    const response = await startRoutePost(
      new Request("https://fuelplan.example/api/session/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...createAuthHeaders()
        },
        body: JSON.stringify({
          timeline: [{ minute: 16, tag: "fuelplan-carb-16" }]
        })
      })
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({
      ok: false,
      error: "QStash scheduling failed for all session events",
      scheduledEventCount: 0,
      failedScheduleCount: 1
    });
    expect(body.scheduleErrors).toHaveLength(1);
    expect(body.scheduleErrors[0]).toContain("QStash publishJSON returned no messageId");
    expect(body.events[0]).toMatchObject({
      status: "failed",
      attempts: 1
    });
    expect(body.events[0].lastError).toContain(
      "QStash publishJSON returned no messageId"
    );

    const stored = sessions.get(body.sessionId);
    expect(stored?.status).toBe("stopped");
  });

  it("returns safe QStash readiness diagnostics", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", {status: 200})));

    const response = await qstashReadinessGet();
    const body = await response.json();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/v2\/queues$/), expect.objectContaining({method: "GET"}));
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      qstashUrlPresent: true,
      qstashTokenPresent: true,
      currentSigningKeyPresent: true,
      nextSigningKeyPresent: true,
      tokenProbe: {
        checked: true,
        ok: true,
        status: 200
      },
      nextPublicAppUrl: "https://fuelplan.example",
      triggerUrl: "https://fuelplan.example/api/session/trigger",
      storageMode: "memory"
    });
    expect(serialized).not.toContain("qstash-token");
    expect(serialized).not.toContain("current-signing-key");
    expect(serialized).not.toContain("next-signing-key");
  });

  it("cannot report the scheduler ready during a provider outage", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, {status: 503})));
    expect(await (await qstashReadinessGet()).json()).toMatchObject({
      ok: false, tokenProbe: {ok: false, status: 503}
    });
  });

  it("does not repeat a reminder when its delivery receipt is uncertain", async () => {
    const session = createStoredSession("active");
    sessions.set(session.sessionId, session);
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    vi.mocked(sendPushRecordsWithStore).mockRejectedValueOnce(Error("offline"));
    const input = {sessionId: session.sessionId, eventId: session.events[0].eventId};
    expect((await triggerServerSessionEvent(input)).body.reason).toBe("Delivery unconfirmed");
    await triggerServerSessionEvent(input);
    expect(sendPushRecordsWithStore).toHaveBeenCalledOnce();
    expect(sessions.get(session.sessionId)?.status).toBe("finished");
  });

  it("ignores stopped sessions in the trigger path", async () => {
    const session = createStoredSession("stopped");
    sessions.set(session.sessionId, session);

    const result = await triggerServerSessionEvent({
      sessionId: session.sessionId,
      eventId: session.events[0].eventId
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      ok: true,
      result: "skipped",
      reason: "Session is stopped"
    });
    expect(sendPushRecordsWithStore).not.toHaveBeenCalled();
  });

  it("does not send duplicate push for duplicate trigger delivery", async () => {
    const session = createStoredSession("active");
    sessions.set(session.sessionId, session);
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());

    const first = await triggerServerSessionEvent({
      sessionId: session.sessionId,
      eventId: session.events[0].eventId
    });
    const second = await triggerServerSessionEvent({
      sessionId: session.sessionId,
      eventId: session.events[0].eventId
    });

    expect(first.body).toMatchObject({ ok: true, result: "sent" });
    expect(second.body).toMatchObject({ ok: true, result: "skipped" });
    expect(sendPushRecordsWithStore).toHaveBeenCalledTimes(1);
  });

  it("stores the stop before external cancellation and ignores a callback during cancellation", async () => {
    const session = createStoredSession("active");
    session.events[0].qstashMessageId = "scheduled";
    sessions.set(session.sessionId, session);
    let callback;
    mocks.qstashClient.messages.cancel.mockImplementation(async () => {
      callback = await triggerServerSessionEvent({sessionId: session.sessionId, eventId: session.events[0].eventId});
      throw Error("offline");
    });
    const result = await stopServerSession(new Request("https://fuelplan.example/api/session/stop", {
      method: "POST", headers: createAuthHeaders(), body: JSON.stringify({sessionId: session.sessionId})
    }));
    expect(result.body).toMatchObject({ok:true,cancelledMessages:0,session:{status:"stopped"}});
    expect(callback).toMatchObject({body:{reason:"Session is stopped"}});
    expect(sendPushRecordsWithStore).not.toHaveBeenCalled();
  });

  it("never catches up a stale reminder or sends one early", async () => {
    const session = createStoredSession("active");
    session.events[0].triggerAt = Date.now() + 60_000;
    sessions.set(session.sessionId, session);
    const input = {sessionId:session.sessionId, eventId:session.events[0].eventId};
    expect((await triggerServerSessionEvent(input)).status).toBe(425);
    session.events[0].triggerAt = Date.now() - 120_000;
    expect((await triggerServerSessionEvent(input)).body).toMatchObject({result:"skipped",reason:"Reminder expired"});
    expect(sessions.get(session.sessionId)?.status).toBe("finished");
    expect(sendPushRecordsWithStore).not.toHaveBeenCalled();
    expect(pushTimeToLive(120_000, 30_001)).toBe(89);
    expect(pushTimeToLive(120_000, 120_000)).toBe(0);
  });

  it("does not reactivate an interrupted mobile plan or replace it when retried", async () => {
    const mobilePlanId = "mobile_" + "1".repeat(32);
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    mocks.qstashClient.publishJSON.mockImplementation(async () => {
      await stopServerSession(new Request("https://fuelplan.example/api/session/stop", {
        method:"POST", headers:createAuthHeaders(), body:JSON.stringify({sessionId:mobilePlanId})
      }));
      return {messageId:"interrupted"};
    });
    const start = () => startRoutePost(new Request("https://fuelplan.example/api/session/start", {
      method:"POST", headers:createAuthHeaders(), body:JSON.stringify({mobilePlanId,timeline:[{delaySeconds:130}]})
    }));
    expect((await start()).status).toBe(409);
    expect((await start()).status).toBe(409);
    expect(mocks.qstashClient.publishJSON).toHaveBeenCalledOnce();
    expect(mocks.qstashClient.messages.cancel).toHaveBeenCalledWith("interrupted");
    expect(sessions.get(mobilePlanId)?.status).toBe("stopped");
  });

  it("verifies the owner secret even after unsubscribe without disclosing its hash", async () => {
    const session = createStoredSession("active");
    sessions.set(session.sessionId, session);
    const status = (headers: HeadersInit) => getServerSessionStatus(new Request(
      "https://fuelplan.example/api/session/status?sessionId=" + session.sessionId, { headers }
    ));
    const stop = (headers: HeadersInit) => stopServerSession(new Request(
      "https://fuelplan.example/api/session/stop", {
        method: "POST", headers, body: JSON.stringify({ sessionId: session.sessionId })
      }
    ));
    const invalid = { ...createAuthHeaders(), [PUSH_AUTH_HEADERS.installSecret]: "0".repeat(32) };
    expect((await status(invalid)).status).toBe(403);
    expect((await stop(invalid)).status).toBe(403);
    expect(sessions.get(session.sessionId)?.status).toBe("active");
    for (const action of [status, stop]) {
      const response = await action(createAuthHeaders());
      expect(response.status).toBe(200);
      expect(JSON.stringify(response.body)).not.toContain(session.ownerHash);
    }
  });

  it("refuses changing or removing another installation’s push registration", async () => {
    const record = createStoredPushSubscription();
    mocks.pushStore.getByOwner.mockResolvedValue(record);
    for (const request of [subscribe, unsubscribe]) {
      const response = await request(new Request("https://fuelplan.example/api/push", {
        method: "POST",
        headers: { ...createAuthHeaders(), [PUSH_AUTH_HEADERS.installSecret]: "0".repeat(32) },
        body: JSON.stringify({subscription: record.subscription})
      }));
      expect(response.status).toBe(403);
    }
  });

  it("validates a legacy plan against the device subscription", async () => {
    const session = createStoredSession("active");
    sessions.set(session.sessionId, { ...session, ownerHash: undefined });
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    const response = await stopServerSession(new Request("https://fuelplan.example/api/session/stop", {
      method: "POST", headers: createAuthHeaders(), body: JSON.stringify({sessionId: session.sessionId})
    }));
    expect(response.status).toBe(200);
  });

  it("claims an event only once when scheduler and watchdog race", async () => {
    const session = createStoredSession("active");
    sessions.set(session.sessionId, session);
    mocks.pushStore.getByOwner.mockResolvedValue(createStoredPushSubscription());
    const fire = () => triggerServerSessionEvent({ sessionId: session.sessionId, eventId: session.events[0].eventId });
    const callbacks = await Promise.all([fire(), fire(), fire()]);
    expect(callbacks.map(result => result.body.result).sort()).toEqual(["sent", "skipped", "skipped"]);
    expect(sendPushRecordsWithStore).toHaveBeenCalledOnce();
  });

  it("does not schedule simulations, partial invalid timelines or expired subscriptions", async () => {
    const record = createStoredPushSubscription();
    mocks.pushStore.getByOwner.mockResolvedValue(record);
    const start = (body: object) => startRoutePost(new Request("https://fuelplan.example/api/session/start", {
      method: "POST", headers: createAuthHeaders(), body: JSON.stringify(body)
    }));
    const timeline = [{ minute: 30 }];
    expect((await start({ timeline, mode: "simulation" })).status).toBe(400);
    expect((await start({ timeline, simulation: true })).status).toBe(400);
    expect((await start({ timeline: [...timeline, null] })).status).toBe(400);
    mocks.pushStore.getByOwner.mockResolvedValue({
      ...record, subscription: { ...record.subscription, expirationTime: Date.now() - 1 }
    });
    expect((await start({ timeline })).status).toBe(409);
    const session = createStoredSession("active");
    sessions.set(session.sessionId, session);
    await triggerServerSessionEvent({ sessionId: session.sessionId, eventId: session.events[0].eventId });
    expect(sendPushRecordsWithStore).not.toHaveBeenCalled();
    expect(mocks.qstashClient.publishJSON).not.toHaveBeenCalled();
  });

  it("never routes preview reminders into a configured production URL", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    try {
      vi.stubEnv("VERCEL_URL", "preview.vercel.app");
      expect(getQStashReadiness().triggerUrl).toBe("https://preview.vercel.app/api/session/trigger");
      vi.stubEnv("VERCEL_URL", undefined);
      expect(getQStashReadiness().ok).toBe(false);
      expect(getQStashReadiness().triggerUrl).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("adds Vercel protection bypass headers for QStash deliveries", () => {
    process.env.VERCEL_AUTOMATION_BYPASS_SECRET = "vercel-bypass-secret";

    expect(getQStashDeliveryHeaders()).toEqual({
      "x-vercel-protection-bypass": "vercel-bypass-secret"
    });
  });
});

function createTestSessionStore(
  sessions: Map<string, ServerFuelingSession>
): ServerSessionStore {
  return {
    mode: "memory",
    async saveSession(session) {
      sessions.set(session.sessionId, session);
      return session;
    },
    async getSession(sessionId) {
      return sessions.get(sessionId) ?? null;
    },
    async updateSession(sessionId, update) {
      const session = sessions.get(sessionId);

      if (!session) {
        return null;
      }

      const nextSession = update(session);
      sessions.set(sessionId, nextSession);
      return nextSession;
    },
    async listActiveSessions() {
      return [...sessions.values()].filter((session) => session.status === "active");
    }
  };
}

function createStoredSession(status: ServerFuelingSession["status"]) {
  return {
    ...createServerSessionRecord({
      installId: "install_test123",
      deviceId: "device_test123",
      now: Date.now() - 1_000,
      timeline: [{ delaySeconds: 1, tag: "fuelplan-carb-1" }]
    }),
    ownerHash: createStoredPushSubscription().secretHash,
    status
  };
}

function createStoredPushSubscription() {
  return {
    key: "install_test123:device_test123",
    installId: "install_test123",
    deviceId: "device_test123",
    userId: "anonymous",
    secretHash: hashInstallSecret("abcdefghijklmnopqrstuvwxyz123456"),
    endpoint: "https://push.example.test/subscription",
    endpointHash: "endpoint-hash",
    subscription: {
      endpoint: "https://push.example.test/subscription",
      expirationTime: null,
      keys: {
        p256dh: "public-key",
        auth: "auth-secret"
      }
    },
    status: "active",
    createdAt: 1_000,
    updatedAt: 1_000,
    failureCount: 0
  };
}

function createAuthHeaders() {
  return {
    [PUSH_AUTH_HEADERS.installId]: "install_test123",
    [PUSH_AUTH_HEADERS.deviceId]: "device_test123",
    [PUSH_AUTH_HEADERS.installSecret]: "abcdefghijklmnopqrstuvwxyz123456"
  };
}
