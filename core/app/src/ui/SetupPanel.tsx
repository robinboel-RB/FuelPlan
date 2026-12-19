"use client";

import { useRef, useState, type FormEvent } from "react";
import { drinkPlan } from "@/engine/nutrition";
import { sportOf, DEFAULT_COACH_INPUT, sanitizeCoachInput, type CoachInput } from "@/engine/fuelingEngine";
import { formatPaceInput, parsePaceToSpeedMPerMin } from "@/utils/format";

import "./account.css";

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
  ["slopeDecimal", "Helling (%)", -0.45, 0.45, 0.0001],
  ["cumulativeAscentM", "Stijging (m)", 0, 20000, 1],
  ["cumulativeDescentM", "Daling (m)", 0, 20000, 1],
  ["terrainFactor", "Terreinfactor (1–1,6)", 1, 1.6, 0.01],
] as const;
const sweat = ["sweatRateMlH", "Gemeten zweetverlies (ml/u)", 50, 4000, 1] as const;
const fields = [...basic, ...advanced, sweat];
type Field = typeof fields[number];
function optional(name: string): name is "bodyFatPct" | "vo2MaxMlKgMin" | "sweatRateMlH" {
  return name === "bodyFatPct" || name === "vo2MaxMlKgMin" || name === "sweatRateMlH";
}

function validProfile(input: CoachInput) {
  return input && (input.gender === "female" || input.gender === "male") &&
    (input.outputMode === "keytel" || input.outputMode === "minetti") &&
    Number.isFinite(input.speedMPerMin) && input.speedMPerMin >= 1 && input.speedMPerMin <= 700 &&
    input.maxHrBpm > input.restingHrBpm &&
    fields.every(([key, , min, max, step]) => {
      const n = input[key];
      if (n == null) return optional(key);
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
      // Older local profiles predate these optional values. A bad new setting
      // must not erase the athlete's existing age, pace or body measurements.
      const rate = profile?.sweatRateMlH;
      if (rate != null && (!Number.isInteger(rate) || rate < sweat[2] || rate > sweat[3])) {
        profile.sweatRateMlH = null;
        warnings.push("Controleer je gemeten zweetverlies in Profiel.");
      }
      if (!validProfile(profile)) throw Error();
      profile.vo2MaxMlKgMin ??= null;
      profile.bodyFatPct ??= null;
      if (profile.heartRate <= profile.restingHrBpm || profile.heartRate >= profile.maxHrBpm) {
        warnings.push("Controleer je trainingspols in Profiel. Die moet tussen je rustpols en je maximale hartslag liggen.");
      }
      Object.assign(input, sanitizeCoachInput({ ...profile, segmentDurationMin: input.segmentDurationMin,
        cumulativeTimeMin: input.cumulativeTimeMin, plannedCarbsPerHour: null }));
      saved = true;
    }
  } catch { warnings.push("Profiel niet geladen. Controleer de standaardwaarden."); }
  try {
    const raw = localStorage.getItem(PREFERENCES);
    if (raw) {
      const prefs = JSON.parse(raw);
      if (!validPlan({ ...prefs, age: input.age })) throw Error();
      input.segmentDurationMin = input.cumulativeTimeMin = prefs.segmentDurationMin;
      input.sport = sportOf(prefs.sport);
      input.plannedCarbsPerHour = prefs.plannedCarbsPerHour;
      Object.assign(input, drinkPlan({ ...prefs, age: input.age }));
    }
  } catch { warnings.push("Controleer je duur en meldingsritme. Je voorkeuren konden niet geladen worden."); }
  return { input, saved, warning: warnings.join(" ") };
}

export function savePreferences({ segmentDurationMin, sport, plannedCarbsPerHour, drinkInterval, drinkMl }: CoachInput) {
  localStorage.setItem(PREFERENCES, JSON.stringify({ segmentDurationMin, sport, plannedCarbsPerHour, drinkInterval, drinkMl }));
}

interface SetupPanelProps {
  value: CoachInput;
  saved: boolean;
  onSave: (value: CoachInput) => void;
}

type Draft = Record<string, string>;
// Keep unsaved edits while moving between tabs. Only a deliberate save writes them to disk.
let edits: Draft = {};
const decimal = (n: number) => Number(n.toFixed(5)).toString().replace(".", ",");
const multiplier = (name: string) => name === "slopeDecimal" ? 100 : 1;

function valuesFor(value: CoachInput): Draft {
  const values: Draft = {
    gender: value.gender, pace: formatPaceInput(value.speedMPerMin),
    effort: value.effort ?? "", testedCarbs: String(value.testedCarbs ?? "")
  };
  for (const [name] of fields) {
    const n = value[name];
    values[name] = n == null ? "" : decimal(n * multiplier(name));
  }
  return values;
}

function readPace(raw: string) {
  // A phone's numeric keyboard doesn't always have a colon.
  const text = raw.trim().replace(/^(\d{1,4})(\d\d)$/, "$1:$2");
  return /^\d{1,4}:[0-5]\d$/.test(text) ? parsePaceToSpeedMPerMin(text) : null;
}

function check(values: Draft, value: CoachInput) {
  const errors: Draft = {};
  const next: CoachInput = {
    ...value, gender: values.gender === "female" ? "female" : "male",
    effort: values.effort === "easy" || values.effort === "steady" || values.effort === "hard" ? values.effort : null,
    testedCarbs: values.testedCarbs === "30" || values.testedCarbs === "60" ? Number(values.testedCarbs) : null
  };
  const pace = readPace(values.pace);
  if (values.pace !== formatPaceInput(value.speedMPerMin)) {
    if (!pace || pace < 1 || pace > 700) errors.pace = "Vul een geldig tempo in, bv. 05:30 of 530.";
    else next.speedMPerMin = pace;
  }
  for (const [key, , min, max, step] of fields) {
    const raw = values[key].trim().replace(",", ".");
    if (optional(key) && !raw) {
      next[key] = null;
      continue;
    }
    const scale = multiplier(key);
    const n = Number(raw) / scale;
    if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw) || n < min || n > max) {
      errors[key] = "Vul een getal in van " + decimal(min * scale) + " tot " + decimal(max * scale) + ".";
    } else if (Math.abs(n / step - Math.round(n / step)) >= 1e-7) {
      errors[key] = step === 1 ? "Gebruik een geheel getal." : "Gebruik stappen van " + decimal(step * scale) + ".";
    } else next[key] = n;
  }
  if (!errors.maxHrBpm && !errors.restingHrBpm) {
    if (next.maxHrBpm <= next.restingHrBpm + 1) {
      errors.maxHrBpm = "Laat tussen je rustpols en je maximale hartslag ruimte voor je trainingspols.";
    } else if (!errors.heartRate && (next.heartRate <= next.restingHrBpm || next.heartRate >= next.maxHrBpm)) {
      errors.heartRate = "Je trainingspols moet hoger zijn dan je rustpols (" + next.restingHrBpm +
        ") en lager dan je maximale hartslag (" + next.maxHrBpm + ").";
    }
  }
  return { errors, next };
}

const measurements = [
  ["before", "Gewicht vóór (kg)"], ["after", "Gewicht na (kg)"],
  ["drank", "Gedronken (ml)"], ["urine", "Urine (ml)"], ["minutes", "Duur meting (min)"]
] as const;

function SweatMeasurement({ apply }: { apply: (rate: number) => void }) {
  // Keep the five raw measurements local to this panel. Only the result can
  // be copied to the draft, and only the profile save button persists it.
  const [values, setValues] = useState<Draft>({});
  const panel = useRef<HTMLDetailsElement>(null);
  const number = (key: string) => {
    const raw = values[key]?.trim().replace(",", ".");
    return raw && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
  };
  const complete = measurements.every(([key]) => values[key]?.trim());
  const before = number("before");
  const after = number("after");
  const minutes = number("minutes");
  const lost = (before - after) * 1000 + number("drank") - number("urine");
  const rate = Math.round(lost * 60 / minutes);
  const valid = before > 0 && after > 0 && minutes > 0 && rate >= sweat[2] && rate <= sweat[3];
  return <details ref={panel} className="fp-details account-sweat" onToggle={event => {
    if (!event.currentTarget.open) setValues({});
  }}>
    <summary>Bereken je zweetverlies</summary>
    <p className="account-caption">Weeg je droog voor en na een vergelijkbare training. Vul ook nul in als je niets dronk of niet plaste.</p>
    <div className="fp-fields account-grid">
      {measurements.map(([key, label]) => <div key={key}>
        <label htmlFor={"measure-" + key}>{label}</label>
        <input id={"measure-" + key} inputMode="decimal" autoComplete="off" type="text"
          value={values[key] ?? ""} onChange={event => setValues({...values, [key]:event.target.value})}
          onKeyDown={event => {
            if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
          }}/>
      </div>)}
    </div>
    <p className="account-caption">Schatting in ml/u = ((kg vóór − kg na) × 1000 + gedronken ml − urine in ml) × 60 ÷ minuten.</p>
    <p className="account-caption">De invoer verdwijnt zodra je dit luik sluit. Alleen de uitkomst kan je overnemen.</p>
    <div role="status" className="account-status">
      {complete && !valid && <p className="account-error">Controleer de meting en de eenheden. Vul een positieve duur en gewichten in. FuelPlan aanvaardt 50 tot 4000 ml/u.</p>}
    </div>
    <button className="fp-secondary" type="button" disabled={!valid} onClick={() => {
      if (!valid) return;
      apply(rate);
      if (panel.current) panel.current.open = false;
      document.getElementById("profile-sweatRateMlH")?.focus();
    }}>{valid ? "Neem " + rate + " ml/u over" : "Neem de uitkomst over"}</button>
    <a className="fp-text-link" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5634236/" target="_blank" rel="noopener noreferrer">
      Meetmethode van NATA · tabel 2
    </a>
  </details>;
}

export function SetupPanel({ value, saved, onSave }: SetupPanelProps) {
  const [draft, setDraft] = useState<Draft>(() => edits);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const advancedPanel = useRef<HTMLDetailsElement>(null);
  const [measurementVersion, resetMeasurement] = useState(0);
  const initial = valuesFor(value);
  const values = { ...initial, ...draft };
  const dirty = Object.keys(draft).length > 0;
  const { errors, next } = check(values, value);
  const issue = (name: string) => submitted ? errors[name] : "";
  function edit(name: string, raw: string) {
    edits = { ...draft, [name]: raw };
    if (raw === initial[name]) delete edits[name];
    setDraft(edits);
    setMessage("");
    setError("");
  }
  function clearDraft() {
    edits = {};
    setDraft(edits);
    resetMeasurement(i => i + 1);
    setSubmitted(false);
    setMessage("");
    setError("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const first = Array.from(event.currentTarget.elements).find(
      el => el instanceof HTMLInputElement && errors[el.name]
    );
    if (first instanceof HTMLInputElement) {
      const details = first.closest("details");
      if (details) details.open = true;
      requestAnimationFrame(() => { first.focus(); first.scrollIntoView({block:"center"}); });
      return;
    }
    if (!validProfile(next)) return setError("Controleer de ingevulde waarden.");
    const clean = sanitizeCoachInput(next);
    try {
      const { segmentDurationMin, cumulativeTimeMin, sport, plannedCarbsPerHour, drinkInterval, drinkMl, ...profile } = clean;
      savePreferences(clean);
      localStorage.setItem(PROFILE, JSON.stringify(profile));
    } catch {
      setError("Bewaren mislukt. Controleer of deze browser lokale opslag toelaat.");
      return;
    }
    onSave(clean);
    clearDraft();
    if (advancedPanel.current) advancedPanel.current.open = false;
    setMessage("Profiel bewaard op dit toestel.");
  }

  function control(name: string) {
    return {
      name, id: "profile-" + name, value: values[name],
      "aria-invalid": !!issue(name),
      "aria-describedby": issue(name) ? "error-" + name : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => edit(name, event.target.value),
    };
  }
  function field([name, label, min, , step]: Field) {
    return <div key={name}>
      <label htmlFor={"profile-" + name}>{label}</label>
      <input {...control(name)} type="text" required={!optional(name)}
        inputMode={min < 0 ? "text" : step === 1 ? "numeric" : "decimal"}
        placeholder={optional(name) ? "Optioneel" : undefined}/>
      {issue(name) && <p className="account-error" id={"error-" + name}>{issue(name)}</p>}
    </div>;
  }
  function adjust(seconds: number) {
    const speed = readPace(values.pace) || value.speedMPerMin;
    const target = Math.min(60000, Math.max(86, Math.round(60000 / speed) + seconds));
    edit("pace", formatPaceInput(60000 / target));
  }
  return <form className="fp-card account-panel space-y-4" onSubmit={submit} noValidate>
    <div>
      <div className="account-topline">
        <h2 className="fp-title">Profiel</h2>
        <span className="account-chip">{dirty ? "Niet bewaard" : saved ? "Op dit toestel" : "Standaard"}</span>
      </div>
      <p className="fp-copy">{!saved && "Vervang de voorbeeldwaarden door je eigen gegevens. "}Je leeftijd bepaalt mee of je meldingen krijgt.</p>
    </div>
    <div className="fp-fields account-grid">
      {field(basic[0])}
      <div>
        <label htmlFor="profile-gender">Geslacht</label>
        <select {...control("gender")}>
          <option value="male">Man</option><option value="female">Vrouw</option>
        </select>
      </div>
      {basic.slice(1).map(field)}
      <div className="account-pace-field">
        <label htmlFor="profile-pace">Tempo (min/km)</label>
        <div className="account-pace">
          <button type="button" aria-label="5 seconden sneller per kilometer" onClick={() => adjust(-5)}>− 5 s</button>
          <input {...control("pace")} type="text" required inputMode="numeric" placeholder="05:30"
            onBlur={() => {
              const speed = readPace(values.pace);
              if (speed && !errors.pace) edit("pace", formatPaceInput(speed));
            }}/>
          <button type="button" aria-label="5 seconden trager per kilometer" onClick={() => adjust(5)}>+ 5 s</button>
        </div>
        {issue("pace") && <p className="account-error" id="error-pace">{issue("pace")}</p>}
      </div>
    </div>
    {!errors.age && next.age < 18 && <p className="fp-notice">Voor sporters jonger dan 18 jaar staan eet- en drinkmeldingen uit.</p>}
    <fieldset className="account-fueling">
      <legend>Je training <span>Optioneel</span></legend>
      <div className="fp-fields account-grid">
        <div>
          <label htmlFor="profile-effort">Intensiteit</label>
          <select {...control("effort")}>
            <option value="">Onbekend</option>
            <option value="easy">Rustig</option>
            <option value="steady">Gemiddeld</option>
            <option value="hard">Zwaar</option>
          </select>
        </div>
        <div>
          <label htmlFor="profile-testedCarbs">Getest per uur</label>
          <select {...control("testedCarbs")} aria-describedby="carb-help">
            <option value="">Onbekend</option>
            <option value="30">30 g/u</option>
            <option value="60">60 g/u</option>
          </select>
        </div>
      </div>
      <p id="carb-help" className="account-caption">Welke hoeveelheid koolhydraten verdraag je per uur? Kies alleen wat je al hebt getest op training.</p>
      <div className="fp-fields">{field(sweat)}</div>
      <p className="account-caption">Gebruik een meting bij vergelijkbare inspanning en temperatuur. Je zweetverlies is geen drinkdoel.</p>
      <SweatMeasurement key={measurementVersion} apply={rate => edit("sweatRateMlH", String(rate))}/>
    </fieldset>
    <details ref={advancedPanel} className="fp-details account-advanced">
      <summary>Geavanceerde instellingen</summary>
      <fieldset>
        <legend>Hartslag en conditie</legend>
        {!saved && <p className="account-caption mb-3">De ingevulde waarden zijn voorbeelden. Pas ze aan als je je eigen waarden kent.</p>}
        <div className="fp-fields">{advanced.slice(0,6).map(field)}</div>
        <p className="account-caption mt-3">Laat vetpercentage en VO₂max leeg als je ze niet kent. FuelPlan vult geen schatting in.</p>
      </fieldset>
      <fieldset>
        <legend>Parcours en weer</legend>
        <div className="fp-fields">{advanced.slice(6).map(field)}</div>
      </fieldset>
    </details>
    {error && <p role="alert" className="fp-notice">{error}</p>}
    {submitted && Object.keys(errors).length > 0 && <p role="alert" className="account-error">Controleer de aangeduide velden.</p>}
    <p role="status" className="account-status">{message}</p>
    {message && !dirty ? <a className="fp-primary" href="#home">Terug naar je plan</a> :
      <button type="submit" className="fp-primary">Bewaar profiel</button>}
    {dirty && <button className="fp-text-link mx-auto" type="button" onClick={clearDraft}>Wijzigingen ongedaan maken</button>}
    <p className="account-caption">Je profiel wordt op dit toestel bewaard. De server verwerkt gegevens voor de energieschatting bij lopen. Je intensiteit, geteste hoeveelheid en zweetmeting blijven op dit toestel. Je lopende training verandert niet.</p>
  </form>;
}
