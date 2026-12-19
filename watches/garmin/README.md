# FuelPlan voor Garmin

## Starten vanaf je pols

Stel vooraf in [FuelPlan](https://app-phi-flame-83.vercel.app/) de duur, eetmeldingen en eventuele drinkmomenten in. Kies daarna één methode. De drie opties hieronder lopen zonder de livecoach op je telefoon. Laat die uit om dubbele meldingen te vermijden.

| Je wil | Wat doe je vooraf? | Wat doe je op de Garmin bij vertrek? |
| --- | --- | --- |
| Een wisselend ritme zonder computer instellen | Neem de blokken over in Garmin Connect en synchroniseer je horloge. | Kies de opgeslagen training en start de timer. |
| Een eerder gemaakt plan volgen, ook bij verschillende intervallen | Zet de FIT-training op je horloge via USB. | Kies de FuelPlan-workout in je sportprofiel en start de activiteitentimer. |
| Eén vast ritme gebruiken bij elke gewone activiteit | Stel één terugkerende Garmin-waarschuwing in. | Start je gewone activiteit in dat profiel. |
| Je eigen meldingen bij een gewone loop- of fietsactiviteit, ook tijdens een andere workout | Laat de testversie van het Connect IQ-gegevensveld bouwen, installeer ze en stel je sportprofiel in. Er is nog geen winkelversie. | Start je gewone activiteit. Het veld volgt de Garmin-timer. |

Je hoeft bij vertrek niets op je telefoon te starten. Een planwijziging in de webapp moet je vooraf opnieuw overnemen op het horloge. Een trilling of een getoond voorstel registreert geen inname. Haal gemiste porties niet in.

## Eén terugkerende Garmin-waarschuwing

Geschikt als elk moment dezelfde betekenis en hetzelfde interval heeft. Open het sportprofiel en ga in de activiteitsinstellingen naar **Waarschuwingen**. Voeg een [terugkerende waarschuwing](https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/NL-NL/GUID-E9B4413D-28EB-4054-8622-5CCD3F4571D2.html) toe van het type **Tijd** of **Aangepast** als het beschikbaar is. Neem het interval uit je plan over. Test het in dezelfde activiteit. Controleer het opnieuw bij kortere trainingen.

Deze Garmin-functie herhaalt het signaal zolang je activiteit loopt en kent je geplande eindtijd niet. Je kan ook een melding op de finish krijgen. Gebruik de FIT-training of het gegevensveld als het soort melding verandert, of wanneer je geen seintje op de finish wil.

## Een training overnemen zonder computer

1. Maak het plan in de Android-app. Kies **Horloges → Garmin → Op horloge**. Bij een wisselend ritme zie je de duur van elk blok. In de webapp krijg je dezelfde tijden via **Zonder telefoon trainen → Garmin → Volgende stap**.
2. Kies in Garmin Connect **Meer → Training en planning → Trainingen** en maak een training voor de juiste sport. Stel de weergegeven blokduren in. Laat extra rust, opwarming en coolingdown weg zodat de overgang telkens op het geplande moment valt. Neem ook het laatste blok tot aan de finish over.
3. Bewaar de training, kies **Verzend naar toestel** en synchroniseer. Controleer de totale tijd en de eerste stap op je horloge. Beschikbare sporten, stappen en meldingen kunnen verschillen tussen modellen.
4. Kies bij je sport de opgeslagen training en start de timer. Een blokwissel is de herinnering. De porties in FuelPlan verschijnen bij een handmatig aangemaakte training niet vanzelf op je horloge. Combineer de training niet met een tweede alarm.

## FIT via USB

Deze route gebruikt de [ingebouwde trainingsspeler](https://developer.garmin.com/fit/articles/file-types/workout.html). Controleer eerst of je toestel gestructureerde trainingen voor jouw sport en overdracht via USB ondersteunt. Het Connect IQ-veld is hier overbodig.

1. Stel op Home de duur en de eet- en drinkmomenten in. Ga naar **Horloges → Garmin → Zonder telefoon trainen**. Kies Lopen of Fietsen. De sportkeuze bepaalt het Garmin-profiel voor dit tijdschema.
2. Probeer eerst **Eerst een test van 2 minuten**. Download het testbestand, kopieer het via een computer naar `GARMIN/NewFiles` en koppel je Garmin veilig los. Open **FuelPlan TEST** bij de trainingen in het gekozen sportprofiel. Controleer de stapwisseling na één minuut en gooi de testactiviteit weg.
3. Download de echte training en kopieer die op dezelfde manier. Controleer **FuelPlan 120m** voor een plan van twee uur. Kijk de stapnamen na als je al een training met dezelfde duur had.
4. Op een [Forerunner 255](https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/NL-NL/GUID-71017882-35BA-457C-9F94-E4BE2C882E48.html) kies je **START → sport → UP → Training → Workouts → FuelPlan → START → Start workout**. Druk op **START** om de tijd te laten lopen. Pauzeer op de Garmin. Laat de telefoontimer en andere herinneringen uit. Stapnamen, trilling en maximale duur verschillen per toestel. Als je een andere gestructureerde training volgt, kan je de FuelPlan-workout niet tegelijk starten.
5. Importeer na afloop de **opgenomen activiteit** in Historiek. Het gedownloade plan is geen resultaat. Een seintje registreert nooit automatisch een inname.

Een trainingsplan van 120 minuten met eten om de 60 minuten en een dorstcheck om de 20 minuten geeft vijf seintjes. Op minuut 60 komen beide samen. Op minuut 120 krijg je geen innamevoorstel. Een hoeveelheid met een vraagteken is je eigen gekozen hoeveelheid bij dorst. Haal een gemiste portie niet in.

De export ondersteunt 1 tot 1.440 hele minuten. Boven [50 stappen](https://support.garmin.com/nl-NL/?faq=wZ52AaLbLG2GC1Lxu2l4k7) gebruikt het bestand herhaalblokken voor volledige uren. De eerste stap en de laatste onvolledige periode blijven apart. De FIT bevat alleen de workout, zonder profiel of meetgegevens. De gewone startknop laadt dit bestand niet vanzelf. Er is geen automatische overdracht naar Garmin Connect.

Ontbreekt je workout? Controleer de datakabel en de [vrije workoutplaatsen](https://support.garmin.com/en-US/?faq=aEyhNQKOCFAytMFnCvdAM7). [MTP-toestellen](https://support.garmin.com/en-US/?faq=Ht3ZP52Kju075uKvqTqu99) verschijnen op een Mac soms niet als schijf. Probeer dan Windows.

## Connect IQ voor ontwikkelaars en testers

Dit [gegevensveld](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/DataField.html) is broncode voor de Forerunner 255, 265 en 965. Er is geen winkelversie. Compilatie, simulator en de drie fysieke toestellen moeten nog gecontroleerd worden. Het veld werkt naast een normale activiteit, ook zonder internet.

### Kies het scherm

Geef FuelPlan een eigen gegevensscherm met één groot veld. De klok telt af naar het volgende seintje. De rechte tijdlijn loopt van links naar rechts. De markeringen boven de lijn tonen wanneer je eet en die eronder wanneer je je dorst checkt. Onder de lijn zie je de actieve minuten en de geplande duur.

Staan twee markeringen recht boven elkaar? Dan krijg je één gecombineerd seintje. Je ziet **30 g** en daaronder je drinkportie **bij dorst**. Een vraagteken bij een hoeveelheid geeft aan dat je die alleen overweegt bij dorst.

Gebruik je tegelijk tempo of hartslag? Zet FuelPlan dan in een [kleiner schermvak](https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Data_Fields.html). Het veld volgt de lichte of donkere Garmin-achtergrond. Waar de ronde rand ruimte wegneemt, schuift de info naar binnen. In het kleinste vak kan het tweede deel van een gecombineerde melding afgekort worden tot een dorstcheck. Schakel de schermmeldingen in voor het volledige voorstel.

### Eenmalig instellen

1. Voeg na installatie **FuelPlan** toe als veld op een [gegevensscherm van je sportprofiel](https://www8.garmin.com/manuals/webhelp/GUID-0221611A-992D-495E-8DED-1DD448F7A066/NL-NL/GUID-638CD68D-11B0-4D9C-B8B7-E28D15EC4566.html). Schakel onder **Waarschuwingen → Connect IQ → FuelPlan** de [schermmeldingen](https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Data_Fields.html) in. Garmin schakelt ze standaard uit. Herhaal voor elke sport die je gebruikt. De menunamen verschillen per model en taal.
2. Voer bij **Plancode lopen** of **Plancode fietsen** eerst `1` in. Start een gewone activiteit en wissel naar een ander scherm. Na één actieve minuut moet **TEST** verschijnen. Controleer ook de [trilling](https://developer.garmin.com/connect-iq/api-docs/Toybox/Attention.html#vibrate-instance_function). Na twee minuten verschijnt **Einde**. Stop de test en verwijder ze.
3. Open in FuelPlan **Horloges → Garmin → Zonder telefoon trainen**. Kies je sport. Neem de plancode bij **Connect IQ** over in de overeenkomstige veldinstelling. Vul `0` in om die sport uit te zetten. Bij een upgrade blijft de eerdere code voor lopen behouden. Fietsen staat standaard uit. Andere sportprofielen geven geen advies. De gekozen code bepaalt de totale geplande duur, ook als je een andere workout volgt.

### Vanaf de volgende training

Druk op **START** op je Garmin, kies je gewone sportactiviteit en start de tijd. Het veld gebruikt het [actieve sportprofiel](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity.html#getProfileInfo-instance_function) en de [actieve tijd in milliseconden](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity/Info.html#timerTime-var). De automatische start opent geen app op de telefoon. Je hoeft het veld niet zichtbaar te houden als de Garmin-waarschuwingen voor FuelPlan zijn ingeschakeld.

* De Garmin-knop **STOP** en Auto Pause onderbreken de meldingen. Hervatten gebruikt dezelfde tijd. Een nieuwe ronde begint het plan niet opnieuw.
* Tijdens een geplande minuut blijft het voorstel op het veld staan. Het schermbericht gaat alleen af als het nog actueel is. Eten en drinken die samenvallen geven één signaal. Bij een onderbreking vóór de eerste weergave kan hetzelfde moment in de resterende actieve minuut verschijnen.
* **Klaar** betekent dat de laatste melding voorbij is. **Einde** is de geplande eindtijd. **Code?** wijst op een ongeldige invoer. **Uit** betekent dat voor deze sport geen actief plan is ingesteld. De Garmin-registratie loopt door tot je ze zelf beëindigt.
* Bewaar of verwijder de activiteit om ze af te sluiten. Het veld volgt de [start-, pauze-, hervat-, stop- en resetgebeurtenissen](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/DataField.html#onTimerStart-instance_function) van de Garmin. Start je later een nieuwe activiteit in hetzelfde profiel, dan begint hetzelfde plan opnieuw.
* Om dubbel trillen na herladen te voorkomen bewaart het veld lokaal de starttijd van de laatste activiteit met een getoonde melding en de minuut van die melding. Dat vereist een beschikbare starttijd en werkende lokale opslag. Controleer bij problemen het gegevensveld zelf.

Testvoorbeeld voor 120 minuten met eten om de 60 minuten en 150 ml bij dorst om de 20 minuten is `12022239`. De twee laatste cijfers controleren op invoerfouten. De code bevat enkel duur, intervallen en portie. Er is geen accountkoppeling. Een [Garmin-veldwaarschuwing](https://developer.garmin.com/connect-iq/articles/core-topics/Native_Controls.html) accepteert geen invoer. Registreer je werkelijke inname apart.

## Bouwen en testen

1. Installeer de [Connect IQ SDK en de Monkey C-extensie](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/). Installeer via SDK Manager de profielen `fr255`, `fr265` en `fr965`. Maak een eigen ontwikkelaarssleutel buiten de repo. Voeg de SDK-map `bin` toe aan PATH en stel GARMIN_KEY in op het pad van de DER-sleutel.
2. Voer de controles vanuit deze map uit. `check` werkt zonder Garmin SDK en valideert de XML, verwijzingen en [doelmodellen](https://developer.garmin.com/connect-iq/compatible-devices/). Met Node.js 20 of hoger controleert deze stap ook een model van de timer en de weergave op basis van de Monkey C-bron. De controles gebruiken geschatte letterafmetingen voor ronde schermen van 260, 416 en 454 pixels. Controleer de echte lettertypes, kleuren, trillingen en schermranden op de Garmin-toestellen. De overige stappen bouwen de software en draaien de tests voor elk profiel.

```sh
python3 verify.py check
python3 verify.py build
connectiq
# In een tweede terminal zodra de simulator draait
python3 verify.py test
monkeydo bin/FuelPlan-fr255.prg fr255
```

3. Test in de simulator de App Settings Editor, een vol scherm en kleine vakken met beide achtergrondkleuren. Controleer met code `12022239` de aftelklok op 19:59, een enkele dorstcheck op minuut 20 en beide acties op minuut 60. Op het grote scherm verwacht je vijf markeringen onder de lijn en één erboven. Na 60 actieve minuten staat de aanwijzer in het midden. Controleer ook een pauze vlak voor en na een signaal, de eindtijd en een volgende training. Vergelijk met de webtests in `core/app/tests/unit/garminWorkout.test.ts` en `core/app/tests/e2e/garmin-workout.spec.ts`.
4. Voor een handmatige installatie kopieer je de juiste PRG naar `GARMIN/APPS`. Bij sideloading kunnen mobiele instellingen ontbreken. Maak dan een persoonlijke build met een standaardcode voor elke sport. Deze opdracht zet alleen de looptest aan en laat de bronbestanden ongemoeid.

```sh
python3 verify.py build --device fr265 --run-code 1 --bike-code 0
```

Gebruik `bin/FuelPlan-fr265-personal.prg` uitsluitend op het gekozen model. Vervang na de proef de testcode door de echte plancode en bouw opnieuw. Controleer de actieve instellingen na een update. Bestaande instellingen kunnen nieuwe standaardwaarden overschrijven. Deel geen ontwikkelaarssleutels of persoonlijke builds.
