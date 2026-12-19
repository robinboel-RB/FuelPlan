export interface FuelingCoreUserInputs {
  gender: 1 | 0;
  age: number;
  weightKg: number;
  heightM: number;
  restingHr: number;
  maxHr: number;
  bodyFatPct: number | null;
  vo2max: number | null;
  runningLevel: number;
}

export interface FuelingCoreSessionPoint {
  minute: number;
  temperatureC: number;
  heartRate: number;
  paceMinPerKm: number;
  slope: number;
  terrainIndex: number;
  cumulativeAscentM: number;
  cumulativeDescentM: number;
  carbsEatenG?: number;
}

export interface FuelingCoreInput {
  user: FuelingCoreUserInputs;
  sessionPoints: FuelingCoreSessionPoint[];
  plannedCarbsPerHour?: number | null;
  drinkInterval?: number;
  drinkMl?: number;
  carbTriggerSizeG?: number;
}

export interface FuelingCoreDerived {
  leanBodyMassKg: number | null;
  bmrActive: number;
  bmrBase: number;
  carbStorageG: number | null;
  compositionGap: number;
  personal1Met: number;
}

export interface FuelingCoreTimelinePoint {
  minute: number;
  hrAdjusted: number;
  speedMPerMin: number;
  economyDecay: number;
  minettiBase: number;
  fuelFactor: number;
  keytelKjMin: number;
  minettiKjMin: number;
  keytelCorrectedKjMin: number;
  dominantEnergyKjMin: number;
  rer: number;
  carbsGPerMin: number;
  cumulativeCarbsG: number;
  carbReservoirG: number | null;
  carbReservoirWithEatingG: number | null;
  cumulativeKcal: number;
}

export interface FuelingCoreTrigger {
  minute: number;
  title: string;
  body: string;
  tag: string;
  carbDoseG: number;
  drink?: boolean;
  drinkMl?: number;
  carbReservoirG: number | null;
  cumulativeCarbsG: number;
}

export interface FuelingCoreResult {
  derived: FuelingCoreDerived;
  timeline: FuelingCoreTimelinePoint[];
  timeForCarbs: number[];
  triggers: FuelingCoreTrigger[];
  totalCarbsBurnedG: number;
  totalKcal: number;
  grossKcal?: number;
  restingKcal?: number;
  totalFatBurnedG?: number;
}
