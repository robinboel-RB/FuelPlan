import { it, expect } from "vitest";
import { nutrition } from "@/engine/nutrition";

it("keeps reminders off for short runs, minors, unsupported rates and invalid inputs", () => {
  for (const t of [-1, 0, 75, Infinity, NaN, 4321]) expect(nutrition(t, 30).schedule).toEqual([]);
  expect(nutrition(180, 17).interval).toBe(0);
  for (const r of [0, -30, 90, 160, NaN]) expect(nutrition(180, 28, r).rate).toBe(0);
});
it("spaces portions using active minutes, never on the finish line", () => {
  expect(nutrition(76, 18).schedule).toEqual([60]);
  expect(nutrition(150, 33).schedule).toEqual([60, 120]);
  expect(nutrition(151, 33).schedule).toEqual([30,60,90,120,150]);
  expect(nutrition(120, 45, 60).schedule).toEqual([30,60,90]);
  expect(nutrition(180, 45, 30).schedule).toEqual([60,120]);
});
