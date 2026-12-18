export const HISTORY_KEY = "fuelplan.history.v1";
export const LIVE_KEY = "fuelplan.timer.v1";

export type Activity = {
  id: string;
  source: string;
  startMs: number;
  durationSeconds: number;
  sport: string;
  distanceMeters: number | null;
  carbs?: number;
  planned?: number;
};

export function readHistory(): Activity[] {
  const values: Activity[] = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
  if (!Array.isArray(values) || !values.every(x => x && typeof x.id === "string" &&
    typeof x.source === "string" && typeof x.sport === "string" &&
    Number.isFinite(x.startMs) && Number.isFinite(x.durationSeconds) &&
    (x.distanceMeters === null || Number.isFinite(x.distanceMeters)))) {
    throw new Error("Onleesbare historiek");
  }
  return values;
}

export function recordActivity(activity: Activity) {
  const rows = readHistory();
  if (rows.some(x => x.id === activity.id)) return false;
  const next = [activity, ...rows].sort((a,b) => b.startMs - a.startMs).slice(0, 50);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return true;
}
