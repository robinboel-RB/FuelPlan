import { expect, it } from "vitest";
import { appleCalendar, appleMoments, localMinute, startTime, workoutLink } from "@/integrations/watch/applePlan";

const plan = { duration: 120, interval: 30, drinkInterval: 20, drinkMl: 150 };
const start = Date.parse("2027-01-01T00:20:00+01:00");
const now = start - 300000;

it("uses the same merged times as Work-out and crosses midnight in UTC", () => {
  const calendar = appleCalendar(plan, start, now);
  expect(workoutLink(plan)).toBe("fuelplanworkout://v1/run/120/30/20/150");
  expect(appleMoments(plan).map(m => m.minute)).toEqual([20, 30, 40, 60, 80, 90, 100]);
  expect(calendar.match(/DTSTART:\d+T\d+Z/g)).toEqual([
    "DTSTART:20261231T234000Z", "DTSTART:20261231T235000Z", "DTSTART:20270101T000000Z",
    "DTSTART:20270101T002000Z", "DTSTART:20270101T004000Z", "DTSTART:20270101T005000Z",
    "DTSTART:20270101T010000Z"
  ]);
  expect(calendar.match(/SUMMARY:FuelPlan · 30 g koolhydraten · 150 ml bij dorst/g)).toHaveLength(1);
  expect(calendar.match(/BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT0S/g)).toHaveLength(7);
  expect(new Set(calendar.match(/UID:[^\r]+/g)).size).toBe(7);
  expect(calendar.split("\r\n").every(s => Buffer.byteLength(s) <= 75)).toBe(true);
  expect(calendar.endsWith("END:VCALENDAR\r\n")).toBe(true);
  expect(calendar).not.toMatch(/RRULE|ORGANIZER|ATTENDEE|https?:|@gmail/);
});

it("keeps the calendar test separate from the nutrition plan", () => {
  const test = appleCalendar("test", start, now);
  expect(test.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  expect(test).toContain("DTSTART:20261231T232000Z");
  expect(test).toContain("SUMMARY:FuelPlan · Agendatest");
  expect(test).not.toMatch(/dorst|koolhydraten/);
});

it("rejects past dates, invalid local minutes and empty schedules", () => {
  expect(startTime(localMinute(start))).toBe(start);
  expect(startTime("2027-02-31T12:15")).toBeNull();
  expect(startTime("")).toBeNull();
  for (const bad of [NaN, Infinity, now, now - 1]) {
    expect(() => appleCalendar(plan, bad, now)).toThrow();
  }
  for (const empty of [{duration:75, interval:30}, {duration:60, interval:0, drinkInterval:60},
                       {duration:120, interval:0}, {duration:4321, interval:60}]) {
    expect(workoutLink(empty)).toBeNull();
    expect(() => appleCalendar(empty, start, now)).toThrow();
  }
});

it("applies the same volume check in the native link and the calendar", () => {
  const water = { ...plan, duration:51, drinkInterval:15, drinkMl:200, sport:"cycling" as const };
  expect(workoutLink(water)).toBe("fuelplanworkout://v1/bike/51/0/15/0");
  const calendar = appleCalendar(water, start, now);
  expect(calendar.match(/SUMMARY:FuelPlan · Drink op dorst/g)).toHaveLength(3);
  expect(calendar).not.toMatch(/ml|koolhydraten/);
});
