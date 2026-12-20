# FuelPlan Solo voor Garmin

**Solo** neemt zelf je loop- of fietsactiviteit op. Je kan op de pols je inname noteren en corrigeren. Wil je de gebruikelijke Garmin-sportpagina's, een gps-route of een andere workout volgen? Kies dan het [FuelPlan-gegevensveld](../README.md) in je gewone activiteit. Gebruik één route tegelijk en laat de telefoontimer en andere voedingsmeldingen uit.

## Installeren en testen

1. [Download het bestand voor je exacte model](../README.md#het-gegevensveld-installeren). De **Forerunner 255**, **265** en **965** gebruiken respectievelijk `FuelPlanSolo-fr255.prg`, `FuelPlanSolo-fr265.prg` en `FuelPlanSolo-fr965.prg`. Deze testversies zijn geen Store-installaties. Gebruik het bestand niet voor een andere uitvoering zoals een S- of Music-variant.
2. Sluit de Garmin via een datakabel aan op een computer. [Kopieer één PRG naar GARMIN/APPS](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) en koppel veilig los. Open **FuelPlan Solo** via de activiteitenlijst.
3. Kies met **UP/DOWN** en bevestig met **START**. Ga naar **Plancode → Lopen** of **Fietsen**. Vul eerst `1` in, controleer de twee regels en kies **Bewaren**. Ga met **BACK** terug. Kies diezelfde sport en druk op **START** bij de polstest. Na één actieve minuut verwacht je een testsignaal. Na twee minuten stopt het plan.
4. Druk op **START** om te pauzeren. Kies **Verwijderen → Verwijder**. De proef kan je niet als echte training bewaren. Neem nu je echte plancode over. Code `0` schakelt een sport uit. Bij een nieuwe installatie staan beide sporten uit.

## Je plan en training

- Maak vooraf je plan in FuelPlan. Ga naar **Horloges → Garmin → Zonder telefoon trainen**. Kies je sport. Neem de plancode over zoals bij de proef. Controleer vóór vertrek je sport, duur, intervallen en plancode.
- Bij een ontvangen Android-voorstel kies je op het horloge **Plancode → Van telefoon**. Controleer het voorstel en kies zelf **Bewaren**. Het verloopt na tien minuten. Alleen de bewaarde code geldt. Gebruik de handmatige invoer als de overdracht ontbreekt. Solo en het gegevensveld hebben elk eigen instellingen.
- Kies in Solo **Lopen** of **Fietsen**. Druk bij het gecontroleerde plan op **START**. De app gebruikt de [actieve tijd van de Garmin-opname](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity/Info.html#timerTime-var). Je telefoon kan thuisblijven. Houd Solo op de voorgrond, want [Garmin beperkt onder meer trillingen bij inactiviteit](https://developer.garmin.com/connect-iq/articles/core-topics/Application_and_System_Modules.html). Gebruik **UP/DOWN** voor de actieve tijd en de genoteerde totalen.
- **BACK** opent de innamekeuze. Kies met **UP/DOWN** wat je werkelijk nam en druk op **START**. Je kan bij een eetplan 15 of 30 g noteren. Bij een drinkplan bevestig je de vooraf gekozen hoeveelheid of, zonder hoeveelheid, alleen een drinkmoment. Met **BACK** verlaat je de keuze zonder iets toe te voegen. Open opnieuw en kies **Ongedaan maken** om de laatste invoer terug te draaien. Drink op dorst en haal gemiste porties niet in.
- Een gecombineerd seintje verschijnt één keer. De bevestigde actie verdwijnt uit het voorstel voor die minuut. Een melding telt nooit vanzelf als inname. Het plan eindigt zonder extra portie. De opname loopt door tot je stopt.
- **START** op de trainingspagina pauzeert. Kies **Hervatten**, **Opslaan** of **Verwijderen**. Bij een opslagfout blijft de opname beschikbaar voor een nieuwe poging. Controleer het resultaat voordat je Solo verlaat. Bij gedwongen afsluiting probeert de app een echte opname te bewaren. Na een crash of lege batterij is herstel niet gegarandeerd.

## Naar Historiek

Importeer de **opgenomen activiteit** als origineel FIT-bestand in FuelPlan. De [Garmin-opname](https://developer.garmin.com/connect-iq/api-docs/Toybox/ActivityRecording/Session.html) bevat vijf [extra sessievelden](https://developer.garmin.com/connect-iq/api-docs/Toybox/FitContributor/Field.html). In volgorde 0–4 zijn dat de plancode, het aantal getoonde signalen, de bevestigde gram koolhydraten, het bekende volume in ml en het aantal drinkmomenten. Nul ml bij een dorstcheck betekent dat de hoeveelheid onbekend is. De app bewaart maximaal 192 handmatige invoeren per activiteit. Je krijgt geen automatische uploads naar FuelPlan. Solo vraagt zelf geen gps of live hartslag op. De Garmin-registratie kan wel metingen van je toestel bevatten.

## Voor ontwikkelaars

Gebruik de [officiële SDK en toestelprofielen](https://developer.garmin.com/connect-iq/connect-iq-basics/getting-started/), zet de SDK-map `bin` op PATH en stel GARMIN_KEY in op je eigen DER-sleutel buiten de repo. Voer de opdrachten uit in `watches/garmin/standalone`.

```sh
python3 verify.py check
python3 verify.py build
connectiq
# In een tweede terminal met dezelfde SDK en sleutel
python3 verify.py test
python3 simulator/run.py --device fr265
```

De extra proef stuurt de echte appknoppen in een tijdelijke simulatorbuild, inclusief pauze, hervatten, inname, correctie en opslaan. Ze gebruikt alleen een fictieve plancode. Controleer de nieuwe FIT uit de simulator in de dashboardimport. Je verwacht voor de vijf velden achtereenvolgens `12022239, 0, 15, 150, 1`. Alleen de bestanden uit `bin/FuelPlanSolo-fr*.prg` zonder `-test` zijn voor fysieke installatie. De simulatorproef hoort buiten de distributie. Controleer afzonderlijk op elk fysiek toestel de leesbaarheid, trilling, toetsbediening, Android-overdracht en bewaarde FIT.
