const SW_VERSION = "fuelplan-pwa-v11";
const APP_SHELL_CACHE = `${SW_VERSION}-app-shell`;
const STATIC_CACHE = `${SW_VERSION}-static`;
const OFFLINE_URL = "/offline";
const WRIST_CACHE = "fuelplan-wrist-v1";
const WRIST_RECEIPT_TTL = 5 * 60 * 1000;
const WRIST_NAMES = { garmin: "Garmin", coros: "COROS", galaxy: "Galaxy Watch", apple: "Apple Watch", mirror: "FuelPlan" };
const pendingWatchTests = new Map();
const ACTION_CACHE = "fuelplan-actions-v1";
const ACTION_TAG = /^fuelplan-(carb|drink|both)-[1-9][0-9]{0,3}$/;
const MOBILE_PLAN = /^mobile_[a-f0-9]{32}$/;

const APP_SHELL_URLS = [
  "/",
  "/live-session",
  OFFLINE_URL,
  "/trail.webp",
  "/manifest.json",
  "/icons/fuelplan-icon-192.png",
  "/icons/fuelplan-icon-512.png",
  "/icons/fuelplan-maskable-512.png",
  "/icons/fuelplan-badge.svg"
];

// Only store the static, same-origin shell. Never cache an authentication redirect,
// a personalized API response, a Next flight request or a failed navigation.
async function installOfflineShell() {
  const shell = await caches.open(APP_SHELL_CACHE);
  const assets = await caches.open(STATIC_CACHE);
  const scripts = new Set();
  await Promise.all(APP_SHELL_URLS.map(async path => {
    const response = await fetch(path, { cache: "reload", redirect: "error" });
    if (!response.ok || response.redirected) throw Error("App shell unavailable");
    if (response.headers.get("content-type")?.includes("text/html")) {
      const html = await response.clone().text();
      for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css)(?:\?dpl=[A-Za-z0-9_-]+)?)"/g)) {
        // Only immutable production bundles, never HMR URLs or external requests.
        if (/-[0-9a-f]{8,}\.js$|\/[0-9a-f]{8,}\.css$/.test(match[1].split("?")[0])) scripts.add(match[1]);
      }
    }
    await shell.put(path, response);
  }));
  // Production assets may carry Vercel's deployment id. Preserve it on the cache key.
  await Promise.all(Array.from(scripts, async path => {
    const url = new URL(path, self.location.origin);
    if (url.origin !== self.location.origin || !url.pathname.startsWith("/_next/static/")) return;
    const response = await fetch(url, { redirect: "error" });
    if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
      throw Error("App bundle unavailable");
    }
    await assets.put(url, response);
  }));
  await self.skipWaiting();
}

self.addEventListener("install", event => event.waitUntil(installOfflineShell()));

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName.startsWith("fuelplan-pwa-") && !cacheName.startsWith(SW_VERSION))
            .map((cacheName) => caches.delete(cacheName))
        )
      )
      .then(() => self.clients.claim())
      .then(() => caches.open(WRIST_CACHE).then(pruneWatchReceipts).catch(() => {}))
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  // Neither session status nor local receipts belong in the offline shell.
  if (/^\/(api|apps|__wrist|__fuel)(\/|$)/.test(new URL(request.url).pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isStaticAssetRequest(request)) {
    event.respondWith(cacheFirstStaticAsset(request));
  }
});

self.addEventListener("push", (event) => {
  const payload = readPushPayload(event);
  if (Number.isFinite(payload.expiresAt) && Date.now() >= payload.expiresAt) return;
  if (typeof payload.tag === "string" && payload.tag.startsWith("fuelplan-watch-")) {
    const watch = /^fuelplan-watch-(garmin|coros|galaxy|apple|mirror)-[a-f0-9]{32}$/.exec(payload.tag)?.[1];
    if (!watch || payload.url !== "/#log" || !Number.isFinite(payload.expiresAt)) return;
    // Share one notification across concurrent deliveries, even before cache.put resolves.
    if (!pendingWatchTests.has(payload.tag)) {
      const task = showWatchTest(payload, watch).finally(() => pendingWatchTests.delete(payload.tag));
      pendingWatchTests.set(payload.tag, task);
    }
    event.waitUntil(pendingWatchTests.get(payload.tag));
    return;
  }
  const title = payload.title || "Fuel now";
  const url = payload.url || "/live-session";

  const notificationOptions = {
    body: payload.body || "Volgende actie volgt straks",
    icon: payload.icon || "/icons/fuelplan-icon-192.png",
    badge: payload.badge || "/icons/fuelplan-badge.svg",
    tag: payload.tag || "fuelplan-live",
    data: { url },
    requireInteraction: Boolean(payload.requireInteraction)
  };

  const kind = ACTION_TAG.exec(payload.tag)?.[1];
  if (kind && MOBILE_PLAN.test(payload.planId) && url === "/live-session" && Number.isFinite(payload.expiresAt)) {
    notificationOptions.data = { url, planId: payload.planId, tag: payload.tag, expiresAt: payload.expiresAt };
    notificationOptions.actions = [
      { action: "taken", title: kind === "carb" ? "30 g genomen" : kind === "both" ? "Beide genomen" : "Gedronken" },
      { action: "skip", title: "Overslaan" }
    ];
  }
  event.waitUntil(self.registration.showNotification(title, notificationOptions));
});

async function showWatchTest({ tag, expiresAt }, watch) {
  const cache = await caches.open(WRIST_CACHE);
  const key = "/__wrist/" + tag;
  if (await cache.match(key) || Date.now() >= expiresAt) return;
  // Put the code first for watches that truncate the notification title.
  const code = String(1000 + self.crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
  await self.registration.showNotification(`${code} · ${WRIST_NAMES[watch]}`, {
    body: `Vul code ${code} in bij je horlogetest in FuelPlan.`,
    icon: "/icons/fuelplan-icon-192.png",
    badge: "/icons/fuelplan-badge.svg",
    tag,
    data: { url: "/#log" }
  });
  // Confirms display by the phone, not receipt on the paired watch.
  await cache.put(key, new Response(JSON.stringify({ code, at: Date.now() }), {
    headers: { "Content-Type": "application/json" }
  }));
  await pruneWatchReceipts(cache).catch(() => {});
}

async function pruneWatchReceipts(cache) {
  const cutoff = Date.now() - WRIST_RECEIPT_TTL;
  await Promise.all((await cache.keys()).map(async key => {
    const response = await cache.match(key);
    if (!response) return;
    const receipt = await response.json().catch(() => null);
    if (!Number.isFinite(receipt?.at) || receipt.at <= cutoff) await cache.delete(key);
  }));
}

async function saveAnswer(data, answer) {
  const { planId, tag, expiresAt } = data;
  const at = Date.now();
  if (!MOBILE_PLAN.test(planId) || !ACTION_TAG.test(tag) || !Number.isFinite(expiresAt) ||
      at >= expiresAt || data.url !== "/live-session") return;
  const cache = await caches.open(ACTION_CACHE);
  const path = "/__fuel/" + planId + "/" + tag;
  if (await cache.match(path)) return;
  await cache.put(path, Response.json({ planId, tag, answer, at, expiresAt }));
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of clients) client.postMessage({ type: "fuelplan-answer" });
  // Bound retention even if the user discards the original training.
  for (const key of await cache.keys()) {
    const saved = await cache.match(key);
    const previous = await saved?.json().catch(() => null);
    if (!previous?.at || at - previous.at > 73 * 3600000) await cache.delete(key);
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "taken" || event.action === "skip") {
    event.waitUntil(saveAnswer(event.notification.data || {}, event.action)
      .catch(() => self.clients.openWindow(new URL("/live-session", self.location.origin).href)));
    return;
  }

  const targetUrl = new URL(
    event.notification.data?.url || "/live-session",
    self.location.origin
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        const target = new URL(targetUrl);

        for (const client of clientList) {
          const clientUrl = new URL(client.url);

          if (clientUrl.origin === target.origin && clientUrl.pathname === target.pathname && "focus" in client) {
            if (target.hash && target.hash !== clientUrl.hash) {
              if (!client.navigate) continue;
              const navigated = await client.navigate(targetUrl);
              if (navigated) return navigated.focus();
              continue;
            }
            return client.focus();
          }
        }

        return self.clients.openWindow(targetUrl);
      })
  );
});

function readPushPayload(event) {
  if (!event.data) {
    return {};
  }

  try {
    return event.data.json();
  } catch {
    return { title: "Fuel now", body: event.data.text() };
  }
}

async function offlineNavigation(request) {
  const cache = await caches.open(APP_SHELL_CACHE);
  const url = new URL(request.url);
  // An uncached address must not be treated as a successful app navigation.
  const page = url.origin === self.location.origin && APP_SHELL_URLS.includes(url.pathname)
    ? await cache.match(url.pathname) : undefined;
  return page || (await cache.match(OFFLINE_URL)) || Response.error();
}

async function networkFirstNavigation(request) {
  if (self.navigator.onLine === false) return offlineNavigation(request);
  try {
    const response = await fetch(request);
    const url = new URL(request.url);
    if (response.ok && !response.redirected && !url.search && url.origin === self.location.origin &&
        APP_SHELL_URLS.includes(url.pathname) && response.headers.get("content-type")?.includes("text/html")) {
      const cache = await caches.open(APP_SHELL_CACHE);
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return offlineNavigation(request);
  }
}

async function cacheFirstStaticAsset(request) {
  const cachedResponse = await caches.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  const response = await fetch(request);
  const cache = await caches.open(STATIC_CACHE);
  if (response.ok && !response.redirected) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

function isStaticAssetRequest(request) {
  const url = new URL(request.url);

  const versioned = url.pathname.startsWith("/_next/static/") && /^\?dpl=[A-Za-z0-9_-]+$/.test(url.search);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || (url.search && !versioned)) {
    return false;
  }

  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json" ||
    /\.(?:css|js|png|jpg|jpeg|svg|webp|gif|ico|woff2?)$/i.test(url.pathname)
  );
}
