"use client";

import { useEffect, useState } from "react";

export function GalaxyTransfer({ duration, interval }: { duration: number; interval: number }) {
  const [fallback, setFallback] = useState("");
  useEffect(() => {
    if (/Android/i.test(navigator.userAgent)) {
      // Send no referrer parameters, credentials, profile fields or workout IDs.
      setFallback(encodeURIComponent(window.location.origin + window.location.pathname + "#log"));
    }
  }, []);

  const supported = Number.isInteger(duration) && duration >= 15 && duration <= 720 &&
    (interval === 0 || (duration > 75 && (interval === 30 || interval === 60)));
  if (!supported) {
    return <p className="text-sm text-amber-200">
      Dit plan past niet op de Galaxy Watch. Gebruik de telefoontimer. Overdracht werkt voor
      15 tot 720 hele minuten, zonder seintjes of vanaf 76 minuten met een interval van 30 of 60 minuten.
    </p>;
  }

  const href = `intent://plan/v1?duration=${duration}&interval=${interval}` +
    `#Intent;scheme=fuelplan;package=be.fuelplan.watch;S.browser_fallback_url=${fallback};end`;

  return <div className="space-y-3 text-sm leading-6 text-slate-300">
    <p>Eenmalig plan overzetten via Chrome op Android. Installeer eerst de twee
      FuelPlan-testapps uit dezelfde build op je telefoon en Galaxy Watch met Wear OS.</p>
    <ol className="list-decimal space-y-1 pl-5">
      <li>Open FuelPlan op je horloge en tik op <strong>Van telefoon</strong>.</li>
      <li>Open de Android-app hieronder en stuur het plan binnen 60 seconden.</li>
      <li>Controleer je plan op het horloge. Tik op <strong>Overnemen</strong> en daarna op <strong>Start</strong>.</li>
    </ol>
    {fallback && <a className="block rounded-xl border border-cyan-300 px-3 py-3 text-center font-semibold text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
      href={href} rel="noreferrer" aria-describedby="galaxy-handmatig">
      Open FuelPlan op Android
    </a>}
    <p id="galaxy-handmatig" className="scroll-mt-24">
      {fallback ? "Opent de app niet?" : "Geen Android-app?"}{" "}
      {duration % 15 === 0
        ? `Stel op je horloge manueel ${duration} min in en kies ${interval ? "Voorgrond met een interval van " + interval + " min" : "Seintjes uit"}.`
        : "Gebruik de telefoontimer. Manueel instellen kan op je horloge enkel in stappen van 15 minuten."}
    </p>
    <p>De Android-app toont of het plan ontvangen is. De webapp ziet geen verbinding,
      start, pauze of historiek van je horloge. Laat telefoonseintjes uit als je horloge je waarschuwt.</p>
  </div>;
}
