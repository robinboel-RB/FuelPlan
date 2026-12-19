import { momentLabel, timeline } from "@/engine/nutrition";

export type ApplePlan = {
  duration: number;
  interval: number;
  drinkInterval?: number;
  drinkMl?: number;
  sport?: "running" | "cycling";
};

export function appleMoments({duration, interval, drinkInterval, drinkMl}: ApplePlan) {
  return timeline(duration, interval, drinkInterval, drinkMl);
}

// Encode only the validated rhythm from the engine. A URL may be handled by
// another installed app, so there is no profile, timestamp or session token.
export function workoutLink(plan: ApplePlan) {
  const moments = appleMoments(plan);
  if (!moments.length) return null;
  const food = moments.find(m => m.carbDoseG);
  const water = moments.find(m => m.drink);
  return ["fuelplanworkout://v1", plan.sport === "cycling" ? "bike" : "run",
    plan.duration, food?.minute ?? 0, water?.minute ?? 0, water?.drinkMl ?? 0].join("/");
}

export function localMinute(ms: number) {
  const date = new Date(ms);
  return new Date(ms - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function startTime(local: string) {
  const ms = Date.parse(local);
  // Reject invalid civil times, including the missing hour at the DST change.
  return Number.isFinite(ms) && localMinute(ms) === local ? ms : null;
}

function utc(ms: number) {
  return new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
}

// Only fixed, short Dutch labels and validated numbers are written. No dynamic
// user text, URLs, invitations or recurring series. One alarm per timestamp.
export function appleCalendar(plan: ApplePlan | "test", start: number, now = Date.now()) {
  if (!Number.isSafeInteger(start) || start <= now || start > Date.UTC(9999, 0, 1)) {
    throw new RangeError("Kies een start in de toekomst.");
  }
  const events = plan === "test" ? [{ minute: 0, action: "Agendatest" }] :
    appleMoments(plan).map(m => ({ minute: m.minute, action: momentLabel(m) }));
  if (!events.length) throw new RangeError("Geen geplande seintjes.");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FuelPlan//Apple Calendar 1//NL"];
  for (const { minute, action } of events) {
    const title = "FuelPlan · " + action;
    lines.push(
      "BEGIN:VEVENT", "UID:" + utc(start) + "-" + minute + "@fuelplan.invalid",
      "DTSTAMP:" + utc(now), "DTSTART:" + utc(start + minute * 60000), "DURATION:PT1M",
      "TRANSP:TRANSPARENT", "CLASS:PRIVATE", "SUMMARY:" + title,
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S", "DESCRIPTION:" + title,
      "END:VALARM", "END:VEVENT"
    );
  }
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}
