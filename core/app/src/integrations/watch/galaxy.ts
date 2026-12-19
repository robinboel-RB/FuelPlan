import { drinkSettings } from "@/engine/nutrition";
import type { Activity } from "@/state/history";

export type GalaxyPlan = {
  duration: number;
  interval: number;
  drinkInterval?: number;
  drinkMl?: number;
};

function validWater(drinkInterval: number, drinkMl: number) {
  // The enclosing plan has already passed the user's age check. Verify the wire format independently.
  const allowed = drinkSettings({ drinkInterval, drinkMl });
  return allowed.drinkInterval === drinkInterval && allowed.drinkMl === drinkMl;
}

// Use a fixed package, never include the page URL, profile, identifiers or commands.
function planQuery({ duration, interval, drinkInterval = 0, drinkMl = 0 }: GalaxyPlan) {
  if (!Number.isInteger(duration) || duration < 15 || duration > 720 ||
      ![0,30,60].includes(interval) || (duration <= 75 && interval !== 0) ||
      !validWater(drinkInterval, drinkMl)) return null;
  return "duration=" + duration + "&interval=" + interval + "&drink=" + drinkInterval + "&ml=" + drinkMl;
}

const target = "#Intent;scheme=fuelplan;package=be.fuelplan.watch;end";

export function galaxyIntent(plan: GalaxyPlan) {
  const query = planQuery(plan);
  return query && "intent://plan/v2?" + query + target;
}

// Opens a proposal in the native planner, never an alert or session.
export function phonePlanIntent(plan: GalaxyPlan, sport: string) {
  const query = planQuery(plan);
  if (!query || (sport !== "running" && sport !== "cycling")) return null;
  return "intent://home/v1?" + query + "&sport=" + sport + target;
}

// Text is explicitly pasted by the athlete. A matching code is a local import, not proof of hardware.
export function galaxyResult(raw: string, now = Date.now()): Activity | null {
  if (raw.length > 100) return null;
  const match = /^FPW1:(\d{13}):(\d{1,5}):(\d{2,3}):(\d{1,3}):(\d{1,2}):(\d{1,3}):(\d{1,3}):(\d{1,2})$/.exec(raw.trim());
  if (!match) return null;
  const [startMs, durationSeconds, duration, interval, drinkInterval, ml, carbs, drinks] =
    match.slice(1).map(Number);
  if (startMs < Date.UTC(2020,0,1) || startMs + durationSeconds * 1000 > now + 60_000 ||
      duration < 15 || duration > 720 || durationSeconds < 1 || durationSeconds > duration * 60 ||
      (interval !== 0 && (interval < 30 || interval > 120 || interval % 5 || duration <= 75)) ||
      !validWater(drinkInterval, ml)) return null;
  const elapsed = Math.min(durationSeconds, duration * 60 - 1);
  const portions = (step: number) => step ? Math.floor(elapsed / (step * 60)) : 0;
  if (carbs % 30 || carbs > portions(interval) * 30 || drinks > portions(drinkInterval)) return null;
  return { id: "wear-" + startMs, startMs, durationSeconds, distanceMeters: null, sport: "Running",
    source: "Galaxy Watch · Wear OS", carbs, planned: portions(interval) * 30,
    drinks, plannedDrinks: portions(drinkInterval), ...(ml ? { waterMl: drinks * ml } : {}) };
}
