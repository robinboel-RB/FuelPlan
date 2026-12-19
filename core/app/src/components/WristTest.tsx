"use client";

import { useEffect, useRef, useState } from "react";
import { getPushAuthHeaders } from "@/lib/push/clientIdentity";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";

export const brands = { "Galaxy Watch": "galaxy", Garmin: "garmin", COROS: "coros" } as const;
export type Device = keyof typeof brands;
export const PENDING_KEY = "fuelplan.wrist.pending.v1";
type Pending = { device: Device; id: string; due: number; attempts: number; scheduled: boolean };
const TTL = 300_000;

export function readPending(): Pending | null {
  try {
    const test = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    return test && Object.hasOwn(brands, test.device) && /^mobile_[0-9a-f]{32}$/.test(test.id)
      && Number.isFinite(test.due) && Number.isInteger(test.attempts) ? test : null;
  } catch { return null; }
}

const tag = (test: Pending) => "fuelplan-watch-" + brands[test.device] + "-" + test.id.slice(7);
async function receipt(test: Pending) {
  const cache = await caches.open("fuelplan-wrist-v1");
  const response = await cache.match("/__wrist/" + tag(test));
  const row = await response?.json();
  return row && /^\d{4}$/.test(row.code) && Number.isFinite(row.at) && row.at <= Date.now() &&
    Date.now() - row.at < TTL ? row : null;
}

async function post(action: "start" | "stop", body: object) {
  const response = await fetch("/api/session/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getPushAuthHeaders() },
    signal: AbortSignal.timeout(15000), body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => null);
  return { ok: response.ok && result?.ok === true, result, status: response.status };
}

export function WristTest({device, onVerified, onBack}: {
  device: Device; onVerified: () => void; onBack: () => void;
}) {
  const [test, setTest] = useState(readPending);
  const [now, setNow] = useState(Date.now);
  const [shown, setShown] = useState(0);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const inFlight = useRef(false);

  function save(next: Pending | null) {
    if (next) localStorage.setItem(PENDING_KEY, JSON.stringify(next));
    else if (readPending()?.id === test?.id) localStorage.removeItem(PENDING_KEY);
    setTest(next);
  }
  useEffect(() => {
    if (!test) return;
    let active = true;
    const update = async () => {
      if (document.hidden) return;
      const row = await receipt(test).catch(() => null);
      if (active) {
        setNow(Date.now());
        if (row) setShown(row.at);
      }
    };
    void update();
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [test]);

  async function start() {
    if (inFlight.current) return;
    setError("");
    if (!navigator.onLine) return setError("Je bent offline. Maak verbinding en probeer opnieuw.");
    if (!("Notification" in window) || Notification.permission !== "granted")
      return setError("Ga terug en geef FuelPlan eerst toestemming voor meldingen.");
    inFlight.current = true;
    setWaiting(true);
    let reserved = false;
    try {
      if (localStorage.getItem(LIVE_KEY) || localStorage.getItem(SERVER_PLAN_KEY) || readPending())
        return setError("Er loopt al een test of training. Open Horloges opnieuw om verder te gaan.");
      await caches.open("fuelplan-wrist-v1");
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");
      const next = { device, id: "mobile_" + nonce, due: Date.now() + 30000, scheduled: false, attempts: 0 };
      setShown(0);
      setCode("");
      setNow(Date.now());
      save(next);
      reserved = true;
      const {ok, result, status} = await post("start", {watchTest: brands[device], mobilePlanId: next.id});
      if (readPending()?.id !== next.id) return;
      if (!ok && status >= 400 && status < 500) {
        localStorage.removeItem(PENDING_KEY);
        setTest(null);
        return setError(status === 429 ? "Wacht een minuut voor je opnieuw test." :
          "Je telefoon is niet aangemeld. Ga terug naar Meldingen en meld hem opnieuw aan.");
      }
      const event = result?.events?.[0];
      if (!ok || result.sessionId !== next.id || event?.tag !== tag(next) ||
        event.eventType !== "watch-test" || !Number.isFinite(event.triggerAt)) throw Error();
      // Use the phone's clock for the countdown. Delivery remains server-side.
      save({...next, scheduled: true});
    } catch {
      setError(reserved ? "De planning is niet bevestigd. Wacht even of annuleer de test." :
        "Testen lukt niet. Open FuelPlan met internet en laat lokale opslag toe.");
    } finally { setWaiting(false); inFlight.current = false; }
  }

  async function end(cancel: boolean) {
    if (!test || inFlight.current) return;
    inFlight.current = true;
    setError("");
    setWaiting(true);
    try {
      if (cancel && !shown) {
        const response = await post("stop", {sessionId: test.id});
        if (!response.ok && response.status !== 404) throw Error();
      }
      save(null);
      setShown(0);
      setCode("");
    } catch {
      setError("Annuleren is niet bevestigd. Probeer opnieuw met internet. Er kan nog één testmelding volgen.");
    } finally { inFlight.current = false; setWaiting(false); }
  }

  async function verify() {
    if (!test || test.device !== device || inFlight.current) return;
    inFlight.current = true;
    try {
      const row = await receipt(test);
      const current = readPending();
      if (!row || current?.id !== test.id || current.attempts >= 3)
        return setError("De code is verlopen. Start een nieuwe test.");
      if (code !== row.code) {
        save({...current, attempts: current.attempts + 1});
        setCode("");
        return setError("Die code klopt niet. Kijk op je horloge.");
      }
      onVerified();
      save(null);
    } catch { setError("Bewaren mislukt. Controleer je lokale opslag."); }
    finally { inFlight.current = false; }
  }

  const expired = test && (test.attempts >= 3 || now >= (shown ? shown + TTL : test.due + 120000));
  const seconds = test ? Math.max(0, Math.ceil((test.due - now) / 1000)) : 0;
  return <section className="space-y-4" aria-label="Test op je pols">
    <h3 className="text-xl font-bold">Test op je {device}</h3>
    {!test ? <>
      <p className="fp-copy">Draag je horloge. Start de test, sluit FuelPlan en vergrendel je telefoon. Na ongeveer 30 seconden krijg je één melding met vier cijfers.</p>
      <p className="fp-copy">Onthoud de code op je pols. Tik op de melding of open FuelPlan opnieuw via <strong>Horloges</strong>. Je hebt vijf minuten.</p>
      <button className="fp-primary" disabled={waiting} onClick={start}>Start test van 30 seconden</button>
      <button className="fp-text-link" onClick={onBack} disabled={waiting}>Terug</button>
    </> : expired ? <>
      <p className="fp-notice">{test.attempts >= 3 ? "Drie keer een verkeerde code." : "De test is verlopen."} Controleer je instellingen en probeer opnieuw.</p>
      <button className="fp-secondary w-full" onClick={() => end(false)}>Nieuwe test voorbereiden</button>
    </> : <>
      {shown ? <form className="space-y-3" onSubmit={event => {event.preventDefault(); void verify();}}>
        <p className="fp-copy">Je telefoon heeft de melding getoond. Geef de code alleen in als je ze ook op je pols zag.</p>
        <label className="block font-semibold" htmlFor="wrist-code">Code op je horloge</label>
        <input id="wrist-code" className="w-full rounded-xl border border-cyan-300 bg-slate-950 p-3 text-center text-2xl tracking-[.4em]"
          value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0,4))}
          inputMode="numeric" autoComplete="off" maxLength={4} placeholder="····"/>
        <button className="fp-primary" disabled={code.length !== 4 || waiting}>Bevestig code</button>
      </form> : <>
        <p role="status" className="font-bold text-cyan-200">{waiting ? "Even geduld…" :
          test.scheduled ? "Test ingepland" : "Wachten op bevestiging"}</p>
        {seconds > 0 && <p className="text-4xl font-semibold tabular-nums">{seconds} s</p>}
        <p className="fp-copy">{seconds ? "Sluit de app en vergrendel je telefoon. Lees de vier cijfers op je pols en kom hier terug." :
          "Nog geen melding op dit toestel. Controleer je internetverbinding en wacht even."}</p>
      </>}
      <button className="fp-text-link" onClick={() => end(true)} disabled={waiting}>Annuleer test</button>
    </>}
    {error && <p role="alert" className="fp-notice">{error}</p>}
    <details className="fp-details">
      <summary>Geen melding op je horloge?</summary>
      <p className="fp-copy">Enkel op je telefoon? Controleer bluetooth en zet Niet storen uit. Kijk welke app de melding stuurt en laat die toe op je horloge. Test ook tijdens het sporten.</p>
      <p className="fp-copy mt-2">Nergens een melding? Open FuelPlan op dezelfde telefoon en in dezelfde browser. Controleer internet, meldingsrechten en batterijbesparing. Annuleer de test en ga terug naar Meldingen.</p>
    </details>
  </section>;
}
