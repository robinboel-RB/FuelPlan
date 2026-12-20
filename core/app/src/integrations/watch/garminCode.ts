import { drinkSettings } from "@/engine/nutrition";

export type GarminSport = "running" | "cycling";
export type GarminPlan = {
  duration: number;
  interval: number;
  drinkInterval?: number;
  drinkMl?: number;
  sport?: GarminSport;
};

// Local Connect IQ setting, not a pairing token. Keep these digit assignments
// stable across firmware versions. The final two digits detect typing errors.
export function garminPlanCode({duration, interval, drinkInterval = 0, drinkMl = 0}: GarminPlan) {
  const food = [0,30,60].indexOf(interval);
  const drink = [0,15,20,30,60].indexOf(drinkInterval);
  const portion = [0,100,150,200].indexOf(drinkMl);
  const checked = drinkSettings({drinkInterval, drinkMl});
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440 ||
      food < 0 || drink < 0 || portion < 0 || (duration <= 75 && food !== 0) ||
      checked.drinkInterval !== drinkInterval || checked.drinkMl !== drinkMl) return null;
  const payload = duration * 1000 + food * 100 + drink * 10 + portion;
  return payload * 100 + payload % 97;
}

export type GarminTarget = "field" | "solo";

// Re-encode every component through the same safety checks as the planner.
// Codes 0 (off) and 1 (test) never represent completed training plans.
export function readGarminCode(code: number) {
  if (!Number.isSafeInteger(code) || code < 100000 || code > 144024396) return null;
  const payload = Math.floor(code / 100);
  const plan = {
    duration: Math.floor(payload / 1000),
    interval: [0, 30, 60][Math.floor(payload / 100) % 10],
    drinkInterval: [0, 15, 20, 30, 60][Math.floor(payload / 10) % 10],
    drinkMl: [0, 100, 150, 200][payload % 10]
  };
  return garminPlanCode(plan) === code ? plan : null;
}

// Android Chrome can open the separate Connect IQ sender. Nothing is sent
// until the athlete has reviewed the plan and chosen a connected watch there.
export function garminOffer(code: number, sport: GarminSport, target: GarminTarget) {
  const plan = readGarminCode(code);
  if (!plan || (sport !== "running" && sport !== "cycling") || (target !== "solo" && target !== "field") ||
      !(plan.interval && plan.interval < plan.duration || plan.drinkInterval && plan.drinkInterval < plan.duration)) return null;
  return "intent://offer/v1?code=" + code + "&sport=" + sport + "&target=" + target +
    "#Intent;scheme=fuelplan-garmin;package=be.fuelplan.garmin;end";
}
