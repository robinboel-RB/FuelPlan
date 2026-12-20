import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { garminFixture } from "../garminFixture";

test.use({
  viewport: {width:320,height:680}, isMobile:true, hasTouch:true,
  userAgent:"Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36",
  serviceWorkers: "block"
});

test("watch entry offers exactly the chosen PRG and package-bound plan without starting a phone timer", async ({page}) => {
  const calls: string[] = [];
  await page.route(/\/api\/(push|session)\//, route => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", {name:"120 min", exact:true}).click();
  await page.getByLabel("Drinkmomenten", {exact:true}).selectOption("20");
  await page.getByLabel("Per drinkmoment", {exact:true}).selectOption("150");
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Garmin").click();
  await button("Zonder telefoon trainen").click();
  const region = page.getByRole("region",{name:"Connect IQ instellen"});
  await expect(region.getByLabel("Plancode Garmin")).toHaveText("12022239");
  for (const [mode, prefix] of [["field","FuelPlan"],["solo","FuelPlanSolo"]]) {
    if (mode === "solo") await button("Solo").click();
    await region.getByText(/^1\. Installeer/).click();
    const model = region.getByLabel("Mijn Garmin");
    await expect(model.locator("option")).toHaveCount(4);
    await expect(region.locator("a[href$='.prg']")).toHaveCount(0);
    for (const id of ["255","265","965"]) {
      await model.selectOption(id);
      const filename = prefix + "-fr" + id + ".prg";
      const link = region.locator("a[href$='.prg']");
      await expect(link).toHaveAttribute("href", "/apps/garmin/" + filename);
      const download = page.waitForEvent("download");
      await link.click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(filename);
      expect((await readFile(await file.path())).equals(await readFile("public/apps/garmin/" + filename))).toBe(true);
    }
    await expect(region.locator("a[href^='intent:']")).toHaveCount(0);
    await region.getByText("Voorstel sturen via Android",{exact:true}).click();
    await expect(region.locator("a[href^='intent:']")).toHaveAttribute("href",
      "intent://offer/v1?code=12022239&sport=running&target=" + mode + "#Intent;scheme=fuelplan-garmin;package=be.fuelplan.garmin;end");
    await expect(region.getByText(/binnen tien minuten/i)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  const apk = page.waitForEvent("download");
  await region.getByRole("link",{name:/Download Garmin-overdracht/}).click();
  const download = await apk;
  expect(download.suggestedFilename()).toBe("FuelPlan-Garmin-Transfer-0.1.0-test.apk");
  expect((await readFile(await download.path())).equals(await readFile("public/apps/garmin/" + download.suggestedFilename()))).toBe(true);
  await button("Fietsen").click();
  await expect(region.locator("a[href^='intent:']")).toHaveCount(0);
  await region.getByText("Voorstel sturen via Android",{exact:true}).click();
  await expect(region.locator("a[href^='intent:']")).toHaveAttribute("href",/sport=cycling&target=solo#/);
  await button("Andere opties").click();
  await expect(region).toHaveCount(0);
  await expect(button("Download Garmin-training (.fit)")).toBeVisible();
  expect(calls).toEqual([]);
  expect(await page.evaluate(() => ["timer","serverPlan","history"].map(
    k=>localStorage.getItem("fuelplan."+k+".v1")))).toEqual([null,null,null]);
});

test("a silent plan offers no install, plan code or Android proposal",async ({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"60 min",exact:true}).click();
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  await page.getByRole("button",{name:"Garmin",exact:true}).click();
  await page.getByRole("button",{name:"Zonder telefoon trainen",exact:true}).click();
  await expect(page.getByText(/Zet een eerdere plancode op 0/)).toBeVisible();
  await expect(page.getByLabel("Plancode Garmin")).toHaveCount(0);
  await expect(page.locator("a[href$='.prg'], a[href^='intent://offer/']")).toHaveCount(0);
});

for (const mode of ["field","solo"] as const) {
  test("FIT " + mode + " is reviewed, imported once and kept locally after reload", async ({page})=>{
    const writes: string[] = [];
    await page.goto("/");
    await page.getByRole("link",{name:"Historiek",exact:true}).click();
    await page.getByText("Importeer een FIT of TCX",{exact:true}).click();
    await page.getByRole("button",{name:"Garmin",exact:true}).click();
    const input = page.getByLabel(/Importeer één TCX van Garmin/);
    const file = { name:"example.fit", mimeType:"application/octet-stream", buffer:Buffer.from(garminFixture({mode})) };
    page.on("request", r => { if (r.method() === "POST") writes.push(new URL(r.url()).pathname); });
    await input.setInputFiles(file);
    await expect(page.getByText("Controleer het resultaat van je Garmin voordat je het bewaart.")).toBeVisible();
    await expect(page.locator("#history article")).toHaveCount(0);
    await page.getByRole("button",{name:"Annuleer",exact:true}).click();
    await expect(page.locator("#history article")).toHaveCount(0);
    await input.setInputFiles(file);
    await page.getByRole("button",{name:"Bewaar Garmin-training"}).click();
    const article = page.locator("#history article");
    await expect(article).toContainText("Fietsen");
    await input.setInputFiles(file);
    await expect(page.getByText(/Die activiteit staat al/)).toBeVisible();
    await page.reload();
    await expect(article).toHaveCount(1);
    if (mode === "solo") {
      await expect(article).toContainText("15 g · 2× gedronken · 300 ml");
      await expect(article).toContainText("5 van 5 seintjes");
    } else {
      await expect(article).toContainText("4 van 5 seintjes");
      await expect(article).toContainText("Het veld registreert geen inname");
      await expect(article.getByText(/genoteerd|gedronken/i)).toHaveCount(0);
    }
    expect(writes.filter(path => path.startsWith("/api/") && !path.includes("fueling"))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

const simulatorFile = process.env.FUELPLAN_GARMIN_SMOKE_FILE;
test(simulatorFile ? "import a saved Connect IQ simulator activity via Historiek" :
  "review an explicitly marked sideloaded FIT fixture via Historiek", async ({page}) => {
  const buffer = simulatorFile ? await readFile(simulatorFile) :
    Buffer.from(garminFixture({appId:"0".repeat(32), marked:true, sport:"running",
      seconds:9, values:[12022239,0,15,150,1]}));
  await page.goto("/");
  await page.getByRole("link",{name:"Historiek",exact:true}).click();
  await page.getByText("Importeer een FIT of TCX",{exact:true}).click();
  await page.getByRole("button",{name:"Garmin",exact:true}).click();
  await page.getByLabel(/Importeer één TCX van Garmin/).setInputFiles({
    name:"solo.fit", mimeType:"application/octet-stream", buffer
  });
  await expect(page.getByText(/Testbestand zonder Garmin-app-ID/)).toBeVisible();
  await expect(page.locator("#history article")).toHaveCount(0);
  await page.getByRole("button",{name:"Bewaar Garmin-training"}).click();
  await page.reload();
  const result = page.locator("#history article");
  await expect(result).toHaveCount(1);
  await expect(result).toContainText("15 g · 1× gedronken · 150 ml");
  await expect(result).toContainText("0 van 0 seintjes");
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1")!));
  expect(history).toMatchObject([{sport:"Running",garmin:{code:12022239, mode:"solo", unidentified:true}}]);
  expect(history[0].durationSeconds).toBeGreaterThan(0);
  expect(history[0].durationSeconds).toBeLessThan(30);
  expect(JSON.stringify(history)).not.toMatch(/heartRate|positionLat|serialNumber/i);
});
