import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { garminFixture } from "../garminFixture";
import { parseFit } from "@/integrations/watch/fitImport";
import { garminOffer, garminPlanCode, readGarminCode } from "@/integrations/watch/garminCode";
import { garminTotals } from "@/integrations/watch/garminResult";
import { importedRow, recordActivity, readHistory, garminUpgrade } from "@/state/history";

describe("Connect IQ plan and session contract", () => {
  it("uses the same verified sport and plan as the optional Android sender", () => {
    expect(garminOffer(12022239, "running", "field")).toBe(
      "intent://offer/v1?code=12022239&sport=running&target=field#Intent;scheme=fuelplan-garmin;package=be.fuelplan.garmin;end");
    expect(garminOffer(12022239, "cycling", "solo")).toContain("sport=cycling&target=solo");
    expect(garminOffer(garminPlanCode({duration: 75, interval: 0})!, "running", "solo")).toBeNull();
    for (const n of [0, 1, 12022238, NaN, 1234567890, 12022239.5, 75_100 * 100 + 75_100 % 97,
      120_113 * 100 + 120_113 % 97, 120_294 * 100 + 120_294 % 97]) {
      expect(readGarminCode(n)).toBeNull();
      expect(garminOffer(n, "running", "field")).toBeNull();
    }
    for (const duration of [15, 75, 76, 90, 120, 1440]) for (const interval of [0, 30, 60])
      for (const drinkInterval of [0, 15, 20, 30, 60]) for (const drinkMl of [0, 100, 150, 200]) {
        const plan = {duration, interval, drinkInterval, drinkMl};
        const code = garminPlanCode(plan);
        if (code !== null) expect(readGarminCode(code)).toEqual(plan);
      }
  });

  it("records displayed events from the field separately from manually logged intake", () => {
    const row = importedRow(parseFit(garminFixture({mode:"field"})), "Other");
    expect(row.garmin).toEqual({mode:"field", code:12022239, alerts:4});
    expect(row.carbs).toBeUndefined();
    expect(row.drinks).toBeUndefined();
    expect(garminTotals(row.garmin!, row.durationSeconds)).toMatchObject({planned:30, plannedDrinks:5, expected:5});
  });

  it("includes Solo's explicit actions and only the plan before finish and up to active time", () => {
    const row = importedRow(parseFit(garminFixture()), "Other");
    expect(row).toMatchObject({source:"Garmin · FuelPlan Solo", sport:"Biking", durationSeconds:7200,
      carbs:15, waterMl:300, drinks:2, planned:30, plannedDrinks:5, garmin:{mode:"solo", alerts:5}});
    const run = importedRow(parseFit(garminFixture({sport:"running", seconds:9, values:[12022239,0,15,150,1]})), "Garmin");
    expect(run).toMatchObject({sport:"Running", carbs:15, drinks:1, waterMl:150, planned:0, plannedDrinks:0});
    const short = importedRow(parseFit(garminFixture({seconds:3599, values:[12022239,2,0,0,0]})), "Garmin");
    expect(short).toMatchObject({carbs:0, planned:0, plannedDrinks:2});
    const thirst = importedRow(parseFit(garminFixture({values:[12002031,0,0,0,2]})), "Garmin");
    expect(thirst).toMatchObject({drinks:2, waterMl:0});
  });

  it("requires a complete tagged test format to review a blank simulator app ID", () => {
    const appId = "0".repeat(32);
    for (const mode of ["field","solo"] as const) {
      expect(parseFit(garminFixture({appId,mode})).garmin).toBeUndefined();
      expect(parseFit(garminFixture({appId,mode,marked:true})).garmin).toMatchObject({mode,unidentified:true});
      expect(parseFit(garminFixture({appId,mode,marked:true,duplicate:true})).garmin).toBeUndefined();
      expect(parseFit(garminFixture({appId,mode,marked:true,wrongName:1})).garmin).toBeUndefined();
      expect(parseFit(garminFixture({appId:"1".repeat(32),mode,marked:true})).garmin).toBeUndefined();
    }
  });

  it("ignores incomplete, ambiguous or implausible extra data without inventing intake", () => {
    for (const opts of [{appId:"00112233445566778899001122334455"}, {duplicate:true}, {wrongName:1},
      {sport:"swimming" as const}, {values:[12022239,5]}, {values:[12022239,6,30,0,0]},
      {values:[1,0,0,0,0]}, {values:[12022239,5,45,300,1]}, {values:[12022239,5,16,150,1]},
      {values:[12022239,5,5760,150,1]}, {values:[12022239,5,0,150,1],seconds:21}]) {
      const row = parseFit(garminFixture(opts));
      expect(row.durationSeconds).toBeGreaterThan(0);
      expect(row.garmin).toBeUndefined();
      expect(importedRow(row, "FIT").carbs).toBeUndefined();
    }
  });
});

describe("confirmed FIT enrichment", () => {
  const solo = importedRow(parseFit(garminFixture()), "FIT");
  const plain = importedRow({ sport:solo.sport, startMs:solo.startMs, durationSeconds:solo.durationSeconds,
    distanceMeters:null }, "TCX");
  beforeEach(() => {
    const store = new Map<string,string>();
    vi.stubGlobal("localStorage", { getItem:(id:string) => store.get(id) ?? null,
      setItem:(id:string, value:string) => store.set(id,value) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it("keeps notes on a TCX-first import and requires confirmation for an upgrade", () => {
    recordActivity({...plain, notes:"Goed verdragen"});
    expect(garminUpgrade(readHistory(), solo)?.id).toBe(plain.id);
    expect(recordActivity(solo)).toBe(false);
    expect(recordActivity(solo, plain.id)).toBe(true);
    expect(recordActivity(solo, plain.id)).toBe(false);
    expect(readHistory()).toEqual([{...solo, notes:"Goed verdragen"}]);
  });
  it.each([false, true])("uses Garmin time across an alert boundary, TCX first = %s", tcxFirst => {
    const fit = importedRow(parseFit(garminFixture({mode:"field", sport:"running", seconds:3601,
      values:[12022239,3]})), "FIT");
    const tcx = importedRow({startMs:fit.startMs, sport:fit.sport, durationSeconds:3601, distanceMeters:null}, "TCX");
    const phone = {...tcx, id:"phone-9", durationSeconds:3590, source:"Telefoon", carbs:30};
    recordActivity(phone);
    if (tcxFirst) expect(recordActivity(tcx, phone.id)).toBe(true);
    expect(recordActivity(fit, phone.id)).toBe(true);
    expect(readHistory()).toMatchObject([{id:phone.id, importId:fit.id, durationSeconds:3590,
      garminDurationSeconds:3601, carbs:30, garmin:{alerts:3}}]);
    expect(recordActivity(fit, phone.id)).toBe(false);
  });
  it("never adds phone and watch values when the athlete explicitly links them", () => {
    const phone = {...plain, id:"phone-7", source:"Telefoon", carbs:30, drinks:1, waterMl:100};
    recordActivity(phone);
    expect(recordActivity(solo, phone.id)).toBe(true);
    expect(readHistory()).toMatchObject([{id:phone.id, importId:solo.id, carbs:30, drinks:1, waterMl:100,
      garmin:{intake:{carbs:15,waterMl:300,drinks:2}}}]);
    expect(recordActivity(plain)).toBe(false);
  });
});

if (process.env.FUELPLAN_GARMIN_SMOKE_FILE) {
  it("reads a real simulator save through the production FIT importer", async () => {
    const { readFile } = await import("node:fs/promises");
    const file = await readFile(process.env.FUELPLAN_GARMIN_SMOKE_FILE!);
    const row = importedRow(parseFit(new Uint8Array(file)), "FIT");
    expect(row).toMatchObject({sport:"Running", garmin:{mode:"solo",code:12022239, alerts:0},
      carbs:15, waterMl:150, drinks:1, planned:0, plannedDrinks:0});
    expect(row.durationSeconds).toBeGreaterThan(0);
    expect(row.durationSeconds).toBeLessThan(30);
  });
}
