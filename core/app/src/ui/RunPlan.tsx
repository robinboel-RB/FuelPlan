"use client";

import { useState } from "react";
import { drinkPlan, DRINK_INTERVALS, DRINK_VOLUMES, plannedMoments } from "@/engine/nutrition";
import { sports, sportOf, type CoachInput } from "@/engine/fuelingEngine";
import { formatPaceInput } from "@/utils/format";
import { Icon, type useWatchState } from "./Navigation";

interface Props {
  input: CoachInput;
  schedule: number[];
  saved: boolean;
  ready: boolean;
  offline: boolean;
  energy: number;
  error: string | null;
  watch: ReturnType<typeof useWatchState>;
  onChange: (input: CoachInput) => void;
  open: () => void;
}

function time(m: number) {
  return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
}

function Schedule({ duration, moments }: { duration: number; moments: ReturnType<typeof plannedMoments> }) {
  // On narrow screens the list provides exact times when two marks are too close.
  const dense = moments.some(({ minute }, index) =>
    minute - (moments[index - 1]?.minute ?? 0) < duration * .2 || duration - minute < duration * .22);
  return <div className="fp-schedule">
    {moments.length <= 30 && <div aria-hidden="true" className={"fp-track" + (dense ? " fp-dense" : "")}>
      <span className="fp-line-start">Start</span>
      {moments.map(m => <i key={m.minute} style={{left: (m.minute / duration * 100) + "%"}}
        className={m.drink ? (m.carbDoseG ? "fp-both" : "fp-water") : undefined}>
        {!dense && <b>{time(m.minute)}</b>}
      </i>)}
      <span className="fp-line-end">{time(duration)}</span>
    </div>}
    {dense || moments.length > 1 ? <details className="fp-details">
      <summary>{moments.length} {moments.length === 1 ? "seintje" : "seintjes"} · eerste na {moments[0].minute} min</summary>
      <ol className="fp-cues" aria-label="Alle geplande meldingen">{moments.map(m => <li key={m.minute}>
        <time>{time(m.minute)}</time>
        <span>{m.carbDoseG > 0 && "30 g"}{m.drink && m.carbDoseG > 0 && " + "}
          {m.drink && (m.drinkMl ? m.drinkMl + " ml bij dorst" : "Dorstcheck")}</span>
      </li>)}</ol>
    </details> : <p className="sr-only">Eerste melding na {moments[0].minute} minuten. Einde na {duration} minuten.</p>}
  </div>;
}

export function RunPlan({ input, schedule, saved, ready, offline, energy, error, onChange, open, watch }: Props) {
  const duration = input.segmentDurationMin;
  const sport = sportOf(input.sport);
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && (!/^\d+$/.test(draft) || +draft < 1 || +draft > 4320);
  function choose(minutes: number) {
    setDraft(null);
    const value = Math.max(1, Math.min(4320, minutes));
    if (value !== duration) onChange({ ...input, segmentDurationMin: value, cumulativeTimeMin: value });
  }
  const pace = formatPaceInput(input.speedMPerMin).replace(/^0(?=\d:)/,"");
  const distance = (input.speedMPerMin * duration / 1000).toLocaleString("nl-BE",{maximumFractionDigits:1});
  const ageLimited = input.age < 18;
  const { drinkInterval, drinkMl } = drinkPlan(input);
  const moments = plannedMoments(duration, input.age, input.plannedCarbsPerHour, input);
  const drinks = moments.filter(m => m.drink);
  const drinkOnly = !invalid && !schedule.length && drinks.length > 0;
  const drinkCount = drinks.length + (drinks.length === 1 ? " drinkmoment" : " drinkmomenten");
  const locked = ageLimited || duration <= 75;
  const onWrist = watch.watchOnly && sport !== "triathlon";
  const readyWatch = watch.device && watch.step === 5;
  const hours = Math.floor(duration / 60);
  const subtitle = invalid ? "Pas je duur aan" : duration < 60 ? duration + " min" :
    hours + " u" + (duration % 60 ? " " + duration % 60 + " min" : "");
  return <div className="fp-plan">
    <section className="fp-card fp-builder" aria-labelledby="plan-title">
      <div className="fp-cover">
        <p className="fp-kicker">{saved ? "Trainingsplan" : "Standaardprofiel"}</p>
        <h2 className="fp-title fp-sport" id="plan-title">
          <select aria-label="Sport" value={sport} onChange={event => onChange({ ...input, sport: sportOf(event.target.value) })}>
            {Object.entries(sports).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          {sports[sport]} <Icon name="down" size={23}/>
        </h2>
        {sport === "running" ? <a href="#settings" aria-label={"Profiel en tempo wijzigen, " + pace + " per kilometer"}>
          {pace} min/km <Icon name="edit" size={14}/>
        </a> : <a href="#settings">{sport === "cycling" ? "Op actieve fietstijd" : "Start na het zwemmen"} <Icon name="edit" size={14}/></a>}
      </div>
      <div className="fp-controls">
        <div className="fp-row-title">
          <h3>Trainingsduur</h3>
          <span>{subtitle}{!invalid && sport === "running" && <span> · ± {distance} km</span>}</span>
        </div>
        <div className="fp-stepper">
          <button type="button" onClick={() => choose(duration - 5)} aria-label="5 minuten korter" disabled={duration === 1 && !invalid}>
            <Icon name="minus" size={22}/>
          </button>
          <label>
            <input aria-label="Duur (min)" type="text" inputMode="numeric" enterKeyHint="done" required
              style={{width: Math.min(4, Math.max(1,(draft ?? String(duration)).length)) + ".12ch"}}
              value={draft ?? duration} aria-invalid={invalid} aria-describedby={invalid ? "duration-error" : undefined}
              onFocus={e => e.currentTarget.select()} onKeyDown={e => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); }
              }}
              onChange={event => {
                const text = event.target.value;
                if (/^\d+$/.test(text) && +text >= 1 && +text <= 4320) choose(+text);
                else setDraft(text);
              }}/>
            <span>min</span>
          </label>
          <button type="button" onClick={() => choose(duration + 5)} aria-label="5 minuten langer" disabled={duration === 4320 && !invalid}>
            <Icon name="plus" size={22}/>
          </button>
        </div>
        {invalid && <p role="alert" id="duration-error" className="text-sm text-amber-200">Vul 1 tot 4320 hele minuten in.</p>}
        <div className="fp-presets" role="group" aria-label="Snel een duur kiezen">
          {[60,90,120,180].map(m => <button key={m} aria-pressed={!invalid && duration === m}
            onClick={() => choose(m)}>{m} <span>min</span></button>)}
        </div>
        <label className="fp-rhythm">
          <span><Icon name="fuel" size={18}/>Eten</span>
          <span className="fp-select">
            <select aria-label="Meldingsritme" value={locked ? "0" : input.plannedCarbsPerHour ?? ""} disabled={locked || invalid}
              onChange={event => onChange({ ...input, plannedCarbsPerHour: event.target.value === "" ? null : Number(event.target.value) })}>
              <option value="">Automatisch</option>
              <option value="30">Om de 60 min</option>
              <option value="60">Om de 30 min</option>
              <option value="0">Uit</option>
            </select>
            {!locked && <Icon name="down" size={16}/>}
          </span>
        </label>
        <label className="fp-rhythm fp-drinks">
          <span><Icon name="water" size={18}/>Drinken</span>
          <span className="fp-select">
            <select aria-label="Drinkmomenten" disabled={ageLimited || invalid} value={drinkInterval}
              onChange={event => {
                const next = { ...input, drinkInterval: Number(event.target.value) };
                onChange({ ...next, ...drinkPlan(next) });
              }}>
              {DRINK_INTERVALS.map(m => <option key={m} value={m}>{m ? "Om de " + m + " min" : "Uit"}</option>)}
            </select>
            {!ageLimited && <Icon name="down" size={16}/>}
          </span>
        </label>
        {drinkInterval > 0 &&
          <label className="fp-rhythm fp-drinks">
            <span>Hoeveelheid</span>
            <span className="fp-select">
              <select aria-label="Per drinkmoment" value={drinkMl} disabled={invalid}
                onChange={event => onChange({ ...input, drinkMl: Number(event.target.value) })}>
                {DRINK_VOLUMES.filter(ml => !ml || drinkPlan({ ...input, drinkMl: ml }).drinkMl === ml)
                  .map(ml => <option key={ml} value={ml}>{ml ? ml + " ml" : "Op dorst"}</option>)}
              </select>
              <Icon name="down" size={16}/>
            </span>
          </label>}
      </div>
    </section>
    <section className="fp-card fp-loadout" aria-label="Voeding voor onderweg">
      <div aria-live="polite" aria-atomic="true" className="fp-fuel">
        <div className="fp-fuel-heading">
          <div className={"fp-fuel-icon" + (drinkOnly ? " fp-water" : "")}>
            <Icon name={drinkOnly ? "water" : "fuel"} size={27}/>
          </div>
          <div>
            <p className="fp-kicker">{!invalid && schedule.length > 1 ? "Neem " + schedule.length*30 + " g mee" : "Voor onderweg"}</p>
            <h3>{invalid ? "Controleer je duur" : schedule.length ? schedule.length + " × 30 g koolhydraten" : drinkOnly ? drinkCount : "Geen eetmeldingen"}</h3>
          </div>
        </div>
        {!invalid && !schedule.length && !drinkOnly && <p className="fp-copy">{ageLimited ? "Uit voor sporters jonger dan 18 jaar." :
          duration <= 75 ? "Uit voor trainingen tot en met 75 minuten." : "Je hebt de eetmeldingen uitgezet."}</p>}
        {!invalid && drinkInterval > 0 && <p className="fp-copy fp-drink-copy">{!drinks.length ? "Je training eindigt vóór het eerste drinkmoment." :
          <>
            {!drinkOnly && drinkCount + " · "}
            {drinkMl > 0 && drinks.length * drinkMl + " ml voorzien. "}
            Drink op dorst. Haal niets in.
          </>}</p>}
        {!invalid && moments.length > 0 &&
          <Schedule key={duration + "-" + moments.length} duration={duration} moments={moments}/>}
      </div>
      <div className="fp-open">
        {onWrist ?
          <button type="button" className="fp-primary" disabled={invalid} onClick={() => { location.hash = "log"; }}>
            <Icon name="watch"/> Plan op je horloge <Icon name="arrow"/>
          </button> :
          <button className="fp-primary" disabled={invalid || !ready || watch.pending} onClick={open}>
            Open livecoach <Icon name="arrow"/>
          </button>}
        {error && <p role="alert" className="fp-notice">{error}</p>}
        <p role="status">{watch.pending ? "Rond eerst je polstest af bij Horloges." : invalid ? "Kies een geldige trainingsduur." : onWrist ? "Start je training op je horloge. Neem eerst je plan over." : !ready && !error ? "Plan berekenen…" :
          sport === "triathlon" ? "Plan enkel fietsen en lopen. Start de timer na het zwemmen." :
          sport === "cycling" ? "Tijdschema voor je rit. Je start zelf de timer." :
          offline ? "Tijdschema op dit toestel. Energieschatting niet beschikbaar." :
          "Je start de timer in de volgende stap."}</p>
      </div>
    </section>
    <section className="fp-options" aria-label="Je training voorbereiden">
      <a href="#log" className="fp-entry">
        <Icon name="watch" size={23}/><div>
          <h3>{onWrist ? "Startmethode wijzigen" : watch.pending ? "Bevestig je horlogetest" : readyWatch ? watch.device : watch.step > 1 ? "Verder met instellen" : "Horloge instellen"}</h3>
          <p>{onWrist ? (watch.device || "Horloge") + " · Zonder telefoon" : watch.pending ? "Vul de code van je pols in" : readyWatch ? watch.automatic ? "Automatische meldingen aan" : "Automatische meldingen uit" :
            watch.step > 1 ? (watch.device || "Horloge") + " · Stap " + watch.step + " van 4" : "Kies je merk en test je meldingen"}</p>
        </div><Icon name="chevron" size={18}/>
      </a>
    </section>
    <details className="fp-advice fp-details">
      <summary><Icon name="help" size={20}/>Hoe werkt je voedingsplan?</summary>
      <p>Tot en met 75 min en onder 18 jaar staan eetmeldingen uit. Daarna krijg je standaard om de 60 minuten een seintje voor 30 g. Duurt je training langer dan 150 minuten, dan komt het om de 30 minuten. We plannen geen portie op de finish. Bij een training van 120 minuten krijg je dus één eetmelding, na 60 minuten.</p>
      {ready && !offline && !invalid && Number.isFinite(energy) && energy > 0 && <p>
        Geschat verbruik voor dit {saved ? "profiel" : "standaardprofiel"} · ongeveer {Math.round(energy / 10) * 10} kcal voor de hele training. Dit is een ruwe schatting en bepaalt je inname niet.
      </p>}
      <p>De energieschatting geldt alleen voor lopen. Bij fietsen en triatlon gebruiken we je actieve tijd. Voor triatlon start je na het zwemmen en reken je de wissel mee.</p>
      <p>Voor gezonde volwassenen. Drink op dorst en test je porties op training. Ben je minderjarig of heb je diabetes, hart- of nierproblemen of een vochtbeperking? Bespreek je plan met een zorgverlener.</p>
      <a className="fp-text-link" href="https://www.andeal.org/files/files/Collaborations/Position_Athletic-Performance_2016March.pdf#page=9">Sportvoedingsrichtlijn (pdf)</a>
    </details>
  </div>;
}
