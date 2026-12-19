# FuelPlan

FuelPlan is een Next.js/PWA-app voor sport-fueling tijdens een training. De app
schat energieverbruik en plant koolhydraatmeldingen op basis van actieve tijd.
De webapp staat in `core/app`. De aparte horlogeprojecten staan in `watches/`.

## Op je telefoon

1. Open **Home** en kies je trainingsduur en meldingsritme. Je kan starten met het voorbeeldprofiel of via **Profiel** je eigen gegevens bewaren.
2. **Open livecoach** toont het plan. Pas **Start echte training** start de klok in echte tijd. De standaard is een stille schermtimer. Meldingen zet je apart aan.
3. **Horloges** toont de overdracht die bij je toestel past. Laat de telefoon stil als je het horloge gebruikt. Start en pauzeer het horloge apart.
4. Pauzeer en hervat op hetzelfde toestel. Na herladen brengt **Terug naar livecoach** je bij je lopende training. Registreer je werkelijke inname in porties van 15 of 30 g. Je kan de laatste registratie ongedaan maken.
5. Kies **Afronden en bewaren**. In **Historiek** kan je feedback invullen en een FIT of TCX lokaal importeren. De gegevens blijven in dezelfde browser op hetzelfde webadres. Een andere preview-URL, privévenster of gewiste siteopslag deelt die gegevens niet.

**Simulatie** is een aparte gele testomgeving. Eén seconde telt voor één minuut.
De test stuurt geen meldingen, opent geen horloge en bewaart geen echte training.
De demo pauzeert wanneer je het scherm verbergt en verdwijnt als je naar een
andere tab in de app gaat. Tijdens een echte training is de demo geblokkeerd.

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

De telefoon bewaart de laatste 50 samenvattingen lokaal. Een FIT of TCX met dezelfde sport, start en duur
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
| [Garmin](watches/garmin/README.md) | Download een FIT-looptraining voor de trainingsspeler en zet ze via USB op het horloge. Het aparte Connect IQ-gegevensveld voor FR 255, 265 en 965 is broncode en vereist nog een native build. | FIT- of TCX-import op telefoon. Geen automatische sync. Native build en praktijktest nodig. |
| [COROS](docs/COROS.md) | Stel Nutrition Alert in op een ondersteunde sportmodus. Stop het alarm zelf. | FIT uit de COROS-app of TCX via Training Hub. Geen eigen COROS-app of partnerkoppeling. |
| [Galaxy Watch](watches/galaxy/README.md) | Chrome op Android opent de telefoonapp. Die stuurt duur en interval naar de gekoppelde Wear OS-app vanaf Watch4. Bevestig op het horloge en start zelf. Manuele instelling blijft mogelijk. | Gebruik de twee test-APK’s uit dezelfde GitHub Actions-run. Geen Tizen of Samsung Health-sync. Achtergrondseintjes kunnen vertragen en vervallen na twee minuten. Praktijktest nodig. |

Geen van de drie routes deelt live sensordata met de webapp. Gebruik één
meldingsbron tegelijk. Een zelfstandige horlogetimer moet je apart pauzeren.
Met **Plan servermeldingen** neemt Web Push de toekomstige meldingen over
van een lopende telefoonsessie. Hiervoor heb je een actief abonnement en
een geconfigureerde server nodig. Aflevering bij een gesloten pagina hangt af van je toestel, toestemming, netwerk en serverconfiguratie.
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

Na een eerste geslaagde online installatie van de service worker kan de
productiebuild offline openen, een tijdschema maken en een training lokaal
bewaren. Zonder serverberekening vervalt de energieschatting. Hou de timer
open. Een eerste FIT-import of -export kan nog een netwerkverbinding vragen.
Controleer voor vertrek of Home en de livecoach op je toestel offline openen.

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

De Python-kern berekent het geschatte energieverbruik. Dezelfde regels in
`src/engine/nutrition.ts` bepalen het tijdschema van de telefoon, de API en
de horlogeoverdracht. Het tijdschema blijft bruikbaar bij een serverstoring.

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
QSTASH_URL
QSTASH_TOKEN
NEXT_PUBLIC_APP_URL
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
NEXT_PUBLIC_VAPID_PUBLIC_KEY=test_public_key npm run build
npx playwright install chromium
FUELPLAN_E2E_PRODUCTION=1 npm run test:e2e
```

De GitHub Actions workflow draait dezelfde hoofdchecks voor pull requests en
pushes naar `main`. De browserproeven gebruiken synthetische gegevens, een
lokale productiebuild en de echte Next- en Python-berekening. De externe
pushdienst wordt in de tests gesimuleerd. De Android-job bouwt en controleert
beide debug-APK's, ook op overeenkomende app-ID en ondertekening.

## Deployment

Open de beveiligde branchpreview met een toegelaten Vercel-account. Een
loginpagina of een 401 bij de rekenroute betekent dat de previewbeveiliging
tussenkomt. De app kan pas laden na aanmelden. Preview gebruikt de eigen
Vercel-host voor de Python-route en de callback voor meldingen. Controleer
apart of de pushdienst die beveiligde callback mag bereiken. Een groene
build bevestigt geen ontvangst op het horloge of met een vergrendelde telefoon.

De projectinstellingen staan hieronder.

```text
Root Directory: core/app
Framework Preset: Next.js
Build Command: npm run build
Output Directory: default / leeg
Install Command: npm install
```
