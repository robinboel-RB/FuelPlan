import { Encoder, Profile, type FileIdMesg, type WorkoutMesg, type WorkoutStepMesg } from "@garmin/fitsdk";

// This is a timed running workout, not an activity recording. A new step starts
// at each reminder. Never add a zero-length step at the finish or include the profile.
export function encodeRunningWorkout(duration: number, interval: number) {
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440 ||
      ![0, 30, 60].includes(interval) || (duration <= 75 && interval !== 0)) {
    throw new Error("Dit schema past niet in de Garmin-export.");
  }
  // Garmin Support wZ52AaLbLG2GC1Lxu2l4k7. Keep the device limit explicit
  // in case FuelPlan later supports shorter intervals or multi-day exports.
  const stepLength = interval || duration;
  const count = Math.ceil(duration / stepLength);
  if (count > 50) throw new Error("Garmin ondersteunt maximaal 50 stappen.");
  const encoder = new Encoder();
  const file: FileIdMesg = {
    type: "workout", manufacturer: "development", product: 1,
    timeCreated: new Date(), serialNumber: crypto.getRandomValues(new Uint32Array(1))[0] || 1
  };
  encoder.onMesg(Profile.MesgNum.FILE_ID, file);
  const workout: WorkoutMesg = {
    sport: "running", numValidSteps: count, wktName: "FuelPlan " + duration + "m"
  };
  encoder.onMesg(Profile.MesgNum.WORKOUT, workout);
  for (let i = 0; i < count; i++) {
    const length = Math.min(stepLength, duration - i * stepLength);
    const step: WorkoutStepMesg = {
      messageIndex: i, wktStepName: i ? "Plancheck 30 g" : "Lopen",
      notes: i ? "Check je plan. Haal niets in." : "Loop op eigen tempo.",
      // FIT duration_value is in milliseconds. Decoders expose duration_time in seconds.
      durationType: "time", durationValue: length * 60_000,
      targetType: "open", targetValue: 0, intensity: "active"
    };
    encoder.onMesg(Profile.MesgNum.WORKOUT_STEP, step);
  }
  return encoder.close();
}
