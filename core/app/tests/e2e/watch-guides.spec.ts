import { expect, test } from "@playwright/test";

test.use({
  viewport: {width:320,height:680}, isMobile:true, hasTouch:true,
  userAgent:"Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36"
});

test("watch setup remembers only a step for the matching plan and never starts a session", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
      segmentDurationMin:120, plannedCarbsPerHour:60, drinkInterval:20, drinkMl:150
    }));
  });
  await page.goto("/?start=watch#log");
  const pick = (name:string) => page.getByRole("button",{name,exact:true}).click();
  const next = () => pick("Volgende stap");
  await pick("Galaxy Watch");
  const code = String(120122 * 100 + 120122 % 97);
  await expect(page.getByLabel("Plancode Galaxy Watch")).toHaveText(code);
  await next();
  await expect(page.getByRole("heading",{name:"Zet Autostart aan"})).toBeVisible();

  await pick("Apple Watch");
  await page.getByText("Ik heb de Apple Watch-bèta",{exact:true}).click();
  await expect(page.getByLabel("Plancode Apple Watch")).toHaveText(code);
  await page.getByText("Train zonder iPhone met Work-out",{exact:true}).click();
  const intervals = page.getByRole("list",{name:"Werkintervallen"});
  await expect(intervals.getByRole("listitem")).toHaveCount(8);
  await pick("Volgend blok");
  await expect(intervals.locator("[aria-current]")).toContainText("Stap 2 · 10 min");
  await pick("Garmin");
  await pick("Andere opties");
  await next();
  await expect(page.getByRole("list",{name:"Blokken in Garmin Connect"}).getByRole("listitem")).toHaveCount(8);
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  await page.getByText("Verder in de Android-app",{exact:true}).click();
  await expect(page.getByRole("link",{name:"Bekijk plan in de app"})).toHaveAttribute("href",/^intent:.*duration=120.*drink=20.*ml=150/);
  await pick("Galaxy Watch");
  await expect(page.getByRole("heading",{name:"Zet Autostart aan"})).toBeVisible();
  await page.getByRole("link",{name:"Terug naar Home"}).click();
  await pick("180 min");
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Neem je plan over"})).toBeVisible();
  expect(await page.evaluate(() => ["timer","serverPlan","history"].map(
    k=>localStorage.getItem("fuelplan."+k+".v1")))).toEqual([null,null,null]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a retired simulation link cannot start a workout or display a simulator",async ({page})=>{
  await page.goto("/#simulation");
  await expect(page.getByRole("link",{name:"Horloges",exact:true})).toBeVisible();
  await expect(page.getByText(/simulat|versnelde training|start demo/i)).toHaveCount(0);
  await expect(page.getByRole("navigation").getByRole("link")).toHaveCount(4);
  expect(await page.evaluate(()=>localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
});
