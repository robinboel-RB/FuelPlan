"use client";
import { useState, useEffect } from "react";
import { parseActivity, MAX_ACTIVITY_BYTES } from "@/integrations/watch/activityImport";
import { Activity, HISTORY_KEY, readHistory, recordActivity, importedRow, findMatch, isDuplicate, garminUpgrade } from "@/state/history";

import { garminTotals } from "@/integrations/watch/garminResult";
import { type Sport } from "@/engine/fuelingEngine";
import { prefersWatch, readPending } from "@/state/wrist";
import { WatchSetup } from "./WatchSetup";
import { GarminTransfer } from "./GarminTransfer";
import { brands, type Device } from "./WristTest";
import { GalaxyTransfer } from "./GalaxyTransfer";
import { AppleTransfer } from "./AppleTransfer";
import { CorosImport, CorosTransfer } from "./CorosTransfer";

const devices = Object.keys(brands) as Device[];
const DEVICE_KEY = "fuelplan.watchChoice.v1";

function elapsed(seconds: number) {
  const hours = Math.floor(seconds/3600), minutes = Math.floor(seconds/60) % 60;
  return [hours && hours + " u", minutes && minutes + " min", seconds % 60 && seconds % 60 + " s"]
    .filter(Boolean).join(" ") || "0 s";
}

function WatchResult({ row }: { row: Activity }) {
  const result = row.garmin;
  if (!result) return null;
  const plan = garminTotals(result, row.garminDurationSeconds ?? row.durationSeconds);
  if (!plan) return null;
  return <div className="fp-copy">
    {result.unidentified && <p>Testbestand zonder Garmin-app-ID. Controleer de waarden zelf. De herkomst is niet bevestigd.</p>}
    <strong>{result.mode === "solo" ? "FuelPlan Solo" : "Connect IQ-veld"} · {plan.duration} min gepland</strong>
    {row.garminDurationSeconds && row.garminDurationSeconds !== row.durationSeconds &&
      <p>Actieve tijd op je Garmin · {elapsed(row.garminDurationSeconds)}</p>}
    <p>{result.alerts} van {plan.expected} seintjes getoond tijdens je actieve tijd.</p>
    {plan.interval > 0 && <p>30 g om de {plan.interval} min</p>}
    {plan.drinkInterval > 0 && <p>{plan.drinkMl ? plan.drinkMl + " ml bij dorst" : "Dorstcheck"} om de {plan.drinkInterval} min</p>}
    {!result.intake ? <p>Het veld registreert geen inname.</p> :
      <p>Op je horloge genoteerd · {result.intake.carbs} g · {result.intake.drinks}× gedronken{result.intake.waterMl > 0 && " · " + result.intake.waterMl + " ml"}</p>}
  </div>;
}

export function TrainingLog({ sport, interval, duration, drinkInterval, drinkMl, view, busy }: { sport?: Sport; drinkInterval: number; drinkMl: number; interval: number; duration: number; view: "history" | "watch"; busy: boolean }) {
  const transfer = { duration, interval, drinkInterval, drinkMl, sport: sport === "triathlon" ? undefined : sport };
  const [device, select] = useState<Device>("Galaxy Watch");
  function choose(name: Device) {
    select(name);
    setPending(null);
    report("");
    if (view === "history") return;
    try { localStorage.setItem(DEVICE_KEY, name); }
    catch { report("De toestelkeuze kon niet bewaard worden."); }
  }
  const [rows, setRows] = useState<Activity[]>([]);
  const [status, report] = useState("");
  const [pending, setPending] = useState<{ file:Activity; match?:Activity; upgrade?:boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [notice, setNotice] = useState({ id: "", text: "" });
  const [period, setPeriod] = useState(0);

  useEffect(() => {
    setPeriod(0);
    setPending(null);
    report("");
    try {
      const last = (view === "watch" && readPending()?.device) || localStorage.getItem(DEVICE_KEY);
      if (devices.some(name => name === last)) select(last as Device);
      else {
        const preferred = /iPhone/i.test(navigator.userAgent) ? "Apple Watch" : "Galaxy Watch";
        select(preferred);
        if (view === "watch" && prefersWatch()) localStorage.setItem(DEVICE_KEY, preferred);
      }
      setRows(readHistory());
      setUnreadable(false);
    } catch { setUnreadable(true); }
    function sync(event: StorageEvent) {
      if (event.key && event.key !== HISTORY_KEY) return;
      try { setRows(readHistory()); setUnreadable(false); }
      catch { setUnreadable(true); }
    }
    window.addEventListener("storage",sync);
    return () => window.removeEventListener("storage",sync);
  }, [view]);

  function saveImport(file: Activity, linkTo?: string) {
    try {
      const added = recordActivity(file, linkTo);
      setRows(readHistory());
      setPeriod(0);
      report(added ? (linkTo ? "Training gekoppeld. Je innames zijn behouden." : "Activiteit lokaal bewaard.") :
        "Die activiteit staat al in je historiek.");
      setPending(null);
    } catch { report("Kon deze activiteit niet bewaren. Controleer je opslag en de laatste 50 sessies."); }
  }

  function reviewImport(row: Activity) {
    try {
      const previous = readHistory();
      const upgrade = garminUpgrade(previous, row);
      const match = findMatch(previous, row);
      if (upgrade) {
        setPending({file: row, match: upgrade, upgrade: true});
        report("Deze activiteit staat al in Historiek. Voeg het plan van je Garmin toe aan dezelfde training.");
      } else if (match && !isDuplicate(previous, row)) {
        setPending({file: row, match});
        report("Mogelijk dezelfde training als " + match.source + " van " +
          new Date(match.startMs).toLocaleString("nl-BE") + ". Controleer de duur en starttijd.");
      } else if (row.garmin && !isDuplicate(previous, row)) {
        setPending({file: row});
        report("Controleer het resultaat van je Garmin voordat je het bewaart.");
      } else saveImport(row);
    } catch { report("Controleer eerst de lokale opslag van je historiek."); }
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
      reviewImport(row);
    } catch (e) {
      report(e instanceof Error && /TCX|FIT/.test(e.message) ? e.message :
        "Importeren mislukt. Controleer het bestand en de lokale opslag.");
    } finally { setLoading(false); }
  }
  const devicePicker = <div role="group" aria-label="Kies je horloge" className="account-switch account-devices">
    {devices.map(name => <button type="button" key={name} aria-pressed={device === name}
      disabled={loading} onClick={() => choose(name)}>
      {name}
    </button>)}
  </div>;
  if (view === "watch") return <section id="log" className="fp-card space-y-4">
    {busy ? <p className="fp-notice">Rond eerst je webtraining af en controleer of je meldingen gestopt zijn. Zo vermijd je dubbele seintjes.</p> : <>
      <WatchSetup device={device} choose={choose}>
      <div className="fp-offline" key={[device, sport, duration, interval, drinkInterval, drinkMl].join(":")}>
        {sport === "triathlon" ?
          <p className="fp-notice">Voor de combinatie van fietsen en lopen gebruik je de livecoach na het zwemmen. Voor een afzonderlijke discipline kies je Lopen of Fietsen op Home.</p> :
          device === "Garmin" ? <GarminTransfer {...transfer}/> :
          device === "Galaxy Watch" ? <GalaxyTransfer {...transfer} sport={sport} onImport={() => setRows(readHistory())}/> :
          device === "Apple Watch" ? <AppleTransfer {...transfer}/> : <CorosTransfer {...transfer}/>}
      </div>
      </WatchSetup>
    </>}
    <div className="account-foot">
      <a href="#home" className="fp-text-link">Terug naar Home</a>
      <a href="#history" className="fp-text-link">Importeer in Historiek</a>
    </div>
    {status && <p role="status">{status}</p>}
  </section>;

  function feedback(id: string, notes: string) {
    try {
      const current = readHistory();
      if (!current.some(row => row.id === id)) throw Error();
      const next = current.map(row => row.id === id ? {...row, notes} : row);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      setRows(next);
      setNotice({id, text: notes ? "Feedback bewaard." : "Feedback verwijderd."});
    } catch { setNotice({id, text: "Je feedback kon niet bewaard worden."}); }
  }
  function remove(activity: Activity) {
    if (!window.confirm("De training van " + new Date(activity.startMs).toLocaleString("nl-BE") +
      " en de bijbehorende gegevens verwijderen uit je historiek?")) return;
    try {
      const keep = readHistory().filter(r => r.id !== activity.id);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(keep));
      setRows(keep);
      if (pending?.match?.id === activity.id) setPending(null);
      report("Training verwijderd.");
    } catch { setNotice({id: activity.id, text: "Verwijderen mislukt."}); }
  }

  const today = new Date();
  const after = new Date(today.getFullYear(),today.getMonth(),today.getDate() - period + 1);
  const until = new Date(today.getFullYear(),today.getMonth(),today.getDate() + 1);
  const activities = rows.filter(x => !period || (x.startMs >= after.getTime() && x.startMs < until.getTime()))
    .sort((a,b) => b.startMs - a.startMs);
  const totalSeconds = activities.reduce((s,x) => s + x.durationSeconds, 0);
  const tracked = activities.filter(x => x.distanceMeters !== null);
  const distance = tracked.reduce((s,x) => s + (x.distanceMeters ?? 0), 0);
  const monthOf = (entry: Activity) => new Date(entry.startMs).toLocaleDateString("nl-BE", {month:"long",year:"numeric"});
  return (
    <section id="history" className="space-y-4">
      <div className="account-topline">
        <h2 className="fp-title">Historiek</h2>
        <span className="account-chip">Op dit toestel</span>
      </div>
      {unreadable && <p className="fp-notice" role="alert">Je historiek is niet leesbaar. Controleer de opslag van je browser.</p>}
      {!unreadable && rows.length > 0 && <div className="fp-card account-panel">
        <div className="account-switch" role="group" aria-label="Periode">
          {[7,30,0].map(days => <button key={days} aria-pressed={period === days}
            onClick={() => setPeriod(days)}>{days ? days + " dagen" : "Alles"}</button>)}
        </div>
        {activities.length ? <>
          <dl className="account-stats" aria-live="polite">
            <div><dt>{activities.length === 1 ? "Training" : "Trainingen"}</dt><dd>{activities.length}</dd></div>
            <div><dt>Totale tijd</dt><dd>{totalSeconds < 60 ? totalSeconds + " s" :
              totalSeconds < 3600 ? Math.floor(totalSeconds / 60) + " min" :
              Math.floor(totalSeconds / 3600) + "u" + String(Math.floor(totalSeconds / 60) % 60).padStart(2, "0")}</dd></div>
            {tracked.length > 0 && <div><dt>Afstand (km)</dt><dd>{(distance/1000).toLocaleString("nl-BE",{maximumFractionDigits:2})}</dd></div>}
          </dl>
          {tracked.length > 0 && tracked.length < activities.length &&
            <p className="account-caption">Afstand gekend voor {tracked.length} van de {activities.length} trainingen.</p>}
        </> : <p className="fp-copy mt-4">Geen trainingen in deze periode. Kies Alles voor je volledige historiek.</p>}
      </div>}

      {!unreadable && !rows.length && <div className="fp-card account-empty">
        <svg aria-hidden="true" viewBox="0 0 64 50" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 41h36a8 8 0 1 0 0-16H21a8 8 0 1 1 0-16h20" strokeDasharray="3 5"/>
          <circle cx="7" cy="41" r="4"/><circle cx="51" cy="9" r="6"/><path d="M51 9h.1"/>
        </svg>
        <h3>Nog geen trainingen bewaard.</h3>
        <p className="fp-copy">Na je eerste training zie je hier je tijd en genoteerde inname. Je kan ook een activiteit van je horloge toevoegen.</p>
        <a className="fp-primary" href="#home">Plan je eerste training</a>
      </div>}

      <div className="fp-card account-import">
        <CorosImport disabled={loading || unreadable || busy} onImport={x => reviewImport(importedRow(x, "COROS · FIT"))}/>
        <details className="fp-details">
          <summary>Importeer een FIT of TCX</summary>
          <div className="space-y-3 pb-3">
            {devicePicker}
            <label className="block text-sm">Importeer één TCX van {device} of kies een FIT (max. 8 MiB)
              <input type="file" disabled={loading || unreadable} accept=".tcx,.fit"
                onChange={event => {const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file);}} />
            </label>
            <p className="account-caption">Het bestand blijft op je toestel. We bewaren alleen de samenvatting, zonder gps-spoor. Een seintje telt nooit als inname. Controleer bij Garmin de extra gegevens uit het originele FIT-bestand.</p>
          </div>
        </details>
        <p role="status" className="account-status">{status}</p>
        {pending && <div className="space-y-2 py-3">
          <p>Bestand · {new Date(pending.file.startMs).toLocaleString("nl-BE")} · {Math.round(pending.file.durationSeconds / 60)} min</p>
          <WatchResult row={pending.file}/>
          {pending.match && <p className="fp-copy">In je historiek · {Math.round(pending.match.durationSeconds / 60)} min</p>}
          {pending.match?.carbs !== undefined && pending.file.garmin?.intake &&
            <p>Bij koppelen blijven je eerdere innames staan. Je ziet de horlogewaarden apart. De hoeveelheden worden niet opgeteld.</p>}
          {pending.upgrade ? <button className="fp-primary" onClick={() => saveImport(pending.file, pending.match?.id)}>Garmin-gegevens toevoegen</button> : <>
            {pending.match?.carbs !== undefined && !pending.match.importId && !pending.match.garmin &&
              <button className="fp-primary" onClick={() => saveImport(pending.file, pending.match?.id)}>Koppel aan telefoonsessie</button>}
            <button className={pending.match ? "fp-secondary w-full" : "fp-primary"} onClick={() => saveImport(pending.file)}>
              {pending.match ? "Als aparte training bewaren" : "Bewaar Garmin-training"}
            </button>
          </>}
          <button className="fp-text-link mx-auto" onClick={() => {setPending(null); report("Import geannuleerd.");}}>Annuleer</button>
        </div>}
      </div>

      {!unreadable && activities.map((x,i) => {
        const date = new Date(x.startMs);
        const title = x.sport === "Running" ? "Lopen" : x.sport === "Biking" ? "Fietsen" : x.sport === "Other" ? "Activiteit" : x.sport;
        const month = monthOf(x);
        return <div key={x.id}>
          {(i === 0 || monthOf(activities[i-1]) !== month) && <h3 className="fp-kicker mb-2">{month}</h3>}
          <article className="fp-card account-session">
            <div className="account-topline">
              <div>
                <h4>{title} <span>· {date.toLocaleDateString("nl-BE",{day:"numeric",month:"short"})} om {date.toLocaleTimeString("nl-BE", {hour:"2-digit",minute:"2-digit"})}</span></h4>
                <p className="account-caption">{x.source}</p>
              </div>
              <button className="account-delete" aria-label="Verwijder activiteit" title="Verwijder activiteit" onClick={() => remove(x)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7"/>
                </svg>
              </button>
            </div>
            <p className="account-duration">{elapsed(x.durationSeconds)}{x.distanceMeters !== null && " · " + (x.distanceMeters / 1000).toLocaleString("nl-BE",{minimumFractionDigits:2,maximumFractionDigits:2}) + " km"}</p>
            <WatchResult row={x}/>
            {x.carbs != null && (!x.garmin?.intake || x.importId) && <p className="account-carbs">{x.garmin?.intake ? "Eerder genoteerd" : "Genoteerd"} {x.carbs} g{x.planned != null && <span> · Gepland {x.planned} g</span>}</p>}
            {x.garmin?.intake && !x.importId && <p className="account-carbs">Gepland tijdens je actieve tijd · {x.planned} g · {x.plannedDrinks} dorstchecks</p>}
            {(!x.garmin?.intake || x.importId) && (!!x.drinks || !!x.plannedDrinks) && <p className="fp-copy">
              {x.drinks || 0}× gedronken{(x.waterMl || 0) > 0 && " · " + x.waterMl + " ml"}
              {x.plannedDrinks !== undefined && " · " + x.plannedDrinks + " gepland"}
            </p>}
            <label className="account-feedback">Hoe voelde het?
              <select value={x.notes ?? ""} onChange={event => feedback(x.id,event.target.value)}>
                <option value="">Nog geen feedback</option><option>Goed verdragen</option>
                <option>Maaglast</option><option>Moeilijk om het plan te volgen</option>
              </select>
            </label>
            {notice.id === x.id && <p aria-live="polite" className="account-caption mt-2">{notice.text}</p>}
          </article>
        </div>;
      })}
      <p className="account-caption">Alleen de laatste 50 trainingen blijven in deze browser.</p>
    </section>
  );
}
