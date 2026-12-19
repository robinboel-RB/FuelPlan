import { afterEach, describe, expect, it, vi } from "vitest";
import { BlobPreconditionFailedError } from "@vercel/blob";
import {
  createServerSessionRecord, getServerSessionStore, setServerSessionStoreForTesting,
  type ServerFuelingSession
} from "@/lib/session/sessionStore";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("@vercel/blob", async (original) => ({
  ...await original<typeof import("@vercel/blob")>(), ...blob
}));

const session = createServerSessionRecord({
  installId: "install_test", deviceId: "device_test", timeline: [{minute: 30}]
});
const stopped = { ...session, status: "stopped" as const };
const claim = (value: ServerFuelingSession) => value.status === "active"
  ? { ...value, updatedAt: value.updatedAt + 1 } : value;

afterEach(() => {
  setServerSessionStoreForTesting(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("concurrent plan writes", () => {
  it("rechecks a newer Blob stop after an ETag conflict and fails closed on outages", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "fake-storage");
    const store = getServerSessionStore();
    const version = (value: ServerFuelingSession, etag: string) => ({
      statusCode: 200, stream: new Response(JSON.stringify(value)).body, blob: { etag }
    });
    blob.get.mockResolvedValueOnce(version(session, "first"))
      .mockResolvedValueOnce(version(stopped, "second"))
      .mockRejectedValueOnce(new Error("offline"));
    blob.put.mockRejectedValueOnce(new BlobPreconditionFailedError());
    expect((await store.updateSession(session.sessionId, claim))?.status).toBe("stopped");
    expect(blob.put).toHaveBeenCalledOnce();
    expect(blob.put.mock.calls[0][2]).toMatchObject({ifMatch: "first", allowOverwrite: true});
    await expect(store.getSession(session.sessionId)).rejects.toThrow("offline");
  });

  it("rechecks a newer Redis stop after an atomic comparison conflict", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://fixture.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "fake-storage");
    const requests = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: JSON.stringify(session) }))
      .mockResolvedValueOnce(Response.json({ result: 0 }))
      .mockResolvedValueOnce(Response.json({ result: JSON.stringify(stopped) }));
    vi.stubGlobal("fetch", requests);
    const store = getServerSessionStore();
    expect((await store.updateSession(session.sessionId, claim))?.status).toBe("stopped");
    const calls = requests.mock.calls.map(([, options]) => JSON.parse(options.body));
    expect(calls.map(call => call[0])).toEqual(["GET", "EVAL", "GET"]);
    expect(calls[1][5]).toBe(JSON.stringify(session));
  });

  it("cannot overwrite a stopped plan by resubmitting the same ID", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
    const store = getServerSessionStore();
    expect(await store.saveSession(stopped)).toBe(stopped);
    expect(await store.saveSession(session)).toBeNull();
    expect((await store.getSession(session.sessionId))?.status).toBe("stopped");
  });
});
