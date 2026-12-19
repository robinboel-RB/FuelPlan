import { describe, expect, it } from "vitest";
import { clockPlan, clockSummary } from "@/engine/clockPlan";
import { DEFAULT_COACH_INPUT } from "@/engine/fuelingEngine";

describe("time-only fallback", () => {
  it("keeps the same interval policy without manufacturing energy data", () => {
    for (const [minutes, age, expected] of [[75,25,[]], [76,25,[60]], [120,17,[]], [150,25,[60,120]], [180,25,[30,60,90,120,150]]] as const) {
      const input = {...DEFAULT_COACH_INPUT, segmentDurationMin:minutes, age};
      const clock = clockPlan(input);
      expect(clock.triggers.map(t => t.minute)).toEqual(expected);
      expect(clock).not.toHaveProperty("derived");
      expect(clockSummary(input, 0, false, []).carbSchedule).toEqual(expected);
    }
  });
  it("never catches up skipped reminders and respects explicit off", () => {
    const input = {...DEFAULT_COACH_INPUT, segmentDurationMin:180};
    expect(clockSummary(input, 30, true, [30]).nextCarbMinute).toBe(60);
    expect(clockSummary(input, 65, true, []).nextCarbMinute).toBe(90);
    expect(clockPlan({...input, plannedCarbsPerHour:0}).triggers).toEqual([]);
  });
});
