"use client";

import { useEffect, useState } from "react";
import { prefersWatch } from "@/state/wrist";
import { brands, readPending, type Device } from "@/components/WristTest";

export const pages = {
  home: ["Home", "M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z"],
  history: ["Historiek", "M3.3 10a9 9 0 1 1 1.3 7M3 5v5h5M12 7v5l4 2"],
  log: ["Horloges", "M7 6l1-4h8l1 4M7 18l1 4h8l1-4M20 10v3M5 10q0-4 4-4h6q4 0 4 4v4q0 4-4 4H9q-4 0-4-4ZM12 9v3l2 1"],
  settings: ["Profiel", "M16.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"],
  simulation: ["Simulatie", "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM10 8v8l6-4Z"],
} as const;
export type Page = keyof typeof pages;

const icons = {
  watch: pages.log[1], profile: pages.settings[1], play: pages.simulation[1],
  chevron: "m9 6 6 6-6 6", back: "M20 12H4m7-7-7 7 7 7", arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "m6 9 6 6 6-6", plus: "M5 12h14M12 5v14", minus: "M5 12h14",
  install: "M12 2v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  time: "M21 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 8v5l3 2M10 1h4m4 5 2-2",
  bell: "M18 10a6 6 0 0 0-12 0c0 6-3 5-3 8h18c0-3-3-2-3-8Zm-8 11q2 2 4 0M12 2v2",
  forward: "M5 5v14l11-7zM19 5v14",
  route: "M5 11a3 3 0 1 1 0-6 3 3 0 1 1 0 6ZM19 19a3 3 0 1 1 0-6 3 3 0 1 1 0 6ZM8 8h8q2 0 2-2M16 16H8a2 2 0 1 1 0-4h4",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1-1.5 2.4m0 3v.1",
  water: "M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0C19 10 14 6 12 2ZM9 15a3 3 0 0 0 3 3",
  fuel: "m14 2 6 3-2 4 1 2-5 10-1.5.5-9-4.5-.5-1.5 5-10 2.5-.5L12 2ZM7 8l9 4.5M5 13l9 4.5",
  check: "m4 12 5 5L20 6",
  edit: "m15 5 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z",
};

export function Icon({name, size = 20}: {name: keyof typeof icons; size?: number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>
  </svg>;
}

export function Brand({href="#home"}: {href?: string}) {
  return <a className="fp-brand" aria-label="FuelPlan" href={href}>
    <svg aria-hidden="true" width="32" height="30" viewBox="0 0 34 32">
      <path fill="currentColor" d="M1 29 11 3h22l-2.5 6H16l-1.5 4H27l-2.5 6H12L8 29Z"/>
      <path fill="currentColor" opacity=".65" d="m13 29 2.5-6H22l-2.5 6Z"/>
    </svg>
    <span>FuelPlan</span>
  </a>;
}

type WatchState = { watchOnly: boolean; installed: boolean; pending: boolean; device: Device | null; step: number; automatic: boolean };
const initial = {watchOnly:false, installed:false, pending:false, device:null, step:0, automatic:false};
export function useWatchState(page: Page) {
  const [watch, setWatch] = useState<WatchState>(initial);
  useEffect(() => {
    function refresh() {
      const installed = !!(navigator as Navigator & { standalone?: boolean }).standalone ||
        window.matchMedia("(display-mode: standalone)").matches;
      try {
        const name = localStorage.getItem("fuelplan.watchChoice.v1") as Device;
        const device = Object.hasOwn(brands,name) ? name : null;
        const stage = device ? Number(localStorage.getItem("fuelplan.setup.v1." + brands[device])) : 0;
        const granted = "Notification" in window && Notification.permission === "granted";
        const step = !granted && stage > 2 ? 2 : stage;
        setWatch({installed, device, step, watchOnly: device !== "Ander horloge" && !readPending() && prefersWatch(), pending: !!readPending(),
          automatic: granted && localStorage.getItem("fuelplan.autoPush.v1") === "on"});
      } catch { setWatch({...initial, installed}); }
    }
    function sync(event: StorageEvent) {
      if (!event.key || /fuelplan\.(watchChoice|watchMode|setup|wrist|autoPush|verified)\./.test(event.key)) refresh();
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", refresh);
    };
  },[page]);
  return watch;
}

export function Navigation({current, watch, active}: {current: Page; watch: WatchState; active: boolean}) {
  const [android, setAndroid] = useState(false);
  useEffect(() => { setAndroid(/Android/i.test(navigator.userAgent)); }, []);
  const install = !active && current === "home" && (android || (!watch.watchOnly && !watch.installed && watch.step < 2));
  const resume = !watch.watchOnly && !active && current === "home" && (watch.pending || (watch.step >= 2 && watch.step < 5));
  return <header className="fp-header">
    <h1><Brand/></h1>
    <nav aria-label="Hoofdnavigatie" className="fp-nav">
      {Object.entries(pages).map(([id, [name, icon]]) =>
        <a key={id} href={"#" + id} aria-current={current === id ? "page" : undefined}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={icon}/>
          </svg>{name}
        </a>)}
    </nav>
    {(install || resume) && <a className="fp-install" href={android && !resume ? "/install" : "#log"}>
      <Icon name={resume ? "watch" : "install"} size={17}/>{watch.pending ? "Naar je test" : resume ? "Verder instellen" : "Installeren"}
    </a>}
  </header>;
}
