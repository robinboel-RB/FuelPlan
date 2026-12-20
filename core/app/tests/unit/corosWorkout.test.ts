import { describe, it, expect } from "vitest";
import { corosCourse, type WorkoutPlan } from "@/integrations/watch/corosWorkout";
import { timeline } from "@/engine/nutrition";

const base: WorkoutPlan = { sport: "running", duration: 180, interval: 30, drinkInterval: 20, drinkMl: 150 };

describe("COROS time-target workouts", () => {
  it("uses elapsed block durations in seconds, with a combined cue and no intensity", () => {
    const course = corosCourse(base)!;
    expect(course.sportType).toBe(1);
    expect(course.courseDescription).toContain("150 ml bij dorst");
    expect(course.sections).toEqual([{ intervalGroup: true, repeats: 3, sets: [1200, 600, 600, 1200]
      .map(targetValue => ({ sectionType: 2, targetType: 2, targetValue })) }]);
    const drink = corosCourse({ ...base, duration: 60, interval: 0, drinkMl: 0, sport: "cycling" })!;
    expect(drink.sportType).toBe(2);
    expect(drink.courseDescription).toContain("dorst controleren");
    expect(drink.courseDescription).not.toMatch(/koolhydraten|ml/);
  });

  it("rejects malformed or unsafe plans rather than changing the agreed cues", () => {
    for (const change of [{ sport: "triathlon" }, { interval: 15 }, { duration: 75 }, { duration: 90.5 },
      { duration: 4321 }, { drinkInterval: 15, drinkMl: 200 }, { drinkInterval: 0 }, { drinkMl: 80 },
      { drinkInterval: 0, drinkMl: 0, interval: 0 }]) {
      expect(corosCourse({ ...base, ...change } as WorkoutPlan)).toBeNull();
    }
  });

  it("matches the FuelPlan timeline including the tail and multi-day repeats", () => {
    for (const duration of [76, 80, 90, 151, 180, 1260, 4319, 4320]) {
      for (const interval of [0, 30, 60]) for (const drinkInterval of [0, 15, 20, 30, 60]) {
        const cues = timeline(duration, interval, drinkInterval);
        const course = corosCourse({ ...base, duration, interval, drinkInterval, drinkMl: 0 });
        if (!cues.length) { expect(course).toBeNull(); continue; }
        let seconds = 0;
        const boundaries: number[] = [];
        for (const section of course!.sections) {
          if ("sets" in section) {
            expect(section.repeats).toBeLessThanOrEqual(20);
            for (let n = 0; n < section.repeats; n++) for (const s of section.sets) boundaries.push(seconds += s.targetValue);
          } else boundaries.push(seconds += section.targetValue);
        }
        expect(boundaries).toEqual([...cues.map(c => c.minute), duration].map(m => 60 * m));
      }
    }
  });
});
