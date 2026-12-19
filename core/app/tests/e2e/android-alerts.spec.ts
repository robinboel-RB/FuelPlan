import { expect, test, type Page } from "@playwright/test";

test.use({
  viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36"
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function mockPhone(page: Page, permission: NotificationPermission = "granted") {
  await page.addInitScript(permission => {
    Object.defineProperty(Notification, "permission", { get: () => permission });
    Object.defineProperty(ServiceWorkerRegistration.prototype, "pushManager", {
      get: () => ({
        getSubscription: async () => permission === "granted" ? {
          toJSON: () => ({ endpoint: "https://push.example.test/device", keys: {auth:"a", p256dh:"b"} })
        } : null
      })
    });
  }, permission);
  await page.route("**/api/push/subscribe", route =>
    route.fulfill({ json: { ok: true, status: "active", storageMode: "blob" } }));
  await page.route("**/api/session/status**", route =>
    route.fulfill({ json: { ok: true, readiness: { ok: true, hasActiveSubscription: true, missing: [] } } }));
  const requests: { body: { mobilePlanId: string; watchTest: string }; authenticated: boolean }[] = [];
  const stops: string[] = [];
  await page.route("**/api/session/start", route => {
    const body = route.request().postDataJSON();
    const headers = route.request().headers();
    requests.push({ body, authenticated: ["install-id", "device-id", "install-secret"].every(
      key => Boolean(headers["x-fuelplan-" + key])) });
    const tag = "fuelplan-watch-" + body.watchTest + "-" + body.mobilePlanId.slice(7);
    return route.fulfill({ json: {
      ok: true, sessionId: body.mobilePlanId, status: "active", scheduledEventCount: 1,
      events: [{ eventType: "watch-test", tag, triggerAt: Date.now() + 30_000, delaySeconds: 30 }]
    } });
  });
  await page.route("**/api/session/stop", route => {
    stops.push(route.request().postDataJSON().sessionId);
    return route.fulfill({ json: { ok: true, status: "stopped" } });
  });
  return { requests, stops };
}

async function startTest(page: Page, label: string) {
  await page.goto("/?private=example#log");
  await button(page, label).click();
  await button(page, "Verder naar meldingen").click();
  await button(page, "Verder naar je horloge").click();
  await button(page, "Naar de test").click();
  await button(page, "Start test van 30 seconden").click();
  await expect(button(page, "Annuleer test")).toBeVisible();
}

async function noTraining(page: Page) {
  expect(await page.evaluate(() => ["timer", "serverPlan", "history"].map(
    key => localStorage.getItem("fuelplan." + key + ".v1")))).toEqual([null, null, null]);
  await expect(page.locator("a[href^='intent:'], a[href$='.apk']")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
}

for (const [label, watchTest] of [
  ["Galaxy Watch", "galaxy"], ["Garmin", "garmin"], ["COROS", "coros"]
] as const) {
  test(label + " uses one app, restores a pending test and asks for explicit opt-in", async ({ page }) => {
    const { requests } = await mockPhone(page);
    await startTest(page, label);
    expect(requests).toEqual([{
      body: { mobilePlanId: expect.stringMatching(/^mobile_[a-f0-9]{32}$/), watchTest }, authenticated: true
    }]);
    await noTraining(page);
    await page.reload();
    await expect(button(page, label)).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "Annuleer test")).toBeVisible();
    await expect(button(page, "Gebruik bij trainingen")).toHaveCount(0);
    // Simulate the worker's local receipt. No subscription or hardware is contacted.
    const tag = "fuelplan-watch-" + watchTest + "-" + requests[0].body.mobilePlanId.slice(7);
    await page.evaluate(async tag => {
      const cache = await caches.open("fuelplan-wrist-v1");
      await cache.put("/__wrist/" + tag, new Response(JSON.stringify({ code: "0342", at: Date.now() })));
    }, tag);
    const code = page.getByLabel("Code op je horloge");
    await code.fill("1234");
    await button(page, "Bevestig code").click();
    await expect(page.getByText(/Die code klopt niet/)).toBeVisible();
    await code.fill("0342");
    await button(page, "Bevestig code").click();
    const enable = button(page, "Gebruik bij trainingen");
    await expect(enable).toBeVisible();
    const optedIn = () => page.evaluate(() => localStorage.getItem("fuelplan.autoPush.v1"));
    expect(await optedIn()).not.toBe("on");
    await enable.click();
    await expect.poll(optedIn).toBe("on");
    expect(requests).toHaveLength(1);
    await noTraining(page);
  });
}

test("cancel stops only this watch test", async ({ page }) => {
  const { requests, stops } = await mockPhone(page);
  await startTest(page, "Garmin");
  await button(page, "Annuleer test").click();
  await expect.poll(() => stops).toEqual([requests[0].body.mobilePlanId]);
  await expect(button(page, "Annuleer test")).toHaveCount(0);
  await noTraining(page);
});

test("blocked permission provides help without scheduling a test", async ({ page }) => {
  const { requests } = await mockPhone(page, "denied");
  await page.goto("/#log");
  await button(page, "Verder naar meldingen").click();
  await expect(page.getByRole("main")).toContainText(/geweigerd|geblokkeerd|instellingen/i);
  await expect(button(page, "Verder naar je horloge").filter({ visible: true }).and(page.locator(":enabled"))).toHaveCount(0);
  expect(requests).toHaveLength(0);
  await noTraining(page);
});

test("an outstanding server stop in another tab blocks test scheduling", async ({ page, context }) => {
  await page.goto("/#log");
  await expect(button(page, "Verder naar meldingen")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/#log");
  await other.evaluate(() => localStorage.setItem("fuelplan.serverPlan.v1", JSON.stringify({state:"stopping"})));
  await expect(page.getByText(/Rond eerst je webtraining af/)).toBeVisible();
  await expect(button(page, "Start test van 30 seconden")).toHaveCount(0);
  await other.evaluate(() => {
    localStorage.setItem("fuelplan.timer.v1", JSON.stringify({anchor:null}));
    localStorage.removeItem("fuelplan.serverPlan.v1");
  });
  await expect(page.getByText("Controleer je sessie")).toBeVisible();
  await expect(button(page, "Start test van 30 seconden")).toHaveCount(0);
});

test("the installation offer survives navigation from Home and is used once", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "Open livecoach")).toBeVisible();
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => { document.body.dataset.prompt = (document.body.dataset.prompt ?? "") + "1"; },
      userChoice: Promise.resolve({ outcome: "dismissed" })
    });
    window.dispatchEvent(event);
  });
  await page.getByRole("link", {name: "Horloges", exact: true}).click();
  await button(page, "FuelPlan installeren").click();
  await expect(page.locator("body")).toHaveAttribute("data-prompt", "1");
  await expect(page.getByText(/Installatie geannuleerd/)).toBeVisible();
  await expect(button(page, "Verder naar meldingen")).toBeEnabled();
  await noTraining(page);
});

test("switching watches keeps phone setup and restores each watch's own progress", async ({ page }) => {
  const { requests } = await mockPhone(page);
  await page.goto("/#log");
  await button(page, "Verder naar meldingen").click();
  await button(page, "Verder naar je horloge").click();
  await button(page, "COROS").click();
  await expect(page.getByRole("main")).toContainText("System → Workout Interface → Msg. & Call Alerts → ON");
  await page.reload();
  await expect(button(page, "COROS")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Naar de test")).toBeVisible();
  await button(page, "Terug").click();
  await button(page, "Galaxy Watch").click();
  await expect(page.getByRole("main")).toContainText("Galaxy Wearable");
  await button(page, "COROS").click();
  await expect(button(page, "Verder naar je horloge")).toBeVisible();
  expect(requests).toHaveLength(0);
  await noTraining(page);
});
