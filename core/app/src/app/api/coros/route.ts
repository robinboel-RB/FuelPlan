import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { beginCoros, finishCoros, uploadCorosWorkout, type CorosFlow } from "@/integrations/watch/corosMcp";
import { corosCourse, type CorosCourse } from "@/integrations/watch/corosWorkout";
import { corosIssuer } from "@/integrations/watch/corosRegions";
import { checkPushRateLimit } from "@/lib/push/rateLimit";

export const runtime = "nodejs";

const pending = "__Host-fpCorosFlow";
const summary = "__Host-fpCorosSummary";
const workout = "__Host-fpCorosWorkout";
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

function validSchedule(day: unknown) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const ms = Date.parse(day);
  // The account's day may differ from UTC by one date. COROS enforces
  // its exact today ... today+90 window in the athlete's own timezone.
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  return ms >= today - 86400000 && ms <= today + 91 * 86400000 &&
    new Date(ms).toISOString().slice(0, 10) === day;
}

function clearWorkout(response: NextResponse) {
  response.cookies.set(workout, "", { ...flags, maxAge: 0 });
  return response;
}

function fingerprint(course: CorosCourse) {
  return createHash("sha256").update(JSON.stringify(course)).digest("base64url");
}

async function workoutInput(request: NextRequest) {
  if (request.headers.get("content-type") !== "application/json" ||
      Number(request.headers.get("content-length")) > 1024) return null;
  const body = await request.text();
  return body.length <= 1024 ? JSON.parse(body || "null") : null;
}

async function reviewOrSend(request: NextRequest, callback: string, action: string) {
  let item;
  try { item = JSON.parse(request.cookies.get(workout)?.value || "null"); }
  catch { return fail(410); }
  const flow: CorosFlow = item?.flow;
  if (!flow || flow.day !== null || !corosIssuer(flow.region) || !Number.isFinite(flow.expires) ||
      flow.expires <= Date.now() || !item.code || !/^[\w-]{43}$/.test(flow.state)) return fail(410);
  const input = await workoutInput(request).catch(() => null);
  if (!input) return fail(400);
  if (action !== "review" && input.ticket !== flow.state) return fail(409);
  if (action === "cancel") return clearWorkout(NextResponse.json({ ok: true }, { headers }));
  const course = corosCourse(input);
  if (!course) return fail(400);
  if (fingerprint(course) !== flow.courseHash) return fail(409);
  if (action === "review") {
    return NextResponse.json({ region: flow.region, ticket: flow.state }, { headers });
  }
  if (action !== "save" || input.confirm !== true ||
      (input.date !== null && !validSchedule(input.date))) return fail(400);
  if (!await allowed(request)) return fail(429);
  // The authorization code is single-use. Also guard concurrent double-taps
  // before performing the exchange. No token, code or plan goes into storage.
  const key = createHash("sha256").update(item.code).digest("hex");
  if (!(await checkPushRateLimit("coros:create:" + key, 1, 180)).ok) return fail(409);
  try {
    const status = await uploadCorosWorkout(callback, flow, item.code, course, input.date?.replaceAll("-", "") ?? null);
    return clearWorkout(NextResponse.json({ status }, { headers }));
  } catch { return clearWorkout(fail(502)); }
}

export async function POST(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const callback = callbackFor(origin);
  if (!callback || request.headers.get("origin") !== origin) return fail(403);
  try {
    const action = searchParams.get("workout");
    if (action !== null && action !== "begin") return await reviewOrSend(request, callback, action);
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
    if ((action === "begin" ? !!day : !validDay(day)) || !corosIssuer(region)) return fail(400);
    const input = action === "begin" ? await workoutInput(request).catch(() => null) : null;
    const course = input && corosCourse(input);
    if (action === "begin" && !course) return fail(400);
    if (!await allowed(request)) return fail(429);
    const { authorize, flow } = await beginCoros(callback, action === "begin" ? null : day.replaceAll("-", ""), region);
    const response = NextResponse.json({ authorize }, { headers });
    response.cookies.set(pending, JSON.stringify(course ? { ...flow, courseHash: fingerprint(course) } : flow),
      { ...flags, maxAge: 600 });
    response.cookies.set(summary, "", { ...flags, maxAge: 0 });
    return clearWorkout(response);
  } catch { return fail(502); }
}

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const callback = callbackFor(origin);
  if (!callback) return fail(403);
  let sending = false;
  function back(action: "cancel" | "failed" | "review") {
    const target = sending ? "/?start=watch&corosWorkout=" + action + "#log" : "/?coros=" + action + "#history";
    const response = NextResponse.redirect(origin + target, { status: 303, headers });
    response.cookies.set(pending, "", { ...flags, maxAge: 0 });
    return response;
  }
  try {
    const flow: CorosFlow = JSON.parse(request.cookies.get(pending)?.value ?? "null");
    sending = flow?.day === null;
    if (!flow || !corosIssuer(flow.region) || !Number.isFinite(flow.expires) || flow.expires <= Date.now() ||
        !/^[\w-]{43}$/.test(flow.state) || flow.state !== searchParams.get("state") ||
        !/^[\w-]{43}$/.test(flow.verifier) || !(flow.day === null || /^\d{8}$/.test(flow.day))) return back("failed");
    const iss = searchParams.get("iss");
    if (iss && iss.replace(/\/$/, "") !== corosIssuer(flow.region)) return back("failed");
    if (searchParams.has("error")) return back("cancel");
    const code = searchParams.get("code");
    if (!code || code.length > 4096 || !await allowed(request)) return back("failed");
    if (sending) {
      // An OAuth return, a page reload or a search parameter must never
      // create a workout. Exchange only after a separate same-origin POST.
      flow.expires = Math.min(flow.expires, Date.now() + 120000);
      const payload = JSON.stringify({ flow, code });
      if (encodeURIComponent(payload).length > 3800) return back("failed");
      const response = back("review");
      response.cookies.set(workout, payload, { ...flags, sameSite: "strict", maxAge: 120 });
      return response;
    }
    const data = await finishCoros(callback, flow, code);
    const response = back("review");
    response.cookies.set(summary, JSON.stringify({ data, expires: Date.now() + 120000 }), { ...flags, maxAge: 120 });
    return response;
  } catch { return back("failed"); }
}
