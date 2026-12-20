import { CARB_DOSE_G, drinkSettings } from "@/engine/nutrition";
import { corosPlan } from "./corosPlan";

export type WorkoutPlan = {
  sport: "running" | "cycling";
  duration: number;
  interval: number;
  drinkInterval: number;
  drinkMl: number;
};

type Section = { sectionType: 2; targetType: 2; targetValue: number };
type Group = { intervalGroup: true; repeats: number; sets: Section[] };

// Server and preview use the same builder. The client cannot supply arbitrary
// course names, instructions, intensity, extra exercises or a destination URL.
export function corosCourse(input: WorkoutPlan) {
  const { sport, duration, interval, drinkInterval, drinkMl } = input;
  const drinks = drinkSettings({ drinkInterval, drinkMl });
  if ((sport !== "running" && sport !== "cycling") || ![0, 30, 60].includes(interval) ||
      (duration <= 75 && interval !== 0) || drinkInterval !== drinks.drinkInterval ||
      drinkMl !== drinks.drinkMl) return null;
  const plan = corosPlan(duration, interval, drinkInterval, drinkMl);
  if (!plan.steps.length) return null;

  // COROS course sport 1/2 = Run/Bike, section 2 = Training, target 2 =
  // time in seconds. No intensity fields. Split long repeat groups instead
  // of truncating a plan or adding extra rest at a group boundary.
  const sections: (Section | Group)[] = [];
  for (const { repeats, minutes } of plan.groups) {
    const sets = minutes.map((m): Section => ({ sectionType: 2, targetType: 2, targetValue: m * 60 }));
    for (let n = repeats; n > 0; n -= 20) {
      if (n === 1) sections.push(...sets);
      else sections.push({ intervalGroup: true, repeats: Math.min(n, 20), sets });
    }
  }
  const hints = [
    plan.everyFood && `Om de ${plan.everyFood} min ${CARB_DOSE_G} g koolhydraten.`,
    plan.everyDrink && `Om de ${plan.everyDrink} min ${plan.volume ? plan.volume + " ml bij dorst" : "je dorst controleren"}.`
  ].filter(Boolean);
  return {
    sportType: sport === "running" ? 1 : 2,
    courseName: [
      "FuelPlan " + duration + "m " + (sport === "running" ? "Run" : "Bike"),
      plan.everyFood && "eten om de " + plan.everyFood + " min",
      plan.everyDrink && "drinken om de " + plan.everyDrink + " min"
    ].filter(Boolean).join(" · "),
    courseDescription: [...hints, "Alleen vóór de finish. Haal niets in. Laat Nutrition Alert uit."].join(" "),
    sections
  };
}

export type CorosCourse = NonNullable<ReturnType<typeof corosCourse>>;
