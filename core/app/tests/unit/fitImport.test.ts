import { describe, it, expect } from "vitest";
import { Encoder, Profile, type FileIdMesg, type SessionMesg } from "@garmin/fitsdk";
import { parseFit } from "@/integrations/watch/fitImport";
import { MAX_ACTIVITY_BYTES } from "@/integrations/watch/activityImport";

const startTime = new Date("2025-01-02T03:04:05Z");
function activity(count = 1, type: FileIdMesg["type"] = "activity") {
  const encoder = new Encoder();
  const file: FileIdMesg = { type, timeCreated: startTime, manufacturer: "development", product: 1 };
  encoder.onMesg(Profile.MesgNum.FILE_ID, file);
  for (let i=0; i<count; i++) {
    const session: SessionMesg = {
      sport: "running", startTime, totalTimerTime: 4500.1, totalElapsedTime: 5000,
      totalDistance: 11200, avgHeartRate: 139
    };
    encoder.onMesg(Profile.MesgNum.SESSION, session);
  }
  return encoder.close();
}

describe("Garmin FIT activity import", () => {
  it("uses active seconds and SI units and keeps no sensor data", () => {
    expect(parseFit(activity())).toEqual({
      startMs: startTime.getTime(), durationSeconds: 4500, distanceMeters: 11200, sport: "Running"
    });
  });
  it("rejects CRC failures, oversized binary files and multisport or non-activity files", () => {
    const corrupt = activity();
    corrupt[corrupt.length-1] ^= 1;
    for (const data of [corrupt, new Uint8Array(0), new Uint8Array(MAX_ACTIVITY_BYTES+1),
        activity(0), activity(2), activity(1, "workout")]) {
      expect(() => parseFit(data)).toThrow(/FIT/);
    }
  });
});
