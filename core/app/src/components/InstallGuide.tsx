"use client";

import { useSyncExternalStore } from "react";

type InstallEvent = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type State = "loading" | "manual" | "ready" | "waiting" | "accepted" | "dismissed" | "failed" | "installed" | "standalone";

// Chrome can offer installation before the user navigates to this step.
// Retain the single-use browser event only for this document, never in storage.
let offer: InstallEvent | null = null;
let state: State = "manual";
const listeners = new Set<() => void>();
function notify() { listeners.forEach(fn => fn()); }
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function snapshot(): State {
  const ios = navigator as Navigator & { standalone?: boolean };
  return ios.standalone || window.matchMedia("(display-mode: standalone)").matches ? "standalone" : state;
}
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", event => {
    if (typeof (event as InstallEvent).prompt !== "function" || snapshot() === "standalone") return;
    event.preventDefault();
    offer = event as InstallEvent;
    state = "ready";
    notify();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    state = "installed";
    notify();
  });
  window.matchMedia("(display-mode: standalone)").addEventListener?.("change", notify);
  window.addEventListener("pageshow", notify);
}

async function install() {
  if (!offer || state !== "ready") return;
  const current = offer;
  offer = null;
  state = "waiting";
  notify();
  try {
    // Must run in the click's user gesture, before awaiting any other work.
    await current.prompt();
    const { outcome } = await current.userChoice;
    if (state === "waiting") state = outcome;
  } catch {
    if (state === "waiting") state = "failed";
  }
  notify();
}

function platform() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "desktop";
}

function Steps({ device }: { device: ReturnType<typeof platform> }) {
  const rows = device === "ios" ? [
    <>Open deze pagina in <strong>Safari</strong> en tik op <strong>Deel</strong>.</>,
    <>Kies <strong>Zet op beginscherm</strong>. Zet <strong>Open als webapp</strong> aan als je die optie ziet en tik op <strong>Voeg toe</strong>.</>,
    <>Open <strong>FuelPlan</strong> op je beginscherm en ga naar <strong>Horloges</strong>.</>
  ] : device === "android" ? [
    <>Tik in <strong>Chrome</strong> op <strong aria-label="Meer">⋮</strong></>,
    <>Kies <strong>Installeren en snelkoppeling maken</strong> of <strong>Toevoegen aan startscherm</strong>.</>,
    <>Tik op <strong>Installeren</strong>. Open FuelPlan → <strong>Horloges</strong>.</>
  ] : [
    <>Open in <strong>Chrome</strong> het menu <strong aria-label="Meer">⋮</strong> rechtsboven.</>,
    <>Kies <strong>Casten, opslaan en delen</strong> en daarna <strong>Pagina installeren als app</strong>.</>
  ];
  return <ol className="wrist-list">
    {rows.map((row,i) => <li key={i}><div>{row}</div></li>)}
  </ol>;
}

export function InstallGuide({ onContinue }: { onContinue: () => void }) {
  const status = useSyncExternalStore(subscribe, snapshot, () => "loading" as const);
  if (status === "loading") return <p className="fp-copy" role="status">Installatie controleren…</p>;
  const device = platform();
  const installed = status === "standalone" || status === "installed";
  const iosNeedsInstall = device === "ios" && status !== "standalone";
  const canPrompt = device !== "ios" && (status === "ready" || status === "waiting");
  return <section aria-label="Installatie" className="wrist-stage">
    <h3>{installed ? "FuelPlan is geïnstalleerd" : device === "desktop" ? "Neem je telefoon erbij" : "Webapp installeren"}</h3>
    {device === "desktop" && <p className="fp-copy">Voor meldingen op je pols open je deze pagina op de telefoon die gekoppeld is aan je horloge.</p>}
    <div role="status" className="fp-copy">
      {status === "standalone" ? "Je gebruikt FuelPlan al als app. Je kan meteen verder." :
        status === "installed" ? "Je kan FuelPlan voortaan openen via het appicoon." :
        status === "accepted" ? "Je telefoon voegt FuelPlan toe. Open de app en kies Horloges." :
        status === "dismissed" ? "Installatie geannuleerd. Je kan ook nu verdergaan en later installeren." :
        status === "failed" ? "De installatie kon niet starten. Probeer het via het browsermenu." :
        iosNeedsInstall ? "Op iPhone en iPad werken meldingen pas als je FuelPlan opent via het beginscherm." :
        device === "desktop" ? "" :
        canPrompt ? "Installeer FuelPlan op je telefoon. Je hoeft niets op je horloge te installeren." :
        null}
    </div>
    {canPrompt && <button type="button" className="fp-primary" disabled={status === "waiting"} onClick={install}>
      {status === "waiting" ? "Bevestig in je browser…" : "FuelPlan installeren"}
    </button>}
    {!installed && !canPrompt && status !== "accepted" && (device === "desktop" ?
      <details className="fp-details"><summary>Ook op deze computer installeren</summary><Steps device={device}/></details> :
      <Steps device={device}/>)}
    {!iosNeedsInstall && <button type="button" onClick={onContinue} disabled={status === "waiting"}
      className={canPrompt ? "fp-text-link wrist-centered" : device === "desktop" ? "fp-secondary w-full" : "fp-primary"}>Verder naar meldingen</button>}
    {device === "android" && <a className="fp-text-link" href="/install">Android-app en Galaxy Watch installeren</a>}
  </section>;
}
