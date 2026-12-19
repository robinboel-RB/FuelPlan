import { nutrition } from "./nutrition";
import { createCoachPlanFromFuelingCore, sanitizeCoachInput, type CoachInput, type CoachPlan } from "./fuelingEngine";
import type { FuelingCoreResult, FuelingCoreTrigger } from "@/types/fuelingCore";

export type Reminder = Pick<FuelingCoreTrigger, "minute" | "title" | "body" | "tag" | "carbDoseG">;
export type ClockPlan = { clockOnly: true; triggers: Reminder[] };
export type SessionPlan = FuelingCoreResult | ClockPlan;

// The time rules are shared with the API. No physiological values are inferred offline.
export function clockPlan(raw: CoachInput): ClockPlan {
  const input = sanitizeCoachInput(raw);
  const { schedule } = nutrition(Math.ceil(input.segmentDurationMin), input.age, input.plannedCarbsPerHour);
  return { clockOnly: true, triggers: schedule.map(minute => ({
    minute, title: "Controleer je plan", body: "30 g koolhydraten gepland. Haal niets in.",
    tag: "fuelplan-carb-" + minute, carbDoseG: 30
  })) };
}

export function clockSummary(input: CoachInput, elapsed: number, running: boolean, fired: number[]): CoachPlan {
  const base = createCoachPlanFromFuelingCore(input, null, elapsed, running);
  const { rate, schedule } = nutrition(base.sessionDurationMin, input.age, input.plannedCarbsPerHour);
  const next = schedule.find(m => m >= elapsed && !fired.includes(m)) ?? base.sessionDurationMin;
  const due = next === elapsed && !base.isCompleted;
  return { ...base, carbSchedule: schedule, carbPerHour: rate, dueCarbMinute: due ? elapsed : null,
    carbPhase: due ? "due" : "idle", nextCarbMinute: next, nextActionMinute: next,
    nextFuelActionInMin: Math.max(0, next - elapsed), selectedEngineReason: "Enkel tijdschema",
    fuelMessage: "Enkel tijdschema", watchDetail: "Geen verbruiksberekening" };
}
