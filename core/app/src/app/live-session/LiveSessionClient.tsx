"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { sports, sportOf } from "@/engine/fuelingEngine";
import { Pulse } from "@/components/Pulse";
import { Brand, Icon } from "@/ui/Navigation";
import "./live.css";
import { PushNotificationManager } from "@/components/PushNotificationManager";
import { getPushAuthHeaders } from "@/lib/push/clientIdentity";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";
import { useFuelingSession } from "@/state/useFuelingSession";
import type { Reminder as FuelingCoreTrigger } from "@/engine/clockPlan";

function portion(t: FuelingCoreTrigger) {
  return [t.carbDoseG ? t.carbDoseG + " g" : "", t.drink ?
    (t.drinkMl ? t.drinkMl + " ml bij dorst" : "Dorstcheck") : ""].filter(Boolean).join(" + ");
}

function loggedLabel(event: { type: string; amount: number }) {
  if (event.type === "skip") return "Overgeslagen";
  if (event.type === "hydration") return event.amount ? event.amount + " ml" : "Gedronken";
  return event.amount + " g";
}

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
    "Voor telefoonmeldingen moet de app open blijven."
  );
  const [eventStatuses, setEventStatuses] = useState<
    Record<string, EventDeliveryState>
  >({});
  const [binding, setBinding] = useState<ServerBinding | null>(null);
  const serverSessionId = binding?.id;
  const [serverStatus, setServerStatus] =
    useState<ServerSessionStatusResponse | null>(null);
  const [serverMessage, setServerMessage] = useState("");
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
    } catch { setServerMessage("Uitzetten is niet opgeslagen. Controleer je browseropslag."); }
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
        if (active) setServerMessage("Meldingen hersteld.");
      }
    } catch { setServerMessage("Controleer je lokale opslag om meldingen te plannen."); }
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
      setServerMessage("Geen meldingen gepland. Kies ‘Plan meldingen’ zodra je weer online bent.");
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
      "Kijk of deze melding ook op je pols verschijnt.",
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
          eventType: !trigger.drink ? "carb" : trigger.carbDoseG ? "both" : "drink", title: trigger.title, body: trigger.body,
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
      setServerMessage("");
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
        setServerMessage("Geen meldingen ingepland. Open ‘Meldingen beheren’ en probeer opnieuw. Je timer loopt verder.");
        return;
      }
      if (result.sessionId !== id || !Number.isSafeInteger(result.scheduledEventCount) ||
          result.scheduledEventCount < 1 || result.scheduledEventCount > timeline.length ||
          timerAnchor() !== anchor) throw Error();
      const partial = result.failedScheduleCount > 0 || result.scheduledEventCount < timeline.length;
      saveBinding({ ...pending, state: "active", partial });
      setAlerts(false);
      setServerMessage(partial
        ? "Stop de huidige planning voor je opnieuw probeert."
        : "");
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
        ? "Start niet bevestigd. Geplande meldingen gestopt. Kies ‘Plan meldingen’ om opnieuw te proberen."
        : "Geplande meldingen gestopt.");
      void refreshServerStatus();
    } catch {
      setStopFailed(true);
      setServerMessage("Stop niet bevestigd. Er kunnen nog meldingen volgen.");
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
        setServerMessage("Status van je meldingen is niet beschikbaar.");
      } else {
        setServerMessage(previous => previous === "Status van je meldingen is niet beschikbaar." ? "" : previous);
      }
    } catch {
      if (!sessionId) return;
      try {
        const current = readBinding();
        if (current?.id === sessionId && current.state === "active")
          setServerMessage("Status van je meldingen is niet beschikbaar.");
      } catch { setServerMessage("Controleer je lokale opslag."); }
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
  const idle = session.liveSessionStatus === "idle";
  const scheduled = session.calculatedFuelingPlan?.triggers ?? [];
  const moment = running ? scheduled.find(t => t.minute === session.elapsedMinute) : undefined;
  const atMinute = session.intakeEvents.filter(e => e.minute === session.elapsedMinute);
  const needFood = moment?.carbDoseG && !atMinute.some(e => e.type === "carbs");
  const needDrink = moment?.drink && !atMinute.some(e => e.type === "hydration");
  const current = moment && !atMinute.some(e => e.type === "skip") && (needFood || needDrink)
    ? { ...moment, carbDoseG: needFood ? moment.carbDoseG : 0, drink: !!needDrink } : null;
  const duration = session.plan.sessionDurationMin;
  const planned = session.summary.carbTargetByNow;
  const foodCount = scheduled.filter(t => t.carbDoseG).length;
  const drinkCount = scheduled.filter(t => t.drink).length;
  const drinkLog = session.intakeEvents.filter(e => e.type === "hydration");
  const drinkTotal = session.plan.hydrationDoseMl ? session.summary.actualHydration + " ml" : drinkLog.length + "× gedronken";
  const counts = [foodCount ? foodCount + " × 30 g" : "", drinkCount ? drinkCount + "× drinken" : ""].filter(Boolean).join(" · ");
  const serverState = serverStatus?.session?.status;
  const channel = binding?.state === "active" ?
    (serverMessage === "Status van je meldingen is niet beschikbaar." ? serverMessage :
      serverState && serverState !== "active" ? "Geen meldingen meer gepland" :
      binding.partial || serverStatus?.failedCount ? "Enkele meldingen ontbreken. Bekijk je tijdschema." :
      serverMessage === "Meldingen hersteld." ? "Meldingen hersteld." : "Meldingen ingepland") :
    binding ? (binding.state === "stopping" ? (stopFailed ? "Stop nog niet bevestigd" : "Meldingen stoppen…") : "Even wachten op de bevestiging…") :
    autoPush && !running ? (paused ? "Automatische meldingen bij het hervatten" : "Automatische meldingen bij de start") :
    localAlerts && browserStatus === "permission-granted" ? "Meldingen aan zolang de app open is" :
    "Meldingen uit · alleen het scherm";

  const finish = useRef<HTMLDialogElement>(null);
  const controls = useRef<HTMLHeadingElement>(null);
  const last = session.intakeEvents.at(-1);
  const timer = formatTime(idle ? duration * 60 : session.elapsedSeconds);
  const progress = Math.min(1, session.elapsedSeconds / (duration * 60));
  useEffect(() => {
    if (!finished) return;
    finish.current?.close();
    controls.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [finished]);
  return (
    <main className="fp-shell fp-live" aria-label="Livecoach">
      <header className="fp-header">
        <Brand href="/#home"/>
        <a href="/#home" className="lc-home"><Icon name="back" size={18}/> Home</a>
      </header>
      <div className="fp-content fp-narrow space-y-3">
        {binding?.state === "stopping" && <section className="fp-notice space-y-3" role="alert">
          <p>{stopFailed ? "Stop niet bevestigd. Er kunnen nog meldingen volgen. We proberen opnieuw zodra je online bent." : "Meldingen stoppen… Een melding die al onderweg is, kan nog aankomen."}</p>
          {stopFailed && <button className="fp-secondary" onClick={() => stopLevel2ServerSession(binding)}>Opnieuw stoppen</button>}
        </section>}
        {!hasActiveSession ? <section className="fp-card space-y-3">
          <h1 className="fp-title">Livecoach</h1>
          {session.calculationStatus === "idle" ? <p>Je plan laden…</p> :
          <><p className="fp-copy">{session.calculationError || "Geen actieve sessie."}</p>
          <a href="/" className="fp-primary">Maak een trainingsplan op Home</a>
          <a href="/#log" className="fp-text-link">FuelPlan installeren</a></>}
        </section> : <>
          <section className="fp-card lc-panel" data-state={session.liveSessionStatus}>
            <div className="lc-status">
              <h1 tabIndex={-1} ref={controls} className="fp-kicker">
                {finished ? "Training afgerond" : paused ? "Gepauzeerd" : running ? "Training bezig" : "Klaar voor de start?"}
              </h1>
              <span>{idle ? sports[sportOf(session.input.sport)] : duration + " min gepland"}</span>
            </div>
            <div className="lc-stopwatch">
              <p className={timer.length > 5 ? "lc-time lc-hours" : "lc-time"} role="timer">{timer}</p>
              <p className="lc-caption">{idle ? "Geplande tijd" : "Actieve tijd"}</p>
            </div>
            {!idle && <div className="lc-progress" role="progressbar" aria-label="Voortgang training"
              aria-valuenow={session.elapsedSeconds} aria-valuemax={duration * 60} aria-valuemin={0}
              aria-valuetext={timer + " van " + duration + " minuten"}>
              <span style={{ width: progress * 100 + "%" }}/>
              {scheduled.length <= 16 && scheduled.map(t =>
                <i className={t.minute <= session.elapsedMinute ? "passed" : ""} key={t.minute} style={{left: (100*t.minute/duration) + "%"}}/>)}
            </div>}
            {finished ? <>
              <div className="lc-total">
                <div><strong>{session.summary.actualCarbs} g</strong>Genoteerd</div>
                <div><strong>{planned} g</strong>Gepland tot nu</div>
              </div>
              {drinkCount > 0 && <p className="lc-water">Genoteerd · {drinkTotal}</p>}
              <p className="fp-copy">Registreerde je ook op je horloge? Stop daar dan de activiteit.</p>
              <a className="fp-primary" href="/#history">Bekijk historiek</a>
            </> : <>
              <div className={"lc-next" + (current ? " lc-due" : "")}>
                <Icon name={(current ?? nextTrigger)?.drink ? "water" : "fuel"}/>
                {current ? <p role="status">Nu gepland <strong>{portion(current)}</strong></p> :
                  nextTrigger ? <p><span>{nextTrigger.drink ? portion(nextTrigger) : (idle ? "Eerste" : "Volgende") + " portie van 30 g"} {idle ? "na" : "over"}</span> <strong>{idle ? nextTrigger.minute + " min" : formatTime(secondsToNextAction)}</strong></p> :
                    <p>{scheduled.length ? "Geen volgende portie gepland" : "Geen eetmomenten gepland"}</p>}
              </div>
              {idle && <>
                <p className="fp-copy">
                  {scheduled.length > 0 && <strong>{counts} voorzien. </strong>}
                  {session.input.sport === "triathlon" && "Start pas na het zwemmen. "}
                  Registreer je ook op je horloge? Start daar je activiteit.
                </p>
                <button className="fp-primary lc-action" onClick={startOrResume}>
                  <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 2v16l13-8z" fill="currentColor"/></svg>
                  Start training
                </button>
              </>}
              {(running || paused) && <>
                <div className="lc-record">
                  <p role="status">{session.summary.actualCarbs} g genoteerd
                    {!!drinkCount && <span className="lc-water"> · {drinkTotal}</span>}</p>
                  {last && <button className="lc-undo" aria-label="Laatste inname ongedaan maken" onClick={session.undoIntake}>
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m7 3-5 5 5 5M3 8h9a5 5 0 0 1 0 10h-2"/>
                    </svg>
                    {loggedLabel(last)} wissen
                  </button>}
                </div>
                {running && <div className="lc-portions">
                  {([15, 30] as const).map(amount =>
                    <button className="fp-secondary" key={amount} aria-label={"Noteer " + amount + " g"}
                      onClick={() => session.logPortion(amount)}>+ {amount} g</button>)}
                  {!!drinkCount && <button className="fp-secondary lc-drink" aria-label="Gedronken" onClick={session.logDrink}>
                    <Icon name="water" size={18}/> Gedronken{session.plan.hydrationDoseMl ? " · " + session.plan.hydrationDoseMl + " ml" : ""}
                  </button>}
                </div>}
                {current && <button className="fp-text-link mx-auto" onClick={session.skipReminder}>Dit moment overslaan</button>}
                {running && <p className="lc-note">Noteer enkel wat je innam. Haal niets in.</p>}
                <button className="fp-primary lc-action" onClick={paused ? startOrResume : session.pauseSession}>
                  <svg aria-hidden="true" viewBox="0 0 20 20"><path d={paused ? "M4 2v16l13-8z" : "M4 3h4v14H4zM12 3h4v14h-4z"} fill="currentColor"/></svg>
                  {paused ? "Hervat" : "Pauzeer"}
                </button>
                <button className="lc-end" aria-haspopup="dialog" onClick={() => finish.current?.showModal()}>Afronden en bewaren</button>
              </>}
            </>}
            {session.storageError && <p className="fp-notice" role="alert">{session.storageError}</p>}
            {!online && !finished && <p className="fp-notice" role="status">Je bent offline. De timer werkt op je telefoon. Meldingen kunnen uitblijven.</p>}
            {serverMessage && (finished || serverMessage !== channel) && serverMessage !== "Meldingen hersteld." && binding?.state !== "stopping" &&
              <p className="fp-copy" role="status">{serverMessage}</p>}
          </section>
          {!finished && <Pulse/>}
          {!finished && scheduled.length > 0 && <section className="fp-card lc-settings">
            <div className="lc-channel" role="status">
              <Icon name="bell"/>
              <span>{channel}</span>
            </div>
            {idle && <p className="fp-copy">{autoPush ?
              "Wacht na de start op ‘Meldingen ingepland’ voor je afsluit." :
              "Wil je seintjes als de app dicht is? Test eerst je horloge."}</p>}
            {idle && !autoPush && <a href="/#log" className="fp-text-link">Meldingen en horloge instellen</a>}
            <details className="fp-details">
              <summary>Meldingen beheren</summary>
              <p className="fp-copy mb-3">Op ondersteunde toestellen kan je rechtstreeks in een geplande melding bevestigen of overslaan. Kies bij een dubbel seintje alleen ‘Beide genomen’ als je beide porties nam. Je kan ook apart registreren in de livecoach.</p>
              <div className="space-y-3">
                {autoPush ? <button className="fp-secondary w-full" onClick={disableAutoPush}>Automatische meldingen uitzetten</button> :
                  <button className="fp-secondary w-full" disabled={!!binding || browserStatus === "unsupported" || browserStatus === "permission-denied"}
                    onClick={async () => {
                      const enabled = !localAlerts && await enableBrowserNotifications();
                      setAlerts(enabled);
                      if (!enabled && localAlerts) setMessage("Telefoonmeldingen staan uit.");
                    }}>
                    {localAlerts ? "Telefoonmeldingen uitzetten" : "Telefoonmeldingen aanzetten"}
                  </button>}
                {!autoPush && <p className="fp-copy" role="status">{message}</p>}
                {localAlerts && !binding && <button className="fp-text-link" onClick={sendBrowserTestNotification}>Test telefoonmelding</button>}
                <div className="lc-manual space-y-3">
                  <h2 className="font-bold">Met de app gesloten</h2>
                  <p className="fp-copy">{binding ? "Bij een pauze of op het einde stopt de planning. Wacht op de bevestiging." :
                    !readiness?.ok ? "Online meldingen zijn nog niet beschikbaar. De timer blijft bruikbaar." :
                    !running ? (autoPush ? "Meldingen volgen bij de start of na een pauze." : "Start je training voor je meldingen plant.") :
                    "Plan alleen de resterende momenten. Je hebt internet nodig."}</p>
                  {binding?.state === "active" ? <button className="fp-secondary w-full" onClick={() => stopLevel2ServerSession(binding)}>Stop geplande meldingen</button> :
                    <button className="fp-secondary w-full" disabled={!!binding || !running || !nextTrigger || secondsToNextAction <= 0 || !online || !readiness?.ok}
                      onClick={startLevel2ServerSession}>Plan meldingen</button>}
                  <details className="fp-details">
                    <summary>Web Push instellen</summary>
                    <PushNotificationManager onChange={() => {
                      readAutoPush();
                      void refreshServerStatus(serverSessionId);
                    }} locked={!!binding}/>
                  </details>
                </div>
                {idle && <a href="/#log" className="fp-text-link">FuelPlan installeren</a>}
              </div>
            </details>
          </section>}
          {scheduled.length > 0 && <details className="fp-card fp-details lc-list">
            <summary>Je tijdschema · {counts}</summary>
            <ul>
              {scheduled.map(t => {
                const event = serverEvents.find(e => e.tag === t.tag);
                const past = t.minute * 60 <= session.elapsedSeconds;
                const label = event ? eventLabels[event.status] : eventStatuses[t.minute]?.browser === "sent" ? "Gemeld" :
                  past ? "Voorbij" : finished ? "Vervallen" : "Gepland";
                return <li key={t.tag}><span>Na {t.minute} min · {portion(t)}</span><span>{label}</span></li>;
              })}
            </ul>
          </details>}
          {last && <details className="fp-card fp-details lc-list">
            <summary>Je innames · {session.intakeEvents.length}</summary>
            <ul>{session.intakeEvents.slice().reverse().map(e =>
              <li key={e.id}><span>Na {e.minute} min</span><strong>{loggedLabel(e)}</strong></li>)}</ul>
          </details>}
          {session.offlinePlan && <p className="fp-copy">Enkel tijdschema op dit toestel. Geen verbruiksberekening.</p>}
          <dialog className="lc-confirm" ref={finish} aria-labelledby="lc-confirm-title" aria-describedby="lc-confirm-copy">
            <h2 className="fp-title" id="lc-confirm-title">Training afronden?</h2>
            <p id="lc-confirm-copy" className="fp-copy">Je bewaart {session.summary.actualCarbs} g{drinkCount > 0 && " en " + drinkTotal} in je historiek. {running ? "Je timer loopt door tot je bevestigt." : "Je timer staat op pauze."}</p>
            <button className="fp-secondary w-full" onClick={() => finish.current?.close()}>Annuleren</button>
            <button className="fp-primary" onClick={() => {
              finish.current?.close();
              session.finishSession();
            }}>Ja, bewaar training</button>
          </dialog>
        </>}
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

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const two = (n: number) => String(n).padStart(2, "0");
  return (hours ? hours + ":" : "") + two(Math.floor(seconds / 60) % 60) + ":" + two(seconds % 60);
}
