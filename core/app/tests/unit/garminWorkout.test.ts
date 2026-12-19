import { Decoder, Stream } from "@garmin/fitsdk";
import { expect, it } from "vitest";
import { encodeGarminWorkout, encodeGarminTest, encodeRunningWorkout } from "@/integrations/watch/garminWorkout";
import { garminPlanCode } from "@/integrations/watch/garminCode";
import { nutrition, timeline } from "@/engine/nutrition";
import { parseFit } from "@/integrations/watch/fitImport";

it("round-trips the exact phone schedule as FIT Workout, without profile or activity records", () => {
  for (const duration of [1, 60, 75, 76, 90, 120, 150, 151, 180, 240, 1440]) {
    for (const requested of [null, 0, 30, 60]) {
      const { interval, schedule } = nutrition(duration, 35, requested);
      const bytes = encodeRunningWorkout(duration, interval);
      const decoder = new Decoder(Stream.fromByteArray(bytes));
      expect(decoder.checkIntegrity()).toBe(true);
      const { messages, errors } = decoder.read();
      expect(errors).toEqual([]);
      expect(Object.keys(messages)).toEqual(["fileIdMesgs","workoutMesgs","workoutStepMesgs"]);
      expect(messages.fileIdMesgs?.[0]).toMatchObject({type:"workout",manufacturer:"development"});
      expect(messages.workoutMesgs?.[0]).toMatchObject({sport:"running", numValidSteps:schedule.length + 1});
      let seconds = 0;
      const reminders: number[] = [];
      messages.workoutStepMesgs?.forEach((step,i) => {
        expect(step).toMatchObject({messageIndex:i, targetType:"open", durationType:"time",
          wktStepName: i ? "Plancheck 30 g" : "Lopen"});
        if (i) reminders.push(seconds / 60);
        expect(step.durationTime).toBeGreaterThan(0);
        seconds += step.durationTime!;
      });
      expect(seconds).toBe(duration*60);
      expect(reminders).toEqual(schedule);
      expect(() => parseFit(bytes)).toThrow(/FIT/);
    }
  }
});

it("rejects malformed or unsupported schedules instead of clipping the workout", () => {
  for (const [duration,interval] of [[0,0],[1500,60],[76.5,30],[75,30],[150,-1],[150,15],[NaN,60]]) {
    expect(() => encodeRunningWorkout(duration,interval)).toThrow();
  }
});

it("keeps the longest export within the Garmin step limit and handles a one-minute final step", () => {
  for (const duration of [1411, 1440]) {
    const decoder = new Decoder(Stream.fromByteArray(encodeRunningWorkout(duration, 30)));
    const { messages, errors } = decoder.read();
    expect(errors).toEqual([]);
    expect(messages.workoutMesgs?.[0].wktName).toBe("FuelPlan " + duration + "m");
    expect(messages.workoutStepMesgs).toHaveLength(48);
    expect(messages.workoutStepMesgs?.at(-1)?.durationTime).toBe((duration - 1410) * 60);
  }
  expect(() => encodeRunningWorkout(1441, 30)).toThrow();
});

it("keeps the water-only, food and combined cues in active time, even across a FIT repeat", () => {
  for (const duration of [45, 76, 120, 750, 751, 795, 1001, 1440]) {
    for (const [drinkInterval, drinkMl] of [[15, 150], [20, 200], [30, 0], [60, 100]]) {
      for (const interval of duration > 75 ? [0, 30, 60] : [0]) {
        const plan = {duration, interval, drinkInterval, drinkMl, sport:"cycling" as const};
        const decoder = new Decoder(Stream.fromByteArray(encodeGarminWorkout(plan)));
        expect(decoder.checkIntegrity()).toBe(true);
        const {messages, errors} = decoder.read();
        expect(errors).toEqual([]);
        const steps = messages.workoutStepMesgs!;
        expect(steps.length).toBeLessThanOrEqual(50);
        expect(messages.workoutMesgs?.[0]).toMatchObject({sport:"cycling", numValidSteps:steps.length});
        expect(steps[0].wktStepName).toBe("Fietsen");
        const expanded: typeof steps = [];
        steps.forEach((s,i) => {
          expect(s.messageIndex).toBe(i);
          if (s.durationType === "time") expanded.push(s);
          else {
            expect(s.durationType).toBe("repeatUntilStepsCmplt");
            expect(s.durationStep).toBe(1);
            const block = expanded.slice(s.durationStep);
            for (let n = 1; n < s.repeatSteps!; n++) expanded.push(...block);
          }
        });
        const moments = timeline(duration, interval, drinkInterval, drinkMl);
        let minute = 0;
        expect(expanded).toHaveLength(moments.length + 1);
        expanded.forEach((step,i) => {
          if (i) {
            const m = moments[i-1];
            expect(minute).toBe(m.minute);
            expect(step.wktStepName!.includes("30 g")).toBe(Boolean(m.carbDoseG));
            expect(step.wktStepName!.includes(drinkMl ? drinkMl + " ml?" : "Dorst?")).toBe(m.drink);
          }
          expect(step.durationTime).toBeGreaterThan(0);
          minute += step.durationTime! / 60;
        });
        expect(minute).toBe(duration);
      }
    }
  }
});

it("refuses an unsafe or unrepresentable drink plan instead of silently changing it", () => {
  for (const [drinkInterval, drinkMl] of [[15,200],[10,100],[0,150],[20,-1],[20,NaN],[15,500]]) {
    expect(() => encodeGarminWorkout({duration:90, interval:60, drinkInterval, drinkMl})).toThrow();
  }
});

it("creates a separate two-minute device test without any intake instruction", () => {
  for (const sport of ["running","cycling"] as const) {
    const bytes = encodeGarminTest(sport);
    const decoder = new Decoder(Stream.fromByteArray(bytes));
    const {messages, errors} = decoder.read();
    expect(errors).toEqual([]);
    expect(messages.workoutMesgs?.[0]).toMatchObject({sport,wktName:"FuelPlan TEST"});
    expect(messages.workoutStepMesgs?.map(s => [s.wktStepName, s.durationTime]))
      .toEqual([["TEST start", 60],["TEST signaal", 60]]);
    expect(() => parseFit(bytes)).toThrow(/FIT/);
  }
});

it("matches the Connect IQ plan codes in source/Tests.mc", () => {
  for (const [duration,interval,drinkInterval,drinkMl,expected] of [
    [120,60,20,150,12022239], [120,60,0,0,12020017], [90,30,30,0,9013017],
    [45,0,15,150,4501204], [1440,60,60,200,144024384]
  ]) expect(garminPlanCode({duration,interval,drinkInterval,drinkMl})).toBe(expected);
});
