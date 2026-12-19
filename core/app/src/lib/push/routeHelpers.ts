import { assertOwnsSubscription, type PushRequestAuth } from "@/lib/push/auth";
import type {
  PushSubscriptionStore,
  StoredPushSubscription
} from "@/lib/push/subscriptions";
import { isActiveSubscription, parsePushSubscription } from "@/lib/push/subscriptions";

export function isSimulationRequest(body: unknown) {
  if (!body || typeof body !== "object") return false;
  const request = body as Record<string, unknown>;
  return Boolean(request.simulation || request.demo || (request.mode != null && request.mode !== "live"));
}

export async function resolveTargetSubscriptions({
  auth,
  body,
  isAdmin,
  scope,
  store
}: {
  auth: PushRequestAuth | null;
  body?: unknown;
  isAdmin: boolean;
  scope: unknown;
  store: PushSubscriptionStore;
}): Promise<StoredPushSubscription[]> {
  if (isSimulationRequest(body)) return [];
  if (scope === "all" && isAdmin) {
    return (await store.listActive(100)).filter(isActiveSubscription);
  }

  if (!auth) {
    return [];
  }

  const record = await store.getByOwner(auth.installId, auth.deviceId);

  if (record && isActiveSubscription(record) && assertOwnsSubscription(record.secretHash, auth.installSecretHash)) {
    return [record];
  }

  if (record) {
    return [];
  }

  const subscription = parsePushSubscription(
    body && typeof body === "object" && "subscription" in body
      ? (body as { subscription?: unknown }).subscription
      : null
  );

  if (!subscription) {
    return [];
  }

  const stored = await store.upsert({
    installId: auth.installId,
    deviceId: auth.deviceId,
    secretHash: auth.installSecretHash,
    subscription
  });

  return [stored];
}
