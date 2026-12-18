"use client";

import { useFuelingSession } from "@/state/useFuelingSession";
import { TrainingLog } from "@/components/TrainingLog";
import { nutrition } from "@/engine/nutrition";
import { WatchPanel } from "@/components/WatchPanel";
import { GuidancePanel } from "@/ui/GuidancePanel";
import { SetupPanel } from "@/ui/SetupPanel";

export default function HomePage() {
  const session = useFuelingSession({ mode: "dashboard" });

  const duration = Math.ceil(session.input.segmentDurationMin);
  const { interval, schedule } = nutrition(duration, session.input.age, session.input.plannedCarbsPerHour);
  return (
    <main className="min-h-screen px-4 py-6 md:px-6 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Fuel<span className="text-cyan-300">Plan</span></h1>
          <a href="#log" className="py-3 text-sm text-cyan-200 underline">Horloge en historiek</a>
        </header>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
          <aside className="min-w-0 space-y-5 lg:col-start-2 lg:row-start-1">
            {session.screen === "setup" ? <section className="fp-card space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-widest text-cyan-200">Je looptraining</h2>
              <p className="text-4xl font-semibold">{duration} min</p>
              <div className="flex flex-wrap gap-2">
                {[60,90,120,180].map(m => <button key={m} className="rounded-xl bg-slate-800 px-3 text-sm aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
                  aria-pressed={m === duration} onClick={() => session.setInput({...session.input, segmentDurationMin:m, cumulativeTimeMin:m})}>{m} min</button>)}
              </div>
              <p className="text-lg font-semibold">{schedule.length ? schedule.length + " × 30 g koolhydraten" : "Geen eetmeldingen"}</p>
              {interval > 0 && <p className="text-sm text-slate-300">Na {schedule.slice(0,8).join(", ")}{schedule.length > 8 ? "…" : ""} min actieve tijd. Geen extra portie bij aankomst.</p>}
              <button onClick={session.startLiveSession} disabled={session.calculationStatus !== "ready"} className="w-full rounded-xl bg-cyan-300 p-4 font-bold text-slate-950">Open livecoach</button>
              <p className="text-sm leading-6 text-slate-300">Voor gezonde volwassenen. Drink op dorst. Test je porties op training. Bij diabetes, hart- of nierproblemen, een vochtbeperking of als minderjarige bespreek je je plan met een zorgverlener.</p>
              <details className="text-sm leading-6 text-slate-300"><summary className="cursor-pointer text-cyan-200">Hoe kiezen we de meldingen?</summary>
                Tot en met 75 min of onder 18 jaar staan ze uit. Daarna kiezen we standaard 30 g/u en boven 150 min 60 g/u. De inschatting van je energieverbruik bepaalt je inname niet. De timer telt enkel volledige intervallen vóór de finish.
                <a className="ml-1 underline" href="https://www.andeal.org/files/files/Collaborations/Position_Athletic-Performance_2016March.pdf#page=9">Sportvoedingsrichtlijn</a>
              </details>
            </section> : <><p>Simulatie · elke seconde telt als één minuut</p><WatchPanel input={session.input} plan={session.plan} elapsedMinute={session.elapsedMinute} /></>}
            <div id="log" className="space-y-5"><TrainingLog interval={interval} duration={duration}/></div>
          </aside>

          <section>
            {session.screen === "setup" ? (
              <SetupPanel
                value={session.input}
                plan={session.plan}
                calculationStatus={session.calculationStatus}
                calculationError={session.calculationError}
                onChange={session.setInput}
                onStart={session.startSession}
                onStartLive={session.startLiveSession}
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
