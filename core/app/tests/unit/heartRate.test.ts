import { it, expect, vi } from "vitest";
import { type Measure, readHeartRate, listenToPulse } from "@/integrations/watch/heartRate";

it("handles flags, 8 and 16 bit formats, missing contact and truncated BLE measurements", () => {
  const decode = (...bytes: number[]) => readHeartRate(new DataView(new Uint8Array(bytes).buffer));
  expect(decode(0,145)).toBe(145);
  expect(decode(7,4,1)).toBe(260);
  expect(decode(4,148)).toBeNull();
  expect(decode(6,148,5,0)).toBe(148);
  for (const raw of [[],[1,150],[0,0],[1,254,255]]) expect(decode(...raw)).toBeNull();
});

it("uses the standard service, ignores late data and removes listeners on disconnect", async () => {
  const measurement: Measure = Object.assign(new EventTarget(), {
    startNotifications: vi.fn(async (): Promise<Measure> => measurement),
    value: new DataView(new Uint8Array([0,154]).buffer)
  });
  const getCharacteristic = vi.fn(async () => measurement);
  const getPrimaryService = vi.fn(async () => ({ getCharacteristic }));
  const device = Object.assign(new EventTarget(), { gatt: {connect: async () => ({getPrimaryService}), disconnect:vi.fn()} });
  const requestDevice = vi.fn(async () => device);
  const reading = vi.fn(), lost = vi.fn();
  const adapter = { requestDevice } as unknown as Parameters<typeof listenToPulse>[0];
  listenToPulse(adapter, reading, lost);
  await vi.waitFor(() => expect(measurement.startNotifications).toHaveBeenCalledOnce());
  expect(requestDevice).toHaveBeenCalledWith({filters:[{services:["heart_rate"]}]});
  expect(getPrimaryService).toHaveBeenCalledWith("heart_rate");
  expect(getCharacteristic).toHaveBeenCalledWith("heart_rate_measurement");
  measurement.dispatchEvent(new Event("characteristicvaluechanged"));
  expect(reading).toHaveBeenCalledWith(154);
  device.dispatchEvent(new Event("gattserverdisconnected"));
  measurement.dispatchEvent(new Event("characteristicvaluechanged"));
  expect(reading).toHaveBeenCalledOnce();
  expect(lost).toHaveBeenCalledOnce();
});
