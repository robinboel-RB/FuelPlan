# FuelPlan Transfer voor Android

Deze optionele testapp stuurt vóór de training één voorstel via Garmin Connect. Ze werkt naast de bestaande Android-app. Je kan de [Garmin-testversies](../README.md) ook zonder deze app gebruiken door een plancode op het horloge in te voeren.

## Een voorstel overzetten

1. Installeer op het horloge het **FuelPlan-veld** of **FuelPlan Solo** voor jouw Forerunner 255, 265 of 965. Installeer de aparte test-APK [FuelPlan Transfer](../../../core/app/public/apps/garmin/FuelPlan-Garmin-Transfer-0.1.0-test.apk) op een Android-telefoon vanaf Android 8. Koppel je horloge in Garmin Connect. Zet bluetooth aan en houd beide toestellen bij elkaar.
2. Open vóór de start de instellingen van het veld of **Plancode** in Solo. Er mag geen activiteit lopen of gepauzeerd zijn.
3. Open de overdrachtslink in FuelPlan via Chrome voor Android. Of open **FuelPlan Transfer** zelf, neem de code uit **Horloges → Garmin** over en kies sport en bestemming. Gebruik een geldig plan uit je eigen profiel met minstens één seintje vóór de finish. De codes `0` en `1` voor uitschakelen en testen voer je lokaal op het horloge in.
4. Controleer het schema. Tik op **Zoek verbonden horloges**, kies het juiste horloge en controleer de bestemming. Tik op **Verstuur naar dit horloge**. Alleen de sport, de plancode en het tijdstip van verzending gaan mee met het protocolnummer. De app start geen timer.
5. **Verstuurd naar Garmin** bevestigt alleen de overdracht volgens de telefoon. Open op je horloge binnen tien minuten **Plancode → Van telefoon**. Controleer sport, duur, ritme en code. Kies **Bewaren** en controleer de opgeslagen code voordat je vertrekt.
6. Start bij het veld je gewone Garmin-activiteit. Start bij Solo de sport binnen **FuelPlan Solo**. Gebruik één bron voor seintjes en laat de telefoontimer uit. Je telefoon kan nu thuisblijven.

Geen antwoord of ontbreekt **Van telefoon**? Controleer de klokken van beide toestellen, de appversie en de opgeslagen code. Garmin Connect kan een handmatig geïnstalleerd programma mogelijk niet herkennen. Open het instellingenmenu opnieuw of voer de code zelf in. Bij twijfel over een eerdere verzending kijk je eerst op het horloge. De telefoon probeert nooit vanzelf opnieuw.

## Ontwikkeling en verificatie

Dit is een zelfstandig Android-project met pakketnaam `be.fuelplan.garmin`. Gebruik JDK 17, Android SDK 35 en Gradle 8.11.1 vanuit deze map. De configuratie haalt de [officiële Mobile SDK](https://github.com/garmin/connectiq-android-sdk) 2.4.0 op uit Maven Central. Raadpleeg ook de [Android-handleiding van Garmin](https://developer.garmin.com/connect-iq/core-topics/mobile-sdk-for-android/) en de [SDK-voorwaarden](https://developer.garmin.com/connect-iq/sdk/).

```sh
gradle testDebugUnitTest assembleDebug
```

De lokale debug-APK staat daarna in `build/outputs/apk/debug/`. Testbuilds kunnen een andere ondertekening hebben. Verwijder bij een conflict alleen de eerdere **FuelPlan Transfer**-testapp. Laat de bestaande FuelPlan-installatie staan.

De [Chrome-link](https://developer.chrome.com/docs/android/intents) opent na een tik uitsluitend het controlescherm. Voorbeeld voor een synthetisch loopschema van twee uur met een gecombineerde melding op minuut 60.

```text
intent://offer/v1?code=12022239&sport=running&target=field#Intent;scheme=fuelplan-garmin;package=be.fuelplan.garmin;end
```

De URL accepteert alleen `running` of `cycling` en `field` of `solo` in deze vaste volgorde. Het doel bepaalt de UUID uit het bijbehorende manifest. De Android-app geeft `["FP1", epochSeconds, sport, code]` aan `ConnectIQ.sendMessage`. De twee getallen zijn 32-bits gehele getallen. Bij het kiezen van een toestel controleert de app de installatie via `getApplicationInfo`. Ze bewaart geen profiel of apparatuurlijst. De [ontvanger op het horloge](../shared/PhonePlans.mc) controleert de tijd, volgorde en geldigheid opnieuw.

De tests controleren 86.400 planningscombinaties, het bericht met de Garmin-serializer en de Android-schermen met Robolectric. Controleer de echte bluetoothverbinding, toestemming, melding en bewaring op een gekoppeld toestel. Test ook verbreken na verzending, een verlopen voorstel, een actief sportprofiel en een gewijzigd schema. Er is geen telefoonbevestiging van **Bewaren** op het horloge.
