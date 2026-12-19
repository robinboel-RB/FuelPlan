import { momentLabel, timeline } from "@/engine/nutrition";

// COROS exposes one repeating Nutrition Alert per activity. Only recommend it
// when *every* buzz before the finish corresponds to a real FuelPlan cue.
export function corosPlan(duration: number, interval: number, drinkInterval = 0, drinkMl = 0) {
  const cues = timeline(duration, interval, drinkInterval, drinkMl);
  const first = cues[0]?.minute ?? 0;
  const exact = first >= 5 && first <= 60 &&
    cues.every(({ minute }, index) => minute === (index + 1) * first) &&
    (cues.length + 1) * first >= duration;
  const steps = cues.map(cue => ({
    minute: cue.minute,
    label: momentLabel(cue)
  }));
  return {
    cadence: exact ? first : null,
    steps,
    portions: Array.from(new Set(steps.map(step => step.label))),
    everyFood: cues.some(cue => cue.carbDoseG) ? interval : 0,
    everyDrink: cues.some(cue => cue.drink) ? drinkInterval : 0,
    volume: cues.find(cue => cue.drink)?.drinkMl ?? 0
  };
}
