import { it, expect } from "vitest";
import { applyAnswers, type Answer } from "@/state/notificationActions";
import { describeMoment } from "@/engine/nutrition";
import type { IntakeEvent } from "@/engine/fuelingEngine";

const planId = "mobile_" + "a".repeat(32);
const anchor = 1700000000000;
const at = anchor + 3600000;
const combo = describeMoment({ minute: 60, carbDoseG: 30, drink: true, drinkMl: 150 });
const answer: Answer = { tag: combo.tag, at, expiresAt: at + 120000, answer:"taken", planId };
const run = (rows: Answer[], previous: IntakeEvent[] = []) =>
  applyAnswers(previous, [combo], rows, planId, anchor, at + 7200000);

it("uses the saved doses for an explicit combined answer, once even after a restart", () => {
  const logged = run([answer, answer]);
  expect(logged).toMatchObject([{minute:60,type:"carbs",amount:30},{minute:60,type:"hydration",amount:150}]);
  expect(run([answer], logged)).toBe(logged);
  expect(run([answer], [{ ...logged[0], minute:61, amount:15 }]).map(e => e.amount)).toEqual([150, 15]);
});

it("discards expired, mismatched and premature actions and never treats skip as taken", () => {
  expect(run([{ ...answer, planId: planId + "b" }, { ...answer, tag: "fuelplan-drink-60" },
    { ...answer, at: at - 1000 }, { ...answer, at: answer.expiresAt }])).toEqual([]);
  expect(run([{ ...answer, answer:"skip" }, answer])).toMatchObject([{type:"skip", amount:0}]);
});
