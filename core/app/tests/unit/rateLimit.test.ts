import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPushRateLimit } from "@/lib/push/rateLimit";

const store = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), redis: vi.fn() }));
vi.mock("@vercel/blob", () => ({ get: store.get, put: store.put }));
vi.mock("@/lib/push/upstash", () => ({ hasUpstashConfig: () => true, upstashCommand: store.redis }));

describe("quotas shared by notifications and watch imports", () => {
  beforeEach(() => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
    vi.useFakeTimers({ toFake: ["Date"] });
    const data = new Map<string, { etag: string; value: string }>();
    store.get.mockImplementation(async (path: string) => {
      const row = data.get(path);
      return row ? { statusCode: 200, blob: { etag: row.etag }, stream: new Response(row.value).body } : null;
    });
    let count = 0;
    store.put.mockImplementation(async (path: string, value: string, options: { ifMatch?: string; allowOverwrite: boolean }) => {
      if (data.get(path)?.etag !== options.ifMatch || options.allowOverwrite !== data.has(path)) throw Error("changed");
      data.set(path, { etag: String(++count), value });
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it("uses private Blob even with stale Redis settings, keeps identities out and resets limits", async () => {
    const check = () => checkPushRateLimit("coros:privateId", 2, 60);
    expect((await check()).ok).toBe(true);
    expect((await check()).ok).toBe(true);
    expect(await check()).toEqual({ ok: false, retryAfterSeconds: 60 });
    expect(store.put).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(store.put.mock.calls)).not.toContain("privateId");
    expect(store.put.mock.calls[0][2]).toMatchObject({ access: "private", allowOverwrite: false });
    expect(store.get.mock.calls[0][1]).toEqual({ access: "private", useCache: false });
    vi.advanceTimersByTime(60001);
    expect((await check()).ok).toBe(true);
    expect(store.redis).not.toHaveBeenCalled();
  });

  it("rechecks quota after simultaneous writes and isolates a different operation", async () => {
    const check = () => checkPushRateLimit("watch-test:test-user", 1, 60);
    const results = await Promise.all([check(), check()]);
    expect(results.filter(x => x.ok)).toHaveLength(1);
    expect((await checkPushRateLimit("status:test-user", 1, 60)).ok).toBe(true);
  });

  it("does not grant a request when the shared counter could not be saved", async () => {
    store.put.mockRejectedValue(Error("unavailable"));
    await expect(checkPushRateLimit("status:001", 5, 60)).rejects.toThrow("unavailable");
    expect(store.redis).not.toHaveBeenCalled();
  });

  it("retains Redis for installations configured without Blob", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    store.redis.mockResolvedValue(10);
    expect((await checkPushRateLimit("subscribe:002", 2, 60)).ok).toBe(false);
    expect(store.get).not.toHaveBeenCalled();
  });
});
