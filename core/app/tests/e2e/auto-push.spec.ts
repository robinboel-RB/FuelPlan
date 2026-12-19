import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 360, height: 780 }, serviceWorkers: "block" });

type Plan = { mobilePlanId: string; timeline: { delaySeconds: number }[] };

async function openCoach(page: Page) {
  await page.route("**/api/session/status**", route => route.fulfill({
    json: { ok: true, readiness: { ok: true, hasActiveSubscription: true, missing: [] } }
  }));
  await page.goto("/");
  const coach = page.getByRole("button", { name: "Open livecoach" });
  await expect(coach).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "180 min", exact: true }).click();
  await expect(page.getByText("5 × 30 g koolhydraten")).toBeVisible();
  // The setup wizard stores this preference only after explicit consent.
  await page.evaluate(() => localStorage.setItem("fuelplan.autoPush.v1", "on"));
  await coach.click();
  await expect(page.getByText("Automatische meldingen bij de start")).toBeVisible();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await expect(page.getByRole("link", { name: "FuelPlan installeren" })).toHaveAttribute("href", "/#log");
}

test("one plan per explicit start or resume, waiting for the previous stop", async ({ page }) => {
  const starts: Plan[] = [];
  const stops: string[] = [];
  let releaseStop!: () => void;
  const waiting = new Promise<void>(resolve => { releaseStop = resolve; });
  await page.route("**/api/session/start", route => {
    const body: Plan = route.request().postDataJSON();
    starts.push(body);
    return route.fulfill({ json: { ok: true, sessionId: body.mobilePlanId, scheduledEventCount: body.timeline.length } });
  });
  await page.route("**/api/session/stop", async route => {
    stops.push(route.request().postDataJSON().sessionId);
    await waiting;
    await route.fulfill({ json: { ok: true } });
  });
  await openCoach(page);
  expect(starts).toHaveLength(0);
  await page.getByRole("button", { name: "Start echte training" }).click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts).toHaveLength(1);
  expect(starts[0].timeline).toHaveLength(5);
  await page.reload();
  await expect(page.getByText("Meldingen hersteld.")).toBeVisible();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await expect.poll(() => stops).toEqual([starts[0].mobilePlanId]);
  await page.getByRole("button", { name: "Hervat" }).click();
  await expect(page.getByRole("button", { name: "Pauzeer" })).toBeVisible();
  expect(starts).toHaveLength(1);
  releaseStop();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts).toHaveLength(2);
  expect(starts[1].mobilePlanId).not.toBe(starts[0].mobilePlanId);
  await page.getByRole("button", { name: "Afronden en bewaren" }).click();
  await page.getByRole("button", { name: "Ja, bewaar training" }).click();
  await expect(page.getByText("Geplande meldingen gestopt.")).toBeVisible();
  expect(stops).toEqual(starts.map(plan => plan.mobilePlanId));
});

test("a partial plan stays visible after reload and opting out cancels it", async ({ page }) => {
  const starts: string[] = [];
  const stops: string[] = [];
  await page.route("**/api/session/start", route => {
    const { mobilePlanId, timeline }: Plan = route.request().postDataJSON();
    starts.push(mobilePlanId);
    return route.fulfill({ json: { ok: true, sessionId: mobilePlanId, scheduledEventCount: timeline.length - 1, failedScheduleCount: 1 } });
  });
  await page.route("**/api/session/stop", route => {
    stops.push(route.request().postDataJSON().sessionId);
    return route.fulfill({ json: { ok: true } });
  });
  await openCoach(page);
  await page.getByRole("button", { name: "Start echte training" }).click();
  await expect(page.getByText(/Enkele meldingen ontbreken/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Enkele meldingen ontbreken/)).toBeVisible();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await page.getByRole("button", { name: "Automatische meldingen uitzetten" }).click();
  await expect(page.getByText("Geplande meldingen gestopt.")).toBeVisible();
  expect(stops).toEqual(starts);
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.autoPush.v1"))).toBeNull();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await page.getByRole("button", { name: "Hervat" }).click();
  await expect(page.getByRole("button", { name: "Plan meldingen" })).toBeEnabled();
  expect(starts).toHaveLength(1);
});

test("a rejected plan is not retried on timer updates or reload, manual retry stays available", async ({ page }) => {
  const starts: string[] = [];
  await page.route("**/api/session/start", route => {
    const { mobilePlanId, timeline }: Plan = route.request().postDataJSON();
    starts.push(mobilePlanId);
    if (starts.length === 1) return route.fulfill({ status: 502, json: {
      ok: false, sessionId: mobilePlanId, scheduledEventCount: 0, failedScheduleCount: timeline.length
    } });
    return route.fulfill({ json: { ok: true, sessionId: mobilePlanId, scheduledEventCount: timeline.length } });
  });
  await openCoach(page);
  await page.getByRole("button", { name: "Start echte training" }).click();
  await expect(page.getByText(/Geen meldingen ingepland/)).toBeVisible();
  await page.getByRole("button", { name: "Noteer 15 g" }).click();
  await expect(page.getByText("15 g genoteerd")).toBeVisible();
  await page.reload();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  const retry = page.getByRole("button", { name: "Plan meldingen" });
  await expect(retry).toBeEnabled();
  expect(starts).toHaveLength(1);
  await retry.click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts).toHaveLength(2);
});
