# FuelPlan voor Android en Galaxy Watch

Ga voor de gewone installatie op de telefoon naar [Begin op je Android-telefoon](../../README.md). Die route werkt met de meldingsapp van je horloge en vereist geen installatie op het horloge. Het telefoonproject in `phone` omvat ook de timer, het lokale logboek, de merkgebonden test en de offline Garmin-export. De twee APK’s uit dezelfde build zijn enkel samen nodig voor de rechtstreekse overdracht naar de zelfstandige Wear OS-app.

## Zelfstandige Galaxy Watch


Deze zelfstandige Wear OS-app is bedoeld voor Galaxy Watch4 en latere Galaxy Watches met Wear OS vanaf API 30. Watch3 en oudere Tizen-toestellen vallen buiten dit project. [Samsung beschrijft de overstap vanaf Watch4](https://developer.samsung.com/galaxy-watch-tizen/notice.html). De doeltoestellen zijn nog niet fysiek getest.

## Eenmalig doorsturen vanaf de webapp

1. Koppel de Galaxy Watch met Wear OS aan een Android-telefoon (API 26 of hoger, rekening houdend met de vereisten van je horloge). Zet Bluetooth en automatische tijd aan. Beide toestellen hebben Google Play-services nodig voor de overdracht. Installeer de twee testapps uit **dezelfde build** zoals hieronder beschreven.
2. Bereken in Chrome op Android een echt plan en kies bij **Horloges** de Galaxy Watch. Overdracht werkt voor hele minuten van 15 tot 720. Het interval is uit of, bij een duur boven 75 minuten voor een volwassen gebruiker, 30 of 60 minuten per 30 g.
3. Open FuelPlan op het horloge zonder actieve of gepauzeerde training. Kies **Van telefoon**. Hou dat scherm open. Tik binnen 60 seconden in Chrome op **Open FuelPlan op Android**. Controleer de waarden en tik in de Android-app op **Stuur naar mijn horloge**.
4. De Android-app meldt ontvangst zodra het horloge het voorstel toont. Kijk bij een onzekere ontvangst eerst op het horloge. Tik daar binnen 60 seconden op **Overnemen** of **Annuleren**. Alleen overnemen vervangt de instellingen. Een positief interval kiest de voorgrondstand. Controleer de instellingen en tik zelf op **Start**. Kies één meldingsbron en zet andere seintjes uit.
5. Je kan nu zonder telefoon verder. Pauze, hervatten, stoppen, innames en historiek worden niet gedeeld. Ook op de telefoon lopen? Bedien beide timers dan afzonderlijk. De webapp meet geen verbinding. Er is geen Samsung Health-koppeling.

De [Chrome-link](https://developer.chrome.com/docs/android/intents) opent de Android-app met enkel duur en interval. Elke website kan een link aanbieden. Controleer altijd de getoonde waarden. Zonder Android-app blijft de handmatige route beschikbaar. Kies de telefoontimer als de duur buiten de manuele stappen valt. Geen rechtstreeks verkeer tussen browser en Wear OS.

De Android-app zoekt [één nabije, bereikbare installatie](https://developer.android.com/training/wearables/data/discover-devices) met de functie `fuelplan_timer_v1`. De [Wear OS Data Layer](https://developer.android.com/training/wearables/data/overview) vereist op beide toestellen pakket `be.fuelplan.watch` en dezelfde ondertekening. [MessageClient.sendRequest](https://developers.google.com/android/reference/com/google/android/gms/wearable/MessageClient) stuurt één verzoek naar `/fuelplan/timer/v1` met verzendtijd, duur en interval. Geen wachtrij voor offline synchronisatie of automatische herpoging. Een antwoord bevestigt enkel ontvangst. Na 15 seconden eindigt het wachten op de telefoon. Het horloge weigert verzoeken ouder dan 15 seconden of meer dan 5 seconden in de toekomst. Bij verlaten van het ontvangstscherm vervalt het voorstel. Dezelfde of oudere tijdstempel kan binnen dezelfde Activity geen tweede voorstel maken.

## Handmatig gebruik

1. Kies **Seintjes uit** voor een gewone timer. Deze stand staat standaard aan, ook na een reset. Gebruik deze stand als je jonger bent dan 18. Het horloge vraagt je leeftijd niet op. Scrol om de duur in te stellen van 15 tot 720 minuten in stappen van 15 minuten.
2. Volwassenen die een eigen, getest plan willen volgen, kunnen **Voorgrond** of **Ook achtergrond** kiezen. Stel dan een interval in tussen 30 en 120 minuten per 5 minuten. Standaard staan de duur en het interval op 120 en 60 minuten. De app werkt met vaste porties van 30 g koolhydraten. Laat seintjes uit als je plan hiervan afwijkt.
3. Controleer het overzicht bovenaan en tik op **Start**. Je ziet de verstreken tijd en de tijd tot het volgende seintje of de resterende duur. Tot en met 75 minuten zijn er geen seintjes. Bij 120 minuten met interval 60 is enkel minuut 60 gepland.
4. Met **Volgende overslaan** sla je één toekomstig seintje over. Met **Seintjes uit** schakel je alle seintjes voor de rest van de sessie uit. De tijd blijft lopen. Gebruik **Pauze** en **Hervat** om de tijd stil te zetten en verder te gaan. Tijdens de pauze of na afloop kan je **Reset** kiezen. Duur en interval blijven bewaard.

Een seintje vraagt om je plan te controleren. Het registreert geen inname. Haal gemiste porties niet automatisch in. Kies één herinneringskanaal om dubbele meldingen van telefoon en horloge te vermijden.

## Wanneer krijg je een seintje?

* **Voorgrond** toont maximaal 15 seconden een plancontrole en probeert een korte trilling te geven als de app actief is. Het scherm blijft niet automatisch aan. De tijd loopt verder als je een andere app opent of het scherm slaapt. [Wear OS en slaapstand](https://developer.android.com/training/wearables/always-on).
* **Ook achtergrond** plant bij het verlaten van de actieve app één lokale melding voor het eerstvolgende interval. Vanaf API 33 vraagt de app hiervoor [toestemming voor meldingen](https://developer.android.com/develop/ui/compose/notifications/notification-permission). Bij weigering of een geblokkeerd kanaal valt de app bij selectie of heropening terug op de voorgrondstand. Controleer bij problemen de meldingsinstellingen van FuelPlan en het kanaal **Plancontrole**. Het kanaal verschijnt bij de eerste achtergrondmelding. [Meldingen in Wear OS](https://developer.android.com/training/wearables/notifications).
* **De timing is onzeker.** De app gebruikt [AlarmManager.setAndAllowWhileIdle](https://developer.android.com/develop/background-work/services/alarms) zonder speciale toegang voor exacte alarmen. Android kan het alarm sterk vertragen. Batterijbesparing, niet storen en geforceerd afsluiten kunnen seintjes verhinderen. Gebruik deze functie niet als je op een exact tijdstip moet kunnen rekenen.
* Na twee minuten vervalt een achtergrondseintje. De app vraagt Android de melding na de resterende geldigheid te verwijderen. De ontvanger controleert het oorspronkelijke tijdstip en plant alleen het eerstvolgende toekomstige interval. Bij heropening annuleert de app de uitstaande melding en neemt de voorgrondtimer over. Beide gebruiken dezelfde teller zodat een al afgehandeld interval niet opnieuw afgaat.

De zelfstandige timer heeft geen sensoren, netwerk of gekoppelde telefoon nodig. De app synchroniseert niet met de telefoongeschiedenis. Enkel lokale timergegevens blijven bewaard. Bij heropening op dezelfde systeemstart loopt een actieve timer door via [elapsedRealtime](https://developer.android.com/reference/android/os/SystemClock#elapsedRealtime()). Na een herstart of bij een onbekende [opstartteller](https://developer.android.com/reference/android/provider/Settings.Global#BOOT_COUNT) controleer je de laatst bewaarde tijd en hervat je zelf. Tijd sinds het laatste bewaarmoment kan ontbreken.

## Bouwen en testen

Open deze map als apart Android-project. Gebruik JDK 17, Android SDK 35 en een lokale Gradle 8.11.1. Dit project bevat geen wrapper. Zie [AGP 8.9](https://developer.android.com/build/releases/agp-8-9-0-release-notes) en [de Wear OS-manifestvereisten](https://developer.android.com/training/wearables/packaging).

```sh
gradle :assembleDebug :phone:assembleDebug :phone:testDebugUnitTest :lintDebug :phone:lintDebug
adb devices
adb -s "$WATCH_SERIAL" install -r build/outputs/apk/debug/*-debug.apk
adb -s "$PHONE_SERIAL" install -r phone/build/outputs/apk/debug/*-debug.apk
```

Gebruik voor de twee serienummers de waarden uit `adb devices`. Je kan ook in **FuelPlan CI** de archieven **FuelPlan-Galaxy-Watch-debug** en **FuelPlan-Android-phone-debug** uit dezelfde geslaagde run downloaden en uitpakken. De testbestanden blijven zeven dagen beschikbaar. De ondertekening kan tussen runs verschillen. Een update met een andere sleutel werkt niet. Verwijderen wist de lokale timer.

Controleer met een gekoppeld testpaar ook een overdracht van 95 minuten met interval 30, een geweigerde overdracht bij pauze, een tweede verzoek, annuleren en verlopen. Controleer dat de timer pas na Start loopt. Test daarna de handmatige route zonder koppeling.

Controleer de APK-naam in `build/outputs/apk/debug/` of gebruik **Run** in Android Studio met een Wear OS-emulator. Open FuelPlan vanuit de applijst. Test de kleine ronde schermmaat, grote letters en TalkBack. Test in vliegtuigstand met duur 90 en interval 30.

- Controleer de standaardstand zonder seintjes. Test daarna op de voorgrond met seintjes op minuut 30 en 60, geen op 90.
- Weiger meldingen op API 33 of hoger en controleer de terugval. Geef daarna toestemming, kies opnieuw de achtergrondstand en open een andere app. Controleer dat per interval hoogstens één seintje verschijnt. Open de melding en controleer dat de timer doorloopt zonder tweede seintje.
- Test ook overslaan, pauzeren vlak voor een interval, hervatten, uitzetten tijdens de sessie, herstart en reset. Controleer dat er na afloop geen melding bijkomt.

De timerlogica draait ook los van Android met een JDK.

```sh
mkdir -p build/check
javac -d build/check src/main/java/be/fuelplan/watch/Plan.java shared/be/fuelplan/watch/Transfer.java tests/*.java
java -cp build/check be.fuelplan.watch.PlanTest
java -cp build/check be.fuelplan.watch.TransferTest
```

De tests controleren 912 timerschema’s, 4.956 invoercombinaties, foutieve links, wire-format, dubbele berichten en geldigheid. Ze simuleren geen Bluetooth, Android-intents of Google Play-services. Schermgedrag, gekoppelde overdracht, hervatting en trillingen vragen verificatie op een emulator of toestel.

