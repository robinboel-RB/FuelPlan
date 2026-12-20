"use client";

import { useEffect, useRef, useState } from "react";
import { ToPhone, WristGuide } from "./WristGuide";
import type { ActivitySummary } from "@/integrations/watch/activityImport";
import { corosIssuer } from "@/integrations/watch/corosRegions";
import { corosPlan } from "@/integrations/watch/corosPlan";
import { corosCourse, type WorkoutPlan } from "@/integrations/watch/corosWorkout";

type Props = { duration: number; interval: number; drinkInterval?: number; drinkMl?: number; sport?: "running" | "cycling" };

type Plan = ReturnType<typeof corosPlan>;

function Region({ region, select, disabled }: { region: string; select: (region: string) => void; disabled: boolean }) {
  return <label className="block">Regio van je COROS-account
    <select className="mt-1 block w-full rounded-xl bg-black/25 p-2" value={region}
      disabled={disabled} onChange={event => select(event.target.value)}>
      <option value="eu">Europa</option>
      <option value="us">Verenigde Staten</option>
      <option value="cn">China</option>
    </select>
  </label>;
}

function workoutBody(input: object) {
  return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) };
}

async function authorizeCoros(query: string, region: string, plan?: WorkoutPlan) {
  const response = await fetch("/api/coros?" + query + "&region=" + encodeURIComponent(region),
    { method: "POST", cache: "no-store", ...(plan && workoutBody(plan)) });
  if (!response.ok) throw Error();
  const url = new URL((await response.json()).authorize);
  if (url.origin !== corosIssuer(region) || url.pathname !== "/oauth2/authorize") throw Error();
  window.location.assign(url.href);
}

function AccountWorkout({ input, plan, working, setWorking }: {
  input: WorkoutPlan; plan: Plan; working: boolean; setWorking: (busy: boolean) => void;
}) {
  const course = corosCourse(input);
  const [region, selectRegion] = useState("eu");
  const [ticket, setTicket] = useState("");
  const [calendar, setCalendar] = useState(false);
  const [date, setDate] = useState(localDay);
  const [message, report] = useState("");
  const [checkAccount, setCheckAccount] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get("corosWorkout");
    if (!result) return;
    url.searchParams.delete("corosWorkout");
    history.replaceState(history.state, "", url);
    heading.current?.focus();
    if (result === "cancel") return report("Aanmelding afgebroken. Er is niets verstuurd.");
    if (result !== "review") return report("Aanmelden is mislukt. Gebruik dezelfde browser of stel je horloge zelf in.");
    setWorking(true);
    fetch("/api/coros?workout=review", { method: "POST", cache: "no-store", ...workoutBody(input) })
      .then(async response => {
        if (response.status === 409) return report("Je plan is gewijzigd. Controleer het en meld je opnieuw aan.");
        if (!response.ok) throw Error();
        const review = await response.json();
        if (!corosIssuer(review.region) || !review.ticket) throw Error();
        selectRegion(review.region);
        setTicket(review.ticket);
      })
      .catch(() => report("De aanmelding is verlopen. Meld je opnieuw aan in dezelfde browser."))
      .finally(() => setWorking(false));
  }, []);

  async function connect() {
    setWorking(true);
    report("");
    try { await authorizeCoros("workout=begin", region, input); }
    catch {
      report("Aanmelden lukt hier niet. Gebruik de beveiligde webapp of stel je horloge zelf in.");
      setWorking(false);
    }
  }

  async function finish(save: boolean) {
    if (!ticket || working) return;
    setWorking(true);
    report("");
    try {
      const response = await fetch("/api/coros?workout=" + (save ? "save" : "cancel"), {
        method: "POST", cache: "no-store",
        ...workoutBody(save ? { ...input, date: calendar ? date : null, ticket, confirm: true } : { ticket })
      });
      if (!save) return report("Geannuleerd. Er is niets verstuurd.");
      if (response.status === 410) return report("De aanmelding is verlopen. Meld je opnieuw aan.");
      if (response.status === 409 || response.status === 502) {
        setCheckAccount(true);
        return report(response.status === 409 ?
          "Je plan is gewijzigd of dit verzoek is al gebruikt. Controleer eerst je COROS-account." :
          "De verbinding met COROS is onderbroken. Controleer eerst je account om dubbels te vermijden.");
      }
      if (response.status === 429) return report("Te veel verzoeken. Wacht even of stel je horloge zelf in.");
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.status === "unsupported") return report("Deze COROS-koppeling ondersteunt dit plan niet. Stel je horloge zelf in.");
      if (result.status !== "submitted") throw Error();
      setCheckAccount(true);
      report("COROS heeft geantwoord. Controleer of de training in je account staat vóór je synchroniseert.");
    } catch {
      setCheckAccount(save);
      report(save ? "Onzeker of COROS de training heeft toegevoegd. Controleer eerst je account om dubbels te vermijden." :
        "Er is niets verstuurd. De aanmelding verloopt vanzelf.");
    } finally { setTicket(""); setWorking(false); }
  }

  if (!course) return <p className="fp-notice">Controleer de duur en je ritme op Home.</p>;
  return <section className="wrist-guide space-y-3" aria-label="Training naar je COROS-account">
    <h4 tabIndex={-1} ref={heading}>{course.courseName}</h4>
    <p>{plan.steps.length + 1} tijdsblokken zonder intensiteitsdoel. Eerste wissel na {plan.steps[0].minute} min.</p>
    {message && <p role="status" className="fp-notice">{message}</p>}
    {checkAccount ? <>
      <p>{calendar ? <>Kijk op <strong>{date}</strong> in je Training Calendar.</> :
        <>Ga naar <strong>Profile → Workout Library</strong> in de COROS-app.</>} Vergelijk de sport, duur en alle blokken. Controleer dit ook op je horloge via <strong>View</strong>.</p>
      <button type="button" className="fp-text-link" onClick={() => { setCheckAccount(false); report(""); }}>
        Ik heb mijn account gecontroleerd
      </button>
    </> : ticket ? <>
      <Region region={region} select={selectRegion} disabled/>
      <p>{course.courseDescription}</p>
      <label className="block">Bestemming
        <select className="mt-1 block w-full rounded-xl bg-black/25 p-2" value={calendar ? "calendar" : "library"}
          disabled={working} onChange={event => setCalendar(event.target.value === "calendar")}>
          <option value="library">Workout Library</option>
          <option value="calendar">Training Calendar</option>
        </select>
      </label>
      {calendar && <label className="block">Datum in je COROS-account
        <input type="date" className="mt-1 block w-full min-w-0 rounded-xl bg-black/25 p-2" min={localDay()} max={localDay(90)}
          value={date} onChange={event => setDate(event.target.value)} disabled={working}/>
      </label>}
      {calendar && <p>De kalender volgt de tijdzone van je COROS-account. Controleer de datum daar en synchroniseer je horloge opnieuw kort vóór vertrek.</p>}
      <p>Controleer eerst of deze training al bestaat. Je voegt één nieuwe training toe. Wijzigingen en verwijderen doe je in COROS.</p>
      <button type="button" className="fp-primary w-full" disabled={working || (calendar && (!date || date < localDay() || date > localDay(90)))}
        onClick={() => finish(true)}>{working ? "Even geduld…" : calendar ? "Toevoegen aan kalender" : "Toevoegen aan bibliotheek"}</button>
      <button type="button" className="fp-text-link" disabled={working} onClick={() => finish(false)}>Annuleer</button>
    </> : <>
      <p>Na het aanmelden kies je eenmalig je bibliotheek of kalender. Pas na je bevestiging delen we de sport, tijdsblokken en geplande porties met COROS.</p>
      <Region region={region} select={selectRegion} disabled={working}/>
      <button type="button" className="fp-primary w-full" disabled={working} onClick={connect}>
        {working ? "Even geduld…" : "Aanmelden bij COROS"}
      </button>
    </>}
    <ol className="list-decimal space-y-2 pl-5">
      <li>{calendar ? <>Kies in de COROS-app <strong>Training Calendar → … → Sync with your device</strong>. Open op die datum {input.sport === "cycling" ? "Road Bike" : "Run"} en kies de geplande training.</> :
        <>Kies in de COROS-app <strong>Workout Library → {course.courseName} → Send to Device</strong>. Open daarna <strong>Workouts</strong> op je horloge.</>}</li>
      <li>Zet <strong>Nutrition Alert uit</strong> en <strong>Auto Advance aan</strong>. Controleer de blokken en druk op <strong>Start</strong>. Pauzeer, hervat en stop op je horloge.</li>
    </ol>
    <p>COROS geeft kort vóór de wissel een seintje. Het horloge toont niet noodzakelijk de porties. FuelPlan kan de ontvangst op je horloge niet zien.</p>
  </section>;
}

function Workout({ plan, bike, duration }: { plan: Plan; bike: boolean; duration: number }) {
  const title = "FuelPlan " + duration + "m " + (bike ? "Bike" : "Run");
  const sets = plan.groups.map(({ repeats, minutes }) =>
    (repeats > 1 ? repeats + " × (" : "") + minutes.join(" · ") + " min" + (repeats > 1 ? ")" : ""));
  const [copied, report] = useState("");
  async function copy() {
    try {
      // Only a human-readable checklist. Never transfer an activity, identity
      // or account token to the clipboard.
      await navigator.clipboard.writeText([title, "Training · Time · Not set", ...sets,
        "Auto Advance aan · Nutrition Alert uit", "Momenten vóór de finish",
        ...plan.steps.map(s => s.minute + " min · " + s.label)].join("\n"));
      report("Blokken en momenten gekopieerd als tekst. Neem de blokken zelf over in COROS.");
    } catch { report("Kopiëren lukt hier niet. Neem de tijden hierboven over."); }
  }

  return <div className="space-y-2">
    <div className="wrist-summary">
      <h3 className="font-semibold text-white">{title}</h3>
      <p>Neem deze blokduren in volgorde over.</p>
      <ol aria-label="Tijdsblokken voor COROS" className="font-semibold tabular-nums text-[var(--accent)]">
        {sets.map((set, i) => <li key={i}>{i > 0 && "Daarna "}{set}</li>)}
      </ol>
      <button type="button" className="fp-text-link" onClick={copy}>Kopieer blokken en momenten</button>
      {copied && <p role="status">{copied}</p>}
    </div>
    <details className="fp-details">
      <summary>Eenmalig instellen in de COROS-app</summary>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Ga naar <strong>Profile → Workout Library → Create → {bike ? "Bike" : "Run"}</strong>. Geef de training de naam hierboven.</li>
        <li>Kies per blok <strong>Training → Time</strong>. Vul de duur in. Laat de intensiteit op <strong>Not set</strong> staan. Voeg geen extra rust of opwarming toe.</li>
        {plan.groups[0].repeats > 1 && <li>{plan.groups[0].minutes.length === 1 ?
          "Neem het eerste blok " + plan.groups[0].repeats + " keer op." :
          "Sleep de blokken tussen haakjes op elkaar. Stel het aantal herhalingen in op " + plan.groups[0].repeats + "."}
          {plan.groups.length > 1 && " Voeg daarna de resterende blokken toe."}</li>}
        <li>Kies <strong>Save → Send to Device</strong>. Controleer op je horloge de totale duur van {duration} min en de eerste wissel na {plan.steps[0].minute} min.</li>
      </ol>
      <a className="fp-text-link" href="https://support.coros.com/hc/en-us/articles/47285577958932-Create-Custom-Workouts-in-Your-COROS-App"
        target="_blank" rel="noopener noreferrer">Uitleg van COROS</a>
    </details>
    <p>Op je horloge kies je <strong>Workouts → {title}</strong>. Zet <strong>Auto Advance</strong> aan en tik op <strong>Start</strong>. Laat Nutrition Alert uit.</p>
    <p>Je krijgt kort vóór elke blokwissel een seintje. Gebruik de wissel als herinnering. De porties zie je hier in FuelPlan. De laatste stap eindigt zonder extra portie.</p>
  </div>;
}

export function CorosTransfer({ duration, interval, drinkInterval, drinkMl, sport }: Props) {
  const plan = corosPlan(duration, interval, drinkInterval, drinkMl);
  const { cadence, steps, everyFood, everyDrink, volume, firstBoth } = plan;
  const selected = {duration,interval,drinkInterval,drinkMl,sport};
  const bike = sport === "cycling";
  const [account, chooseAccount] = useState(() => typeof window !== "undefined" &&
    new URLSearchParams(location.search).has("corosWorkout"));
  const [working, setWorking] = useState(false);
  const workout = steps.length > 0 && <Workout key={[sport, duration, everyFood, everyDrink, volume].join("-")}
    plan={plan} bike={bike} duration={duration}/>;
  return (
    <section aria-label="COROS instellen" className="space-y-3 text-sm leading-6 text-[var(--muted)]">
      {!steps.length ? <p className="fp-notice">Je plan bevat geen meldingen vóór de finish. Zet eerdere Nutrition Alerts uit en start je gewone activiteit op je horloge.</p> : <>
        <div className="wrist-summary">
          <h3 className="text-base font-semibold text-[var(--accent)]">{account ? "Training naar COROS" : cadence ? "Stel " + cadence + " min in op je COROS" : "Maak een COROS-training"}</h3>
          <p>{account ? "Laat de blokken vooraf toevoegen aan je account. Synchroniseer daarna zelf met je horloge." :
            cadence ? "Het alarm begint zodra je die sport start. Je krijgt telkens hetzelfde seintje." :
            "Dit plan wisselt van ritme. Zet de blokken één keer klaar in de COROS-app. Daarna start je op je horloge."}</p>
          <div className="mt-2 font-semibold text-white">
            {!!everyFood && <p>Elke {everyFood} min · 30 g koolhydraten</p>}
            {!!everyDrink && <p>Elke {everyDrink} min · {volume ? volume + " ml bij dorst" : "Check je dorst"}</p>}
          </div>
          {plan.portions.length > 1 && firstBoth && <p className="mt-1">Eten en drinken vallen om de {firstBoth} min samen. Hetzelfde seintje kan iets anders betekenen. Kijk naar de trainingstijd.</p>}
        </div>
        <div className="wrist-mode" role="group" aria-label="Hoe zet je je COROS klaar?">
          <button type="button" disabled={working} aria-pressed={!account} onClick={() => chooseAccount(false)}>{cadence ? "Vast alarm" : "Zelf instellen"}</button>
          <button type="button" disabled={working} aria-pressed={account} onClick={() => chooseAccount(true)}>Via account</button>
        </div>
        <div hidden={!account}>
          <AccountWorkout input={{ duration, interval, drinkInterval: drinkInterval ?? 0, drinkMl: drinkMl ?? 0,
            sport: sport ?? "running" }} plan={plan} working={working} setWorking={setWorking}/>
        </div>
        {account ? null : cadence ? <>
          <p>Het eerste seintje volgt na {cadence} min. Je kan je telefoon thuislaten.</p>
          <p>Gebruik dit alarm alleen bij een gewone activiteit. Zet het uit als je een training met blokken start.</p>
          <WristGuide brand="COROS" plan={selected} method="Nutrition Alert" steps={[
            {title:"Kies je sport", content:<>Open <strong>{bike ? "Road Bike" : "Run"}</strong> op je horloge. Ga vóór de start naar <strong>Activity Alert → Nutrition Alert</strong>.</>},
            {title:"Stel " + cadence + " min in", content:<>Zet het alarm op <strong>{cadence} min</strong>. Controleer dit bij elke wijziging van je plan of sport. Het alarm op je horloge verandert niet vanzelf.</>},
            {title:"Start op je COROS", content:<>Druk op <strong>Start</strong> bij dezelfde sport. Check na {cadence} min het eerste signaal. Pauzeer en stop op je horloge. Synchroniseer nadien met de COROS-app.</>}
          ]}/>
          <details className="fp-details">
            <summary>Geen Nutrition Alert op je horloge?</summary>
            <p>Controleer de sportmodus. COROS vermeldt Run, Trail Run, Track Run, Hike, Road Bike, Gravel Bike, Mountain Bike, Mountain Climb en Hybrid Fitness.</p>
            <a className="fp-text-link" href="https://support.coros.com/hc/en-us/articles/4956724088468-Setting-Up-Nutrition-Alerts"
              target="_blank" rel="noopener noreferrer">Alarm instellen bij COROS</a>
            <p className="my-2">Als alternatief kan je een training met tijdsblokken klaarzetten.</p>
            {workout}
          </details>
        </> : workout}
        <details className="fp-details">
          <summary>{steps.length === 1 ? "1 gepland moment" : steps.length + " geplande momenten"}</summary>
          <ol className="max-h-60 overflow-y-auto pb-2" tabIndex={0} aria-label="Trainingstijd en geplande inname">
            {steps.map(({ minute, label }) => <li className="flex items-baseline gap-2 py-1" key={minute}>
              <strong className="min-w-[4.75rem] tabular-nums text-white">{minute} min</strong>
              <span>{label}</span>
            </li>)}
          </ol>
        </details>
        <p>Laat de livecoach op je telefoon uit. Sla een seintje aan de finish over. Haal gemiste porties niet in.</p>
        <details className="fp-details">
          <summary>Test eerst op je horloge</summary>
          <p>{cadence && !account ? "Stel het alarm tijdelijk in op 5 min. Start je sport en controleer het signaal. Zet het daarna terug op " + cadence + " min." :
            "Maak een proeftraining met twee blokken van één minuut. Controleer of je het seintje krijgt en het volgende blok vanzelf start."}</p>
          <p>Pauzeer en hervat ook even. Controleer de timing en de trilling op je eigen model. Kies bij een ontbrekend signaal de livecoach met je telefoon.</p>
        </details>
        <details className="fp-details"><summary>Na je training</summary>Synchroniseer met de COROS-app. Importeer je activiteit via Historiek. Een seintje telt nooit als inname.</details>
      </>}
      <ToPhone brand="COROS" plan={selected}/>
    </section>
  );
}

function localDay(offset = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offset);
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

type ImportProps = {
  disabled: boolean;
  onImport: (activity: ActivitySummary) => void;
};

export function CorosImport({ disabled, onImport }: ImportProps) {
  const [region, selectRegion] = useState("eu");
  const [day, selectDay] = useState(localDay);
  const [working, setWorking] = useState(false);
  const [candidate, setCandidate] = useState<ActivitySummary | null>(null);
  const [message, report] = useState("");
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get("coros");
    if (!result || !panel.current) return;
    url.searchParams.delete("coros");
    history.replaceState(history.state, "", url);
    panel.current.open = true;
    requestAnimationFrame(() => {
      panel.current?.querySelector("summary")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "center" });
    });
    if (result === "cancel") return report("Aanmelding afgebroken. Er is niets bewaard.");
    if (result !== "review") return report("Geen bruikbaar bestand ontvangen. Controleer de datum en synchroniseer je horloge of kies je FIT-bestand hieronder.");
    setWorking(true);
    fetch("/api/coros?review=1", { method: "POST", cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw Error();
        setCandidate(await response.json());
      })
      .catch(() => report("De import is verlopen. Kies de activiteit opnieuw of gebruik een FIT-bestand."))
      .finally(() => setWorking(false));
  }, []);

  async function connect() {
    setWorking(true);
    report("");
    try {
      await authorizeCoros("day=" + encodeURIComponent(day), region);
    } catch {
      report("COROS is nu niet bereikbaar. Probeer later opnieuw of kies een FIT-bestand hieronder.");
    } finally { setWorking(false); }
  }

  return <details className="fp-details" ref={panel}>
    <summary>Een training ophalen bij COROS</summary>
    <div className="space-y-3 pb-3 text-sm">
      {candidate ? <>
        <p>Klopt deze training? Controleer de starttijd en de actieve duur.</p>
        <p className="font-semibold">{new Date(candidate.startMs).toLocaleString("nl-BE")} · {Math.round(candidate.durationSeconds / 60)} min
          {candidate.distanceMeters != null && " · " + (candidate.distanceMeters / 1000).toLocaleString("nl-BE", { maximumFractionDigits: 2 }) + " km"}</p>
        <button type="button" className="fp-primary" disabled={disabled}
          onClick={() => { onImport(candidate); setCandidate(null); if (panel.current) panel.current.open = false; }}>Importeer deze training</button>
        <button type="button" className="fp-text-link" onClick={() => setCandidate(null)}>Andere training kiezen</button>
      </> : <>
        <p className="fp-copy">Synchroniseer eerst je horloge. We vragen één afgewerkte training op voor de gekozen dag. Voor een specifieke training kan je hieronder zelf een FIT kiezen.</p>
        <label className="block">Datum in je COROS-account
          <input type="date" className="mt-1 block w-full rounded-xl bg-black/25 p-2" max={localDay()}
            value={day} onChange={event => selectDay(event.target.value)} disabled={working || disabled}/>
        </label>
        <Region region={region} select={selectRegion} disabled={working || disabled}/>
        <p className="account-caption">Na je toestemming verwerkt de FuelPlan-server het FIT-bestand met mogelijk je route en hartslag. Alleen een korte samenvatting komt terug. Je beslist zelf of je die op dit toestel bewaart. We bewaren geen toegangstoken.</p>
        <button type="button" className="fp-secondary w-full" disabled={disabled || working || !day || day > localDay()} onClick={connect}>
          {working ? "Even geduld…" : "Aanmelden bij COROS"}
        </button>
      </>}
      {message && <p role="alert" className="fp-notice">{message}</p>}
    </div>
  </details>;
}
