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
  await page.getByRole("button",{name:"COROS"}).click();
  await expect(page.getByRole("button",{name:"Download Garmin-training (.fit)"})).toHaveCount(0);
});
