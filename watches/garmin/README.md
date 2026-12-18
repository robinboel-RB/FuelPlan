# FuelPlan voor Garmin

Dit is de broncode van een [Connect IQ-gegevensveld](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/SimpleDataField.html).
De [doelmodellen](https://developer.garmin.com/connect-iq/compatible-devices/) zijn de Forerunner 255 (`fr255`), 265 (`fr265`) en 965 (`fr965`). De manifestlijst geldt alleen voor deze drie modellen. Compilatie, simulator en echte horloges moeten nog worden gecontroleerd. Er is geen winkelversie.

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
3. Optioneel via de terminal met de SDK-map `bin` op PATH en `GARMIN_KEY` als pad naar je eigen DER-sleutel, vanuit deze map per toestel met de juiste toestelcode.

```sh
mkdir -p bin
monkeyc -f monkey.jungle -d fr255 -y "$GARMIN_KEY" -o bin/FuelPlan.prg
connectiq
monkeydo bin/FuelPlan.prg fr255
```

4. Voor een lokale horlogetest kunnen mobiele instellingen bij een handmatige installatie ontbreken. Vul dan vóór het bouwen in `resources/resources.xml` de standaardwaarden van `DurationMin` en `IntervalMin` in voor de gewenste test, bijvoorbeeld 120 en 40. Gebruik een nieuwe installatie zonder eerder bewaarde waarden. Laat persoonlijke instellingen buiten versiebeheer.
5. Kies [Monkey C → Build for Device](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) voor het juiste model. Kopieer de bijbehorende PRG naar `GARMIN/APPS`, ontkoppel veilig en voeg FuelPlan als Connect IQ-gegevensveld toe aan een gegevensscherm van je sportprofiel. Controleer de aftelling vóór vertrek.
