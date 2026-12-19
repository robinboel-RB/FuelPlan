import type { Reminder } from "@/engine/clockPlan";
import { formatClockLabel, type IntakeEvent } from "@/engine/fuelingEngine";
import { LIVE_KEY, SERVER_PLAN_KEY } from "./history";

const CACHE = "fuelplan-actions-v1";
export type Answer = {
  planId: string; tag: string; at: number; expiresAt: number; answer: "taken" | "skip";
};

// Resolve doses from the persisted local plan, never from a notification's text.
// A tap on an already recorded moment must not increase the logged amount.
export function applyAnswers(previous: IntakeEvent[], triggers: Reminder[], answers: Answer[],
  planId: string, anchor: number, now: number): IntakeEvent[] {
  const events = previous.slice();
  for (const row of answers) {
    if (!row || row.planId !== planId || !["taken", "skip"].includes(row.answer) ||
        !Number.isFinite(row.at) || !Number.isFinite(row.expiresAt) ||
        row.at > now || row.at >= row.expiresAt) continue;
    const trigger = triggers.find(t => t.tag === row.tag);
    if (!trigger) continue;
    const { minute, carbDoseG, drink, drinkMl } = trigger;
    const delta = row.at - (anchor + minute * 60_000);
    if (delta < 0 || delta > 150_000) continue;
    const relevant = events.filter(e => e.minute >= minute && e.minute <= minute + 2);
    if (relevant.some(e => e.type === "skip")) continue;
    const key = planId + "-" + minute;
    const common = { minute, clockLabel: formatClockLabel(minute) };
    const foodOpen = !!carbDoseG && !relevant.some(e => e.type === "carbs");
    const drinkOpen = drink && !relevant.some(e => e.type === "hydration");
    if (row.answer === "skip") {
      if (foodOpen || drinkOpen) events.push({ ...common, id: key + "-skip", type: "skip", amount: 0, unit: "" });
      continue;
    }
    if (foodOpen) events.push({ ...common, id: key + "-food", type: "carbs", amount: carbDoseG, unit: "g" });
    if (drinkOpen) events.push({ ...common, id: key + "-drink", type: "hydration", amount: drinkMl ?? 0, unit: "ml" });
  }
  return events.length === previous.length ? previous : events.sort((a,b) => a.minute - b.minute);
}

// The worker cannot access localStorage. It leaves local, short-lived receipts.
// Only the live client may incorporate them, after checking the current binding.
export async function collectAnswers() {
  const binding = JSON.parse(localStorage.getItem(SERVER_PLAN_KEY) ?? "null");
  if (!binding || binding.state !== "active" || !/^mobile_[a-f0-9]{32}$/.test(binding.id) ||
      !Number.isFinite(binding.anchor) || !("caches" in window)) return;
  const cache = await caches.open(CACHE);
  const keys = (await cache.keys()).filter(key =>
    new URL(key.url).pathname.startsWith("/__fuel/" + binding.id + "/"));
  if (!keys.length) return;
  const rows: Answer[] = await Promise.all(keys.map(async key => (await cache.match(key))?.json()));
  const active = JSON.parse(localStorage.getItem(SERVER_PLAN_KEY) ?? "null");
  const timer = JSON.parse(localStorage.getItem(LIVE_KEY) ?? "null");
  if (active?.id !== binding.id || active.state !== "active" || timer?.anchor !== binding.anchor) return;
  return { rows, planId: binding.id as string, anchor: binding.anchor as number,
    clear: () => Promise.all(keys.map(key => cache.delete(key))).catch(() => undefined) };
}
