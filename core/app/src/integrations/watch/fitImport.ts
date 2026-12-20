import { garminSession } from "./garminResult";
import { Decoder, Stream, type FieldDescriptionMesg } from "@garmin/fitsdk";
import { MAX_ACTIVITY_BYTES, type ActivitySummary } from "./activityImport";

function invalid(): never {
  throw new Error("Ongeldige FIT. Kies één onbeschadigde activiteit met een starttijd en timertijd.");
}

// Garmin FIT SDK returns scaled SI values. Discard samples, serials and coordinates.
export function parseFit(bytes: Uint8Array): ActivitySummary {
  if (bytes.length > MAX_ACTIVITY_BYTES || bytes.length < 14) invalid();
  try {
    const decoder = new Decoder(Stream.fromByteArray(bytes));
    if (!decoder.isFIT() || !decoder.checkIntegrity()) invalid();
    let count = 0;
    const fields: { key: number; definition: FieldDescriptionMesg }[] = [];
    const { messages, errors } = decoder.read({
      mergeHeartRates: false,
      includeUnknownData: false,
      expandComponents: false,
      expandSubFields: false,
      fieldDescriptionListener(key, _app, definition) { fields.push({key, definition}); },
      mesgListener() { if (++count > 150_000) invalid(); }
    });
    if (errors.length || messages.fileIdMesgs?.length !== 1 ||
        messages.fileIdMesgs[0].type !== "activity" || messages.sessionMesgs?.length !== 1) invalid();
    const { startTime, totalTimerTime, totalDistance, sport } = messages.sessionMesgs[0];
    if (!(startTime instanceof Date) || !Number.isFinite(startTime.getTime()) ||
        typeof totalTimerTime !== "number" || !Number.isFinite(totalTimerTime) || totalTimerTime < 0.5 ||
        (totalDistance != null && (!Number.isFinite(totalDistance) || totalDistance < 0))) invalid();
    const garmin = garminSession(messages.developerDataIdMesgs ?? [], fields, messages.sessionMesgs[0]);
    return {
      ...(garmin && { garmin }),
      startMs: startTime.getTime(),
      durationSeconds: Math.round(totalTimerTime),
      distanceMeters: totalDistance ?? null,
      sport: sport === "running" ? "Running" : sport === "cycling" ? "Biking" : "Other"
    };
  } catch { return invalid(); }
}
