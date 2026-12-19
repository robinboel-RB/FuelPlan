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
    <>Open <strong>FuelPlan</strong> op je beginscherm en ga naar <strong>Horloges</strong> om verder te gaan.</>
  ] : device === "android" ? [
    <>Open deze pagina in <strong>Chrome</strong>. Tik naast de adresbalk op <strong aria-label="Meer">⋮</strong>.</>,
    <>Kies <strong>Installeren en snelkoppeling maken</strong> of <strong>Toevoegen aan startscherm</strong>.</>,
    <>Tik op <strong>Installeren</strong> en open <strong>FuelPlan</strong> op je telefoon.</>
  ] : [
    <>Open in <strong>Chrome</strong> het menu <strong aria-label="Meer">⋮</strong> rechtsboven.</>,
    <>Kies <strong>Casten, opslaan en delen</strong> en daarna <strong>Pagina installeren als app</strong>.</>
  ];
  return <ol className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950/30 p-3 text-sm leading-6 text-slate-200">
    {rows.map((row,i) => <li key={i} className="flex items-start gap-3">
      <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-300/10 text-xs font-bold text-cyan-200">{i+1}</span>
      <div>{row}</div>
    </li>)}
  </ol>;
}

export function InstallGuide({ onContinue }: { onContinue: () => void }) {
  const status = useSyncExternalStore(subscribe, snapshot, () => "loading" as const);
  if (status === "loading") return <p className="fp-copy" role="status">Installatie controleren…</p>;
  const device = platform();
  const installed = status === "standalone" || status === "installed";
  const iosNeedsInstall = device === "ios" && status !== "standalone";
  const canPrompt = device !== "ios" && (status === "ready" || status === "waiting");
  return <section aria-label="Installatie" className="space-y-4">
    <div className="flex items-center gap-3">
      <svg aria-hidden="true" className="h-11 w-11 shrink-0 rounded-2xl bg-cyan-300/10 p-2.5 text-cyan-200"
        fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d={installed ? "M4 13l5 5L20 6" : "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"}/>
      </svg>
      <h3 className="text-xl font-bold tracking-tight">{installed ? "FuelPlan is geïnstalleerd" :
        device === "desktop" ? "FuelPlan op je computer" : "FuelPlan op je beginscherm"}</h3>
    </div>
    {device === "desktop" && <p className="fp-copy">Voor meldingen op je horloge open je deze pagina op de telefoon die met je horloge gekoppeld is.</p>}
    <div role="status" className="fp-copy">
      {status === "standalone" ? "Je gebruikt FuelPlan al als app. Je kan meteen verder." :
        status === "installed" ? "Je kan FuelPlan voortaan openen via het appicoon." :
        status === "accepted" ? "Je toestel voegt FuelPlan toe. Open de app zodra je het icoon ziet." :
        status === "dismissed" ? "Installatie geannuleerd. Je kan nu verder of FuelPlan later installeren." :
        status === "failed" ? "De installatie kon niet starten. Probeer het via het browsermenu." :
        iosNeedsInstall ? "Op iPhone en iPad werken meldingen pas als je FuelPlan opent via het beginscherm." :
        "Met het appicoon open je FuelPlan sneller. Je kan ook in deze browser verdergaan."}
    </div>
    {canPrompt && <button type="button" className="fp-primary" disabled={status === "waiting"} onClick={install}>
      {status === "waiting" ? "Bevestig in je browser…" : "FuelPlan installeren"}
    </button>}
    {!installed && !canPrompt && status !== "accepted" && <Steps device={device}/>}
    <button type="button" onClick={onContinue} disabled={iosNeedsInstall || status === "waiting"}
      className={canPrompt || iosNeedsInstall ? "fp-secondary w-full" : "fp-primary"}>Verder naar meldingen</button>
  </section>;
}
