# FuelPlan voor Galaxy Watch

Deze zelfstandige Wear OS-app is bedoeld voor Galaxy Watch4 en latere Galaxy Watches met Wear OS vanaf API 30. Watch3 en oudere Tizen-toestellen vallen buiten dit project. [Samsung beschrijft de overstap vanaf Watch4](https://developer.samsung.com/galaxy-watch-tizen/notice.html). De doeltoestellen zijn nog niet fysiek getest.

## Gebruik

1. Neem je eigen geteste plan manueel over van je telefoon. Scrol vóór de start naar de instellingen. Kies 15 tot 720 minuten in stappen van 15 minuten. Kies voor een portie van 30 g koolhydraten een interval van 30 tot 120 minuten in stappen van 5 minuten. Standaard staan er 120 en 60 minuten. Kies een ander hulpmiddel als je plan hiervan afwijkt.
2. Controleer het overzicht bovenaan en tik op **Start**. Je ziet de verstreken tijd en de tijd tot het volgende seintje. Een seintje vraagt om je plan te controleren. Het registreert geen inname. Tot en met 75 minuten zijn er geen seintjes. Bij 120 minuten met interval 60 krijg je enkel op minuut 60 een seintje.
3. Tik op **Pauze** en dan **Hervat** of scrol naar **Reset**. Na de eindtijd kan je de timer ook resetten. Je instellingen blijven bewaard.

**Alleen op de voorgrond.** Het scherm blijft niet automatisch aan. Bij een actief scherm en geopende app verschijnt een visuele melding met een korte trilling als je toestelinstellingen die toelaten. Reken niet op seintjes met slapend scherm of in een andere app. De timer telt intussen verder. Na 15 seconden vervalt een gemist seintje. Haal gemiste porties niet automatisch in. Gebruik één herinneringskanaal om dubbele meldingen van telefoon en horloge te vermijden. [Android legt de beperkingen van de slaapstand uit](https://developer.android.com/training/wearables/always-on).

Het horloge heeft geen telefoonverbinding, netwerk, sensoren of bijzondere machtigingen nodig. Er is geen synchronisatie, import of overdracht naar de telefoongeschiedenis. De app bewaart enkel lokale timergegevens. Bij heropening op dezelfde systeemstart loopt een actieve timer door via [elapsedRealtime](https://developer.android.com/reference/android/os/SystemClock#elapsedRealtime()). Na een herstart of bij een onbekende [opstartteller](https://developer.android.com/reference/android/provider/Settings.Global#BOOT_COUNT) controleer je de laatst bewaarde tijd en hervat je zelf. Tijd sinds het laatste bewaarmoment kan ontbreken.

## Bouwen en testen

Open deze map als apart Android-project. Gebruik JDK 17, Android SDK 35 en een lokale Gradle 8.11.1. Dit project bevat geen wrapper. Zie [AGP 8.9](https://developer.android.com/build/releases/agp-8-9-0-release-notes) en [de Wear OS-manifestvereisten](https://developer.android.com/training/wearables/packaging).

```sh
gradle assembleDebug lintDebug
adb install -r build/outputs/apk/debug/*-debug.apk
```

Controleer de APK-naam in `build/outputs/apk/debug/` of gebruik **Run** in Android Studio met een Wear OS-emulator. Open FuelPlan vanuit de applijst. Test de kleine ronde schermmaat, grote letters en TalkBack. Test in vliegtuigstand met duur 90 en interval 30. Verwacht seintjes op minuut 30 en 60, geen op 90. Controleer ook pauze, andere app openen, heropening na meer dan 15 seconden voorbij een seintje, herstart en reset.

De timerlogica draait ook los van Android met een JDK.

```sh
mkdir -p build/check
javac -d build/check src/main/java/be/fuelplan/watch/Plan.java tests/PlanTest.java
java -cp build/check be.fuelplan.watch.PlanTest
```

De Java-test controleert 912 combinaties en grensgevallen. GitHub Actions voert die test, een Android-debugbuild en lint uit. Open een geslaagde run van **FuelPlan CI** en download bij **Artifacts** het archief **FuelPlan-Galaxy-Watch-debug**. De test-APK blijft zeven dagen beschikbaar. Die APK is voor handmatige tests. Bij opeenvolgende builds kan de debughandtekening verschillen. Schermgedrag, hervatting en trillingen vragen nog verificatie op een emulator of toestel.
