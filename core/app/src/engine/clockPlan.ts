import { describeMoment, plannedMoments } from "./nutrition";
import { createTimedCoachPlan, sanitizeCoachInput, type CoachInput, type CoachPlan } from "./fuelingEngine";
import type { FuelingCoreResult, FuelingCoreTrigger } from "@/types/fuelingCore";

export type Reminder = Pick<FuelingCoreTrigger, "minute" | "title" | "body" | "tag" | "carbDoseG" | "drink" | "drinkMl">;
export type ClockPlan = { clockOnly: true; triggers: Reminder[] };
export type SessionPlan = FuelingCoreResult | ClockPlan;

// The time rules are shared with the API. No physiological values are inferred offline.
export function clockPlan(raw: CoachInput): ClockPlan {
  const input = sanitizeCoachInput(raw);
  const moments = plannedMoments(Math.ceil(input.segmentDurationMin), input.age, input.plannedCarbsPerHour, input);
  return { clockOnly: true, triggers: moments.map(describeMoment) };
}

export function clockSummary(input: CoachInput, elapsed: number, running: boolean, fired: number[]): CoachPlan {
  return createTimedCoachPlan(sanitizeCoachInput(input), elapsed, running, fired);
}
