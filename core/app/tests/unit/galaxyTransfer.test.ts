import { describe, expect, it } from "vitest";
import { galaxyIntent, galaxyResult, phonePlanIntent } from "@/integrations/watch/galaxy";

describe("Wear OS exchange", () => {
  it("only offers numeric intervals to the Android companion", () => {
    expect(galaxyIntent({duration:95,interval:30,drinkInterval:20,drinkMl:200})).toBe(
      "intent://plan/v2?duration=95&interval=30&drink=20&ml=200#Intent;scheme=fuelplan;package=be.fuelplan.watch;end"
    );
    expect(galaxyIntent({duration:60,interval:0,drinkInterval:15})).toContain("interval=0&drink=15&ml=0");
    for (const [duration,interval,drinkInterval,drinkMl] of [
      [721,30,0,0],[14,0,0,0],[55,30,0,0],[95.5,30,0,0],[95,30,15,200],[95,30,0,100],[95,20,0,0]
    ]) expect(galaxyIntent({duration,interval,drinkInterval,drinkMl})).toBeNull();
  });
  it("only sends the selected sport and valid plan to the native planner", () => {
    const plan = { duration: 95, interval: 30, drinkInterval: 20, drinkMl: 150, profile: "private" };
    expect(phonePlanIntent(plan, "running")).toBe(
      "intent://home/v1?duration=95&interval=30&drink=20&ml=150&sport=running#Intent;scheme=fuelplan;package=be.fuelplan.watch;end"
    );
    expect(phonePlanIntent(plan, "cycling")).toContain("&sport=cycling#Intent;");
    for (const sport of ["triathlon", "running#Intent", "cycling&start=true"]) expect(phonePlanIntent(plan, sport)).toBeNull();
    expect(phonePlanIntent({ ...plan, duration: 60 }, "cycling")).toBeNull();
    expect(phonePlanIntent({ ...plan, drinkMl: 250 }, "running")).toBeNull();
  });
  const start = 1_800_000_000_000;
  const now = start + 7_200_000;
  it("preserves confirmed intake, stable ID and unknown drink volumes", () => {
    expect(galaxyResult("FPW1:1800000000000:7200:120:30:20:150:60:2", now)).toMatchObject({
      startMs:start,id:"wear-" + start,carbs:60,drinks:2,waterMl:300,planned:90,durationSeconds:7200
    });
    expect(galaxyResult("FPW1:1800000000000:1900:120:30:20:0:0:1", now)?.waterMl).toBeUndefined();
  });
  it("refuses impossible, future, malformed or finish-line confirmations", () => {
    for (const bad of ["7200:120:30:20:150:120:2","7201:120:30:20:150:60:2",
      "7200:120:30:20:150:60:6","7200:120:30:20:150:30:0:extra",
      "7200:120:30:15:200:0:0","100:120:30:20:150:30:0","0:120:0:0:0:0:0"])
      expect(galaxyResult("FPW1:1800000000000:" + bad, now)).toBeNull();
    expect(galaxyResult("FPW1:1800000000000:7200:120:30:20:150:60:2", start)).toBeNull();
  });
});
