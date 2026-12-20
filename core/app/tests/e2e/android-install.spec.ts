import { expect, test } from "@playwright/test";

const android = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36";

test.describe("FuelPlan for Android", () => {
  test.use({
    userAgent: android, isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 },
    serviceWorkers: "block"
  });

  test("one download by default with a separate watch-only option and the original web guide", async ({ page }) => {
    const calls: string[] = [];
    await page.route(/\/(apps\/|api\/(push|session)\/)/, route => {
      calls.push(new URL(route.request().url()).pathname);
      return route.abort();
    });
    await page.goto("/?private=test#home");
    const install = page.getByRole("link", { name: "Installeren", exact: true });
    await expect(install).toHaveAttribute("href", "/install");
    await install.click();
    await expect(page).toHaveURL(/\/install$/);
    const phone = page.getByRole("link", { name: "Download voor Android" });
    await expect(phone).toBeInViewport();
    await expect(phone).toHaveAttribute("href", "/apps/FuelPlan-Android-Test-0.8.0.apk");
    await expect(phone).toHaveAttribute("download", "FuelPlan-Android-Test-0.8.0.apk");
    await expect(page.locator("a[download]:visible")).toHaveCount(1);
    await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
    await page.getByText("Alleen de Galaxy Watch installeren", { exact: true }).click();
    const watch = page.getByRole("link", { name: "Download voor Galaxy Watch" });
    await expect(watch).toHaveAttribute("href", "/apps/FuelPlan-Galaxy-Watch-0.8.0.apk");
    await expect(watch).toHaveAttribute("download", "FuelPlan-Galaxy-Watch-0.8.0.apk");
    await expect(page.getByRole("link", { name: "Wear Installer 2", exact: true })).toHaveAttribute(
      "href", "https://play.google.com/store/apps/details?id=org.freepoc.wearinstaller2");
    await expect(page.getByText(/Zet beide opties voor foutopsporing/)).toBeVisible();
    await page.getByText("Garmin installeren en koppelen").click();
    for (const model of ["255", "265", "965"]) {
      await expect(page.getByRole("link", { name: "Gegevensveld voor Forerunner " + model })).toHaveAttribute("href", "/apps/garmin/FuelPlan-fr" + model + ".prg");
      await expect(page.getByRole("link", { name: "Solo voor Forerunner " + model })).toHaveAttribute("href", "/apps/garmin/FuelPlanSolo-fr" + model + ".prg");
    }
    await page.getByText("COROS koppelen en synchroniseren").click();
    await expect(page.getByText("Send to Device", { exact: true })).toBeVisible();
    await page.getByText("Vorige versie 0.7.0").click();
    await expect(page.getByRole("link", { name: "Android 0.7.0" })).toHaveAttribute("href", "/apps/FuelPlan-Android-0.7.0.apk");
    await page.addStyleTag({ content: "html {font-size:125% !important}" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.getByRole("link", { name: "Webapp en meldingen instellen" }).click();
    await expect(page.getByRole("button", { name: "Verder naar meldingen" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Android-app en Galaxy Watch installeren" })).toHaveAttribute("href", "/install");
    expect(calls).toEqual([]);
  });

  test("a quiet plan can replace an old Android plan without promising watch changes", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
        sport: "running", segmentDurationMin: 45, plannedCarbsPerHour: 0, drinkInterval: 0, drinkMl: 0
      }));
    });
    await page.goto("/?start=watch#log");
    await expect(page.getByText(/45 min zonder seintjes/)).toBeVisible();
    await expect(page.getByLabel("Plancode Galaxy Watch")).toHaveCount(0);
    await page.getByRole("button", { name: "Plan naar de Android-app" }).click();
    await expect(page.getByRole("link", { name: "Bekijk plan in de app" })).toHaveAttribute("href",
      "intent://home/v1?duration=45&interval=0&drink=0&ml=0&sport=running#Intent;scheme=fuelplan;package=be.fuelplan.watch;end");
  });

  test("a cycling plan can be reviewed or cancelled without sending browser data or starting a timer", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
        sport: "cycling", segmentDurationMin: 180, plannedCarbsPerHour: 60, drinkInterval: 20, drinkMl: 150
      }));
    });
    await page.goto("/?start=watch&private=x#log");
    const plan = page.getByRole("button", { name: "Plan naar de Android-app" });
    await expect(plan).toBeVisible();
    await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
    await plan.click();
    await expect(page.getByRole("link", { name: "Bekijk plan in de app" })).toHaveAttribute("href",
      "intent://home/v1?duration=180&interval=30&drink=20&ml=150&sport=cycling#Intent;scheme=fuelplan;package=be.fuelplan.watch;end");
    await page.getByRole("button", { name: "Annuleren", exact: true }).click();
    await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
    expect(await page.evaluate(() => ["timer", "serverPlan", "autoPush", "history"].map(
      key => localStorage.getItem("fuelplan." + key + ".v1")
    ))).toEqual([null, null, null, null]);
  });
});

test("desktop keeps the browser setup route", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Installeren", exact: true })).toHaveAttribute("href", "#log");
  await expect(page.getByRole("button", { name: "Open livecoach" })).toBeVisible();
});

test.describe("iPhone", () => {
  test.use({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }
  });
  test("opens the Safari instructions instead of the Android package", async ({ page }) => {
    await page.goto("/");
    const install = page.getByRole("link", { name: "Installeren", exact: true });
    await expect(install).toHaveAttribute("href", "#log");
    await install.click();
    await expect(page.getByText("Zet op beginscherm", { exact: true })).toBeVisible();
    await expect(page.locator("a[href='/install'], a[download]")).toHaveCount(0);
  });
});
