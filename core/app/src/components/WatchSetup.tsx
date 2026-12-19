"use client";

import { useEffect, useRef, useState } from "react";
import { InstallGuide } from "./InstallGuide";
import { PushNotificationManager } from "./PushNotificationManager";
import { brands, Device, PENDING_KEY, readPending, WristTest } from "./WristTest";

const autoKey = "fuelplan.autoPush.v1";
const stepKey = (name: Device) => "fuelplan.setup.v1." + brands[name];
const verifiedKey = (name: Device) => "fuelplan.verified.v1." + brands[name];
const labels = ["Installatie", "Meldingen", "Horloge", "Test", "Klaar"];
const settings = {
  "Galaxy Watch": {
    app: "Galaxy Wearable",
    path: "Horloge-instellingen → Meldingen → App-meldingen",
    tip: "Laat meldingen ook zien wanneer je de telefoon gebruikt. Controleer of de slaapstand uitstaat."
  },
  Garmin: {
    app: "Garmin Connect",
    path: "Meer → Instellingen → Meldingen → App-meldingen",
    tip: "Zet op je Garmin ook Slimme meldingen tijdens activiteiten aan."
  },
  COROS: {
    app: "COROS",
    path: "Profiel → je horloge → Meldingen",
    tip: "Kies eventueel Other of Overige. Laat meldingen tijdens activiteiten toe. Op de eerste COROS PACE lukt dat niet."
  }
};

export function InstallBanner() {
  const [label, setLabel] = useState("");
  useEffect(() => {
    function refresh() {
      try {
        const name = localStorage.getItem("fuelplan.watchChoice.v1") as Device;
        const known = Object.hasOwn(brands, name);
        setLabel(readPending() ? "Ga verder met je test" :
          known && localStorage.getItem(verifiedKey(name)) ? "" :
          known && localStorage.getItem(stepKey(name)) ? "Ga verder met instellen" : "FuelPlan installeren");
      } catch { setLabel("FuelPlan installeren"); }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  return label ? <a href="#log" className="flex items-center gap-3 rounded-2xl border border-cyan-300/30 bg-cyan-300/5 p-3 text-cyan-200">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-7 w-7 shrink-0" aria-hidden="true">
      <path d="M7 6l1-4h8l1 4M7 18l1 4h8l1-4M20 10v3M5 10q0-4 4-4h6q4 0 4 4v4q0 4-4 4H9q-4 0-4-4ZM9 12l2 2 4-4"/>
    </svg>
    <div className="flex-1"><strong>{label}</strong>
      <p className="text-sm text-slate-300">Telefoon en horloge in 4 stappen</p>
    </div><span className="text-xl" aria-hidden="true">→</span>
  </a> : null;
}

function WatchSteps({device}: {device: Device}) {
  const config = settings[device];
  const ios = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios && device === "Galaxy Watch") return <p className="fp-notice">Galaxy Watch4 en recentere Wear OS-modellen hebben een gekoppelde Android-telefoon nodig. Open FuelPlan daar. Bij een ouder gekoppeld model controleer je de meldingen in de Galaxy Watch-app.</p>;
  const steps = [
    <>Draag je <strong>{device}</strong>. Controleer in <strong>{config.app}</strong> of je via bluetooth verbonden bent.</>,
    ios ? <>Open op je iPhone <strong>Instellingen → Meldingen → FuelPlan</strong>. Sta meldingen toe in het berichtencentrum en laat voorvertoningen zien.</> :
      <>Ga in <strong>{config.app}</strong> naar <strong>{config.path}</strong>. Zet <strong>FuelPlan</strong> aan. Komt de melding van Chrome? Kies dan <strong>Chrome</strong>.</>,
    <>{config.tip} Zet <strong>Niet storen</strong> uit.</>
  ];
  return <ol className="space-y-4 text-sm leading-6 text-slate-200">
    {steps.map((text, i) => <li className="flex gap-3" key={i}>
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-300/10 text-xs font-bold text-cyan-200">{i+1}</span>
      <div>{text}</div>
    </li>)}
  </ol>;
}

export function WatchSetup({ device, choose }: {device: Device; choose: (next: Device) => void}) {
  const [step, setStep] = useState(0);
  const [automatic, setAutomatic] = useState(false);
  const [confirmed, setConfirmed] = useState(0);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    function restore() {
      setError("");
      try {
        const pending = readPending();
        if (pending && pending.device !== device) { choose(pending.device); return; }
        const verified = Number(localStorage.getItem(verifiedKey(device)));
        const stage = Number(localStorage.getItem(stepKey(device)));
        const allowed = "Notification" in window && Notification.permission === "granted";
        setConfirmed(verified);
        setAutomatic(allowed && localStorage.getItem(autoKey) === "on");
        setStep(pending ? 4 : !allowed && stage > 2 ? 2 : verified && stage === 5 ? 5 :
          [1,2,3,4].includes(stage) ? stage : 1);
      } catch { setStep(1); setError("Je browser kan de voortgang niet bewaren. Laat lokale opslag toe."); }
    }
    restore();
    function sync(event: StorageEvent) {
      if ([PENDING_KEY, verifiedKey(device), stepKey(device), autoKey].includes(event.key || "")) restore();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  // choose only updates the parent's selection. Avoid resetting a step on unrelated renders.
  }, [device]);

  function go(next: number) {
    setError("");
    try {
      localStorage.setItem("fuelplan.watchChoice.v1", device);
      localStorage.setItem(stepKey(device), String(next));
      setAutomatic(localStorage.getItem(autoKey) === "on");
    } catch { setError("Je toestel kan de voortgang niet bewaren."); }
    setStep(next);
    window.scrollTo(0,0);
    heading.current?.focus({preventScroll:true});
  }

  function verified() {
    const time = Date.now();
    localStorage.setItem(verifiedKey(device), String(time));
    setConfirmed(time);
    go(5);
  }
  function toggle() {
    try {
      if (automatic) localStorage.removeItem(autoKey);
      else {
        if (!("Notification" in window) || Notification.permission !== "granted") return go(2);
        localStorage.setItem(autoKey, "on");
      }
      setAutomatic(!automatic);
      setError("");
    } catch { setError("Je keuze kon niet worden bewaard. Controleer je opslag."); }
  }

  if (!step) return <p role="status">Instellingen ophalen…</p>;
  return <div className="space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="fp-kicker" ref={heading} tabIndex={-1}>{step < 5 ? "Stap " + step + " van 4" : "Test bevestigd"}</h2>
      <span className="text-sm font-bold text-slate-300">{labels[step-1]}</span>
    </div>
    <div className="flex gap-1.5" aria-hidden="true">{[1,2,3,4].map(n =>
      <div key={n} className={"h-1 flex-1 rounded-full " + (n <= step ? "bg-cyan-300" : "bg-slate-700")}/>)}</div>
    {step !== 4 && <div role="group" aria-label="Kies je horloge" className="grid grid-cols-[1.4fr_1fr_1fr] gap-1.5">
      {(Object.keys(brands) as Device[]).map(name => <button key={name}
        aria-pressed={name === device} onClick={() => choose(name)}
        className="rounded-xl border border-slate-600 px-1 py-2 text-sm font-bold aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300/10 aria-pressed:text-cyan-200">{name}</button>)}
    </div>}
    {step === 4 && <button aria-pressed="true" disabled className="rounded-xl border border-cyan-300 bg-cyan-300/10 px-4 text-sm font-bold text-cyan-200 disabled:opacity-100">{device}</button>}
    {step === 1 && <InstallGuide onContinue={() => go(2)}/>}
    {step === 2 && <PushNotificationManager onContinue={() => go(3)}/>}
    {step === 3 && <>
      <h3 className="text-xl font-bold">Stel je {device} in</h3>
      <p className="fp-copy">Je hebt geen aparte FuelPlan-app op je horloge nodig. Neem je telefoon met internet mee.</p>
      <WatchSteps device={device}/>
      <button className="fp-primary" onClick={() => go(4)}>Naar de test</button>
    </>}
    {step === 4 && <WristTest key={device} device={device} onVerified={verified} onBack={() => go(3)}/>}
    {step === 5 && <>
      <h3 className="text-xl font-bold">Getest op je {device}</h3>
      <p className="fp-copy">Je bevestigde de code op {new Date(confirmed).toLocaleString("nl-BE",{dateStyle:"short", timeStyle:"short"})}. Je telefoon geeft meldingen door. FuelPlan leest geen livegegevens van je horloge.</p>
      <p role="status" className="rounded-xl bg-cyan-300/10 p-3 text-sm text-cyan-100">{automatic ?
        "Automatische meldingen staan aan. Kies je duur op Home en start je echte training in de livecoach. Wacht tot de meldingen ingepland zijn voor je afsluit." :
        "Wil je de app sluiten tijdens het lopen? Laat FuelPlan de meldingen voor je volgende trainingen automatisch plannen."}</p>
      {!automatic && <button className="fp-primary" onClick={toggle}>Gebruik bij trainingen</button>}
      <a className={automatic ? "fp-primary" : "fp-secondary w-full"} href="#home">Maak mijn trainingsplan</a>
      {automatic && <button className="fp-text-link" onClick={toggle}>Automatisch plannen uitzetten</button>}
      <div className="flex flex-wrap gap-4">
        <button className="fp-text-link" onClick={() => go(2)}>Opnieuw testen</button>
        <button className="fp-text-link" onClick={() => go(1)}>Installatie bekijken</button>
      </div>
    </>}
    {(step === 2 || step === 3) && <button className="fp-text-link" onClick={() => go(step-1)}>Terug</button>}
    {error && <p role="alert" className="fp-notice">{error}</p>}
  </div>;
}
