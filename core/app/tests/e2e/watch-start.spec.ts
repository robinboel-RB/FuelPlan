import { expect, test, type Page } from "@playwright/test";

// These stories verify setup and handoff. The phone cannot observe a watch's
// exercise callbacks, so the browser must not infer that a workout has started.
test.use({
  viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36",
  serviceWorkers: "block"
});

const startURL = "/?start=watch#log";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function observePhone(page: Page) {
  const calls: string[] = [];
  await page.route(/\/api\/(push|session)\//, route => {
    calls.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "requestPermission", { value: async () => {
      sessionStorage.setItem("permissionRequested", "yes");
      return "denied";
    } });
  });
  return async () => {
    expect(calls).toEqual([]);
    expect(await page.evaluate(() => sessionStorage.getItem("permissionRequested"))).toBeNull();
    expect(await page.evaluate(() => ["timer", "serverPlan", "history", "autoPush"].map(
      name => localStorage.getItem("fuelplan." + name + ".v1")
    ))).toEqual([null, null, null, null]);
    await expect(page.getByRole("progressbar", { name: "Voortgang simulatie" })).toHaveCount(0);
    await expect(button(page, "Start echte training")).toHaveCount(0);
  };
}

test("a fresh Android watch link opens Autostart without registering or starting the phone", async ({ page }) => {
  const idle = await observePhone(page);
  await page.goto(startURL);
  const panel = page.getByRole("region", { name: "Galaxy Watch zonder telefoon" });
  await expect(panel).toBeVisible();
  await expect(button(page, "Galaxy Watch")).toHaveAttribute("aria-pressed", "true");
  await expect(panel).toContainText(/Autostart/i);
  await expect(panel).toContainText(/Wear OS/i);
  await expect(panel).toContainText(/lopen/i);
  await expect(panel).toContainText(/fietsen/i);
  await expect(button(page, "Verder naar meldingen")).toBeHidden();
  await expect(button(page, "Zonder telefoon trainen")).toBeInViewport();
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "Galaxy Watch installeren" })).toHaveAttribute("href", "/install");
  await expect(panel).not.toContainText(/adb install|Platform Tools|KOPPELPOORT/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto("/#log");
  await expect(panel).toBeVisible();
  await idle();
  await button(page, "Via telefoon").click();
  await expect(button(page, "Verder naar meldingen")).toBeVisible();
  await expect(panel).toBeHidden();
  await button(page, "Zonder telefoon trainen").click();
  await expect(panel).toBeVisible();
  await idle();
});

test("the 20 minute setup matches the Galaxy Watch reminder test", async ({ page }) => {
  const idle = await observePhone(page);
  await page.goto(startURL);
  await page.getByRole("link", { name: "Wijzig plan" }).click();
  const duration = page.getByLabel("Duur (min)");
  await duration.fill("20");
  await duration.press("Enter");
  await page.getByLabel("Drinkmomenten", { exact: true }).selectOption("15");
  await page.getByLabel("Per drinkmoment").selectOption("0");
  await button(page, "Plan op je horloge").click();
  await expect(page.getByLabel("Plancode Galaxy Watch")).toHaveText("2001028");
  await expect(page.getByText("Lopen · 20 min · 1 seintje", { exact: true })).toBeVisible();
  await expect(page.getByText(/Je eerste seintje volgt na 15 min/)).toBeVisible();
  await idle();
});

test("the watch guide keeps the chosen brand and the saved mixed plan without asking for phone permissions", async ({ page }) => {
  const idle = await observePhone(page);
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.watchChoice.v1", "Garmin");
    localStorage.setItem("fuelplan.preferences.v1", JSON.stringify({
      sport: "cycling", segmentDurationMin: 180, plannedCarbsPerHour: 60, drinkInterval: 20, drinkMl: 150
    }));
    Object.defineProperty(Notification, "permission", { get: () => "denied" });
  });
  await page.goto(startURL);
  await expect(button(page, "Garmin")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", {name: "Garmin instellen"})).toBeVisible();
  await expect(page.getByRole("group", { name: "Sport op Garmin" }).getByRole("button", {name: "Fietsen"}))
    .toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("11 seintjes · eerste na 20 min", { exact: true })).toBeVisible();
  for (const [brand, title] of [
    ["COROS", "COROS instellen"], ["Galaxy Watch", "Galaxy Watch zonder telefoon"],
    ["Apple Watch", "Apple Watch instellen"], ["Garmin", "Garmin instellen"]
  ]) {
    const pick = button(page, brand);
    await pick.click();
    await expect(pick).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: title })).toBeVisible();
    await expect(button(page, "Verder naar meldingen")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await idle();
});

test("an unsupported watch uses the phone guide and cannot claim native detection", async ({ page }) => {
  const idle = await observePhone(page);
  await page.goto(startURL);
  await expect(page.getByRole("region", { name: "Galaxy Watch zonder telefoon" })).toBeVisible();
  await button(page, "Via telefoon").click();
  await button(page, "Ander horloge").click();
  await expect(button(page, "Verder naar meldingen")).toBeVisible();
  await expect(button(page, "Zonder telefoon trainen").and(page.locator(":enabled"))).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Galaxy Watch zonder telefoon" })).toBeHidden();
  await idle();
});

test("an existing wrist test has priority over the direct watch link, without a second request", async ({ page }) => {
  const idle = await observePhone(page);
  const id = "mobile_" + "1".repeat(32);
  await page.addInitScript(id => {
    localStorage.setItem("fuelplan.watchChoice.v1", "Galaxy Watch");
    localStorage.setItem("fuelplan.wrist.pending.v1", JSON.stringify({
      device: "Garmin", id, due: Date.now() + 30_000, attempts: 0, scheduled: true
    }));
  }, id);
  await page.goto(startURL);
  await expect(button(page, "Garmin")).toBeDisabled();
  await expect(button(page, "Annuleer test")).toBeVisible();
  await expect(page.getByRole("region", { name: "Garmin instellen" })).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.wrist.pending.v1")!).id)).toBe(id);
  await idle();
});

test("a phone plan still waiting for stop confirmation prevents a second timer on the watch", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.serverPlan.v1", JSON.stringify({ state: "stopping" }));
  });
  await page.goto(startURL);
  await expect(page.getByText(/Rond eerst je webtraining af/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Galaxy Watch zonder telefoon" })).toBeHidden();
  await expect(button(page, "Zonder telefoon trainen")).toBeHidden();
  await expect(page.getByRole("link", {name: "Controleer meldingen"})).toBeVisible();
});
