import { test, expect } from "@playwright/test";

test.use({viewport:{width:320,height:780}});

test("COROS uses the sport alarm or a saved workout with auto-advance and no phone start", async ({page}) => {
  await page.goto("/");
  await page.getByRole("button", {name:"180 min", exact:true}).click();
  await page.getByLabel("Drinkmomenten", {exact:true}).selectOption("15");
  await page.getByLabel("Per drinkmoment", {exact:true}).selectOption("150");
  await page.getByRole("link", {name:"Horloges", exact:true}).click();
  await page.getByRole("button", {name:"COROS", exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  const panel = page.getByRole("region", {name:"COROS instellen"});
  await expect(panel).toContainText("Stel 15 min in op je COROS");
  await expect(panel).toContainText("Elke 30 min · 30 g");
  await expect(panel).toContainText("Elke 15 min · 150 ml");
  await expect(panel).toContainText("Het eerste seintje volgt na 15 min");
  await panel.getByText("Test eerst op je horloge").click();
  await expect(panel).toContainText("Zet het daarna terug op 15 min");
  await panel.getByText("11 geplande momenten", {exact:true}).click();
  const rows = panel.getByRole("list", {name:"Trainingstijd en geplande inname"}).getByRole("listitem");
  await expect(rows).toHaveCount(11);
  await expect(rows.nth(1)).toContainText(/30 min.*30 g.*150 ml/);
  await expect(rows.last()).toContainText("165 min");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("link",{name:"Terug naar Home"}).click();
  await page.getByLabel("Drinkmomenten", {exact:true}).selectOption("20");
  await page.getByRole("link", {name:"Horloges", exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  await expect(panel).toContainText("Dit plan wisselt van ritme");
  await expect(panel).toContainText("Laat Nutrition Alert uit");
  await expect(panel.getByLabel("Tijdsblokken voor COROS")).toHaveText("3 × (20 · 10 · 10 · 20 min)");
  await expect(panel).toContainText("Workouts → FuelPlan 180m Run");
  await expect(panel).toContainText("Auto Advance");
  await panel.getByText("Eenmalig instellen in de COROS-app").click();
  await expect(panel).toContainText("Save → Send to Device");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await panel.getByRole("button", { name: "Kopieer blokken en momenten" }).click();
  await expect(panel.getByRole("status")).toContainText("gekopieerd als tekst");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("120 min · 30 g koolhydraten · 150 ml bij dorst");
  expect(text).not.toContain("180 min ·");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    k => localStorage.getItem("fuelplan." + k + ".v1")
  ))).toEqual([null, null, null]);
});

test("COROS has no workout to activate without cues, and the cycling profile uses Bike", async ({page}) => {
  await page.goto("/");
  await page.getByLabel("Sport", {exact:true}).selectOption("cycling");
  await page.getByRole("button", {name:"60 min", exact:true}).click();
  await page.getByRole("link", {name:"Horloges", exact:true}).click();
  await page.getByRole("button", {name:"COROS", exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  const panel = page.getByRole("region", {name:"COROS instellen"});
  await expect(panel).toContainText("Zet eerdere Nutrition Alerts uit");
  await expect(panel.getByLabel("Tijdsblokken voor COROS")).toHaveCount(0);
  await page.getByRole("link",{name:"Terug naar Home"}).click();
  await page.getByRole("button", {name:"180 min", exact:true}).click();
  await page.getByLabel("Drinkmomenten", {exact:true}).selectOption("20");
  await page.getByRole("link", {name:"Horloges", exact:true}).click();
  await page.getByText("Zonder telefoon trainen", {exact:true}).click();
  await expect(panel).toContainText("Workouts → FuelPlan 180m Bike");
});

test("COROS review requires explicit confirmation, strips the URL flag and deduplicates", async ({page}) => {
  let reviews = 0;
  await page.route("**/api/coros?review=1", route => {
    reviews++;
    return route.fulfill({ json: {
      startMs: Date.parse("2025-08-03T08:15:00+02:00"), durationSeconds:3600, distanceMeters:10000, sport:"Running"
    }});
  });
  for (const attempt of [1,2]) {
    await page.goto("/?coros=review#history");
    const confirm = page.getByRole("button", {name:"Importeer deze training"});
    await expect(confirm).toBeVisible();
    await expect(page).toHaveURL(/\/#history$/);
    const history = page.locator("#history");
    await expect(history.getByRole("article")).toHaveCount(attempt - 1);
    await confirm.click();
    await expect(history.getByRole("status")).toContainText(attempt === 1 ? "lokaal bewaard" : "al in je historiek");
    await expect(history.getByRole("article")).toHaveCount(1);
    expect(reviews).toBe(attempt);
  }
  await page.goto("/?coros=cancel#history");
  await expect(page.locator("#history").getByRole("alert")).toContainText("Aanmelding afgebroken");
  expect(reviews).toBe(2);
});
