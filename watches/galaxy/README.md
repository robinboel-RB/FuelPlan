# FuelPlan voor Android en Galaxy Watch

Gebruik voor een training **met je telefoon** de [gewone installatie](../../README.md) en de polstest. Je hebt dan geen aparte watch-app nodig. De onderstaande optie is voor wie op de pols wil trainen **zonder telefoon**.

## Autostart in testversie 0.4.0

De plancode werkt met enkel de Wear OS-app. Voor deze route heb je geen Android-app op je telefoon nodig.

1. Open [je horlogeplan](https://app-phi-flame-83.vercel.app/?start=watch#log). Onder **Hoe installeer ik de horlogeapp?** vind je de eenmalige stappen voor de APK via een computer en [draadloze foutopsporing](https://developer.samsung.com/health/sensor/guide/connect-watch.html). De testapp staat niet in de Play Store.
2. Kies op Home je sport, duur en ritme. Tik op het horloge in FuelPlan op **Plancode → Bekijk plan → Overnemen**. Vergelijk je schema. De code bevat alleen de duur en beide intervallen met een eventuele drinkportie. De controlecijfers helpen tikfouten herkennen. Je sport kies je op het horloge.
3. Kies **Autostart → Lopen of Fietsen → 18+ · Inschakelen**. Geef de gevraagde rechten en controleer het gekozen profiel. Voor een nieuw plan herhaal je stap 2 en 3. De telefoon past het plan op de pols nooit vanzelf aan.
4. Start de sport op je horloge. Bij **FuelPlan gestart** loopt het plan. Controleer de [eerste test](../../docs/POLSTEST.md) voordat je op de meldingen vertrouwt. Pauzeer en hervat ook in FuelPlan. Als een eindsignaal uitblijft, stop je op de pols via **Pauze → Afronden**.
5. Een ontvangen eindsignaal sluit de timer af. Je plan blijft klaar voor de volgende training. De laatste tien resultaten blijven op het horloge onder **Vorige trainingen**. De optionele Android-app is alleen nodig voor de overdracht van resultaten of als alternatief voor de plancode.

De app vraagt [passieve trainingsstatus](https://developer.android.com/reference/androidx/health/services/client/PassiveMonitoringClient) op het horloge. Alleen een nieuwe, actieve training van een andere app met een bekend, passend sporttype en een starttijd van maximaal twee minuten geleden telt. Lopen omvat ook de loopband, fietsen omvat ook hometrainer en mountainbike. Deze koppeling leest geen hartslag, locatie of privémeldingen. De timer verwerkt bij de start de verstreken seconden. Hij stopt bij een passieve status of slaap. Bij herstart van het horloge wordt de luisterfunctie opnieuw geregistreerd en wordt een onderbroken automatische training afgesloten. Een lopende manuele timer houdt voorrang.

Wear OS en de sportapp moeten de [status en het sporttype](https://developer.android.com/reference/androidx/health/services/client/data/UserActivityInfo) delen. De app controleert wat het toestel ondersteunt. Dat garandeert geen tijdige signalen van Samsung Health. Bij een ontbrekende startmelding open je FuelPlan en controleer je eerst de timer. Staat hij stil, start hem dan op het horloge. Gebruik telkens één bron voor seintjes.

## Optionele overdracht via Android

De Android-app kan nu je eet- én drinkritme naar de zelfstandige timer sturen. Samenvallende momenten geven één melding. Je bevestigt eten en drinken apart, kan pauzeren en neemt na afloop je bevestigde innames mee naar Historiek. De overdracht loopt via Google Play-services. Het trainingsschema werkt na ontvangst op het horloge zelf.

De doeltoestellen zijn [Galaxy Watch4 en latere Galaxy Watches met Wear OS](https://developer.samsung.com/galaxy-watch-tizen/notice.html) vanaf API 30. De koppeling vraagt een Android-telefoon vanaf API 26 die aan de vereisten van je horloge voldoet. De testapps horen bij dezelfde build en ondertekening. De oudere Tizen-horloges ondersteunen deze app niet. Fysieke controle blijft nodig.

### Plan overdragen met twee apps

1. Koppel je horloge aan je telefoon en zet bluetooth en automatische tijd aan. Installeer op beide toestellen de bijbehorende testapp uit dezelfde build van versie 0.4.0. Voor deze optie zijn twee installaties nodig.
2. Open FuelPlan in Chrome op Android. Maak op Home je plan van 15 tot 720 hele minuten. Als volwassene kan je voor een training langer dan 75 minuten 30 g om de 30 of 60 minuten kiezen. Drinkmeldingen kan je apart instellen op 15, 20, 30 of 60 minuten. Kies een dorstcheck of je eigen vooraf geteste portie. De app laat voor dit schema maximaal 600 ml per uur toe. Dit is een softwaregrens.
3. Kies **Horloges → Galaxy Watch → Zonder telefoon trainen → Ik heb de twee testapps**. Laat de telefoontimer uit. Op je horloge kies je **Van telefoon**. Laat dat scherm open. Tik binnen 60 seconden in Chrome op **Open FuelPlan op Android**. Controleer het voorstel en kies **Stuur naar mijn horloge**.
4. Ontvangst betekent dat je horloge het voorstel toont. Alleen **Overnemen** op het horloge vervangt je instellingen. Tik binnen 60 seconden of kies **Annuleren**. Een lopende of gepauzeerde sessie blokkeert de overdracht.
5. Kies **Autostart** zoals hierboven, of werk met de manuele timer. Kies daarvoor op het horloge **Ook achtergrond** voor een seintje als het scherm slaapt. Geef toestemming voor meldingen. Zie je **Exacte alarmen toestaan**, dan kan je die speciale toegang inschakelen voor een betere timing. Controleer de status bovenaan vóór je op **Start** tikt.
6. Laat je telefoon pas achter nadat je de instellingen en trillingen op je eigen toestel hebt getest. De browser leest de toestand van het horloge niet uit. Pauzeer en hervat ook in FuelPlan.

### Tijdens en na de training

* **30 g genomen** en **Gedronken** of de getoonde hoeveelheid registreren alleen wat je zelf aantikt. Bij één gecombineerde melding kan je elk onderdeel apart bevestigen. Tik op de achtergrondmelding om de knoppen te zien. Je kan ook overslaan. Een gemist moment wordt nooit als inname geteld of ingehaald.
* **Pauze** bevriest de actieve tijd en sluit openstaande meldingen. **Hervat** neemt het resterende plan over. **Volgende overslaan** slaat één toekomstig moment over. **Seintjes uit** laat de timer lopen.
* De timer stopt bij de geplande duur. Voor een vroegere finish kies je **Pauze → Afronden**. Controleer de totalen en kies **Deel resultaat**. Tik binnen 60 seconden op **Haal resultaat op** in het overdrachtsscherm van de Android-app. Je kan dit scherm opnieuw openen vanuit Chrome. Je hoeft geen nieuw plan te sturen.
* Kies **Kopieer resultaatcode**, plak de code in Chrome bij **Training van je horloge bewaren** en controleer de samenvatting vóór je ze bewaart. De code bevat starttijd, actieve duur, schema en bevestigde hoeveelheden. Het klembord kan op je telefoon zichtbaar zijn. Deel de code alleen waar je deze gegevens wil bewaren. Een tweede import van dezelfde code maakt geen duplicaat.
* **Reset** wist het resultaat op het horloge. Wacht hiermee tot je de training in Historiek ziet. De losse timer heeft geen GPS of hartslagkoppeling. Een FIT- of TCX-activiteit kan je nadien lokaal koppelen.

### Timing en manuele bediening

Je kan ook rechtstreeks op het horloge een timer starten. **Seintjes uit** is standaard en is de stand voor wie jonger is dan 18. Volwassenen met een eigen plan kunnen **Voorgrond** of **Ook achtergrond** kiezen en hun intervallen manueel instellen. Op de pols kan je een dorstcheck om de 30 minuten kiezen. Voor andere drinkritmes neem je de plancode over of stuur je het schema vanuit Chrome.

* Op de [voorgrond](https://developer.android.com/training/wearables/always-on) probeert de app één korte trilling te geven zodra een moment begint. Een verlopen seintje wordt niet opnieuw afgespeeld.
* Op de achtergrond gebruikt de app [lokale Android-alarmen](https://developer.android.com/develop/background-work/services/alarms). Met toestemming gebruikt ze een exact alarm. Bij ontbrekende speciale toegang plant ze een minder precies alarm en toont ze een waarschuwing. Bij geweigerde [meldingen](https://developer.android.com/develop/ui/compose/notifications/notification-permission) blijft alleen de voorgrondstand beschikbaar. Controleer het kanaal **Plancontrole**.
* Batterijbesparing, niet storen, geforceerd afsluiten en het intrekken van toestemmingen kunnen de timing en trillingen beïnvloeden. Controleer de werking op een oefentraining met het scherm uit. Elke bevestiging vervalt na maximaal twee minuten of bij de finish. De voorgrond en achtergrond gebruiken dezelfde teller.
* De timer gebruikt [elapsedRealtime](https://developer.android.com/reference/android/os/SystemClock#elapsedRealtime()). Na een herstart controleer je de laatst bewaarde tijd en hervat je zelf. Tijd sinds het laatste bewaarmoment kan ontbreken.

### Technische koppeling

De [Chrome-intent](https://developer.chrome.com/docs/android/intents) richt zich op pakket `be.fuelplan.watch`. Alleen duur, eetinterval, drinkinterval en volume worden aangeboden. Elke website kan zo'n link aanbieden. Controleer daarom het voorstel. Bij een te oude app of een ontbrekende koppeling blijf je bij de telefoontimer.

De Android-app zoekt [één nabije installatie](https://developer.android.com/training/wearables/data/discover-devices) via de [Wear OS Data Layer](https://developer.android.com/training/wearables/data/overview). `fuelplan_timer_v2` identificeert de nieuwe ontvanger. De oudere v1-link met uitsluitend duur en eetritme blijft leesbaar. [MessageClient.sendRequest](https://developers.google.com/android/reference/com/google/android/gms/wearable/MessageClient) stuurt een kort verzoek naar `/fuelplan/timer/v1`. Het horloge weigert berichten ouder dan 15 seconden of meer dan vijf seconden in de toekomst. Verzoeken starten nooit de timer. De telefoon wacht maximaal 15 seconden op antwoord.

De terugweg via `/fuelplan/timer/v1/result` is alleen beschikbaar terwijl het scherm **Deel resultaat** open is na afronding. De browser controleert grenzen en de bevestigde porties vóór de lokale import. Beschouw een geplakte tekstcode als handmatig ingevoerde gegevens. Er is geen achtergrondwachtrij, live synchronisatie, serveropslag of automatische Samsung Health-import.

## Bouwen en testen

Gebruik JDK 17, Android SDK 35 en Gradle 8.11.1. Dit project bevat geen wrapper. Zie [AGP 8.9](https://developer.android.com/build/releases/agp-8-9-0-release-notes) en [de Wear OS-manifestvereisten](https://developer.android.com/training/wearables/packaging).

```sh
gradle :assembleDebug :phone:assembleDebug :testDebugUnitTest :phone:testDebugUnitTest :lintDebug :phone:lintDebug
adb devices
adb -s "$WATCH_SERIAL" install -r build/outputs/apk/debug/*-debug.apk
adb -s "$PHONE_SERIAL" install -r phone/build/outputs/apk/debug/*-debug.apk
```

Gebruik de serienummers uit `adb devices`. In **FuelPlan CI** kun je ook de archieven **FuelPlan-Galaxy-Watch-debug** en **FuelPlan-Android-phone-debug** uit dezelfde geslaagde run downloaden. De testbestanden blijven zeven dagen beschikbaar. Een andere ondertekening kan een update blokkeren. Verwijderen wist lokale gegevens.

```sh
mkdir -p build/check
javac -d build/check src/main/java/be/fuelplan/watch/Plan.java shared/be/fuelplan/watch/Transfer.java tests/PlanTest.java tests/TransferTest.java
java -cp build/check be.fuelplan.watch.PlanTest
java -cp build/check be.fuelplan.watch.TransferTest
```

Controleer op een gekoppeld testpaar ook een sessie van 95 minuten met eten om de 30 en drinken om de 20 minuten. Verwacht één gecombineerd seintje op minuut 60. Test weigeren, verlopen, pauzeren, het scherm vergrendelen, heropenen, tweemaal aanraken, vroeg afronden en tweemaal dezelfde resultaatcode importeren. Controleer de kleine ronde schermmaat, grote letters en TalkBack.
