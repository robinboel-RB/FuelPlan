"use client";

import { useState, useEffect } from "react";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";
import { useFuelingSession } from "@/state/useFuelingSession";
import { TrainingLog } from "@/components/TrainingLog";
import { nutrition } from "@/engine/nutrition";
import { WatchPanel } from "@/components/WatchPanel";
import { GuidancePanel } from "@/ui/GuidancePanel";
import { SetupPanel } from "@/ui/SetupPanel";

export default function HomePage() {
  const session = useFuelingSession({ mode: "dashboard" });

  const [active, setActive] = useState(false);
  const [serverWarning, setServerWarning] = useState("");
  useEffect(() => {
    function restoreStatus() {
      try {
        setActive(!!localStorage.getItem(LIVE_KEY));
        const plan = JSON.parse(localStorage.getItem(SERVER_PLAN_KEY) ?? "null");
        setServerWarning(!plan ? "" : plan.state === "active"
          ? "Je hebt een serverplanning. Controleer de status of stop de meldingen in de livecoach."
          : "De server heeft je laatste aanvraag nog niet bevestigd. Open de livecoach om de meldingen te stoppen.");
      } catch { /* The start action reports storage errors. */ }
    }
    restoreStatus();
    window.addEventListener("pageshow", restoreStatus);
    window.addEventListener("storage", restoreStatus);
    return () => {
      window.removeEventListener("pageshow", restoreStatus);
      window.removeEventListener("storage", restoreStatus);
    };
  }, []);
  const duration = Math.min(4320, Math.max(1, Math.ceil(session.input.segmentDurationMin)));
  const { interval, schedule } = nutrition(duration, session.input.age, session.input.plannedCarbsPerHour);
  const latest = session.calculationStatus === "ready" && session.plan.sessionDurationMin === duration &&
    session.plan.carbSchedule.join() === schedule.join();
  const openCoach = () => {
    if (active) window.location.assign("/live-session");
    else if (latest) session.startLiveSession();
  };
  return (
    <main className="min-h-screen px-4 py-6 md:px-6 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Fuel<span className="text-cyan-300">Plan</span></h1>
          <nav className="flex flex-wrap justify-end gap-x-3 text-sm text-cyan-200">
            <a href="#settings" className="py-3">Profiel</a>
            <a href="#log" className="py-3">Horloge</a>
            <a href="#history" className="py-3">Historiek</a>
          </nav>
        </header>
        {serverWarning && <aside className="fp-card space-y-3 text-amber-100" role="status">
          <p>{serverWarning}</p>
          <a className="inline-block py-3 font-semibold underline" href="/live-session">Controleer servermeldingen</a>
        </aside>}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <aside className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
            {session.screen === "setup" ? <section className="fp-card space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-widest text-cyan-200">Je looptraining</h2>
              <div className="flex items-center justify-between gap-2">
                <p className="text-4xl font-bold tracking-tight tabular-nums">{duration} <span className="text-xl font-normal text-slate-300">min</span></p>
                <span className="rounded-full bg-cyan-300/10 px-3 py-2 text-sm text-cyan-200">{schedule.length * 30} g gepland</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {[60,90,120,180].map(m => <button key={m} className="rounded-xl bg-slate-800 px-3 text-sm aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
                  aria-pressed={m === duration} onClick={() => session.setInput({...session.input, segmentDurationMin:m, cumulativeTimeMin:m})}>{m} min</button>)}
              </div>
              <label className="block text-sm text-slate-300">Meldingsritme
                <select className="mt-1 block w-full rounded-xl border border-slate-600 bg-slate-900 px-3 text-base" value={session.input.plannedCarbsPerHour ?? ""}
                  onChange={event => session.setInput({...session.input, plannedCarbsPerHour:event.target.value === "" ? null : Number(event.target.value)})}>
                  <option value="">Automatisch op basis van duur</option>
                  <option value="0">Uit</option>
                  <option value="30">Elke 60 min · 30 g</option>
                  <option value="60">Elke 30 min · 30 g</option>
                </select>
              </label>
              <div aria-hidden="true" className="relative my-2 h-2 rounded-full bg-slate-700">
                {schedule.length <= 16 && schedule.map(m => <span key={m} style={{left: (m / duration * 100) + "%"}} className="absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-slate-900 bg-cyan-300"/>)}
              </div>
              <p className="text-lg font-semibold">{schedule.length ? schedule.length + " × 30 g koolhydraten" : "Geen eetmeldingen"}</p>
              {interval > 0 && <p className="text-sm text-slate-300">Na {schedule.slice(0,8).join(", ")}{schedule.length > 8 ? "…" : ""} min actieve tijd. Geen extra portie bij aankomst.</p>}
              <button onClick={openCoach} disabled={!active && !latest} className="w-full rounded-xl bg-cyan-300 p-4 font-bold text-slate-950">{active ? "Ga terug naar je lopende sessie" : "Open livecoach"}</button>
              {active && <p className="text-sm text-amber-200">Je lopende sessie gebruikt het eerder bewaarde plan. Rond ze eerst af om een nieuw plan te starten.</p>}
              {session.calculationError && <p role="alert" className="text-amber-100">{session.calculationError}</p>}
              <p className="text-sm text-slate-300"><a href="#settings" className="underline">Controleer je profiel</a> en kies daar een andere duur of een ander tempo.</p>
              <p className="text-sm leading-6 text-slate-300">Voor gezonde volwassenen. Drink op dorst. Test je porties op training. Bij diabetes, hart- of nierproblemen, een vochtbeperking of als minderjarige bespreek je je plan met een zorgverlener.</p>
              <details className="text-sm leading-6 text-slate-300"><summary className="cursor-pointer text-cyan-200">Hoe kiezen we de meldingen?</summary>
                Tot en met 75 min of onder 18 jaar staan ze uit. Daarna kiezen we standaard 30 g/u en boven 150 min 60 g/u. De inschatting van je energieverbruik bepaalt je inname niet. De timer telt enkel volledige intervallen vóór de finish.
                <a className="ml-1 underline" href="https://www.andeal.org/files/files/Collaborations/Position_Athletic-Performance_2016March.pdf#page=9">Sportvoedingsrichtlijn</a>
              </details>
            </section> : <><p>Simulatie · elke seconde telt als één minuut</p><WatchPanel input={session.input} plan={session.plan} elapsedMinute={session.elapsedMinute} /></>}
            <div id="log" className="space-y-5"><TrainingLog interval={interval} duration={duration}/></div>
          </aside>

          <section id="settings">
            {session.screen === "setup" ? (
              <SetupPanel
                value={session.input}
                plan={session.plan}
                calculationStatus={session.calculationStatus}
                calculationError={session.calculationError}
                onChange={session.setInput}
                onStart={session.startSession}
                onStartLive={openCoach}
              />
            ) : (
              <GuidancePanel
                plan={session.plan}
                summary={session.summary}
                intakeEvents={session.intakeEvents}
                elapsedMinute={session.elapsedMinute}
                isRunning={session.isRunning}
                isCompleted={session.isCompleted}
                onPause={session.pauseSession}
                onResume={session.resumeSession}
                onBackToSetup={session.backToSetup}
                onTakeCarbs={session.takeCarbs}
                onSkip={session.skipReminder}
              />
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
