# FuelPlan voor Garmin

Kies één bron voor je meldingen. Voor de telefoongids en de polstest ga je naar **Horloges → Garmin**. Voor een zelfstandige training zijn er twee mogelijkheden.

## FIT via USB

Deze route gebruikt de [ingebouwde trainingsspeler](https://developer.garmin.com/fit/articles/file-types/workout.html). Controleer eerst of je toestel gestructureerde trainingen voor jouw sport en overdracht via USB ondersteunt. Het Connect IQ-veld is hier overbodig.

1. Stel op Home de duur en de eet- en drinkmomenten in. Ga naar **Horloges → Garmin → Zonder telefoon trainen**. Kies Lopen of Fietsen. De sportkeuze bepaalt het Garmin-profiel voor dit tijdschema.
2. Probeer eerst **Eerst een test van 2 minuten**. Download het testbestand, kopieer het via een computer naar `GARMIN/NewFiles` en koppel je Garmin veilig los. Open **FuelPlan TEST** bij de trainingen in het gekozen sportprofiel. Controleer de stapwisseling na één minuut en gooi de testactiviteit weg.
3. Download de echte training en kopieer die op dezelfde manier. Controleer **FuelPlan 120m** voor een plan van twee uur. Kijk de stapnamen na als je al een training met dezelfde duur had.
4. Start en pauzeer op de Garmin. Laat de telefoontimer en andere herinneringen uit. Stapnamen, trilling en maximale duur verschillen per toestel. Als je een andere gestructureerde training volgt, kan je de FuelPlan-workout niet tegelijk starten.
5. Importeer na afloop de **opgenomen activiteit** in Historiek. Het gedownloade plan is geen resultaat. Een seintje registreert nooit automatisch een inname.

Een trainingsplan van 120 minuten met eten om de 60 minuten en een dorstcheck om de 20 minuten geeft vijf seintjes. Op minuut 60 komen beide samen. Op minuut 120 krijg je geen innamevoorstel. Een hoeveelheid met een vraagteken is je eigen gekozen hoeveelheid bij dorst. Haal een gemiste portie niet in.

De export ondersteunt 1 tot 1.440 hele minuten. Boven [50 stappen](https://support.garmin.com/nl-NL/?faq=wZ52AaLbLG2GC1Lxu2l4k7) gebruikt het bestand herhaalblokken voor volledige uren. De eerste stap en de laatste onvolledige periode blijven apart. De FIT bevat alleen de workout, zonder profiel of meetgegevens. Er is geen automatische overdracht naar Garmin Connect.

Ontbreekt je workout? Controleer de datakabel en de [vrije workoutplaatsen](https://support.garmin.com/en-US/?faq=aEyhNQKOCFAytMFnCvdAM7). [MTP-toestellen](https://support.garmin.com/en-US/?faq=Ht3ZP52Kju075uKvqTqu99) verschijnen op een Mac soms niet als schijf. Probeer dan Windows.

## Connect IQ voor ontwikkelaars en testers

Dit [gegevensveld](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/SimpleDataField.html) is broncode voor de Forerunner 255, 265 en 965. Er is geen winkelversie. Compilatie, simulator en de drie fysieke toestellen moeten nog gecontroleerd worden. Het veld werkt naast een normale activiteit, ook zonder internet.

1. Voeg het veld na installatie toe aan een gegevensscherm van je sportprofiel. Schakel in de activiteitsinstellingen onder **Meldingen → Connect IQ → FuelPlan** de [schermmeldingen](https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Data_Fields.html) in. Garmin schakelt ze standaard uit.
2. Voer bij **Plancode** in de veldinstellingen eerst `1` in. Start een testactiviteit. Na één actieve minuut moet **TEST** verschijnen, ook op een ander gegevensscherm. Controleer ook de [trilling](https://developer.garmin.com/connect-iq/api-docs/Toybox/Attention.html#vibrate-instance_function). Na twee minuten verschijnt **Einde**. Stop de test en verwijder ze.
3. Open in FuelPlan **Horloges → Garmin → Zonder telefoon trainen → Ik heb het FuelPlan-veld voor Connect IQ**. Neem de plancode over. De code vervangt de losse instellingen voor duur en interval van het oude veld. Controleer de code vóór elke training. Vul `0` in om het veld uit te schakelen.
4. Start de activiteit. Het veld gebruikt de [actieve tijd](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity/Info.html#timerTime-var). Bij stoppen en Auto Pause wacht het. Eén geplande minuut geeft één melding, ook na hervatten. Het veld blijft die hele actieve minuut het voorstel tonen. **Klaar** betekent dat de laatste melding voorbij is, **Code?** wijst op een ongeldige invoer. Controleer bij ontbrekende meldingen het gegevensveld zelf.

Testvoorbeeld voor 120 minuten met eten om de 60 minuten en 150 ml bij dorst om de 20 minuten is `12022239`. De twee laatste cijfers controleren op invoerfouten. De code bevat enkel duur, intervallen en portie. Er is geen accountkoppeling. Een [Garmin-veldwaarschuwing](https://developer.garmin.com/connect-iq/articles/core-topics/Native_Controls.html) accepteert geen invoer. Registreer je werkelijke inname apart.

## Bouwen en testen

1. Installeer de [Connect IQ SDK en de Monkey C-extensie](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/). Installeer via SDK Manager de profielen `fr255`, `fr265` en `fr965`. Maak een eigen ontwikkelaarssleutel buiten de repo. Voeg de SDK-map `bin` toe aan PATH en stel GARMIN_KEY in op het pad van de DER-sleutel.
2. Voer de controles vanuit deze map uit. Alleen `check` werkt zonder Garmin SDK en valideert de XML, verwijzingen en [doelmodellen](https://developer.garmin.com/connect-iq/compatible-devices/). De overige stappen bouwen de software en draaien de tests voor elk profiel.

```sh
python3 verify.py check
python3 verify.py build
connectiq
# In een tweede terminal zodra de simulator draait
python3 verify.py test
monkeydo bin/FuelPlan-fr255.prg fr255
```

3. Test in de simulator de App Settings Editor, de leesbaarheid in een klein schermvak, pauze vlak voor en na een signaal, de eindtijd en een volgende training. Vergelijk met de webtests in `core/app/tests/unit/garminWorkout.test.ts` en `core/app/tests/e2e/garmin-workout.spec.ts`.
4. Voor een handmatige installatie kopieer je de juiste PRG naar `GARMIN/APPS`. Bij sideloading kunnen mobiele instellingen ontbreken. Zet dan in een lokale kopie van `resources/resources.xml` vóór het bouwen de standaardwaarde van `PlanCode` op de gewenste testcode en gebruik een schone installatie. Deel geen sleutels.
