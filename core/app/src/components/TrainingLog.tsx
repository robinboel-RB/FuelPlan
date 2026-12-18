"use client";
import { useState, useEffect } from "react";
import { parseActivity, MAX_ACTIVITY_BYTES } from "@/integrations/watch/activityImport";
import { Activity, HISTORY_KEY, readHistory, recordActivity, importedRow, findMatch, isDuplicate } from "@/state/history";

const devices = {
  Garmin: "Een FIT-looptraining gebruikt de trainingsspeler van je Garmin. De stapnaam en trilling verschillen per model. De afzonderlijke Connect IQ-broncode voor de Forerunner 255, 265 en 965 moet nog op een horloge getest worden.",
  COROS: "Kies op een ondersteunde sportmodus Activiteitsmelding → Nutrition Alert. Stel het interval manueel in en stop bij de finish. Exporteer achteraf één FIT via de COROS-app of een TCX via Training Hub. Geen rechtstreekse livekoppeling.",
  "Galaxy Watch": "Galaxy Watch4 en nieuwer met Wear OS. De zelfstandige timer start met seintjes uit. Vanaf 18 jaar kan je voorgrond of ook achtergrond kiezen. Sta dan meldingen toe. Android kan ze vertragen. Na twee minuten vervalt een achtergrondseintje. Kies 15 tot 720 min in stappen van 15 min. Stel het plan manueel in en start tegelijk. Een melding via Galaxy Wearable vereist dat de telefoon is gekoppeld en browsermeldingen zijn toegelaten. Geen Samsung Health-koppeling."
};

export function TrainingLog({ interval, duration }: { interval: number; duration: number }) {
  const [device, select] = useState<keyof typeof devices>("Garmin");
  const [rows, setRows] = useState<Activity[]>([]);
  const [status, report] = useState("");
  const [pending, setPending] = useState<{ file:Activity; match:Activity } | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  async function downloadWorkout() {
    setExporting(true);
    setExportError("");
    try {
      const { encodeRunningWorkout } = await import("@/integrations/watch/garminWorkout");
      const bytes = encodeRunningWorkout(duration, interval);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type:"application/octet-stream"}));
      const link = document.createElement("a");
      link.download = "FuelPlan-" + duration + "m.fit";
      link.href = url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { setExportError("Download mislukt. Controleer je verbinding of neem het plan manueel over."); }
    finally { setExporting(false); }
  }

  useEffect(() => {
    try {
      setRows(readHistory());
    } catch { report("Lokale historiek is niet beschikbaar."); }
  }, []);

  function saveImport(file: Activity, linkTo?: string) {
    try {
      const added = recordActivity(file, linkTo);
      setRows(readHistory());
      report(added ? (linkTo ? "Training gekoppeld. Je innames zijn behouden." : "Activiteit lokaal bewaard.") :
        "Die activiteit staat al in je historiek.");
      setPending(null);
    } catch { report("Kon deze activiteit niet bewaren. Controleer je opslag en de laatste 50 sessies."); }
  }

  async function importFile(file: File) {
    setPending(null);
    setLoading(true);
    report("Bestand controleren…");
    try {
      if (file.size > MAX_ACTIVITY_BYTES) throw Error("Kies een FIT of TCX van maximaal 8 MiB.");
      const fit = /\.fit$/i.test(file.name);
      const x = fit
        ? (await import("@/integrations/watch/fitImport")).parseFit(new Uint8Array(await file.arrayBuffer()))
        : parseActivity(await file.text());
      const row = importedRow(x, device + (fit ? " · FIT" : " · TCX"));
      const previous = readHistory();
      const match = findMatch(previous, row);
      if (match && !isDuplicate(previous, row)) {
        setPending({file: row, match});
        report("Mogelijk dezelfde training als " + match.source + " van " +
          new Date(match.startMs).toLocaleString("nl-BE") + ". Controleer de duur en starttijd.");
      } else saveImport(row);
    } catch (e) {
      report(e instanceof Error && /TCX|FIT/.test(e.message) ? e.message :
        "Importeren mislukt. Controleer het bestand en de lokale opslag.");
    } finally { setLoading(false); }
  }
  return <>
    <section className="fp-card space-y-4">
      <h2 className="text-xl font-semibold">Op je horloge</h2>
      <div className="flex flex-wrap gap-2">
        { (Object.keys(devices) as (keyof typeof devices)[]).map(name =>
          <button key={name} aria-pressed={device === name} onClick={() => select(name)}
            className="rounded-full border border-slate-600 px-4 py-3 text-sm aria-pressed:border-cyan-300 aria-pressed:text-cyan-200">{name}</button>) }
      </div>
      <p className="font-semibold text-cyan-200">{duration} min · {interval ? '30 g om de ' + interval + ' min' : 'Eetmeldingen uit'}</p>
      <p className="text-sm leading-6 text-slate-300">{devices[device]}</p>
      {device === "Garmin" && duration <= 1440 && <div className="space-y-2">
        <button className="w-full rounded-xl border border-cyan-300/50 px-3 py-3 font-semibold text-cyan-200"
          disabled={exporting} onClick={downloadWorkout}>Download Garmin-training (.fit)</button>
        {exportError && <p role="alert">{exportError}</p>}
        <p className="text-sm leading-6 text-slate-300">Zet het bestand via een computer en USB in <strong>GARMIN/NewFiles</strong>. Koppel veilig los en controleer de stappen onder Lopen → Training → Mijn workouts. Een nieuwe stap is een herinnering. De training kan een andere gestructureerde training niet tegelijk afspelen.</p>
      </div>}
      {((device === "Galaxy Watch" && (duration > 720 || duration % 15 !== 0)) ||
        (device === "Garmin" && duration > 1440)) &&
        <p className="text-sm text-amber-200">Je duur past niet in de horloge-instellingen. Gebruik hiervoor de telefoontimer.</p>}
      {!interval && <p className="text-sm text-amber-200">Laat ook de meldingen op je horloge uit. Gebruik dan de telefoontimer.</p>}
      <p className="text-sm text-slate-400">Geen verbinding gemeten. Kies één meldingsbron om dubbele signalen te vermijden.</p>
    </section>
    <section id="history" className="fp-card space-y-4">
      <h2 className="text-xl font-semibold">Historiek</h2>
      <label className="block text-sm">Importeer één TCX van {device} of kies een FIT (max. 8 MiB)
        <input type="file" disabled={loading} accept=".tcx,.fit" className="mt-2 block w-full min-w-0 text-sm file:mr-2 file:rounded-xl file:border-0 file:bg-slate-700 file:px-3 file:py-3 file:text-white"
          onChange={event => {const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file);}} />
      </label>
      <p className="text-sm text-slate-400">De laatste 50 sessies blijven in deze browser. We bewaren enkel de samenvatting, zonder gps-spoor. Een import registreert geen inname.</p>
      <p role="status" className="text-cyan-200">{status}</p>
      {pending && <div className="space-y-2 rounded-xl border border-amber-300/50 p-3">
        <p>{new Date(pending.file.startMs).toLocaleString("nl-BE")} · {Math.round(pending.file.durationSeconds / 60)} min</p>
        {pending.match.carbs !== undefined && !pending.match.importId &&
          <button className="w-full rounded-xl bg-cyan-300 font-bold text-slate-950" onClick={() => saveImport(pending.file, pending.match.id)}>Koppel aan telefoonsessie</button>}
        <button className="w-full" onClick={() => saveImport(pending.file)}>Als aparte training bewaren</button>
        <button className="w-full underline" onClick={() => {setPending(null); report("Import geannuleerd.");}}>Annuleer</button>
      </div>}
      {rows.length === 0 && <p>Nog geen trainingen bewaard.</p>}
      {rows.map(x => <article key={x.id} className="space-y-1 border-t border-slate-700 pt-3">
        <p className="text-xs text-slate-400">{new Date(x.startMs).toLocaleString("nl-BE")} · {x.source}</p>
        <p className="font-semibold">{x.sport} · {Math.floor(x.durationSeconds / 60)} min {x.durationSeconds % 60} s {x.distanceMeters !== null && "· " + (x.distanceMeters / 1000).toFixed(2) + " km"}</p>
        {x.carbs != null && <p>Genoteerd {x.carbs} g · gepland {x.planned} g. Hoe voelde je maag? Pas je volgende plan aan op wat je verdraagt.</p>}
        <label className="block text-sm text-slate-300">Hoe voelde het?
          <select className="mt-1 block w-full rounded-xl bg-slate-800 px-3" value={x.notes ?? ""}
            onChange={event => {
              try {
                const next = readHistory().map(r => r.id === x.id ? {...r, notes:event.target.value} : r);
                localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); setRows(next);
              } catch { report("Je feedback kon niet bewaard worden."); }
            }}>
            <option value="">Nog geen feedback</option><option>Goed verdragen</option>
            <option>Maaglast</option><option>Moeilijk om het plan te volgen</option>
          </select>
        </label>
        <button className="py-2 text-sm text-slate-300 underline" onClick={() => {
          try { const keep = readHistory().filter(r => r.id !== x.id); localStorage.setItem(HISTORY_KEY, JSON.stringify(keep)); setRows(keep); }
          catch { report("Verwijderen mislukt."); }
        }}>Verwijder activiteit</button>
      </article>)}
    </section>
  </>;
}
