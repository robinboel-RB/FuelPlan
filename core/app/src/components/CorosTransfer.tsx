/** Manual setup only. No watch connection, notification scheduling or activity writes. */
export function CorosTransfer({ duration, interval }: { duration: number; interval: number }) {
  const supported = Number.isInteger(interval) && interval >= 5 && interval <= 60;
  const moments: number[] = [];
  if (supported && Number.isInteger(duration) && duration <= 4320) {
    for (let minute = interval; minute < duration; minute += interval) moments.push(minute);
  }

  return (
    <section aria-label="COROS instellen" className="space-y-3 text-sm leading-6 text-slate-300">
      <p>Manueel instellen op je horloge. FuelPlan heeft geen liveverbinding met COROS.</p>
      {moments.length > 0 ? (
        <>
          <ol className="list-decimal space-y-1 pl-5 marker:text-cyan-200">
            <li>Kies je sport op het horloge. Ga naar <strong>Activity Alert → Nutrition Alert</strong> en kies <strong className="text-cyan-200">{interval} min</strong>.</li>
            <li>Laat telefoonmeldingen uit. Start, pauzeer en hervat op het horloge zelf.</li>
            <li>Stop de activiteit bij aankomst. COROS blijft anders seintjes geven. Sla een seintje op de finish over.</li>
          </ol>
          <div className="rounded-xl bg-slate-950/50 p-3">
            <p className="font-semibold text-white">Eetmomenten in actieve minuten</p>
            <p className="tabular-nums text-cyan-200">
              {moments.length <= 8 ? moments.join(" · ") :
                `${moments[0]} · ${moments[1]} · … · ${moments[moments.length - 1]}`} min
            </p>
            {moments.length > 8 && (
              <details>
                <summary className="cursor-pointer py-2.5">Alle {moments.length} momenten</summary>
                <p className="tabular-nums">{moments.join(" · ")} min</p>
              </details>
            )}
          </div>
          <p>Zie je die optie niet bij je sport? Gebruik dan alleen de telefoontimer.</p>
        </>
      ) : (
        <p className="text-amber-200">
          {interval !== 0 && !supported
            ? "COROS ondersteunt intervallen van 5 tot 60 minuten. Gebruik de telefoontimer."
            : "Er zijn geen eetmomenten vóór de finish."} Laat Nutrition Alert uit.
        </p>
      )}
      <div className="border-t border-slate-700 pt-3">
        <p>Na afloop open je de training in de COROS-app. Kies ••• → Export Data → FIT. Een TCX uit Training Hub werkt ook.</p>
        <a href="#history" className="inline-flex min-h-11 items-center font-semibold text-cyan-200 underline underline-offset-4">
          Importeer in Historiek
        </a>
      </div>
    </section>
  );
}
