import { momentLabel, timeline } from "@/engine/nutrition";

type Group = { repeats: number; minutes: number[] };

// COROS Workouts asks for the duration of each stage, not the clock time
// at which to alert. The finish is the end of the last stage, never a cue.
function timeGroups(duration: number, marks: number[]): Group[] {
  if (!marks.length) return [];
  const ends = [...marks, duration];
  const minutes = ends.map((end, i) => end - (ends[i - 1] ?? 0));
  // Reduce repetitive setup on the watch. Only collapse full, identical hours.
  const width = ends.indexOf(60) + 1;
  const repeats = Math.floor(duration / 60);
  const count = width * repeats;
  if (!width || repeats < 2 || count > minutes.length ||
    !minutes.slice(0, count).every((m, i) => m === minutes[i % width])) {
    return [{ repeats: 1, minutes }];
  }
  const groups = [{ repeats, minutes: minutes.slice(0, width) }];
  if (minutes.length > count) groups.push({ repeats: 1, minutes: minutes.slice(count) });
  return groups;
}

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
    groups: timeGroups(duration, steps.map(step => step.minute)),
    firstBoth: cues.find(cue => cue.carbDoseG && cue.drink)?.minute,
    portions: Array.from(new Set(steps.map(step => step.label))),
    everyFood: cues.some(cue => cue.carbDoseG) ? interval : 0,
    everyDrink: cues.some(cue => cue.drink) ? drinkInterval : 0,
    volume: cues.find(cue => cue.drink)?.drinkMl ?? 0
  };
}
