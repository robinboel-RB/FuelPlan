"use client";

import { useEffect, useState } from "react";
import { garminOffer, type GarminSport, type GarminTarget } from "@/integrations/watch/garminCode";

const models = ["255", "265", "965"];
const basePath = "/apps/garmin/";

export function GarminNative({ code, sport, mode }: { code: number; sport: GarminSport; mode: GarminTarget }) {
  const [model, select] = useState("");
  const [android, setAndroid] = useState(false);
  const [offer, showOffer] = useState(false);
  useEffect(() => setAndroid(/Android/i.test(navigator.userAgent)), []);
  const solo = mode === "solo";
  const name = solo ? "FuelPlan Solo" : "het FuelPlan-veld";
  const profile = sport === "running" ? "Lopen" : "Fietsen";
  const link = garminOffer(code, sport, mode);
  const file = (solo ? "FuelPlanSolo" : "FuelPlan") + "-fr" + model + ".prg";
  const settings = solo ? "FuelPlan Solo → Plancode" : "Sportinstellingen → Connect IQ → FuelPlan";
  return <section aria-label="Connect IQ instellen" className="space-y-3">
    <div className="wrist-summary">
      <h3>{solo ? "FuelPlan Solo" : "In je gewone Garmin-activiteit"}</h3>
      <p>{solo
        ? "Neem je training op en noteer op je pols wat je eet en drinkt. Solo maakt een eigen opname zonder gps-route."
        : "Het veld volgt de timer van je sport, ook bij pauze en hervatten. Je behoudt je gewone schermen en gps. Inname noteer je apart."}</p>
      <p className="mt-2 text-[var(--accent)]">Testversie voor Forerunner 255, 265 en 965</p>
    </div>

    <details className="fp-details">
      <summary>1. Installeer {name} via USB</summary>
      <p>Kies je exacte model. Voor andere uitvoeringen, zoals S of Music, gebruik je de andere opties. Deze test staat buiten de Connect IQ Store.</p>
      <label className="block my-3">Mijn Garmin
        <select className="block w-full mt-1 rounded-xl bg-black/25 p-2" value={model}
          onChange={e => select(e.target.value)}>
          <option value="">Kies je Forerunner</option>
          {models.map(m => <option key={m} value={m}>Forerunner {m}</option>)}
        </select>
      </label>
      {models.includes(model) && <a className="fp-primary" href={basePath + file} download={file}>
        {solo ? "Download Solo" : "Download veld"} · FR {model} (.prg)
      </a>}
      <p className="mt-2">Sluit je horloge met een datakabel aan op een computer. Kopieer het PRG-bestand naar <strong>GARMIN/APPS</strong>. Koppel veilig los.</p>
      {solo ? <p>Open <strong>FuelPlan Solo</strong> in de activiteitenlijst. Gebruik UP en DOWN om te kiezen en START om te bevestigen.</p> :
        <p>Voeg <strong>FuelPlan</strong> bij {profile} toe als gegevensveld. Kies bij voorkeur één groot veld. Schakel ook <strong>Waarschuwingen → Connect IQ → FuelPlan</strong> in voor schermmeldingen.</p>}
      <p>Test in <strong>{settings} → {profile}</strong> eerst code <strong>1</strong>. Kies Bewaren en start {solo ? "je sport in Solo" : "je sport"}. Na één actieve minuut verwacht je een testsignaal. Stop na twee minuten en verwijder de proef.</p>
    </details>

    <div className="space-y-2">
      <h4 className="font-semibold">2. Zet je plan klaar</h4>
      <div className="watch-code"><span>{profile}</span><output aria-label="Plancode Garmin">{code}</output></div>
      <p>Open <strong>{settings} → {profile}</strong> op je horloge. Voer de code in, controleer je duur en ritme en kies <strong>Bewaren</strong>.</p>
      <p className="fp-copy">Je code blijft actief voor deze sport. Vervang ze bij een nieuw plan. Code 0 zet ze uit.</p>
      {android && link && <details className="fp-details" onToggle={e => showOffer(e.currentTarget.open)}>
        <summary>Voorstel sturen via Android</summary>
        <p>Optioneel met Garmin Connect en de aparte testapp op Android 8 of nieuwer. Open vooraf {name} op je horloge{solo ? "" : " via de veldinstellingen (Connect IQ 5 of hoger)"}.</p>
        <a className="fp-text-link" href={basePath + "FuelPlan-Garmin-Transfer-0.1.0-test.apk"} download>Download Garmin-overdracht (.apk)</a>
        <p>Alleen je sport en plancode gaan mee met een tijdstempel. Kies je gekoppelde horloge en bevestig het versturen in de testapp.</p>
        {offer && <a className="fp-secondary my-2" href={link}>Open voorstel voor {name}</a>}
        <p>Kies binnen tien minuten <strong>{settings} → Van telefoon → Bewaren</strong>. Controleer de code op je pols. Verschijnt er niets? Voer ze hierboven handmatig in.</p>
      </details>}
    </div>

    <div className="space-y-2">
      <h4 className="font-semibold">3. Start op je horloge</h4>
      {solo ? <>
        <p>Kies <strong>FuelPlan Solo → {profile} → START</strong>. Hou Solo vooraan. Druk op BACK om je inname te noteren of de laatste invoer terug te draaien.</p>
        <p>Druk op START om te pauzeren. Kies <strong>Hervatten</strong> of <strong>Opslaan</strong>.</p>
      </> : <p>Kies <strong>{profile} → START</strong>. Gebruik de gewone Garmin-knoppen om te pauzeren, te hervatten en op te slaan. Test ook het seintje als je een ander scherm bekijkt.</p>}
      <p className="fp-copy">Laat andere voedingsmeldingen uit. Een seintje telt nooit als inname. Haal gemiste porties niet in. Aan het einde van het plan loopt je opname door tot je zelf stopt.</p>
      <details className="fp-details">
        <summary>Terug naar je dashboard</summary>
        <p>Open de opgeslagen activiteit in Garmin Connect op je computer en kies het originele FIT-bestand. Pak een eventuele zip uit. Kies in <strong>Historiek → Importeer een FIT of TCX</strong> het activiteitbestand en controleer de samenvatting.</p>
        <p>Met de extra FIT-velden zie je je plan en getoonde seintjes{solo && ", plus wat je zelf in Solo hebt genoteerd"}. Zonder die velden blijft alleen de activiteit over. Je historiek blijft op dit toestel.</p>
      </details>
    </div>
  </section>;
}
