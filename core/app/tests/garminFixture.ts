import { Encoder, Profile, type DeveloperDataIdMesg, type FieldDescriptionMesg, type FileIdMesg, type SessionMesg } from "@garmin/fitsdk";

// Synthetic activity, produced with Garmin's FIT SDK. Only timing and test
// values. The arbitrary data index and reverse definition order exercise the
// distinction between a developer key, an app UUID and a field number.
export function garminFixture({
  mode = "solo", values, appId, wrongName, marked = false, sport = "cycling", seconds = 7200, duplicate = false
}: { mode?: "solo" | "field"; values?: number[]; appId?: string; wrongName?: number; marked?: boolean;
    sport?: SessionMesg["sport"]; seconds?: number; duplicate?: boolean } = {}) {
  const startTime = new Date("2026-03-20T08:30:00Z");
  const encoder = new Encoder();
  const file: FileIdMesg = { type: "activity", timeCreated: startTime, manufacturer: "development", product: 1 };
  encoder.onMesg(Profile.MesgNum.FILE_ID, file);
  const bytes = appId ?? (mode === "field" ? "2269f79434754509ae2a666dc52dc4c8" : "add6facd0cde40a6871beb9642604cba");
  const developer: DeveloperDataIdMesg = { developerDataIndex: 2, applicationId: [...Buffer.from(bytes, "hex")] };
  encoder.onMesg(Profile.MesgNum.DEVELOPER_DATA_ID, developer);
  if (duplicate) encoder.onMesg(Profile.MesgNum.DEVELOPER_DATA_ID, developer);
  const ids = ["fuelplan_code","fuelplan_alerts","fuelplan_grams","fuelplan_water","fuelplan_drinks"];
  const units = mode === "field" ? ["FP1F","keer"] : ["FP1S","x","g","ml","x"];
  const fields: Record<string, number> = {};
  const data = values ?? (mode === "field" ? [12022239, 4] : [12022239, 5, 15, 300, 2]);
  for (let i = data.length - 1; i >= 0; i--) {
    const desc: FieldDescriptionMesg = { developerDataIndex: 2, fieldDefinitionNumber: i,
      ...(marked && {units:units[i]}), fitBaseTypeId: i === 0 ? 134 : 132, nativeMesgNum: 18, fieldName: wrongName === i ? "other" : ids[i] };
    const key = i + 10;
    encoder.addDeveloperField(key, developer, desc);
    encoder.onMesg(Profile.MesgNum.FIELD_DESCRIPTION, desc);
    fields[key] = data[i];
  }
  const session: SessionMesg = { startTime, sport, ...(marked && mode === "solo" && {sportProfileName:"FuelPlan Solo"}), totalDistance: 13500, totalTimerTime: seconds,
    totalElapsedTime: seconds + 120, developerFields: fields };
  encoder.onMesg(Profile.MesgNum.SESSION, session);
  return encoder.close();
}
