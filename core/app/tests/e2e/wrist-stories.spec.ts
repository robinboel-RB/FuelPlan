import { expect, test, type Page } from "@playwright/test";

// Browser stories use synthetic delivery receipts. Only a physical wrist test can
// confirm forwarding, vibration or behaviour when a particular phone is locked.
test.use({ viewport: { width: 360, height: 760 }, serviceWorkers: "block" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const selectDrink = (page: Page) => page.getByLabel("Drinkmomenten", { exact: true });
const volume = (page: Page) => page.getByLabel("Per drinkmoment", { exact: true });

type Plan = {
  mobilePlanId: string;
  timeline: { delaySeconds: number; tag: string; eventType: string; body: string }[];
};

async function preparePlan(page: Page) {
  await page.goto("/");
  await expect(button(page, "Open livecoach")).toBeEnabled({ timeout: 20_000 });
  await button(page, "180 min").click();
  await selectDrink(page).selectOption("20");
  await volume(page).selectOption("150");
  await expect(button(page, "Open livecoach")).toBeEnabled();
  await page.reload();
  await expect(selectDrink(page)).toHaveValue("20");
  await expect(volume(page)).toHaveValue("150");
  await expect(page.getByLabel("Duur (min)")).toHaveValue("180");
}

async function mockScheduling(page: Page) {
  const starts: Plan[] = [];
  const stops: string[] = [];
  await page.route("**/api/session/status**", route => route.fulfill({
    json: { ok: true, readiness: { ok: true, hasActiveSubscription: true, missing: [] } }
  }));
  await page.route("**/api/session/start", route => {
    const plan: Plan = route.request().postDataJSON();
    starts.push(plan);
    return route.fulfill({ json: { ok: true, sessionId: plan.mobilePlanId, scheduledEventCount: plan.timeline.length } });
  });
  await page.route("**/api/session/stop", route => {
    stops.push(route.request().postDataJSON().sessionId);
    return route.fulfill({ json: { ok: true } });
  });
  return { starts, stops };
}

test("a change of watch cannot reuse another watch's verification", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => { Object.defineProperty(Notification, "permission", { get: () => "granted" }); });
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.verified.v1.garmin", String(Date.now()));
    localStorage.setItem("fuelplan.setup.v1.garmin", "5");
    localStorage.setItem("fuelplan.watchChoice.v1", "Garmin");
  });
  await page.goto("/#log");
  await expect(page.getByText("Getest op je Garmin")).toBeVisible();
  const picker = page.getByRole("group", { name: "Kies je horloge" });
  for (const name of ["COROS", "Galaxy Watch", "Apple Watch", "Garmin"]) {
    const choice = picker.getByRole("button", { name, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(picker.locator('[aria-pressed="true"]')).toHaveCount(1);
    if (name === "Garmin") await expect(page.getByText("Getest op je Garmin")).toBeVisible();
    else await expect(page.getByText("Polstest bevestigd")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.autoPush.v1"))).toBeNull();
});

test("reopening a watch test requires a fresh receipt, then an exact code from this test", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(Notification, "permission", { get: () => "granted" }); });
  await page.goto("/#log");
  await expect(button(page, "Verder naar meldingen")).toBeVisible();
  const nonce = "abcd1234".repeat(4);
  await page.evaluate(async nonce => {
    localStorage.setItem("fuelplan.watchChoice.v1", "Apple Watch");
    localStorage.setItem("fuelplan.wrist.pending.v1", JSON.stringify({
      id: "mobile_" + nonce, device: "Apple Watch", due: Date.now(), attempts: 0, scheduled: true
    }));
    const cache = await caches.open("fuelplan-wrist-v1");
    await cache.put("/__wrist/fuelplan-watch-apple-" + nonce, Response.json({ code: "1111", at: Date.now() - 301_000 }));
    await cache.put("/__wrist/fuelplan-watch-coros-" + nonce, Response.json({ code: "2222", at: Date.now() }));
  }, nonce);
  await page.reload();
  await expect(button(page, "Apple Watch")).toBeDisabled();
  const field = page.getByLabel("Code op je horloge");
  await expect(field).toHaveCount(0);
  await page.evaluate(async nonce => {
    const cache = await caches.open("fuelplan-wrist-v1");
    await cache.put("/__wrist/fuelplan-watch-apple-" + nonce, Response.json({ code: "4321", at: Date.now() }));
  }, nonce);
  await field.fill("2222");
  await button(page, "Bevestig code").click();
  await expect(page.getByText(/Die code klopt niet/)).toBeVisible();
  await page.reload();
  await field.fill("4321");
  await button(page, "Bevestig code").click();
  await expect(page.getByText("Getest op je Apple Watch")).toBeVisible();
  await expect(button(page, "Gebruik bij trainingen")).toBeVisible();
  expect(await page.evaluate(() => ["wrist.pending", "autoPush", "timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")
  ))).toEqual([null, null, null, null, null]);
});

test("a mixed plan schedules one alert per moment and resumes on active time after reload", async ({ page }) => {
  const { starts, stops } = await mockScheduling(page);
  await page.clock.install();
  await preparePlan(page);
  await page.evaluate(() => localStorage.setItem("fuelplan.autoPush.v1", "on"));
  await button(page, "Open livecoach").click();
  await button(page, "Start echte training").click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts).toHaveLength(1);
  const tags = ["drink-20", "carb-30", "drink-40", "both-60", "drink-80", "carb-90",
    "drink-100", "both-120", "drink-140", "carb-150", "drink-160"].map(s => "fuelplan-" + s);
  const first = starts[0].timeline;
  expect(first.map(e => e.tag)).toEqual(tags);
  for (const event of first) {
    expect(event.eventType).toBe(event.tag.split("-")[1]);
    expect(event.delaySeconds - first[0].delaySeconds).toBe((Number(event.tag.split("-")[2]) - 20) * 60);
  }

  await page.clock.fastForward(65 * 60_000);
  await expect(page.getByRole("timer")).toContainText("1:05:");
  await button(page, "Noteer 15 g").click();
  await button(page, "Gedronken").click();
  await button(page, "Pauzeer").click();
  await expect(page.getByText("Geplande meldingen gestopt.")).toBeVisible();
  await page.reload();
  await expect(button(page, "Hervat")).toBeVisible();
  const pausedTime = await page.getByRole("timer").innerText();
  await page.clock.fastForward(25 * 60_000);
  await expect(page.getByRole("timer")).toHaveText(pausedTime);
  expect(starts).toHaveLength(1);
  await button(page, "Hervat").click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts).toHaveLength(2);
  expect(starts[1].mobilePlanId).not.toBe(starts[0].mobilePlanId);
  expect(starts[1].timeline.map(e => e.tag)).toEqual(tags.slice(4));
  expect(starts[1].timeline[0].delaySeconds).toBeGreaterThan(870);
  expect(starts[1].timeline[0].delaySeconds).toBeLessThanOrEqual(900);
  await button(page, "Afronden en bewaren").click();
  await button(page, "Ja, bewaar training").click();
  await expect(page.getByText("Geplande meldingen gestopt.")).toBeVisible();
  expect(stops).toEqual(starts.map(s => s.mobilePlanId));
  await page.getByRole("link", { name: "Bekijk historiek" }).click();
  await expect(page.locator("#history article")).toHaveCount(1);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1")!));
  expect(history).toMatchObject([{ carbs: 15, planned: 60, plannedDrinks: 3, drinks: 1, waterMl: 150 }]);
});

test("a three-hour rehearsal shows the first drink, leaves no training, and sends nothing", async ({ page }) => {
  const sends: string[] = [];
  await page.route(/\/api\/(session|push)\//, route => {
    sends.push(route.request().url());
    return route.abort();
  });
  await preparePlan(page);
  await page.getByRole("link", { name: "Simulatie", exact: true }).click();
  await button(page, "Naar volgende testmelding").click();
  const progress = page.getByRole("progressbar", { name: "Voortgang simulatie" });
  await expect(progress).toHaveAttribute("aria-valuemax", "180");
  await expect(progress).toHaveAttribute("aria-valuenow", "20");
  await expect(page.getByRole("main")).toContainText(/150\s*ml/);
  await page.getByRole("link", { name: "Historiek", exact: true }).click();
  await expect(page.getByText("Nog geen trainingen bewaard.")).toBeVisible();
  expect(sends).toEqual([]);
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")
  ))).toEqual([null, null, null]);
});

test("the same mixed plan reaches all four guides without starting a session", async ({ page }) => {
  await preparePlan(page);
  await page.getByRole("link", { name: "Horloges", exact: true }).click();
  const picker = page.getByRole("group", { name: "Kies je horloge" });
  async function guide(name: string) {
    await picker.getByRole("button", { name, exact: true }).click();
    await page.getByText("Zonder telefoon trainen", { exact: true }).click();
  }
  await guide("Garmin");
  await page.getByText("11 seintjes · eerste na 20 min", { exact: true }).click();
  const garmin = page.getByLabel("Alle Garmin-momenten").getByRole("listitem");
  await expect(garmin).toHaveCount(11);
  await expect(garmin.nth(3)).toContainText(/60 min.+30 g.+150 ml/);

  await guide("COROS");
  await expect(page.getByText(/Dit plan wisselt van ritme/)).toBeVisible();
  await page.getByText("11 geplande momenten", { exact: true }).click();
  await expect(page.getByLabel("Trainingstijd en geplande inname").getByRole("listitem")).toHaveCount(11);

  await guide("Galaxy Watch");
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  await button(page, "Ik heb de twee testapps").click();
  await expect(page.getByRole("link", { name: "Open FuelPlan op Android" }))
    .toHaveAttribute("href", /^intent:\/\/plan\/v2\?duration=180&interval=30&drink=20&ml=150#Intent;/);

  await guide("Apple Watch");
  await page.getByText("Train zonder iPhone met Work-out", { exact: true }).click();
  const apple = page.getByLabel("Werkintervallen").getByRole("listitem");
  // The initial interval precedes the first alert.
  await expect(apple).toHaveCount(12);
  await expect(apple.nth(4)).toContainText(/Bij minuut 60.+30 g.+150 ml/);
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")
  ))).toEqual([null, null, null]);
});

test("turning off push leaves a drink-only timer usable and does not invent an intake", async ({ page }) => {
  const { starts, stops } = await mockScheduling(page);
  await preparePlan(page);
  await page.getByLabel("Meldingsritme").selectOption("0");
  await page.evaluate(() => localStorage.setItem("fuelplan.autoPush.v1", "on"));
  await button(page, "Open livecoach").click();
  await button(page, "Start echte training").click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  expect(starts[0].timeline.map(e => e.eventType)).toEqual(Array(8).fill("drink"));
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await button(page, "Automatische meldingen uitzetten").click();
  await expect(page.getByText("Geplande meldingen gestopt.")).toBeVisible();
  await expect(page.getByText("Meldingen uit · alleen het scherm")).toBeVisible();
  await button(page, "Pauzeer").click();
  await page.reload();
  await button(page, "Hervat").click();
  await expect(button(page, "Gedronken")).toBeVisible();
  await expect(page.getByText("Meldingen uit · alleen het scherm")).toBeVisible();
  await button(page, "Afronden en bewaren").click();
  await button(page, "Ja, bewaar training").click();
  await page.getByRole("link", { name: "Bekijk historiek" }).click();
  await expect(page.locator("#history article")).toHaveCount(1);
  expect(starts).toHaveLength(1);
  expect(stops).toEqual([starts[0].mobilePlanId]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1")!)))
    .toMatchObject([{ carbs: 0, planned: 0, drinks: 0 }]);
});

test("one tap on a combined alert leaves the other action available and skip never logs it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.install();
  await preparePlan(page);
  await button(page, "Open livecoach").click();
  await button(page, "Start echte training").click();
  await expect(button(page, "Pauzeer")).toBeVisible();
  await page.clock.fastForward(60 * 60_000);
  const due = page.getByRole("status").filter({ hasText: "Nu gepland" });
  await expect(due).toContainText(/30 g.+150 ml/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await button(page, "Gedronken").click();
  await expect(due).toContainText("30 g");
  await expect(due).not.toContainText("ml");
  await button(page, "Dit moment overslaan").click();
  await expect(due).toHaveCount(0);
  await button(page, "Afronden en bewaren").click();
  await button(page, "Ja, bewaar training").click();
  await page.getByRole("link", { name: "Bekijk historiek" }).click();
  await expect(page.locator("#history article")).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1")!)))
    .toMatchObject([{ carbs: 0, planned: 60, drinks: 1, waterMl: 150 }]);
});

test("explicit background answers survive closing the page, are merged once and stay undone", async ({ page }) => {
  await page.clock.install();
  await preparePlan(page);
  const { starts } = await mockScheduling(page);
  await page.evaluate(() => localStorage.setItem("fuelplan.autoPush.v1", "on"));
  await button(page, "Open livecoach").click();
  await button(page, "Start echte training").click();
  await expect(page.getByText("Meldingen ingepland")).toBeVisible();
  await page.goto("/#home");
  await page.clock.fastForward(61 * 60_000);
  await page.evaluate(async planId => {
    const timer = JSON.parse(localStorage.getItem("fuelplan.timer.v1")!);
    const cache = await caches.open("fuelplan-actions-v1");
    const at = timer.anchor + 3600_000;
    const tag = "fuelplan-both-60";
    await cache.put("/__fuel/" + planId + "/" + tag, Response.json({ planId, tag, answer:"taken", at, expiresAt:at+120000 }));
  }, starts[0].mobilePlanId);
  await page.goto("/live-session");
  await expect(page.getByText(/30 g genoteerd.*150 ml/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/30 g genoteerd.*150 ml/)).toBeVisible();
  await button(page, "Laatste inname ongedaan maken").click();
  await expect(page.getByText(/30 g genoteerd.*· 0 ml/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/30 g genoteerd.*· 0 ml/)).toBeVisible();
  expect(starts).toHaveLength(1);
});

test("cycling and the bike/run leg use active time without sending a running energy request", async ({page}) => {
  await page.goto("/");
  await expect(button(page, "Open livecoach")).toBeEnabled();
  const api: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/fueling/")) api.push(r.url()); });
  await page.getByLabel("Sport", { exact:true }).selectOption("cycling");
  await page.reload();
  await expect(page.getByLabel("Sport", { exact:true })).toHaveValue("cycling");
  await page.getByRole("link",{name:"Horloges",exact:true}).click();
  await button(page,"Garmin").click();
  await page.getByText("Zonder telefoon trainen",{exact:true}).click();
  await expect(button(page, "Fietsen")).toHaveAttribute("aria-pressed","true");
  await page.getByRole("link",{name:"Home",exact:true}).click();
  await page.getByLabel("Sport", { exact:true }).selectOption("triathlon");
  await button(page,"Open livecoach").click();
  await expect(page.getByText(/Start pas na het zwemmen/)).toBeVisible();
  await button(page,"Start echte training").click();
  await button(page,"Afronden en bewaren").click();
  await button(page,"Ja, bewaar training").click();
  await page.getByRole("link",{name:"Bekijk historiek"}).click();
  await expect(page.locator("#history article")).toContainText("Triatlon");
  expect(api).toEqual([]);
});

test("heart rate is opt-in, shows actual readings only and drops expired or hidden values", async ({page}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const sensor = Object.assign(new EventTarget(), {
      value: new DataView(new Uint8Array([0,154]).buffer),
      startNotifications: async () => { sensor.dispatchEvent(new Event("characteristicvaluechanged")); }
    });
    const connection = { getPrimaryService: async () => ({ getCharacteristic: async () => sensor }),
      disconnect() { document.title = "Losgekoppeld"; } };
    const device = Object.assign(new EventTarget(), { gatt: { ...connection, connect:async () => connection } });
    Object.defineProperty(navigator, "bluetooth", { value:{ requestDevice: async () => device } });
  });
  await page.goto("/");
  await button(page,"Open livecoach").click();
  await page.getByText("Hartslag via bluetooth").click();
  await expect(page.getByText("154 bpm")).toHaveCount(0);
  await button(page,"Koppel hartslagsensor").click();
  await expect(page.getByText("154 bpm")).toBeVisible();
  await page.clock.fastForward(11000);
  await expect(page.getByText(/Geen recente meting/)).toBeVisible();
  await expect(page.getByText("154 bpm")).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document,"hidden",{value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page).toHaveTitle("Losgekoppeld");
  await expect(button(page,"Koppel hartslagsensor")).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
});
