"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PushNotificationManager } from "@/components/PushNotificationManager";
import { getPushAuthHeaders } from "@/lib/push/clientIdentity";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";
import { useFuelingSession } from "@/state/useFuelingSession";
import type { Reminder as FuelingCoreTrigger } from "@/engine/clockPlan";

type BrowserNotificationStatus =
  | "unsupported"
  | "permission-needed"
  | "permission-granted"
  | "permission-denied";
type DeliveryStatus = "pending" | "sent" | "failed" | "skipped";
type ServerEventStatus = "sending" | "scheduled" | "sent" | "failed" | "skipped" | "cancelled";

const AUTO_PUSH_KEY = "fuelplan.autoPush.v1";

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
  partial?: boolean;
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
  const [online, setOnline] = useState(true);
  const [localAlerts, setLocalAlerts] = useState(false);
  const [autoPush, setAutoPush] = useState(false);
  const autoStartRequested = useRef(false);
  const preference = "fuelplan.phoneAlerts.v1";
  function setAlerts(value: boolean) {
    setLocalAlerts(value);
    try {
      if (value) localStorage.setItem(preference, "on");
      else localStorage.removeItem(preference);
    } catch { setMessage("Deze instelling geldt alleen tot je herlaadt."); }
  }
  function readAutoPush() {
    let enabled = false;
    try { enabled = localStorage.getItem(AUTO_PUSH_KEY) === "on"; }
    catch { setServerMessage("De instelling voor automatische meldingen kon niet worden gelezen."); }
    setAutoPush(enabled);
    if (enabled) setAlerts(false);
    else autoStartRequested.current = false;
    return enabled;
  }
  function disableAutoPush() {
    autoStartRequested.current = false;
    try {
      localStorage.removeItem(AUTO_PUSH_KEY);
      setAutoPush(false);
    } catch { setMessage("Uitzetten is niet opgeslagen. Controleer je browseropslag."); }
    if (binding && binding.state !== "stopping") void stopLevel2ServerSession(binding);
  }
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const reconnect = () => {
      update();
      // Refresh eligibility for a manual retry without sending another plan.
      void refreshServerStatus();
    };
    const syncPreference = (event: StorageEvent) => {
      if (event.key === AUTO_PUSH_KEY || event.key === null) readAutoPush();
    };
    update();
    const automatic = readAutoPush();
    try {
      if (!automatic && localStorage.getItem(LIVE_KEY) && localStorage.getItem(preference) === "on" &&
          isNotificationSupported() && Notification.permission === "granted") setLocalAlerts(true);
      else localStorage.removeItem(preference);
    } catch { /* Storage failure is shown by the session hook. */ }
    window.addEventListener("offline", update);
    window.addEventListener("online", reconnect);
    window.addEventListener("storage", syncPreference);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("storage", syncPreference);
    };
  }, []);
  useEffect(() => {
    if (session.liveSessionStatus === "finished") setAlerts(false);
  }, [session.liveSessionStatus]);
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

  function startOrResume() {
    // Only a user action can arm a start. A restored timer must never post a new plan.
    autoStartRequested.current = readAutoPush();
    if (session.liveSessionStatus === "paused") session.resumeSession();
    else session.startSession();
  }

  useEffect(() => {
    // The timer hook persists the new anchor before this effect runs. A rapid
    // resume waits for the previous plan to be cancelled before replacing it.
    if (!session.isRunning) autoStartRequested.current = false;
    if (!autoStartRequested.current || binding?.state === "stopping") return;
    autoStartRequested.current = false;
    if (binding) return;
    if (!navigator.onLine) {
      setServerMessage("Geen meldingen gepland. Kies ‘Plan servermeldingen’ zodra je weer online bent.");
      return;
    }
    void startLevel2ServerSession();
  }, [session.isRunning, binding]);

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
    if (!serverSessionId && localAlerts) {
      void sendLevel1FuelingTrigger(dueTrigger);
    } else {
      setEventStatuses(previous => ({ ...previous, [dueTrigger.minute]: { browser: "skipped" } }));
    }
  }, [dueTrigger, serverSessionId, localAlerts]);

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

  const enableBrowserNotifications = async () => {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Deze browser ondersteunt geen telefoonmeldingen.");
      return false;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      setBrowserStatus("permission-granted");
      setMessage("Hou deze pagina open voor meldingen.");
      void refreshServerStatus(serverSessionId ?? undefined);
      return true;
    }

    if (permission === "denied") {
      setBrowserStatus("permission-denied");
      setMessage("Meldingen zijn geblokkeerd in de browserinstellingen.");
      return false;
    }

    setBrowserStatus("permission-needed");
    setMessage("Geef toestemming om meldingen te ontvangen.");
    return false;
  };

  const sendBrowserTestNotification = async () => {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Deze browser ondersteunt geen telefoonmeldingen.");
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
        ? "Testmelding verzonden."
        : "Testmelding mislukt. Controleer de browserinstellingen."
    );
    updateBrowserStatusFromPermission();
  };

  async function startLevel2ServerSession() {
    if (!session.isRunning || !session.calculatedFuelingPlan || binding) return;
    let pending: ServerBinding | null = null;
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
      // Persist the handle synchronously before the first await. Repeated clicks,
      // a reload and a manual start all see the same pending plan.
      const request: ServerBinding = { id, anchor, requestedAt: Date.now(), state: "starting" };
      saveBinding(request);
      pending = request;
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
        setServerMessage("Geen servermeldingen gepland. De timer loopt verder. Controleer Web Push en kies ‘Plan servermeldingen’ om opnieuw te proberen.");
        return;
      }
      if (result.sessionId !== id || !Number.isSafeInteger(result.scheduledEventCount) ||
          result.scheduledEventCount < 1 || result.scheduledEventCount > timeline.length ||
          timerAnchor() !== anchor) throw Error();
      const partial = result.failedScheduleCount > 0 || result.scheduledEventCount < timeline.length;
      saveBinding({ ...pending, state: "active", partial });
      setAlerts(false);
      setServerMessage(partial
        ? "Enkele meldingen ontbreken. Bekijk je tijdschema. Stop eerst de huidige planning als je opnieuw wil plannen."
        : "De server heeft de resterende meldingen gepland.");
    } catch {
      if (pending) {
        // A late network error from before a pause must not overwrite a new plan.
        if (attemptedStop.current === pending.id) return;
        try { if (readBinding()?.id !== pending.id) return; } catch { /* Still try to cancel. */ }
        // A dropped response may still have created a server plan.
        await stopLevel2ServerSession(pending, true);
      } else {
        setServerMessage("Starten mislukt. Controleer de browseropslag en de verbinding.");
      }
    }
  }

  async function stopLevel2ServerSession(plan: ServerBinding, unconfirmedStart = false) {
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
      setServerMessage(unconfirmedStart
        ? "Start niet bevestigd. Servermeldingen gestopt. Kies ‘Plan servermeldingen’ om opnieuw te proberen."
        : "Servermeldingen gestopt.");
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

    setMessage(browserSent ? "Telefoonmelding verzonden." : "Melding mislukt. Hou het tijdschema in beeld.");
  }

  function updateBrowserStatusFromPermission() {
    if (!isNotificationSupported()) {
      setBrowserStatus("unsupported");
      setMessage("Deze browser ondersteunt geen telefoonmeldingen.");
      return;
    }

    if (Notification.permission === "granted") {
      setBrowserStatus("permission-granted");
      return;
    }

    if (Notification.permission === "denied") {
      setBrowserStatus("permission-denied");
      setMessage("Meldingen zijn geblokkeerd in de browserinstellingen.");
      return;
    }

    setBrowserStatus("permission-needed");
  }

  const running = session.isRunning;
  const finished = session.liveSessionStatus === "finished";
  const paused = session.liveSessionStatus === "paused";
  const scheduled = session.calculatedFuelingPlan?.triggers ?? [];
  const current = running && scheduled.some(t => t.minute === session.elapsedMinute);
  const serverState = serverStatus?.session?.status;
  const channel = binding?.state === "active" ?
    (serverState && serverState !== "active" ? "Serverplanning beëindigd · controleer je tijdschema" :
      binding.partial || serverStatus?.failedCount ? "Serverplanning deels actief · controleer je tijdschema" : "Serverplanning actief") :
    binding ? "Serverbevestiging in afwachting" :
    autoPush && !running && scheduled.length > 0 ? (paused ? "Automatische meldingen bij het hervatten" : "Automatische meldingen bij de start") :
    localAlerts && browserStatus === "permission-granted" ? "Telefoonmeldingen aan · hou deze pagina open" :
    "Meldingen uit · alleen het scherm";
  return (
    <main className="fp-shell fp-live" aria-label="Livecoach">
      <header className="fp-header">
        <a href="/" className="fp-text-link">← Home</a>
        <span className="font-bold">Fuel<span className="text-cyan-300">Plan</span></span>
      </header>
      <div className="fp-content fp-narrow space-y-4">
        {binding?.state === "stopping" && <section className="fp-notice space-y-3" role="alert">
          <p>{stopFailed ? "Stop niet bevestigd. Servermeldingen kunnen nog aankomen. Bij verbinding proberen we opnieuw." : "We stoppen de servermeldingen. Een melding onderweg kan nog aankomen."}</p>
          {stopFailed && <button className="fp-secondary" onClick={() => stopLevel2ServerSession(binding)}>Opnieuw stoppen</button>}
        </section>}
        {!hasActiveSession ? <section className="fp-card space-y-3">
          <h1 className="fp-title">Livecoach</h1>
          {session.calculationStatus === "idle" ? <p>Je plan laden…</p> :
          <><p className="fp-copy">{session.calculationError || "Geen actieve sessie."}</p>
          <a href="/" className="fp-primary">Maak een loopplan op Home</a></>}
        </section> : <>
          <section className="fp-card space-y-4">
            <div className="fp-hero space-y-2">
              <p className="fp-kicker">Echte training · {session.plan.sessionDurationMin} min</p>
              <h1 className="fp-title">{finished ? "Training afgerond" : paused ? "Gepauzeerd" : running ? "Je bent onderweg" : "Klaar om te lopen?"}</h1>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <span className="text-5xl font-bold tabular-nums tracking-tight">{formatElapsed(session.elapsedSeconds)}</span>
                <span className="text-base font-semibold text-cyan-100">{session.summary.actualCarbs} g genoteerd</span>
              </div>
              <progress className="block h-2 w-full accent-cyan-300" aria-label="Voortgang training"
                value={session.elapsedSeconds} max={session.plan.sessionDurationMin * 60}/>
            </div>
            {session.offlinePlan && <p className="fp-copy">Enkel tijdschema op dit toestel. Geen verbruiksberekening.</p>}
            {!online && <p className="fp-notice" role="status">Offline. De timer loopt op dit toestel. Servermeldingen kunnen uitblijven.</p>}
            {!finished && <div className="space-y-2">
              <p className="font-semibold">{current ? "Plancontrole · 30 g voorzien" :
                nextTrigger ? "Volgende portie van 30 g over " + formatElapsed(secondsToNextAction) :
                  "Geen volgende portie gepland"}</p>
              <p className="fp-copy" role="status">{channel}</p>
              {!running && !paused && <p className="fp-copy">De klok loopt in echte tijd. Registreer je ook op je horloge? Start en pauzeer die activiteit apart.</p>}
            </div>}
            {session.liveSessionStatus === "idle" &&
              <button className="fp-primary" onClick={startOrResume}>Start echte training</button>}
            {running && <div className="space-y-3">
              <button className="fp-primary" onClick={session.pauseSession}>Pauzeer</button>
              <div className="grid grid-cols-2 gap-2">
                <button className="fp-secondary" onClick={() => session.logPortion(15)}>Noteer 15 g</button>
                <button className="fp-secondary" onClick={session.takeCarbs}>Noteer 30 g</button>
              </div>
              <p className="fp-copy">Noteer alleen wat je innam. Haal gemiste porties niet in.</p>
            </div>}
            {paused && <button className="fp-primary" onClick={startOrResume}>Hervat</button>}
            {session.intakeEvents.length > 0 && <div>
              <p className="fp-copy">{session.intakeEvents.slice(-4).map(e => e.amount + " g na " + e.minute + " min").join(" · ")}</p>
              {!finished && <button className="fp-text-link" onClick={session.undoIntake}>Laatste inname ongedaan maken</button>}
            </div>}
            {(running || paused) && <button className="fp-secondary w-full" onClick={session.finishSession}>Afronden en bewaren</button>}
            {finished && <>
              <p className="fp-copy">Je hebt {session.summary.actualCarbs} g genoteerd. Zet ook je horloge stil.</p>
              <a className="fp-primary" href="/#history">Bekijk historiek</a>
            </>}
            {session.storageError && <p className="fp-notice" role="alert">{session.storageError}</p>}
            {serverMessage && (binding || serverMessage !== "De telefoon volgt je plan.") && <p className="fp-copy" role="status">{serverMessage}</p>}
          </section>
          {!finished && <section className="fp-card space-y-3">
            <h2 className="text-xl font-bold">Waar wil je een seintje?</h2>
            {autoPush ? <div className="space-y-2">
              <p className="fp-copy">FuelPlan plant je meldingen bij elke start en na elke pauze. Wacht op de bevestiging voor je de app sluit.</p>
              <button className="fp-text-link" onClick={disableAutoPush}>Automatische meldingen uitzetten</button>
            </div> : <a href="/#log" className="fp-text-link">Meldingen en horloge instellen</a>}
            {scheduled.length > 0 && <>
              {!autoPush && <button className="fp-secondary w-full" disabled={!!binding || browserStatus === "unsupported" || browserStatus === "permission-denied"}
                onClick={async () => {
                  const enabled = !localAlerts && await enableBrowserNotifications();
                  setAlerts(enabled);
                  if (!enabled && localAlerts) setMessage("Telefoonmeldingen staan uit.");
                }}>
                {localAlerts ? "Telefoonmeldingen uitzetten" : "Telefoonmeldingen aanzetten"}
              </button>}
              <p className="fp-copy" role="status">{message}</p>
              {localAlerts && !binding && <button className="fp-text-link" onClick={sendBrowserTestNotification}>Test telefoonmelding</button>}
              <details className="fp-details">
                <summary>Web Push instellen</summary>
                <div className="space-y-3">
                  <p className="fp-copy">De server kan ook bij een gesloten pagina melden. Bekijk eerst de testmelding op je telefoon. Bezorging op een horloge hangt af van de koppeling.</p>
                  <PushNotificationManager onChange={() => {
                    readAutoPush();
                    void refreshServerStatus(serverSessionId);
                  }} locked={!!binding}/>
                </div>
              </details>
              <div className="space-y-2">
                {binding?.state === "active" ? <button className="fp-secondary w-full" onClick={() => stopLevel2ServerSession(binding)}>Stop servermeldingen</button> :
                  <button className="fp-secondary w-full" disabled={!!binding || !running || !nextTrigger || secondsToNextAction <= 0 || !online || !readiness?.ok}
                    onClick={startLevel2ServerSession}>Plan servermeldingen</button>}
                <p className="fp-copy">{binding ? (autoPush
                  ? "Bij een pauze of op het einde stopt de planning. Wacht op de bevestiging."
                  : "Pauze en einde vragen een stop. Wacht op bevestiging. Kies opnieuw na hervatten.") :
                  !readiness?.ok ? "Servermeldingen zijn nog niet beschikbaar. De timer werkt ook zonder Web Push." :
                  !running ? (autoPush ? "Je kan de training starten of hervatten." : "Start eerst de training om meldingen te plannen.") :
                  "Bij inschakelen neemt de server de resterende meldingen over."}</p>
              </div>
            </>}
          </section>}
          {scheduled.length > 0 && <details className="fp-card fp-details">
            <summary>Je tijdschema · {scheduled.length} × 30 g</summary>
            <ul className="divide-y divide-slate-700">
              {scheduled.map(t => {
                const event = serverEvents.find(e => e.tag === t.tag);
                const past = t.minute * 60 <= session.elapsedSeconds;
                const label = event ? eventLabels[event.status] : eventStatuses[t.minute]?.browser === "sent" ? "Gemeld" :
                  past ? "Voorbij" : finished ? "Vervallen" : "Gepland";
                return <li className="flex justify-between gap-2 py-3 text-sm" key={t.tag}><span>Na {t.minute} min · 30 g</span><span>{label}</span></li>;
              })}
            </ul>
          </details>}
        </>}
        <a href="/#log" className="fp-text-link">FuelPlan installeren</a>
      </div>
    </main>
  );
}

const eventLabels: Record<ServerEventStatus, string> = {
  scheduled: "Gepland", sending: "Onderweg", sent: "Verzonden", failed: "Mislukt",
  skipped: "Overgeslagen", cancelled: "Gestopt"
};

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
        requireInteraction: false
      });
      return true;
    }

    new Notification(title, {
      body,
      tag,
      requireInteraction: false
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

function isNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;

  return `${minutes}:${restSeconds.toString().padStart(2, "0")}`;
}
