import { expect, test } from "@playwright/test";

test("Galaxy Watch offers a plan only on request and saves a pasted result exactly once", async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
      segmentDurationMin:120, plannedCarbsPerHour:60, drinkInterval:20, drinkMl:150
    }));
    localStorage.setItem("fuelplan.watchChoice.v1","Galaxy Watch");
  });
  await page.goto("/?private=example#log");
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  await page.getByRole("button", {name:"Ik heb de twee testapps"}).click();
  await expect(page.getByRole("link", {name:"Open FuelPlan op Android"})).toHaveAttribute("href",
    "intent://plan/v2?duration=120&interval=30&drink=20&ml=150#Intent;scheme=fuelplan;package=be.fuelplan.watch;end");
  await page.getByText("Training van je horloge bewaren", {exact:true}).click();
  const field = page.getByLabel("Resultaatcode");
  const save = page.getByRole("button", {name:"Bewaar in Historiek"});
  const start = Date.now() - 9_000_000;
  await field.fill("FPW1:" + start + ":7200:120:30:20:150:60:8");
  await expect(save).toHaveCount(0);
  const valid = "FPW1:" + start + ":7200:120:30:20:150:60:2";
  await field.fill(valid);
  await expect(save).toBeVisible();
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")
  ))).toEqual([null, null, null]);
  await save.click();
  await expect(page.getByText("Training bewaard in Historiek.")).toBeVisible();
  await field.fill(valid);
  await save.click();
  await expect(page.getByText("Deze training staat al in Historiek.")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1") || "[]"))).toEqual([
    expect.objectContaining({id:"wear-" + start,carbs:60,drinks:2,waterMl:300,planned:90,plannedDrinks:5})
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
