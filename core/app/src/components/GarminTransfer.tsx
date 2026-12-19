"use client";

import { useEffect, useRef, useState } from "react";

type Plan = { duration: number; interval: number };

export function GarminTransfer({ duration, interval }: Plan) {
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440 ||
      ![0, 30, 60].includes(interval) || (duration <= 75 && interval !== 0)) {
    return <p className="text-sm text-amber-200">Geen Garmin-export voor dit plan. Kies een duur in hele minuten tot 24 uur of gebruik de telefoontimer.</p>;
  }
  // Discard download feedback and any pending SDK load when the plan changes.
  return <Transfer key={duration + "-" + interval} duration={duration} interval={interval} />;
}

function Transfer({ duration, interval }: Plan) {
  const [status, setStatus] = useState<"idle" | "busy" | "requested" | "error">("idle");
  const current = useRef(false);
  useEffect(() => {
    current.current = true;
    return () => { current.current = false; };
  }, []);

  const filename = "FuelPlan-" + duration + "m.fit";
  const steps = interval ? Math.ceil(duration / interval) : 1;
  async function download() {
    setStatus("busy");
    try {
      const { encodeRunningWorkout } = await import("@/integrations/watch/garminWorkout");
      if (!current.current) return;
      const bytes = encodeRunningWorkout(duration, interval);
      const link = document.createElement("a");
      link.download = filename;
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }));
      link.href = url;
      try {
        document.body.appendChild(link);
        link.click();
        setStatus("requested");
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      if (current.current) setStatus("error");
    }
  }

  return <section aria-label="Garmin instellen" className="space-y-3 text-sm leading-6 text-slate-200">
    <p>Je Garmin moet gestructureerde looptrainingen via USB ondersteunen. Dit bestand maak je lokaal. Er is geen livekoppeling.</p>
    <button type="button" disabled={status === "busy"} onClick={download}
      className="w-full rounded-xl bg-cyan-300 px-3 py-3 text-base font-semibold text-slate-950">
      {status === "busy" ? "Training aanmaken…" : "Download Garmin-training (.fit)"}
    </button>
    {status === "error" && <p role="alert" className="text-amber-200">Download mislukt. Probeer opnieuw met internet of gebruik de telefoontimer.</p>}
    <p role="status" className="empty:hidden text-[var(--accent)]">
      {status === "requested" && <>Zoek <strong>{filename}</strong> in je downloads. Zet het nu zelf op je horloge.</>}
    </p>
    <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-[var(--accent)]">
      <li>Sluit je Garmin via USB aan op een computer. Kopieer het bestand naar <strong>GARMIN/NewFiles</strong> en koppel veilig los.</li>
      <li>Open bij je looptrainingen <strong>FuelPlan {duration}m</strong>. Controleer {interval
        ? <>de {steps} stappen. De eerste plancheck komt na {interval} min.</>
        : <>of er één stap is zonder eetmeldingen.</>}</li>
      <li>Start en pauzeer op je Garmin. Laat de meldingen van de telefoontimer uit.</li>
    </ol>
    <details>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[var(--accent)]">Geen training of seintje te zien?</summary>
      <p>Controleer de USB-datakabel, vrije ruimte en ondersteuning voor gestructureerde looptrainingen. Op sommige modellen heb je een Windows-pc nodig. Menu’s, stapnamen en trillingen verschillen per toestel.</p>
      <p className="mt-2">Je kan één gestructureerde training tegelijk volgen. Gebruik bij twijfel alleen de telefoontimer.</p>
    </details>
    <div className="border-t border-slate-700 pt-3">
      <p>Na afloop kan je de opgenomen activiteit importeren. Het gedownloade trainingsplan telt niet als resultaat.</p>
      <a href="#history" className="inline-flex min-h-11 items-center font-semibold text-[var(--accent)] underline underline-offset-4">
        Importeer in Historiek
      </a>
    </div>
  </section>;
}
