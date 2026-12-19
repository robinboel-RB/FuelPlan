"use client";

import { useState } from "react";
import { galaxyIntent, galaxyResult, type GalaxyPlan } from "@/integrations/watch/galaxy";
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
    <p className="fp-copy">Installeer de FuelPlan-testapp 0.4.0 op je horloge met Wear OS. Je kan de Android-app op je telefoon overslaan.</p>
    <details className="fp-details">
      <summary>Hoe installeer ik de horlogeapp?</summary>
      <p>Deze testversie staat nog niet in de Play Store. Voor de installatie of update heb je één keer een computer nodig. Het APK-bestand openen op je telefoon installeert de horlogeapp niet.</p>
      <ol className="wrist-list mt-3">
        <li><div>Pak de <a className="underline" href="https://developer.android.com/tools/releases/platform-tools" target="_blank" rel="noopener noreferrer">Android Platform Tools</a> uit. Zet het testbestand <strong className="break-all">FuelPlan-Galaxy-Watch-0.4.0.apk</strong> in de map met adb. Gebruik op je computer en horloge hetzelfde vertrouwde wifinetwerk.</div></li>
        <li><div>Ga op je horloge naar <strong>Instellingen → Info horloge → Software-info</strong>. Tik vijf keer op Softwareversie. Ga terug naar Instellingen en zet bij Ontwikkelaarsopties ADB-foutopsporing en Draadloze foutopsporing aan.</div></li>
        <li><div>Kies <strong>Nieuw apparaat koppelen</strong>. Open een terminal in de map met adb. Vervang IP en KOPPELPOORT door de waarden op dit scherm en voer de koppelcode in als de computer erom vraagt.
          <code className="block my-2 break-all">./adb pair IP:KOPPELPOORT</code></div></li>
        <li><div>Ga één scherm terug naar Draadloze foutopsporing. Gebruik nu het IP-adres en de <strong>verbindingspoort</strong> van dat scherm. Bevestig de verbinding op je horloge als dat gevraagd wordt.
          <code className="block my-2 break-all">./adb connect IP:POORT</code>
          <code className="block my-2 break-all">./adb -s IP:POORT install -r FuelPlan-Galaxy-Watch-0.4.0.apk</code></div></li>
        <li><div>Na <strong>Success</strong> zet je beide foutopsporingsopties uit. Open FuelPlan op je horloge. Bij een installatieprobleem kan je de <a href="https://developer.samsung.com/health/sensor/guide/connect-watch.html" target="_blank" rel="noopener noreferrer" className="underline">schermbeelden van Samsung</a> volgen. Verwijder je vorige app niet zomaar, dan verlies je lokale resultaten.</div></li>
      </ol>
    </details>
    {!link || !codeForWatch ? <p className="fp-notice">Kies op Home een duur van 15 tot 720 hele minuten voor je horloge.</p> : <>
      {!count ? <p className="fp-notice">Je huidige plan heeft geen seintjes. Zet een vorig schema op je horloge uit via Autostart. Je horloge neemt wijzigingen hier niet vanzelf over.</p> : <>
        <div className="watch-code">
          <div><p className="fp-kicker">Plancode</p>
            <output aria-label="Plancode Galaxy Watch">{codeForWatch}</output></div>
          <a className="fp-text-link" href="#home">Wijzig plan</a>
        </div>
        <p><strong>{chosenSport} · {duration} min · {count} {count === 1 ? "seintje" : "seintjes"}</strong><br/>
          {!!interval && <>30 g om de {interval} min</>}
          {!!drinkInterval && drinkInterval < duration && <>{!!interval && " · "}{drinkMl ? drinkMl + " ml bij dorst" : "Dorstcheck"} om de {drinkInterval} min</>}</p>
        <ol className="wrist-list">
          <li><div>Open FuelPlan op je horloge. Tik op <strong>Plancode</strong>, vul de cijfers in en kies <strong>Bekijk plan → Overnemen</strong>.</div></li>
          <li><div>Kies <strong>Autostart → {chosenSport} → 18+ · Inschakelen</strong>. Geef toegang tot fysieke activiteit en meldingen.</div></li>
          <li><div>Start je training op je horloge. Controleer of <strong>FuelPlan gestart</strong> verschijnt. Je eerste seintje volgt na {alerts[0].minute} min.</div></li>
        </ol>
        <p className="fp-copy">Kies één sport, Lopen of Fietsen. Het schema blijft op je horloge. Bij een gewijzigd plan neem je de nieuwe code over en zet je Autostart opnieuw aan.</p>
        <details className="fp-details">
          <summary>Test eerst met je sportapp</summary>
          <p>Start een korte activiteit. FuelPlan reageert alleen als Wear OS de training doorgeeft. Dit kan bij Samsung Health verschillen per toestel. Controleer bij het stoppen of de timer ook stopt.</p>
          <p className="mt-2">Pauzeer en hervat ook in FuelPlan op je horloge. Bij een late of ontbrekende startmelding kijk je eerst of de timer loopt. Staat die stil? Start hem op je horloge. Laat de telefoontimer uit.</p>
          <p className="mt-2">Meldingen te laat? Controleer exacte alarmen, trilling en Niet storen op je horloge. Een polstest via je telefoon test alleen doorgestuurde meldingen.</p>
        </details>
      </>}
      {!opened ? <button type="button" className="fp-text-link" onClick={() => setOpened(true)}>Ik heb de twee testapps</button> : <>
        <p>Alternatief voor de plancode met de twee bijbehorende testapps. Kies <strong>Van telefoon</strong> op je horloge, open de Android-app en tik op <strong>Stuur naar mijn horloge</strong>. Bevestig met <strong>Overnemen</strong> en kies Autostart opnieuw.</p>
        <a className="fp-primary" href={link}>Open FuelPlan op Android</a>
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
