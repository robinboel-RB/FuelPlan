import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import { hasUpstashConfig, upstashCommand } from "@/lib/push/upstash";

interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

const localBuckets = new Map<string, { count: number; resetAt: number }>();

type Bucket = { count: number; resetAt: number };

// Use the same durable store as sessions and subscriptions. Bounded sharding
// keeps the number of files constant even when installation IDs rotate.
// Never persist the input (which may identify an installation or an address).
async function blobLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const digest = createHash("sha256").update(key).digest("hex");
  const path = "fuelplan/limits/v1/" + digest.slice(0, 2) + ".json";
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await get(path, { access: "private", useCache: false });
    if (current && (current.statusCode !== 200 || !current.blob.etag)) {
      throw new Error("Missing rate-limit version");
    }
    const now = Date.now();
    const buckets: Record<string, Bucket> = current ? await new Response(current.stream).json() : {};
    if (!buckets || typeof buckets !== "object" || Array.isArray(buckets)) {
      throw new Error("Invalid rate-limit data");
    }
    for (const [id, value] of Object.entries(buckets)) {
      if (value.resetAt <= now) delete buckets[id];
    }
    const active = buckets[digest];
    if (active && active.count >= limit) {
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((active.resetAt - now) / 1000)) };
    }
    if (!active && Object.keys(buckets).length >= 512) {
      return { ok: false, retryAfterSeconds: 30 };
    }
    buckets[digest] = active ? { ...active, count: active.count + 1 } :
      { count: 1, resetAt: now + windowSeconds * 1000 };
    try {
      await put(path, JSON.stringify(buckets), {
        access: "private", contentType: "application/json", addRandomSuffix: false,
        allowOverwrite: !!current, ifMatch: current?.blob.etag
      });
      return { ok: true, retryAfterSeconds: 0 };
    } catch (error) {
      // A concurrent first write or changed ETag requires a fresh read.
      // Do not switch to a per-process quota on storage failure.
      if (attempt === 2) throw error;
    }
  }
  throw new Error("Rate-limit update failed");
}

export async function checkPushRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const safeKey = key.replace(/[^a-zA-Z0-9:_-]/g, "_").slice(0, 160);

  if (process.env.BLOB_READ_WRITE_TOKEN) return blobLimit(safeKey, limit, windowSeconds);

  if (hasUpstashConfig()) {
    const redisKey = `fuelplan:push:rate:${safeKey}`;
    const count = Number(await upstashCommand<number>(["INCR", redisKey]));

    if (count === 1) {
      await upstashCommand<number>(["EXPIRE", redisKey, windowSeconds]);
    }

    return {
      ok: count <= limit,
      retryAfterSeconds: windowSeconds
    };
  }

  const now = Date.now();
  const resetAt = now + windowSeconds * 1000;
  const bucket = localBuckets.get(safeKey);

  if (!bucket || bucket.resetAt <= now) {
    localBuckets.set(safeKey, { count: 1, resetAt });
    return { ok: true, retryAfterSeconds: windowSeconds };
  }

  bucket.count += 1;

  return {
    ok: bucket.count <= limit,
    retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000)
  };
}
