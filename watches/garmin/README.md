# FuelPlan voor Garmin

Maak je plan vooraf in FuelPlan. **Kies één route per training.** Laat de telefoontimer en andere voedingsmeldingen uit. Zowel het gegevensveld als Solo gebruiken de actieve tijd van de Garmin en voeren het bewaarde plan zonder telefoon of internet uit.

| Tijdens de training | Kies |
| --- | --- |
| Ik wil mijn gewone Garmin-activiteit, gps, sportpagina's of een bestaande workout blijven gebruiken. | **FuelPlan-gegevensveld**. De Garmin neemt op. Het veld toont voorstellen en telt getoonde schermmeldingen. |
| Ik wil op het horloge zelf inname bevestigen of corrigeren. | **[FuelPlan Solo](standalone/README.md)**. De app start haar eigen [Garmin-opname](https://developer.garmin.com/connect-iq/api-docs/Toybox/ActivityRecording/Session.html). Ze vraagt zelf geen gps of hartslag op. |
| Ik kan geen Connect IQ-toepassing installeren. | Gebruik een van de [ingebouwde Garmin-functies](#één-terugkerende-garmin-waarschuwing) hieronder. |

Garmin houdt de bediening van een normale [sportactiviteit](https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Data_Fields.html) zelf in handen. Een gegevensveld kan wel een schermmelding tonen, maar een druk op een knop tijdens de activiteit bevestigt geen inname. Ook een gemiste melding geldt nooit als inname. Haal gemiste porties niet in.

## Het gegevensveld installeren

De testbestanden voor deze drie **exacte** modellen zijn gebouwd met de Connect IQ SDK 9.3.1. Dit is een installatie via USB. Er is geen Store-versie. Controleer de werking op je eigen horloge vóór een lange training.

| Model | Gegevensveld | Solo | Scherm |
| --- | --- | --- | --- |
| Forerunner 255 | [FuelPlan-fr255.prg](../../core/app/public/apps/garmin/FuelPlan-fr255.prg) | [FuelPlanSolo-fr255.prg](../../core/app/public/apps/garmin/FuelPlanSolo-fr255.prg) | 260 × 260 |
| Forerunner 265 | [FuelPlan-fr265.prg](../../core/app/public/apps/garmin/FuelPlan-fr265.prg) | [FuelPlanSolo-fr265.prg](../../core/app/public/apps/garmin/FuelPlanSolo-fr265.prg) | 416 × 416 |
| Forerunner 965 | [FuelPlan-fr965.prg](../../core/app/public/apps/garmin/FuelPlan-fr965.prg) | [FuelPlanSolo-fr965.prg](../../core/app/public/apps/garmin/FuelPlanSolo-fr965.prg) | 454 × 454 |

Kies op GitHub **Download raw file**. Controleer desgewenst de [SHA-256-controlesommen](../../core/app/public/apps/garmin/SHA256SUMS). De [optionele Android-zender](../../core/app/public/apps/garmin/FuelPlan-Garmin-Transfer-0.1.0-test.apk) installeer je uitsluitend op je telefoon. Volg voor Solo de [afzonderlijke stappen](standalone/README.md).

1. Sluit je Garmin met een datakabel aan op een computer. [Kopieer het juiste PRG-bestand naar `GARMIN/APPS`](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) en koppel veilig los. Gebruik geen bestand voor een ander model, ook niet voor een S- of Music-variant.
2. Open **Lopen** of **Fietsen** op je Garmin. Voeg via de [instellingen van je sportprofiel](https://www8.garmin.com/manuals/webhelp/GUID-0221611A-992D-495E-8DED-1DD448F7A066/NL-NL/GUID-638CD68D-11B0-4D9C-B8B7-E28D15EC4566.html) één gegevensscherm met **Connect IQ → FuelPlan** toe. Geef het veld liefst het hele scherm.
3. Schakel in hetzelfde profiel onder **Waarschuwingen → Connect IQ → FuelPlan** de [schermmeldingen](https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Data_Fields.html) in. De testbuild vraagt de [Garmin-machtiging voor Data Field Alert](https://developer.garmin.com/connect-iq/core-topics/manifest-and-permissions). Garmin schakelt de waarschuwingen standaard uit. Herhaal deze twee instellingen per sport. Menunamen kunnen per model of taal verschillen.
4. Open in de activiteitsinstellingen **Connect IQ → FuelPlan**. Bij **Plancode** kies je **Lopen** of **Fietsen**. Vul eerst `1` in met het Garmin-toetsenbord. Controleer de twee regels, kies **Bewaren** en keer terug met **BACK**. Beide sporten staan bij een nieuwe installatie uit. Met `0` zet je een sport weer uit.
5. Start een gewone activiteit in dezelfde sport, zonder telefoontimer. Blader naar een andere sportpagina. Controleer na één actieve minuut of **TEST** verschijnt en of je een trilling voelt. Na twee minuten toont het veld **Einde**. Stop en verwijder de proefactiviteit. Vervang de testcode door je echte plancode.

## Je plan op het horloge zetten

Stel vooraf in FuelPlan de duur, eetmeldingen en eventuele drinkmomenten in. Ga naar **Horloges → Garmin**. Kies je sport. Het veld en Solo hebben elk hun eigen instellingen.

- **Op de pols**. Open **Plancode → Lopen** of **Fietsen** zoals bij de proef. Voer de cijfers uit FuelPlan in. Controleer sport, duur, intervallen en porties. Blader naar **Bewaren** en bevestig met **START**. **BACK** verwerpt het voorstel. Bij **Code ongeldig** blijft de eerder bewaarde code staan. Controleer altijd de code op het horloge.
- **Met de optionele [Android-overdracht](android/)**. Koppel je horloge eerst met Garmin Connect. Open op je Garmin de instellingen van het veld en houd het op de voorgrond. Kies op Android **Gegevensveld**, controleer het toestel en kies **Verstuur naar dit horloge**. Kies op het horloge **Van telefoon**, controleer het voorstel en kies zelf **Bewaren** binnen tien minuten. Staat de optie er niet? Open de instellingen opnieuw of voer de code met de hand in. Controleer de tijd op beide toestellen. Voor het gegevensveld vereist deze route [Connect IQ 5.0 of hoger](https://developer.garmin.com/connect-iq/api-docs/Toybox/Communications.html). Garmin Connect moet de geïnstalleerde app op het gekoppelde toestel herkennen. Een melding op Android bewijst geen ontvangst of opslag op het horloge.
- **Bij wijzigingen**. Neem een veranderd plan opnieuw over vóór je vertrekt. De bewaarde code blijft gelden voor volgende activiteiten van die sport. Een lopende of gepauzeerde sessie houdt haar oorspronkelijke plan. Het menu weigert opslaan tijdens een actieve opname.

De Android-overdracht gebruikt de [officiële berichteninterface](https://developer.garmin.com/connect-iq/api-docs/Toybox/Communications.html#registerForPhoneAppMessages-instance_function). Het bericht bevat alleen een versieteken, verzendtijd, sport en plancode. Een nieuwere geldige aanvraag vervangt de vorige. Als er tijdens de controle een nieuw voorstel aankomt, moet je dat afzonderlijk bekijken. De ontvanger weigert herhaalde, oudere en verlopen berichten, een klok die meer dan een minuut voorloopt, ongeldige codes, stille plannen en testcodes. Er gaat geen gezondheidsprofiel mee.

## Trainen en terugkijken

Druk op **START**, kies je gewone sportactiviteit en start de tijd. Het veld volgt het [actieve sportprofiel](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity.html#getProfileInfo-instance_function) en de [Garmin-timer](https://developer.garmin.com/connect-iq/api-docs/Toybox/Activity/Info.html#timerTime-var). Andere sporten en wissels van sport binnen één opname zijn geen ondersteunde route.

* **Op het scherm** zie je de aftelklok, je actieve minuten en de geplande duur. Markeringen boven de lijn tonen eetmomenten, die eronder dorstchecks. In een klein schermvak kan Garmin de tekst inkorten. Een hoeveelheid met een vraagteken is je eigen gekozen hoeveelheid bij dorst.
* **Een gecombineerd moment** geeft één seintje. De aanwijzing blijft op het veld staan tijdens de geplande actieve minuut. Het eerste schermsignaal mag alleen in de eerste tien actieve seconden van die minuut trillen. Ontbreekt betrouwbare informatie over de actieve opname, dan krijg je geen trilling. Een vertraagde, vervallen schermmelding toont geen voedingsadvies.
* **STOP** en Auto Pause onderbreken de meldingen. Hervatten gebruikt dezelfde tijd. Een nieuwe ronde begint het voedingsplan niet opnieuw. **Klaar** betekent dat de laatste melding voorbij is. **Einde** betekent dat de geplande duur is bereikt. **Uit** betekent dat het veld geen actieve meldingen heeft. **Code?** wijst op een ongeldige instelling.
* **Bewaar** of verwijder je activiteit zelf op de Garmin. De opname stopt niet door het einde van het voedingsplan. Voor herstel na herladen bewaart het veld lokaal de starttijd, sport, plancode, laatst gemelde minuut en het aantal getoonde schermmeldingen van de laatste activiteit. Bij een opslagfout blijft de controle in het geheugen actief, maar kan een herladen veld de laatste melding vergeten.
* Importeer na afloop het originele FIT-bestand van de **opgenomen activiteit** in **Historiek**. Het gegevensveld schrijft met [FitContributor](https://developer.garmin.com/connect-iq/api-docs/Toybox/FitContributor.html) twee extra sessievelden, `fuelplan_code` (0, UINT32) en `fuelplan_alerts` (1, UINT16). De teller meet getoonde schermmeldingen. De gewone weergave van het veld telt niet mee. Bij een export zonder deze velden ontbreken die gegevens. Er is geen automatische accountkoppeling met FuelPlan. Een activiteit kan wel gezondheidsgegevens van je horloge bevatten.

Controleer in Historiek zowel de duur als de getoonde waarden vóór je bevestigt. De Garmin-simulator schrijft voor een losse testbuild een lege app-ID. FuelPlan herkent dan uitsluitend een compleet, gemarkeerd testformaat van één bron en toont een waarschuwing over de onbekende herkomst. Een onbekende niet-lege ID of onvolledige velden leveren enkel de gewone activiteit op. Bij koppeling aan een telefoontraining blijven de inname en actieve tijd van de Garmin apart. De hoeveelheden worden niet opgeteld.

Voorbeeld voor twee uur met eten om de 60 minuten en 150 ml bij dorst om de 20 minuten is `12022239`. De laatste twee cijfers controleren op invoerfouten. Op minuut 60 komen beide acties samen. Op minuut 120 krijg je geen innamevoorstel.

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

1. Stel op Home de duur en de eet- en drinkmomenten in. Ga naar **Horloges → Garmin → Zonder telefoon trainen**. Kies Lopen of Fietsen en **Andere opties**. De sportkeuze bepaalt het Garmin-profiel voor dit tijdschema.
2. Probeer eerst **Eerst een test van 2 minuten**. Download het testbestand, kopieer het via een computer naar `GARMIN/NewFiles` en koppel je Garmin veilig los. Open **FuelPlan TEST** bij de trainingen in het gekozen sportprofiel. Controleer de stapwisseling na één minuut en gooi de testactiviteit weg.
3. Download de echte training en kopieer die op dezelfde manier. Controleer **FuelPlan 120m** voor een plan van twee uur. Kijk de stapnamen na als je al een training met dezelfde duur had.
4. Op een [Forerunner 255](https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/NL-NL/GUID-71017882-35BA-457C-9F94-E4BE2C882E48.html) kies je **START → sport → UP → Training → Workouts → FuelPlan → START → Start workout**. Druk op **START** om de tijd te laten lopen. Pauzeer op de Garmin. Laat de telefoontimer en andere herinneringen uit. Stapnamen, trilling en maximale duur verschillen per toestel. Als je een andere gestructureerde training volgt, kan je de FuelPlan-workout niet tegelijk starten.
5. Importeer na afloop de **opgenomen activiteit** in Historiek. Het gedownloade plan is geen resultaat. Een seintje registreert nooit automatisch een inname.

Een trainingsplan van 120 minuten met eten om de 60 minuten en een dorstcheck om de 20 minuten geeft vijf seintjes. Op minuut 60 komen beide samen. Op minuut 120 krijg je geen innamevoorstel. Een hoeveelheid met een vraagteken is je eigen gekozen hoeveelheid bij dorst. Haal een gemiste portie niet in.

De export ondersteunt 1 tot 1.440 hele minuten. Boven [50 stappen](https://support.garmin.com/nl-NL/?faq=wZ52AaLbLG2GC1Lxu2l4k7) gebruikt het bestand herhaalblokken voor volledige uren. De eerste stap en de laatste onvolledige periode blijven apart. De FIT bevat alleen de workout, zonder profiel of meetgegevens. De gewone startknop laadt dit bestand niet vanzelf. Er is geen automatische overdracht naar Garmin Connect.

Ontbreekt je workout? Controleer de datakabel en de [vrije workoutplaatsen](https://support.garmin.com/en-US/?faq=aEyhNQKOCFAytMFnCvdAM7). [MTP-toestellen](https://support.garmin.com/en-US/?faq=Ht3ZP52Kju075uKvqTqu99) verschijnen op een Mac soms niet als schijf. Probeer dan Windows.

## Bouwen en testen

Installeer de [Connect IQ SDK en de toestelprofielen](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) `fr255`, `fr265` en `fr965`. Maak een eigen ontwikkelaarssleutel buiten de repo. Voeg de SDK-map `bin` toe aan PATH en stel GARMIN_KEY in op het pad van de DER-sleutel. Voer onderstaande opdrachten uit in `watches/garmin`.

```sh
python3 verify.py check
python3 verify.py build
connectiq
# In een tweede terminal met dezelfde SDK en sleutel
python3 verify.py test
monkeydo bin/FuelPlan-fr255.prg fr255
```

- `check` controleert de configuratie en draait met Node.js 20 of hoger de tijd- en schermmodellen. Die geven geen uitsluitsel over Garmin-lettertypen, toestelknoppen, communicatie of hardware.
- `build` maakt in `bin/` een apart bestand per profiel. Gebruik alleen de bestanden zonder `-test` voor installatie. Wie expliciete standaardcodes nodig heeft voor een eigen lokale build kan `python3 verify.py build --device fr265 --run-code 1 --bike-code 0` gebruiken. Reeds bewaarde instellingen kunnen die defaults overschrijven. Deel geen persoonlijke builds of sleutels.
- `test` bouwt de native tests met de officiële SDK en vereist een draaiende simulator. De tests bestrijken onder meer pauze, hervatten, reset, profielkeuze, vertraagde meldingen, instellingen, bevestigen en afwijzen, vervallen voorstellen en dubbele berichten. De tests voor telefoonberichten gebruiken lokale testinvoer en bewijzen geen overdracht via Bluetooth.
- Controleer bij een simulatorproef met het gegevensveld ook de schakelaar **Data Fields → Enable Alert**. Als deze uitgeschakeld is, kan het veld nog steeds een aftelklok tekenen terwijl er geen schermmelding verschijnt. Kies **Simulation → Activity Select → Running**, stel testcode 1 in en start de activiteitstimer. Controleer de melding op minuut één en test pauze en hervatting.
- Test op een echte Garmin de installatie, de invoer en [schermmelding](https://developer.garmin.com/connect-iq/api-docs/Toybox/WatchUi/DataFieldAlert.html), de trilling op een andere sportpagina, pauze vóór en na een signaal, herstart, handmatige en Android-overdracht en een originele FIT in de dashboardimport. Vergelijk met de webtests in `core/app/tests/unit/garminWorkout.test.ts` en `core/app/tests/e2e/garmin-workout.spec.ts`. Gebruik voor geautomatiseerde tests uitsluitend fictieve invoer.
