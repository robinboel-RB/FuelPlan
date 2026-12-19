import { CARB_DOSE_G, describeMoment, drinkSettings, plannedMoments, type PlanMoment } from "@/engine/nutrition";
import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import type {
  FuelingCoreInput,
  FuelingCoreResult,
  FuelingCoreTimelinePoint,
  FuelingCoreTrigger
} from "@/types/fuelingCore";

const PYTHON_TIMEOUT_MS = 10_000;
const FUELING_CORE_SERVICE_PATH = "/api/fueling_core";

export function parseFuelingCoreInput(
  value: unknown
): { ok: true; value: FuelingCoreInput } | { ok: false; error: string } {
  if (!value || typeof value !== "object") {
    return { ok: false, error: "Request body must be an object" };
  }

  const candidate = value as Partial<FuelingCoreInput>;

  if (!candidate.user || typeof candidate.user !== "object") {
    return { ok: false, error: "user is required" };
  }

  if (!Array.isArray(candidate.sessionPoints) || candidate.sessionPoints.length === 0) {
    return { ok: false, error: "sessionPoints must be a non-empty array" };
  }

  if (candidate.sessionPoints.length > 4320 ||
      (candidate.plannedCarbsPerHour != null && ![0, 30, 60].includes(candidate.plannedCarbsPerHour))) {
    return { ok: false, error: "Ongeldige sessieduur of hoeveelheid koolhydraten." };
  }

  // Reject invalid wire values. Age policy is applied when constructing the plan.
  const drinks = drinkSettings(candidate);
  if ((candidate.drinkInterval !== undefined && candidate.drinkInterval !== drinks.drinkInterval) ||
      (candidate.drinkMl !== undefined && candidate.drinkMl !== drinks.drinkMl)) {
    return { ok: false, error: "Controleer je drinkinterval en de hoeveelheid per melding." };
  }

  const requiredUserFields: Array<keyof FuelingCoreInput["user"]> = [
    "gender",
    "age",
    "weightKg",
    "heightM",
    "restingHr",
    "maxHr",
    "bodyFatPct",
    "vo2max",
    "runningLevel"
  ];

  for (const field of requiredUserFields) {
    if ((field === "bodyFatPct" || field === "vo2max") && candidate.user[field] === null) continue;
    if (!isFiniteNumber(candidate.user[field])) {
      return { ok: false, error: `user.${field} must be a finite number` };
    }
  }

  if (candidate.user.gender !== 0 && candidate.user.gender !== 1) {
    return { ok: false, error: "user.gender must be 1 or 0" };
  }

  const user = candidate.user;
  if (user.weightKg < 35 || user.weightKg > 220 || user.heightM < 1.2 || user.heightM > 2.3 ||
      user.age < 16 || user.age > 90 || ![1, 2, 3, 4].includes(user.runningLevel) ||
      user.restingHr < 30 || user.restingHr > 120 || user.maxHr < 90 || user.maxHr > 240 ||
      user.maxHr <= user.restingHr ||
      (user.bodyFatPct !== null && (user.bodyFatPct < 0 || user.bodyFatPct > 0.6)) ||
      (user.vo2max !== null && (user.vo2max < 20 || user.vo2max > 90)) || !Number.isInteger(user.age)) {
    return { ok: false, error: "Controleer je lichaamsgegevens, leeftijd, hartslag en loopniveau." };
  }

  const requiredPointFields: Array<keyof FuelingCoreInput["sessionPoints"][number]> = [
    "minute",
    "temperatureC",
    "heartRate",
    "paceMinPerKm",
    "slope",
    "terrainIndex",
    "cumulativeAscentM",
    "cumulativeDescentM"
  ];

  for (const [index, point] of candidate.sessionPoints.entries()) {
    if (!point || typeof point !== "object") {
      return { ok: false, error: `sessionPoints[${index}] must be an object` };
    }

    for (const field of requiredPointFields) {
      if (!isFiniteNumber(point[field])) {
        return {
          ok: false,
          error: `sessionPoints[${index}].${field} must be a finite number`
        };
      }
    }

    if (point.minute !== index + 1 || point.paceMinPerKm < 1000 / 700 || point.paceMinPerKm > 1000 ||
        point.temperatureC < -25 || point.temperatureC > 55 || point.heartRate < 40 || point.heartRate > 240 ||
        Math.abs(point.slope) > 0.45 || point.terrainIndex < 1 || point.terrainIndex > 1.6 ||
        point.cumulativeAscentM < 0 || point.cumulativeDescentM < 0) {
      return { ok: false, error: `Controleer het meetpunt voor minuut ${index + 1} en de eenheden.` };
    }

    if (
      point.carbsEatenG !== undefined &&
      (!isFiniteNumber(point.carbsEatenG) || point.carbsEatenG < 0)
    ) {
      return {
        ok: false,
        error: `sessionPoints[${index}].carbsEatenG must be a non-negative finite number`
      };
    }
  }

  if (
    candidate.carbTriggerSizeG !== undefined &&
    (!isFiniteNumber(candidate.carbTriggerSizeG) || candidate.carbTriggerSizeG <= 0)
  ) {
    return { ok: false, error: "carbTriggerSizeG must be > 0" };
  }

  return { ok: true, value: candidate as FuelingCoreInput };
}

export function buildPythonPayload(input: FuelingCoreInput) {
  return {
    user: {
      gender: input.user.gender,
      age: input.user.age,
      weight_kg: input.user.weightKg,
      height_m: input.user.heightM,
      resting_hr: input.user.restingHr,
      max_hr: input.user.maxHr,
      body_fat_pct: input.user.bodyFatPct,
      vo2max: input.user.vo2max,
      running_level: input.user.runningLevel
    },
    session_points: input.sessionPoints.map((point) => ({
      minute: point.minute,
      temperature_c: point.temperatureC,
      heart_rate: point.heartRate,
      pace_min_per_km: point.paceMinPerKm,
      slope: point.slope,
      terrain_index: point.terrainIndex,
      cumulative_ascent_m: point.cumulativeAscentM,
      cumulative_descent_m: point.cumulativeDescentM,
      carbs_eaten_g: point.carbsEatenG ?? 0
    })),
    carb_trigger_size_g: input.carbTriggerSizeG ?? CARB_DOSE_G
  };
}

export function normalizeFuelingCoreResult(raw: unknown, input?: FuelingCoreInput): FuelingCoreResult {
  const result = raw as {
    derived: Record<string, number>;
    timeline: Array<Record<string, number>>;
    time_for_carbs: number[];
    total_carbs_burned_g: number;
    total_kcal: number;
    gross_kcal?: number;
    resting_kcal?: number;
    total_fat_burned_g?: number;
  };

  const timeline = result.timeline.map((point) => ({
    minute: point.minute,
    hrAdjusted: point.hr_adjusted,
    speedMPerMin: point.speed_m_per_min,
    economyDecay: point.economy_decay,
    minettiBase: point.minetti_base,
    fuelFactor: point.fuel_factor,
    keytelKjMin: point.keytel_kj_min,
    minettiKjMin: point.minetti_kj_min,
    keytelCorrectedKjMin: point.keytel_corrected_kj_min,
    dominantEnergyKjMin: point.dominant_energy_kj_min,
    rer: point.rer,
    carbsGPerMin: point.carbs_g_per_min,
    cumulativeCarbsG: point.cumulative_carbs_g,
    carbReservoirG: point.carb_reservoir_g,
    carbReservoirWithEatingG: point.carb_reservoir_with_eating_g,
    cumulativeKcal: point.cumulative_kcal
  })) satisfies FuelingCoreTimelinePoint[];

  // Public calculations always include input and never suggest eating based on
  // a raw energy threshold. Only the legacy raw-result decoder has no input.
  const moments = input
    ? plannedMoments(input.sessionPoints.length, input.user.age, input.plannedCarbsPerHour, input)
    : result.time_for_carbs.map(minute => ({ minute, carbDoseG: CARB_DOSE_G, drink: false, drinkMl: 0 }));
  const timeForCarbs = moments.filter(m => m.carbDoseG > 0).map(m => m.minute);

  return {
    derived: {
      leanBodyMassKg: result.derived.lean_body_mass_kg,
      bmrActive: result.derived.bmr_active,
      bmrBase: result.derived.bmr_base,
      carbStorageG: result.derived.carb_storage_g,
      compositionGap: result.derived.composition_gap,
      personal1Met: result.derived.personal_1_met
    },
    timeline,
    timeForCarbs,
    triggers: buildTriggers(moments, timeline),
    totalCarbsBurnedG: result.total_carbs_burned_g,
    grossKcal: result.gross_kcal,
    restingKcal: result.resting_kcal,
    totalFatBurnedG: result.total_fat_burned_g,
    totalKcal: result.total_kcal
  };
}

export async function runFuelingCore(
  input: FuelingCoreInput,
  request?: Request
): Promise<FuelingCoreResult> {
  const serviceUrl = resolveFuelingCoreServiceUrl(request);
  if (serviceUrl) {
    return runFuelingCoreService(input, serviceUrl, request);
  }

  const pythonBinary = resolvePythonBinary();
  const engineDir = resolveEngineDir();
  const cliPath = path.join(engineDir, "fueling_core_cli.py");
  const payload = JSON.stringify(buildPythonPayload(input));

  const rawResult = await new Promise<string>((resolve, reject) => {
    const child = spawn(pythonBinary, [cliPath], {
      cwd: engineDir,
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    const timeoutId = setTimeout(() => {
      child.kill();
      reject(new Error("Python fueling engine timed out"));
    }, PYTHON_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (error) => {
      clearTimeout(timeoutId);
      reject(error);
    });

    child.on("close", (code) => {
      clearTimeout(timeoutId);

      if (code !== 0) {
        const detail = stderr.trim() || `Python exited with code ${code}`;
        reject(new Error(detail));
        return;
      }

      resolve(stdout.trim());
    });

    child.stdin.on("error", () => {
      clearTimeout(timeoutId);
      reject(new Error("Could not write to Python engine"));
    });
    child.stdin.end(payload);
  });

  return normalizeFuelingCoreResult(JSON.parse(rawResult), input);
}

async function runFuelingCoreService(
  input: FuelingCoreInput,
  serviceUrl: string,
  request?: Request
): Promise<FuelingCoreResult> {
  const response = await fetch(serviceUrl, {
    method: "POST",
    headers: buildServiceHeaders(serviceUrl, request),
    redirect: "manual",
    signal: AbortSignal.timeout(PYTHON_TIMEOUT_MS),
    body: JSON.stringify(buildPythonPayload(input)),
    cache: "no-store"
  });
  // A protected deployment can return an HTML login page. Never forward
  // upstream bodies, stack traces, or redirect locations to the browser.
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`Fueling service unavailable (HTTP ${response.status})`);
  }
  const payload = await response.json();
  if (payload?.ok === false || !payload?.result) {
    throw new Error("Fueling core service returned no result");
  }
  return normalizeFuelingCoreResult(payload.result, input);
}

function deploymentHost(request?: Request) {
  const host = request?.headers.get("host") ?? (request && new URL(request.url).host);
  const aliases = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
  ];
  return host && aliases.includes(host) ? host : process.env.VERCEL_URL;
}

function resolveFuelingCoreServiceUrl(request?: Request) {
  if (process.env.FUELPLAN_FUELING_CORE_URL && process.env.VERCEL_ENV !== "preview") {
    return process.env.FUELPLAN_FUELING_CORE_URL;
  }
  if (process.env.VERCEL) {
    const host = deploymentHost(request);
    if (!host) throw new Error("Missing Vercel deployment URL");
    return `https://${host}${FUELING_CORE_SERVICE_PATH}`;
  }
  if (process.env.FUELPLAN_FORCE_PYTHON_SERVICE === "1" && request) {
    return new URL(FUELING_CORE_SERVICE_PATH, request.url).href;
  }
  return null;
}

function buildServiceHeaders(serviceUrl: string, request?: Request): HeadersInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Only pass the deployment session to our own Vercel Python function.
  // Custom service endpoints never receive browser credentials.
  if (request && process.env.VERCEL &&
      (!process.env.FUELPLAN_FUELING_CORE_URL || process.env.VERCEL_ENV === "preview") &&
      new URL(serviceUrl).host === (request.headers.get("host") ?? new URL(request.url).host)) {
    const cookie = request.headers.get("cookie")?.split(/;\s*/).find(c => c.startsWith("_vercel_jwt="));
    if (cookie) headers.cookie = cookie;
  }
  return headers;
}

function resolvePythonBinary() {
  if (process.env.FUELPLAN_PYTHON_BIN) {
    return process.env.FUELPLAN_PYTHON_BIN;
  }

  return process.platform === "win32" ? "python" : "python3";
}

function resolveEngineDir() {
  const candidates = [
    path.resolve(process.cwd()),
    path.resolve(process.cwd(), "core", "app"),
    path.resolve(process.cwd(), "app")
  ];

  const engineDir = candidates.find((candidate) =>
    fs.existsSync(path.join(candidate, "fueling_core_cli.py"))
  );

  if (!engineDir) {
    throw new Error("Python fueling engine files were not found in the deployment bundle");
  }

  return engineDir;
}

function buildTriggers(
  moments: PlanMoment[],
  timeline: FuelingCoreTimelinePoint[]
): FuelingCoreTrigger[] {
  const points = new Map(timeline.map(point => [point.minute, point]));
  return moments.map(moment => {
    const point = points.get(moment.minute);
    return {
      ...describeMoment(moment),
      carbReservoirG: point?.carbReservoirWithEatingG ?? 0,
      cumulativeCarbsG: point?.cumulativeCarbsG ?? 0
    };
  });
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
