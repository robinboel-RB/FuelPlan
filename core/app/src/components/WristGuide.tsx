"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { phonePlanIntent } from "@/integrations/watch/galaxy";
import { momentLabel, timeline } from "@/engine/nutrition";
import type { GarminPlan } from "@/integrations/watch/garminCode";

type Step = { title: string; content: ReactNode };
type GuideProps = { brand: string; plan: GarminPlan; steps: Step[]; method: string };

// The saved value is only a bookmark. It never indicates pairing, approval or delivery.
export function WristGuide({ brand, plan, steps, method }: GuideProps) {
  const id = "fuelplan.guide.v1." + brand + "." + (plan.sport ?? "running");
  const fingerprint = [plan.duration, plan.interval, plan.drinkInterval || 0, plan.drinkMl || 0, method].join("/");
  const [cursor, setCursor] = useState({key:"", index:0});
  const title = useRef<HTMLHeadingElement>(null);
  const key = id + fingerprint;
  const index = cursor.key === key ? cursor.index : 0;
  useEffect(() => {
    try {
      const row = JSON.parse(localStorage.getItem(id) || "null");
      if (row?.plan === fingerprint && Number.isInteger(row.step) && row.step >= 0 && row.step < steps.length)
        setCursor({key, index:row.step});
    } catch { /* Optional, local to this browser. */ }
  }, [fingerprint,id,key,steps.length]);
  function go(n: number) {
    if (n < 0 || n >= steps.length) return;
    setCursor({key, index:n});
    try { localStorage.setItem(id, JSON.stringify({plan:fingerprint, step:n})); } catch {}
    requestAnimationFrame(() => {
      const current = title.current;
      current?.focus({preventScroll: true});
      if (current && current.getBoundingClientRect().top < 48) {
        current.closest("section")?.scrollIntoView({block:"start"});
      }
    });
  }
  return <section className="wrist-guide" aria-label={"Stappen voor " + brand}>
    <div className="guide-head"><span className="fp-kicker">{method}</span>
      <span className="guide-position">{index+1} / {steps.length}</span></div>
    <div className="guide-dashes" aria-hidden="true">{steps.map((s,i) =>
      <span key={s.title} className={i<=index ? "on" : ""}/>)}</div>
    <h4 ref={title} tabIndex={-1} aria-live="polite">{steps[index].title}</h4>
    <div className="guide-copy">{steps[index].content}</div>
    <div className="guide-actions">
      {index>0 && <button className="fp-text-link" type="button" onClick={()=>go(index-1)}>Terug</button>}
      {index < steps.length-1 ?
        <button type="button" className="fp-primary" onClick={()=>go(index+1)}>Volgende stap <span aria-hidden="true">→</span></button> :
        <button type="button" className="fp-secondary" onClick={()=>go(0)}>Opnieuw bekijken</button>}
    </div>
  </section>;
}

// Offer the phone app explicitly. The handoff includes the selected sport and
// timing, no browser state or authorisation, and requires review in the app.
export function ToPhone({ plan, brand }: {plan: GarminPlan; brand: "Garmin" | "COROS"}) {
  const link = phonePlanIntent(plan, plan.sport ?? "running");
  const [show, setShow] = useState(false);
  const [android, setAndroid] = useState(false);
  useEffect(()=>setAndroid(/Android/i.test(navigator.userAgent)), []);
  if (!android || !link) return null;
  return <details className="fp-details" onToggle={e=>setShow(e.currentTarget.open)}>
    <summary>Verder in de Android-app</summary>
    <p>Neem je sport, duur en ritme over. Je profiel en historiek blijven in deze browser. Kies in de app <strong>Plan overnemen</strong> en ga naar <strong>Horloges → {brand}</strong>.</p>
    {show && <a className="fp-secondary mt-2" href={link}>Bekijk plan in de app</a>}
    <a className="fp-text-link" href="/install">FuelPlan installeren</a>
  </details>;
}

export function WristIntervals({ plan, label }: {plan: GarminPlan; label:string}) {
  const [position, setPosition] = useState(0);
  const moments = timeline(plan.duration,plan.interval,plan.drinkInterval,plan.drinkMl);
  const marks = [0, ...moments.map(m=>m.minute), plan.duration];
  const count = marks.length - 1;
  const current = Math.min(position,count-1);
  return <div className="guide-intervals">
    <ol aria-label={label} tabIndex={0} className="wrist-blocks">
      {marks.slice(0,-1).map((minute,i)=>
        <li key={minute} aria-current={i===current ? "step" : undefined}>
          <strong>Stap {i+1} · {marks[i+1]-minute} min</strong>
          <div>{i===0 ? "Start" : "Bij minuut " + minute + " · " + momentLabel(moments[i-1])}</div>
        </li>)}
    </ol>
    {count>3 && <div className="guide-actions">
      <button type="button" className="fp-text-link" disabled={current===0} onClick={(event)=>{
        const list=event.currentTarget.parentElement?.previousElementSibling;
        setPosition(current-1);
        list?.children[current-1]?.scrollIntoView({block:"nearest"});
      }}>Vorig blok</button>
      <button type="button" className="fp-secondary" onClick={(event)=>{
        const list=event.currentTarget.parentElement?.previousElementSibling;
        const next=(current+1)%count;
        setPosition(next);
        list?.children[next]?.scrollIntoView({block:"nearest"});
      }}>{current+1===count?"Eerste blok":"Volgend blok"}</button>
    </div>}
  </div>;
}
