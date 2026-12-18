# FuelPlan

FuelPlan is een Next.js/PWA-app voor sport-fueling tijdens een training. De app
schat energieverbruik en plant koolhydraatmeldingen op basis van actieve tijd.
De webapp staat in `core/app`. De aparte horlogeprojecten staan in `watches/`.

## Wat de app kan

- Athlete- en segmentinput normaliseren: gewicht, leeftijd, lengte, HR, VO2max,
  vetpercentage, tempo, duur, helling, hoogtemeters, temperatuur en terrein.
- Een Python fueling core draaien op basis van de oorspronkelijke Excel-logica.
- Per minuut Keytel, Minetti, RER, carb burn, reservoir en totale kcal bepalen.
- Meldingen voor porties van 30 g plannen op vaste intervallen vóór de finish.
- Een dashboard tonen met setup, live guidance, intake/skip-acties en watch UI.
- Een PWA live-session draaien via `/live-session`.
- Browser-notifications en servergestuurde Web Push sturen naar telefoon/horloge.
- Push-subscriptions opslaan via Vercel Blob, Upstash fallback of lokale memory.
- Server-side live sessie-events plannen met QStash.
- Offline fallback aanbieden via service worker.

## Structuur

```text
.
├── .github/workflows/ci.yml
├── docs/                         inhoudelijke referenties, geen runtime
└── core/app/
    ├── api/fueling_core.py        Vercel Python Function
    ├── fueling_core/              pure Python rekenkern
    ├── fueling_core_cli.py        lokale stdin/stdout adapter voor Next dev
    ├── public/                    PWA manifest, service worker en icons
    ├── src/
    │   ├── app/                   Next.js routes en API routes
    │   ├── components/            PWA/push/watch componenten
    │   ├── engine/                TS adapterlaag rond FuelPlan-planoutput
    │   ├── integrations/watch/    watch data-contracten
    │   ├── lib/fueling/           Next -> Python core bridge
    │   ├── lib/push/              Web Push, auth, storage, delivery
    │   ├── lib/session/           server-side live sessions + QStash
    │   ├── state/                 React sessie-state
    │   ├── types/                 gedeelde TS types
    │   ├── ui/                    setup- en guidance-panels
    │   └── utils/                 formatting helpers
    └── tests/
        ├── unit/                  Vitest
        ├── e2e/                   Playwright
        └── python/                Python core unit tests
```

`docs/` bevat naast de handleidingen ook de oorspronkelijke sportwetenschappelijke referenties:

- `Energy_calculator.xlsx`
- `Fueling_plan.pdf`
- `FuelPlan_MVP_Wiskundige_Samenvatting.*`

De oude sample-activity exports en dubbele Python engines zijn verwijderd. Er is
nu één bron voor de Python core: `core/app/fueling_core`.

## Van telefoon naar horloge

Kies je trainingsduur op het dashboard en controleer je profiel. **Open livecoach**
laadt het plan, **Start live session** start de klok. Bij een lopende sessie
opent de app die opnieuw. Pauzeer, hervat en registreer wat je werkelijk innam.
De knoppen voor 15 en 30 g registreren wat je zelf aangeeft. Je kan de laatste inname ongedaan maken. De simulatie telt
één minuut per seconde en komt niet in de historiek. De telefoon bewaart de
laatste 50 samenvattingen lokaal. Een FIT of TCX met dezelfde sport, start en duur
wordt geweigerd als duplicaat. Is er precies één kandidaat met dezelfde sport,
een start binnen 60 seconden en een duurverschil van maximaal 2%? Dan kan je
een telefoonsessie na bevestiging koppelen. De afstand komt uit het bestand,
de inname en de feedback blijven die van de telefoonsessie. Een import alleen
bewijst geen inname. Onbekende sporttypes worden samengevoegd onder Other.
De importgrens is 8 MiB en één activiteit per bestand. De FIT-parser gebruikt
de [officiële Garmin FIT SDK](https://github.com/garmin/fit-javascript-sdk)
voor een lokale integriteitscontrole, timertijd en afstand. Controleer bij
distributie de eigen licentie van die afhankelijkheid. De FIT-module wordt
bij het eerste gebruik gedownload. De bestanden zelf blijven op je toestel.

| Route | Tijdens de training | Achteraf en beperkingen |
|---|---|---|
| [Garmin](watches/garmin/README.md) | Download een FIT-looptraining voor de trainingsspeler en zet ze via USB op het horloge. Of neem het schema manueel over in het Connect IQ-gegevensveld voor FR 255, 265 en 965. | FIT- of TCX-import op telefoon. Geen automatische sync. Native build en praktijktest nodig. |
| [COROS](docs/COROS.md) | Stel Nutrition Alert in op een ondersteunde sportmodus. Stop het alarm zelf. | FIT uit de COROS-app of TCX via Training Hub. Geen eigen COROS-app of partnerkoppeling. |
| [Galaxy Watch](watches/galaxy/README.md) | Zelfstandige Wear OS-timer vanaf Watch4, met optionele voorgrond- of achtergrondmeldingen. Die laatste kunnen vertragen en vervallen na twee minuten. | Geen Tizen of Samsung Health-sync. Debug-APK via GitHub Actions. Praktijktest nodig. |

Geen van de drie routes deelt live sensordata met de webapp. Gebruik één
meldingsbron tegelijk. Een zelfstandige horlogetimer moet je apart pauzeren.
Met **Plan servermeldingen** neemt Web Push de toekomstige meldingen over
van een lopende telefoonsessie. Hiervoor heb je een actief abonnement en
een geconfigureerde server nodig. De server werkt ook bij een gesloten pagina.
De telefoon bewaart de referentie lokaal, ook als het antwoord verloren gaat.

Bij pauzeren of afronden vraagt de telefoon de server om te stoppen. Wacht
op bevestiging. Zolang die ontbreekt, kan de oude planning nog meldingen sturen.
Heropen de livecoach en kies **Opnieuw stoppen** of wacht op een herstelde
verbinding. Een al verzonden melding kan nog aankomen. Na hervatten staat
de telefoontimer aan. Kies opnieuw voor Web Push om enkel de resterende
intervallen te plannen. De server slaat meldingen van minstens twee minuten
oud over. Die vervaltijd is een productkeuze om inhaalmeldingen te vermijden.
De tests bootsen QStash en netwerkuitval na. Aflevering op een fysiek toestel
moet nog worden nagekeken.

Het bewaren van plan en timer vraagt lokale browseropslag. Een nieuw plan
berekenen vraagt toegang tot de server. Installatie vanuit een appwinkel is
geen onderdeel van deze versie.

### Waarom deze intervallen?

Zie [de onderbouwing en uitzonderingen](docs/SPORTVOEDING.md). Voor gezonde
volwassenen staat de automatische timer tot en met 75 min uit. Daarna volgt
een interval van 60 min, boven 150 min van 30 min. De webapp laat ook uit,
30 of 60 g/u toe bij lange trainingen. Dit is een herinneringsritme. Het
werkelijke totaal is het aantal volledige intervallen vóór de finish maal
30 g. Voor 120 min aan een ritme van 30 g/u is er dus één herinnering na
60 min. Het theoretische uurdoel kan hoger liggen. De Python-kern bewaart
de oorspronkelijke verbruiksberekening voor analyse. De app gebruikt die
drempels niet als advies om te eten.

## Runtime-flow

De browser roept `src/app/api/fueling/calculate/route.ts` aan. Die route
valideert de input met `src/lib/fueling/coreApi.ts`.

Lokaal start Next de CLI:

```text
core/app/fueling_core_cli.py -> core/app/fueling_core/adapter.py -> engine.py
```

Op Vercel proxyt Next naar:

```text
core/app/api/fueling_core.py -> core/app/fueling_core/adapter.py -> engine.py
```

React toont alleen input, status en output. De sportformules blijven in de
Python core; de TypeScript engine vertaalt de core-output naar UI- en watch-data.

## PWA en push

`/live-session` ondersteunt twee notification-niveaus:

- Niveau 1: lokale browser/service-worker notification zolang de pagina actief is.
- Niveau 2: servergestuurde Web Push via Vercel, QStash en PushSubscription.

Belangrijke environment variables:

```text
NEXT_PUBLIC_VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
BLOB_READ_WRITE_TOKEN
PUSH_ADMIN_TOKEN
QSTASH_TOKEN
QSTASH_CURRENT_SIGNING_KEY
QSTASH_NEXT_SIGNING_KEY
```

Optioneel:

```text
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
CRON_SECRET
FUELPLAN_FUELING_CORE_URL
FUELPLAN_PYTHON_BIN
```

## Lokaal draaien

```bash
cd core/app
npm install
npm run dev
```

Open daarna de URL die Next toont, meestal `http://localhost:3000`.

## Checks

```bash
cd core/app
npx tsc --noEmit
npm run test:unit
npm run test:python
npm run build
npm run test:e2e
```

De GitHub Actions workflow draait dezelfde hoofdchecks voor pull requests en
pushes naar `main`.

## Deployment

Vercel projectinstellingen:

```text
Root Directory: core/app
Framework Preset: Next.js
Build Command: npm run build
Output Directory: default / leeg
Install Command: npm install
```
