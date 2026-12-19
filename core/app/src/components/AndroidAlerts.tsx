"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { LIVE_KEY, SERVER_PLAN_KEY } from "@/state/history";

const watches = {
  "Galaxy Watch": ["galaxy", "Galaxy Wearable"],
  Garmin: ["garmin", "Garmin Connect"],
  COROS: ["coros", "de COROS-app"]
} as const;

type Props = { device: keyof typeof watches; duration: number; interval: number };

export function AndroidAlerts({ device, duration, interval }: Props) {
  const [fallback, setFallback] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [watch, companion] = watches[device];
  useEffect(() => {
    // A Chrome fallback must not include the current search string, a profile or a session id.
    if (/Android/i.test(navigator.userAgent) && /Chrome\//i.test(navigator.userAgent)) {
      setFallback(encodeURIComponent(window.location.origin + "/#log"));
    }
  }, []);

  const valid = Number.isInteger(duration) && duration >= 15 && duration <= 720 &&
    (interval === 0 || (duration > 75 && (interval === 30 || interval === 60)));
  const suffix = "#Intent;scheme=fuelplan;package=be.fuelplan.watch;S.browser_fallback_url=" + fallback + ";end";
  function guard(event: MouseEvent<HTMLAnchorElement>) {
    // An alarm can have been requested in another tab since this page was rendered.
    try {
      if (localStorage.getItem(LIVE_KEY) === null && localStorage.getItem(SERVER_PLAN_KEY) === null) return;
    } catch { /* Do not risk a second timer if storage is unavailable. */ }
    event.preventDefault();
    setBlocked(true);
  }

  if (blocked) return <p className="fp-notice" role="alert">
    Controleer eerst je timer en je servermeldingen in de <a href="/live-session" className="underline">livecoach</a>.
  </p>;
  return <section aria-label="Android-meldingen" className="space-y-3 rounded-2xl border border-cyan-300/30 bg-cyan-300/5 p-4 text-sm leading-6">
    <h3 className="text-lg font-bold">Met de webapp dicht</h3>
    <p>De aparte Android-app houdt je timer bij. Laat {companion} de meldingen van FuelPlan doorgeven via bluetooth.</p>
    {fallback ? <>
      <p className="text-slate-300">Geef in de app toestemming en tik op <strong>Test over 30 seconden</strong>.
        Vergrendel je telefoon. Vul de vier cijfers die je op je horloge ziet in de app in.</p>
      <a className="fp-secondary w-full" rel="noreferrer" onClick={guard}
        href={`intent://alerts/v1?watch=${watch}${suffix}`}>Test openen voor {device}</a>
      {valid ? <>
        <a className="fp-primary" rel="noreferrer" onClick={guard}
          href={`intent://alerts/v1?duration=${duration}&interval=${interval}&watch=${watch}${suffix}`}>Plan openen in de app</a>
        <p>Controleer je plan en tik daar op <strong>Start training</strong>. {interval === 0
          ? "Je timer loopt zonder eetmeldingen."
          : "Laat andere timers uit."} Je test en historiek blijven in de Android-app.</p>
      </> : <p className="text-amber-200">Kies op Home een duur van 15 tot 720 hele minuten voor de Android-timer.</p>}
      <p className="text-slate-300">Opent de app niet? Gebruik Chrome op Android met FuelPlan geïnstalleerd of kies de optie hieronder.</p>
    </> : <p className="text-slate-300">Open deze pagina in Chrome op Android met FuelPlan geïnstalleerd om de test en je plan te openen.</p>}
  </section>;
}
