import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { findMatch, importedRow, recordActivity, readHistory, HISTORY_KEY } from "@/state/history";

const summary = { startMs: 1700000000000, durationSeconds: 3600, distanceMeters: 9000, sport: "Running" };
const file = importedRow(summary, "COROS · FIT");
const phone = { ...summary, id:"phone-1", startMs:summary.startMs+30000, distanceMeters:null,
  sport:"Lopen", source:"Telefoon", planned:60, carbs:30 };

beforeEach(() => {
  const store = new Map<string,string>();
  vi.stubGlobal("localStorage", { getItem:(id:string) => store.get(id) ?? null,
    setItem:(id:string, value:string) => store.set(id,value) });
});
afterEach(() => vi.unstubAllGlobals());

it("links a confirmed match, keeps actual intake and rejects matching exports across formats", () => {
  recordActivity(phone);
  expect(findMatch(readHistory(), file)?.id).toBe(phone.id);
  expect(recordActivity(file, phone.id)).toBe(true);
  expect(recordActivity(importedRow(summary,"Garmin · TCX"))).toBe(false);
  expect(readHistory()).toEqual([{...phone, importId:file.id, source:"Telefoon + COROS · FIT", distanceMeters:9000}]);
});
it("never guesses between separate runs or replaces unreadable data", () => {
  expect(findMatch([phone, {...phone,id:"phone-2"}], file)).toBeUndefined();
  expect(findMatch([phone], {...file, startMs: file.startMs+91000})).toBeUndefined();
  expect(findMatch([phone], {...file, durationSeconds:4000})).toBeUndefined();
  localStorage.setItem(HISTORY_KEY, "broken");
  expect(() => recordActivity(file)).toThrow();
  expect(localStorage.getItem(HISTORY_KEY)).toBe("broken");
});
