"use client";

import { useEffect, useState } from "react";
import type { PlanMoment } from "@/engine/nutrition";
import { Icon } from "./Navigation";
import "./simulation.css";

// Deliberately independent of the live session, push, export and history code.
// The dashboard unmounts this component on navigation.
export function GuidancePanel({ duration, moments }: { duration: number; moments: PlanMoment[] }) {
  const schedule = moments.map(m => m.minute);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [minute, setMinute] = useState(0);
  const [answers, setAnswers] = useState<Record<number, "Genomen" | "Overgeslagen">>({});
  const done = minute >= duration;
  const due = [...schedule].reverse().find(m => m <= minute);
  const next = schedule.find(m => m > minute);
  const pending = !done && due !== undefined && !answers[due];
  const action = moments.find(m => m.minute === due);
  const taken = moments.filter(m => answers[m.minute] === "Genomen");
  const total = taken.reduce((sum,m) => sum + m.carbDoseG, 0);
  const drinks = taken.filter(m => m.drink);
  const label = [action?.carbDoseG ? "30 g" : "", action?.drink ?
    (action.drinkMl ? action.drinkMl + " ml bij dorst" : "Dorstcheck") : ""].filter(Boolean).join(" + ");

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
  function jump() {
    setStarted(true);
    setRunning(false);
    setMinute(next ?? duration);
  }
  return <section className="fp-card fp-demo">
    <div className="demo-heading">
      <h2 className="fp-title">Simulatie</h2>
      <p className="demo-label">Demo · 60× sneller</p>
    </div>
    <p className="fp-copy">Een seconde telt voor een minuut. Je kan alles uitproberen zonder meldingen of opgeslagen training.</p>
    <div className="demo-dial">
      <div className="demo-readout">
        <p><strong>{minute}</strong> / {duration} min</p>
        <span>{done ? "Klaar" : running ? "Loopt" : started ? "Gepauzeerd" : "Klaar voor de test"}</span>
      </div>
      <div className="demo-track" role="progressbar" aria-label="Voortgang simulatie" aria-valuenow={minute} aria-valuemax={duration}>
        <div style={{width: (minute / duration * 100) + "%"}}/>
        {schedule.length <= 20 && schedule.map(m =>
          <span key={m} className={m <= minute ? "reached" : ""} style={{left:(m / duration * 100) + "%"}}/>)}
      </div>
    </div>
    <div className={"demo-portion" + (pending ? " demo-pending" : "")}>
      <div className="flex items-center gap-3">
        <Icon name={done ? "check" : pending ? (action?.carbDoseG ? "fuel" : "water") : "time"} size={25}/>
        <div>
          <p role="status" className="font-semibold">{done ? "Simulatie afgerond" : pending ? "Testmelding · " + label + " op minuut " + due :
            next ? "Volgende testmelding op minuut " + next : schedule.length ? "Geen volgende testmelding" : "Geen eetmeldingen in dit plan"}</p>
          <p className="fp-copy">Gesimuleerde inname · {total} g
            {!!drinks.length && " · " + (drinks[0].drinkMl ? drinks.length * drinks[0].drinkMl + " ml" : drinks.length + "× gedronken")}</p>
        </div>
      </div>
      {pending && due !== undefined && <div className="demo-actions">
        {(["Genomen", "Overgeslagen"] as const).map(answer =>
          <button className="fp-secondary" key={answer} onClick={() => setAnswers(prev => ({ ...prev, [due]: answer }))}>{answer}</button>)}
      </div>}
    </div>
    {!done ? <>
      <button className="fp-primary" onClick={() => {setStarted(true); setRunning(!running);}}>
        {!started ? "Start simulatie" : running ? "Pauzeer" : "Hervat"}
      </button>
      {!pending && <button className="fp-secondary w-full" onClick={jump}>
        <Icon name="forward" size={18}/>{next ? "Naar volgende testmelding" : "Naar de finish"}
      </button>}
    </> : <button className="fp-primary" onClick={reset}>Opnieuw simuleren</button>}
    <div className="demo-footer">
      <a href="#home" className="fp-text-link"><Icon name="back" size={17}/> Plan aanpassen</a>
      {started && !done && <button className="fp-text-link" onClick={reset}>Reset simulatie</button>}
    </div>
    <p className="demo-hint">Verlaat je dit scherm, dan stopt de simulatie.</p>
  </section>;
}
