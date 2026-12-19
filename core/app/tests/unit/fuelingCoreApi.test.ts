import { POST } from "@/app/api/fueling/calculate/route";
import { DEFAULT_COACH_INPUT, buildFuelingCoreInput } from "@/engine/fuelingEngine";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildPythonPayload,
  normalizeFuelingCoreResult,
  parseFuelingCoreInput
} from "@/lib/fueling/coreApi";
import type { FuelingCoreInput } from "@/types/fuelingCore";

describe("fueling core API helpers", () => {
  it("validates input and maps camelCase fields to Python payload shape", () => {
    const input = createInput();
    const parsed = parseFuelingCoreInput(input);

    expect(parsed.ok).toBe(true);
    expect(buildPythonPayload(input)).toMatchObject({
      user: {
        weight_kg: 70,
        body_fat_pct: 0.12,
        running_level: 1
      },
      session_points: [
        {
          pace_min_per_km: 5.5,
          terrain_index: 1.05
        }
      ],
      carb_trigger_size_g: 30
    });
  });

  it("returns normalized result shape with carb triggers", () => {
    const result = normalizeFuelingCoreResult({
      derived: {
        lean_body_mass_kg: 61.6,
        bmr_active: 1700.56,
        bmr_base: 1700,
        carb_storage_g: 406.56,
        composition_gap: 8.24,
        personal_1_met: 3.5
      },
      timeline: [
        {
          minute: 16,
          hr_adjusted: 140,
          speed_m_per_min: 181.8,
          economy_decay: 1,
          minetti_base: 4,
          fuel_factor: 1,
          keytel_kj_min: 60,
          minetti_kj_min: 51,
          keytel_corrected_kj_min: 60,
          dominant_energy_kj_min: 60,
          rer: 0.88,
          carbs_g_per_min: 2,
          cumulative_carbs_g: 30.2,
          carb_reservoir_g: 376,
          carb_reservoir_with_eating_g: 376,
          cumulative_kcal: 200
        }
      ],
      time_for_carbs: [16],
      total_carbs_burned_g: 30.2,
      total_kcal: 200
    });

    expect(result.timeForCarbs).toEqual([16]);
    expect(result.triggers[0]).toMatchObject({
      minute: 16,
      body: "30 g koolhydraten. Haal niets in.",
      tag: "fuelplan-carb-16"
    });
  });
});

function createInput(): FuelingCoreInput {
  return {
    user: {
      gender: 1,
      age: 26,
      weightKg: 70,
      heightM: 1.8,
      restingHr: 53,
      maxHr: 193,
      bodyFatPct: 0.12,
      vo2max: 60,
      runningLevel: 1
    },
    sessionPoints: [
      {
        minute: 1,
        temperatureC: 20,
        heartRate: 140,
        paceMinPerKm: 5.5,
        slope: 0.0177,
        terrainIndex: 1.05,
        cumulativeAscentM: 0,
        cumulativeDescentM: 0
      }
    ]
  };
}

describe("phone calculation route", () => {
  beforeEach(() => {
    for (const name of ["VERCEL", "FUELPLAN_FUELING_CORE_URL", "FUELPLAN_FORCE_PYTHON_SERVICE", "FUELPLAN_PYTHON_BIN"]) {
      vi.stubEnv(name, undefined);
    }
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function calculate(input: FuelingCoreInput, host = "branch.vercel.app") {
    return POST(new Request(`https://${host}/api/fueling/calculate`, {
      method: "POST",
      headers: {
        host,
        "content-type": "application/json",
        cookie: "unrelated=hidden; _vercel_jwt=fixture",
        authorization: "Bearer fixture",
        "x-forwarded-host": "other.invalid"
      },
      body: JSON.stringify(input)
    }));
  }

  it("runs the real Python CLI with phone input and applies the intake policy", async () => {
    const input = buildFuelingCoreInput({ ...DEFAULT_COACH_INPUT, segmentDurationMin: 180 });
    const response = await calculate(input);
    expect(response.status).toBe(200);
    const { result } = await response.json();
    expect(result.timeline).toHaveLength(180);
    expect(result.totalKcal).toBeGreaterThan(0);
    expect(result.triggers.map((trigger: { minute: number }) => trigger.minute)).toEqual([30, 60, 90, 120, 150]);
    const minor = await calculate({ ...input, user: { ...input.user, age: 17 } });
    expect((await minor.json()).result.triggers).toEqual([]);
  });

  it("validates engine constraints before invoking a service", async () => {
    const input = createInput();
    input.user.maxHr = input.user.restingHr;
    expect((await calculate(input)).status).toBe(400);
    const other = createInput();
    other.sessionPoints[0].minute = 2;
    expect((await calculate(other)).status).toBe(400);
    other.sessionPoints[0].minute = 1;
    other.sessionPoints[0].paceMinPerKm = 0;
    expect((await calculate(other)).status).toBe(400);
  });

  it("uses deployment hosts only and keeps sign-in pages and credentials private", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_BRANCH_URL", "branch.vercel.app");
    vi.stubEnv("VERCEL_URL", "build.vercel.app");
    const fetcher = vi.fn(async (_url: string, _options: RequestInit) => new Response("<html>login-page-fixture</html>", { status: 401 }));
    vi.stubGlobal("fetch", fetcher);
    const diagnostics = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await calculate(createInput());
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("login-page-fixture");
    expect(JSON.stringify(diagnostics.mock.calls)).not.toContain("login-page-fixture");
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("https://branch.vercel.app/api/fueling_core");
    expect(options.redirect).toBe("manual");
    expect(options.headers).toEqual({ "Content-Type": "application/json", cookie: "_vercel_jwt=fixture" });
    await calculate(createInput(), "other.invalid");
    expect(fetcher.mock.calls[1][0]).toBe("https://build.vercel.app/api/fueling_core");
    expect(fetcher.mock.calls[1][1].headers).toEqual({ "Content-Type": "application/json" });
    vi.stubEnv("FUELPLAN_FUELING_CORE_URL", "https://service.invalid");
    await calculate(createInput());
    expect(fetcher.mock.calls[2][0]).toBe("https://service.invalid");
    expect(fetcher.mock.calls[2][1].headers).toEqual({ "Content-Type": "application/json" });
    vi.stubEnv("VERCEL_ENV", "preview");
    await calculate(createInput());
    expect(fetcher.mock.calls[3][0]).toBe("https://branch.vercel.app/api/fueling_core");
  });
});
