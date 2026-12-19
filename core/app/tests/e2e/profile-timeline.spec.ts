import { expect, test } from "@playwright/test";

test.use({ viewport:{ width: 360, height: 780 }, isMobile:true, hasTouch:true });

test("optional measurements stay local and only the selected sweat estimate is saved", async ({page}) => {
  await page.goto("/#settings");
  const rate = page.getByLabel("Gemeten zweetverlies (ml/u)");
  const effort = page.getByLabel("Intensiteit", { exact:true });
  const carbs = page.getByLabel("Getest per uur");
  await expect(rate).toHaveValue("");
  await expect(effort).toHaveValue("");
  await expect(carbs).toHaveValue("");
  await page.getByText("Geavanceerde instellingen").click();
  await expect(page.getByLabel("Vetpercentage (%)")).toHaveValue("");
  await expect(page.getByLabel("VO₂max (ml/kg/min)")).toHaveValue("");
  await effort.selectOption("hard");
  await carbs.selectOption("30");
  await page.getByText("Bereken je zweetverlies").click();
  await page.getByLabel("Gewicht vóór (kg)").fill("70,5");
  await page.getByLabel("Gewicht na (kg)").fill("70.1");
  await page.getByLabel("Gedronken (ml)").fill("650");
  await page.getByLabel("Urine (ml)").fill("150");
  const duration = page.getByLabel("Duur meting (min)");
  await duration.fill("0");
  await expect(page.getByRole("button", {name:"Neem de uitkomst over"})).toBeDisabled();
  await duration.fill("90");
  await page.getByRole("button", {name:"Neem 600 ml/u over"}).click();
  await expect(rate).toHaveValue("600");
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.profile.v1"))).toBeNull();
  await page.getByRole("button", {name:"Bewaar profiel"}).click();
  await expect(page.getByRole("link", {name:"Terug naar je plan"})).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.profile.v1")!));
  expect(saved).toMatchObject({sweatRateMlH:600, testedCarbs:30, effort:"hard", bodyFatPct:null, vo2MaxMlKgMin:null});
  for (const key of ["before","after","drank","urine","minutes"]) expect(saved).not.toHaveProperty(key);
  await page.reload();
  await expect(rate).toHaveValue("600");
  await expect(effort).toHaveValue("hard");
  await expect(carbs).toHaveValue("30");
  const calculation = page.waitForRequest(r => r.url().endsWith("/api/fueling/calculate") && r.method() === "POST");
  await page.getByRole("link",{name:"Home", exact:true}).click();
  expect((await calculation).postData()).not.toMatch(/"(sweatRateMlH|testedCarbs|effort|before|after|drank|urine)"/);
});

test("older profiles survive migration and heart-rate or sweat errors reopen the right controls", async ({page}) => {
  await page.goto("/#settings");
  const save = page.getByRole("button", {name:"Bewaar profiel"});
  await page.getByLabel("Gewicht (kg)").fill("71,3");
  await save.click();
  await expect(page.getByText("Profiel bewaard op dit toestel.")).toBeVisible();
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("fuelplan.profile.v1")!);
    for (const key of ["sweatRateMlH","effort","testedCarbs"]) delete saved[key];
    localStorage.setItem("fuelplan.profile.v1", JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.getByLabel("Gewicht (kg)")).toHaveValue("71,3");
  const rate = page.getByLabel("Gemeten zweetverlies (ml/u)");
  for (const invalid of ["49","4001","-1","12,5"]) {
    await rate.fill(invalid);
    await save.click();
    await expect(rate).toBeFocused();
    await expect(rate).toHaveAttribute("aria-invalid", "true");
  }
  await rate.fill("50");
  const advanced = page.getByText("Geavanceerde instellingen");
  await advanced.click();
  const hr = page.getByLabel("Trainingspols (bpm)");
  await page.getByLabel("Rustpols (bpm)").fill("55");
  await page.getByLabel("Max. hartslag (bpm)").fill("186");
  for (const invalid of ["55","186"]) {
    await hr.fill(invalid);
    await advanced.click();
    await save.click();
    await expect(hr).toBeFocused();
    await expect(hr).toHaveAttribute("aria-invalid", "true");
  }
  await hr.fill("141");
  await save.click();
  await expect(page.getByText("Profiel bewaard op dit toestel.")).toBeVisible();
  await page.reload();
  await expect(rate).toHaveValue("50");
});

test("mixed reminders keep proportional positions and a visible first time on long plans", async ({page}) => {
  await page.goto("/");
  await page.getByLabel("Duur (min)").fill("180");
  await page.getByLabel("Meldingsritme").selectOption("60");
  await page.getByLabel("Drinkmomenten", { exact:true }).selectOption("20");
  const axis = page.locator(".fp-linear");
  await expect(axis.locator("b")).toHaveText("0:20");
  await expect(axis.locator("i")).toHaveCount(11);
  const bar = (await axis.boundingBox())!;
  for (const [minute, kind] of [[20,"water"],[30,"food"],[60,"both"]] as const) {
    const tick = axis.locator('i.fp-' + kind + '[data-minute="' + minute + '"]');
    const box = (await tick.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - bar.x - bar.width * minute / 180)).toBeLessThan(1);
  }
  await page.getByLabel("Duur (min)").fill("4320");
  await expect(axis).toBeVisible();
  await expect(axis.locator("b")).toHaveText("0:20");
  await expect(axis.locator(".fp-line-end")).toHaveText("72:00");
  await page.locator(".fp-schedule summary").click();
  const cues = page.getByRole("list", {name:"Alle geplande meldingen"}).getByRole("listitem");
  await expect(cues).toHaveCount(287);
  await expect(cues.last()).toContainText("71:40");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("the automatic timeline follows the saved effort and tested portions after navigation and reload", async ({page}) => {
  await page.goto("/");
  async function plan(effort:string, tested:string, duration:number, expected:string[]) {
    await page.getByRole("navigation").getByRole("link", {name:"Profiel", exact:true}).click();
    await page.getByLabel("Intensiteit", { exact:true }).selectOption(effort);
    await page.getByLabel("Getest per uur").selectOption(tested);
    await page.getByRole("button", {name:"Bewaar profiel"}).click();
    await page.getByRole("link", {name:"Terug naar je plan"}).click();
    await page.getByLabel("Duur (min)").fill(String(duration));
    await expect(page.getByLabel("Meldingsritme")).toHaveValue("");
    await expect(page.locator(".fp-linear b")).toHaveText(expected);
    await expect(page.getByRole("button", {name:"Open livecoach"})).toBeEnabled();
  }
  await plan("easy", "", 180, ["1:00","2:00"]);
  await plan("hard", "30", 180, ["1:00","2:00"]);
  await plan("hard", "60", 120, ["0:30","1:00","1:30"]);
  await page.reload();
  await expect(page.locator(".fp-linear b")).toHaveText(["0:30","1:00","1:30"]);
  await expect(page.getByRole("button", {name:"Open livecoach"})).toBeEnabled();
  await page.getByText("Waarom dit plan?", {exact:true}).click();
  await expect(page.locator(".fp-advice")).toContainText("90 g gepland · gemiddeld 45 g/u");
  await expect(page.locator(".fp-energy")).toContainText("actieve kcal");
  await expect(page.locator(".fp-energy")).toContainText("Indicatieve brandstofmix");
});
