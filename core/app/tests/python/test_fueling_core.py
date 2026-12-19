from dataclasses import replace
import unittest

from fueling_core import SessionPoint, UserStaticInputs, calculate_fueling_plan
from fueling_core.engine import (
    calculate_economy_decay,
    calculate_minetti_base,
    calculate_substrates,
)


class FuelingCoreTests(unittest.TestCase):
    def setUp(self):
        # The two "Uurlijkse calc" profiles, with the original row 3 inputs.
        self.user = UserStaticInputs(1, 26, 70, 1.8, 53, 193, 0.12, 60, 1)
        self.upload_user = UserStaticInputs(1, 26, 73, 1.73, 38, 191, 0.11, 63, 1)
        self.sample = SessionPoint(1, 20, 140, 5.5, 0.0176875, 1.05, 0, 0)

    def points(self, count):
        return [replace(self.sample, minute=m) for m in range(1, count + 1)]

    def test_project_workbook_profile_one_hour(self):
        points = self.points(60)
        points[39] = replace(points[39], carbs_eaten_g=30)
        plan = calculate_fueling_plan(self.user, points)
        self.assertAlmostEqual(plan["derived"]["bmr_active"], 1700.56)
        self.assertAlmostEqual(plan["derived"]["lean_body_mass_kg"], 61.6)
        self.assertAlmostEqual(plan["derived"]["carb_storage_g"], 406.56)
        self.assertAlmostEqual(plan["total_kcal"], 760.65632159144)
        self.assertAlmostEqual(plan["resting_kcal"], 70.85666666667)
        self.assertAlmostEqual(plan["gross_kcal"], 831.51298825811)
        self.assertAlmostEqual(plan["total_carbs_burned_g"], 110.73667164079)
        self.assertAlmostEqual(plan["total_fat_burned_g"], 31.31016824012)
        self.assertEqual(plan["time_for_carbs"], [17, 33, 49])

    def test_upload_workbook_profile_one_hour(self):
        plan = calculate_fueling_plan(self.upload_user, self.points(60))
        self.assertAlmostEqual(plan["derived"]["bmr_active"], 1773.352)
        self.assertAlmostEqual(plan["derived"]["lean_body_mass_kg"], 64.97)
        self.assertAlmostEqual(plan["derived"]["carb_storage_g"], 428.802)
        # Expected values use the corrected model, not the legacy MAX or C30 gap.
        self.assertAlmostEqual(plan["timeline"][0].rer, 0.9)
        self.assertAlmostEqual(plan["timeline"][0].keytel_kj_min, 54.3501)
        self.assertAlmostEqual(plan["timeline"][0].keytel_corrected_kj_min, 49.1975272444)
        self.assertAlmostEqual(plan["total_kcal"], 793.25587823107)
        self.assertAlmostEqual(plan["resting_kcal"], 73.88966666667)
        self.assertAlmostEqual(plan["gross_kcal"], 867.14554489774)
        self.assertAlmostEqual(plan["total_carbs_burned_g"], 124.21727442254)
        self.assertAlmostEqual(plan["total_fat_burned_g"], 28.75021737772)
        self.assertEqual(plan["time_for_carbs"], [15, 30, 44, 58])

    def test_calculator_uses_energy_conserving_c62_c63_variant(self):
        # Both Calculator tabs have the same energy and RER. The alternate
        # C63 gives 2.649 g/min of fat alone, exceeding all available energy.
        energy = 50.039386623027816
        carbs, fat = calculate_substrates(energy, 0.8062857142857142)
        self.assertAlmostEqual(carbs, 0.9634262029332782)
        self.assertAlmostEqual(fat, 0.8396722195787342)
        self.assertAlmostEqual(carbs * 17.6 + fat * 39.4, energy)

    def test_signed_gradient_and_flat_cost_independent_of_personal_met(self):
        for grade, cost in [(-0.1, 2.151706), (0, 3.6), (0.1, 5.968214)]:
            p = replace(self.sample, slope=grade, terrain_index=1, pace_min_per_km=5)
            self.assertAlmostEqual(calculate_minetti_base(p, 1), cost)
            estimate = calculate_fueling_plan(self.user, [p])["timeline"][0]
            self.assertAlmostEqual(estimate.minetti_kj_min, cost * 14 * (1 + 0.005 / 60))
            unknown = replace(self.user, body_fat_pct=None)
            self.assertAlmostEqual(
                calculate_fueling_plan(unknown, [p])["timeline"][0].minetti_kj_min,
                estimate.minetti_kj_min,
            )

    def test_fatigue_is_continuous_across_12_and_24_hours_and_capped(self):
        for minute, expected in [
            (719, 1.06 - 0.005 / 60), (720, 1.06), (721, 1.06 + 0.0025 / 60),
            (1440, 1.09), (1441, 1.09 + 0.0025 / 60), (1680, 1.10), (4320, 1.10),
        ]:
            self.assertAlmostEqual(calculate_economy_decay(replace(self.sample, minute=minute)), expected)
        p = replace(self.sample, minute=60, cumulative_ascent_m=300, cumulative_descent_m=300)
        self.assertAlmostEqual(calculate_economy_decay(p), 1.035)
        self.assertEqual(calculate_economy_decay(replace(p, cumulative_ascent_m=9000)), 1.25)

    def test_keytel_uses_age_and_vo2_without_recalibration_at_rest(self):
        for gender, vo2, expected in [
            (1, 60, 51.9543), (0, 60, 40.7236),
            (1, None, 52.3893), (0, None, 35.2888),
        ]:
            user = replace(self.user, gender=gender, vo2max=vo2)
            result = calculate_fueling_plan(user, [self.sample])
            self.assertAlmostEqual(result["timeline"][0].keytel_kj_min, expected)
        older = replace(self.user, age=36, vo2max=50)
        self.assertAlmostEqual(
            calculate_fueling_plan(older, [self.sample])["timeline"][0].keytel_kj_min,
            51.9543 + 10 * 0.2713 - 10 * 0.4044,
        )

    def test_hot_weather_only_changes_independent_heart_rate_estimate(self):
        cool, hot = [
            calculate_fueling_plan(self.user, [replace(self.sample, temperature_c=temp)])["timeline"][0]
            for temp in (24, 34)
        ]
        self.assertEqual(cool.hr_adjusted, 140)
        self.assertAlmostEqual(hot.hr_adjusted, 137.9)
        self.assertAlmostEqual(cool.keytel_kj_min - hot.keytel_kj_min, 2.1 * 0.6344)
        self.assertEqual(cool.cumulative_kcal, hot.cumulative_kcal)
        self.assertEqual(cool.rer, hot.rer)
        self.assertEqual(hot.fuel_factor, 1)

    def test_keytel_never_overrides_running_cost_or_gives_negative_active_energy(self):
        for hr in (40, 200):
            p = replace(self.sample, heart_rate=hr)
            result = calculate_fueling_plan(self.user, [p])["timeline"][0]
            if hr == 200:
                self.assertGreater(result.keytel_corrected_kj_min, result.minetti_kj_min)
            else:
                self.assertEqual(result.keytel_corrected_kj_min, 0)
            self.assertEqual(result.dominant_energy_kj_min, result.minetti_kj_min)
            self.assertAlmostEqual(result.cumulative_kcal * 4.184, result.minetti_kj_min)

    def test_missing_body_composition_uses_mifflin_without_glycogen_claims(self):
        for gender, kcal in [(1, 1700), (0, 1534)]:
            user = replace(self.user, body_fat_pct=None, gender=gender)
            plan = calculate_fueling_plan(user, self.points(60))
            self.assertAlmostEqual(plan["resting_kcal"], kcal / 24)
            self.assertIsNone(plan["derived"]["lean_body_mass_kg"])
            self.assertIsNone(plan["derived"]["carb_storage_g"])
            self.assertIsNone(plan["timeline"][-1].carb_reservoir_g)
            self.assertIsNone(plan["timeline"][-1].carb_reservoir_with_eating_g)

    def test_food_log_cannot_raise_estimated_burn_or_replenish_storage_instantly(self):
        points = self.points(360)
        baseline = calculate_fueling_plan(self.user, points)
        points[0] = replace(points[0], carbs_eaten_g=120)
        self.assertEqual(calculate_fueling_plan(self.user, points), baseline)
        self.assertEqual(baseline["timeline"][-1].carb_reservoir_g, 0)
        self.assertGreater(baseline["timeline"][-1].carbs_g_per_min, 0)

    def test_mix_at_rest_and_above_max_and_integrated_energy_balance(self):
        points = [replace(p, heart_rate=hr) for p, hr in zip(self.points(4), (40, 53, 140, 240))]
        plan = calculate_fueling_plan(self.user, points)
        first, rest, _, last = plan["timeline"]
        self.assertEqual(first.rer, 0.7)
        self.assertEqual(rest.carbs_g_per_min, 0)
        self.assertEqual(last.rer, 1)
        self.assertEqual(last.fat_g_per_min, 0)
        for p in plan["timeline"]:
            self.assertAlmostEqual(17.6 * p.cumulative_carbs_g + 39.4 * p.cumulative_fat_g,
                                   p.cumulative_kcal * 4.184)
        self.assertAlmostEqual(plan["gross_kcal"], plan["total_kcal"] + plan["resting_kcal"])

    def test_multiple_analytical_crossings_in_one_minute_produce_only_one_marker(self):
        plan = calculate_fueling_plan(self.user, self.points(3), carb_trigger_size_g=0.25)
        self.assertEqual(plan["time_for_carbs"], [1, 2, 3])

    def test_invalid_inputs_cannot_produce_nonphysical_costs(self):
        for overrides in [
            {"minute": 2}, {"slope": 5}, {"slope": -0.46}, {"terrain_index": 0},
            {"pace_min_per_km": 0}, {"temperature_c": float("inf")}, {"carbs_eaten_g": -1},
            {"cumulative_ascent_m": -1}, {"cumulative_descent_m": -1}, {"heart_rate": float("nan")},
        ]:
            with self.subTest(overrides), self.assertRaises(ValueError):
                calculate_fueling_plan(self.user, [replace(self.sample, **overrides)])
        for overrides in [{"body_fat_pct": 12}, {"vo2max": 0}, {"resting_hr": 100, "max_hr": 100}]:
            with self.subTest(overrides), self.assertRaises(ValueError):
                calculate_fueling_plan(replace(self.user, **overrides), [self.sample])


if __name__ == "__main__":
    unittest.main()
