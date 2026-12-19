import { NextResponse } from "next/server";
import { getServerSessionStore } from "@/lib/session/sessionStore";
import { getLevel2Readiness, getQStashReadinessDebug } from "@/lib/session/sessionActions";

export const runtime = "nodejs";

export async function GET() {
  const [scheduler, storageReadable] = await Promise.all([
    getQStashReadinessDebug(),
    Promise.resolve().then(() => getServerSessionStore().getSession("readiness-probe")).then(() => true, () => false)
  ]);
  const configuration = getLevel2Readiness();
  return NextResponse.json({
    ...scheduler,
    storageReadable,
    pushConfigured: configuration.ok,
    readyForPush: configuration.ok && storageReadable && scheduler.ok
  }, { headers: { "Cache-Control": "no-store" } });
}
