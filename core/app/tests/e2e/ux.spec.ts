import { expect, test } from "@playwright/test";

test.use({
  viewport: {width:320,height:640}, isMobile:true, hasTouch:true,
  userAgent:"Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36"
});

test("mobile home keeps the main action clear of the dock and supports custom minutes", async ({page}) => {
  await page.goto("/");
  const open = page.getByRole("button",{name:"Open livecoach"});
  await expect(open).toBeEnabled({timeout:20000});
  const action = (await open.boundingBox())!;
  const dock = (await page.getByRole("navigation").boundingBox())!;
  expect(action.y + action.height).toBeLessThanOrEqual(dock.y);
  const duration = page.getByLabel("Duur (min)");
  await duration.fill("0");
  await expect(open).toBeDisabled();
  await expect(page.locator("#duration-error")).toContainText("4320");
  await duration.fill("145");
  await page.getByRole("button", {name:"5 minuten langer"}).click();
  await expect(duration).toHaveValue("150");
  await expect(page.getByText("2 × 30 g koolhydraten")).toBeVisible();
  await page.getByRole("button", {name:"5 minuten langer"}).click();
  await expect(page.getByText("5 × 30 g koolhydraten")).toBeVisible();
  await page.getByLabel("Meldingsritme").selectOption("30");
  await page.reload();
  await expect(duration).toHaveValue("155");
  await expect(page.getByLabel("Meldingsritme")).toHaveValue("30");
  await expect(page.getByText("2 × 30 g koolhydraten")).toBeVisible();
  await page.addStyleTag({ content: "html {font-size:200% !important}" });
  await duration.fill("4320");
  for (const family of ["system-ui", "DejaVu Sans", "Roboto"]) {
    await page.evaluate(f => { document.body.style.fontFamily = f; }, family);
    expect(await duration.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.locator(".fp-advice summary").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
});

test("a draft survives a tab change, then validates and saves decimal input and running pace", async ({page}) => {
  await page.goto("/#settings");
  const tempo = page.getByLabel("Tempo (min/km)");
  await page.getByLabel("Gewicht (kg)").fill("71,3");
  await tempo.fill("605");
  await page.getByRole("link",{name:"Historiek",exact:true}).click();
  await page.getByRole("link",{name:"Profiel",exact:true}).click();
  await expect(page.getByLabel("Gewicht (kg)")).toHaveValue("71,3");
  await expect(tempo).toHaveValue("06:05");
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.profile.v1"))).toBeNull();
  const age = page.getByLabel("Leeftijd");
  await age.fill("99");
  await page.getByRole("button",{name:"Bewaar profiel"}).click();
  await expect(age).toBeFocused();
  await expect(age).toHaveAttribute("aria-invalid","true");
  await age.fill("28");
  await page.getByRole("button",{name:"Bewaar profiel"}).click();
  await expect(page.getByText("Profiel bewaard op dit toestel.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Gewicht (kg)")).toHaveValue("71,3");
  await expect(tempo).toHaveValue("06:05");
});

test("the planner includes drinks in a single schedule, even with food disabled", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Meldingsritme").selectOption("0");
  await page.getByLabel("Drinkmomenten", { exact: true }).selectOption("30");
  await page.getByLabel("Per drinkmoment").selectOption("150");
  await expect(page.getByRole("heading", { name: "3 drinkmomenten" })).toBeVisible();
  await page.getByText("3 seintjes · eerste na 30 min").click();
  const cues = page.getByRole("list", { name: "Alle geplande meldingen" }).getByRole("listitem");
  await expect(cues).toHaveCount(3);
  await expect(cues.last()).toContainText(/1:30.*150 ml bij dorst/);
  await page.getByLabel("Drinkmomenten", { exact: true }).selectOption("0");
  await expect(cues).toHaveCount(0);
  await expect(page.locator(".fp-track")).toHaveCount(0);
  expect(await page.evaluate(() => ["timer","serverPlan","history"].map(
    k => localStorage.getItem("fuelplan." + k + ".v1")
  ))).toEqual([null,null,null]);
});

test("time labels stay on one line and large text keeps both main actions above navigation", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await page.addStyleTag({content:"html {font-size:125% !important}"});
  const nav = page.getByRole("navigation");
  async function checkAction(name:string) {
    const button = page.getByRole("button",{name,exact:true});
    await expect(button).toBeEnabled();
    const rect = (await button.boundingBox())!;
    expect(rect.y + rect.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
  }
  await checkAction("Open livecoach");
  const mark = page.locator(".fp-track b");
  await expect(mark).toHaveText("1:00");
  expect(await mark.evaluate(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(1.1);
  await nav.getByRole("link",{name:"Horloges"}).click();
  await checkAction("Verder naar meldingen");
});

test("the header makes room for larger labels on a tablet", async ({page}) => {
  await page.setViewportSize({width:900,height:1000});
  await page.goto("/");
  await page.addStyleTag({content:"html {font-size:125% !important}"});
  await expect(page.getByRole("link",{name:"Installeren",exact:true})).toBeVisible();
  const brand = (await page.getByRole("link",{name:"FuelPlan",exact:true}).boundingBox())!;
  const nav = (await page.getByRole("navigation").boundingBox())!;
  expect(brand.height).toBeLessThan(56);
  expect(nav.y).toBeGreaterThanOrEqual(brand.y + brand.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(900);
});
