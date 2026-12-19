import { type PersonalInputs, CARB_DOSE_G, describeMoment, drinkPlan, nutrition, timeline } from "./nutrition";
import type { FuelPlanWatchOutput } from "@/integrations/watch/types";
import type {
  FuelingCoreInput,
  FuelingCoreResult,
  FuelingCoreTimelinePoint
} from "@/types/fuelingCore";

export type Gender = "male" | "female";
export type EquationOutputMode = "keytel" | "minetti";
export type SelectedEnergyEngine = "keytel" | "minetti" | "hybrid";
export type CoachStatus =
  | "ready"
  | "steady"
  | "carb"
  | "hydration"
  | "both"
  | "complete";
export type ReminderType = "carbs" | "hydration";
export type IntakeType = ReminderType | "skip";
export type ReminderPhase = "idle" | "warning" | "due";
export type WatchUrgency =
  | "ready"
  | "steady"
  | "warning"
  | "critical"
  | "complete";

export const sports = { running: "Lopen", cycling: "Fietsen", triathlon: "Triatlon" } as const;
export type Sport = keyof typeof sports;
export function sportOf(value: unknown): Sport {
  return value === "cycling" || value === "triathlon" ? value : "running";
}

export interface CoachInput extends PersonalInputs {
  sport?: Sport;
  outputMode: EquationOutputMode;
  weightKg: number;
  gender: Gender;
  age: number;
  heartRate: number;
  bodyFatPct: number | null;
  heightM: number;
  restingHrBpm: number;
  maxHrBpm: number;
  vo2MaxMlKgMin: number | null;
  runningLevel: number;
  plannedCarbsPerHour: number | null;
  drinkInterval?: number;
  drinkMl?: number;
  segmentDurationMin: number;
  cumulativeTimeMin: number;
  speedMPerMin: number;
  slopeDecimal: number;
  cumulativeAscentM: number;
  cumulativeDescentM: number;
  ambientTempC: number;
  terrainFactor: number;
}

export interface IntakeEvent {
  id: string;
  minute: number;
  clockLabel: string;
  type: IntakeType;
  amount: number;
  unit: "g" | "ml" | "";
  targets?: ReminderType[];
}

export interface CoachPlan {
  isCompleted: boolean;
  sessionDurationMin: number;
  estimatedMaxHr: number;
  effortPct: number;
  effortLabel: "Recovery" | "Aerobic" | "Tempo" | "High";
  zoneLabel: "Z1" | "Z2" | "Z3" | "Z4";
  bodyFatPctUsed: number | null;
  bodyFatSource: "manual" | "unknown";
  totalKcal: number;
  selectedEngine: SelectedEnergyEngine;
  selectedEngineReason: string;
  selectedKjMin: number;
  keytelKjMin: number;
  minettiKjMin: number;
  engineGapPct: number;
  averageRer: number;
  keytelTotalKcal: number;
  minettiTotalKcal: number;
  fuelBufferG: number;
  fuelDeficitG: number;
  nextFuelActionInMin: number;
  fuelMessage: string;
  energyWarnings: string[];
  carbPerHour: number;
  hydrationPerHour: number;
  carbDoseG: number;
  hydrationDoseMl: number;
  carbSchedule: number[];
  hydrationSchedule: number[];
  carbPhase: ReminderPhase;
  hydrationPhase: ReminderPhase;
  dueCarbMinute: number | null;
  dueHydrationMinute: number | null;
  nextCarbMinute: number;
  nextHydrationMinute: number;
  nextActionMinute: number;
  nextActionLabel: string;
  progressPct: number;
  status: CoachStatus;
  urgency: WatchUrgency;
  watchTitle: string;
  watchMessage: string;
  watchDetail: string;
}

export interface SessionSummary {
  pendingCarbCount: number;
  pendingHydrationCount: number;
  carbTargetByNow: number;
  hydrationTargetByNow: number;
  actualCarbs: number;
  actualHydration: number;
  carbBalance: number;
  hydrationBalance: number;
}

export const DEFAULT_COACH_INPUT: CoachInput = {
  outputMode: "keytel",
  weightKg: 70,
  gender: "male",
  age: 26,
  heartRate: 140,
  bodyFatPct: null,
  heightM: 1.8,
  restingHrBpm: 53,
  maxHrBpm: 193,
  vo2MaxMlKgMin: null,
  sweatRateMlH: null, testedCarbs: null, effort: null,
  runningLevel: 1,
  plannedCarbsPerHour: null,
  drinkInterval: 0,
  drinkMl: 0,
  segmentDurationMin: 120,
  cumulativeTimeMin: 120,
  speedMPerMin: 181.8,
  slopeDecimal: 0,
  cumulativeAscentM: 0,
  cumulativeDescentM: 0,
  ambientTempC: 20,
  terrainFactor: 1
};

const KJ_PER_KCAL = 4.184;
const MIN_RER = 0.7;
const PRE_ALERT_WINDOW_MIN = 3;

export function sanitizeCoachInput(input: CoachInput): CoachInput {
  return {
    sport: sportOf(input.sport),
    ...drinkPlan(input),
    outputMode: input.outputMode,
    effort: input.effort === "easy" || input.effort === "steady" || input.effort === "hard" ? input.effort : null,
    sweatRateMlH: typeof input.sweatRateMlH === "number" && Number.isInteger(input.sweatRateMlH)
      && input.sweatRateMlH >= 50 && input.sweatRateMlH <= 4000 ? input.sweatRateMlH : null,
    testedCarbs: input.testedCarbs === 30 || input.testedCarbs === 60 ? input.testedCarbs : null,
    weightKg: clamp(roundToOne(input.weightKg), 35, 220),
    gender: input.gender,
    age: clamp(Math.floor(input.age), 16, 90),
    heartRate: clamp(Math.round(input.heartRate), 40, 240),
    bodyFatPct:
      input.bodyFatPct === null
        ? null
        : clamp(roundToOne(input.bodyFatPct), 0, 60),
    heightM: clamp(roundTo(input.heightM, 2), 1.2, 2.3),
    restingHrBpm: clamp(Math.round(input.restingHrBpm), 30, 120),
    maxHrBpm: Math.max(
      input.restingHrBpm + 1,
      clamp(Math.round(input.maxHrBpm), 90, 240)
    ),
    vo2MaxMlKgMin:
      input.vo2MaxMlKgMin === null
        ? null
        : clamp(roundToOne(input.vo2MaxMlKgMin), 20, 90),
    runningLevel: [1, 2, 3, 4].includes(Math.round(input.runningLevel))
      ? Math.round(input.runningLevel)
      : 1,
    plannedCarbsPerHour:
      input.plannedCarbsPerHour === null
        ? null
        : clamp(roundToOne(input.plannedCarbsPerHour), 0, 160),
    segmentDurationMin: clamp(roundTo(input.segmentDurationMin, 2), 1, 72 * 60),
    cumulativeTimeMin: clamp(roundTo(input.cumulativeTimeMin, 2), 0, 72 * 60),
    speedMPerMin: clamp(input.speedMPerMin, 1, 700),
    slopeDecimal: clamp(roundTo(input.slopeDecimal, 4), -0.45, 0.45),
    cumulativeAscentM: Math.max(0, Math.round(input.cumulativeAscentM)),
    cumulativeDescentM: Math.max(0, Math.round(input.cumulativeDescentM)),
    ambientTempC: clamp(roundToOne(input.ambientTempC), -25, 55),
    terrainFactor: clamp(roundTo(input.terrainFactor, 2), 1, 1.6)
  };
}

export function buildFuelingCoreInput(
  input: CoachInput,
  intakeEvents: IntakeEvent[] = []
): FuelingCoreInput {
  const sanitized = sanitizeCoachInput(input);
  const sessionDurationMin = Math.max(1, Math.ceil(sanitized.segmentDurationMin));
  // Use the same whole seconds per km that we show and store on Android.
  const paceMinPerKm = Math.round(60000 / sanitized.speedMPerMin) / 60;
  const carbsByMinute = intakeEvents.reduce<Record<number, number>>((result, event) => {
    if (event.type === "carbs") {
      result[event.minute] = (result[event.minute] ?? 0) + event.amount;
    }

    return result;
  }, {});

  return {
    user: {
      gender: sanitized.gender === "male" ? 1 : 0,
      age: sanitized.age,
      weightKg: sanitized.weightKg,
      heightM: sanitized.heightM,
      restingHr: sanitized.restingHrBpm,
      maxHr: sanitized.maxHrBpm,
      bodyFatPct: sanitized.bodyFatPct === null ? null : normalizeBodyFatFraction(sanitized.bodyFatPct),
      vo2max: sanitized.vo2MaxMlKgMin,
      runningLevel: sanitized.runningLevel
    },
    sessionPoints: Array.from({ length: sessionDurationMin }, (_, index) => {
      const minute = index + 1;
      const progress = minute / sessionDurationMin;

      return {
        minute,
        temperatureC: sanitized.ambientTempC,
        heartRate: sanitized.heartRate,
        paceMinPerKm,
        slope: sanitized.slopeDecimal,
        terrainIndex: sanitized.terrainFactor,
        cumulativeAscentM: sanitized.cumulativeAscentM * progress,
        cumulativeDescentM: sanitized.cumulativeDescentM * progress,
        carbsEatenG: carbsByMinute[minute] ?? 0
      };
    }),
    ...drinkPlan(sanitized),
    // Resolve the automatic cadence locally. Sweat data, effort and training
    // tolerance do not belong in the energy service or on the watch.
    plannedCarbsPerHour: nutrition(sessionDurationMin, sanitized.age, sanitized.plannedCarbsPerHour, sanitized).rate,
    carbTriggerSizeG: CARB_DOSE_G
  };
}

export function createCoachPlanFromFuelingCore(
  input: CoachInput,
  corePlan: FuelingCoreResult | null,
  elapsedMinute: number,
  isRunning: boolean,
  firedTriggerMinutes: number[] = [],
  intakeEvents: IntakeEvent[] = []
): CoachPlan {
  const sanitized = sanitizeCoachInput(input);

  if (!corePlan || corePlan.timeline.length === 0) {
    return createPendingCoachPlan(sanitized, elapsedMinute, isRunning);
  }

  const sessionDurationMin = Math.max(
    1,
    Math.ceil(corePlan.timeline[corePlan.timeline.length - 1].minute)
  );
  const boundedElapsedMinute = clamp(
    Math.floor(elapsedMinute),
    0,
    sessionDurationMin
  );
  const currentPoint = findCurrentTimelinePoint(corePlan.timeline, boundedElapsedMinute);
  const timed = createTimedCoachPlan(
    { ...sanitized, segmentDurationMin: sessionDurationMin },
    boundedElapsedMinute,
    isRunning,
    firedTriggerMinutes
  );
  const selectedEngine: SelectedEnergyEngine = "minetti";
  const keytelTotalKcal = sumTimelineEnergy(
    corePlan.timeline,
    (point) => point.keytelCorrectedKjMin
  );
  const minettiTotalKcal = sumTimelineEnergy(
    corePlan.timeline,
    (point) => point.minettiKjMin
  );
  // Unobserved glycogen is not an intake debt. Retain the neutral legacy
  // watch fields for backwards compatibility.
  const fuelBufferG = 0;

  return {
    ...timed,
    totalKcal: roundTo(corePlan.totalKcal, 1),
    selectedEngine,
    selectedEngineReason:
      "Actieve loopkost via Minetti. Keytel is een afzonderlijke schatting.",
    selectedKjMin: roundTo(currentPoint.dominantEnergyKjMin, 3),
    keytelKjMin: roundTo(currentPoint.keytelCorrectedKjMin, 3),
    minettiKjMin: roundTo(currentPoint.minettiKjMin, 3),
    engineGapPct: calculateEngineGapPct(
      currentPoint.keytelCorrectedKjMin,
      currentPoint.minettiKjMin
    ),
    averageRer: roundTo(averageTimelineValue(corePlan.timeline, (point) => point.rer), 4),
    keytelTotalKcal: roundTo(keytelTotalKcal, 1),
    minettiTotalKcal: roundTo(minettiTotalKcal, 1),
    fuelBufferG: roundTo(fuelBufferG, 1),
    fuelDeficitG: roundTo(Math.max(0, -fuelBufferG), 1),
  };
}

// A single active-time clock drives both the offline plan and the energy view.
// A previously fired or missed minute is never treated as another dose.
export function createTimedCoachPlan(
  input: CoachInput,
  elapsedMinute: number,
  isRunning: boolean,
  firedTriggerMinutes: number[]
): CoachPlan {
  const base = createPendingCoachPlan(input, elapsedMinute, isRunning);
  const end = base.sessionDurationMin;
  const elapsed = clamp(Math.floor(elapsedMinute), 0, end);
  const { schedule: carbSchedule, interval, rate } = nutrition(end, input.age, input.plannedCarbsPerHour, input);
  const { drinkInterval, drinkMl } = drinkPlan(input);
  const moments = timeline(end, interval, drinkInterval, drinkMl);
  const hydrationSchedule = moments.filter(m => m.drink).map(m => m.minute);
  const fired = new Set(firedTriggerMinutes);
  const open = moments.filter(m => m.minute >= elapsed && !fired.has(m.minute));
  const next = open[0];
  const nextCarbMinute = open.find(m => m.carbDoseG > 0)?.minute ?? end;
  const nextHydrationMinute = open.find(m => m.drink)?.minute ?? end;
  const nextActionMinute = next?.minute ?? end;
  const nextFuelActionInMin = Math.max(0, nextActionMinute - elapsed);
  function phase(minute: number): ReminderPhase {
    if (minute === end) return "idle";
    if (minute === elapsed) return "due";
    return minute - elapsed <= PRE_ALERT_WINDOW_MIN ? "warning" : "idle";
  }
  const carbPhase = phase(nextCarbMinute);
  const hydrationPhase = phase(nextHydrationMinute);
  const nextPhase = phase(nextActionMinute);
  const urgency = resolveFuelingUrgency(base.isCompleted, isRunning, nextPhase);
  const action = next && describeMoment(next);
  const status: CoachStatus = base.isCompleted ? "complete" : !isRunning ? "ready" :
    !next || nextPhase === "idle" ? "steady" :
    !next.drink ? "carb" : next.carbDoseG ? "both" : "hydration";
  const label = base.isCompleted ? "Training afgerond" : !action ? "Geen meldingen meer" :
    action.title + (nextPhase === "due" ? " · nu" : " over " + nextFuelActionInMin + " min");
  return {
    ...base,
    selectedEngineReason: "Enkel tijdschema",
    carbSchedule, carbPerHour: rate, carbDoseG: rate ? CARB_DOSE_G : 0,
    hydrationSchedule, hydrationDoseMl: drinkMl,
    hydrationPerHour: drinkInterval ? drinkMl * 60 / drinkInterval : 0,
    nextCarbMinute, nextHydrationMinute, nextActionMinute, nextFuelActionInMin,
    dueCarbMinute: carbPhase === "due" ? elapsed : null,
    dueHydrationMinute: hydrationPhase === "due" ? elapsed : null,
    carbPhase, hydrationPhase, status, urgency,
    nextActionLabel: label,
    fuelMessage: action && nextPhase === "due" ? action.body : label,
    watchTitle: !isRunning && !base.isCompleted ? "Klaar" : label,
    watchMessage: label,
    watchDetail: action?.body ?? label
  };
}

export function calculateSessionSummary(
  plan: CoachPlan,
  intakeEvents: IntakeEvent[],
  elapsedMinute: number
): SessionSummary {
  const logged = intakeEvents.filter(event => event.minute <= elapsedMinute &&
    Number.isFinite(event.amount) && event.amount > 0);
  const carbTargetByNow = plan.carbSchedule.filter(m => m <= elapsedMinute).length * plan.carbDoseG;
  const hydrationTargetByNow = plan.hydrationSchedule.filter(m => m <= elapsedMinute).length * plan.hydrationDoseMl;
  const actualCarbs = sumIntakeByType(logged, "carbs");
  const actualHydration = sumIntakeByType(logged, "hydration");

  return {
    pendingCarbCount: plan.carbPhase === "idle" ? 0 : 1,
    pendingHydrationCount: plan.hydrationPhase === "idle" ? 0 : 1,
    carbTargetByNow,
    hydrationTargetByNow,
    actualCarbs,
    actualHydration,
    carbBalance: actualCarbs - carbTargetByNow,
    hydrationBalance: plan.hydrationDoseMl ? actualHydration - hydrationTargetByNow : 0
  };
}

// Intake timestamps follow active training time, including multiday plans.
export function formatClockLabel(elapsedMinute: number): string {
  const totalMinutes = Math.floor(elapsedMinute);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
}

export function createFuelPlanWatchOutput(
  _sample: unknown,
  plan?: Pick<
    CoachPlan,
    | "carbDoseG"
    | "fuelBufferG"
    | "fuelDeficitG"
    | "nextFuelActionInMin"
    | "fuelMessage"
    | "dueCarbMinute"
    | "nextCarbMinute"
    | "nextHydrationMinute"
    | "hydrationDoseMl"
    | "sessionDurationMin"
  >
): FuelPlanWatchOutput {
  if (!plan) {
    return {
      nextFuelAction: "none",
      carbsDoseGrams: 0,
      drinkDoseMl: 0,
      nextActionTimerSeconds: 0,
      fuelBufferGrams: 0,
      fuelDeficitGrams: 0,
      message: "Fueling plan wordt berekend."
    };
  }

  const next = Math.min(plan.nextCarbMinute, plan.nextHydrationMinute);
  const hasCarbAction = next === plan.nextCarbMinute && next < plan.sessionDurationMin;
  const hasDrinkAction = next === plan.nextHydrationMinute && next < plan.sessionDurationMin;
  return {
    nextFuelAction: hasCarbAction ? (hasDrinkAction ? "carbs_and_drink" : "carbs")
      : hasDrinkAction ? "drink" : "none",
    carbsDoseGrams: hasCarbAction ? plan.carbDoseG : 0,
    drinkDoseMl: hasDrinkAction ? plan.hydrationDoseMl : 0,
    nextActionTimerSeconds: hasCarbAction || hasDrinkAction ? Math.max(0, plan.nextFuelActionInMin * 60) : 0,
    fuelBufferGrams: plan.fuelBufferG,
    fuelDeficitGrams: plan.fuelDeficitG,
    message: plan.fuelMessage
  };
}

function createPendingCoachPlan(
  input: CoachInput,
  elapsedMinute: number,
  isRunning: boolean
): CoachPlan {
  const sessionDurationMin = Math.max(1, Math.ceil(input.segmentDurationMin));
  const boundedElapsedMinute = clamp(Math.floor(elapsedMinute), 0, sessionDurationMin);
  const intensity = calculateHrIntensityFraction(input, input.heartRate);
  const isCompleted = boundedElapsedMinute >= sessionDurationMin;

  return {
    isCompleted,
    sessionDurationMin,
    estimatedMaxHr: input.maxHrBpm,
    effortPct: roundTo(intensity * 100, 1),
    effortLabel: resolveEffortLabel(intensity),
    zoneLabel: resolveZoneLabel(intensity),
    bodyFatPctUsed: input.bodyFatPct == null ? null : roundTo(input.bodyFatPct, 1),
    bodyFatSource: input.bodyFatPct === null ? "unknown" : "manual",
    totalKcal: 0,
    selectedEngine: "keytel",
    selectedEngineReason: "Waiting for Python fueling core calculation.",
    selectedKjMin: 0,
    keytelKjMin: 0,
    minettiKjMin: 0,
    engineGapPct: 0,
    averageRer: MIN_RER,
    keytelTotalKcal: 0,
    minettiTotalKcal: 0,
    fuelBufferG: 0,
    fuelDeficitG: 0,
    nextFuelActionInMin: 0,
    fuelMessage: "Fueling plan wordt berekend.",
    energyWarnings: [],
    carbPerHour: 0,
    hydrationPerHour: 0,
    carbDoseG: CARB_DOSE_G,
    hydrationDoseMl: 0,
    carbSchedule: [],
    hydrationSchedule: [],
    carbPhase: "idle",
    hydrationPhase: "idle",
    dueCarbMinute: null,
    dueHydrationMinute: null,
    nextCarbMinute: sessionDurationMin,
    nextHydrationMinute: sessionDurationMin,
    nextActionMinute: sessionDurationMin,
    nextActionLabel: "Calculating fueling plan",
    progressPct: clamp(
      Math.round((boundedElapsedMinute / sessionDurationMin) * 100),
      0,
      100
    ),
    status: isCompleted ? "complete" : isRunning ? "steady" : "ready",
    urgency: isCompleted ? "complete" : isRunning ? "steady" : "ready",
    watchTitle: isRunning ? "Calculating" : "Ready",
    watchMessage: isRunning ? "PLAN\nLOAD" : "READY",
    watchDetail: "Python fueling core wordt geladen."
  };
}

function normalizeBodyFatFraction(value: number): number {
  return value <= 1 ? value : value / 100;
}

function findCurrentTimelinePoint(
  timeline: FuelingCoreTimelinePoint[],
  elapsedMinute: number
) {
  const targetMinute = Math.max(1, elapsedMinute);
  return (
    [...timeline].reverse().find((point) => point.minute <= targetMinute) ??
    timeline[0]
  );
}

function sumTimelineEnergy(
  timeline: FuelingCoreTimelinePoint[],
  selector: (point: FuelingCoreTimelinePoint) => number
): number {
  return timeline.reduce((total, point) => total + selector(point) / KJ_PER_KCAL, 0);
}

function averageTimelineValue(
  timeline: FuelingCoreTimelinePoint[],
  selector: (point: FuelingCoreTimelinePoint) => number
): number {
  if (timeline.length === 0) {
    return 0;
  }

  return timeline.reduce((total, point) => total + selector(point), 0) / timeline.length;
}

function resolveFuelingUrgency(
  isCompleted: boolean,
  isRunning: boolean,
  carbPhase: ReminderPhase
): WatchUrgency {
  if (isCompleted) {
    return "complete";
  }

  if (!isRunning) {
    return "ready";
  }

  if (carbPhase === "due") {
    return "critical";
  }

  if (carbPhase === "warning") {
    return "warning";
  }

  return "steady";
}

function calculateHrIntensityFraction(input: CoachInput, hrBpm: number): number {
  return clamp(
    (hrBpm - input.restingHrBpm) / Math.max(1, input.maxHrBpm - input.restingHrBpm),
    0,
    1
  );
}

function calculateEngineGapPct(keytelKjMin: number, minettiKjMin: number): number {
  if (keytelKjMin <= 0) {
    return 0;
  }

  return roundTo(((minettiKjMin - keytelKjMin) / keytelKjMin) * 100, 1);
}

function resolveEffortLabel(
  intensity: number
): "Recovery" | "Aerobic" | "Tempo" | "High" {
  if (intensity < 0.45) {
    return "Recovery";
  }
  if (intensity < 0.65) {
    return "Aerobic";
  }
  if (intensity < 0.8) {
    return "Tempo";
  }
  return "High";
}

function resolveZoneLabel(intensity: number): "Z1" | "Z2" | "Z3" | "Z4" {
  if (intensity < 0.45) {
    return "Z1";
  }
  if (intensity < 0.65) {
    return "Z2";
  }
  if (intensity < 0.8) {
    return "Z3";
  }
  return "Z4";
}

function sumIntakeByType(intakeEvents: IntakeEvent[], type: ReminderType): number {
  return intakeEvents
    .filter((event) => event.type === type)
    .reduce((total, event) => total + event.amount, 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function roundToOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
