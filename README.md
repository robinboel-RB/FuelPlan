# FuelPlan

## FuelPlan voor Android en Galaxy Watch

Open [FuelPlan installeren](https://app-phi-flame-83.vercel.app/install) op je Android-telefoon en kies **Download voor Android**. De zelfstandige testapp 0.7.0 bevat de horlogeapp. Na installatie kan je offline je loop- en fietsplan maken, seintjes krijgen en je historiek bijhouden. Je hoeft geen browser, computer of FuelPlan-account te gebruiken om te trainen.

Bij de eerste start kies je je merk of **Verder zonder horloge**. Voor een Galaxy Watch kies je **Galaxy Watch installeren**. De [installatiegids](watches/galaxy/README.md) legt uit hoe je met Wear Installer 2 de app via wifi op je horloge zet. De installatiehulp is alleen nodig om de horlogeapp te installeren of bij te werken. De testversie staat buiten de Play Store.

### Van plan tot training

1. **Home** toont je sport en duur. Op de tijdlijn van start tot finish zie je in groen wanneer je een eetmelding krijgt en in blauw wanneer je een drinkmelding krijgt. Twee stippen op dezelfde minuut geven één seintje. Alleen wat je zelf bevestigt telt mee als inname.
2. **Horloges** onthoudt per ondersteund merk of je op je horloge of via je telefoon wil trainen. Gebruik **Via telefoon** als je een melding van de telefoon wil doorsturen. Draag het horloge en bevestig de vier cijfers die je op je pols ziet. Controleer dit opnieuw als je van toestel verandert.
3. **Historiek** toont je bewaarde trainingen op deze telefoon. Deel een resultaat vanaf de Galaxy Watch om het hier te bewaren. Importeer bestanden van andere merken via Historiek in de webapp. De twee historieken blijven gescheiden.
4. **Profiel** bewaart je gegevens op dit toestel. Vul de intensiteit en de hoeveelheid koolhydraten die je al getest hebt in. Voor een raming van je energieverbruik bij het lopen zijn gewicht en tempo belangrijk. Onder **Waarom dit plan?** op Home kan je de uitkomst nakijken. Web en Android hebben elk een eigen profiel.

## Start op je horloge

Stel eenmalig je sport, duur, eetritme en drinkmomenten in op **Home**. Open [Zonder telefoon trainen](https://app-phi-flame-83.vercel.app/?start=watch#log). Kies je merk en neem je schema over. Bij vertrek start je alleen op je horloge. Laat de livecoach op je telefoon uit. Kies na een planwijziging opnieuw je schema op het horloge.

Op de [Galaxy Watch met Wear OS](watches/galaxy/README.md) luistert de testapp 0.7.0 naar een nieuwe loop- of fietstraining. Controleer of **FuelPlan gestart** verschijnt. Test eerst de [start, het eerste seintje en het stoppen](docs/POLSTEST.md) met je eigen sportapp. Pauzeer en hervat ook in FuelPlan. De webapp kan het horloge niet uitlezen. De testversies op deze branch voegen het [Garmin-gegevensveld en Solo](watches/garmin/README.md) toe. Bij [COROS](docs/COROS.md) kies je een ingebouwd alarm of een vooraf klaargezette training. Voor [Apple Watch](docs/APPLE.md) blijft de bestaande route beschikbaar.

De nieuwe overdracht en Garmin-samenvatting staan in de webversie van deze branch. De installatiepagina en de bestaande Android- en Galaxy-apps blijven ongewijzigd. In Android 0.7.0 vind je dezelfde plancode via **Horloges → Garmin → Op horloge → Ik heb het Connect IQ-veld**. Je kan de code op de Garmin invoeren of overnemen in de [aparte Android-testapp](watches/garmin/android/README.md).

## De webapp op je telefoon gebruiken

Open [FuelPlan op je telefoon](https://app-phi-flame-83.vercel.app/?start=phone#log) op de telefoon die gekoppeld is aan je horloge. De webapp in `core/app` bevat het trainingsplan, de livecoach, de installatiegids, de test, je profiel en je historiek. Je hoeft geen apart FuelPlan-bestand op je telefoon of horloge te zetten.

1. Kies **Galaxy Watch**, **Garmin**, **COROS** of **Apple Watch**. Voor andere modellen met doorgestuurde meldingen kies je **Ander horloge**. Tik op **FuelPlan installeren** als je de knop ziet. De gids toont anders de stappen via het browsermenu. Open het icoon op je beginscherm en ga naar **Horloges**.
2. Tik op **Verder naar meldingen**. Sta meldingen toe en wacht tot je telefoon is aangemeld.
3. Volg de instellingen voor jouw merk. Je telefoon geeft meldingen van FuelPlan of de browser door. Controleer de instellingen ook tijdens een activiteit. De keuze in de gids bepaalt de uitleg en de bijgehouden test, niet welke verbonden toestellen de melding ontvangen.
4. Tik op **Start test van 30 seconden**, wacht op de bevestiging, sluit FuelPlan en vergrendel je telefoon. Onthoud de vier cijfers op je pols. Open de melding of ga via **Horloges** terug naar je test. Bevestig de code binnen vijf minuten en kies **Gebruik bij trainingen**. De telefoon kan niet zelf vaststellen of de melding op je horloge verscheen.

Een test start geen training en maakt geen historiek aan. **Geen melding op je horloge?** geeft per situatie een oplossing. De test werkt per merk, automatisch plannen geldt voor deze installatie op je telefoon. Geef een code die je alleen op je telefoon zag niet in.

## Starten en stoppen via de livecoach

1. Controleer **Profiel**. Tik bovenaan op **Lopen** om van sport te wisselen. Stel op **Home** de duur, eetmeldingen en eventueel drinkmomenten in. Bij fietsen telt de actieve fietstijd. Kies bij triatlon de duur voor fietsen en lopen samen en start na het zwemmen. Alleen bij lopen schat FuelPlan de energie en afstand.
2. Tik op **Open livecoach → Start training**. Wacht bij automatische meldingen tot je **Meldingen ingepland** ziet. Neem je telefoon met internet en bluetooth mee. Gebruik één meldingsbron tegelijk.
3. Pauzeer en hervat in FuelPlan. Bij hervatten wordt na een bevestigde stop alleen het resterende schema gepland als je automatisch plannen hebt ingeschakeld. Pauzeer een eventuele sportregistratie op je horloge apart.
4. Noteer je werkelijke inname en kies **Afronden en bewaren → Ja, bewaar training**. Na herladen brengt **Terug naar livecoach** je terug. Onder **Historiek** kan je ook een FIT of TCX lokaal importeren. Gegevens blijven in dezelfde browser op hetzelfde webadres. Een vorige Android-testapp, privévenster of ander webadres heeft aparte lokale gegevens.

| Horloge | Controleer op je gekoppelde telefoon |
|---|---|
| Galaxy Watch | [Galaxy Wearable](https://www.samsung.com/nl/support/mobile-devices/manage-notifications-on-galaxy-watch/) → Horloge-instellingen → Meldingen → App-meldingen |
| Garmin | [Garmin Connect](https://support.garmin.com/nl-NL/?faq=jusyWiwXtF4512Rb8jnLOA) → Meer → Instellingen → Meldingen → App-meldingen |
| COROS | [COROS](https://support.coros.com/hc/en-us/articles/360039841292-Using-Notifications-During-Workouts) → Profiel → horloge → Meldingen. Kies eventueel Other. De originele PACE toont geen meldingen tijdens een activiteit. |
| Apple Watch | Installeer via Safari op het iPhone-beginscherm. Controleer de meldingen en de focusinstellingen in de Watch-app. Test met je iPhone vergrendeld. |
| Ander horloge | Laat je gekoppelde telefoon meldingen doorsturen. Test dit ook tijdens de training. |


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

## Horloges en import via de browser

De browser bewaart de laatste 50 samenvattingen lokaal. Een FIT of TCX met dezelfde sport, start en duur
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

### Trainen zonder telefoon

Kies **Horloges → Zonder telefoon trainen**. Volg de [polstest](docs/POLSTEST.md) voor jouw toestel. De beschikbaarheid hangt af van je model en softwareversie.

| Toestel | Plan op je horloge | Na afloop |
| --- | --- | --- |
| [Garmin](watches/garmin/README.md) | Kies voor Forerunner 255, 265 of 965 het gegevensveld in je gewone activiteit of Solo met eigen opname en inname. Installeer het juiste [testbestand](core/app/public/apps/garmin/) via USB en controleer je plancode. Andere opties zijn ingebouwde alarmen en workouts. | Importeer de originele FIT in Historiek. Controleer het plan en de getoonde signalen en bij Solo ook je bevestigde inname. |
| [Galaxy Watch met Wear OS](watches/galaxy/README.md) | Gebruik Plancode en kies Autostart voor één sport. Werkt als Health Services de trainingsstatus met sporttype doorgeeft. | De laatste tien resultaten van Autostart blijven lokaal. Voor import in de webapp kan je de bijbehorende Android-testapp gebruiken. |
| [COROS](docs/COROS.md) | Stel Nutrition Alert handmatig in of zet een training met tijdsblokken klaar in je bibliotheek of kalender. Geef via je account eenmalig toestemming of neem de blokken zelf over. Synchroniseer en start de training op je horloge. | Importeer een bestand lokaal of geef eenmalig toegang tot een afgeronde activiteit via je COROS-account. Bij die laatste optie verwerkt de server het bestand tijdelijk. |
| [Apple Watch](docs/APPLE.md) | Start de bewaarde training in Work-out. De watchOS-bèta kan via WorkoutKit een training openen en vereist installatie via Xcode. | De optionele iPhone-bèta voor WorkoutKit en HealthKit vereist een eigen Xcode-installatie en ondertekening. |

### Hartslag en meldingen

Onder **Hartslag via bluetooth** in de livecoach kan je zelf een sensor kiezen in een [ondersteunde browser](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API). Een horloge of borstband moet de [Bluetooth Heart Rate Service](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/HRS_v1.0/out/en/index-en.html) uitzenden. De livewaarde blijft op het zichtbare scherm, wordt niet bewaard en past je porties niet aan. Bij een verborgen scherm stopt de meting. De timer loopt verder.

Wanneer je toestel actieknoppen in een webmelding toont, kan je een portie bevestigen of **Overslaan** kiezen. **Beide genomen** bevestigt het volledige gecombineerde moment. Open de livecoach om alleen het eten of alleen het drinken aan te duiden. Gewoon openen van de melding telt nooit als inname. Heropen de livecoach op dezelfde telefoon om je antwoorden te verwerken.

Gebruik één meldingsbron tegelijk. Een zelfstandige horlogetimer moet je apart pauzeren.
Met **Meldingen beheren → Plan meldingen** neemt Web Push de toekomstige meldingen over
van een lopende telefoonsessie. Hiervoor heb je een actief abonnement en
een geconfigureerde server nodig. Aflevering bij een gesloten pagina hangt af van je toestel, toestemming, netwerk en serverconfiguratie.
De telefoon bewaart de referentie lokaal, ook als het antwoord verloren gaat.

Bij pauzeren of afronden vraagt de telefoon de server om te stoppen. Wacht
op bevestiging. Zolang die ontbreekt, kan de oude planning nog meldingen sturen.
Heropen de livecoach en kies **Opnieuw stoppen** of wacht op een herstelde
verbinding. Een al verzonden melding kan nog aankomen. Zonder automatische meldingen kies je bij hervatten opnieuw voor Web Push. De server slaat meldingen van minstens twee minuten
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
volwassenen blijven de eetmeldingen tot en met 75 min uit. Daarna is het
standaardinterval 60 min, boven 150 min 30 min. Bij automatisch plannen
tellen ook je geplande intensiteit en geteste hoeveelheid mee. Je kan de
meldingen zelf uitzetten of een interval kiezen. Het
werkelijke totaal is het aantal volledige intervallen vóór de finish maal
30 g. Voor 120 min aan een ritme van 30 g/u is er dus één herinnering na
60 min. Het theoretische uurdoel kan hoger liggen. De aparte berekening
van het energieverbruik tijdens het lopen verandert de tijdstippen niet.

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
de optionele horloge-export. Het tijdschema blijft bruikbaar bij een serverstoring.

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

### Limieten voor meldingen en COROS

De limieten voor verzoeken volgen dezelfde opslagkeuze als trainingssessies. Met een Blob-token gebruikt FuelPlan private Blob-opslag met versiecontrole. Hierdoor blijft de controle werken als er nog oude Redis-instellingen aanwezig zijn. Per groep bewaart FuelPlan enkel een hash, het aantal verzoeken en de vervaltijd. Verlopen tellers verdwijnen bij de volgende update van dezelfde groep. Zonder Blob gebruikt FuelPlan geconfigureerde Redis-opslag of voor lokale tests het procesgeheugen. Test naast de planningsdienst ook de registratiecontrole voor een nieuwe installatie en de terugkeer na een geannuleerde COROS-aanmelding.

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
beide debug-APK's, ook op overeenkomende app-ID en ondertekening. De macOS-job test de planoverdracht en bouwt de iPhone-app en de zelfstandige watchOS-app voor hun respectieve simulators. De Connect IQ-job bouwt beide Garmin-projecten per toestelprofiel met een tijdelijke sleutel en draait de simulatortests. De dashboardimport controleert de door Solo opgeslagen testactiviteit. Een aparte Android-job bouwt en test de optionele Garmin-overdracht.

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

