"use client";

import { WristGuide } from "./WristGuide";
import { useState } from "react";
import { galaxyIntent, galaxyResult, phonePlanIntent, type GalaxyPlan } from "@/integrations/watch/galaxy";
import { recordActivity } from "@/state/history";
import { sports, sportOf, type Sport } from "@/engine/fuelingEngine";
import { garminPlanCode as watchPlanCode } from "@/integrations/watch/garminCode";
import { timeline } from "@/engine/nutrition";

export function GalaxyTransfer(props: GalaxyPlan & { sport?: Sport; onImport?: () => void }) {
  const { duration, interval, drinkInterval, drinkMl } = props;
  const link = galaxyIntent(props);
  const codeForWatch = link && watchPlanCode({ duration, interval, drinkInterval, drinkMl });
  const chosenSport = sportOf(props.sport) === "cycling" ? "Fietsen" : "Lopen";
  const [discipline, setDiscipline] = useState(sportOf(props.sport));
  const [opened, setOpened] = useState(false);
  const [offer, setOffer] = useState(false);
  const phone = phonePlanIntent(props, sportOf(props.sport));
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const entry = galaxyResult(code);
  const alerts = timeline(duration, interval, drinkInterval, drinkMl);
  const count = alerts.length;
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
    <h3>Autostart op je Galaxy Watch</h3>
    <p className="fp-copy">Voor Wear OS. Je installeert beide apps vanaf je Android-telefoon.</p>
    <a className="fp-secondary" href="/install">Galaxy Watch installeren</a>
    {!link || !codeForWatch ? <p className="fp-notice">Kies op Home een duur van 15 tot 720 hele minuten voor je horloge.</p> : <>
      {!count ? <p className="fp-notice">{chosenSport} · {duration} min zonder seintjes. Zet een vorig schema op je horloge uit via Autostart. Je horloge neemt wijzigingen hier niet vanzelf over.</p> : <>
        <div className="watch-code">
          <div><p className="fp-kicker">Plancode</p>
            <output aria-label="Plancode Galaxy Watch">{codeForWatch}</output></div>
          <a className="fp-text-link" href="#home">Wijzig plan</a>
        </div>
        <p><strong>{chosenSport} · {duration} min · {count} {count === 1 ? "seintje" : "seintjes"}</strong><br/>
          {!!interval && <>30 g om de {interval} min</>}
          {!!drinkInterval && drinkInterval < duration && <>{!!interval && " · "}{drinkMl ? drinkMl + " ml bij dorst" : "Dorstcheck"} om de {drinkInterval} min</>}</p>
      </>}
      {phone && (!offer ?
        <button type="button" className="fp-text-link" onClick={() => setOffer(true)}>Plan naar de Android-app</button> :
        <div className="wrist-status">
          <strong>Alleen je plan overnemen</strong>
          <p>Je Android-app ontvangt je sport, duur en eet- en drinkritme. Kies in de app <strong>Plan overnemen</strong>. Je webprofiel en historiek blijven in deze browser.</p>
          <a className="fp-primary mt-3" href={phone}>Bekijk plan in de app</a>
          <button type="button" className="fp-text-link" onClick={() => setOffer(false)}>Annuleren</button>
        </div>)}
      {count > 0 && <>
        <p>Je eerste seintje volgt na {alerts[0].minute} min.</p>
        <WristGuide brand="Galaxy Watch" plan={{duration,interval,drinkInterval,drinkMl,sport:chosenSport === "Fietsen" ? "cycling" : "running"}}
          method="Autostart" steps={[
            {title:"Neem je plan over", content:<>Tik op je horloge op <strong>Plancode</strong>. Vul {codeForWatch} in en kies <strong>Bekijk plan → Overnemen</strong>. Controleer de duur en het ritme.</>},
            {title:"Zet Autostart aan", content:<>Kies <strong>Autostart → {chosenSport} → 18+ · Inschakelen</strong>. Geef toegang tot activiteit en meldingen. Herhaal deze stap na een wijziging.</>},
            {title:"Start op je horloge", content:<>Begin een training in je sportapp. Kijk of <strong>FuelPlan gestart</strong> verschijnt. Zo niet, kijk eerst of de timer al loopt. Start hem zo nodig op je horloge. Pauzeer en hervat ook in FuelPlan.</>}
          ]}/>
        <p className="fp-copy">Kies één sport, Lopen of Fietsen. Laat je telefoontimer uit. Controleer eerst of je sportapp de training doorgeeft.</p>
        <details className="fp-details">
          <summary>Test eerst met je sportapp</summary>
          <p>Start een korte activiteit. FuelPlan reageert alleen als Wear OS de training doorgeeft. Dit kan bij Samsung Health verschillen per toestel. Controleer bij het stoppen of de timer ook stopt.</p>
          <p className="mt-2">Pauzeer en hervat ook in FuelPlan op je horloge. Bij een late of ontbrekende startmelding kijk je eerst of de timer loopt. Staat die stil? Start hem op je horloge. Laat de telefoontimer uit.</p>
          <p className="mt-2">Meldingen te laat? Controleer exacte alarmen, trilling en Niet storen op je horloge. Een polstest via je telefoon test alleen doorgestuurde meldingen.</p>
        </details>
      </>}
      {count > 0 && (!opened ? <button type="button" className="fp-text-link" onClick={() => setOpened(true)}>Ik heb de twee testapps</button> : <>
        <p>Alternatief voor de plancode met de twee bijbehorende testapps. Kies <strong>Van telefoon</strong> op je horloge, open de Android-app en tik op <strong>Stuur naar mijn horloge</strong>. Bevestig met <strong>Overnemen</strong> en kies Autostart opnieuw.</p>
        <a className="fp-primary" href={link}>Open FuelPlan op Android</a>
      </>)}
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
