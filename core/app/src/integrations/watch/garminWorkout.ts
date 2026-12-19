import { Encoder, Profile, type FileIdMesg, type WorkoutMesg, type WorkoutStepMesg } from "@garmin/fitsdk";
import { describeMoment, timeline } from "@/engine/nutrition";

import { garminPlanCode, type GarminPlan, type GarminSport } from "./garminCode";

function timed(minutes: number, name: string, notes: string): WorkoutStepMesg {
  // duration_value is in milliseconds. Decoders expose duration_time in seconds.
  return { wktStepName: name, notes, durationType: "time", durationValue: minutes * 60_000,
    targetType: "open", targetValue: 0, intensity: "active" };
}

function encode(sport: GarminSport, name: string, steps: WorkoutStepMesg[]) {
  if (sport !== "running" && sport !== "cycling") throw new Error("Onbekende sport.");
  if (!steps.length || steps.length > 50) throw new Error("Garmin ondersteunt maximaal 50 stappen.");
  const encoder = new Encoder();
  const file: FileIdMesg = {
    type: "workout", manufacturer: "development", product: 1,
    timeCreated: new Date(), serialNumber: crypto.getRandomValues(new Uint32Array(1))[0] || 1
  };
  encoder.onMesg(Profile.MesgNum.FILE_ID, file);
  const workout: WorkoutMesg = { sport, numValidSteps: steps.length, wktName: name };
  encoder.onMesg(Profile.MesgNum.WORKOUT, workout);
  steps.forEach((step, messageIndex) => {
    const message: WorkoutStepMesg = { messageIndex, ...step };
    encoder.onMesg(Profile.MesgNum.WORKOUT_STEP, message);
  });
  return encoder.close();
}

// This is a timed workout, never an activity recording. A new step starts
// at each unique reminder. No profile, no inferred intake, no step at finish.
export function encodeGarminWorkout({
  duration, interval, drinkInterval = 0, drinkMl = 0, sport = "running"
}: GarminPlan) {
  // The caller already applies the age rules. Check the transport's accepted
  // intervals/volumes as well, so malformed plans never change on export.
  if (garminPlanCode({duration, interval, drinkInterval, drinkMl}) === null) {
    throw new Error("Dit schema past niet in de Garmin-export.");
  }
  const moments = timeline(duration, interval, drinkInterval, drinkMl);
  const first = moments[0]?.minute ?? duration;
  const start = timed(first, sport === "running" ? "Lopen" : "Fietsen", "Op eigen tempo.");
  const checks = moments.map((moment, i) => {
    const length = (moments[i+1]?.minute ?? duration) - moment.minute;
    const drink = moment.drinkMl ? moment.drinkMl + " ml?" : "Dorst?";
    const name = !moment.drink ? "Plancheck 30 g" :
      moment.carbDoseG ? "30 g + " + drink : drink;
    return timed(length, name, describeMoment(moment).body);
  });
  let steps = [start, ...checks];
  if (steps.length > 50) {
    // All supported intervals divide 60. Repeat complete hours starting at
    // the first cue and leave the final, possibly partial hour unmodified.
    const count = Math.floor((duration - first) / 60);
    const width = moments.findIndex(m => m.minute === first + 60);
    if (count < 2 || width < 1) throw new Error("Geen herhaalbaar Garmin-schema.");
    const repeat: WorkoutStepMesg = {
      durationType: "repeatUntilStepsCmplt", durationValue: 1,
      targetType: "open", targetValue: count
    };
    steps = [start, ...checks.slice(0, width), repeat, ...checks.slice(width * count)];
  }
  return encode(sport, "FuelPlan " + duration + "m", steps);
}

// Existing clients only provide a running duration and food interval.
export function encodeRunningWorkout(duration: number, interval: number) {
  return encodeGarminWorkout({ duration, interval });
}

export function encodeGarminTest(sport: GarminSport) {
  return encode(sport, "FuelPlan TEST", [
    timed(1, "TEST start", "Controleer na 1 min het seintje."),
    timed(1, "TEST signaal", "Geen inname. Verwijder deze test.")
  ]);
}
