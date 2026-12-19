"use client";
import { useState, useEffect } from "react";
import { parseActivity, MAX_ACTIVITY_BYTES } from "@/integrations/watch/activityImport";
import { Activity, HISTORY_KEY, readHistory, recordActivity, importedRow, findMatch, isDuplicate } from "@/state/history";

import { GalaxyTransfer } from "./GalaxyTransfer";
import { GarminTransfer } from "./GarminTransfer";
import { CorosTransfer } from "./CorosTransfer";
import { AndroidAlerts } from "./AndroidAlerts";

const devices = ["Galaxy Watch", "Garmin", "COROS"] as const;
type Device = typeof devices[number];
const DEVICE_KEY = "fuelplan.watchChoice.v1";

export function TrainingLog({ interval, duration, view, busy }: { interval: number; duration: number; view: "history" | "watch"; busy: boolean }) {
  const [device, select] = useState<Device>("Galaxy Watch");
  function choose(name: Device) {
    select(name);
    setPending(null);
    report("");
    try { localStorage.setItem(DEVICE_KEY, name); }
    catch { report("De toestelkeuze kon niet bewaard worden."); }
  }
  const [rows, setRows] = useState<Activity[]>([]);
  const [status, report] = useState("");
  const [pending, setPending] = useState<{ file:Activity; match:Activity } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const last = localStorage.getItem(DEVICE_KEY);
      if (devices.some(name => name === last)) select(last as Device);
      setRows(readHistory());
    } catch { report("Lokale historiek is niet beschikbaar."); }
  }, [view]);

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
  const devicePicker = <div role="group" aria-label="Kies je horloge" className="flex flex-wrap gap-2">
    {devices.map(name => <button type="button" key={name} aria-pressed={device === name}
      disabled={loading} onClick={() => choose(name)}
      className="rounded-xl border border-slate-600 px-3 py-2 text-sm font-semibold aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950">
      {name}
    </button>)}
  </div>;
  if (view === "watch") return <section id="log" className="fp-card space-y-4">
    <p className="fp-kicker">Echte training · voorbereiding</p>
    <h2 className="fp-title">Op je horloge</h2>
    {devicePicker}
    <p className="font-bold">{duration} min · {interval ? '30 g om de ' + interval + ' min' : 'Eetmeldingen uit'}</p>
    {busy ? <p className="fp-notice">Rond eerst je webtraining af en controleer of je servermeldingen gestopt zijn. Zo vermijd je dubbele seintjes.</p> : <>
    <AndroidAlerts device={device} duration={duration} interval={interval}/>
    <h3 className="border-t border-slate-700 pt-4 text-lg font-bold">Of gebruik alleen je {device}</h3>
    {device === "Galaxy Watch" ? <GalaxyTransfer duration={duration} interval={interval}/> :
      device === "Garmin" ? <GarminTransfer duration={duration} interval={interval}/> :
      <CorosTransfer duration={duration} interval={interval}/>}
    <p className="fp-copy">De webapp leest geen livegegevens van dit horloge. Je kan de telefoontimer ook zonder meldingen gebruiken.</p>
    </>}
    <a href="#home" className="fp-text-link">Terug naar Home</a>
    {device !== "COROS" && <a href="#history" className="fp-text-link ml-3">Naar historiek</a>}
    {status && <p role="status">{status}</p>}
  </section>;

  return (
    <section id="history" className="fp-card space-y-4">
      <p className="fp-kicker">Echte trainingen · op dit toestel</p>
      <h2 className="fp-title">Historiek</h2>
      <details className="fp-details">
        <summary>Importeer een FIT of TCX</summary>
        <div className="space-y-3 pb-3">
          {devicePicker}
          <label className="block text-sm">Importeer één TCX van {device} of kies een FIT (max. 8 MiB)
            <input type="file" disabled={loading} accept=".tcx,.fit" className="mt-2 block w-full min-w-0 text-sm file:mr-2 file:rounded-xl file:border-0 file:bg-slate-700 file:px-3 file:py-3 file:text-white"
              onChange={event => {const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file);}} />
          </label>
          <p className="fp-copy">Alleen de laatste 50 sessies blijven in deze browser. We bewaren de samenvatting zonder gps-spoor. Een import registreert geen inname. Simulaties verschijnen hier nooit.</p>
        </div>
      </details>
      <p role="status" className="text-cyan-200">{status}</p>
      {pending && <div className="space-y-2 rounded-xl border border-amber-300/50 p-3">
        <p>{new Date(pending.file.startMs).toLocaleString("nl-BE")} · {Math.round(pending.file.durationSeconds / 60)} min</p>
        {pending.match.carbs !== undefined && !pending.match.importId &&
          <button className="w-full rounded-xl bg-cyan-300 font-bold text-slate-950" onClick={() => saveImport(pending.file, pending.match.id)}>Koppel aan telefoonsessie</button>}
        <button className="w-full" onClick={() => saveImport(pending.file)}>Als aparte training bewaren</button>
        <button className="w-full underline" onClick={() => {setPending(null); report("Import geannuleerd.");}}>Annuleer</button>
      </div>}
      {rows.length === 0 && <div className="rounded-2xl border border-slate-700 p-4"><p>Nog geen trainingen bewaard.</p><a className="fp-text-link" href="#home">Plan je eerste training</a></div>}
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
          if (!window.confirm("Deze training en de genoteerde inname verwijderen uit je lokale historiek?")) return;
          try { const keep = readHistory().filter(r => r.id !== x.id); localStorage.setItem(HISTORY_KEY, JSON.stringify(keep)); setRows(keep); }
          catch { report("Verwijderen mislukt."); }
        }}>Verwijder activiteit</button>
      </article>)}
    </section>
  );
}
