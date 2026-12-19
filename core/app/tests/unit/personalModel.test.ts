import {describe, it, expect} from "vitest";
import {nutrition, plannedMoments} from "@/engine/nutrition";
import {buildFuelingCoreInput, DEFAULT_COACH_INPUT, sanitizeCoachInput, type CoachInput} from "@/engine/fuelingEngine";
import {clockPlan} from "@/engine/clockPlan";
import {parseFuelingCoreInput, runFuelingCore} from "@/lib/fueling/coreApi";
import {planCaution} from "@/engine/planAdvice";

describe("personalised active-time planning",()=>{
  it("uses the displayed pace and rejects out-of-range data before invoking the runner",()=>{
    const payload = buildFuelingCoreInput(DEFAULT_COACH_INPUT);
    expect(payload.sessionPoints[0].paceMinPerKm).toBe(5.5);
    for (const change of [{runningLevel:0},{age:91},{heightM:180},{weightKg:20},{restingHr:25}]) {
      expect(parseFuelingCoreInput({...payload,user:{...payload.user,...change}}).ok).toBe(false);
    }
    for (const change of [{slope:1.75},{terrainIndex:.9},{heartRate:-1},{temperatureC:60},{cumulativeAscentM:-10}]) {
      const sessionPoints = [{...payload.sessionPoints[0],...change}];
      expect(parseFuelingCoreInput({...payload,sessionPoints}).ok).toBe(false);
    }
  });
  it("uses only a tested cadence for earlier reminders, and respects quiet plans",()=>{
    for (const [duration,effort,testedCarbs,interval] of [
      [75,"hard",60,0], [89,"hard",60,60], [90,"hard",60,30], [90,"steady",60,60],
      [120,"steady",60,30], [120,"hard",null,60], [200,"easy",60,60],
      [200,"hard",30,60], [200,null,null,30]
    ] as const){
      const profile = {effort,testedCarbs};
      expect(nutrition(duration,26,null,profile).interval).toBe(interval);
      expect(nutrition(duration,17,null,profile).interval).toBe(0);
      expect(nutrition(duration,26,0,profile).interval).toBe(0);
    }
    const input: CoachInput={...DEFAULT_COACH_INPUT,effort:"hard",testedCarbs:30,plannedCarbsPerHour:60};
    expect(planCaution(input)).toMatch(/30 g/);
    expect(nutrition(120,26,60,input).interval).toEqual(30);
  });
  it("sends no sweat measurements, effort or tolerance and agrees with the clock when offline", async()=>{
    const input:CoachInput={...DEFAULT_COACH_INPUT,effort:"hard",testedCarbs:60,sweatRateMlH:315,drinkMl:150,drinkInterval:20};
    const payload=buildFuelingCoreInput(input);
    expect(payload.user.bodyFatPct).toBeNull();
    expect(payload.user.vo2max).toBeNull();
    expect(JSON.stringify(payload)).not.toMatch(/sweatRate|testedCarbs|effort/);
    expect(payload.plannedCarbsPerHour).toBe(60);
    expect(planCaution(input)).toMatch(/zweetverlies/);
    expect(parseFuelingCoreInput(payload).ok).toBe(true);
    const plan=await runFuelingCore(payload);
    expect(plan.totalKcal).toBeGreaterThan(0);
    expect(plan.grossKcal!).toBeGreaterThan(plan.totalKcal);
    expect(plan.totalCarbsBurnedG*17.6 + plan.totalFatBurnedG!*39.4).toBeCloseTo(plan.totalKcal*4.184,5);
    expect(plan.derived.leanBodyMassKg).toBeNull();
    expect(plan.timeForCarbs).toEqual([30,60,90]);
    const minutes=plannedMoments(120,26,null,input).map(t=>t.minute);
    expect(minutes).toEqual([20,30,40,60,80,90,100]);
    expect(plan.triggers.map(t=>t.minute)).toEqual(minutes);
    expect(clockPlan(input).triggers.map(t=>t.minute)).toEqual(minutes);
  });
  it("drops invalid optional settings while preserving valid older profiles",()=>{
    const bad=sanitizeCoachInput({...DEFAULT_COACH_INPUT,sweatRateMlH:-40,testedCarbs:90,effort:"invalid"} as unknown as CoachInput);
    expect(bad).toMatchObject({sweatRateMlH:null,testedCarbs:null,effort:null});
  });
});
