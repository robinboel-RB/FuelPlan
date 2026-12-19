// Bluetooth SIG Heart Rate Service 0x180D, measurement 0x2A37.
// Do not treat poor skin contact or a missing measurement as a resting pulse.
export function readHeartRate(data?: DataView | null): number | null {
  if (!data || data.byteLength < 2) return null;
  const flags = data.getUint8(0);
  if ((flags & 4) && !(flags & 2)) return null;
  const wide = (flags & 1) !== 0;
  if (wide && data.byteLength < 3) return null;
  const value = wide ? data.getUint16(1, true) : data.getUint8(1);
  return value > 0 && value <= 300 ? value : null;
}

// Minimal structural Web Bluetooth types. The feature is unavailable in many browsers.
export type Measure = EventTarget & {
  value?: DataView;
  startNotifications(): Promise<Measure>;
};
type Service = { getCharacteristic(name: string): Promise<Measure> };
type Connection = {
  connect(): Promise<Connection>;
  disconnect(): void;
  getPrimaryService(name: string): Promise<Service>;
};
type Device = EventTarget & { gatt?: Connection };
type Adapter = { requestDevice(options: { filters: { services: string[] }[] }): Promise<Device> };

export function heartRateAdapter() {
  return (navigator as Navigator & { bluetooth?: Adapter }).bluetooth;
}

export function listenToPulse(
  adapter: Adapter, onReading: (bpm: number | null) => void, onStop: (message: string) => void
) {
  let stopped = false;
  let device: Device | undefined;
  let sensor: Measure | undefined;
  function changed() { if (!stopped) onReading(readHeartRate(sensor?.value)); }
  function lost() { stop(); onStop("Verbinding verbroken. Koppel opnieuw als je verder wil meten."); }
  function stop() {
    stopped = true;
    device?.removeEventListener("gattserverdisconnected", lost);
    sensor?.removeEventListener("characteristicvaluechanged", changed);
    device?.gatt?.disconnect();
  }
  async function connect() {
    try {
      device = await adapter.requestDevice({ filters: [{ services: ["heart_rate"] }] });
      if (stopped) return;
      if (!device.gatt) throw Error();
      device.addEventListener("gattserverdisconnected", lost);
      const server = await device.gatt.connect();
      if (stopped) return server.disconnect();
      const service = await server.getPrimaryService("heart_rate");
      if (stopped) return;
      sensor = await service.getCharacteristic("heart_rate_measurement");
      if (stopped) return;
      sensor.addEventListener("characteristicvaluechanged", changed);
      await sensor.startNotifications();
    } catch (error) {
      if (stopped) return;
      stop();
      onStop(error instanceof Error && error.name === "NotFoundError"
        ? "Geen sensor gekozen. Je kan zonder hartslag verder."
        : "Geen verbinding. Controleer of je toestel hartslag via bluetooth uitzendt en probeer opnieuw.");
    }
  }
  void connect();
  return stop;
}
