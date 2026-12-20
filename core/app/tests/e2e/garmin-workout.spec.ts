import { test, expect } from "@playwright/test";
import { Decoder, Stream } from "@garmin/fitsdk";
import { readFile } from "node:fs/promises";

test("downloads a decodable Garmin workout for the chosen duration on mobile", async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Open livecoach"})).toBeEnabled({timeout:20000});
  await page.getByRole("button",{name:"90 min",exact:true}).click();
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  await page.getByRole("button",{name:"Garmin",exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  await page.getByRole("button",{name:"Andere opties"}).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download Garmin-training (.fit)"}).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("FuelPlan-90m.fit");
  const decoder = new Decoder(Stream.fromBuffer(await readFile(await file.path())));
  expect(decoder.checkIntegrity()).toBe(true);
  const {messages,errors} = decoder.read();
  expect(errors).toEqual([]);
  expect(messages.fileIdMesgs?.[0].type).toBe("workout");
  expect(messages.workoutStepMesgs?.map(step => step.durationTime)).toEqual([3600,1800]);
  expect(messages.workoutStepMesgs?.[1].wktStepName).toBe("Plancheck 30 g");
  await page.getByRole("group",{name:"Sport op Garmin"}).getByRole("button",{name:"Fietsen"}).click();
  await page.getByText("Eerst een test van 2 minuten", {exact:true}).click();
  const testDownload = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download Garmin-test (.fit)"}).click();
  const rehearsal = await testDownload;
  expect(rehearsal.suggestedFilename()).toBe("FuelPlan-TEST-Fietsen.fit");
  const check = new Decoder(Stream.fromBuffer(await readFile(await rehearsal.path()))).read();
  expect(check.errors).toEqual([]);
  expect(check.messages.workoutMesgs?.[0]).toMatchObject({sport:"cycling",wktName:"FuelPlan TEST"});
  expect(check.messages.workoutStepMesgs?.map(step => step.durationTime)).toEqual([60,60]);
  await page.getByRole("button",{name:"COROS"}).click();
  await expect(page.getByRole("button",{name:"Download Garmin-training (.fit)"})).toHaveCount(0);
});

test("uses one combined Garmin step for food and fluid and emits the same Connect IQ code", async ({page}) => {
  await page.setViewportSize({width:320,height:780});
  await page.goto("/");
  await page.getByRole("button",{name:"120 min",exact:true}).click();
  await page.getByLabel("Drinkmomenten", {exact:true}).selectOption("20");
  await page.getByLabel("Per drinkmoment", {exact:true}).selectOption("150");
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  await page.getByRole("button",{name:"Garmin",exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  const panel = page.getByRole("region", {name:"Garmin instellen"});
  await panel.getByText("5 seintjes · eerste na 20 min", {exact:true}).click();
  await expect(panel.getByRole("list",{name:"Alle Garmin-momenten"}).getByRole("listitem")).toHaveCount(5);
  await expect(panel.getByRole("button", {name:"Gegevensveld"})).toHaveAttribute("aria-pressed","true");
  await expect(panel.getByLabel("Plancode Garmin")).toHaveText("12022239");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await panel.getByRole("button",{name:"Andere opties"}).click();
  const downloaded = page.waitForEvent("download");
  await panel.getByRole("button",{name:"Download Garmin-training (.fit)"}).click();
  const file = await downloaded;
  const {messages,errors} = new Decoder(Stream.fromBuffer(await readFile(await file.path()))).read();
  expect(errors).toEqual([]);
  expect(messages.workoutStepMesgs?.map(s => s.durationTime)).toEqual(Array(6).fill(1200));
  expect(messages.workoutStepMesgs?.map(s => s.wktStepName)).toEqual([
    "Lopen", "150 ml?", "150 ml?", "30 g + 150 ml?", "150 ml?", "150 ml?"
  ]);
});
