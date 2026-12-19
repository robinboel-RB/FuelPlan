# FuelPlan voor Garmin

Dit is de broncode van een [Connect IQ-gegevensveld](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/SimpleDataField.html).
De [doelmodellen](https://developer.garmin.com/connect-iq/compatible-devices/) zijn de Forerunner 255 (`fr255`), 265 (`fr265`) en 965 (`fr965`). De manifestlijst geldt alleen voor deze drie modellen. Compilatie, simulator en echte horloges moeten nog worden gecontroleerd. Er is geen winkelversie.

## Een workout gebruiken via USB

Open het tabblad **Horloges** op de telefoon en kies **Garmin**. Download de FIT-looptraining. Zet ze via een computer met USB in `GARMIN/NewFiles` op een Garmin die gestructureerde looptrainingen en overdracht via USB ondersteunt. Ontkoppel veilig. Zoek de workout bij je looptrainingen en controleer de stappen. Deze route gebruikt de [ingebouwde trainingsspeler](https://developer.garmin.com/fit/cookbook/encoding-workout-files/). Je hebt het Connect IQ-veld hiervoor niet nodig. Kies één route tegelijk. Zet meldingen van de telefoontimer uit als de Garmin je herinnert. Start en pauzeer op het horloge. De webapp leest de horlogestatus niet uit.

De export accepteert 1 tot 1.440 hele minuten. Het kortste ondersteunde interval is 30 minuten, dus zelfs de langste training telt hoogstens 48 stappen. [Garmin documenteert een limiet van 50 stappen](https://support.garmin.com/nl-BE/?faq=wZ52AaLbLG2GC1Lxu2l4k7). Controleer voor vertrek of je horloge de verwachte stappen toont, zeker als je al een plan met dezelfde duur had. Bij een ontbrekende workout controleer je de datakabel, [vrije workoutplaatsen](https://support.garmin.com/en-US/?faq=aEyhNQKOCFAytMFnCvdAM7) en het model. [Toestellen met MTP of muziekopslag](https://support.garmin.com/en-US/?faq=Ht3ZP52Kju075uKvqTqu99) verschijnen op een Mac soms niet als schijf. Probeer dan Windows.

De telefoon maakt een [FIT-workout](https://developer.garmin.com/fit/file-types/workout/) met open tempo. Elke nieuwe stap na de start markeert een plancontrole. Bij 90 minuten met interval 60 zijn er twee stappen van 60 en 30 minuten. Zonder porties is er één stap. De stapnaam, trilling, pauzewerking en maximale lengte verschillen per toestel. Je kan geen tweede gestructureerde training tegelijk volgen. De export bevat geen profiel of meetgegevens. Een workout is geen geregistreerde activiteit en kan je niet als resultaat importeren. De SDK-controle en downloadtest bewijzen de bestandsstructuur. Overdracht en weergave op het horloge blijven te testen.

## Plan handmatig overnemen

Gebruik dit veld alleen voor een plan met vaste porties van 30 g koolhydraten op gelijke intervallen, met de eerste portie na één volledig interval. Neem het aantal actieve minuten en de tijd tussen twee porties over van je telefoon. Stel de duur vóór elke training opnieuw in of zet die op 0. De instellingen blijven bewaard.

- Duur 0–1440 minuten, standaard 0 (uit). Tot en met 75 minuten blijft het veld uit.
- Interval 30–120 minuten, standaard 60. Bij een interval dat even lang of langer is dan je training verschijnt er geen portie.
- Voorbeeld bij 120 minuten met interval 40. Het veld telt af naar minuut 40 en 80. Bij 120 verschijnt alleen ‘Einde’. Een ingeplande portie verschijnt gedurende één actieve minuut als ‘30 g’. Een pauze en hervatting binnen die minuut horen bij dezelfde portie.
- ‘Klaar’ betekent dat er geen porties meer gepland zijn. ‘--’ betekent dat de [tijd of timerstatus](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity/Info.html#timerTime-var) ontbreekt. Bij ‘Inst.’ controleer je de ingevoerde waarden.
- Het veld volgt de [activiteitstimer](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity.html#TimerState-module) en wacht bij handmatig stoppen en Auto Pause. Controleer het scherm tijdens het sporten. Er is geen geluid, trilling of inhaalbericht.
- Na het instellen werkt het veld offline, zonder extra machtigingen. Het koppelt niet aan de telefoonapp, importeert geen activiteit en registreert geen inname. Gebruik één herinneringsbron om dubbele signalen te vermijden.

## Bouwen en testen

1. Installeer de [Garmin Connect IQ SDK en de Monkey C-extensie](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/). Installeer met SDK Manager de drie toestelprofielen. Maak een eigen ontwikkelaarssleutel buiten de repo. Open deze map als project in VS Code.
2. Open de [Test Explorer](https://developer.garmin.com/connect-iq/core-topics/unit-testing/), selecteer de drie toestellen via Configure Devices en voer `boundaries` en `inactive` uit. Start daarna het project in de simulator. Stel de waarden via de App Settings Editor in en start de activiteitstimer. Test pauze vlak voor een portie, hervatten, stoppen, herstarten en de geplande eindtijd. Controleer de leesbaarheid ook in een klein schermvak.
3. Voor een herhaalbare controle vanuit deze map gebruik je Python 3, de [officiële SDK](https://developer.garmin.com/connect-iq/connect-iq-basics/getting-started/) met `bin` op PATH en `GARMIN_KEY` als pad naar een eigen DER-sleutel buiten de repo. SDK Manager vraagt een Garmin-login voor toestelprofielen. Start de simulator op een grafische computer en wacht tot die klaar is voor de test. Zonder `--device` doorloopt het script de drie modellen. Een mislukte controle geeft een foutcode.

```sh
python3 verify.py check
python3 verify.py build
connectiq
# In een tweede terminal met dezelfde SDK en GARMIN_KEY
python3 verify.py test
monkeydo bin/FuelPlan-fr255.prg fr255
```

De CI draait alleen `check` voor de XML, verwijzingen en het modeloverzicht. De stappen `build` en `test` vereisen de compiler en de geïnstalleerde profielen. De testversie wordt apart gecompileerd met `--unit-test` en in de simulator gestart met `monkeydo -t`. Deel geen sleutelbestanden.

4. Voor een lokale horlogetest kunnen mobiele instellingen bij een handmatige installatie ontbreken. Vul dan vóór het bouwen in `resources/resources.xml` de standaardwaarden van `DurationMin` en `IntervalMin` in voor de gewenste test, bijvoorbeeld 120 en 40. Gebruik een nieuwe installatie zonder eerder bewaarde waarden. Laat persoonlijke instellingen buiten versiebeheer.
5. Kies [Monkey C → Build for Device](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) voor het juiste model. Kopieer de bijbehorende PRG naar `GARMIN/APPS`, ontkoppel veilig en voeg FuelPlan als Connect IQ-gegevensveld toe aan een gegevensscherm van je sportprofiel. Controleer de aftelling vóór vertrek.
