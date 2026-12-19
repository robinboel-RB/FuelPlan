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
