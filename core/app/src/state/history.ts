import { garminTotals } from "@/integrations/watch/garminResult";
import type { ActivitySummary } from "@/integrations/watch/activityImport";
export const HISTORY_KEY = "fuelplan.history.v1";
export const SERVER_PLAN_KEY = "fuelplan.serverPlan.v1";
export const LIVE_KEY = "fuelplan.timer.v1";

export type Activity = ActivitySummary & {
  id: string;
  source: string;
  importId?: string;
  // When matching a phone recording, keep its duration and evaluate cues
  // against the watch's own active time, even at an interval boundary.
  garminDurationSeconds?: number;
  carbs?: number;
  planned?: number;
  waterMl?: number;
  drinks?: number;
  plannedDrinks?: number;
  notes?: string;
};

function validRow(x: Activity) {
  return x && typeof x.id === "string" && typeof x.source === "string" &&
    typeof x.sport === "string" && Number.isFinite(x.startMs) &&
    Number.isSafeInteger(x.durationSeconds) && x.durationSeconds >= 0 &&
    (x.distanceMeters === null || (Number.isFinite(x.distanceMeters) && x.distanceMeters >= 0)) &&
    (x.garminDurationSeconds === undefined ||
      (x.garmin && x.importId && Number.isSafeInteger(x.garminDurationSeconds) &&
        Math.abs(x.durationSeconds - x.garminDurationSeconds) <= x.garminDurationSeconds * 0.02)) &&
    (x.garmin === undefined || (x.garmin && garminTotals(x.garmin, x.garminDurationSeconds ?? x.durationSeconds) !== null)) &&
    (x.notes === undefined || typeof x.notes === "string") &&
    [x.carbs, x.planned, x.waterMl, x.drinks, x.plannedDrinks].every(n => n === undefined || (Number.isFinite(n) && n >= 0));
}

export function readHistory(): Activity[] {
  const values: Activity[] = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
  if (!Array.isArray(values) || !values.every(validRow)) throw new Error("Onleesbare historiek");
  return values;
}

export function importedRow(x: ActivitySummary, source: string): Activity {
  // TCX and FIT exports of the same workout share this identifier.
  const id = ["import", x.startMs, x.sport, x.durationSeconds].join("-");
  if (!x.garmin) return { ...x, source, id };
  const totals = garminTotals(x.garmin, x.durationSeconds);
  if (!totals) throw Error("Ongeldige Garmin-samenvatting");
  const intake = x.garmin.intake;
  return { ...x, id, source: x.garmin.mode === "solo" ? "Garmin · FuelPlan Solo" : "Garmin · FuelPlan-veld",
    ...(intake && { ...intake, planned: totals.planned, plannedDrinks: totals.plannedDrinks }) };
}

export function findMatch(rows: Activity[], file: Activity) {
  const matches = rows.filter(row => {
    const sport = row.sport === "Lopen" ? "Running" : row.sport === "Fietsen" ? "Biking" : row.sport;
    return sport === file.sport && Math.abs(row.startMs - file.startMs) <= 60_000 &&
      Math.abs(row.durationSeconds - file.durationSeconds) <= file.durationSeconds * 0.02;
  });
  return matches.length === 1 ? matches[0] : undefined;
}

function sameFile(x: Activity, activity: Activity) {
  return x.id === activity.id || x.importId === activity.id ||
    (x.id.startsWith("tcx-") && activity.id === x.id.replace(/^tcx-/, "import-"));
}

export function isDuplicate(rows: Activity[], activity: Activity) {
  return rows.some(x => sameFile(x, activity));
}

// An athlete may have imported a TCX or a stripped FIT first. Only enrich
// that exact row after review. Never add, sum or overwrite two intake logs.
export function garminUpgrade(rows: Activity[], file: Activity) {
  if (!file.garmin) return;
  const matches = rows.filter(x => sameFile(x, file));
  if (matches.length === 1 && !matches[0].garmin) return matches[0];
}

export function recordActivity(activity: Activity, linkTo?: string) {
  const rows = readHistory();
  if (!validRow(activity)) throw Error("Ongeldige samenvatting");
  if (isDuplicate(rows, activity)) {
    const previous = garminUpgrade(rows, activity);
    if (!linkTo || previous?.id !== linkTo) return false;
    const updated = previous.carbs === undefined
      ? { ...previous, ...activity, id: previous.id, distanceMeters: activity.distanceMeters ?? previous.distanceMeters }
      : { ...previous, garmin: activity.garmin, garminDurationSeconds: activity.durationSeconds,
          source: previous.source + " + " + activity.source };
    if (!validRow(updated)) throw Error("Ongeldige koppeling");
    localStorage.setItem(HISTORY_KEY, JSON.stringify(rows.map(row => row.id === linkTo ? updated : row)));
    return true;
  }
  if (linkTo) {
    const match = findMatch(rows, activity);
    if (!match || match.id !== linkTo || match.importId || match.garmin || match.carbs === undefined) {
      throw Error("Deze training is intussen gewijzigd.");
    }
    const linked = { ...match, importId: activity.id, distanceMeters: activity.distanceMeters ?? match.distanceMeters,
      ...(activity.garmin && { garmin: activity.garmin, garminDurationSeconds: activity.durationSeconds }),
      source: match.source + " + " + activity.source };
    if (!validRow(linked)) throw Error("Ongeldige koppeling");
    localStorage.setItem(HISTORY_KEY, JSON.stringify(rows.map(row => row.id === linkTo ? linked : row)));
    return true;
  }
  const next = [activity, ...rows].sort((a,b) => b.startMs - a.startMs).slice(0, 50);
  if (!next.includes(activity)) throw Error("Deze training valt buiten de laatste 50 sessies.");
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return true;
}
