import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 320, height: 780 }, serviceWorkers: "block" });

const bike = { sport: "cycling", duration: 180, interval: 30, drinkInterval: 20, drinkMl: 150 };
const ticket = "synthetic-ticket";

async function prepare(page: Page) {
  await page.goto("/");
  await page.getByLabel("Sport", { exact: true }).selectOption("cycling");
  await page.getByRole("button", { name: "180 min", exact: true }).click();
  await page.getByLabel("Drinkmomenten", { exact: true }).selectOption("20");
  await page.getByLabel("Per drinkmoment", { exact: true }).selectOption("150");
  await page.getByRole("link", { name: "Horloges", exact: true }).click();
  await page.getByRole("button", { name: "COROS", exact: true }).click();
  await page.getByRole("button", { name: "Zonder telefoon trainen" }).click();
  await page.getByRole("button", { name: "Via account" }).click();
  const form = page.getByRole("region", { name: "Training naar je COROS-account" });
  await expect(form).toContainText("FuelPlan 180m Bike");
  return form;
}

for (const calendar of [false, true]) {
  test("COROS account returns to the current plan and only creates once after confirmation in " +
    (calendar ? "Calendar" : "Library"), async ({ page }) => {
    const calls: string[] = [];
    const saves: unknown[] = [];
    let respond!: () => void;
    const hold = new Promise<void>(resolve => { respond = resolve; });
    // Intercept the whole login round trip. No real user, COROS request,
    // browser permission, activity, token or simulated watch is involved.
    await page.route("https://*.coros.com/**", route => route.fulfill({
      status: 303, headers: { location: "http://127.0.0.1:3100/?start=watch&corosWorkout=review#log" }
    }));
    await page.route("**/api/coros?workout=*", async route => {
      const request = route.request();
      const action = new URL(request.url()).searchParams.get("workout")!;
      calls.push(action);
      expect(request.method()).toBe("POST");
      if (action === "save") {
        saves.push(request.postDataJSON());
        await hold;
        return route.fulfill({ json: { status: calendar ? "unknown" : "submitted" } });
      }
      expect(request.postDataJSON()).toEqual(bike);
      if (action === "begin") {
        expect(request.url()).toContain("region=eu");
        return route.fulfill({ json: { authorize: "https://mcpeu.coros.com/oauth2/authorize" } });
      }
      expect(action).toBe("review");
      return route.fulfill({ json: { region: "eu", ticket } });
    });
    const form = await prepare(page);
    expect(calls).toEqual([]);
    await form.getByRole("button", { name: "Aanmelden bij COROS" }).click();
    const destination = form.getByLabel("Bestemming");
    await expect(destination).toBeVisible();
    await expect(form.getByLabel("Regio van je COROS-account")).toBeDisabled();
    await expect(page).toHaveURL(/\/#log$/);
    await expect(form).toContainText("FuelPlan 180m Bike");
    await expect(form).toContainText("Om de 20 min 150 ml bij dorst");
    await expect(form).toContainText("Nutrition Alert uit");
    await expect(form).toContainText("Auto Advance aan");
    expect(calls).toEqual(["begin", "review"]);
    let date: string | null = null;
    if (calendar) {
      await destination.selectOption("calendar");
      const day = form.getByLabel("Datum in je COROS-account");
      date = await day.inputValue();
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      await day.fill("");
      await expect(form.getByRole("button", { name: "Toevoegen aan kalender" })).toBeDisabled();
      await day.fill(date);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await form.getByRole("button", { name: calendar ? "Toevoegen aan kalender" : "Toevoegen aan bibliotheek" }).click();
    const manual = page.getByRole("button", { name: "Zelf instellen", exact: true });
    await expect(manual).toBeDisabled();
    respond();
    await expect(form.getByRole("status")).toContainText(calendar ? "Onzeker" : "Controleer of de training");
    await expect(form).toContainText(calendar ? "Sync with your device" : "Send to Device");
    await expect(form.getByRole("button", { name: /Toevoegen aan/ })).toHaveCount(0);
    expect(saves).toEqual([{ ...bike, date, ticket, confirm: true }]);
    await manual.click();
    await page.getByRole("button", { name: "Via account" }).click();
    await expect(form.getByRole("status")).toContainText(calendar ? "Onzeker" : "Controleer of de training");
    await expect(form.getByRole("button", { name: /Toevoegen aan/ })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: "COROS instellen" })).toBeVisible();
    expect(calls).toEqual(["begin", "review", "save"]);
    expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
      key => localStorage.getItem("fuelplan." + key + ".v1")))).toEqual([null, null, null]);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(ticket);
  });
}

test("COROS does not save on an expired, changed, or cancelled return", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/coros?workout=*", route => {
    calls.push(new URL(route.request().url()).searchParams.get("workout")!);
    return route.fulfill({ status: calls.length === 1 ? 410 : 409, json: { ok: false } });
  });
  const form = await prepare(page);
  for (const [result, message] of [
    ["review", "aanmelding is verlopen"], ["review", "plan is gewijzigd"], ["cancel", "Aanmelding afgebroken"]
  ]) {
    await page.goto("/?start=watch&corosWorkout=" + result + "#log");
    await expect(form.getByRole("status")).toContainText(message);
    await expect(form.getByRole("button", { name: /Toevoegen aan/ })).toHaveCount(0);
  }
  expect(calls).toEqual(["review", "review"]);
});
