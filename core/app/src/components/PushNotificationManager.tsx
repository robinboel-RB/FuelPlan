"use client";

import { useEffect, useMemo, useState } from "react";
import { getPushAuthHeaders } from "@/lib/push/clientIdentity";

type PushStatus =
  | "unsupported"
  | "install-required"
  | "permission-default"
  | "permission-denied"
  | "subscribed"
  | "unsubscribed"
  | "error";

type PushPlatform = "android" | "ios" | "desktop" | "unknown";

interface PushApiSummary {
  ok: boolean;
  error?: string;
  storageMode?: "blob" | "upstash" | "memory";
  hasServerSubscription?: boolean;
  status?: string;
  total?: number;
  successful?: number;
  failed?: number;
  removed?: number;
  lastSuccessAt?: number;
  lastFailureAt?: number;
  failureCount?: number;
}

const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

export function PushNotificationManager({ onChange, locked }: { onChange?: () => void; locked?: boolean }) {
  const [status, setStatus] = useState<PushStatus>("permission-default");
  const [message, setMessage] = useState("Push status wordt gecontroleerd.");
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [hasSeenPrePermission, setHasSeenPrePermission] = useState(false);
  const [serverStorageMode, setServerStorageMode] = useState<string>("unknown");
  const [hasServerSubscription, setHasServerSubscription] = useState(false);

  const [platform, setPlatform] = useState<PushPlatform>("unknown");
  useEffect(() => { setPlatform(detectPlatform()); }, []);
  const support = useMemo(() => getPushSupport(platform), [platform]);

  useEffect(() => {
    if (platform === "unknown") return;
    // The app shell must stay available without an enabled Web Push service.
    // The configured path registers the same worker in syncExistingSubscription.
    if ((!support.isSupported || !vapidPublicKey) && "serviceWorker" in navigator) {
      void registerServiceWorker().catch(() => {
        setMessage("Offlinepagina niet beschikbaar. Controleer je verbinding en herlaad de pagina.");
      });
    }
    if (!support.isSupported) {
      setStatus(support.status);
      setMessage(support.reason);
      return;
    }

    if (!vapidPublicKey) {
      setStatus("error");
      setMessage("Servermeldingen zijn niet ingesteld. Je kan de telefoontimer blijven gebruiken.");
      return;
    }

    void syncExistingSubscription();
  }, [platform, support.isSupported, support.reason, support.status]);

  const enablePush = async () => {
    if (!hasSeenPrePermission) {
      setHasSeenPrePermission(true);
      setStatus("permission-default");
      setMessage(
        "Geef nu toestemming voor meldingen op dit toestel."
      );
      return;
    }

    setIsBusy(true);
    setMessage("Toestemming aanvragen…");

    try {
      if (!support.isSupported) {
        setStatus(support.status);
        setMessage(support.reason);
        return;
      }

      if (!vapidPublicKey) {
        setStatus("error");
        setMessage("Servermeldingen zijn niet ingesteld. Je kan de telefoontimer blijven gebruiken.");
        return;
      }

      const permission = await Notification.requestPermission();

      if (permission === "denied") {
        setStatus("permission-denied");
        setMessage("Web Push is geblokkeerd. Controleer de browserinstellingen.");
        recordClientPushTelemetry("permission_denied");
        return;
      }

      if (permission !== "granted") {
        setStatus("permission-default");
        setMessage("Sta meldingen toe om Web Push te testen.");
        return;
      }

      const registration = await registerServiceWorker();
      const existing = await registration.pushManager.getSubscription();
      const applicationServerKey = getVapidApplicationServerKey();
      const nextSubscription =
        existing ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        }));

      const response = await ensureServerSubscription(nextSubscription);

      if (!response.ok) {
        throw new Error(response.error || "Subscribe failed");
      }

      setSubscription(nextSubscription);
      setStatus("subscribed");
      setMessage("Web Push is ingesteld voor dit toestel.");
      onChange?.();
      recordClientPushTelemetry("subscribe_success");
    } catch (error) {
      setStatus("error");
      setMessage(`Push subscription failed: ${formatPushError(error)}`);
      recordClientPushTelemetry("subscribe_failure");
    } finally {
      setIsBusy(false);
    }
  };

  const disablePush = async () => {
    setIsBusy(true);
    setMessage("Web Push uitschakelen.");

    try {
      const registration = await navigator.serviceWorker.ready;
      const activeSubscription =
        subscription || (await registration.pushManager.getSubscription());

      await postJson<PushApiSummary>("/api/push/unsubscribe", {}, getPushAuthHeaders());

      if (activeSubscription) {
        await activeSubscription.unsubscribe();
      }

      setSubscription(null);
      setHasServerSubscription(false);
      setStatus("unsubscribed");
      setMessage("Web Push staat uit.");
      onChange?.();
    } catch (error) {
      setStatus("error");
      setMessage(`Disable push failed: ${formatPushError(error)}`);
    } finally {
      setIsBusy(false);
    }
  };

  const sendTestPush = async () => {
    setIsBusy(true);
    setMessage("Test push versturen.");

    try {
      const registration = await navigator.serviceWorker.ready;
      const activeSubscription =
        subscription || (await registration.pushManager.getSubscription());

      if (!activeSubscription) {
        setStatus("unsubscribed");
        setMessage("Geen actief abonnement.");
        return;
      }

      const syncResult = await ensureServerSubscription(activeSubscription);

      if (!syncResult.ok) {
        throw new Error(syncResult.error || "Server subscription sync failed");
      }

      const result = await postJson<PushApiSummary>(
        "/api/push/test",
        { subscription: activeSubscription.toJSON() },
        getPushAuthHeaders()
      );

      if (!result.ok || (result.successful ?? 0) < 1) {
        throw new Error(result.error || "Test push failed");
      }

      setSubscription(activeSubscription);
      setStatus("subscribed");
      setMessage("Testmelding verzonden. Controleer de ontvangst.");
    } catch (error) {
      setStatus("error");
      setMessage(`Push send failed: ${formatPushError(error)}`);
    } finally {
      setIsBusy(false);
    }
  };

  async function syncExistingSubscription() {
    try {
      const registration = await registerServiceWorker();
      const existing = await registration.pushManager.getSubscription();

      setSubscription(existing);

      if (Notification.permission === "denied") {
        setStatus("permission-denied");
        setMessage("Web Push is geblokkeerd. Controleer de browserinstellingen.");
        return;
      }

      if (existing) {
        const response = await ensureServerSubscription(existing);

        if (!response.ok) {
          setStatus("error");
          setMessage(
            `Browser subscription bestaat, maar server sync failed: ${
              response.error || "unknown server error"
            }`
          );
          return;
        }

        setStatus("subscribed");
        setMessage("Web Push is ingesteld voor dit toestel.");
        onChange?.();
        return;
      }

      const response = await postJson<PushApiSummary>(
        "/api/push/status",
        {},
        getPushAuthHeaders()
      ).catch(() => null);

      if (response?.ok) {
        updateServerState(response);
      }

      setStatus(Notification.permission === "default" ? "permission-default" : "unsubscribed");
      setMessage(
        Notification.permission === "default"
          ? "Zet Web Push aan om achtergrondmeldingen te testen."
          : "Meldingen zijn toegestaan. Stel Web Push nog in."
      );
    } catch (error) {
      setStatus("error");
      setMessage(`Service worker registratie mislukt: ${formatPushError(error)}`);
    }
  }

  const httpsHint = platform === "unknown" ? "" : getHttpsHint();
  return <div className="space-y-3 rounded-xl bg-slate-950/60 p-4">
    <h3 className="font-semibold">{formatStatus(status)}</h3>
    <p className="fp-copy" role="status">{message}</p>
    {httpsHint && <p className="fp-notice">{httpsHint}</p>}
    {serverStorageMode === "memory" && <p className="fp-copy">Tijdelijke serveropslag. Alleen voor tests.</p>}
    {hasServerSubscription && <p className="fp-copy">Dit toestel is bij de server geregistreerd.</p>}
    {status !== "subscribed" && <button type="button" className="fp-secondary w-full" onClick={enablePush}
      disabled={!vapidPublicKey || isBusy || locked || status === "unsupported" || status === "permission-denied" || status === "install-required"}>
      {hasSeenPrePermission ? "Web Push aanzetten" : "Web Push voorbereiden"}
    </button>}
    {status === "subscribed" && <button className="fp-secondary w-full" disabled={isBusy} onClick={sendTestPush}>Stuur testmelding</button>}
    {subscription && <button className="fp-text-link" disabled={isBusy || locked} onClick={disablePush}>Web Push uitzetten</button>}
  </div>;

  async function ensureServerSubscription(activeSubscription: PushSubscription) {
    const response = await postJson<PushApiSummary>(
      "/api/push/subscribe",
      { subscription: activeSubscription.toJSON() },
      getPushAuthHeaders()
    );

    updateServerState(response);
    return response;
  }

  function updateServerState(response: PushApiSummary) {
    if (response.storageMode) {
      setServerStorageMode(response.storageMode);
    }

    if (typeof response.hasServerSubscription === "boolean") {
      setHasServerSubscription(response.hasServerSubscription);
      return;
    }

    if (response.ok && response.status) {
      setHasServerSubscription(true);
    }
  }
}

function getPushSupport(platform: PushPlatform): {
  isSupported: boolean;
  reason: string;
  status: PushStatus;
} {
  if (typeof window === "undefined") {
    return {
      isSupported: false,
      reason: "Browseromgeving niet beschikbaar.",
      status: "unsupported"
    };
  }

  if (platform === "ios" && !isStandaloneDisplay()) {
    return {
      isSupported: false,
      reason: "Installeer FuelPlan eerst op iOS via Voeg toe aan beginscherm.",
      status: "install-required"
    };
  }

  if (!("serviceWorker" in navigator)) {
    return {
      isSupported: false,
      reason: "Service worker niet beschikbaar.",
      status: "unsupported"
    };
  }

  if (!("PushManager" in window)) {
    return {
      isSupported: false,
      reason: "Browser ondersteunt geen PushManager.",
      status: "unsupported"
    };
  }

  if (!("Notification" in window)) {
    return {
      isSupported: false,
      reason: "Browser ondersteunt geen notifications.",
      status: "unsupported"
    };
  }

  return { isSupported: true, reason: "", status: "permission-default" };
}

function detectPlatform(): PushPlatform {
  if (typeof window === "undefined") {
    return "unknown";
  }

  const userAgent = window.navigator.userAgent.toLowerCase();
  const isIos =
    /iphone|ipad|ipod/.test(userAgent) ||
    (userAgent.includes("mac") && "ontouchend" in document);

  if (isIos) {
    return "ios";
  }

  if (userAgent.includes("android")) {
    return "android";
  }

  return "desktop";
}

function isStandaloneDisplay() {
  if (typeof window === "undefined") {
    return false;
  }

  const navigatorWithStandalone = window.navigator as Navigator & {
    standalone?: boolean;
  };

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    navigatorWithStandalone.standalone === true
  );
}

function getHttpsHint() {
  if (typeof window === "undefined") {
    return "";
  }

  const isLocalhost = ["localhost", "127.0.0.1"].includes(window.location.hostname);

  if (window.location.protocol !== "https:" && !isLocalhost) {
    return "Echte push op mobile vereist HTTPS. Test dit via de Vercel URL.";
  }

  return "";
}

async function registerServiceWorker() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

async function postJson<T>(
  url: string,
  body: unknown,
  extraHeaders: Record<string, string>
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify(body)
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(payload?.error || `HTTP ${response.status}`);
  }

  if (!payload) {
    throw new Error("Invalid JSON response");
  }

  return payload;
}

function getVapidApplicationServerKey() {
  const key = urlBase64ToUint8Array(vapidPublicKey);

  if (key.byteLength !== 65) {
    throw new Error(
      `Invalid VAPID public key (${key.byteLength} bytes). Expected 65 bytes.`
    );
  }

  return key;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = `${base64String}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
}

function formatPushError(error: unknown) {
  if (error instanceof DOMException) {
    return `${error.name}: ${error.message}`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "unknown error";
}

function recordClientPushTelemetry(event: string) {
  if (process.env.NODE_ENV !== "production") {
    console.info("[fuelplan-push-client]", event);
  }
}

function formatStatus(status: PushStatus) {
  return {
    "unsupported": "Niet ondersteund", "install-required": "Installeer eerst de app",
    "permission-default": "Toestemming nodig", "permission-denied": "Toestemming geweigerd",
    "subscribed": "Web Push actief", "unsubscribed": "Nog geen abonnement", "error": "Web Push niet beschikbaar"
  }[status];
}
