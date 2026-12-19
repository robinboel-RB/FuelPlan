import { Decoder, Stream } from "@garmin/fitsdk";
import { expect, it } from "vitest";
import { encodeRunningWorkout } from "@/integrations/watch/garminWorkout";
import { nutrition } from "@/engine/nutrition";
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
