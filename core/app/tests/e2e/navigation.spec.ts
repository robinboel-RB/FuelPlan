import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 320, height: 580 },
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36",
  isMobile: true, hasTouch: true
});

test("simulation is local, accelerated and cannot create real history or launch a watch", async ({ page }) => {
  const api: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/")) api.push(request.url()); });
  await page.clock.install();
  await page.goto("/#simulation");
  const start = page.getByRole("button", { name: "Start simulatie" });
  await expect(start).toBeVisible();
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await expect(page.getByText("Demo · 60× sneller")).toBeVisible();
  await expect(page.locator('a[href^="intent:"]')).toHaveCount(0);
  await start.click();
  await page.clock.runFor(60_100);
  await expect(page.getByText("Testmelding · 30 g op minuut 60")).toBeVisible();
  await page.getByRole("button", { name: "Genomen" }).click();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await expect(page.getByText("Gesimuleerde inname · 30 g")).toBeVisible();
  await page.getByRole("button", { name: "Hervat" }).click();
  await page.clock.runFor(60_100);
  await expect(page.getByText("Simulatie afgerond")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
  expect(api).toEqual([]);
  await page.getByRole("link", {name:"Historiek", exact:true}).click();
  await expect(page.getByText("Nog geen trainingen bewaard.")).toBeVisible();
  await page.getByRole("link", {name:"Simulatie", exact:true}).click();
  await expect(start).toBeVisible();
});

test("mobile tabs focus their destination and a minor's Android link excludes personal data", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/?private=test#settings");
  await page.getByLabel("Leeftijd").fill("17");
  await page.getByRole("button", {name:"Bewaar profiel"}).click();
  await expect(page.getByText("Profiel bewaard op dit toestel.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Leeftijd")).toHaveValue("17");
  const nav = page.getByRole("navigation", { name:"Hoofdnavigatie" });
  for (const name of ["Home", "Historiek", "Profiel", "Simulatie", "Horloges"]) {
    const link = nav.getByRole("link", {name,exact:true});
    await link.focus();
    await link.press("Enter");
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main", { name, exact:true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    if (name === "Home") await expect(page.getByText("Uit voor lopers jonger dan 18 jaar.")).toBeVisible();
  }
  const transfer = page.getByRole("link", {name:"Open FuelPlan op Android"});
  await expect(transfer).toBeVisible();
  const url = (await transfer.getAttribute("href"))!;
  expect(decodeURIComponent(url)).toBe("intent://plan/v1?duration=120&interval=0#Intent;scheme=fuelplan;package=be.fuelplan.watch;S.browser_fallback_url=" + new URL(page.url()).origin + "/#log;end");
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
  await page.getByRole("button", { name: "Start echte training" }).click();
  await page.getByRole("button", { name: "Noteer 15 g" }).click();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await page.reload();
  await page.getByRole("link", {name:/Home/}).click();
  await page.getByRole("link", {name:"Simulatie",exact:true}).click();
  await expect(page.getByText(/Rond eerst je echte training af/)).toBeVisible();
  await expect(page.getByRole("button", { name:"Start simulatie" })).toHaveCount(0);
  await page.getByRole("link", {name:"Terug naar livecoach"}).click();
  await page.getByRole("button", { name: "Hervat" }).click();
  await page.getByRole("button", { name:"Afronden en bewaren" }).click();
  await page.getByRole("link", {name:"Bekijk historiek"}).click();
  await expect(page.getByText(/Genoteerd 15 g/)).toHaveCount(1);
});
