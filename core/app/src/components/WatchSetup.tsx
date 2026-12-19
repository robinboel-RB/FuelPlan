"use client";

import { useEffect, useRef, useState } from "react";
import { InstallGuide } from "./InstallGuide";
import { PushNotificationManager } from "./PushNotificationManager";
import { brands, Device, PENDING_KEY, readPending, WristTest } from "./WristTest";
import { prefersWatch, WATCH_MODE_KEY } from "@/state/wrist";
import "./watch.css";

const autoKey = "fuelplan.autoPush.v1";
const stepKey = (name: Device) => "fuelplan.setup.v1." + brands[name];
const verifiedKey = (name: Device) => "fuelplan.verified.v1." + brands[name];
const devices = Object.keys(brands) as Device[];
const labels = ["Start", "Meldingen", "Horloge", "Polstest"];
const settings = {
  "Galaxy Watch": {
    app: "Galaxy Wearable",
    path: "Horloge-instellingen → Meldingen → App-meldingen",
    tip: "Toon meldingen ook bij telefoongebruik. Zet de slaapstand en Niet storen uit."
  },
  "Apple Watch": {
    app: "Watch op je iPhone",
    path: "Mijn Watch → Meldingen → Spiegel iPhone-meldingen",
    tip: "Draag je ontgrendelde Watch. Controleer je focus en vergrendel de iPhone voor de test."
  },
  "Ander horloge": {
    app: "de app waarmee je horloge gekoppeld is",
    path: "Meldingen → App-meldingen of Slimme meldingen",
    tip: "Sta meldingen ook toe tijdens activiteiten. Test dit met je eigen sportprofiel. Zonder ondersteuning voor doorgestuurde meldingen kan je de livecoach op je telefoon volgen."
  },
  Garmin: {
    app: "Garmin Connect",
    path: "Meer → Instellingen → Meldingen → App-meldingen",
    tip: "Zet Slimme meldingen tijdens activiteiten aan en Niet storen uit."
  },
  COROS: {
    app: "COROS",
    path: "Profiel → je horloge → Meldingen",
    tip: "System → Workout Interface → Msg. & Call Alerts → ON. Zet Niet storen uit. Dit lukt niet op de eerste PACE."
  }
};

function WatchFace({name}: {name: Device}) {
  return <svg viewBox="0 0 42 46" width="38" height="42" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 10l2-8h14l2 8M12 36l2 8h14l2-8" opacity=".6"/>
    {name === "Apple Watch" ? <rect x="7" y="7" width="28" height="32" rx="9"/> : <circle cx="21" cy="23" r="15"/>}
    {name === "Galaxy Watch" ? <>
      <path d="M38 15v4m0 7v4M21 15v8l6 3M12 23h1m16 0h1"/>
      <circle cx="21" cy="23" r="1" fill="currentColor"/>
    </> : name === "Apple Watch" ? <>
      <path d="M37 16v5m0 4v5M21 14v9l6 3M12 23h2m14 0h2M21 31v2"/>
      <circle cx="21" cy="23" r="1" fill="currentColor"/>
    </> : name === "Garmin" ? <>
      <path d="M3 16v3m0 3v2m0 3v3m35-14v4m0 6v3"/>
      <path d="M12 24h4l3-6 4 11 3-7h4" strokeWidth="2"/>
      <path d="M15 15q6-4 12 0" opacity=".6"/>
    </> : <>
      <path d="M38 17h1v5h-1zm0 10v3M12 27l6-9 4 6 3-4 5 7z"/>
      <path d="M16 31h9" opacity=".6"/>
    </>}
  </svg>;
}

function WatchSteps({device}: {device: Device}) {
  const config = settings[device];
  const ios = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (device === "Apple Watch") return <ol className="wrist-list">
    <li><div>Open FuelPlan via het beginscherm van de gekoppelde iPhone. Sta meldingen toe voor FuelPlan in <strong>Instellingen → Meldingen</strong>.</div></li>
    <li><div>Kijk in <strong>Watch → Mijn Watch → Meldingen</strong> of de meldingen van FuelPlan worden gespiegeld. Laat bluetooth en internet aan.</div></li>
    <li><div>{config.tip} Test ook met je sportfocus actief.</div></li>
  </ol>;
  if (ios && device === "Galaxy Watch") return <p className="fp-notice">Vanaf de Galaxy Watch4 heb je een gekoppelde Android-telefoon nodig. Open FuelPlan daar. Bij een ouder gekoppeld model controleer je de meldingen in de Galaxy Watch-app.</p>;
  return <ol className="wrist-list">
    <li><div>Open <strong>{config.app}</strong>. Controleer bluetooth en internet op je telefoon.</div></li>
    <li><div>{ios ? <>Ga op je iPhone naar <strong>Instellingen → Meldingen → FuelPlan</strong>. Sta meldingen en voorvertoningen in het berichtencentrum toe.</> :
      <><strong>{config.path}</strong><br/>Sta <strong>FuelPlan</strong> toe, of <strong>Chrome</strong> als die de melding stuurt.{device === "COROS" && " Kies eventueel Other of Overige."}</>}</div></li>
    <li><div><strong>Op je horloge</strong><br/>{config.tip}</div></li>
  </ol>;
}

function verifiedOn(name: Device) {
  const time = Number(localStorage.getItem(verifiedKey(name)));
  return Number.isFinite(time) && time > 0 && time <= Date.now() ? time : 0;
}

export function WatchSetup({ device, choose, children }: {device: Device; choose: (next: Device) => void; children: React.ReactNode}) {
  const [standalone, setStandalone] = useState(false);
  const [testing, setTesting] = useState(false);
  const [step, setStep] = useState(0);
  const [automatic, setAutomatic] = useState(false);
  const [confirmed, setConfirmed] = useState(0);
  const [verifiedBrands, setVerifiedBrands] = useState<Device[]>([]);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    function restore() {
      setError("");
      try {
        const pending = readPending();
        setTesting(!!pending);
        const mode = !pending && device !== "Ander horloge" && prefersWatch();
        setStandalone(mode);
        // Keep the guide choice on the next launch without marking a wrist test as verified.
        if (!pending && device !== "Ander horloge") {
          const url = new URL(window.location.href);
          const start = url.searchParams.get("start");
          if (start === "watch" || start === "phone") {
            localStorage.setItem(WATCH_MODE_KEY, start);
            url.searchParams.delete("start");
            window.history.replaceState(window.history.state, "", url);
          }
        }
        if (pending && pending.device !== device) { choose(pending.device); return; }
        const verified = verifiedOn(device);
        const stage = Number(localStorage.getItem(stepKey(device)));
        const allowed = "Notification" in window && Notification.permission === "granted";
        setConfirmed(verified);
        setVerifiedBrands(devices.filter(verifiedOn));
        setAutomatic(allowed && localStorage.getItem(autoKey) === "on");
        setStep(pending ? 4 : !allowed && stage > 2 ? 2 : verified && stage === 5 ? 5 :
          [1,2,3,4].includes(stage) ? stage : 1);
      } catch { setStep(1); setError("Je browser kan de voortgang niet bewaren. Laat lokale opslag toe."); }
    }
    restore();
    function sync(event: StorageEvent) {
      if (!event.key || [PENDING_KEY, WATCH_MODE_KEY, ...devices.map(verifiedKey), stepKey(device), autoKey].includes(event.key)) restore();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  // choose only updates the parent's selection. Avoid resetting a step on unrelated renders.
  }, [device]);

  function pickMode(useWatch: boolean) {
    if (readPending()) return;
    setStandalone(useWatch);
    try {
      localStorage.setItem(WATCH_MODE_KEY, useWatch ? "watch" : "phone");
      localStorage.setItem("fuelplan.watchChoice.v1", device);
      const url = new URL(window.location.href);
      url.searchParams.delete("start");
      window.history.replaceState(window.history.state, "", url);
    } catch { setError("Je keuze kon niet worden bewaard."); }
  }

  function changeDevice(next: Device) {
    if (device === next || readPending()) return;
    try {
      // Installation and permission belong to this phone. Only the watch settings
      // and wrist confirmation have to be done again for a different brand.
      if (!standalone && step > 1 && !localStorage.getItem(stepKey(next))) {
        localStorage.setItem(stepKey(next), String(Math.min(step, 3)));
      }
    } catch { setError("Je toestel kan de voortgang niet bewaren."); }
    choose(next);
  }

  function go(next: number) {
    if (next !== 4) setTesting(false);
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
    setVerifiedBrands(devices.filter(verifiedOn));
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
  const watchOnly = standalone && device !== "Ander horloge" && !testing;
  const locked = !watchOnly && step === 4;
  return <div className="wrist" data-step={watchOnly ? "watch" : step}>
    {!locked && device !== "Ander horloge" && <div className="wrist-mode" role="group" aria-label="Waar start je de training?">
      <button type="button" aria-pressed={watchOnly} onClick={() => pickMode(true)}>Zonder telefoon trainen</button>
      <button type="button" aria-pressed={!watchOnly} onClick={() => pickMode(false)}>Via telefoon</button>
    </div>}
    <h2 className="fp-kicker" ref={heading} tabIndex={-1} aria-live="polite">
      {watchOnly ? "Start op je horloge" : step < 5 ? "Stap " + step + " van 4" : "Polstest bevestigd"}
    </h2>
    {!watchOnly && step < 5 && <ol className="wrist-progress" aria-label="Voortgang">
      {labels.map((label, i) => <li key={label} aria-current={step === i + 1 ? "step" : undefined}
        className={i < step ? "reached" : ""}>{label}</li>)}
    </ol>}
    {!locked && <div role="group" aria-label="Kies je horloge" className="wrist-picker">
      {devices.filter(name => name !== "Ander horloge").map(name => <button key={name} type="button" aria-pressed={name === device}
        onClick={() => changeDevice(name)}>
        <WatchFace name={name}/>
        <span>{name}</span>
        {!watchOnly && verifiedBrands.includes(name) && <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="wrist-check">
          <circle fill="currentColor" cx="8" cy="8" r="8"/>
          <path d="M4.5 8l2.2 2.2 4.8-4.8" fill="none" stroke="#101814" strokeWidth="1.8"/>
        </svg>}
      </button>)}
    </div>}
    {locked && <button type="button" aria-pressed="true" disabled className="wrist-locked"><WatchFace name={device}/>{device}</button>}
    {watchOnly ? children : <>
    {device === "Ander horloge" && step !== 4 && <p className="wrist-status">Ander horloge · Test of je toestel meldingen van je telefoon toont. Herhaal de test bij elke toestelwissel.</p>}
    {step === 1 && <InstallGuide onContinue={() => go(2)}/>}
    {step === 2 && <PushNotificationManager onContinue={() => go(3)}/>}
    {step === 3 && <section className="wrist-stage">
      <h3>{device === "Ander horloge" ? "Meldingen doorgeven" : "Stel je " + device + " in"}</h3>
      <WatchSteps device={device}/>
      <button className="fp-primary" onClick={() => go(4)}>Naar de test</button>
    </section>}
    {step === 4 && <WristTest key={device} device={device} onVerified={verified} onBack={() => go(3)}/>}
    {step === 5 && <section className="wrist-stage">
      <h3>{device === "Ander horloge" ? "Getest via je telefoon" : "Getest op je " + device}</h3>
      <p className="fp-copy">Je bevestigde de code op {new Date(confirmed).toLocaleString("nl-BE",{dateStyle:"short", timeStyle:"short"})}.</p>
      <div role="status" className="wrist-status">
        <strong>{automatic ? "Automatische meldingen staan aan" : "Automatische meldingen staan uit"}</strong>
        <p>{automatic ?
          "Start je training in de livecoach en wacht op de bevestiging voor je afsluit. Hou je telefoon met internet en bluetooth bij je." :
          "Laat FuelPlan je seintjes plannen zodra je een training start. Zo kan je de app sluiten tijdens het lopen."}</p>
      </div>
      {!automatic && <button className="fp-primary" onClick={toggle}>Gebruik bij trainingen</button>}
      <a className={automatic ? "fp-primary" : "fp-text-link wrist-centered"} href="#home">Maak mijn trainingsplan</a>
      <details className="fp-details">
        <summary>Test en instellingen</summary>
        <p className="fp-copy">De test geldt voor dit horloge. Automatische meldingen gelden voor je telefoon. Een hartslagsensor koppel je apart in de livecoach.</p>
        <button className="fp-text-link" onClick={() => go(2)}>Opnieuw testen</button>
        <button className="fp-text-link" onClick={() => go(1)}>Installatie bekijken</button>
        {automatic && <button className="fp-text-link" onClick={toggle}>Automatisch plannen uitzetten</button>}
      </details>
    </section>}
    {(step === 2 || step === 3) && <button className="fp-text-link wrist-back" onClick={() => go(step-1)}>Terug</button>}
    {step !== 4 && device !== "Ander horloge" &&
      <button className="fp-text-link wrist-centered" onClick={() => changeDevice("Ander horloge")}>Ander horloge</button>}
    </>}
    {error && <p role="alert" className="fp-notice">{error}</p>}
  </div>;
}
