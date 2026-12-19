"use client";

import { useState } from "react";
import type { CoachInput } from "@/engine/fuelingEngine";
import { formatPaceInput } from "@/utils/format";
import { Trail } from "./Navigation";

interface Props {
  input: CoachInput;
  schedule: number[];
  saved: boolean;
  ready: boolean;
  offline: boolean;
  energy: number;
  error: string | null;
  onChange: (input: CoachInput) => void;
  open: () => void;
}

export function RunPlan({ input, schedule, saved, ready, offline, energy, error, onChange, open }: Props) {
  const duration = input.segmentDurationMin;
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && (!/^\d+$/.test(draft) || +draft < 1 || +draft > 4320);
  function choose(minutes: number) {
    setDraft(null);
    onChange({ ...input, segmentDurationMin: minutes, cumulativeTimeMin: minutes });
  }
  const ageLimited = input.age < 18;
  return <div className="fp-plan">
    <section className="fp-card fp-builder">
      <div className="fp-hero">
        <Trail/>
        <div className="relative">
          <p className="fp-kicker">Echte training</p>
          <h2 className="fp-title">Je loopplan</h2>
          <p className="fp-copy">{formatPaceInput(input.speedMPerMin)} min/km · <a className="underline underline-offset-4" href="#settings">
            {saved ? "Profiel wijzigen" : "Voorbeeldprofiel"}</a></p>
        </div>
      </div>
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Duur</legend>
          <div className="fp-presets">
            {[60, 90, 120, 180].map(m => <button key={m} aria-pressed={!invalid && duration === m}
              onClick={() => choose(m)}>{m} <span>min</span></button>)}
          </div>
        </fieldset>
        <div className="fp-plan-fields">
          <label>Duur (min)
            <input type="number" inputMode="numeric" required min="1" max="4320" step="1" value={draft ?? duration}
              aria-invalid={invalid} aria-describedby={invalid ? "duration-error" : undefined}
              onChange={event => {
                const text = event.target.value;
                if (/^\d+$/.test(text) && +text >= 1 && +text <= 4320) choose(+text);
                else setDraft(text);
              }}/>
          </label>
          <label>Meldingsritme
            <select value={input.plannedCarbsPerHour ?? ""} disabled={ageLimited || duration <= 75}
              onChange={event => onChange({ ...input, plannedCarbsPerHour: event.target.value === "" ? null : Number(event.target.value) })}>
              <option value="">Automatisch</option>
              <option value="0">Uit</option>
              <option value="30">Om de 60 min</option>
              <option value="60">Om de 30 min</option>
            </select>
          </label>
        </div>
        {invalid && <p role="alert" id="duration-error" className="text-sm text-amber-200">Kies 1 tot 4320 hele minuten. Je laatste geldige plan blijft bewaard.</p>}
        <div className="fp-summary" aria-live="polite">
          <h3 className="font-bold">{schedule.length ? schedule.length + " × 30 g koolhydraten" : "Geen eetmeldingen"}</h3>
          <div aria-hidden="true" className="fp-track">
            {schedule.length <= 20 && schedule.map(m => <span key={m} style={{left: (m / duration * 100) + "%"}}/>)}
          </div>
          <p className="fp-copy">{schedule.length ? "Na " + schedule.slice(0, 8).join(", ") + (schedule.length > 8 ? "…" : "") + " min actieve tijd."
            : ageLimited ? "Uit voor lopers jonger dan 18 jaar." : duration <= 75 ? "Uit voor trainingen tot en met 75 minuten." : "Je hebt de meldingen uitgezet."}</p>
        </div>
        <div className="space-y-2">
          <button className="fp-primary" disabled={invalid || !ready} onClick={open}>
            Open livecoach <span aria-hidden="true">→</span>
          </button>
          {error && <p role="alert" className="text-amber-200">{error}</p>}
          <p role="status" className="fp-copy text-center">{!ready && !error ? "Plan berekenen…" :
            offline ? "Tijdschema op dit toestel. Serverberekening niet beschikbaar." :
            "Je start de timer pas op het volgende scherm."}</p>
        </div>
      </div>
    </section>
    <div className="space-y-4">
      <section className="fp-card space-y-3">
        <h2 className="text-xl font-bold tracking-tight">Meldingen op je pols</h2>
        <p className="fp-copy">Stel je Galaxy Watch, Garmin of COROS in. Test met je telefoon op slot en laat FuelPlan je meldingen plannen.</p>
        <a className="fp-secondary w-full" href="#log">Horloge en meldingen instellen <span aria-hidden="true">→</span></a>
        <p className="fp-copy">Neem je gekoppelde telefoon met internet mee. Gebruik één timer om dubbele meldingen te vermijden.</p>
      </section>
      <section className="fp-card space-y-3">
        <h2 className="text-xl font-bold tracking-tight">Voor je vertrekt</h2>
        <p className="fp-copy">{schedule.length > 0 && <strong className="text-slate-100">Voorzie {schedule.length * 30} g koolhydraten. </strong>}
          Drink op dorst en test je porties op training. Voor gezonde volwassenen.
          Ben je minderjarig of heb je diabetes, hart- of nierproblemen of een vochtbeperking?
          Bespreek je plan met een zorgverlener.</p>
        <details className="fp-details">
          <summary>Hoe kiezen we de meldingen?</summary>
          <p className="fp-copy">Tot en met 75 min en onder 18 jaar staan eetmeldingen uit.
            Daarna plannen we standaard 30 g/u en boven 150 min 60 g/u.
            Je krijgt enkel een melding na een volledig interval vóór de finish.
            Geschat energieverbruik bepaalt je inname niet.</p>
          {ready && !offline && Number.isFinite(energy) && energy > 0 && <p className="fp-copy mt-2">
            Ruwe schatting voor dit {saved ? "profiel" : "voorbeeldprofiel"} · ongeveer {Math.round(energy / 10) * 10} kcal
            voor de volledige training. De schatting kan sterk afwijken.
          </p>}
          <a className="fp-text-link" href="https://www.andeal.org/files/files/Collaborations/Position_Athletic-Performance_2016March.pdf#page=9">Sportvoedingsrichtlijn (pdf)</a>
        </details>
      </section>
    </div>
  </div>;
}
