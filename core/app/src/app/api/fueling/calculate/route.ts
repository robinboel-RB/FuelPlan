import { NextResponse } from "next/server";
import {
  parseFuelingCoreInput,
  runFuelingCore
} from "@/lib/fueling/coreApi";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const input = parseFuelingCoreInput(body);

  if (!input.ok) {
    return NextResponse.json({ ok: false, error: input.error }, { status: 400 });
  }

  try {
    const result = await runFuelingCore(input.value, request);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.message.includes("timed out"));
    const status = timedOut ? 504 : 502;
    const diagnostic = error instanceof Error && /^Fueling service unavailable \(HTTP \d{3}\)$/.test(error.message)
      ? error.message : status;
    console.error("[fueling-calculate]", diagnostic);
    return NextResponse.json({
      ok: false, error: "De rekenservice is tijdelijk niet bereikbaar. Controleer je verbinding en probeer opnieuw."
    }, { status });
  }
}
