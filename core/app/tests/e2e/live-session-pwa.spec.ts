import { expect, test } from "@playwright/test";

async function openRealPlan(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open livecoach" }).click();
  await expect(page).toHaveURL(/\/live-session/);
  await expect(page.getByRole("button", { name: "Start echte training" })).toBeVisible();
}

test("installed entry point opens Home and old empty links let users create a plan", async ({ page }) => {
  const manifest = await (await page.request.get("/manifest.json")).json();
  expect(manifest.start_url).toBe("/");
  expect(manifest.id).toBe("/live-session");
  await page.goto("/live-session");
  await expect(page.getByRole("heading", { name: "Livecoach" })).toBeVisible();
  await expect(page.getByText("FuelPlan installeren", { exact: true })).toBeVisible();
  await expect(page.getByText(/Geen actieve sessie/)).toBeVisible();
  await page.getByRole("link", {name:"Maak een trainingsplan op Home"}).click();
  await expect(page.getByRole("button", {name:"Open livecoach"})).toBeEnabled();
  await expect(page.getByRole("button", {name:"Start simulatie"})).toHaveCount(0);
});

test("permission denied state is shown after explicit permission action", async ({ page }) => {
  await page.addInitScript(() => {
    class MockNotification {
      static permission: NotificationPermission = "default";

      static async requestPermission() {
        MockNotification.permission = "denied";
        return MockNotification.permission;
      }
    }

    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: MockNotification
    });
  });

  await openRealPlan(page);
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await page.getByText("Web Push instellen", {exact:true}).click();
  await page.getByRole("button", { name: "Web Push voorbereiden" }).click();
  await page.getByRole("button", { name: "Web Push aanzetten" }).click();

  await expect(page.getByText("Toestemming geweigerd")).toBeVisible();
  await expect(
    page.getByText("Web Push is geblokkeerd. Controleer de browserinstellingen.")
  ).toBeVisible();
});

test("the offline shell works on a phone without PushManager", async ({page, context}) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, "PushManager"); });
  await openRealPlan(page);
  await page.getByText("Meldingen beheren", { exact: true }).click();
  await page.getByText("Web Push instellen", {exact:true}).click();
  await expect(page.getByText("Browser ondersteunt geen PushManager.")).toBeVisible();
  await expect(page.getByRole("button", {name: "Web Push voorbereiden"})).toBeDisabled();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine && Boolean(navigator.serviceWorker.controller));
  await page.goto("/offline-without-push");
  await expect(page.getByRole("heading", {name:"Offline"})).toBeVisible();
  await context.setOffline(false);
});

test("service worker registers on live session", async ({ page }) => {
  await page.goto("/live-session");

  await expect
    .poll(async () =>
      page.evaluate(async () => {
        if (!("serviceWorker" in navigator)) {
          return false;
        }

        const registration = await navigator.serviceWorker.getRegistration();
        return Boolean(registration);
      })
    )
    .toBe(true);
});

test("a real plan goes through Next and the Python engine and never starts by itself", async ({ page }) => {
  const calculated = page.waitForResponse(response => response.url().endsWith("/api/fueling/calculate") && response.request().method() === "POST");
  await page.goto("/");
  const response = await calculated;
  expect(response.status()).toBe(200);
  const result = (await response.json()).result;
  expect(result.timeline).toHaveLength(120);
  expect(result.triggers.map((t: {minute:number}) => t.minute)).toEqual([60]);
  await page.getByRole("button", { name: "Open livecoach" }).click();
  await expect(page.getByRole("button", { name: "Start echte training" })).toBeVisible();
  await expect(page.getByText("Meldingen uit · alleen het scherm")).toBeVisible();
  await expect(page.getByRole("button", {name:"Pauzeer"})).toHaveCount(0);
  await page.getByText(/Je tijdschema/).click();
  await expect(page.getByText("Na 60 min · 30 g")).toBeVisible();
});

test("service worker shows offline fallback for uncached navigation", async ({
  context,
  page
}) => {
  await page.goto("/live-session");
  await page.waitForFunction(async () => {
    if (!("serviceWorker" in navigator)) {
      return false;
    }

    await navigator.serviceWorker.ready;
    return Boolean(await navigator.serviceWorker.getRegistration());
  });
  await page.reload();

  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine && Boolean(navigator.serviceWorker.controller));
  await page.goto("/offline-check-route");

  await expect(page.getByRole("heading", { name: "Offline" })).toBeVisible();

  await context.setOffline(false);
});

test("push API routes reject unauthenticated public requests", async ({ request }) => {
  const subscribe = await request.post("/api/push/subscribe", {
    data: {
      endpoint: "https://push.example.test/subscription",
      keys: { p256dh: "public-key", auth: "auth-secret" }
    }
  });
  const testPush = await request.post("/api/push/test", { data: {} });
  const send = await request.post("/api/push/send", {
    data: {
      eventType: "carb",
      title: "Fuel now",
      body: "Neem 30g carbs",
      tag: "fuelplan-carb-45",
      url: "/live-session"
    }
  });
  const status = await request.post("/api/push/status", { data: {} });

  expect(subscribe.status()).toBe(401);
  expect(testPush.status()).toBe(401);
  expect(send.status()).toBe(401);
  expect(status.status()).toBe(401);
});

test("the 320px running view keeps recording accessible, and dismissing finish leaves the timer intact", async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await openRealPlan(page);
  await expect(page.getByRole("button", {name:"Plan meldingen"})).toHaveCount(0);
  await page.getByRole("button", {name:"Start echte training"}).click();
  const pause = page.getByRole("button", {name:"Pauzeer"});
  await expect(pause).toBeInViewport({ratio: 1});
  await page.getByRole("button", {name:"Noteer 30 g"}).click();
  await expect(page.getByText("30 g genoteerd", {exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const end = page.getByRole("button", {name:"Afronden en bewaren"});
  await end.click();
  const dialog = page.getByRole("dialog", {name:"Training afronden?"});
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(Math.abs(box.y + box.height / 2 - 340)).toBeLessThan(2);
  await dialog.getByRole("button", {name:"Annuleren"}).click();
  await expect(pause).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.history.v1"))).toBeNull();
  await pause.click();
  await end.click();
  await expect(dialog.getByText(/op pauze/)).toBeVisible();
  await dialog.getByRole("button", {name:"Ja, bewaar training"}).click();
  await expect(page.getByRole("heading", {name:"Training afgerond"})).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("fuelplan.history.v1")!))).toMatchObject([{carbs:30}]);
  expect(await page.evaluate(() => localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
});
