"use client";

import { useEffect, useState } from "react";
import { momentLabel } from "@/engine/nutrition";
import { appleCalendar, appleMoments, localMinute, startTime, workoutLink, type ApplePlan } from "@/integrations/watch/applePlan";

function saveFile(file: File) {
  const link = document.createElement("a");
  link.download = file.name;
  link.href = URL.createObjectURL(file);
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
}

function CalendarExport({plan}: {plan: ApplePlan}) {
  const [start, setStart] = useState("");
  const [message, setMessage] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [share, setShare] = useState(false);
  useEffect(() => {
    setStart(localMinute(Math.ceil((Date.now() + 15 * 60000) / 300000) * 300000));
    try {
      setShare(!!navigator.canShare?.({files: [new File([""], "test.ics", {type:"text/calendar"})]}));
    } catch { setShare(false); }
  }, []);
  const ms = startTime(start);
  const moments = appleMoments(plan);

  async function send(test: boolean, useShare: boolean) {
    setMessage("");
    const at = test ? Math.floor(Date.now() / 1000) * 1000 + 5 * 60000 : ms;
    if (at === null || at <= Date.now()) {
      setMessage("Kies een geldige start in de toekomst.");
      return;
    }
    setWaiting(true);
    try {
      const file = new File([appleCalendar(test ? "test" : plan, at)],
        test ? "FuelPlan-test.ics" : "FuelPlan-" + localMinute(at).replace(":", "") + ".ics",
        {type:"text/calendar"});
      if (useShare) await navigator.share({files:[file]});
      else saveFile(file);
      setMessage("Open de bijlage in Mail en voeg " + (test ?
        "de test van " + new Date(at).toLocaleTimeString("nl-BE",{hour:"2-digit",minute:"2-digit"}) :
        moments.length === 1 ? "het seintje" : "alle " + moments.length + " seintjes") +
        " toe. Controleer het tijdstip en de melding in Agenda.");
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setMessage(useShare ? "Delen lukt niet. Bewaar het bestand en open het via Mail." :
          "Bewaren lukt niet. Probeer Safari of kies de intervallen hierboven.");
      }
    } finally { setWaiting(false); }
  }

  return <div className="space-y-3 pb-3">
    <p>Agenda volgt de klok. Bij pauze of vroegtijdig stoppen blijven de meldingen komen. Wis ze dan zelf in Agenda.</p>
    <p>Gebruik een privéagenda. Laat meldingen van Agenda toe op beide toestellen. Open de .ics-bijlage in Apple Mail, bijvoorbeeld via een mail aan jezelf.</p>
    <button className="fp-secondary w-full" type="button" disabled={waiting} onClick={() => send(true, share)}>
      Agendatest over 5 min (.ics)
    </button>
    <label className="block">Start van de training · lokale tijd
      <input type="datetime-local" value={start} onChange={event => {
        setStart(event.target.value);
        setMessage("");
      }} className="mt-1 block w-full min-w-0 rounded-xl border border-slate-600 bg-black/25 px-2 text-base text-white"/>
    </label>
    {ms !== null && <p>Je eerste seintje komt op {new Date(ms + moments[0].minute * 60000).toLocaleString("nl-BE", {
      day: "numeric", month:"short", hour:"2-digit", minute:"2-digit", timeZoneName:"short"
    })}.</p>}
    {share && <button className="fp-primary" type="button" disabled={waiting} onClick={() => send(false, true)}>
      Deel via Mail
    </button>}
    <button className={share ? "fp-text-link" : "fp-primary"} type="button" disabled={waiting} onClick={() => send(false, false)}>
      Bewaar agendaplan (.ics)
    </button>
    <p role="status" className="text-[var(--accent)] empty:hidden">{message}</p>
  </div>;
}

export function AppleTransfer(plan: ApplePlan) {
  const [bridge, setBridge] = useState(false);
  const [sport, choose] = useState<"running" | "cycling">(plan.sport ?? "running");
  useEffect(() => {
    // Opt in from the installed iOS beta. A browser cannot detect installation.
    setBridge(new URLSearchParams(location.search).get("workoutkit") === "1");
  }, []);
  const moments = appleMoments(plan);
  const link = workoutLink({...plan, sport});
  if (!link) return <p className="fp-copy">Geen seintjes vóór de finish. Controleer je plan op Home.</p>;
  const steps = [0, ...moments.map(m => m.minute), plan.duration];
  const count = moments.length;
  return <section aria-label="Apple Watch instellen" className="space-y-3 text-sm leading-6 text-[var(--muted)]">
    <h3>Starten in Apple Work-out</h3>
    <p>Start de voorbereide FuelPlan-training op je horloge. Een vrije training start je schema niet. Je hebt onderweg geen iPhone nodig.</p>
    <p><strong>{plan.duration} min · {count} {count === 1 ? "seintje" : "seintjes"}</strong><br/>
      Kies Work-out voor seintjes tijdens je training. Agenda gebruikt vaste kloktijden en volgt je sport niet.</p>
    <details className="fp-details">
      <summary>Ik heb de Apple Watch-bèta</summary>
      <p>Stel de duur en intervallen eenmalig in op je Watch. Kies <strong>Open in Work-out</strong> en start de FuelPlan-training. Controleer de eerste stapwissel. De testapp is nog niet in de App Store beschikbaar.</p>
    </details>
    {bridge && <div className="space-y-2">
      <div role="group" aria-label="Sport op Apple Watch" className="account-switch account-devices">
        <button type="button" aria-pressed={sport === "running"} onClick={() => choose("running")}>Lopen</button>
        <button type="button" aria-pressed={sport === "cycling"} onClick={() => choose("cycling")}>Fietsen</button>
      </div>
      <a className="fp-primary" href={link}>Open met FuelPlan Work-out</a>
      <p>Enkel voor de geïnstalleerde iPhone-bèta. Controleer je plan en voeg het toe aan je Watch.</p>
    </div>}
    <details className="fp-details">
      <summary>Train zonder iPhone met Work-out</summary>
      <p>Open Work-out op je horloge. Kies je sport → Doelen → Aangepast → +. Voeg werkintervallen op tijd toe, zonder opwarming of herstel.</p>
      <p className="mt-2">Neem de duur van elke stap over. Een wissel is je seintje. De tekst hieronder verschijnt bij manuele invoer niet vanzelf op je horloge.</p>
      <ol className="my-2 max-h-60 overflow-y-auto rounded-xl bg-black/25 px-3" aria-label="Werkintervallen">
        {steps.slice(0, -1).map((minute, i) => <li key={minute} className="border-b border-white/10 py-2 last:border-0">
          <strong>Stap {i + 1} · {steps[i+1] - minute} min</strong>
          <div>{i === 0 ? "Start" : "Bij minuut " + minute + " · " + momentLabel(moments[i-1])}</div>
        </li>)}
      </ol>
      <p>Test de stapwissel vóór vertrek. Start, pauzeer en stop op je horloge. Je inname komt niet automatisch in FuelPlan.</p>
    </details>
    <details className="fp-details">
      <summary>Plan vaste tijden in Apple Agenda</summary>
      <CalendarExport key={link} plan={plan}/>
    </details>
  </section>;
}
