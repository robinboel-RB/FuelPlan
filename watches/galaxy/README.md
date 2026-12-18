# FuelPlan voor Galaxy Watch

Deze zelfstandige Wear OS-app is bedoeld voor Galaxy Watch4 en latere Galaxy Watches met Wear OS vanaf API 30. Watch3 en oudere Tizen-toestellen vallen buiten dit project. [Samsung beschrijft de overstap vanaf Watch4](https://developer.samsung.com/galaxy-watch-tizen/notice.html). De doeltoestellen zijn nog niet fysiek getest.

## Gebruik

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

Geen sensoren, netwerk of gekoppelde telefoon nodig. De app synchroniseert niet met de telefoongeschiedenis. Enkel lokale timergegevens blijven bewaard. Bij heropening op dezelfde systeemstart loopt een actieve timer door via [elapsedRealtime](https://developer.android.com/reference/android/os/SystemClock#elapsedRealtime()). Na een herstart of bij een onbekende [opstartteller](https://developer.android.com/reference/android/provider/Settings.Global#BOOT_COUNT) controleer je de laatst bewaarde tijd en hervat je zelf. Tijd sinds het laatste bewaarmoment kan ontbreken.

## Bouwen en testen

Open deze map als apart Android-project. Gebruik JDK 17, Android SDK 35 en een lokale Gradle 8.11.1. Dit project bevat geen wrapper. Zie [AGP 8.9](https://developer.android.com/build/releases/agp-8-9-0-release-notes) en [de Wear OS-manifestvereisten](https://developer.android.com/training/wearables/packaging).

```sh
gradle assembleDebug lintDebug
adb install -r build/outputs/apk/debug/*-debug.apk
```

Controleer de APK-naam in `build/outputs/apk/debug/` of gebruik **Run** in Android Studio met een Wear OS-emulator. Open FuelPlan vanuit de applijst. Test de kleine ronde schermmaat, grote letters en TalkBack. Test in vliegtuigstand met duur 90 en interval 30.

- Controleer de standaardstand zonder seintjes. Test daarna op de voorgrond met seintjes op minuut 30 en 60, geen op 90.
- Weiger meldingen op API 33 of hoger en controleer de terugval. Geef daarna toestemming, kies opnieuw de achtergrondstand en open een andere app. Controleer dat per interval hoogstens één seintje verschijnt. Open de melding en controleer dat de timer doorloopt zonder tweede seintje.
- Test ook overslaan, pauzeren vlak voor een interval, hervatten, uitzetten tijdens de sessie, herstart en reset. Controleer dat er na afloop geen melding bijkomt.

De timerlogica draait ook los van Android met een JDK.

```sh
mkdir -p build/check
javac -d build/check src/main/java/be/fuelplan/watch/Plan.java tests/PlanTest.java
java -cp build/check be.fuelplan.watch.PlanTest
```

De Java-test controleert 912 combinaties en grensgevallen. GitHub Actions voert die test, een Android-debugbuild en lint uit. Open een geslaagde run van **FuelPlan CI** en download bij **Artifacts** het archief **FuelPlan-Galaxy-Watch-debug**. De test-APK blijft zeven dagen beschikbaar. Die APK is voor handmatige tests. Bij opeenvolgende builds kan de debughandtekening verschillen. Schermgedrag, hervatting en trillingen vragen nog verificatie op een emulator of toestel.
