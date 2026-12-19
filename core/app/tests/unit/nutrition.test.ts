import { describe, it, expect, vi } from "vitest";
import { nutrition, drinkPlan, plannedMoments, timeline } from "@/engine/nutrition";
import { clockPlan, clockSummary } from "@/engine/clockPlan";
import {
  DEFAULT_COACH_INPUT, buildFuelingCoreInput, calculateSessionSummary,
  createCoachPlanFromFuelingCore, createFuelPlanWatchOutput, formatClockLabel, type IntakeEvent
} from "@/engine/fuelingEngine";
import { parseFuelingCoreInput, runFuelingCore } from "@/lib/fueling/coreApi";

it("keeps reminders off for short runs, minors, unsupported rates and invalid inputs", () => {
  for (const t of [-1, 0, 75, Infinity, NaN, 4321]) expect(nutrition(t, 30).schedule).toEqual([]);
  expect(nutrition(180, 17).interval).toBe(0);
  for (const r of [0, -30, 90, 160, NaN]) expect(nutrition(180, 28, r).rate).toBe(0);
});
it("spaces portions using active minutes, never on the finish line", () => {
  expect([0, 60, 1505].map(formatClockLabel)).toEqual(["00:00", "01:00", "25:05"]);
  expect(nutrition(76, 18).schedule).toEqual([60]);
  expect(nutrition(150, 33).schedule).toEqual([60, 120]);
  expect(nutrition(151, 33).schedule).toEqual([30,60,90,120,150]);
  expect(nutrition(120, 45, 60).schedule).toEqual([30,60,90]);
  expect(nutrition(180, 45, 30).schedule).toEqual([60,120]);
});

describe("drink checks and paired events", () => {
  const input = { ...DEFAULT_COACH_INPUT, segmentDurationMin: 120, drinkInterval: 20, drinkMl: 150 };

  it("only adds an opt-in drink check, even on a short outing, with no inferred volume", () => {
    expect(drinkPlan({ age: 25 })).toEqual({ drinkInterval: 0, drinkMl: 0 });
    expect(timeline(45, 60, 20)).toEqual([
      { minute: 20, carbDoseG: 0, drink: true, drinkMl: 0 },
      { minute: 40, carbDoseG: 0, drink: true, drinkMl: 0 }
    ]);
    expect(clockPlan({ ...input, age: 17 }).triggers).toEqual([]);
    expect(plannedMoments(120, 26, 0, input).every(m => m.carbDoseG === 0)).toBe(true);
    for (const duration of [NaN, Infinity, -1, 0, 60.5, 4321]) {
      expect(timeline(duration, 60, 20)).toEqual([]);
    }
  });

  it("preserves valid portions, falls back to thirst at excessive volumes, and rejects invalid wire values", () => {
    expect(drinkPlan({ ...input, drinkInterval: 15, drinkMl: 150 }).drinkMl).toBe(150);
    expect(drinkPlan({ ...input, drinkInterval: 20, drinkMl: 200 }).drinkMl).toBe(200);
    expect(drinkPlan({ ...input, drinkInterval: 15, drinkMl: 200 })).toEqual({drinkInterval: 15, drinkMl: 0});
    const api = buildFuelingCoreInput(input);
    expect(parseFuelingCoreInput(api).ok).toBe(true);
    for (const patch of [
      { drinkInterval: 15, drinkMl: 200 }, { drinkInterval: 0, drinkMl: 100 },
      { drinkInterval: 1 }, { drinkInterval: null }, { drinkMl: "150" }, { drinkMl: -1 }, { drinkMl: 125 },
      { sessionPoints: [{...api.sessionPoints[0], carbsEatenG: -1}] }
    ]) expect(parseFuelingCoreInput({ ...api, ...patch }).ok).toBe(false);
  });

  it("combines coincidences, keeps separate schedules and never suggests a catch-up", () => {
    const clock = clockPlan(input);
    expect(clock.triggers.map(t => t.minute)).toEqual([20, 40, 60, 80, 100]);
    expect(clock.triggers[2]).toMatchObject({ carbDoseG: 30, drink: true, drinkMl: 150, tag: "fuelplan-both-60" });
    expect(clock.triggers[0]).toMatchObject({ carbDoseG: 0, drink: true, drinkMl: 150, tag: "fuelplan-drink-20" });
    const check = (minute: number, fired: number[] = []) => clockSummary(input, minute, true, fired);
    expect(check(57)).toMatchObject({
      carbSchedule: [60], hydrationSchedule: [20, 40, 60, 80, 100], hydrationPerHour: 450,
      carbPhase: "warning", hydrationPhase: "warning", nextFuelActionInMin: 3
    });
    expect(check(60)).toMatchObject({ dueCarbMinute: 60, dueHydrationMinute: 60, status: "both" });
    expect(check(60, [60])).toMatchObject({ dueCarbMinute: null, dueHydrationMinute: null, nextActionMinute: 80 });
    expect(check(69).nextActionMinute).toBe(80);
    expect(createFuelPlanWatchOutput(null, check(20))).toMatchObject({
      nextFuelAction: "drink", carbsDoseGrams: 0, drinkDoseMl: 150, nextActionTimerSeconds: 0
    });
    expect(createFuelPlanWatchOutput(null, check(59))).toMatchObject({
      nextFuelAction: "carbs_and_drink", carbsDoseGrams: 30, drinkDoseMl: 150, nextActionTimerSeconds: 60
    });
    expect(createFuelPlanWatchOutput(null, check(120))).toMatchObject({
      nextFuelAction: "none", carbsDoseGrams: 0, drinkDoseMl: 0, nextActionTimerSeconds: 0
    });
  });

  it("only counts confirmed intake up to this minute, with no numeric debt on thirst checks", () => {
    const plan = clockSummary(input, 60, true, []);
    const events: IntakeEvent[] = [
      {id: "a", minute: 20, type: "hydration", unit: "ml", amount: 100, clockLabel: ""},
      {id: "b", minute: 40, type: "skip", unit: "", amount: 0, clockLabel: ""},
      {id: "c", minute: 60, type: "carbs", unit: "g", amount: 15, clockLabel: ""},
      {id: "d", minute: 80, type: "hydration", unit: "ml", amount: 200, clockLabel: ""}
    ];
    expect(calculateSessionSummary(plan, events, 60)).toMatchObject({
      hydrationTargetByNow: 450, actualHydration: 100, hydrationBalance: -350,
      carbTargetByNow: 30, actualCarbs: 15, carbBalance: -15
    });
    const thirstPlan = clockSummary({ ...input, drinkMl: 0 }, 60, true, []);
    expect(calculateSessionSummary(thirstPlan, events, 60)).toMatchObject({
      hydrationTargetByNow: 0, actualHydration: 100, hydrationBalance: 0
    });
  });

  it("matches the real Python route's policy online and offline regardless of HR", async () => {
    const high = {...input, heartRate: 178, ambientTempC: 31};
    for (const name of ["VERCEL", "FUELPLAN_FUELING_CORE_URL", "FUELPLAN_FORCE_PYTHON_SERVICE", "FUELPLAN_PYTHON_BIN"]) {
      vi.stubEnv(name, undefined);
    }
    const core = await runFuelingCore(buildFuelingCoreInput(high)).finally(() => vi.unstubAllEnvs());
    expect(core.timeForCarbs).toEqual([60]);
    expect(core.triggers).toMatchObject(clockPlan(input).triggers);
    const plan = createCoachPlanFromFuelingCore(high, core, 40, true, [20, 40]);
    expect(plan).toMatchObject({ nextActionMinute: 60, carbSchedule: [60], hydrationSchedule: [20,40,60,80,100] });
    expect(createFuelPlanWatchOutput(null, plan).nextFuelAction).toBe("carbs_and_drink");
  });

  it("delivers at most one alert per active minute even over 72 hours", () => {
    const long = timeline(4320, 30, 15, 150);
    expect(long).toHaveLength(287);
    expect(new Set(long.map(m => m.minute)).size).toBe(long.length);
    expect(long.at(-1)?.minute).toBe(4305);
    expect(long.find(m => m.minute === 1440)).toMatchObject({ carbDoseG: 30, drinkMl: 150 });
  });
});
