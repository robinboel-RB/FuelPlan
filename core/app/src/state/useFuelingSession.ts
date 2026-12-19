"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LIVE_KEY, recordActivity } from "./history";
import { clockPlan, clockSummary, type SessionPlan, type Reminder } from "@/engine/clockPlan";
import { applyAnswers, collectAnswers } from "./notificationActions";
import { readPending } from "./wrist";
import {
  CoachInput, sports, sportOf,
  createFuelPlanWatchOutput,
  DEFAULT_COACH_INPUT,
  IntakeEvent,
  buildFuelingCoreInput,
  calculateSessionSummary,
  createCoachPlanFromFuelingCore,
  formatClockLabel,
  sanitizeCoachInput
} from "@/engine/fuelingEngine";
import type {
  FuelingCoreInput,
  FuelingCoreResult
} from "@/types/fuelingCore";

export const ACTIVE_SESSION_INPUT_KEY = "fuelplan.activeSessionInput.v2";
export const ACTIVE_FUELING_PLAN_KEY = "fuelplan.activeFuelingPlan.v2";

export type CalculationStatus = "idle" | "calculating" | "ready" | "error";
export type LiveSessionStatus = "idle" | "running" | "paused" | "finished";
export type CoachScreen = "setup" | "guidance";

interface FuelingCalculateResponse {
  ok: boolean;
  result?: FuelingCoreResult;
  error?: string;
}

interface UseFuelingSessionOptions {
  mode?: "dashboard" | "live";
  calculateEnabled?: boolean;
}

export function useFuelingSession(options: UseFuelingSessionOptions = {}) {
  const mode = options.mode ?? "dashboard";
  const calculateEnabled = options.calculateEnabled ?? true;
  const [screen, setScreen] = useState<CoachScreen>("setup");
  const [input, setInput] = useState<CoachInput>(DEFAULT_COACH_INPUT);
  const [calculatedFuelingPlan, setCalculatedFuelingPlan] =
    useState<SessionPlan | null>(null);
  const [calculationStatus, setCalculationStatus] =
    useState<CalculationStatus>("idle");
  const [calculationError, setCalculationError] = useState<string | null>(null);
  const [liveSessionStatus, setLiveSessionStatus] =
    useState<LiveSessionStatus>("idle");
  const [elapsedMinute, setElapsedMinute] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [firedTriggerMinutes, setFiredTriggerMinutes] = useState<number[]>([]);
  const [intakeEvents, setIntakeEvents] = useState<IntakeEvent[]>([]);
  const liveStartedAtMsRef = useRef<number | null>(null);
  const started = useRef<number | null>(null);
  const [storageError, setStorageError] = useState("");
  const calculationRequestIdRef = useRef(0);

  const isRunning = liveSessionStatus === "running";
  const sessionEndMinute = useMemo(
    () => Math.ceil(sanitizeCoachInput(input).segmentDurationMin),
    [input]
  );

  const calculate = useCallback(
    async (nextInput: CoachInput, nextIntakeEvents: IntakeEvent[] = []) => {
      const requestId = calculationRequestIdRef.current + 1;
      calculationRequestIdRef.current = requestId;
      setCalculationStatus("calculating");
      setCalculationError(null);

      const payload = buildFuelingCoreInput(nextInput, nextIntakeEvents);
      const result = sportOf(nextInput.sport) !== "running" || navigator.onLine === false
        ? clockPlan(nextInput)
        : await requestFuelingPlan(payload).catch(() => clockPlan(nextInput));

      if (calculationRequestIdRef.current === requestId) {
        setCalculatedFuelingPlan(result);
        setCalculationStatus("ready");
      }

      return result;
    },
    []
  );

  useEffect(() => {
    if (mode !== "dashboard" || !calculateEnabled) {
      return;
    }

    calculationRequestIdRef.current++;
    setCalculationStatus("calculating");
    let isCancelled = false;
    const timeoutId = window.setTimeout(() => {
      void calculate(input, intakeEvents).catch((error) => {
        if (isCancelled) {
          return;
        }

        setCalculatedFuelingPlan(null);
        setCalculationStatus("error");
        setCalculationError(
          error instanceof Error ? error.message : "Fueling calculation failed"
        );
      });
    }, 250);

    return () => {
      isCancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [calculate, input, intakeEvents, mode, calculateEnabled]);

  const consumed = useRef<Awaited<ReturnType<typeof collectAnswers>>>(undefined);
  useEffect(() => {
    if (mode !== "live") return;
    let active = true;
    // Replay explicit actions before a restored, elapsed timer writes its final row.
    collectAnswers().catch(() => undefined).then(batch => {
      if (active) loadActiveSessionFromStorage(batch);
    });
    return () => { active = false; };
  }, [mode]);

  useEffect(() => {
    if (mode !== "live" || !isRunning || !calculatedFuelingPlan) return;
    let active = true;
    const sync = async () => {
      const batch = await collectAnswers().catch(() => undefined);
      if (!active || !batch || batch.anchor !== liveStartedAtMsRef.current) return;
      consumed.current = batch;
      setIntakeEvents(events => applyAnswers(events, calculatedFuelingPlan.triggers, batch.rows,
        batch.planId, batch.anchor, Date.now()));
    };
    const receive = (event: MessageEvent) => { if (event.data?.type === "fuelplan-answer") void sync(); };
    void sync();
    navigator.serviceWorker?.addEventListener("message", receive);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener("message", receive);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [mode, isRunning, calculatedFuelingPlan]);

  useEffect(() => {
    if (mode !== "live" || !started.current || !calculatedFuelingPlan) return;
    try {
      if (liveSessionStatus === "finished") {
        recordActivity({
          id: "phone-" + started.current, startMs: started.current, source: "Telefoon",
          sport: sports[sportOf(input.sport)], durationSeconds: Math.min(elapsedSeconds, sessionEndMinute * 60),
          distanceMeters: null, carbs: intakeEvents.reduce((sum,e) => sum + (e.type === "carbs" ? e.amount : 0), 0),
          planned: calculatedFuelingPlan.triggers.filter(t => t.minute * 60 <= elapsedSeconds).reduce((sum,t) => sum + t.carbDoseG, 0),
          waterMl: intakeEvents.reduce((sum,e) => sum + (e.type === "hydration" ? e.amount : 0), 0),
          drinks: intakeEvents.filter(e => e.type === "hydration").length,
          plannedDrinks: calculatedFuelingPlan.triggers.filter(t => t.drink && t.minute * 60 <= elapsedSeconds).length
        });
        localStorage.removeItem(LIVE_KEY);
      } else if (liveSessionStatus === "running" || liveSessionStatus === "paused") {
        localStorage.setItem(LIVE_KEY, JSON.stringify({
          started: started.current, anchor: liveStartedAtMsRef.current, elapsedSeconds,
          intakeEvents, firedTriggerMinutes
        }));
      }
      if (consumed.current) {
        void consumed.current.clear();
        consumed.current = undefined;
      }
    } catch { setStorageError("Opslaan mislukt. Houd de pagina open en noteer je inname zelf."); }
  }, [calculatedFuelingPlan, mode, liveSessionStatus, elapsedSeconds, intakeEvents, firedTriggerMinutes, sessionEndMinute]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const timerId = window.setInterval(() => {
      if (mode === "live") {
        if (liveStartedAtMsRef.current === null) {
          liveStartedAtMsRef.current = Date.now() - elapsedSeconds * 1000;
        }

        const nextElapsedSeconds = Math.floor(
          (Date.now() - liveStartedAtMsRef.current) / 1000
        );
        const nextElapsedMinute = Math.floor(nextElapsedSeconds / 60);

        setElapsedSeconds(Math.max(0, Math.min(nextElapsedSeconds, sessionEndMinute * 60)));
        setElapsedMinute(Math.min(nextElapsedMinute, sessionEndMinute));

        if (nextElapsedMinute >= sessionEndMinute) {
          setLiveSessionStatus("finished");
          liveStartedAtMsRef.current = null;
        }

        return;
      }

      setElapsedMinute((previous) => {
        const next = Math.min(previous + 1, sessionEndMinute);
        setElapsedSeconds(next * 60);

        if (next >= sessionEndMinute) {
          setLiveSessionStatus("finished");
        }

        return next;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [elapsedSeconds, isRunning, mode, sessionEndMinute]);

  const plan = useMemo(
    () => calculatedFuelingPlan && "clockOnly" in calculatedFuelingPlan
      ? clockSummary(input, elapsedMinute, isRunning, firedTriggerMinutes)
      : createCoachPlanFromFuelingCore(
        input,
        calculatedFuelingPlan,
        elapsedMinute,
        isRunning,
        firedTriggerMinutes,
        intakeEvents
      ),
    [
      calculatedFuelingPlan,
      elapsedMinute,
      firedTriggerMinutes,
      input,
      intakeEvents,
      isRunning
    ]
  );

  const summary = useMemo(
    () => calculateSessionSummary(plan, intakeEvents, elapsedMinute),
    [elapsedMinute, intakeEvents, plan]
  );
  const isCompleted = elapsedMinute >= sessionEndMinute;
  const nextPendingTrigger = useMemo(
    () => resolveNextPendingTrigger(calculatedFuelingPlan, firedTriggerMinutes),
    [calculatedFuelingPlan, firedTriggerMinutes]
  );
  const watchOutput = useMemo(
    () => createFuelPlanWatchOutput(undefined, plan),
    [plan]
  );

  const startSession = () => {
    if (mode === "live" && readPending()) {
      setStorageError("Rond je polstest eerst af bij Horloges. De training is nog niet gestart.");
      return;
    }
    if (mode === "live") started.current = Date.now();
    setScreen("guidance");
    setElapsedMinute(0);
    setElapsedSeconds(0);
    setFiredTriggerMinutes([]);
    setIntakeEvents([]);
    liveStartedAtMsRef.current = mode === "live" ? Date.now() : null;
    setLiveSessionStatus("running");
  };

  const syncElapsed = () => {
    const anchor = liveStartedAtMsRef.current;
    if (mode !== "live" || anchor === null) return;
    const seconds = Math.min(sessionEndMinute * 60, Math.max(elapsedSeconds, Math.floor((Date.now() - anchor) / 1000)));
    setElapsedSeconds(seconds);
    setElapsedMinute(Math.floor(seconds / 60));
  };

  const pauseSession = () => {
    syncElapsed();
    setLiveSessionStatus("paused");
    liveStartedAtMsRef.current = null;
  };

  const resumeSession = () => {
    if (!isCompleted) {
      liveStartedAtMsRef.current =
        mode === "live" ? Date.now() - elapsedSeconds * 1000 : null;
      setLiveSessionStatus("running");
    }
  };

  const resetSession = () => {
    if (mode === "live") {
      try { localStorage.removeItem(LIVE_KEY); } catch { setStorageError("Wissen mislukt."); }
      started.current = null;
    }
    setIntakeEvents([]);
    setElapsedMinute(0);
    setElapsedSeconds(0);
    setFiredTriggerMinutes([]);
    setLiveSessionStatus("idle");
    liveStartedAtMsRef.current = null;
  };

  const backToSetup = () => {
    setScreen("setup");
    resetSession();
    setIntakeEvents([]);
  };

  const appendEvent = (event: IntakeEvent) => {
    setIntakeEvents((previous) => previous.some(e => e.id === event.id) ? previous : [...previous, event]);
  };

  const markTriggerFired = (minute: number) => {
    setFiredTriggerMinutes((previous) =>
      previous.includes(minute) ? previous : [...previous, minute]
    );
  };

  const logPortion = (amount: 15 | 30) => {
    if (plan.dueCarbMinute !== null) {
      markTriggerFired(plan.dueCarbMinute);
    }

    appendEvent({
      id: `carbs-${Date.now()}-${intakeEvents.length}`,
      minute: elapsedMinute,
      clockLabel: formatClockLabel(elapsedMinute),
      type: "carbs",
      amount,
      unit: "g"
    });
  };

  const logDrink = () => {
    if (!isRunning || !input.drinkInterval) return;
    appendEvent({
      id: `water-${Date.now()}-${intakeEvents.length}`, minute: elapsedMinute,
      clockLabel: formatClockLabel(elapsedMinute), type: "hydration",
      amount: plan.hydrationDoseMl, unit: "ml"
    });
  };

  const skipReminder = () => {
    const trigger = calculatedFuelingPlan?.triggers.find(t => t.minute === elapsedMinute);
    if (!trigger || !isRunning) return;
    markTriggerFired(elapsedMinute);
    appendEvent({
      id: `skip-${Date.now()}`,
      minute: elapsedMinute,
      clockLabel: formatClockLabel(elapsedMinute),
      type: "skip",
      amount: 0,
      unit: "",
      targets: trigger.drink ? (trigger.carbDoseG ? ["carbs", "hydration"] : ["hydration"]) : ["carbs"]
    });
  };

  const startLiveSession = () => {
    if (!calculatedFuelingPlan || calculationStatus !== "ready") {
      setCalculationError("Fueling plan is nog niet klaar.");
      return;
    }

    try {
      if (!localStorage.getItem(LIVE_KEY)) persistActiveSession(input, calculatedFuelingPlan);
    } catch {
      setCalculationError("Kan het plan niet opslaan. Controleer de lokale opslag.");
      return;
    }
    window.location.assign("/live-session");
  };

  function loadActiveSessionFromStorage(batch?: Awaited<ReturnType<typeof collectAnswers>>) {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const storedInput = window.localStorage.getItem(ACTIVE_SESSION_INPUT_KEY);
      const storedPlan = window.localStorage.getItem(ACTIVE_FUELING_PLAN_KEY);

      if (!storedInput || !storedPlan) {
        setCalculationStatus("error");
        setCalculationError("Geen actieve sessie. Kies op Home de duur van je training.");
        return;
      }

      const profile = JSON.parse(storedInput) as CoachInput;
      const saved = JSON.parse(storedPlan) as SessionPlan;
      const timer = JSON.parse(localStorage.getItem(LIVE_KEY) ?? "null");
      if (!saved || !Array.isArray(saved.triggers) || !Number.isFinite(profile.segmentDurationMin) ||
          (!("clockOnly" in saved) && (!saved.timeline?.length || !saved.derived))) throw Error();
      if (timer) {
        if (!Number.isFinite(timer.started) || !Number.isFinite(timer.elapsedSeconds) ||
            !(timer.anchor === null || Number.isFinite(timer.anchor)) || !Array.isArray(timer.intakeEvents) ||
            !Array.isArray(timer.firedTriggerMinutes)) throw Error();
        started.current = timer.started;
        liveStartedAtMsRef.current = timer.anchor;
        const max = Math.ceil(profile.segmentDurationMin) * 60;
        const seconds = Math.min(max, Math.max(timer.elapsedSeconds, timer.anchor === null ? 0 : Math.floor((Date.now() - timer.anchor) / 1000)));
        setElapsedSeconds(seconds);
        setElapsedMinute(Math.floor(seconds / 60));
        if (batch && batch.anchor === timer.anchor) {
          consumed.current = batch;
          setIntakeEvents(applyAnswers(timer.intakeEvents, saved.triggers, batch.rows, batch.planId, batch.anchor, Date.now()));
        } else setIntakeEvents(timer.intakeEvents);
        setFiredTriggerMinutes(timer.firedTriggerMinutes);
        setLiveSessionStatus(seconds >= max ? "finished" : timer.anchor === null ? "paused" : "running");
      }
      setInput(profile);
      setCalculatedFuelingPlan("clockOnly" in saved ? clockPlan(profile) : saved);
      setCalculationStatus("ready");
      setCalculationError(null);
    } catch {
      setCalculationStatus("error");
      setCalculationError("Actieve sessie kon niet worden gelezen.");
    }
  }

  return {
    screen,
    storageError,
    offlinePlan: Boolean(calculatedFuelingPlan && "clockOnly" in calculatedFuelingPlan),
    finishSession: () => { syncElapsed(); liveStartedAtMsRef.current = null; setLiveSessionStatus("finished"); },
    input,
    setInput,
    calculatedFuelingPlan,
    fuelingPlan: calculatedFuelingPlan,
    calculationStatus,
    calculationError,
    liveSessionStatus,
    elapsedMinute,
    elapsedSeconds,
    isRunning,
    isCompleted,
    firedTriggerMinutes,
    intakeEvents,
    plan,
    summary,
    nextPendingTrigger,
    watchOutput,
    calculate,
    startSession,
    startLiveSession,
    pauseSession,
    resumeSession,
    resetSession,
    backToSetup,
    takeCarbs: () => logPortion(30),
    logPortion,
    logDrink,
    undoIntake: () => setIntakeEvents(events => events.slice(0, -1)),
    skipReminder,
    markTriggerFired,
    loadActiveSessionFromStorage
  };
}

export function persistActiveSession(
  input: CoachInput,
  fuelingPlan: SessionPlan
) {
  if (typeof window === "undefined") {
    return;
  }

  // An incomplete write must never pair a new profile with an earlier plan.
  window.localStorage.removeItem(ACTIVE_SESSION_INPUT_KEY);
  window.localStorage.setItem(ACTIVE_FUELING_PLAN_KEY, JSON.stringify(fuelingPlan));
  window.localStorage.setItem(ACTIVE_SESSION_INPUT_KEY, JSON.stringify(sanitizeCoachInput(input)));
}

async function requestFuelingPlan(
  payload: FuelingCoreInput
): Promise<FuelingCoreResult> {
  const response = await fetch("/api/fueling/calculate", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const json = (await response.json()) as FuelingCalculateResponse;

  if (!response.ok || !json.ok || !json.result?.timeline?.length || !json.result.derived || !Array.isArray(json.result.triggers)) {
    throw new Error(json.error || "Fueling calculation failed");
  }

  return json.result;
}

function resolveNextPendingTrigger(
  plan: SessionPlan | null,
  firedTriggerMinutes: number[]
): Reminder | null {
  if (!plan) {
    return null;
  }

  return (
    plan.triggers.find((trigger) => !firedTriggerMinutes.includes(trigger.minute)) ??
    null
  );
}
