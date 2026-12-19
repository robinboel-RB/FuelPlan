"use client";
import { useEffect, useRef, useState } from "react";
import { heartRateAdapter, listenToPulse } from "@/integrations/watch/heartRate";

export function Pulse() {
  const [available, setAvailable] = useState(false);
  const [listening, setListening] = useState(false);
  const [bpm, setBpm] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const detach = useRef<(() => void) | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => {
    setAvailable(!!heartRateAdapter()?.requestDevice);
    function release() {
      detach.current?.();
      detach.current = null;
      window.clearTimeout(timeout.current);
    }
    function hide() {
      if (document.hidden && detach.current) {
        release();
        setBpm(null); setListening(false);
        setStatus("Meting gestopt toen je het scherm verliet. Je planning blijft lopen.");
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); release(); };
  }, []);
  function done(message: string) {
    window.clearTimeout(timeout.current);
    detach.current = null;
    setListening(false); setBpm(null); setStatus(message);
  }
  function toggle() {
    if (detach.current) { detach.current(); done("Meting gestopt."); return; }
    const adapter = heartRateAdapter();
    if (!adapter) return;
    setListening(true);
    setStatus("Kies een sensor. Wacht op de eerste hartslag.");
    const stale = () => { setBpm(null); setStatus("Geen recente meting. Controleer het contact met je huid en de verbinding."); };
    timeout.current = window.setTimeout(stale, 20_000);
    detach.current = listenToPulse(adapter, value => {
      window.clearTimeout(timeout.current);
      if (value === null) return stale();
      setBpm(value); setStatus("");
      timeout.current = window.setTimeout(stale, 10_000);
    }, done);
  }
  return <details className="fp-card fp-details lc-pulse">
    <summary>Hartslag via bluetooth {bpm && <strong>{bpm} bpm</strong>}</summary>
    {available ? <div className="space-y-3">
      <p className="fp-copy">Zet hartslag uitzenden aan op je horloge of borstband. Kies vervolgens de sensor. Gewoon gekoppeld zijn met je telefoon volstaat niet.</p>
      <button className="fp-secondary w-full" onClick={toggle}>{listening ? "Meting stoppen" : "Koppel hartslagsensor"}</button>
      {status && <p className="fp-copy" role="status">{status}</p>}
      <p className="fp-copy">Alleen zichtbaar op dit scherm. Je hartslag wordt niet bewaard en verandert je porties niet. Vergrendel je de telefoon, dan stopt de meting.</p>
    </div> : <p className="fp-copy">Deze browser biedt geen Web Bluetooth. Bekijk je hartslag op je horloge. Je eet- en drinkplan werkt ook zonder sensor.</p>}
  </details>;
}
