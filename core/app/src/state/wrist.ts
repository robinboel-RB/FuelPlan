export const brands = { "Galaxy Watch": "galaxy", Garmin: "garmin", COROS: "coros", "Apple Watch": "apple", "Ander horloge": "mirror" } as const;
export type Device = keyof typeof brands;
export const PENDING_KEY = "fuelplan.wrist.pending.v1";
export type Pending = { device: Device; id: string; due: number; attempts: number; scheduled: boolean };
export const TTL = 300_000;

export function readPending(): Pending | null {
  try {
    const test = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    return test && Object.hasOwn(brands, test.device) && /^mobile_[0-9a-f]{32}$/.test(test.id)
      && Number.isFinite(test.due) && Number.isInteger(test.attempts) ? test : null;
  } catch { return null; }
}

// A setup preference only. The browser has no way to detect a watch workout.
export const WATCH_MODE_KEY = "fuelplan.watchMode.v1";
export function prefersWatch() {
  const start = new URLSearchParams(location.search).get("start");
  if (start === "watch" || start === "phone") return start === "watch";
  return localStorage.getItem(WATCH_MODE_KEY) === "watch";
}
