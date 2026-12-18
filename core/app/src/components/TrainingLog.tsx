"use client";
import { useState, useEffect } from "react";
import { parseActivity, MAX_ACTIVITY_BYTES } from "@/integrations/watch/activityImport";
import { Activity, HISTORY_KEY, LIVE_KEY, readHistory, recordActivity } from "@/state/history";

const devices = {
  Garmin: "Forerunner 255, 265 en 965. Installeer het Connect IQ-gegevensveld uit het project. Stel duur en interval manueel in. Het veld volgt de activiteitstimer. Achteraf kan je een TCX uit Garmin Connect openen.",
  COROS: "Kies op een ondersteunde sportmodus Activiteitsmelding → Nutrition Alert. Stel het interval manueel in en stop bij de finish. Exporteer achteraf één activiteit als TCX vanuit Training Hub. Geen rechtstreekse livekoppeling.",
  "Galaxy Watch": "Voor Wear OS is er een zelfstandige timer in het project. Stel het plan manueel in en start tegelijk. Een melding via Galaxy Wearable vereist dat de telefoon is gekoppeld en browsermeldingen zijn toegelaten. Geen Samsung Health-koppeling."
};

export function TrainingLog({ interval, duration }: { interval: number; duration: number }) {
  const [device, select] = useState<keyof typeof devices>("Garmin");
  const [rows, setRows] = useState<Activity[]>([]);
  const [status, report] = useState("");
  const [active, setActive] = useState(false);
  useEffect(() => {
    try {
      setRows(readHistory());
      setActive(!!localStorage.getItem(LIVE_KEY));
    } catch { report("Lokale historiek is niet beschikbaar."); }
  }, []);

  async function importFile(file: File) {
    try {
      if (file.size > MAX_ACTIVITY_BYTES) throw Error("Kies een TCX van maximaal 8 MiB.");
      const x = parseActivity(await file.text());
      const added = recordActivity({ ...x, source: device + " · TCX", id: ["tcx", x.startMs, x.sport, x.durationSeconds].join("-") });
      setRows(readHistory());
      report(added ? "Activiteit lokaal bewaard." : "Die activiteit staat al in je historiek.");
    } catch (e) { report(e instanceof Error && /TCX/.test(e.message) ? e.message : "Importeren mislukt. Controleer het bestand en de lokale opslag."); }
  }
  return <>
    {active && <a className="block rounded-2xl bg-cyan-300 p-4 text-center font-bold text-slate-950" href="/live-session">Ga terug naar je lopende sessie</a>}
    <section className="fp-card space-y-4">
      <h2 className="text-xl font-semibold">Op je horloge</h2>
      <div className="flex flex-wrap gap-2">
        { (Object.keys(devices) as (keyof typeof devices)[]).map(name =>
          <button key={name} aria-pressed={device === name} onClick={() => select(name)}
            className="rounded-full border border-slate-600 px-4 py-3 text-sm aria-pressed:border-cyan-300 aria-pressed:text-cyan-200">{name}</button>) }
      </div>
      <p className="font-semibold text-cyan-200">{duration} min · {interval ? '30 g om de ' + interval + ' min' : 'Eetmeldingen uit'}</p>
      <p className="text-sm leading-6 text-slate-300">{devices[device]}</p>
      <p className="text-sm text-slate-400">Geen verbinding gemeten. Kies één meldingsbron om dubbele signalen te vermijden.</p>
    </section>
    <section className="fp-card space-y-4">
      <h2 className="text-xl font-semibold">Historiek</h2>
      <label className="block text-sm">Importeer één TCX van {device} (max. 8 MiB)
        <input type="file" accept=".tcx" className="mt-2 block w-full min-w-0 text-sm file:mr-2 file:rounded-xl file:border-0 file:bg-slate-700 file:px-3 file:py-3 file:text-white"
          onChange={event => {const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file);}} />
      </label>
      <p className="text-sm text-slate-400">De laatste 50 sessies blijven in deze browser. We bewaren enkel de samenvatting, zonder gps-spoor. Een import registreert geen inname.</p>
      <p role="status" className="text-cyan-200">{status}</p>
      {rows.length === 0 && <p>Nog geen trainingen bewaard.</p>}
      {rows.map(x => <article key={x.id} className="space-y-1 border-t border-slate-700 pt-3">
        <p className="text-xs text-slate-400">{new Date(x.startMs).toLocaleString("nl-BE")} · {x.source}</p>
        <p className="font-semibold">{x.sport} · {Math.floor(x.durationSeconds / 60)} min {x.durationSeconds % 60} s {x.distanceMeters !== null && "· " + (x.distanceMeters / 1000).toFixed(2) + " km"}</p>
        {x.carbs != null && <p>Genoteerd {x.carbs} g · gepland {x.planned} g. Hoe voelde je maag? Pas je volgende plan aan op wat je verdraagt.</p>}
        <button className="py-2 text-sm text-slate-300 underline" onClick={() => {
          try { const keep = readHistory().filter(r => r.id !== x.id); localStorage.setItem(HISTORY_KEY, JSON.stringify(keep)); setRows(keep); }
          catch { report("Verwijderen mislukt."); }
        }}>Verwijder activiteit</button>
      </article>)}
    </section>
  </>;
}
