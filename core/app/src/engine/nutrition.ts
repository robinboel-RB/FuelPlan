// Scheduling policy for healthy adults. The Python energy estimate is not an intake target.
// See docs/SPORTVOEDING.md. These reminders do not count as consumed portions.
export const CARB_DOSE_G = 30;
export const DRINK_INTERVALS = [0, 15, 20, 30, 60] as const;
export const DRINK_VOLUMES = [0, 100, 150, 200] as const;
const MAX_PLANNED_ML_PER_HOUR = 600;

export type PersonalInputs = {
  testedCarbs?: number | null;
  effort?: "easy" | "steady" | "hard" | null;
  sweatRateMlH?: number | null;
};
type DrinkOptions = { drinkInterval?: number; drinkMl?: number };
export type PlanMoment = {
  minute: number;
  carbDoseG: number;
  drink: boolean;
  drinkMl: number;
};

function adult(age: number) {
  return Number.isInteger(age) && age >= 18 && age <= 90;
}

function validDuration(minutes: number) {
  return Number.isInteger(minutes) && minutes > 0 && minutes <= 4320;
}

// Durations are active minutes. Intensity is chosen before the workout; an
// individual sensor sample must never rewrite an already scheduled workout.
// See docs/SPORTVOEDING.md for the difference between guidance and app rules.
export function automaticRate(minutes: number, profile: PersonalInputs = {}) {
  if (profile.effort === "easy" || profile.testedCarbs === 30) return 30;
  if (minutes > 150) return 60;
  const demanding = profile.effort === "hard" && minutes >= 90;
  const sustained = profile.effort === "steady" && minutes >= 120;
  return profile.testedCarbs === 60 && (demanding || sustained) ? 60 : 30;
}

export function nutrition(minutes: number, age: number, requested: number | null = null, profile: PersonalInputs = {}) {
  const valid = validDuration(minutes) && minutes > 75 && adult(age);
  const rate = valid ? (requested === null ? automaticRate(minutes, profile)
    : requested === 30 || requested === 60 ? requested : 0) : 0;
  const interval = rate ? CARB_DOSE_G * 60 / rate : 0;
  const schedule = interval ? timeline(minutes, interval).map(m => m.minute) : [];
  return { rate, interval, schedule };
}

// The volume must be chosen by the athlete. A missing or unsuitable volume
// becomes a thirst check, never an automatically substituted dose.
export function drinkSettings({ drinkInterval = 0, drinkMl = 0 }: DrinkOptions) {
  if (!drinkInterval || !DRINK_INTERVALS.some(m => m === drinkInterval)) {
    return { drinkInterval: 0, drinkMl: 0 };
  }
  const allowed = DRINK_VOLUMES.some(ml => ml === drinkMl) &&
    drinkMl * 60 <= MAX_PLANNED_ML_PER_HOUR * drinkInterval;
  return { drinkInterval, drinkMl: allowed ? drinkMl : 0 };
}

export function drinkPlan(input: DrinkOptions & { age: number }) {
  return drinkSettings(adult(input.age) ? input : {});
}

// Use after applying age and rate checks. One timestamp means one reminder,
// even when food and fluid coincide. Never plan at or beyond the finish.
export function timeline(duration: number, interval: number, drinkInterval = 0, drinkMl = 0): PlanMoment[] {
  if (!validDuration(duration)) return [];
  const food = duration > 75 && (interval === 30 || interval === 60) ? interval : 0;
  const water = drinkSettings({ drinkInterval, drinkMl });
  const result: PlanMoment[] = [];
  for (let minute = 15; minute < duration; minute += 5) {
    const carbDoseG = food && minute % food === 0 ? CARB_DOSE_G : 0;
    const drink = water.drinkInterval > 0 && minute % water.drinkInterval === 0;
    if (carbDoseG || drink) {
      result.push({ minute, carbDoseG, drink, drinkMl: drink ? water.drinkMl : 0 });
    }
  }
  return result;
}

export function plannedMoments(duration: number, age: number, requested: number | null | undefined, drinks: DrinkOptions & PersonalInputs) {
  const { interval } = nutrition(duration, age, requested, drinks);
  const { drinkInterval, drinkMl } = drinkPlan({ ...drinks, age });
  return timeline(duration, interval, drinkInterval, drinkMl);
}

export function momentLabel({ carbDoseG, drink, drinkMl }: PlanMoment) {
  const portions: string[] = [];
  if (carbDoseG) portions.push(carbDoseG + " g koolhydraten");
  if (drink) portions.push(drinkMl ? drinkMl + " ml bij dorst" : "Drink op dorst");
  return portions.join(" · ");
}

export function describeMoment(moment: PlanMoment) {
  const { minute, carbDoseG, drink } = moment;
  const kind = !drink ? "carb" : carbDoseG ? "both" : "drink";
  return {
    ...moment,
    tag: "fuelplan-" + kind + "-" + minute,
    title: !drink ? "Geplande portie" : carbDoseG ? "Eten en drinken" : "Dorstcheck",
    body: momentLabel(moment) + ". Haal niets in."
  };
}
