"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { PushNotificationManager } from "@/components/PushNotificationManager";
import { getPushAuthHeaders } from "@/lib/push/clientIdentity";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";
import { useFuelingSession } from "@/state/useFuelingSession";
import type { FuelingCoreTrigger } from "@/types/fuelingCore";

type BrowserNotificationStatus =
  | "unsupported"
  | "permission-needed"
  | "permission-granted"
  | "permission-denied";
type DeliveryStatus = "pending" | "sent" | "failed" | "skipped";
type ServerEventStatus = "scheduled" | "sent" | "failed" | "skipped" | "cancelled";
type ServerEventDisplayStatus = ServerEventStatus | "not-planned";

interface EventDeliveryState {
  browser: DeliveryStatus;
}

interface ServerSessionEvent {
  eventId: string;
  eventType: string;
  title: string;
  body: string;
  tag: string;
  triggerAt: number;
  delaySeconds: number;
  status: ServerEventStatus;
  qstashMessageId?: string;
  attempts: number;
  lastError?: string;
}

interface ServerSessionStatusResponse {
  ok: boolean;
  error?: string;
  storageMode?: "blob" | "upstash" | "memory";
  pushStorageMode?: "blob" | "upstash" | "memory";
  readiness?: {
    ok: boolean;
    missing: string[];
    hasActiveSubscription?: boolean;
    storageMode: string;
    pushStorageMode: string;
  };
  session?: {
    sessionId: string;
    status: "active" | "stopped" | "finished" | "expired";
    events: ServerSessionEvent[];
  };
  scheduledCount?: number;
  sentCount?: number;
  failedCount?: number;
  nextEvent?: ServerSessionEvent | null;
}

interface ServerBinding {
  id: string;
  anchor: number;
  requestedAt: number;
  state: "starting" | "active" | "stopping";
}

function timerAnchor(): number | null {
  const timer = JSON.parse(localStorage.getItem(LIVE_KEY) ?? "null");
  return Number.isFinite(timer?.anchor) ? timer.anchor : null;
}

function readBinding(): ServerBinding | null {
  const saved = JSON.parse(localStorage.getItem(SERVER_PLAN_KEY) ?? "null");
  return saved && /^mobile_[0-9a-f]{32}$/.test(saved.id) &&
    Number.isFinite(saved.anchor) && Number.isFinite(saved.requestedAt) &&
    ["starting", "active", "stopping"].includes(saved.state) ? saved : null;
}

export function LiveSessionClient() {
  const session = useFuelingSession({ mode: "live" });
  const [browserStatus, setBrowserStatus] =
    useState<BrowserNotificationStatus>("permission-needed");
  const [message, setMessage] = useState(
    "De timer werkt ook zonder meldingen. Registreer enkel wat je echt hebt ingenomen."
  );
  const [eventStatuses, setEventStatuses] = useState<
    Record<string, EventDeliveryState>
  >({});
  const [binding, setBinding] = useState<ServerBinding | null>(null);
  const serverSessionId = binding?.id;
  const [serverStatus, setServerStatus] =
    useState<ServerSessionStatusResponse | null>(null);
  const [serverMessage, setServerMessage] = useState("De telefoon volgt je plan.");
  const [stopFailed, setStopFailed] = useState(false);
  const starting = useRef(false);
  const stopping = useRef(false);
  const attemptedStop = useRef<string | null>(null);

  function saveBinding(next: ServerBinding | null) {
    if (next) localStorage.setItem(SERVER_PLAN_KEY, JSON.stringify(next));
    else localStorage.removeItem(SERVER_PLAN_KEY);
    setBinding(next);
  }

  useEffect(() => {
    updateBrowserStatusFromPermission();
    try {
      const restored = readBinding();
      if (restored) {
        // A missing acknowledgement is never proof of a successful start.
        const active = restored.state === "active" && restored.anchor === timerAnchor();
        setBinding(active ? restored : { ...restored, state: "stopping" });
        if (active) setServerMessage("Serverplanning hersteld.");
      }
    } catch { setServerMessage("Controleer de lokale opslag voor je servermeldingen gebruikt."); }
    void refreshServerStatus();
  }, []);

  useEffect(() => {
    if (!binding) return;
    if (binding.state === "stopping") {
      const retry = () => { void stopLevel2ServerSession(binding); };
      if (attemptedStop.current !== binding.id) retry();
      window.addEventListener("online", retry);
      return () => window.removeEventListener("online", retry);
    }
    if (!session.isRunning && session.calculationStatus !== "idle" && attemptedStop.current !== binding.id) {
      void stopLevel2ServerSession(binding);
    }
  }, [binding, session.isRunning, session.calculationStatus]);

  useEffect(() => {
    if (!session.calculatedFuelingPlan) {
      setEventStatuses({});
      return;
    }

    setEventStatuses(createInitialStatuses(session.calculatedFuelingPlan.triggers));
  }, [session.calculatedFuelingPlan]);

  useEffect(() => {
    if (!serverSessionId || binding?.state !== "active") return;
    void refreshServerStatus(serverSessionId);
    const intervalId = window.setInterval(() => {
      void refreshServerStatus(serverSessionId);
    }, 4000);

    return () => window.clearInterval(intervalId);
  }, [serverSessionId, binding?.state]);

  const dueTrigger = useMemo(() => {
    if (!session.calculatedFuelingPlan || !session.isRunning) {
      return null;
    }

    return (
      session.calculatedFuelingPlan.triggers.find(
        (trigger) =>
          trigger.minute === session.elapsedMinute &&
          !session.firedTriggerMinutes.includes(trigger.minute)
      ) ?? null
    );
  }, [
    session.calculatedFuelingPlan,
    session.elapsedMinute,
    session.firedTriggerMinutes,
    session.isRunning
  ]);

  useEffect(() => {
    if (!dueTrigger) return;
    session.markTriggerFired(dueTrigger.minute);
    if (!serverSessionId) {
      void sendLevel1FuelingTrigger(dueTrigger);
    } else {
      setEventStatuses(previous => ({ ...previous, [dueTrigger.minute]: { browser: "skipped" } }));
    }
  }, [dueTrigger, serverSessionId]);

  const nextTrigger = useMemo(() => {
    if (!session.calculatedFuelingPlan || session.liveSessionStatus === "finished") {
      return null;
    }

    return (
      session.calculatedFuelingPlan.triggers.find(
        (trigger) => trigger.minute >= session.elapsedMinute && !session.firedTriggerMinutes.includes(trigger.minute)
      ) ?? null
    );
  }, [session.calculatedFuelingPlan, session.firedTriggerMinutes, session.elapsedMinute, session.liveSessionStatus]);

  const secondsToNextAction = nextTrigger
    ? Math.max(0, nextTrigger.minute * 60 - session.elapsedSeconds)
    : 0;
  const hasActiveSession =
    session.calculationStatus === "ready" && Boolean(session.calculatedFuelingPlan);
  const readiness = serverStatus?.readiness;
  const serverEvents = serverStatus?.session?.events ?? [];
  const serverEventCounts = summarizeServerEvents(serverEvents);
  const nextServerEvent = serverStatus?.nextEvent ?? null;

  const enableBrowserNotifications = async () => {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Browser notifications worden niet ondersteund op dit toestel.");
      return false;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      setBrowserStatus("permission-granted");
      setMessage("Browser notifications staan aan.");
      void refreshServerStatus(serverSessionId ?? undefined);
      return true;
    }

    if (permission === "denied") {
      setBrowserStatus("permission-denied");
      setMessage("Notifications zijn geblokkeerd. Pas dit aan in je browserinstellingen.");
      return false;
    }

    setBrowserStatus("permission-needed");
    setMessage("Zet notificaties aan om live fueling alerts te ontvangen.");
    return false;
  };

  const sendBrowserTestNotification = async () => {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Browser notifications worden niet ondersteund op dit toestel.");
      return;
    }

    if (Notification.permission !== "granted") {
      const isEnabled = await enableBrowserNotifications();

      if (!isEnabled) {
        return;
      }
    }

    const wasSent = await sendBrowserNotification(
      "FuelPlan test",
      "Als je dit op je horloge ziet, werkt de telefoonmelding-route.",
      "fuelplan-browser-test"
    );

    setMessage(
      wasSent
        ? "Testnotification verzonden."
        : "Zet notifications aan voor de browser test."
    );
    updateBrowserStatusFromPermission();
  };

  async function startLevel2ServerSession() {
    if (!session.isRunning || !session.calculatedFuelingPlan || binding || starting.current) return;
    let pending: ServerBinding | null = null;
    starting.current = true;
    try {
      const existing = readBinding();
      if (existing) {
        setBinding(existing);
        return;
      }
      const anchor = timerAnchor();
      if (anchor === null) throw Error();
      const elapsed = Math.max(session.elapsedSeconds, Math.floor((Date.now() - anchor) / 1000));
      const timeline = session.calculatedFuelingPlan.triggers
        .filter(trigger => trigger.minute * 60 > elapsed && !session.firedTriggerMinutes.includes(trigger.minute))
        .map(trigger => ({
          delaySeconds: trigger.minute * 60 - elapsed,
          eventType: "carb", title: trigger.title, body: trigger.body,
          tag: trigger.tag, url: "/live-session"
        }));
      if (!timeline.length) {
        setServerMessage("Geen toekomstige meldingen meer.");
        return;
      }
      const headers = getPushAuthHeaders();
      const id = "mobile_" + crypto.randomUUID().replace(/-/g, "");
      pending = { id, anchor, requestedAt: Date.now(), state: "starting" };
      saveBinding(pending);
      setStopFailed(false);
      setServerMessage("De server plant de resterende meldingen.");
      const response = await fetch("/api/session/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ mobilePlanId: id, timeline }),
        signal: AbortSignal.timeout(20_000)
      });
      const result = await response.json();
      const current = readBinding();
      if (current?.id !== id || current.state !== "starting") return;
      if (!response.ok || !result.ok) {
        if (response.status >= 500 && !(response.status === 503 && result.error) &&
            !(result.sessionId === id && result.scheduledEventCount === 0)) throw Error();
        saveBinding(null);
        setServerMessage("Geen serverplanning. Controleer je Web Push-abonnement en de serverstatus. De telefoon volgt je plan.");
        return;
      }
      if (result.sessionId !== id || !result.scheduledEventCount || timerAnchor() !== anchor) throw Error();
      saveBinding({ ...pending, state: "active" });
      setServerMessage(result.failedScheduleCount
        ? "Enkele meldingen konden niet worden gepland. Controleer de tijdlijn."
        : "De server heeft de resterende meldingen gepland.");
    } catch {
      if (pending) {
        // A dropped response may still have created a server plan.
        await stopLevel2ServerSession(pending);
      } else {
        setServerMessage("Starten mislukt. Controleer de browseropslag en de verbinding.");
      }
    } finally { starting.current = false; }
  }

  async function stopLevel2ServerSession(plan: ServerBinding) {
    if (stopping.current) return;
    stopping.current = true;
    attemptedStop.current = plan.id;
    const pending = { ...plan, state: "stopping" } as const;
    setStopFailed(false);
    setServerMessage("Stop aangevraagd. Een melding die al onderweg is, kan nog aankomen.");
    try {
      try { saveBinding(pending); } catch { setBinding(pending); }
      const response = await fetch("/api/session/stop", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", ...getPushAuthHeaders() },
        body: JSON.stringify({ sessionId: plan.id }),
        signal: AbortSignal.timeout(12_000)
      });
      const result = await response.json();
      // A stop can race the initial POST. Keep the handle during this window.
      const absent = response.status === 404 && result.error === "Session not found" &&
        Date.now() - plan.requestedAt > 60_000;
      if (!absent && (!response.ok || !result.ok)) throw Error();
      if (readBinding()?.id === plan.id) saveBinding(null);
      else setBinding(null);
      setServerStatus(null);
      setServerMessage("Servermeldingen gestopt. Tijdens het lopen kan je ze opnieuw aanzetten.");
      void refreshServerStatus();
    } catch {
      setStopFailed(true);
      setServerMessage("Stop niet bevestigd. Servermeldingen kunnen nog aankomen.");
    } finally { stopping.current = false; }
  }

  async function refreshServerStatus(sessionId?: string) {
    try {
      const url = sessionId
        ? `/api/session/status?sessionId=${encodeURIComponent(sessionId)}`
        : "/api/session/status";
      const response = await fetch(url, {
        method: "GET",
        headers: getPushAuthHeaders()
      });
      const result = (await response.json()) as ServerSessionStatusResponse;

      const current = readBinding();
      if (sessionId !== current?.id || current?.state === "stopping") return;
      setServerStatus(result);

      if (!response.ok || !result.ok) {
        setServerMessage(result.error || "Server status kon niet worden geladen.");
      }
    } catch {
      if (sessionId) setServerMessage("Serverstatus niet bereikbaar. Controleer je verbinding.");
    }
  }

  async function sendLevel1FuelingTrigger(trigger: FuelingCoreTrigger) {
    const browserSent = await sendBrowserNotification(
      trigger.title,
      trigger.body,
      trigger.tag
    );

    setEventStatuses((current) => ({
      ...current,
      [trigger.minute]: {
        ...(current[trigger.minute] ?? { browser: "pending" }),
        browser: browserSent ? "sent" : "failed"
      }
    }));

    setMessage(
      `${trigger.title}: Level 1 browser notification ${
        browserSent ? "sent" : "failed"
      }.`
    );
  }

  function updateBrowserStatusFromPermission() {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Browser notifications worden niet ondersteund op dit toestel.");
      return;
    }

    if (Notification.permission === "granted") {
      setBrowserStatus("permission-granted");
      return;
    }

    if (Notification.permission === "denied") {
      setBrowserStatus("permission-denied");
      setMessage("Notifications zijn geblokkeerd. Pas dit aan in je browserinstellingen.");
      return;
    }

    setBrowserStatus("permission-needed");
  }

  return (
    <main className="min-h-screen px-4 py-6 [overflow-wrap:anywhere] sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-[0.28em] text-cyan-300">
              Live PWA coach
            </div>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-50">
              Live Fuel Coach
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">
              De telefoon houdt de tijd bij. Lokale meldingen vragen een actieve pagina.
              Een gekoppeld horloge kan telefoonmeldingen overnemen. Controleer dit met een testmelding.
            </p>
          </div>
          <a
            href="/"
            className="w-fit rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-2 text-sm font-semibold text-slate-200"
          >
            Dashboard
          </a>
        </header>

        {binding?.state === "stopping" && <section className="fp-card space-y-3" role="alert">
          <p>{stopFailed ? "Stop niet bevestigd. Servermeldingen kunnen nog aankomen. Bij verbinding proberen we opnieuw." : "De server stopt de meldingen. Een melding onderweg kan nog aankomen."}</p>
          {stopFailed && <ActionButton onClick={() => stopLevel2ServerSession(binding)}>Opnieuw stoppen</ActionButton>}
        </section>}

        {hasActiveSession && <section className="fp-card space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-4xl font-semibold tabular-nums">{formatElapsed(session.elapsedSeconds)}</h2>
            <span className="text-cyan-200">{session.summary.actualCarbs} g genoteerd</span>
          </div>
          <progress aria-label="Voortgang training" className="h-2 w-full accent-cyan-300" max={session.plan.sessionDurationMin * 60} value={session.elapsedSeconds}/>
          <p>{session.liveSessionStatus === "finished" ? "Training afgerond" : session.liveSessionStatus === "paused" ? "Gepauzeerd" :
            nextTrigger ? "Volgende portie van 30 g over " + formatElapsed(secondsToNextAction) : "Geen volgende portie gepland"}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {session.liveSessionStatus === "idle" && <ActionButton onClick={session.startSession}>Start live session</ActionButton>}
            {session.isRunning && <>
              <ActionButton onClick={session.pauseSession}>Pauzeer</ActionButton>
              <ActionButton onClick={() => session.logPortion(15)}>Noteer 15 g</ActionButton>
              <ActionButton onClick={session.takeCarbs}>Noteer 30 g</ActionButton>
            </>}
            {!!session.intakeEvents.length && session.liveSessionStatus !== "finished" &&
              <ActionButton onClick={session.undoIntake}>Laatste inname ongedaan maken</ActionButton>}
            {session.liveSessionStatus === "paused" && <ActionButton onClick={session.resumeSession}>Hervat</ActionButton>}
            {(session.isRunning || session.liveSessionStatus === "paused") &&
              <ActionButton onClick={session.finishSession}>Afronden en bewaren</ActionButton>}
            {session.liveSessionStatus === "finished" && <a className="py-3 text-cyan-200 underline" href="/#log">Bekijk historiek</a>}
          </div>
          {session.intakeEvents.length > 0 && <p className="text-sm text-slate-300">Laatste innames · {session.intakeEvents.slice(-4).map(e => e.amount + " g na " + e.minute + " min").join(" · ")}</p>}
          <p className="text-sm text-cyan-100" role="status">
            {binding?.state === "active" ? "Serverplanning actief. Pauzeren of afronden vraagt de server om te stoppen." :
              binding ? "Lokale meldingen onderbroken tot de server antwoordt." :
              "Telefoontimer. Hou de pagina open voor lokale meldingen."}
          </p>
          <p className="text-sm text-slate-300">{message}</p>
          {session.storageError && <p role="alert">{session.storageError}</p>}
        </section>}
        <PwaInstallPrompt />

        <section className="grid gap-5 xl:grid-cols-2">
          <NotificationRouteCard
            eyebrow="Level 1"
            title="Browser open required"
            status={browserStatus}
            message={
              browserStatus === "permission-granted"
                ? "Directe browser notifications staan aan. Deze route stopt als de tab of PWA niet meer actief draait."
                : browserStatus === "permission-denied"
                  ? "Notifications zijn geblokkeerd. Pas dit aan in je browserinstellingen."
                  : browserStatus === "unsupported"
                    ? "Browser notifications worden niet ondersteund op dit toestel."
                    : "Zet notificaties aan om lokale Level 1 alerts te ontvangen."
            }
          >
            <ActionButton onClick={enableBrowserNotifications}>
              Enable notifications
            </ActionButton>
            <ActionButton onClick={sendBrowserTestNotification}>
              Send test notification
            </ActionButton>
          </NotificationRouteCard>

          <PushNotificationManager />
        </section>

        <ServerReadinessPanel
          browserStatus={browserStatus}
          readiness={readiness}
          storageMode={serverStatus?.storageMode}
        />

        {!hasActiveSession ? (
          <section className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5">
            <div className="text-lg font-semibold text-amber-100">
              Geen actieve sessie
            </div>
            <p className="mt-2 text-sm leading-6 text-amber-100/80">
              Ga naar dashboard en start een sessie.
            </p>
            {session.calculationError ? (
              <p className="mt-2 text-sm text-amber-100/70">
                {session.calculationError}
              </p>
            ) : null}
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.22em] text-cyan-300">
                    Level 2 server scheduled Web Push
                  </div>
                  <div className="mt-2 text-lg font-semibold text-slate-100">
                    {binding?.state === "active" ? "Servermeldingen actief" : "Servermeldingen"}
                  </div>
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">
                    {serverMessage}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Start eerst de telefoontimer. Web Push neemt de resterende meldingen over en werkt ook met een gesloten pagina. Pauzeren of afronden vraagt de server om te stoppen. Wacht op bevestiging. Na hervatten kies je opnieuw. Pauzeer je zelfstandige horloge apart.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:min-w-[380px]">
                  <ActionButton
                    onClick={startLevel2ServerSession}
                    disabled={Boolean(binding) || !session.isRunning || !nextTrigger || secondsToNextAction <= 0}
                  >
                    Plan servermeldingen
                  </ActionButton>
                  <ActionButton
                    onClick={() => { if (binding) void stopLevel2ServerSession(binding); }}
                    disabled={binding?.state !== "active"}
                  >
                    Stop servermeldingen
                  </ActionButton>
                </div>
              </div>
              <div className="mt-5 grid gap-3 md:grid-cols-5">
                <Metric label="Opslag" value={serverStatus?.storageMode ?? "unknown"} />
                <Metric
                  label="Gepland"
                  value={String(serverStatus?.scheduledCount ?? serverEventCounts.scheduled)}
                />
                <Metric
                  label="Mislukt"
                  value={String(serverStatus?.failedCount ?? serverEventCounts.failed)}
                />
                <Metric
                  label="Verzonden"
                  value={String(serverStatus?.sentCount ?? serverEventCounts.sent)}
                />
                <Metric
                  label="Volgende servermelding"
                  value={
                    nextServerEvent
                      ? `${formatTimeDistance(nextServerEvent.triggerAt)} · ${nextServerEvent.tag}`
                      : "Geen"
                  }
                />
              </div>
            </section>

            <section className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
              <div className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-5">
                <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                  Actieve tijd
                </div>
                <div className="mt-3 text-5xl font-semibold text-slate-50">
                  {formatElapsed(session.elapsedSeconds)}
                </div>
                <div className="mt-2 text-sm text-slate-500">
                  {session.isRunning ? binding ? "Telefoon met serverplanning" : "Telefoon" : session.liveSessionStatus === "paused" ? "Pauze" : session.liveSessionStatus === "finished" ? "Afgerond" : "Klaar om te starten"}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-5">
                <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                  Volgende plancontrole
                </div>
                <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                  <div className="text-2xl font-semibold text-slate-50">
                    {nextTrigger ? nextTrigger.title : "Geen geplande melding"}
                  </div>
                  <div className="mt-2 text-sm leading-6 text-slate-400">
                    {nextTrigger
                      ? `${nextTrigger.body}. Over ${formatElapsed(secondsToNextAction)}.`
                      : "Er zijn geen verdere meldingen gepland."}
                  </div>
                  <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-sm text-slate-300">
                    {nextTrigger
                      ? `Minuut ${nextTrigger.minute} · ${nextTrigger.tag}`
                      : "Geen volgende melding."}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-5">
              <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
                Geplande meldingen
              </div>
              <div className="mt-1 text-sm text-slate-400">
                Dit schema volgt de geplande actieve tijd. Haal gemiste porties niet in.
              </div>

              <div className="mt-5 grid gap-3">
                {session.calculatedFuelingPlan?.triggers.map((trigger) => (
                  <TimelineRow
                    key={trigger.tag}
                    trigger={trigger}
                    status={eventStatuses[trigger.minute] ?? { browser: "pending" }}
                    serverEvent={serverEvents.find((event) => event.tag === trigger.tag)}
                  />
                ))}
              </div>
            </section>

            <WatchReadinessChecklist />
          </>
        )}
      </div>
    </main>
  );
}

function NotificationRouteCard({
  children,
  eyebrow,
  message,
  status,
  title
}: {
  children: ReactNode;
  eyebrow: string;
  message: string;
  status: string;
  title: string;
}) {
  return (
    <section className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
            {eyebrow}
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-100">{title}</div>
          <div className={`mt-2 w-fit rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${resolveBrowserStatusClassName(status)}`}>
            {status}
          </div>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">
            {message}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    </section>
  );
}

function ServerReadinessPanel({
  browserStatus,
  readiness,
  storageMode
}: {
  browserStatus: BrowserNotificationStatus;
  readiness?: ServerSessionStatusResponse["readiness"];
  storageMode?: string;
}) {
  const warnings = [
    storageMode === "memory" ? "Storage mode is memory. Level 2 production blokkeert dit." : "",
    browserStatus === "permission-denied" ? "Notification permission is denied." : "",
    readiness && !readiness.hasActiveSubscription ? "Geen actieve server PushSubscription." : "",
    ...(readiness?.missing ?? []).map((item) => `Ontbreekt: ${item}`)
  ].filter(Boolean);

  if (warnings.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5">
      <div className="text-[10px] uppercase tracking-[0.22em] text-amber-200">
        Level 2 readiness
      </div>
      <div className="mt-2 text-lg font-semibold text-amber-100">
        Controleer server push setup
      </div>
      <div className="mt-3 grid gap-2">
        {warnings.map((warning) => (
          <div key={warning} className="text-sm text-amber-100/85">
            {warning}
          </div>
        ))}
      </div>
    </section>
  );
}

function WatchReadinessChecklist() {
  const items = [
    "Ik laat meldingen van FuelPlan toe in mijn browser.",
    "Ik zie een testmelding op mijn vergrendelde telefoon.",
    "Mijn horloge is gekoppeld en de begeleidende app mag browsermeldingen doorgeven.",
    "Ik heb gecontroleerd of de batterijbesparing of Niet storen de melding tegenhoudt.",
    "De testmelding verschijnt ook op mijn horloge. Ik gebruik maar één meldingsbron."
  ];

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-slate-950/40 p-5">
      <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">
        Telefoonmeldingen op je horloge testen
      </div>
      <div className="mt-4 grid gap-2">
        {items.map((item) => (
          <label key={item} className="flex gap-3 text-sm text-slate-300">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-cyan-300" />
            <span>{item}</span>
          </label>
        ))}
      </div>
    </section>
  );
}

function ActionButton({
  children,
  disabled,
  onClick
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void | Promise<unknown>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:border-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
    >
      {children}
    </button>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
      <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
        {label}
      </div>
      <div className="mt-1 truncate text-sm font-semibold text-slate-100">
        {value}
      </div>
    </div>
  );
}

function TimelineRow({
  serverEvent,
  status,
  trigger
}: {
  trigger: FuelingCoreTrigger;
  status: EventDeliveryState;
  serverEvent?: ServerSessionEvent;
}) {
  return (
    <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-950/50 p-4 lg:grid-cols-[80px_minmax(0,1fr)_130px_130px] lg:items-center">
      <div className="text-sm font-semibold text-cyan-200">
        {trigger.minute} min
      </div>
      <div>
        <div className="font-semibold text-slate-100">{trigger.body}</div>
        <div className="mt-1 text-xs text-slate-500">
          Geplande herinnering · {trigger.tag}
        </div>
      </div>
      <DeliveryPill label="Level 1" status={status.browser} />
      <div className="space-y-2">
        <ServerStatusPill status={serverEvent?.status ?? "not-planned"} />
        {serverEvent?.lastError ? (
          <div className="text-xs leading-5 text-rose-200">
            {serverEvent.lastError}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DeliveryPill({
  label,
  status
}: {
  label: "Level 1";
  status: DeliveryStatus;
}) {
  return (
    <div className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${resolveDeliveryStatusClassName(status)}`}>
      {label} {status}
    </div>
  );
}

function ServerStatusPill({ status }: { status: ServerEventDisplayStatus }) {
  return (
    <div className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${resolveServerEventStatusClassName(status)}`}>
      Level 2 {status}
    </div>
  );
}

async function sendBrowserNotification(title: string, body: string, tag: string) {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const registration = await registerServiceWorker();
      await registration.showNotification(title, {
        body,
        tag,
        icon: "/icons/fuelplan-icon-192.png",
        badge: "/icons/fuelplan-badge.svg",
        data: { url: "/live-session" },
        requireInteraction: true
      });
      return true;
    }

    new Notification(title, {
      body,
      tag,
      requireInteraction: true
    });
    return true;
  } catch {
    return false;
  }
}

async function registerServiceWorker() {
  return navigator.serviceWorker.register("/sw.js");
}

function createInitialStatuses(triggers: FuelingCoreTrigger[]) {
  return triggers.reduce<Record<string, EventDeliveryState>>((result, trigger) => {
    result[trigger.minute] = {
      browser: "pending"
    };
    return result;
  }, {});
}

function summarizeServerEvents(events: ServerSessionEvent[]) {
  return {
    scheduled: events.filter((event) => event.status === "scheduled").length,
    failed: events.filter((event) => event.status === "failed").length,
    sent: events.filter((event) => event.status === "sent").length
  };
}

function isNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;

  return `${minutes}:${restSeconds.toString().padStart(2, "0")}`;
}

function formatTimeDistance(timestamp: number) {
  const seconds = Math.max(0, Math.round((timestamp - Date.now()) / 1000));
  return formatElapsed(seconds);
}

function resolveBrowserStatusClassName(status: string) {
  if (status === "permission-granted") {
    return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "permission-needed") {
    return "border-amber-400/40 bg-amber-400/10 text-amber-200";
  }

  if (status === "permission-denied" || status === "unsupported") {
    return "border-rose-400/40 bg-rose-400/10 text-rose-200";
  }

  return "border-slate-600 bg-slate-900 text-slate-300";
}

function resolveSessionStatusClassName(status: string) {
  if (status === "running") {
    return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "finished") {
    return "border-cyan-400/40 bg-cyan-400/10 text-cyan-200";
  }

  if (status === "paused") {
    return "border-amber-400/40 bg-amber-400/10 text-amber-200";
  }

  return "border-slate-700 bg-slate-900 text-slate-300";
}

function resolveDeliveryStatusClassName(status: DeliveryStatus) {
  if (status === "sent") {
    return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "failed") {
    return "border-rose-400/40 bg-rose-400/10 text-rose-200";
  }

  if (status === "skipped") {
    return "border-slate-700 bg-slate-900 text-slate-300";
  }

  return "border-slate-700 bg-slate-900 text-slate-300";
}

function resolveServerEventStatusClassName(status: ServerEventDisplayStatus) {
  if (status === "sent") {
    return "border-emerald-400/40 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "failed") {
    return "border-rose-400/40 bg-rose-400/10 text-rose-200";
  }

  if (status === "cancelled" || status === "skipped") {
    return "border-slate-700 bg-slate-900 text-slate-300";
  }

  return "border-cyan-400/40 bg-cyan-400/10 text-cyan-200";
}
