import { isSimulationRequest } from "@/lib/push/routeHelpers";
import { assertOwnsSubscription, readPushRequestAuth } from "@/lib/push/auth";
import { sendPushRecordsWithStore } from "@/lib/push/delivery";
import { checkPushRateLimit } from "@/lib/push/rateLimit";
import {
  isActiveSubscription,
  getPushSubscriptionStorageMode,
  getPushSubscriptionStore
} from "@/lib/push/subscriptions";
import type { FuelPlanPushPayload } from "@/lib/push/webpush";
import {
  MAX_TIMELINE_EVENTS,
  assertPersistentSessionStorage,
  createServerSessionRecord,
  getServerSessionStorageMode,
  getServerSessionStore,
  isProductionRuntime,
  type ServerFuelingSession,
  type ServerSessionEvent,
  type SessionTimelineInputEvent,
  summarizeSession
} from "@/lib/session/sessionStore";
import {
  assertQStashReady,
  cancelQStashMessage,
  getQStashReadiness,
  getQStashTriggerUrl,
  probeQStashToken,
  scheduleSessionEvent
} from "@/lib/session/qstash";

export interface ActionResult<T> {
  status: number;
  body: T;
}

const MOBILE_PLAN_ID = /^mobile_([a-f0-9]{32})$/;
const REMINDER_LIFETIME_MS = 120_000;

export interface SessionStartResponse {
  ok: boolean;
  error?: string;
  sessionId?: string;
  storageMode?: string;
  scheduledEventCount?: number;
  failedScheduleCount?: number;
  scheduleErrors?: string[];
  events?: ServerSessionEvent[];
}

export interface SessionStatusResponse {
  ok: boolean;
  error?: string;
  storageMode?: string;
  pushStorageMode?: string;
  readiness?: ReturnType<typeof getLevel2Readiness>;
  session?: ServerFuelingSession;
  scheduledCount?: number;
  sentCount?: number;
  failedCount?: number;
  nextEvent?: ServerSessionEvent | null;
}

export async function startServerSession(
  request: Request
): Promise<ActionResult<SessionStartResponse>> {
  const auth = readPushRequestAuth(request);

  if (!auth) {
    return jsonResult(401, { ok: false, error: "Unauthorized" });
  }

  const readiness = getLevel2Readiness();
  if (!readiness.ok) {
    return jsonResult(503, {
      ok: false,
      error: `Level 2 is not ready: ${readiness.missing.join(", ")}`,
      storageMode: getServerSessionStorageMode()
    });
  }

  try {
    assertPersistentSessionStorage();
    assertQStashReady();
  } catch (error) {
    return jsonResult(503, {
      ok: false,
      error: error instanceof Error ? error.message : "Level 2 is not ready",
      storageMode: getServerSessionStorageMode()
    });
  }

  const pushStore = getPushSubscriptionStore();
  const subscription = await pushStore.getByOwner(auth.installId, auth.deviceId);

  if (!subscription) {
    return jsonResult(404, {
      ok: false,
      error: "No active subscription for this device",
      storageMode: getServerSessionStorageMode()
    });
  }

  if (!assertOwnsSubscription(subscription.secretHash, auth.installSecretHash)) {
    return jsonResult(403, { ok: false, error: "Forbidden" });
  }

  if (!isActiveSubscription(subscription)) {
    return jsonResult(409, {
      ok: false,
      error: "Pushabonnement is verlopen of inactief.",
      storageMode: getServerSessionStorageMode()
    });
  }

  const body = await request.json().catch(() => ({}));
  if (isSimulationRequest(body)) {
    return jsonResult(400, { ok: false, error: "Simulaties gebruiken geen servermeldingen." });
  }
  const timeline = parseTimeline(body);
  const delays = timeline.map(event => event.delaySeconds ?? (event.minute ?? 0) * 60);
  if (!delays.length || delays.length > MAX_TIMELINE_EVENTS ||
      delays.some(delay => !Number.isSafeInteger(delay) || delay < 1 || delay > 72 * 3600) ||
      new Set(delays).size !== delays.length) {
    return jsonResult(400, { ok: false, error: "Geen geldig meldingsschema." });
  }
  const session = createServerSessionRecord({
    installId: auth.installId,
    deviceId: auth.deviceId,
    timeline
  });
  const store = getServerSessionStore();
  // The phone stores this random handle before POST. Even after an interrupted
  // response it can request cancellation. Never overwrite an existing plan.
  if (body?.mobilePlanId !== undefined) {
    if (typeof body.mobilePlanId !== "string" || !MOBILE_PLAN_ID.test(body.mobilePlanId)) {
      return jsonResult(400, { ok: false, error: "Ongeldige planning." });
    }
    if (await store.getSession(body.mobilePlanId)) {
      return jsonResult(409, { ok: false, error: "Deze planning bestaat al." });
    }
    session.sessionId = body.mobilePlanId;
  }
  if (session.events[0].eventType === "watch-test") {
    const limit = await checkPushRateLimit(`watch-test:${auth.installId}:${auth.deviceId}`, 10, 60);
    if (!limit.ok) {
      return jsonResult(429, { ok: false, error: "Te veel horlogetests. Probeer het over een minuut opnieuw." });
    }
    session.expiresAt = session.events[0].triggerAt + REMINDER_LIFETIME_MS;
  }
  session.ownerHash = auth.installSecretHash;
  if (!await store.saveSession(session)) {
    return jsonResult(409, { ok: false, error: "Deze planning bestaat al." });
  }

  // Bound concurrency while preserving order. Sequential publication can exceed
  // the phone's deadline before a long session has finished scheduling.
  const scheduledEvents: ServerSessionEvent[] = [];
  async function publish(event: ServerSessionEvent): Promise<ServerSessionEvent> {
    try {
      const qstashMessageId = await scheduleSessionEvent({
        sessionId: session.sessionId,
        event
      });
      return {
        ...event,
        qstashMessageId,
        status: "scheduled",
        updatedAt: Date.now()
      };
    } catch (error) {
      return {
        ...event,
        status: "failed",
        attempts: event.attempts + 1,
        lastError: error instanceof Error ? error.message : "QStash scheduling failed",
        updatedAt: Date.now()
      };
    }
  }

  for (let first = 0; first < session.events.length; first += 8) {
    scheduledEvents.push(...await Promise.all(session.events.slice(first, first + 8).map(publish)));
  }
  const scheduledEventCount = scheduledEvents.filter(
    (event) => event.status === "scheduled"
  ).length;
  const failedScheduleCount = scheduledEvents.filter(
    (event) => event.status === "failed"
  ).length;
  const scheduleErrors = scheduledEvents
    .filter((event) => event.status === "failed" && event.lastError)
    .map((event) => event.lastError as string)
    .filter((error, index, errors) => errors.indexOf(error) === index);
  const allSchedulesFailed = session.events.length > 0 && scheduledEventCount === 0;
  // The user may already have paused, or a short-delay callback may have
  // completed while other events were still being published.
  const saved = await store.updateSession(session.sessionId, current => ({
    ...current,
    status: current.status === "active" && allSchedulesFailed ? "stopped" : current.status,
    events: current.events.map((event, index) =>
      current.status === "active" && event.status === "scheduled" ? scheduledEvents[index] : event),
    updatedAt: Date.now()
  }));
  if (!saved || (!allSchedulesFailed && saved.status !== "active")) {
    await Promise.allSettled(scheduledEvents.flatMap(event =>
      event.qstashMessageId ? [cancelQStashMessage(event.qstashMessageId)] : []));
    return jsonResult(409, { ok: false, error: "De planning is gestopt." });
  }

  if (allSchedulesFailed) {
    return jsonResult(502, {
      ok: false,
      error: "QStash scheduling failed for all session events",
      sessionId: saved.sessionId,
      storageMode: getServerSessionStorageMode(),
      scheduledEventCount,
      failedScheduleCount,
      scheduleErrors,
      events: saved.events
    });
  }

  return jsonResult(200, {
    ok: true,
    sessionId: saved.sessionId,
    storageMode: getServerSessionStorageMode(),
    scheduledEventCount,
    failedScheduleCount,
    scheduleErrors,
    events: saved.events
  });
}

export async function triggerServerSessionEvent(input: {
  sessionId: string;
  eventId: string;
}): Promise<ActionResult<Record<string, unknown>>> {
  const store = getServerSessionStore();
  const session = await store.getSession(input.sessionId);

  if (!session) {
    return jsonResult(404, { ok: false, error: "Session not found" });
  }

  if (session.status !== "active") {
    return jsonResult(200, {
      ok: true,
      result: "skipped",
      reason: `Session is ${session.status}`
    });
  }

  const event = session.events.find((candidate) => candidate.eventId === input.eventId);

  if (!event) {
    return jsonResult(404, { ok: false, error: "Event not found" });
  }

  if (event.status !== "scheduled" && event.status !== "failed") {
    return jsonResult(200, {
      ok: true,
      result: "skipped",
      reason: `Event is already ${event.status}`,
      event
    });
  }

  const now = Date.now();
  if (event.triggerAt > now) {
    return jsonResult(425, { ok: false, reason: "Event is not due" });
  }
  if (now >= event.triggerAt + REMINDER_LIFETIME_MS || now >= session.expiresAt) {
    await store.updateSession(session.sessionId, current => ({
      ...current, updatedAt: now,
      events: current.events.map(item =>
        item.eventId === event.eventId && ["scheduled", "failed"].includes(item.status)
          ? { ...item, status: "skipped", updatedAt: now } : item)
    }));
    await finishSessionIfComplete(session.sessionId);
    return jsonResult(200, { ok: true, result: "skipped", reason: "Reminder expired" });
  }

  const pushStore = getPushSubscriptionStore();
  const subscription = await pushStore.getByOwner(session.installId, session.deviceId);

  if (!subscription || !isActiveSubscription(subscription) ||
      (session.ownerHash && !assertOwnsSubscription(subscription.secretHash, session.ownerHash))) {
    const updated = await markEventFailed(
      session.sessionId,
      event.eventId,
      "No active subscription"
    );
    return jsonResult(404, {
      ok: false,
      error: "No active subscription",
      event: updated
    });
  }

  // The watchdog and QStash can deliver the same callback simultaneously.
  // Claim before sending. A lost delivery receipt must never cause a second dose alert.
  let claimed = false;
  const latest = await store.updateSession(session.sessionId, current => {
    const at = Date.now();
    claimed = current.status === "active" && current.expiresAt > at && current.events.some(item =>
      item.eventId === event.eventId && item.triggerAt <= at && at < item.triggerAt + REMINDER_LIFETIME_MS &&
      (item.status === "scheduled" || item.status === "failed"));
    if (!claimed) return current;
    return {
      ...current, updatedAt: at,
      events: current.events.map(item => item.eventId === event.eventId
        ? { ...item, status: "sending", updatedAt: at } : item)
    };
  });
  if (!latest || !claimed) {
    return jsonResult(200, { ok: true, result: "skipped", reason: "Plan changed" });
  }
  const confirmed = await store.getSession(session.sessionId);
  if (confirmed?.status !== "active" || !confirmed.events.some(item =>
      item.eventId === event.eventId && item.status === "sending") ||
      Date.now() >= Math.min(confirmed.expiresAt, event.triggerAt + REMINDER_LIFETIME_MS)) {
    return jsonResult(200, { ok: true, result: "skipped", reason: "Plan changed or expired" });
  }
  const payload = createPushPayload(event, session.sessionId);
  const summary = await sendPushRecordsWithStore([subscription], payload, pushStore).catch(() => null);
  if (!summary) {
    // Delivery may have succeeded before receipt storage failed. Do not
    // repeat a nutrition prompt when the delivery state is unknown.
    await store.updateSession(session.sessionId, current => ({
      ...current,
      events: current.events.map(item => item.eventId === event.eventId && item.status === "sending"
        ? { ...item, status: "skipped", lastError: "Levering niet bevestigd", updatedAt: Date.now() }
        : item)
    }));
    await finishSessionIfComplete(session.sessionId);
    return jsonResult(200, { ok: true, result: "skipped", reason: "Delivery unconfirmed" });
  }

  if (summary.successful > 0) {
    const sentEvent = await markEventSent(session.sessionId, event.eventId);
    await finishSessionIfComplete(session.sessionId);
    return jsonResult(200, {
      ok: true,
      result: "sent",
      event: sentEvent,
      summary
    });
  }

  const updated = await markEventFailed(
    session.sessionId,
    event.eventId,
    summary.errors[0]?.statusCode
      ? `Web Push failed with ${summary.errors[0].statusCode}`
      : "Web Push failed"
  );

  return jsonResult(500, {
    ok: false,
    error: "Web Push failed",
    event: updated,
    summary: { ...summary, errors: summary.errors.map(({statusCode}) => ({statusCode})) }
  });
}

export async function stopServerSession(
  request: Request
): Promise<ActionResult<unknown>> {
  const auth = readPushRequestAuth(request);

  if (!auth) {
    return jsonResult(401, { ok: false, error: "Unauthorized" });
  }

  const body = (await request.json().catch(() => null)) as { sessionId?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
  const owner = await loadOwnedSession(sessionId, auth);

  if (!owner.ok) {
    return owner.result;
  }

  const now = Date.now();
  const cancellableMessageIds = owner.session.events
    .filter((event) => event.qstashMessageId && event.status !== "sent")
    .map((event) => event.qstashMessageId as string);

  // Persist the stop first so callbacks and the watchdog skip this plan
  // immediately, even while the external scheduler is unavailable.
  const updated = await getServerSessionStore().updateSession(sessionId, (session) => ({
    ...session,
    status: "stopped",
    updatedAt: now,
    events: session.events.map((event) =>
      event.status === "sent"
        ? event
        : {
            ...event,
            status: event.triggerAt > now ? "cancelled" : "skipped",
            updatedAt: now
          }
    )
  }));

  if (!updated) return jsonResult(404, { ok: false, error: "Session not found" });
  const cancelled = await Promise.allSettled(
    cancellableMessageIds.map((messageId) => cancelQStashMessage(messageId))
  );
  return jsonResult(200, {
    ok: true,
    session: publicSession(updated),
    cancelledMessages: cancelled.filter(result => result.status === "fulfilled").length
  });
}

export async function getServerSessionStatus(
  request: Request
): Promise<ActionResult<SessionStatusResponse>> {
  const auth = readPushRequestAuth(request);

  if (!auth) {
    return jsonResult(401, { ok: false, error: "Unauthorized" });
  }

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId") ?? "";

  if (!sessionId) {
    return jsonResult(200, {
      ok: true,
      storageMode: getServerSessionStorageMode(),
      pushStorageMode: getPushSubscriptionStorageMode(),
      readiness: await getLevel2ReadinessWithSubscription(auth)
    });
  }

  const owner = await loadOwnedSession(sessionId, auth);

  if (!owner.ok) {
    return owner.result;
  }

  const summary = summarizeSession(owner.session);
  return jsonResult(200, {
    ok: true,
    storageMode: getServerSessionStorageMode(),
    pushStorageMode: getPushSubscriptionStorageMode(),
    session: publicSession(summary.session),
    scheduledCount: summary.scheduledCount,
    sentCount: summary.sentCount,
    failedCount: summary.failedCount,
    nextEvent: summary.nextEvent
  });
}

export async function getQStashReadinessDebug() {
  const qstash = getQStashReadiness();
  const tokenProbe = await probeQStashToken();

  return {
    ok: qstash.ok && tokenProbe.ok,
    missing: qstash.missing,
    qstashUrlPresent: qstash.hasQStashUrl,
    qstashTokenPresent: qstash.hasQStashToken,
    currentSigningKeyPresent: qstash.hasCurrentSigningKey,
    nextSigningKeyPresent: qstash.hasNextSigningKey,
    tokenProbe,
    nextPublicAppUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
    triggerUrl: qstash.triggerUrl ?? safeTriggerUrl(),
    storageMode: getServerSessionStorageMode()
  };
}

export async function runSessionWatchdog() {
  const store = getServerSessionStore();
  const sessions = await store.listActiveSessions(100);
  const now = Date.now();
  let retried = 0;
  let finished = 0;

  for (const session of sessions) {
    if (session.expiresAt <= now) {
      await store.updateSession(session.sessionId, (current) => current.status === "active" ? {
        ...current,
        status: "expired",
        updatedAt: now
      } : current);
      finished += 1;
      continue;
    }

    const dueEvents = session.events.filter(
      (event) =>
        event.triggerAt <= now &&
        (event.status === "scheduled" || event.status === "failed") &&
        event.attempts < 3
    );

    for (const event of dueEvents) {
      const result = await triggerServerSessionEvent({
        sessionId: session.sessionId,
        eventId: event.eventId
      });

      if (result.status < 500) {
        retried += 1;
      }
    }

    const refreshed = await store.getSession(session.sessionId);
    if (
      refreshed &&
      refreshed.status === "active" &&
      refreshed.events.every((event) =>
        ["sent", "skipped", "cancelled"].includes(event.status)
      )
    ) {
      await finishSessionIfComplete(refreshed.sessionId);
      finished += 1;
    }
  }

  return { scanned: sessions.length, retried, finished };
}

export function getLevel2Readiness() {
  const qstash = getQStashReadiness();
  const missing = [...qstash.missing];

  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
    missing.push("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  }
  if (!process.env.VAPID_PRIVATE_KEY) {
    missing.push("VAPID_PRIVATE_KEY");
  }
  if (!process.env.VAPID_SUBJECT) {
    missing.push("VAPID_SUBJECT");
  }
  if (getServerSessionStorageMode() === "memory" && isProductionRuntime()) {
    missing.push("BLOB_READ_WRITE_TOKEN or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN");
  }

  return {
    ok: missing.length === 0,
    missing,
    qstash,
    storageMode: getServerSessionStorageMode(),
    pushStorageMode: getPushSubscriptionStorageMode()
  };
}

async function getLevel2ReadinessWithSubscription(auth: {
  installId: string;
  deviceId: string;
  installSecretHash: string;
}) {
  const readiness = getLevel2Readiness();
  const pushStore = getPushSubscriptionStore();
  const subscription = await pushStore.getByOwner(auth.installId, auth.deviceId);
  const hasActiveSubscription = Boolean(
    subscription &&
      isActiveSubscription(subscription) &&
      assertOwnsSubscription(subscription.secretHash, auth.installSecretHash)
  );

  return {
    ...readiness,
    hasActiveSubscription,
    ok: readiness.ok && hasActiveSubscription,
    missing: hasActiveSubscription
      ? readiness.missing
      : [...readiness.missing, "active PushSubscription"]
  };
}

function publicSession(session: ServerFuelingSession) {
  const { ownerHash, ...visible } = session;
  return visible;
}

async function loadOwnedSession(
  sessionId: string,
  auth: { installId: string; deviceId: string; installSecretHash: string }
): Promise<
  | { ok: true; session: ServerFuelingSession }
  | { ok: false; result: ActionResult<SessionStatusResponse> }
> {
  if (!sessionId) {
    return {
      ok: false,
      result: jsonResult(400, { ok: false, error: "sessionId is required" })
    };
  }

  const session = await getServerSessionStore().getSession(sessionId);

  if (!session) {
    return {
      ok: false,
      result: jsonResult(404, { ok: false, error: "Session not found" })
    };
  }

  if (session.installId !== auth.installId || session.deviceId !== auth.deviceId) {
    return {
      ok: false,
      result: jsonResult(403, { ok: false, error: "Forbidden" })
    };
  }

  // New plans remain cancellable after the browser unsubscribes. Legacy
  // plans use the existing device subscription to verify their owner.
  const hash = session.ownerHash ??
    (await getPushSubscriptionStore().getByOwner(auth.installId, auth.deviceId))?.secretHash;
  if (!hash || !assertOwnsSubscription(hash, auth.installSecretHash)) {
    return { ok: false, result: jsonResult(403, { ok: false, error: "Forbidden" }) };
  }
  return { ok: true, session };
}

async function markEventSent(sessionId: string, eventId: string) {
  const now = Date.now();
  let updatedEvent: ServerSessionEvent | null = null;

  await getServerSessionStore().updateSession(sessionId, (session) => ({
    ...session,
    updatedAt: now,
    events: session.events.map((event) => {
      if (event.eventId !== eventId || session.status !== "active" ||
          !["scheduled", "failed", "sending"].includes(event.status)) {
        return event;
      }

      updatedEvent = {
        ...event,
        status: "sent",
        attempts: event.attempts + 1,
        lastError: undefined,
        sentAt: now,
        updatedAt: now
      };
      return updatedEvent;
    })
  }));

  return updatedEvent;
}

async function markEventFailed(sessionId: string, eventId: string, lastError: string) {
  const now = Date.now();
  let updatedEvent: ServerSessionEvent | null = null;

  await getServerSessionStore().updateSession(sessionId, (session) => ({
    ...session,
    updatedAt: now,
    events: session.events.map((event) => {
      if (event.eventId !== eventId || session.status !== "active" ||
          !["scheduled", "failed", "sending"].includes(event.status)) {
        return event;
      }

      updatedEvent = {
        ...event,
        status: "failed",
        attempts: event.attempts + 1,
        lastError,
        updatedAt: now
      };
      return updatedEvent;
    })
  }));

  return updatedEvent;
}

async function finishSessionIfComplete(sessionId: string) {
  const now = Date.now();
  await getServerSessionStore().updateSession(sessionId, (session) => {
    const isComplete = session.events.every((event) =>
      ["sent", "skipped", "cancelled"].includes(event.status)
    );

    return isComplete && session.status === "active"
      ? {
          ...session,
          status: "finished",
          updatedAt: now
        }
      : session;
  });
}

function createPushPayload(event: ServerSessionEvent, planId: string): FuelPlanPushPayload {
  return {
    ...(event.eventType !== "watch-test" && MOBILE_PLAN_ID.test(planId) ? { planId } : {}),
    title: event.title,
    body: event.body,
    tag: event.tag,
    url: event.url,
    expiresAt: event.triggerAt + REMINDER_LIFETIME_MS,
    requireInteraction: false
  };
}

function parseTimeline(body: unknown): SessionTimelineInputEvent[] {
  if (!body || typeof body !== "object") {
    return [];
  }

  const candidate = body as {
    mobilePlanId?: unknown;
    watchTest?: unknown;
    timeline?: unknown;
    triggers?: unknown;
  };
  // A watch test is always a single fixed reminder on the authenticated device.
  // Only its service worker knows the confirmation code.
  if ("watchTest" in candidate) {
    const { watchTest, mobilePlanId } = candidate;
    const nonce = typeof mobilePlanId === "string" && MOBILE_PLAN_ID.exec(mobilePlanId)?.[1];
    if (!nonce || Object.keys(candidate).length !== 2 ||
        (watchTest !== "garmin" && watchTest !== "coros" && watchTest !== "galaxy" && watchTest !== "apple" && watchTest !== "mirror")) return [];
    return [{
      eventType: "watch-test",
      delaySeconds: 30,
      tag: `fuelplan-watch-${watchTest}-${nonce}`,
      title: "FuelPlan horlogetest",
      body: "Bekijk de code op je horloge.",
      url: "/#log"
    }];
  }
  const source = Array.isArray(candidate.timeline)
    ? candidate.timeline
    : Array.isArray(candidate.triggers)
      ? candidate.triggers
      : [];

  if (source.some(item => !item || typeof item !== "object" || Array.isArray(item) ||
      (typeof item.tag === "string" && item.tag.trim().startsWith("fuelplan-watch-")) ||
      (item.eventType !== undefined && !["carb", "drink", "both"].includes(item.eventType)) ||
      (["drink", "both"].includes(item.eventType) && (
        typeof item.tag !== "string" || !new RegExp("^fuelplan-" + item.eventType + "-[1-9][0-9]{0,3}$").test(item.tag) ||
        typeof item.body !== "string" || !item.body.trim() || typeof item.title !== "string" || !item.title.trim() ||
        (item.url !== undefined && item.url !== "/live-session"))))) return [];
  return (source as Record<string, unknown>[])
    .map((item) => ({
      minute: typeof item.minute === "number" ? item.minute : undefined,
      delaySeconds: typeof item.delaySeconds === "number" ? item.delaySeconds : undefined,
      eventType: typeof item.eventType === "string" ? item.eventType : "carb",
      title: typeof item.title === "string" ? item.title : "Fuel now",
      body: typeof item.body === "string" ? item.body : "Neem 30g carbs",
      tag: typeof item.tag === "string" ? item.tag : undefined,
      url: typeof item.url === "string" ? item.url : "/live-session"
    }));
}

function jsonResult<T>(status: number, body: T): ActionResult<T> {
  return { status, body };
}

function safeTriggerUrl() {
  try {
    return getQStashTriggerUrl();
  } catch {
    return "";
  }
}
