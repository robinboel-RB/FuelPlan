import type { DeveloperDataIdMesg, FieldDescriptionMesg, SessionMesg } from "@garmin/fitsdk";
import { timeline } from "@/engine/nutrition";
import { readGarminCode, type GarminTarget } from "./garminCode";

// Application IDs match the two manifests. Field keys in an activity are
// assigned by the decoder and may differ from Connect IQ's field numbers.
const appIds: Record<GarminTarget, string> = {
  field: "2269f79434754509ae2a666dc52dc4c8",
  solo: "add6facd0cde40a6871beb9642604cba"
};
const names = ["fuelplan_code", "fuelplan_alerts", "fuelplan_grams", "fuelplan_water", "fuelplan_drinks"];
type Description = { key: number; definition: FieldDescriptionMesg };
export type GarminResult = {
  mode: GarminTarget;
  code: number;
  alerts: number;
  unidentified?: true;
  intake?: { carbs: number; drinks: number; waterMl: number };
};

export function garminTotals(result: GarminResult, durationSeconds: number) {
  const plan = readGarminCode(result.code);
  if (!plan || !["field", "solo"].includes(result.mode) ||
      !Number.isSafeInteger(durationSeconds) || durationSeconds < 1) return null;
  const moments = timeline(plan.duration, plan.interval, plan.drinkInterval, plan.drinkMl);
  const due = moments.filter(m => m.minute * 60 <= durationSeconds);
  if (!moments.length || !Number.isInteger(result.alerts) || result.alerts < 0 || result.alerts > due.length) return null;
  // Only Solo accepts explicit actions. No signal is itself proof of intake.
  if (result.mode === "solo") {
    const intake = result.intake;
    if (!intake) return null;
    const { carbs, drinks, waterMl } = intake;
    if (![carbs, drinks, waterMl].every(v => Number.isSafeInteger(v) && v >= 0) ||
        carbs % 15 || (!plan.interval && carbs) || (!plan.drinkInterval && drinks) ||
        waterMl !== drinks * plan.drinkMl || Math.ceil(carbs / 30) + drinks > 192) return null;
  } else if (result.intake !== undefined) return null;
  return {
    ...plan,
    planned: due.reduce((sum, m) => sum + m.carbDoseG, 0),
    plannedDrinks: due.filter(m => m.drink).length,
    expected: due.length
  };
}

function appKind(app: DeveloperDataIdMesg): GarminTarget | undefined {
  const bytes = app.applicationId;
  if (!Array.isArray(bytes) || bytes.length !== 16 || !bytes.every(n => Number.isInteger(n) && n >= 0 && n < 256)) return;
  const id = bytes.map(n => n.toString(16).padStart(2, "0")).join("");
  return id === appIds.field ? "field" : id === appIds.solo ? "solo" : undefined;
}

// A FIT file is user input. Do not mix apps, accept duplicate identifiers,
// or infer data from a familiar field name in an unrelated file. Ignore
// incomplete extensions while preserving the original activity summary.
export function garminSession(apps: DeveloperDataIdMesg[], descriptions: Description[], session: SessionMesg): GarminResult | undefined {
  if (!session.developerFields || (session.sport !== "running" && session.sport !== "cycling")) return;
  const owners = apps.filter(appKind);
  // SDK 9.3.1's simulator emits sixteen zero bytes for a sideloaded
  // program. Never infer an app from its name alone. Only offer a local
  // review of a complete, explicitly marked, single-source test format.
  const owner = owners.length === 1 ? owners[0] : apps.length === 1 ? apps[0] : undefined;
  if (!owner || owner.developerDataIndex == null ||
      apps.filter(a => a.developerDataIndex === owner.developerDataIndex).length !== 1) return;
  let mode = appKind(owner);
  const unidentified = !mode;
  if (!mode) {
    const bytes = owner.applicationId;
    if (!Array.isArray(bytes) || bytes.length !== 16 || !bytes.every(n => n === 0)) return;
    const marker = descriptions.find(({definition: d}) => d.fieldDefinitionNumber === 0)?.definition.units;
    if (marker === "FP1F") mode = "field";
    else if (marker === "FP1S" && session.sportProfileName === "FuelPlan Solo") mode = "solo";
    else return;
    const units = mode === "field" ? ["FP1F", "keer"] : ["FP1S", "x", "g", "ml", "x"];
    if (descriptions.length !== units.length || Object.keys(session.developerFields).length !== units.length ||
      descriptions.some(({definition: d}) => d.developerDataIndex !== owner.developerDataIndex ||
        d.nativeMesgNum !== 18 || d.fieldDefinitionNumber == null || d.units !== units[d.fieldDefinitionNumber])) return;
  }
  const values: number[] = [];
  for (const {key, definition: d} of descriptions) {
    if (d.developerDataIndex !== owner.developerDataIndex) continue;
    const id = d.fieldDefinitionNumber;
    if (id == null || id >= (mode === "field" ? 2 : 5)) continue;
    const value = session.developerFields[key];
    if (values[id] !== undefined || d.fieldName !== names[id] ||
        d.fitBaseTypeId !== (id === 0 ? 134 : 132) ||
        (d.nativeMesgNum != null && d.nativeMesgNum !== 18) ||
        (d.scale ?? 1) !== 1 || (d.offset ?? 0) !== 0 ||
        typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return;
    values[id] = value;
  }
  const [code, alerts, carbs, waterMl, drinks] = values;
  const result: GarminResult = { mode, code, alerts, ...(unidentified && { unidentified: true as const }), ...(mode === "solo" ? { intake: { carbs, waterMl, drinks } } : {}) };
  if (garminTotals(result, Math.round(session.totalTimerTime ?? 0))) return result;
}
