"use client";

import { useEffect, useRef, useState } from "react";
import { describeMoment, timeline } from "@/engine/nutrition";
import { garminPlanCode, type GarminPlan, type GarminSport } from "@/integrations/watch/garminCode";

export function GarminTransfer(plan: GarminPlan) {
  const code = garminPlanCode(plan);
  if (code === null) {
    return <p className="fp-notice">Geen Garmin-export voor dit plan. Kies een duur in hele minuten tot 24 uur of gebruik de telefoontimer.</p>;
  }
  // Discard download feedback and any pending SDK load when the plan changes.
  return <Transfer key={code + "-" + plan.sport} {...plan} code={code}/>;
}

function Transfer(plan: GarminPlan & {code: number}) {
  const { duration, interval, drinkInterval = 0, drinkMl = 0 } = plan;
  const [sport, choose] = useState<GarminSport>(plan.sport ?? "running");
  const [status, setStatus] = useState<"idle" | "busy" | "requested" | "error">("idle");
  const [filename, file] = useState("");
  const current = useRef(false);
  useEffect(() => {
    current.current = true;
    return () => { current.current = false; };
  }, []);

  const checks = timeline(duration, interval, drinkInterval, drinkMl);
  const exercise = sport === "running" ? "Lopen" : "Fietsen";
  async function download(test: boolean) {
    setStatus("busy");
    try {
      const { encodeGarminWorkout, encodeGarminTest } = await import("@/integrations/watch/garminWorkout");
      if (!current.current) return;
      const bytes = test ? encodeGarminTest(sport) : encodeGarminWorkout({...plan, sport});
      const link = document.createElement("a");
      const suffix = (sport === "cycling" ? "-fiets" : "") + (drinkInterval ? "-drink" + drinkInterval : "");
      link.download = test ? "FuelPlan-TEST-" + exercise + ".fit" : "FuelPlan-" + duration + "m" + suffix + ".fit";
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }));
      link.href = url;
      try {
        document.body.appendChild(link);
        link.click();
        file(link.download);
        setStatus("requested");
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      if (current.current) setStatus("error");
    }
  }

  return <section aria-label="Garmin instellen" className="space-y-3 text-sm leading-6">
    <p>Je Garmin speelt het plan zelf af. Je hebt een computer met USB en een model met gestructureerde trainingen nodig.</p>
    <div role="group" aria-label="Sport op Garmin" className="account-switch" style={{gridTemplateColumns:"1fr 1fr"}}>
      {(["running","cycling"] as const).map(s => <button key={s} type="button" disabled={status === "busy"}
        aria-pressed={s === sport} onClick={() => { choose(s); setStatus("idle"); }}>
        {s === "running" ? "Lopen" : "Fietsen"}
      </button>)}
    </div>
    {sport === "cycling" && <p className="fp-copy">Hetzelfde tijdschema in je fietsprofiel. Controleer of de gekozen porties passen bij je rit.</p>}
    {checks.length ? <details className="fp-details">
      <summary>{checks.length} {checks.length === 1 ? "seintje" : "seintjes"} · eerste na {checks[0].minute} min</summary>
      <ol className="max-h-60 overflow-y-auto" tabIndex={0} aria-label="Alle Garmin-momenten">
        {checks.map(m => <li key={m.minute} className="py-1">
          <strong>{m.minute} min</strong> · {describeMoment(m).body.split(".")[0]}
        </li>)}
      </ol>
    </details> : <p className="fp-notice">Eén stap zonder seintjes. Pas je plan op Home aan als je herinneringen wil.</p>}
    <button type="button" disabled={status === "busy"} onClick={() => download(false)} className="fp-primary">
      {status === "busy" ? "Training aanmaken…" : "Download Garmin-training (.fit)"}
    </button>
    <details className="fp-details">
      <summary>Eerst een test van 2 minuten</summary>
      <p>Open <strong>FuelPlan TEST</strong> op je horloge. Na 1 minuut komt de stap <strong>TEST signaal</strong>. Controleer de trilling en gooi de activiteit na afloop weg.</p>
      <button type="button" disabled={status === "busy"} onClick={() => download(true)} className="fp-text-link">
        Download Garmin-test (.fit)
      </button>
    </details>
    {status === "error" && <p role="alert" className="fp-notice">Download mislukt. Controleer je plan en internetverbinding en probeer opnieuw.</p>}
    {status === "requested" && <p role="status" className="break-words text-[var(--accent)]">
      Zoek <strong>{filename}</strong> in je downloads. Zet het bestand zelf op je horloge.
    </p>}
    <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-[var(--accent)]">
      <li>Sluit je Garmin via USB aan op een computer. Kopieer het bestand naar <strong>GARMIN/NewFiles</strong> en koppel veilig los.</li>
      <li>Open <strong>{exercise} → Trainingen → FuelPlan {duration}m</strong> op je Garmin. Kijk de stappen na, zeker als je al een plan met dezelfde duur had.</li>
      <li>Start en pauzeer op je Garmin. Drink op dorst. Een stap telt nooit als bevestigde inname.</li>
    </ol>
    <details className="fp-details">
      <summary>Geen training of seintje te zien?</summary>
      <p>Controleer de datakabel, vrije ruimte en ingestelde trillingen. Op sommige modellen heb je een Windows-pc nodig. Menu’s, stapnamen en trillingen verschillen per toestel.</p>
      <p>Je kan één gestructureerde training tegelijk volgen. Gebruik bij twijfel alleen de telefoontimer.</p>
    </details>
    <details className="fp-details">
      <summary>Ik heb het FuelPlan-veld voor Connect IQ</summary>
      <p>Alleen voor de aparte testversie op Forerunner 255, 265 en 965. Het veld staat nog niet in de Connect IQ Store. Kies het veld óf de FIT-training.</p>
      <p className="my-2">Vul bij <strong>Plancode</strong> in de veldinstellingen deze cijfers in.</p>
      <output aria-label="Plancode Garmin" className="select-all text-2xl font-bold tracking-wider text-[var(--accent)]">{plan.code}</output>
      <p className="mt-2">Schakel in je sportprofiel onder Meldingen → Connect IQ het veld FuelPlan in. Code 1 test het signaal na één minuut. Vul daarna je eigen code in. Code 0 zet het veld uit.</p>
    </details>
    <p className="fp-copy">Na afloop kan je de opgenomen activiteit importeren in Historiek. Het trainingsplan zelf telt niet als resultaat.</p>
  </section>;
}
