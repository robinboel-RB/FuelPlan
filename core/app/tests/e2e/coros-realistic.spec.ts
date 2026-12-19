import { expect, test } from "@playwright/test";
import {
  Encoder, Profile, type Mesg, type FileIdMesg, type LapMesg, type RecordMesg,
  type SessionMesg, type EventMesg, type ActivityMesg
} from "@garmin/fitsdk";

test.use({ viewport: { width: 360, height: 780 } });

// Fictional route in the Atlantic. Two 5 km laps with a two-minute stop in between.
// Both export formats use the same samples. No activity file is checked in.
const startMs = Date.parse("2025-08-03T08:15:00+02:00");
const at = (seconds: number) => new Date(startMs + seconds * 1000);
const laps = [0, 1920].map((offset, index) => ({
  start: at(offset),
  end: at(offset + 1800),
  records: Array.from({ length: 61 }, (_, i) => {
    const distance = index * 5000 + i * 5000 / 60;
    return {
      timestamp: at(offset + i * 30), distance, heartRate: 135 + i % 16,
      lat: 0.123456, lon: -30.987654 + distance / 111320
    };
  })
}));

function trainingHubTcx() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"
      xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
      <Activities><Activity Sport="Running"><Id>${at(0).toISOString()}</Id>
        ${laps.map(({ start, records }) => `<Lap StartTime="${start.toISOString()}">
          <TotalTimeSeconds>1800.0</TotalTimeSeconds><DistanceMeters>5000.00</DistanceMeters>
          <Calories>310</Calories><Intensity>Active</Intensity><TriggerMethod>Distance</TriggerMethod>
          <Track>${records.map(r => `<Trackpoint>
            <Time>${r.timestamp.toISOString()}</Time>
            <Position><LatitudeDegrees>${r.lat}</LatitudeDegrees><LongitudeDegrees>${r.lon.toFixed(6)}</LongitudeDegrees></Position>
            <DistanceMeters>${r.distance.toFixed(2)}</DistanceMeters>
            <HeartRateBpm xsi:type="HeartRateInBeatsPerMinute_t"><Value>${r.heartRate}</Value></HeartRateBpm>
          </Trackpoint>`).join("")}</Track>
        </Lap>`).join("")}
        <Notes>synthetic-private-marker</Notes>
      </Activity></Activities>
    </TrainingCenterDatabase>`;
  return { name: "synthetic.tcx", mimeType: "application/xml", buffer: Buffer.from(xml) };
}

function mobileFit() {
  const enc = new Encoder();
  const msg = Profile.MesgNum;
  const write = <T extends Mesg>(num: number, data: T) => enc.onMesg(num, data);
  const semicircles = (degrees: number) => Math.round(degrees * 2 ** 31 / 180);
  write<FileIdMesg>(msg.FILE_ID, {
    type: "activity", manufacturer: "coros", product: 1, timeCreated: at(0),
    productName: "synthetic-private-marker", serialNumber: 76543210
  });
  for (const [index, { start, end, records }] of laps.entries()) {
    write<EventMesg>(msg.EVENT, { event: "timer", eventType: "start", timestamp: start });
    for (const r of records) {
      write<RecordMesg>(msg.RECORD, {
        timestamp: r.timestamp, heartRate: r.heartRate, distance: r.distance,
        positionLat: semicircles(r.lat), positionLong: semicircles(r.lon)
      });
    }
    write<EventMesg>(msg.EVENT, { event: "timer", eventType: "stopAll", timestamp: end });
    write<LapMesg>(msg.LAP, {
      messageIndex: index, event: "lap", eventType: "stop", timestamp: end,
      startTime: start, totalTimerTime: 1800, totalElapsedTime: 1800, totalDistance: 5000
    });
  }
  write<SessionMesg>(msg.SESSION, {
    startTime: at(0), timestamp: at(3720), sport: "running", numLaps: 2, firstLapIndex: 0,
    totalTimerTime: 3600, totalElapsedTime: 3720, totalDistance: 10000
  });
  write<ActivityMesg>(msg.ACTIVITY, {
    timestamp: at(3720), numSessions: 1, totalTimerTime: 3600, event: "activity", eventType: "stop"
  });
  return { name: "synthetic.fit", mimeType: "application/octet-stream", buffer: Buffer.from(enc.close()) };
}

for (const first of ["TCX", "FIT"] as const) {
  test(`COROS mobile import, ${first} first, saves one private summary across formats`, async ({ page }) => {
    const files = { TCX: trainingHubTcx(), FIT: mobileFit() };
    await page.goto("/");
    // Wait for the unrelated planning API request to finish before observing file imports.
    await expect(page.getByRole("button", { name: "Open livecoach", exact: true }).first()).toBeEnabled({ timeout: 20000 });
    await page.getByRole("link", { name: "Horloges", exact: true }).click();
    await page.getByRole("button", { name: "COROS" }).click();
    await page.getByRole("link", { name:"Importeer in Historiek" }).click();
    const history = page.locator("#history");
    await history.getByText("Importeer een FIT of TCX", {exact:true}).click();
    const picker = history.getByLabel(/Importeer één TCX van COROS/);
    const rows = history.locator("article");

    const snapshot = () => page.evaluate(async () => {
      const { ["fuelplan.history.v1"]: historyJson, ...other } = { ...localStorage };
      return { rows: JSON.parse(historyJson ?? "[]"), other, session: { ...sessionStorage },
        databases: await indexedDB.databases() };
    });
    const before = await snapshot();
    const uploads: string[] = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (request.method() !== "GET" || /synthetic|76543210|0\.123456|Trackpoint/i.test(url.href)) {
        uploads.push(request.method() + " " + url.pathname);
      }
    });

    await picker.setInputFiles(files[first]);
    await expect(history.getByRole("status")).toContainText("lokaal bewaard");
    await expect(rows).toContainText("60 min 0 s · 10.00 km");
    const expected = { ...before, rows: [{
      id: `import-${startMs}-Running-3600`, source: `COROS · ${first}`,
      startMs, durationSeconds: 3600, distanceMeters: 10000, sport: "Running"
    }] };
    expect(await snapshot()).toEqual(expected);

    await picker.setInputFiles(files[first === "TCX" ? "FIT" : "TCX"]);
    await expect(history.getByRole("status")).toContainText("staat al in je historiek");
    await expect(rows).toHaveCount(1);
    expect(await snapshot()).toEqual(expected);
    expect(uploads).toEqual([]);

    await page.reload();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(`COROS · ${first}`);
    await expect(rows).toContainText("60 min 0 s · 10.00 km");
  });
}
