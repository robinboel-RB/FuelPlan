"use client";

import { useState } from "react";
import { galaxyIntent, galaxyResult, type GalaxyPlan } from "@/integrations/watch/galaxy";
import { recordActivity } from "@/state/history";
import { sports, sportOf, type Sport } from "@/engine/fuelingEngine";
import { timeline } from "@/engine/nutrition";

export function GalaxyTransfer(props: GalaxyPlan & { sport?: Sport; onImport?: () => void }) {
  const { duration, interval, drinkInterval, drinkMl } = props;
  const link = galaxyIntent(props);
  const [discipline, setDiscipline] = useState(sportOf(props.sport));
  const [opened, setOpened] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const entry = galaxyResult(code);
  const count = timeline(duration, interval, drinkInterval, drinkMl).length;
  function save() {
    if (!entry) return;
    try {
      const added = recordActivity({ ...entry, sport: sports[discipline] });
      setCode("");
      setNotice(added ? "Training bewaard in Historiek." : "Deze training staat al in Historiek.");
      props.onImport?.();
    } catch {
      setNotice("Bewaren mislukt. Controleer je opslag en je laatste 50 trainingen.");
    }
  }
  return <section aria-label="Galaxy Watch zonder telefoon" className="space-y-3 text-sm leading-6">
    <p>Voor Galaxy Watch4 en nieuwer met Wear OS. Gebruik Chrome op Android en de twee FuelPlan-testapps vanaf versie 0.3.0 uit dezelfde build.</p>
    {!link ? <p className="fp-notice">Kies 15 tot 720 hele minuten en controleer je intervallen. Voor dit plan kan je de livecoach op je telefoon gebruiken.</p> : <>
      <p><strong>{duration} min · {count} {count === 1 ? "seintje" : "seintjes"}</strong>
        {!!interval && <> · 30 g om de {interval} min</>}
        {!!drinkInterval && drinkInterval < duration && <> · {drinkMl ? drinkMl + " ml bij dorst" : "dorstcheck"} om de {drinkInterval} min</>}</p>
      {!opened ? <button type="button" className="fp-text-link" onClick={() => setOpened(true)}>Ik heb de twee testapps</button> : <>
        <ol className="wrist-list">
          <li><div>Tik in FuelPlan op je horloge op <strong>Van telefoon</strong>. Hou beide toestellen in de buurt.</div></li>
          <li><div>Open hieronder de Android-app. Controleer je plan en tik op <strong>Stuur naar mijn horloge</strong>.</div></li>
          <li><div>Kies <strong>Overnemen</strong> op je horloge. Voor seintjes met het scherm uit kies je <strong>Ook achtergrond</strong>. Controleer de toelatingen en tik op <strong>Start</strong>.</div></li>
        </ol>
        <a className="fp-primary" href={link}>Open FuelPlan op Android</a>
        <p>Controleer de ontvangst in de Android-app. De browser kan die niet meten. Opent er niets? Controleer de versie op beide toestellen. Gebruik anders de gewone meldingen via je telefoon.</p>
      </>}
    </>}
    <details className="fp-details">
      <summary>Training van je horloge bewaren</summary>
      <p>Na afloop kies je op je horloge <strong>Deel resultaat</strong>. Kies binnen een minuut in de Android-app bij de overdracht <strong>Haal resultaat op</strong>. Kopieer en plak de code hier vóór je de timer reset.</p>
      <label className="block my-2">Resultaatcode
        <input type="text" maxLength={100} autoComplete="off" spellCheck={false} autoCapitalize="off"
          className="w-full rounded-xl bg-black/30 px-3 py-3 text-base" value={code}
          placeholder="FPW1:…" onChange={event => { setCode(event.target.value); setNotice(""); }}/>
      </label>
      {entry ? <>
        <p>{new Date(entry.startMs).toLocaleString("nl-BE")} · {Math.floor(entry.durationSeconds / 60)} min {entry.durationSeconds % 60} s
          {" · "}{entry.carbs} g · {drinkTotal(entry.drinks, entry.waterMl)}</p>
        <label className="block my-3">Sport van deze training
          <select className="block w-full rounded-xl bg-black/30 p-2" value={discipline} onChange={e => setDiscipline(sportOf(e.target.value))}>
            {Object.entries(sports).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="fp-primary" onClick={save}>Bewaar in Historiek</button>
      </> : code && <p role="alert">Deze code klopt niet. Kopieer de volledige code uit de Android-app en controleer de klok van je horloge.</p>}
      {notice && <p role="status">{notice}</p>}
    </details>
  </section>;
}

function drinkTotal(count = 0, ml?: number) {
  if (ml !== undefined) return ml + " ml";
  return count + " keer gedronken";
}
