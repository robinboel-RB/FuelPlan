import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { beginCoros, finishCoros, type CorosFlow } from "@/integrations/watch/corosMcp";
import { corosIssuer } from "@/integrations/watch/corosRegions";
import { checkPushRateLimit } from "@/lib/push/rateLimit";

export const runtime = "nodejs";

const pending = "__Host-fpCorosFlow";
const summary = "__Host-fpCorosSummary";
const flags = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

function fail(status: number) {
  return NextResponse.json({ ok: false }, { status, headers });
}

// Never derive an OAuth redirect from an arbitrary inbound Host header.
function callbackFor(origin: string) {
  const allowed = [
    "https://app-phi-flame-83.vercel.app",
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, ""),
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      .filter(Boolean).map(host => "https://" + host)
  ];
  return origin.startsWith("https://") && allowed.includes(origin) ? origin + "/api/coros" : null;
}

function validDay(day: string) {
  const ms = Date.parse(day);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(ms) &&
    ms <= Date.now() + 86_400_000 && new Date(ms).toISOString().slice(0, 10) === day;
}

async function allowed(request: NextRequest) {
  const ip = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip") ?? "local";
  const key = createHash("sha256").update(ip).digest("hex").slice(0, 12);
  return (await checkPushRateLimit("coros:" + key, 18, 600)).ok;
}

export async function POST(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const callback = callbackFor(origin);
  if (!callback || request.headers.get("origin") !== origin) return fail(403);
  try {
    if (searchParams.get("review") === "1") {
      const raw = request.cookies.get(summary)?.value;
      if (!raw) return fail(410);
      const item = JSON.parse(raw);
      if (!Number.isFinite(item.expires) || item.expires < Date.now()) return fail(410);
      const response = NextResponse.json(item.data, { headers });
      response.cookies.set(summary, "", { ...flags, maxAge: 0 });
      return response;
    }
    const day = searchParams.get("day") ?? "";
    const region = searchParams.get("region") ?? "eu";
    if (!validDay(day) || !corosIssuer(region)) return fail(400);
    if (!await allowed(request)) return fail(429);
    const { authorize, flow } = await beginCoros(callback, day.replaceAll("-", ""), region);
    const response = NextResponse.json({ authorize }, { headers });
    response.cookies.set(pending, JSON.stringify(flow), { ...flags, maxAge: 600 });
    response.cookies.set(summary, "", { ...flags, maxAge: 0 });
    return response;
  } catch { return fail(502); }
}

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const callback = callbackFor(origin);
  if (!callback) return fail(403);
  function back(action: "cancel" | "failed" | "review") {
    const response = NextResponse.redirect(origin + "/?coros=" + action + "#history", { status: 303, headers });
    response.cookies.set(pending, "", { ...flags, maxAge: 0 });
    return response;
  }
  try {
    const flow: CorosFlow = JSON.parse(request.cookies.get(pending)?.value ?? "null");
    if (!flow || !corosIssuer(flow.region) || !Number.isFinite(flow.expires) || flow.expires <= Date.now() ||
        !/^[\w-]{43}$/.test(flow.state) || flow.state !== searchParams.get("state") ||
        !/^[\w-]{43}$/.test(flow.verifier) || !/^\d{8}$/.test(flow.day)) return back("failed");
    const iss = searchParams.get("iss");
    if (iss && iss.replace(/\/$/, "") !== corosIssuer(flow.region)) return back("failed");
    if (searchParams.has("error")) return back("cancel");
    const code = searchParams.get("code");
    if (!code || code.length > 4096 || !await allowed(request)) return back("failed");
    const data = await finishCoros(callback, flow, code);
    const response = back("review");
    response.cookies.set(summary, JSON.stringify({ data, expires: Date.now() + 120000 }), { ...flags, maxAge: 120 });
    return response;
  } catch { return back("failed"); }
}
