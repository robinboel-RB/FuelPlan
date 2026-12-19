import { createHash, randomBytes } from "node:crypto";
import { MAX_ACTIVITY_BYTES } from "./activityImport";
import { parseFit } from "./fitImport";
import { corosIssuer, corosRegions } from "./corosRegions";

// Server only. Fixed issuer and resource from COROS's MCP gateway.
// No refresh token, user lookup, calendar writes or arbitrary MCP method calls.
const scope = "openid mcp.tools";
const protocol = "2025-06-18";
const app = "FuelPlan";
const json = { "Content-Type": "application/json" };
const options = { method: "POST", cache: "no-store", redirect: "error" } as const;

export type CorosFlow = {
  region: string;
  state: string;
  verifier: string;
  client: string;
  day: string;
  expires: number;
};

function ensure(value: unknown): asserts value {
  if (!value) throw Error("COROS import unavailable");
}

// Check decoded size too: Content-Length may be missing or reflect compression.
async function read(response: Response, maxBytes: number) {
  ensure(response.ok && response.body && Number(response.headers.get("content-length")) <= maxBytes);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      ensure(length <= maxBytes);
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally { await reader.cancel().catch(() => undefined); }
}

// These are public OAuth client identifiers (RFC 6749 §2.2), not credentials.
// COROS registered each one for exactly this HTTPS callback with PKCE and
// token_endpoint_auth_method=none. Production cold starts must not register
// another client for every user. Separate preview hosts cannot reuse these IDs.
const productionCallback = "https://app-phi-flame-83.vercel.app/api/coros";
const registrations = new Map<string, { callback: string; client: string }>([
  [corosRegions.eu, { callback: productionCallback, client: "aed60a10-7ff5-449d-8284-8e7a22ae0aeb" }],
  [corosRegions.us, { callback: productionCallback, client: "be8edfb5-fb22-46db-9880-935bb4d19b43" }],
  [corosRegions.cn, { callback: productionCallback, client: "b29cc7ea-b630-4a9c-bf1b-adbb30ed1de8" }]
]);

async function register(callback: string, issuer: string) {
  const key = callback === productionCallback ? issuer : issuer + "/preview";
  const registration = registrations.get(key);
  if (registration?.callback === callback) return registration.client;
  const response = await fetch(issuer + "/connect/register", {
    ...options, headers: { ...json, Accept: "application/json" }, signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      client_name: app, redirect_uris: [callback], grant_types: ["authorization_code"],
      response_types: ["code"], scope, token_endpoint_auth_method: "none"
    })
  });
  const client: unknown = JSON.parse(await read(response, 32768)).client_id;
  ensure(typeof client === "string" && client.length && client.length <= 256);
  registrations.set(key, { callback, client });
  return client;
}

export async function beginCoros(callback: string, day: string, region: string) {
  const issuer = corosIssuer(region);
  ensure(issuer);
  const endpoint = issuer + "/mcp";
  const client = await register(callback, issuer);
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorize = new URL("/oauth2/authorize", issuer);
  authorize.search = new URLSearchParams({
    response_type: "code", client_id: client, redirect_uri: callback, scope,
    code_challenge: challenge, code_challenge_method: "S256", resource: endpoint, state
  }).toString();
  return {
    authorize: authorize.href,
    flow: { client, verifier, state, day, region, expires: Date.now() + 600_000 }
  };
}

// COROS supports JSON and SSE. Accept exactly the response to our own request.
async function rpcResult(response: Response, id: number) {
  const raw = await read(response, id === 1 ? 65536 : MAX_ACTIVITY_BYTES * 1.4);
  const events = response.headers.get("content-type")?.includes("text/event-stream")
    ? raw.split(/\r?\n\r?\n/).map(event => event.split(/\r?\n/)
      .filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n"))
    : [raw];
  for (const event of events) {
    if (!event.trim()) continue;
    const message = JSON.parse(event);
    if (message.id !== id) continue;
    ensure(message.jsonrpc === "2.0" && !message.error && message.result && !message.result.isError);
    return message.result;
  }
  throw Error("No matching COROS response");
}

type Block = { type: string; resource?: { blob?: unknown } };

export async function finishCoros(callback: string, flow: CorosFlow, code: string) {
  const issuer = corosIssuer(flow.region);
  ensure(issuer);
  const endpoint = issuer + "/mcp";
  const signal = AbortSignal.timeout(20000);
  const exchange = await fetch(issuer + "/oauth2/token", {
    ...options, signal, headers: { Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code", client_id: flow.client, code,
      redirect_uri: callback, code_verifier: flow.verifier, resource: endpoint
    })
  });
  const token: unknown = JSON.parse(await read(exchange, 65536)).access_token;
  ensure(typeof token === "string" && token.length && !/\s/.test(token));
  const headers = new Headers({
    ...json, Accept: "application/json, text/event-stream", Authorization: "Bearer " + token
  });
  const post = (body: object) => fetch(endpoint, {
    ...options, signal, headers: new Headers(headers), body: JSON.stringify({ jsonrpc: "2.0", ...body })
  });
  const init = await post({ id: 1, method: "initialize", params: {
    protocolVersion: protocol, capabilities: {}, clientInfo: { name: app, version: "1.0.0" }
  }});
  const result = await rpcResult(init, 1);
  ensure(result.protocolVersion === protocol);
  headers.set("MCP-Protocol-Version", protocol);
  const session = init.headers.get("Mcp-Session-Id");
  if (session) headers.set("Mcp-Session-Id", session);
  const ready = await post({ method: "notifications/initialized" });
  ensure(ready.ok);
  await ready.body?.cancel();

  const files = await rpcResult(await post({ id: 2, method: "tools/call", params: {
    name: "downloadActivityFitFiles", arguments: { startDate: flow.day, endDate: flow.day, limit: 1 }
  }}), 2);
  // Never fetch third-party links in tool text, including signed download URLs.
  ensure(Array.isArray(files.content));
  const resources = (files.content as Block[]).filter(block => block.type === "resource" && block.resource?.blob);
  const blob = resources[0]?.resource?.blob;
  ensure(resources.length === 1 && typeof blob === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(blob));
  const file = parseFit(Buffer.from(blob, "base64"));
  // Keep the response purpose-limited even if the local FIT parser gains metrics.
  const { startMs, durationSeconds, distanceMeters, sport } = file;
  return { startMs, durationSeconds, distanceMeters, sport };
}
