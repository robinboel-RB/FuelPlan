"use client";

import { useState, type FormEvent } from "react";
import { DEFAULT_COACH_INPUT, sanitizeCoachInput, type CoachInput } from "@/engine/fuelingEngine";
import { formatPaceInput, parsePaceToSpeedMPerMin } from "@/utils/format";

const PROFILE = "fuelplan.profile.v1";
const PREFERENCES = "fuelplan.preferences.v1";

const basic = [
  ["age", "Leeftijd", 16, 90, 1],
  ["weightKg", "Gewicht (kg)", 35, 220, 0.1],
  ["heightM", "Lengte (m)", 1.2, 2.3, 0.01],
] as const;
const advanced = [
  ["heartRate", "Trainingspols (bpm)", 40, 240, 1],
  ["restingHrBpm", "Rustpols (bpm)", 30, 120, 1],
  ["maxHrBpm", "Max. hartslag (bpm)", 90, 240, 1],
  ["bodyFatPct", "Vetpercentage (%)", 3, 60, 0.1],
  ["vo2MaxMlKgMin", "VO₂max (ml/kg/min)", 20, 90, 0.1],
  ["runningLevel", "Loopniveau (1–4)", 1, 4, 1],
  ["ambientTempC", "Temperatuur (°C)", -25, 55, 0.1],
  ["slopeDecimal", "Helling (0,01 = 1%)", -0.45, 0.45, 0.0001],
  ["cumulativeAscentM", "Stijging (m)", 0, 20000, 1],
  ["cumulativeDescentM", "Daling (m)", 0, 20000, 1],
  ["terrainFactor", "Terreinfactor (1–1,6)", 1, 1.6, 0.01],
] as const;
const fields = [...basic, ...advanced];
type Field = typeof fields[number];
const optional = (name: string) => name === "bodyFatPct" || name === "vo2MaxMlKgMin";

function validProfile(input: CoachInput) {
  return input && (input.gender === "female" || input.gender === "male") &&
    (input.outputMode === "keytel" || input.outputMode === "minetti") &&
    Number.isFinite(input.speedMPerMin) && input.speedMPerMin >= 1 && input.speedMPerMin <= 700 &&
    input.maxHrBpm > input.restingHrBpm &&
    fields.every(([key, , min, max, step]) => {
      const n = input[key];
      if (n === null) return optional(key);
      return Number.isFinite(n) && n >= min && n <= max && Math.abs(n / step - Math.round(n / step)) < 1e-7;
    });
}

export function validPlan(input: CoachInput) {
  return input && Number.isInteger(input.segmentDurationMin) && input.segmentDurationMin >= 1 &&
    input.segmentDurationMin <= 4320 && Number.isInteger(input.age) && input.age >= 16 && input.age <= 90 &&
    [null, 0, 30, 60].includes(input.plannedCarbsPerHour);
}

export function restoreProfile() {
  const input = sanitizeCoachInput(DEFAULT_COACH_INPUT);
  let saved = false;
  const warnings: string[] = [];
  try {
    const raw = localStorage.getItem(PROFILE);
    if (raw) {
      const profile = JSON.parse(raw);
      if (!validProfile(profile)) throw Error();
      Object.assign(input, sanitizeCoachInput({ ...profile, segmentDurationMin: input.segmentDurationMin,
        cumulativeTimeMin: input.cumulativeTimeMin, plannedCarbsPerHour: null }));
      saved = true;
    }
  } catch { warnings.push("Profiel niet geladen. Controleer de voorbeeldwaarden."); }
  try {
    const raw = localStorage.getItem(PREFERENCES);
    if (raw) {
      const prefs = JSON.parse(raw);
      if (!validPlan({ ...prefs, age: input.age })) throw Error();
      input.segmentDurationMin = input.cumulativeTimeMin = prefs.segmentDurationMin;
      input.plannedCarbsPerHour = prefs.plannedCarbsPerHour;
    }
  } catch { warnings.push("Controleer je duur en meldingsritme. Je voorkeuren konden niet geladen worden."); }
  return { input, saved, warning: warnings.join(" ") };
}

export function savePreferences({ segmentDurationMin, plannedCarbsPerHour }: CoachInput) {
  localStorage.setItem(PREFERENCES, JSON.stringify({ segmentDurationMin, plannedCarbsPerHour }));
}

interface SetupPanelProps {
  value: CoachInput;
  saved: boolean;
  onSave: (value: CoachInput) => void;
}

export function SetupPanel({ value, saved, onSave }: SetupPanelProps) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const pace = String(data.get("pace"));
    const speed = pace === formatPaceInput(value.speedMPerMin) ? value.speedMPerMin : parsePaceToSpeedMPerMin(pace);
    if (!speed || speed < 1 || speed > 700) {
      setError("Controleer je tempo. Vul minuten en seconden per kilometer in, bv. 05:30.");
      return;
    }
    const next: CoachInput = { ...value, gender: data.get("gender") === "female" ? "female" : "male",
      speedMPerMin: speed };
    for (const [key] of fields) {
      const raw = data.get(key);
      if ((key === "bodyFatPct" || key === "vo2MaxMlKgMin") && raw === "") next[key] = null;
      else next[key] = Number(raw);
    }
    if (!validProfile(next)) {
      setError("Controleer je waarden. De maximale hartslag moet hoger zijn dan de rustpols.");
      return;
    }
    const clean = sanitizeCoachInput(next);
    try {
      const { segmentDurationMin, cumulativeTimeMin, plannedCarbsPerHour, ...profile } = clean;
      localStorage.setItem(PROFILE, JSON.stringify(profile));
    } catch {
      setError("Bewaren mislukt. Controleer of deze browser lokale opslag toelaat.");
      return;
    }
    onSave(clean);
    setMessage("Profiel bewaard op dit toestel.");
  }

  function field([name, label, min, max, step]: Field) {
    return <label key={name}>{label}
      <input type="number" name={name} required={!optional(name)} defaultValue={value[name] ?? ""}
        min={min} max={max} step={step} inputMode={step === 1 && min >= 0 ? "numeric" : "decimal"}
        placeholder={optional(name) ? "Optioneel" : undefined}/>
    </label>;
  }

  return <form className="fp-card space-y-5" onSubmit={submit} onChange={() => { setMessage(""); setError(""); }}
    onInvalid={event => {
      const details = event.target instanceof Element && event.target.closest("details");
      if (details) details.open = true;
    }}>
    <div className="space-y-2">
      <h2 className="text-2xl font-bold tracking-tight">Profiel en tempo</h2>
      <p className="fp-copy">{!saved && "Je ziet voorbeeldwaarden. "}Je leeftijd bepaalt mee of je eetmeldingen krijgt.
        De andere waarden dienen voor de schatting van je energieverbruik.</p>
    </div>
    <div className="fp-fields">
      {basic.map(field)}
      <label>Geslacht
        <select name="gender" defaultValue={value.gender}>
          <option value="male">Man</option><option value="female">Vrouw</option>
        </select>
      </label>
      <label>Tempo (min/km)
        <input name="pace" type="text" required pattern="[0-9]{1,4}:[0-5][0-9]" title="Bijvoorbeeld 05:30"
          defaultValue={formatPaceInput(value.speedMPerMin)} placeholder="05:30"/>
      </label>
    </div>
    <details className="fp-details">
      <summary>Geavanceerde instellingen</summary>
      <div className="fp-fields pb-3">{advanced.map(field)}</div>
      <p className="fp-copy">Laat je vetpercentage of VO₂max leeg, dan rekent het model met 12% of 60 ml/kg/min.</p>
    </details>
    <p className="fp-copy">Dit profiel wordt in deze browser bewaard. Voor de berekening krijgt de server je profiel en trainingsgegevens. Een lopende training behoudt haar eigen plan.</p>
    <button type="submit" className="fp-primary">Bewaar profiel</button>
    {error && <p role="alert" className="text-amber-200">{error}</p>}
    <p role="status" className="text-cyan-200">{message}</p>
    <a className="fp-text-link" href="#home">Terug naar je plan →</a>
  </form>;
}
