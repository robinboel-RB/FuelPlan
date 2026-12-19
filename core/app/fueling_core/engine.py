"""Minute-by-minute estimate for running, adapted from Energy_calculator.xlsx.

Minetti et al. (2002, PMID 12183501) estimate net running cost from grade.
Keytel et al. (2005, PMID 15966347, tables III and V) provide an independent
heart-rate comparison for submaximal exercise. The models are never added or
maximised together. Terrain, fatigue, heat, HR-to-RER and storage factors are
workbook assumptions, not measured physiology or recommendations for intake.
"""

from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from typing import Any


MINUTES_PER_DAY = 1440.0
MAX_SESSION_MINUTES = 4320
KJ_PER_KCAL = 4.184
RESTING_RER_KCAL_PER_LITER_O2 = 4.82

MALE = 1
FEMALE = 0

CARB_ENERGY_KJ_PER_G = 17.6
FAT_ENERGY_KJ_PER_G = 39.4
DEFAULT_CARB_TRIGGER_SIZE_G = 30.0
LEVEL_CARB_STORAGE_FACTORS = {1: 12.0, 2: 15.0, 3: 18.0, 4: 23.0}


@dataclass(frozen=True)
class UserStaticInputs:
    gender: int  # 1 = male, 0 = female
    age: int
    weight_kg: float
    height_m: float
    resting_hr: float
    max_hr: float
    body_fat_pct: float | None  # fraction, e.g. 0.12
    vo2max: float | None  # ml/kg/min
    running_level: int  # 1, 2, 3, 4


@dataclass(frozen=True)
class SessionPoint:
    minute: int
    temperature_c: float
    heart_rate: float
    pace_min_per_km: float
    slope: float  # signed grade as a fraction, e.g. -0.05 for a 5% descent
    terrain_index: float
    cumulative_ascent_m: float
    cumulative_descent_m: float
    carbs_eaten_g: float = 0.0  # log only, absorption is unknown


@dataclass(frozen=True)
class FuelingResultPoint:
    minute: int
    hr_adjusted: float
    speed_m_per_min: float
    economy_decay: float
    minetti_base: float
    fuel_factor: float
    keytel_kj_min: float  # gross
    minetti_kj_min: float  # active
    keytel_corrected_kj_min: float  # active
    dominant_energy_kj_min: float  # legacy name for the selected active estimate
    rer: float
    carbs_g_per_min: float
    cumulative_carbs_g: float
    carb_reservoir_g: float | None
    carb_reservoir_with_eating_g: float | None
    cumulative_kcal: float  # active
    fat_g_per_min: float
    cumulative_fat_g: float


def calculate_lean_body_mass(inputs: UserStaticInputs) -> float | None:
    if inputs.body_fat_pct is None:
        return None
    return inputs.weight_kg * (1.0 - inputs.body_fat_pct)


def calculate_bmr_base_mifflin(inputs: UserStaticInputs) -> float:
    """Mifflin-St Jeor resting estimate, kcal/day."""
    offset = 5.0 if inputs.gender == MALE else -161.0
    return 10 * inputs.weight_kg + 6.25 * inputs.height_m * 100 - 5 * inputs.age + offset


def calculate_hr_adjusted(point: SessionPoint) -> float:
    """Excel N heat heuristic in bpm. Only used for the Keytel comparison."""
    return point.heart_rate * (1.0 - 0.0015 * max(0.0, point.temperature_c - 24.0))


def calculate_economy_decay(point: SessionPoint) -> float:
    """Excel P load multiplier with continuous elapsed hours, including after day 1."""
    hours = point.minute / 60.0
    time_tax = min(0.10, 0.005 * min(hours, 12) + 0.0025 * max(0.0, hours - 12))
    vertical_tax = (0.01 * point.cumulative_ascent_m + 0.02 * point.cumulative_descent_m) / 300
    return 1.0 + min(0.25, time_tax + vertical_tax)


def calculate_minetti_base(point: SessionPoint, economy_decay: float) -> float:
    """Running cost in J/kg/m. The flat intercept is not resting VO2 in ml/kg/min."""
    grade = point.slope
    cost = (
        155.4 * grade**5
        - 30.4 * grade**4
        - 43.3 * grade**3
        + 46.3 * grade**2
        + 19.5 * grade
        + 3.6
    )
    return cost * point.terrain_index * economy_decay


def calculate_rer_base(inputs: UserStaticInputs, heart_rate: float) -> float:
    """Indicative fuel mix from HR reserve, not a gas exchange measurement."""
    reserve = (heart_rate - inputs.resting_hr) / (inputs.max_hr - inputs.resting_hr)
    return 0.7 + 0.3 * min(1.0, max(0.0, reserve))


def calculate_keytel(inputs: UserStaticInputs, hr_adjusted: float) -> float:
    """Gross kJ/min. Use the published no-fitness fit when VO2max is unknown."""
    hr, kg, age, vo2 = hr_adjusted, inputs.weight_kg, inputs.age, inputs.vo2max
    if vo2 is None:
        if inputs.gender == MALE:
            return -55.0969 + 0.6309 * hr + 0.1988 * kg + 0.2017 * age
        return -20.4022 + 0.4472 * hr - 0.1263 * kg + 0.0740 * age
    if inputs.gender == MALE:
        return -95.7735 + 0.6344 * hr + 0.3942 * kg + 0.2713 * age + 0.4044 * vo2
    return -59.3954 + 0.4498 * hr + 0.1032 * kg + 0.2735 * age + 0.3802 * vo2


def calculate_substrates(active_kj: float, rer: float) -> tuple[float, float]:
    """Excel Calculator C62/C63. Complementary shares conserve active energy."""
    carb_share = min(1.0, max(0.0, (rer - 0.707) / 0.293))
    return (
        active_kj * carb_share / CARB_ENERGY_KJ_PER_G,
        active_kj * (1.0 - carb_share) / FAT_ENERGY_KJ_PER_G,
    )


def calculate_fueling_plan(
    user_inputs: UserStaticInputs,
    session_points: list[SessionPoint],
    carb_trigger_size_g: float = DEFAULT_CARB_TRIGGER_SIZE_G,
) -> dict[str, Any]:
    """Sum one point per active minute. Burn crossings are analytical markers only."""
    validate_user_inputs(user_inputs)
    if not 1 <= len(session_points) <= MAX_SESSION_MINUTES:
        raise ValueError("session_points must cover 1 to 4320 consecutive minutes")
    if not isfinite(carb_trigger_size_g) or carb_trigger_size_g <= 0:
        raise ValueError("carb_trigger_size_g must be positive and finite")

    lean_kg = calculate_lean_body_mass(user_inputs)
    mifflin = calculate_bmr_base_mifflin(user_inputs)
    resting_day = mifflin if lean_kg is None else 370.0 + 21.6 * lean_kg  # Katch-McArdle
    resting_min = resting_day / MINUTES_PER_DAY
    storage = None
    if lean_kg is not None:
        # Legacy Excel C29 budget. It is not a measurement of starting glycogen.
        storage = lean_kg * 0.55 * LEVEL_CARB_STORAGE_FACTORS[user_inputs.running_level]
    derived = {
        "lean_body_mass_kg": lean_kg,
        "bmr_active": resting_day,
        "bmr_base": mifflin,
        "carb_storage_g": storage,
        "composition_gap": 0.0,  # retained for clients, not applied to Keytel
        "personal_1_met": resting_min / RESTING_RER_KCAL_PER_LITER_O2 * 1000 / user_inputs.weight_kg,
    }

    timeline: list[FuelingResultPoint] = []
    time_for_carbs: list[int] = []
    total_kcal = total_carbs = total_fat = 0.0
    for minute, point in enumerate(session_points, start=1):
        validate_session_point(point, minute)
        speed = 1000.0 / point.pace_min_per_km
        decay = calculate_economy_decay(point)
        cost = calculate_minetti_base(point, decay)
        active_kj = speed * cost * user_inputs.weight_kg / 1000.0
        hr_adjusted = calculate_hr_adjusted(point)
        keytel = max(0.0, calculate_keytel(user_inputs, hr_adjusted))
        keytel_active = max(0.0, keytel - resting_min * KJ_PER_KCAL)
        rer = calculate_rer_base(user_inputs, point.heart_rate)
        carbs, fat = calculate_substrates(active_kj, rer)

        # A minute may cross more than one threshold, but gets at most one marker.
        if (total_carbs + carbs) // carb_trigger_size_g > total_carbs // carb_trigger_size_g:
            time_for_carbs.append(minute)
        total_carbs += carbs
        total_fat += fat
        total_kcal += active_kj / KJ_PER_KCAL
        # The model does not know how much food was absorbed or stored.
        remaining = None if storage is None else max(0.0, storage - total_carbs)
        timeline.append(
            FuelingResultPoint(
                minute=minute,
                hr_adjusted=hr_adjusted,
                speed_m_per_min=speed,
                economy_decay=decay,
                minetti_base=cost,
                fuel_factor=1.0,  # neutral legacy field
                keytel_kj_min=keytel,
                minetti_kj_min=active_kj,
                keytel_corrected_kj_min=keytel_active,
                dominant_energy_kj_min=active_kj,
                rer=rer,
                carbs_g_per_min=carbs,
                cumulative_carbs_g=total_carbs,
                carb_reservoir_g=remaining,
                carb_reservoir_with_eating_g=remaining,
                cumulative_kcal=total_kcal,
                fat_g_per_min=fat,
                cumulative_fat_g=total_fat,
            )
        )

    resting_kcal = resting_min * len(session_points)
    return {
        "derived": derived,
        "timeline": timeline,
        "time_for_carbs": time_for_carbs,
        "total_carbs_burned_g": total_carbs,
        "total_fat_burned_g": total_fat,
        "total_kcal": total_kcal,
        "resting_kcal": resting_kcal,
        "gross_kcal": total_kcal + resting_kcal,
    }


def validate_user_inputs(inputs: UserStaticInputs) -> None:
    """Keep the CLI and direct HTTP endpoint within the app's input ranges."""
    if inputs.gender not in (FEMALE, MALE):
        raise ValueError("gender must be 1 for male or 0 for female")
    if not 16 <= inputs.age <= 90:
        raise ValueError("age must be between 16 and 90")
    if not 35 <= inputs.weight_kg <= 220 or not 1.2 <= inputs.height_m <= 2.3:
        raise ValueError("weight_kg or height_m outside the supported range")
    if not 30 <= inputs.resting_hr <= 120 or not 90 <= inputs.max_hr <= 240:
        raise ValueError("resting_hr or max_hr outside the supported range")
    if inputs.max_hr <= inputs.resting_hr:
        raise ValueError("max_hr must be greater than resting_hr")
    if inputs.body_fat_pct is not None and not 0 <= inputs.body_fat_pct <= 0.6:
        raise ValueError("body_fat_pct must be a fraction between 0 and 0.6 or null")
    if inputs.vo2max is not None and not 20 <= inputs.vo2max <= 90:
        raise ValueError("vo2max must be between 20 and 90 or null")
    if inputs.running_level not in LEVEL_CARB_STORAGE_FACTORS:
        raise ValueError("running_level must be 1, 2, 3 or 4")


def validate_session_point(point: SessionPoint, minute: int) -> None:
    if point.minute != minute:
        raise ValueError(f"expected a consecutive point at minute {minute}")
    if not -25 <= point.temperature_c <= 55 or not 40 <= point.heart_rate <= 240:
        raise ValueError(f"invalid temperature_c or heart_rate at minute {minute}")
    if not 1000 / 700 <= point.pace_min_per_km <= 1000:
        raise ValueError(f"invalid pace_min_per_km at minute {minute}")
    if not -0.45 <= point.slope <= 0.45 or not 1 <= point.terrain_index <= 1.6:
        raise ValueError(f"invalid signed slope or terrain_index at minute {minute}")
    for value in (point.cumulative_ascent_m, point.cumulative_descent_m, point.carbs_eaten_g):
        if not isfinite(value) or value < 0:
            raise ValueError(f"expected finite nonnegative ascent, descent and intake at minute {minute}")
