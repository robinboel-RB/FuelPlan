import { DOMParser, onErrorStopParsing } from "@xmldom/xmldom";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MAX_ACTIVITY_BYTES, parseActivity } from "@/integrations/watch/activityImport";

const start = "2026-02-28T10:00:00+01:00";
const lap = `<Lap StartTime="${start}">
  <TotalTimeSeconds>12.3</TotalTimeSeconds><DistanceMeters>80.5</DistanceMeters>
  <Track><Trackpoint><DistanceMeters>40</DistanceMeters></Trackpoint></Track>
</Lap>`;
const activity = `<Activity Sport="Running"><Id>${start}</Id>${lap}</Activity>`;
function tcx(contents = activity) {
  return `<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
    <Activities>${contents}</Activities>
  </TrainingCenterDatabase>`;
}

describe("single TCX activity", () => {
  beforeAll(() => {
    vi.stubGlobal("DOMParser", class extends DOMParser {
      constructor() { super({ onError: onErrorStopParsing }); }
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it("uses lap totals, rounds seconds once and applies the UTC offset", () => {
    const second = lap.replace("10:00:00", "10:00:13");
    expect(parseActivity(tcx(activity.replace(lap, lap + second)))).toEqual({
      startMs: Date.UTC(2026, 1, 28, 9), durationSeconds: 25, distanceMeters: 161, sport: "Running"
    });
  });

  it("accepts finite non-negative TCX doubles including scientific notation", () => {
    expect(parseActivity(tcx().replace("12.3", "+3.6E+03").replace("80.5", "1e4"))).toMatchObject({
      durationSeconds: 3600, distanceMeters: 10000
    });
    expect(parseActivity(tcx().replace("12.3", "12.").replace("80.5", ".5"))).toMatchObject({
      durationSeconds: 12, distanceMeters: 0.5
    });
  });

  it("reports incomplete distance as unknown, even when trackpoints exist", () => {
    const partial = lap.replace("<DistanceMeters>80.5</DistanceMeters>", "");
    expect(parseActivity(tcx(activity.replace(lap, lap + partial))).distanceMeters).toBeNull();
  });

  it("supports an Id timestamp, zero distance and a prefixed namespace", () => {
    const xml = tcx().replace(` StartTime="${start}"`, "").replace("80.5", "0")
      .replace("Running", "Biking").replace("xmlns=", "xmlns:t=").replace(/<(\/?)(\w+)/g, "<$1t:$2");
    expect(parseActivity(xml)).toMatchObject({ sport: "Biking", distanceMeters: 0, durationSeconds: 12 });
  });

  it.each([
    ["empty", ""],
    ["broken", tcx().slice(0, -1)],
    ["GPX", "<gpx/>"],
    ["DTD", "<!DOCTYPE TrainingCenterDatabase>" + tcx()],
    ["external entity", '<!ENTITY x SYSTEM "https://example.invalid/">' + tcx()],
    ["stylesheet", '<?xml-stylesheet type="text/xsl" href="test.xsl"?>' + tcx()],
    ["multiple", tcx(activity + activity)],
    ["wrong namespace", tcx().replace("Database/v2", "Database/v9")],
    ["no lap", tcx(activity.replace(lap, ""))],
    ["invalid calendar date", tcx().replaceAll("02-28", "02-30")],
    ["corrupt second lap", tcx(activity.replace(lap, lap + lap.replace(start, "bad")))],
    ["reversed laps", tcx(activity.replace(lap, lap + lap.replace("10:00:00", "09:59:55")))],
    ["missing offset", tcx().replaceAll("+01:00", "")],
    ["bad sport", tcx().replace("Running", "INVALID")],
    ["negative time", tcx().replace("12.3", "-1")],
    ["zero time", tcx().replace("12.3", "0")],
    ["repeated time", tcx().replace("12.3", "2</TotalTimeSeconds><TotalTimeSeconds>3")],
    ["negative distance", tcx().replace("80.5", "-1")],
    ["overflow", tcx().replace("80.5", "9".repeat(350))],
    ["exponent overflow", tcx().replace("12.3", "1e999")],
    ["negative scientific distance", tcx().replace("80.5", "-9e2")],
    ["hexadecimal", tcx().replace("12.3", "0x10")],
    ["missing exponent", tcx().replace("12.3", "1e+")],
    ["non-number", tcx().replace("12.3", "NaN")]
  ])("rejects %s", (_, xml) => {
    expect(() => parseActivity(xml)).toThrow(/TCX/);
  });

  it("caps the number of XML nodes before parsing", () => {
    expect(() => parseActivity("<x/>".repeat(300_001))).toThrow(/elementen/);
  });

  it("limits UTF-8 bytes before parsing XML", () => {
    expect(() => parseActivity("é".repeat(MAX_ACTIVITY_BYTES / 2 + 1))).toThrow(/8 MiB/);
  });
});
