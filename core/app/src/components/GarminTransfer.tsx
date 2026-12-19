"use client";

import { useEffect, useRef, useState } from "react";
import { ToPhone, WristGuide, WristIntervals } from "./WristGuide";
import { momentLabel, timeline } from "@/engine/nutrition";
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
  const first = checks[0];
  const recurring = first && checks.every((m,i) =>
    m.minute === first.minute * (i+1) && momentLabel(m) === momentLabel(first)) &&
    (checks.length + 1) * first.minute >= duration;
  const selected = {...plan,sport};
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
    <h3>Starten op je Garmin</h3>
    <p>{duration} min · Kies één methode. Start en pauzeer op je Garmin. Laat de telefoontimer uit.</p>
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
          <strong>{m.minute} min</strong> · {momentLabel(m)}
        </li>)}
      </ol>
    </details> : <p className="fp-notice">Eén stap zonder seintjes. Pas je plan op Home aan als je herinneringen wil.</p>}
    {first && (recurring ? <WristGuide brand="Garmin" plan={selected} method="Zonder computer" steps={[
      { title:"Eén vast alarm", content:<>Je plan herhaalt <strong>{momentLabel(first)}</strong> om de <strong>{first.minute} min</strong>. Open op je Garmin de instellingen voor {exercise} en kies <strong>Waarschuwingen</strong>.</> },
      { title:"Stel de tijd in", content:<>Kies <strong>Voeg toe → Tijd</strong> of een aangepaste terugkerende waarschuwing. Kies {first.minute} minuten. Ontbreekt die optie? Gebruik dan de training hieronder.</> },
      { title:"Start " + exercise, content:<>Controleer de trilling na {first.minute} actieve minuten. Het herhaalalarm kent je eindtijd niet. Negeer een seintje op de finish en zet het alarm uit bij een ander plan.</> }
    ]}/> : <WristGuide brand="Garmin" plan={selected} method="Garmin Connect" steps={[
      { title:"Maak een training", content:<>Open op je telefoon <strong>Garmin Connect → Meer → Training en planning → Trainingen</strong>. Maak een nieuwe training voor {exercise}. Je kan ook de FIT-training hieronder gebruiken.</> },
      { title:"Neem de tijden over", content:<>Gebruik alleen stappen met een tijdsduur. Voeg per stap onderaan de getoonde minuten toe. Laat extra rust, opwarming en coolingdown weg.<WristIntervals plan={selected} label="Blokken in Garmin Connect"/></> },
      { title:"Verzend naar je horloge", content:<>Bewaar als <strong>FuelPlan {duration}m</strong>. Kies <strong>Verzend naar toestel</strong> en synchroniseer. Open bij {exercise} je opgeslagen training. Controleer de wissel na {first.minute} min. Een stapwissel toont niet vanzelf de portie.</> }
    ]}/>)}
    <p className="fp-kicker">Via USB</p>
    <p>Gebruik deze route voor de vooringevulde stappen. Je hebt een computer en een geschikt horloge nodig.</p>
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
    <details className="fp-details" open={status === "requested"}>
      <summary>FIT-bestand op je Garmin zetten</summary>
      <ol className="wrist-list">
      <li><div>Sluit je Garmin via USB aan op een computer. Kopieer het bestand naar <strong>GARMIN/NewFiles</strong> en koppel veilig los.</div></li>
      <li><div>Open <strong>{exercise} → Trainingen → FuelPlan {duration}m</strong> op je Garmin. Kijk de stappen na, zeker als je al een plan met dezelfde duur had.</div></li>
      <li><div>Start en pauzeer op je Garmin. Drink op dorst. Een stap telt nooit als bevestigde inname.</div></li>
      </ol>
    </details>
    <ToPhone plan={selected} brand="Garmin"/>
    <details className="fp-details">
      <summary>Ik heb het FuelPlan-veld voor Connect IQ</summary>
      <p>Alleen voor de aparte testversie op Forerunner 255, 265 en 965. Het veld staat nog niet in de Connect IQ Store. Kies het veld óf de FIT-training.</p>
      <p className="my-2">Voeg het veld één keer toe aan je activiteit. Vul bij <strong>Plancode {exercise.toLowerCase()}</strong> in de veldinstellingen deze cijfers in.</p>
      <output aria-label="Plancode Garmin" className="select-all text-2xl font-bold tracking-wider text-[var(--accent)]">{plan.code}</output>
      <p className="mt-2">Schakel in je sportprofiel onder Meldingen → Connect IQ het veld FuelPlan in. Code 1 test het signaal na één minuut. Vul daarna je eigen code in. Code 0 zet het veld uit. Start daarna gewoon {exercise} op je horloge. Het veld volgt de timer van die sport. Neem een gewijzigde code opnieuw over.</p>
    </details>
    <details className="fp-details">
      <summary>Geen training of seintje te zien?</summary>
      <a className="fp-text-link" href="https://support.garmin.com/nl-NL/?faq=wZ52AaLbLG2GC1Lxu2l4k7" target="_blank" rel="noopener noreferrer">Trainingen in Garmin Connect</a><p>Controleer de datakabel, vrije ruimte en ingestelde trillingen. Op sommige modellen heb je een Windows-pc nodig. Menu’s, stapnamen en trillingen verschillen per toestel.</p>
      <p>Je kan één gestructureerde training tegelijk volgen. Gebruik bij twijfel alleen de telefoontimer.</p>
    </details>
    <p className="fp-copy">Na afloop kan je de opgenomen activiteit importeren in Historiek. Het trainingsplan zelf telt niet als resultaat.</p>
  </section>;
}
