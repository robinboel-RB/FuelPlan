"use client";

import { useEffect, useState } from "react";

// Deliberately independent of the live session, push, export and history code.
// The dashboard unmounts this component on navigation.
export function GuidancePanel({ duration, schedule }: { duration: number; schedule: number[] }) {
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [minute, setMinute] = useState(0);
  const [answers, setAnswers] = useState<Record<number, "Genomen" | "Overgeslagen">>({});
  const done = minute >= duration;
  const due = [...schedule].reverse().find(m => m <= minute);
  const next = schedule.find(m => m > minute);
  const pending = !done && due !== undefined && !answers[due];
  const total = Object.values(answers).filter(a => a === "Genomen").length * 30;

  useEffect(() => {
    if (!running || done) return;
    const timer = window.setInterval(() => setMinute(m => Math.min(duration, m + 1)), 1000);
    function pauseWhenHidden() {
      if (document.hidden) setRunning(false);
    }
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
    };
  }, [running, duration, done]);

  function reset() {
    setMinute(0);
    setRunning(false);
    setStarted(false);
    setAnswers({});
  }
  return <section className="fp-card fp-demo space-y-5">
    <div className="space-y-2">
      <p className="fp-kicker">Demo · 60× sneller</p>
      <h2 className="text-3xl font-bold tracking-tight">Simulatie</h2>
      <p className="fp-copy">1 seconde = 1 minuut. Je test je plan zonder push, horlogestart of echte historiek.
        De demo verdwijnt als je dit scherm verlaat.</p>
    </div>
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-4xl font-bold tabular-nums">{minute} <span className="text-lg font-normal text-slate-300">/ {duration} min</span></p>
        <p className="font-semibold text-amber-200">{done ? "Afgerond" : running ? "Demo bezig" : started ? "Gepauzeerd" : "Klaar voor de test"}</p>
      </div>
      <progress className="mt-3 w-full accent-amber-300" aria-label="Voortgang simulatie" value={minute} max={duration}/>
    </div>
    <div className="space-y-2 rounded-2xl bg-black/25 p-4">
      <p role="status" className="font-semibold">{done ? "Simulatie afgerond" : pending ? "Testmelding · 30 g op minuut " + due :
        next ? "Volgende testmelding op minuut " + next : schedule.length ? "Geen volgende testmelding" : "Geen eetmeldingen in dit plan"}</p>
      {pending && due !== undefined && <div className="flex flex-wrap gap-2">
        {(["Genomen", "Overgeslagen"] as const).map(answer =>
          <button className="fp-secondary" key={answer} onClick={() => setAnswers(prev => ({ ...prev, [due]: answer }))}>{answer}</button>)}
      </div>}
      <p className="fp-copy">Gesimuleerde inname · {total} g</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {!done && <button className="fp-primary" onClick={() => {setStarted(true); setRunning(!running);}}>
        {!started ? "Start simulatie" : running ? "Pauzeer" : "Hervat"}
      </button>}
      <button className="fp-secondary" onClick={reset}>Reset simulatie</button>
    </div>
    <a className="fp-text-link" href="#home">Plan aanpassen op Home →</a>
  </section>;
}
