import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Apple exports stay local and the native iPhone link requires opt-in", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
      segmentDurationMin:120, plannedCarbsPerHour:60, drinkInterval:20, drinkMl:150
    }));
    localStorage.setItem("fuelplan.watchChoice.v1", "Apple Watch");
    Object.defineProperty(navigator, "canShare", { value: () => false });
  });
  await page.goto("/#log");
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  await expect(page.locator("a[href^='fuelplanworkout:']")).toHaveCount(0);
  await page.getByText("Plan vaste tijden in Apple Agenda", {exact:true}).click();
  const testFile = page.waitForEvent("download");
  await page.getByRole("button", {name:"Agendatest over 5 min (.ics)"}).click();
  const reminder = await readFile(await (await testFile).path(), "utf8");
  expect(reminder.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  expect(reminder).not.toContain("koolhydraten");

  const input = page.getByLabel("Start van de training · lokale tijd");
  await input.fill("2000-01-01T10:00");
  const download = page.getByRole("button", {name:"Bewaar agendaplan (.ics)"});
  await download.click();
  await expect(page.getByText("Kies een geldige start in de toekomst.")).toBeVisible();
  await input.fill("2040-01-01T10:00");
  const planFile = page.waitForEvent("download");
  await download.click();
  const plan = await readFile(await (await planFile).path(), "utf8");
  expect(plan.match(/BEGIN:VALARM/g)).toHaveLength(7);
  expect(plan).toContain("SUMMARY:FuelPlan · 30 g koolhydraten · 150 ml bij dorst");
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")
  ))).toEqual([null, null, null]);

  await page.goto("/?workoutkit=1#log");
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  const open = page.getByRole("link", {name:"Open met FuelPlan Work-out"});
  await expect(open).toHaveAttribute("href", "fuelplanworkout://v1/run/120/30/20/150");
  await page.getByRole("group",{name:"Sport op Apple Watch"}).getByRole("button",{name:"Fietsen"}).click();
  await expect(open).toHaveAttribute("href", "fuelplanworkout://v1/bike/120/30/20/150");
});
