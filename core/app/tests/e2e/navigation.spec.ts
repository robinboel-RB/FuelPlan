import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 320, height: 580 },
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36",
  isMobile: true, hasTouch: true
});

test("retired links return to the planner without starting a session", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", r => { if (/\/api\/(session|push)\//.test(r.url())) calls.push(r.url()); });
  await page.goto("/?from=bookmark#simulation");
  await expect(page).toHaveURL(/\?from=bookmark#home$/);
  const links = page.getByRole("navigation", {name: "Hoofdnavigatie"}).getByRole("link");
  await expect(links).toHaveText(["Home", "Historiek", "Horloges", "Profiel"]);
  await expect(page.getByRole("button", {name: "Open livecoach"})).toBeEnabled();
  await expect(page.locator('a[href^="intent:"]')).toHaveCount(0);
  await expect(page.getByText(/simulat|demo/i)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
  expect(calls).toEqual([]);
});

test("mobile tabs focus their destination and a minor's plan stays in the app", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/?private=test#settings");
  await page.getByLabel("Leeftijd").fill("17");
  await page.getByRole("button", {name:"Bewaar profiel"}).click();
  await expect(page.getByText("Profiel bewaard op dit toestel.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Leeftijd")).toHaveValue("17");
  const nav = page.getByRole("navigation", { name:"Hoofdnavigatie" });
  for (const name of ["Home", "Historiek", "Profiel", "Horloges"]) {
    const link = nav.getByRole("link", {name,exact:true});
    await link.focus();
    await link.press("Enter");
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main", { name, exact:true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    if (name === "Home") await expect(page.getByText("Uit voor sporters jonger dan 18 jaar.")).toBeVisible();
  }
  await expect(page.getByRole("button", {name: "Verder naar meldingen"})).toBeVisible();
  await expect(page.locator("a[href^='intent:'], a[href$='.apk']")).toHaveCount(0);
  expect(await page.locator("#log").innerText()).not.toContain("private=test");
  expect(errors).toEqual([]);
});

test("after one online visit a phone can plan, start, pause, reload and save offline", async ({ page, context }) => {
  test.skip(process.env.FUELPLAN_E2E_PRODUCTION !== "1", "Only a compiled build has immutable bundles to cache.");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open livecoach" })).toBeEnabled();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Tijdschema op dit toestel/)).toBeVisible();
  await page.getByRole("button", { name: "Open livecoach" }).click();
  await page.getByRole("button", { name: "Start training" }).click();
  await page.getByRole("button", { name: "Noteer 15 g" }).click();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await page.reload();
  await page.getByRole("link", {name:/Home/}).click();
  await expect(page.getByRole("heading", { name: "Training gepauzeerd" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open livecoach" })).toHaveCount(0);
  await page.getByRole("link", {name:"Terug naar livecoach"}).click();
  await page.getByRole("button", { name: "Hervat" }).click();
  await page.getByRole("button", { name:"Afronden en bewaren" }).click();
  await page.getByRole("button", {name: "Ja, bewaar training"}).click();
  await page.getByRole("link", {name:"Bekijk historiek"}).click();
  await expect(page.getByText(/Genoteerd 15 g/)).toHaveCount(1);
});
