"use client";

import { useEffect, useRef, useState } from "react";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";
import { ACTIVE_SESSION_INPUT_KEY, useFuelingSession } from "@/state/useFuelingSession";
import { TrainingLog } from "@/components/TrainingLog";
import { drinkPlan, nutrition, plannedMoments } from "@/engine/nutrition";
import type { CoachInput } from "@/engine/fuelingEngine";
import { GuidancePanel } from "@/ui/GuidancePanel";
import { Navigation, pages, useWatchState, type Page } from "@/ui/Navigation";
import { RunPlan } from "@/ui/RunPlan";
import { restoreProfile, savePreferences, SetupPanel, validPlan } from "@/ui/SetupPanel";

type CurrentSession = { paused: boolean; input: CoachInput | null };

export default function HomePage() {
  const [page, setPage] = useState<Page>("home");
  const watch = useWatchState(page);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [warning, setWarning] = useState("");
  const [active, setActive] = useState<CurrentSession | null>(null);
  const [serverWarning, setServerWarning] = useState("");
  const [online, setOnline] = useState(true);
  const session = useFuelingSession({ mode: "dashboard", calculateEnabled: loaded && page === "home" && !active });
  const { setInput, input } = session;
  const content = useRef<HTMLElement>(null);

  useEffect(() => {
    function navigate() {
      const route = window.location.hash.slice(1);
      setPage(Object.hasOwn(pages, route) ? route as Page : "home");
    }
    function restoreStatus() {
      try {
        const raw = localStorage.getItem(LIVE_KEY);
        if (!raw) setActive(null);
        else {
          try {
            const timer = JSON.parse(raw);
            const profile = JSON.parse(localStorage.getItem(ACTIVE_SESSION_INPUT_KEY) ?? "null");
            setActive({ paused: timer.anchor === null, input: validPlan(profile) ? profile : null });
          } catch { setActive({ paused: false, input: null }); }
        }
        const plan = JSON.parse(localStorage.getItem(SERVER_PLAN_KEY) ?? "null");
        setServerWarning(!plan || (raw && plan.state === "active") ? "" :
          plan.state === "active" ? "Je hebt nog geplande meldingen. Controleer ze voor je opnieuw start." :
          plan.state === "starting" ? "Wacht nog even op de bevestiging van je meldingen." :
          "Stop nog niet bevestigd. Er kunnen nog meldingen volgen.");
      } catch { setServerWarning("De lokale status van je meldingen is niet beschikbaar."); }
    }
    function network() { setOnline(navigator.onLine); }
    function restore() {
      navigate();
      network();
      restoreStatus();
      const prefs = restoreProfile();
      setInput(prefs.input);
      setSaved(prefs.saved);
      setWarning(prefs.warning);
      setLoaded(true);
    }
    restore();
    window.addEventListener("hashchange", navigate);
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", restoreStatus);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", restoreStatus);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, [setInput]);

  useEffect(() => {
    if (!loaded) return;
    document.title = pages[page][0] + " · FuelPlan";
    content.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page, loaded]);

  const { interval, schedule } = nutrition(input.segmentDurationMin, input.age, input.plannedCarbsPerHour);
  const moments = plannedMoments(input.segmentDurationMin, input.age, input.plannedCarbsPerHour, input);
  const latest = session.calculationStatus === "ready" && session.plan.sessionDurationMin === input.segmentDurationMin &&
    session.plan.carbSchedule.join() === schedule.join() &&
    session.calculatedFuelingPlan?.triggers.length === moments.length &&
    moments.every((m, i) => {
      const t = session.calculatedFuelingPlan?.triggers[i];
      return t?.minute === m.minute && !!t.drink === m.drink && (t.drinkMl || 0) === m.drinkMl;
    });
  const watchInput = active ? active.input : input;
  function changePlan(next: CoachInput) {
    setInput(next);
    try { savePreferences(next); }
    catch { setWarning("Deze browser kon je voorkeuren niet bewaren."); }
  }

  return <div className="fp-shell">
    <Navigation current={page} watch={watch} active={!!active || !!serverWarning}/>
    <main tabIndex={-1} ref={content} aria-label={pages[page][0]}
      className={"fp-content space-y-4" + (page !== "home" || active ? " fp-narrow" : "")}>
      {!loaded ? <p role="status">Je plan laden…</p> : <>
        {!online && <p className="fp-notice" role="status">Offline · Je timer blijft bewaard. Voor achtergrondmeldingen heb je internet nodig.</p>}
        {warning && <p className="fp-notice" role="alert">{warning}</p>}
        {serverWarning && <aside className="fp-notice" role="status">
          <p>{serverWarning}</p>
          <a className="fp-text-link" href="/live-session">Controleer meldingen</a>
        </aside>}
        {active && (page === "home" || !active.input ? <section className="fp-card fp-resume">
          <div className="fp-cover">
            <p className="fp-kicker">Echte training{active.input ? " · " + active.input.segmentDurationMin + " min" : ""}</p>
            <h2 className="fp-title">{!active.input ? "Controleer je sessie" : active.paused ? "Training gepauzeerd" : "Training bezig"}</h2>
          </div>
          <a href="/live-session" className="fp-primary">Terug naar livecoach</a>
        </section> : <a className="fp-primary fp-resume-link" href="/live-session">
          <span>{active.paused ? "Gepauzeerd" : "Training bezig"}</span> Terug naar livecoach
        </a>)}
        {page === "home" && !active && <RunPlan watch={watch} input={input} saved={saved} schedule={schedule} onChange={changePlan}
          ready={latest} offline={session.offlinePlan} energy={session.plan.totalKcal} error={session.calculationError} open={session.startLiveSession}/>}
        {(page === "history" || page === "log") && (watchInput || page === "history" ?
          <TrainingLog sport={watchInput?.sport} {...drinkPlan(watchInput ?? input)} duration={watchInput?.segmentDurationMin ?? input.segmentDurationMin}
            busy={!!active || !!serverWarning}
            interval={active?.input ? nutrition(active.input.segmentDurationMin, active.input.age, active.input.plannedCarbsPerHour).interval : interval}
            view={page === "history" ? "history" : "watch"}/> :
          <p role="alert">Kan het lopende plan niet laden. Controleer eerst de livecoach.</p>)}
        {page === "settings" && <SetupPanel value={input} saved={saved} onSave={next => {
          setInput(next);
          setSaved(true);
          setWarning("");
        }}/>}
        {page === "simulation" && (active ? <p className="fp-notice">Rond eerst je echte training af om de simulatie te testen.</p> :
          <GuidancePanel duration={input.segmentDurationMin} moments={moments}/>)}
      </>}
    </main>
  </div>;
}
