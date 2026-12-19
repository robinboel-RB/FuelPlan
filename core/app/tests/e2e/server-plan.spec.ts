import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 360, height: 780 }, serviceWorkers: "block" });

async function openPlan(page: Page) {
  await page.route("**/api/session/status**", route => route.fulfill({json:{ok:true,readiness:{ok:true,hasActiveSubscription:true,missing:[]}}}));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open livecoach" })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "180 min", exact: true }).click();
  await expect(page.getByText("5 × 30 g koolhydraten")).toBeVisible();
  await page.getByRole("button", { name: "Open livecoach" }).click();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Plan meldingen" })).toBeDisabled();
  await page.getByRole("button", { name: "Start echte training" }).click();
  await expect(page.getByRole("button", { name: "Pauzeer" })).toBeVisible();
}

test("remaining server plan survives reload, pauses safely offline and requires opt-in on resume", async ({page}) => {
  const starts: {mobilePlanId: string; timeline: {delaySeconds: number}[]}[] = [];
  const stops: string[] = [];
  let unavailable = true;
  await page.route("**/api/session/start", async route => {
    const body = route.request().postDataJSON();
    starts.push(body);
    await route.fulfill({ json: { ok: true, sessionId: body.mobilePlanId, scheduledEventCount: body.timeline.length } });
  });
  await page.route("**/api/session/stop", async route => {
    stops.push(route.request().postDataJSON().sessionId);
    if (unavailable) return route.abort("internetdisconnected");
    await route.fulfill({json:{ok:true}});
  });
  await openPlan(page);
  // A synthetic running session 35 minutes in. No missed reminder should be scheduled.
  await page.evaluate(() => {
    const timer = JSON.parse(localStorage.getItem("fuelplan.timer.v1")!);
    timer.anchor = timer.started = Date.now() - 35 * 60_000;
    localStorage.setItem("fuelplan.timer.v1", JSON.stringify(timer));
  });
  await page.reload();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  const schedule = page.getByRole("button", { name: "Plan meldingen" });
  await schedule.click();
  await expect(page.getByText(/Meldingen ingepland/)).toBeVisible();
  expect(starts[0].timeline).toHaveLength(4);
  const first = starts[0].timeline[0].delaySeconds;
  expect(first).toBeGreaterThan(1460);
  expect(first).toBeLessThanOrEqual(1500);
  expect(starts[0].timeline.map(t => t.delaySeconds - first)).toEqual([0,1800,3600,5400]);
  await page.reload();
  await expect(page.getByText(/Meldingen hersteld/)).toBeVisible();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await page.getByRole("button", { name: "Pauzeer" }).click();
  await expect(page.getByRole("alert").filter({hasText:"Stop niet bevestigd"})).toBeVisible();
  await expect(schedule).toBeDisabled();
  expect(stops).toEqual([starts[0].mobilePlanId]);
  await page.getByRole("link", {name:/Home/}).click();
  await expect(page.getByText(/Stop nog niet bevestigd/)).toBeVisible();
  await page.getByRole("link", {name:"Controleer meldingen"}).click();
  await expect(page.getByRole("button", {name:"Opnieuw stoppen"})).toBeVisible();
  unavailable = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/Geplande meldingen gestopt/)).toBeVisible();
  expect(stops).toEqual(Array(3).fill(starts[0].mobilePlanId));
  await page.getByRole("button", { name: "Hervat" }).click();
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await expect(schedule).toBeEnabled();
  expect(starts).toHaveLength(1);
  await schedule.click();
  await expect(page.getByText(/Meldingen ingepland/)).toBeVisible();
  expect(starts[1].mobilePlanId).not.toBe(starts[0].mobilePlanId);
  expect(starts[1].timeline).toHaveLength(4);
  await page.getByRole("button", { name:"Afronden en bewaren" }).click();
  await page.getByRole("button", { name: "Ja, bewaar training" }).click();
  await expect(page.getByText(/Geplande meldingen gestopt/)).toBeVisible();
  expect(stops.at(-1)).toBe(starts[1].mobilePlanId);
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.serverPlan.v1"))).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("a lost response triggers cancellation of the same handle and leaves the phone timer running", async ({page}) => {
  let requested = "";
  let stopped = "";
  await page.route("**/api/session/start", route => {
    requested = route.request().postDataJSON().mobilePlanId;
    return route.abort("connectionreset");
  });
  await page.route("**/api/session/stop", route => {
    stopped = route.request().postDataJSON().sessionId;
    return route.fulfill({ json: {ok:true} });
  });
  await openPlan(page);
  await page.getByRole("button", { name: "Plan meldingen" }).click();
  await expect(page.getByText(/Geplande meldingen gestopt/)).toBeVisible();
  expect(requested).toMatch(/^mobile_[a-f0-9]{32}$/);
  expect(stopped).toBe(requested);
  await expect(page.getByRole("button", { name: "Pauzeer" })).toBeVisible();
});
