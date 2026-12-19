"use client";

import { useEffect, useRef, useState } from "react";
import type { ActivitySummary } from "@/integrations/watch/activityImport";
import { corosIssuer } from "@/integrations/watch/corosRegions";
import { corosPlan } from "@/integrations/watch/corosPlan";

type Props = { duration: number; interval: number; drinkInterval?: number; drinkMl?: number };

export function CorosTransfer({ duration, interval, drinkInterval, drinkMl }: Props) {
  const plan = corosPlan(duration, interval, drinkInterval, drinkMl);
  const { cadence, steps, everyFood, everyDrink, volume } = plan;
  return (
    <section aria-label="COROS instellen" className="space-y-3 text-sm leading-6 text-[var(--muted)]">
      {cadence ? <>
        <div className="rounded-xl bg-black/25 p-3">
          <h3 className="text-base font-semibold text-[var(--accent)]">Stel {cadence} min in op je COROS</h3>
          <p>Op je horloge krijg je telkens hetzelfde seintje. Onthoud vooraf wat je gepland hebt.</p>
          <div className="mt-2 font-semibold text-white">
            {!!everyFood && <p>Elke {everyFood} min · 30 g koolhydraten</p>}
            {!!everyDrink && <p>Elke {everyDrink} min · {volume ? volume + " ml bij dorst" : "Check je dorst"}</p>}
          </div>
          {plan.portions.length > 1 && <p className="mt-1">Kijk naar de verstreken trainingstijd. Soms vallen eten en drinken samen.</p>}
        </div>
        <ol className="list-decimal space-y-1 pl-5 marker:text-[var(--accent)]">
          <li>Kies je sport op je horloge. Ga naar <strong>Activity Alert → Nutrition Alert</strong> en kies <strong>{cadence} min</strong>.</li>
          <li>Start en pauzeer op je horloge. Laat de livecoach op je telefoon uit.</li>
          <li>Stop aan de finish. Sla een seintje bij aankomst over. Haal gemiste porties niet in.</li>
        </ol>
        <p>Geen Nutrition Alert bij jouw sport? Gebruik dan de livecoach met je telefoon.</p>
      </> : <p className="fp-notice">
        {steps.length ? "Dit plan wisselt van ritme. Eén vast COROS-alarm zou te veel of te weinig seintjes geven. Gebruik de livecoach met je telefoon en doe eerst de polstest." :
          "Je plan bevat geen meldingen vóór de finish."} Laat Nutrition Alert uit.
      </p>}
      {steps.length > 0 && <details className="fp-details">
        <summary>{steps.length === 1 ? "1 gepland moment" : steps.length + " geplande momenten"}</summary>
        <ol className="max-h-60 overflow-y-auto pb-2" aria-label="Trainingstijd en geplande inname">
          {steps.map(({ minute, label }) => <li className="flex items-baseline gap-2 py-1" key={minute}>
            <strong className="min-w-[4.75rem] tabular-nums text-white">{minute} min</strong>
            <span>{label}</span>
          </li>)}
        </ol>
      </details>}
      <details className="fp-details">
        <summary>Ondersteunde sportmodi</summary>
        <p>Run, Trail Run, Track Run, Hike, Road Bike, Gravel Bike, Mountain Bike, Mountain Climb en Hybrid Fitness. Controleer het menu van je eigen model.</p>
        <a className="fp-text-link" href="https://support.coros.com/hc/en-us/articles/4956724088468-Setting-Up-Nutrition-Alerts"
          target="_blank" rel="noopener noreferrer">Handleiding van COROS</a>
      </details>
      <p>FuelPlan kan het alarm niet zelf instellen. Synchroniseer na je training met de COROS-app en open Historiek voor de import.</p>
    </section>
  );
}

function localDay() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

type ImportProps = {
  disabled: boolean;
  onImport: (activity: ActivitySummary) => void;
};

export function CorosImport({ disabled, onImport }: ImportProps) {
  const [region, selectRegion] = useState("eu");
  const [day, selectDay] = useState(localDay);
  const [working, setWorking] = useState(false);
  const [candidate, setCandidate] = useState<ActivitySummary | null>(null);
  const [message, report] = useState("");
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get("coros");
    if (!result || !panel.current) return;
    url.searchParams.delete("coros");
    history.replaceState(history.state, "", url);
    panel.current.open = true;
    requestAnimationFrame(() => {
      panel.current?.querySelector("summary")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "center" });
    });
    if (result === "cancel") return report("Aanmelding afgebroken. Er is niets bewaard.");
    if (result !== "review") return report("Geen bruikbaar bestand ontvangen. Controleer de datum en synchroniseer je horloge of kies je FIT-bestand hieronder.");
    setWorking(true);
    fetch("/api/coros?review=1", { method: "POST", cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw Error();
        setCandidate(await response.json());
      })
      .catch(() => report("De import is verlopen. Kies de activiteit opnieuw of gebruik een FIT-bestand."))
      .finally(() => setWorking(false));
  }, []);

  async function connect() {
    setWorking(true);
    report("");
    try {
      const response = await fetch("/api/coros?day=" + encodeURIComponent(day) + "&region=" + encodeURIComponent(region), { method: "POST", cache: "no-store" });
      if (!response.ok) throw Error();
      const { authorize } = await response.json();
      const url = new URL(authorize);
      if (url.origin !== corosIssuer(region) || url.pathname !== "/oauth2/authorize") throw Error();
      window.location.assign(url.href);
    } catch {
      report("COROS is nu niet bereikbaar. Probeer later opnieuw of kies een FIT-bestand hieronder.");
    } finally { setWorking(false); }
  }

  return <details className="fp-details" ref={panel}>
    <summary>Een training ophalen bij COROS</summary>
    <div className="space-y-3 pb-3 text-sm">
      {candidate ? <>
        <p>Klopt deze training? Controleer de starttijd en de actieve duur.</p>
        <p className="font-semibold">{new Date(candidate.startMs).toLocaleString("nl-BE")} · {Math.round(candidate.durationSeconds / 60)} min
          {candidate.distanceMeters != null && " · " + (candidate.distanceMeters / 1000).toLocaleString("nl-BE", { maximumFractionDigits: 2 }) + " km"}</p>
        <button type="button" className="fp-primary" disabled={disabled}
          onClick={() => { onImport(candidate); setCandidate(null); if (panel.current) panel.current.open = false; }}>Importeer deze training</button>
        <button type="button" className="fp-text-link" onClick={() => setCandidate(null)}>Andere training kiezen</button>
      </> : <>
        <p className="fp-copy">Synchroniseer eerst je horloge. We vragen één afgewerkte training op voor de gekozen dag. Voor een specifieke training kan je hieronder zelf een FIT kiezen.</p>
        <label className="block">Datum in je COROS-account
          <input type="date" className="mt-1 block w-full rounded-xl bg-black/25 p-2" max={localDay()}
            value={day} onChange={event => selectDay(event.target.value)} disabled={working || disabled}/>
        </label>
        <label className="block">Regio van je COROS-account
          <select className="mt-1 block w-full rounded-xl bg-black/25 p-2" value={region}
            disabled={working || disabled} onChange={event => selectRegion(event.target.value)}>
            <option value="eu">Europa</option>
            <option value="us">Verenigde Staten</option>
            <option value="cn">China</option>
          </select>
        </label>
        <p className="account-caption">Na je toestemming verwerkt de FuelPlan-server het FIT-bestand met mogelijk je route en hartslag. Alleen een korte samenvatting komt terug. Je beslist zelf of je die op dit toestel bewaart. We bewaren geen toegangstoken.</p>
        <button type="button" className="fp-secondary w-full" disabled={disabled || working || !day || day > localDay()} onClick={connect}>
          {working ? "Even geduld…" : "Aanmelden bij COROS"}
        </button>
      </>}
      {message && <p role="alert" className="fp-notice">{message}</p>}
    </div>
  </details>;
}
