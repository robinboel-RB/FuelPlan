import { describe, it, expect } from "vitest";
import { corosPlan } from "@/integrations/watch/corosPlan";

describe("COROS Nutrition Alert", () => {
  it("plans a single cue at a shared food and drink time and excludes the finish", () => {
    const plan = corosPlan(90, 30, 15, 150);
    expect(plan.cadence).toBe(15);
    expect(plan.firstBoth).toBe(30);
    expect(plan.steps.map(step => step.minute)).toEqual([15, 30, 45, 60, 75]);
    expect(plan.steps[1].label).toMatch(/30 g.*150 ml/);
    expect(plan.steps[0].label).not.toContain("30 g");
    expect(plan.portions).toHaveLength(2);
  });

  it("never flattens two incompatible schedules into extra alarms", () => {
    const plan = corosPlan(120, 30, 20, 200);
    expect(plan.cadence).toBeNull();
    expect(plan.firstBoth).toBe(60);
    expect(plan.steps.map(step => step.minute)).toEqual([20, 30, 40, 60, 80, 90, 100]);
    expect(plan.steps[3].label).toMatch(/30 g.*200 ml/);
  });

  it("uses automatic block changes for irregular cues and keeps the finish separate", () => {
    expect(corosPlan(180, 30, 20).groups).toEqual([{ repeats: 3, minutes: [20, 10, 10, 20] }]);
    expect(corosPlan(157, 30, 20).groups).toEqual([
      { repeats: 2, minutes: [20, 10, 10, 20] },
      { repeats: 1, minutes: [20, 10, 7] }
    ]);
    expect(corosPlan(0, 30, 20).groups).toEqual([]);
    expect(corosPlan(60, 30).groups).toEqual([]);
    expect(corosPlan(4319, 60).groups.at(-1)).toEqual({ repeats: 1, minutes: [59] });
  });

  it("distinguishes no cue, a short drink-only plan and an unsafe volume", () => {
    expect(corosPlan(60, 30).cadence).toBeNull();
    expect(corosPlan(90, 0).cadence).toBeNull();
    expect(corosPlan(60, 0, 20).steps.map(step => step.minute)).toEqual([20, 40]);
    expect(corosPlan(60, 0, 15, 200).volume).toBe(0);
    expect(corosPlan(60, 0, 15, 200).steps[0].label).toMatch(/dorst/i);
    expect(corosPlan(4320, 60, 15, 100).steps).toHaveLength(287);
    expect(corosPlan(4321, 60, 15, 100).cadence).toBeNull();
  });

  it("matches all supported interval pairs and off-by-one finishes", () => {
    for (const food of [0, 30, 60]) for (const drink of [0, 15, 20, 30, 60]) {
      for (const duration of [75, 76, 89, 90, 91, 150, 151, 180, 181, 4319, 4320]) {
        const { cadence, steps, groups } = corosPlan(duration, food, drink);
        let minute = 0;
        const boundaries = [];
        for (const group of groups) for (let i = 0; i < group.repeats; i++) {
          for (const length of group.minutes) boundaries.push(minute += length);
        }
        expect(boundaries).toEqual(steps.length ? [...steps.map(s => s.minute), duration] : []);
        if (!cadence) {
          expect(!steps.length || food === 30 && drink === 20).toBe(true);
          continue;
        }
        const alarms = [];
        for (let m = cadence; m < duration; m += cadence) alarms.push(m);
        expect(alarms).toEqual(steps.map(step => step.minute));
      }
    }
  });
});
