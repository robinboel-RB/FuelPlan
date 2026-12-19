# FuelPlan op Apple Watch

Gebruik één route per training. In de webapp vind je de beschikbare opties onder **Horloges → Apple Watch**. Eenzelfde portie kan anders twee keer gemeld worden. Een seintje registreert nooit een inname. Eten en drinken die samenvallen, leveren één seintje op.

## Start alleen op je horloge

Kies de **FuelPlan-training** in de Apple-app **Work-out**. De wissels zitten in de training zelf. Start je buiten die training een vrije sessie of een training van een andere app, dan activeert die FuelPlan niet. Work-out beheert de tijd, het pauzeren en het stoppen. Laat de telefoontimer en Agenda uit. Een tweede HealthKit-sessie zou de eerste kunnen beëindigen.

Je hebt drie mogelijkheden. De eerste werkt met de bestaande webapp. De twee andere zijn bèta’s waarvoor installatie vanuit Xcode nodig is.

| Route | Vóór de training | Bij vertrek |
| --- | --- | --- |
| Manueel | Neem het intervalschema eenmaal over in Work-out. | Open de bewaarde training op de Watch en start. |
| iPhone-bèta | Maak in de app je plan of neem je code over. Kies **Zet klaar op Apple Watch**. Wacht tot het zichtbaar is op je horloge. | Kies de ingeplande FuelPlan-training in Work-out op je Watch. |
| Zelfstandige watchOS-bèta | Kies je sport op de Watch. Maak een plan of neem je plancode over. | Tik in FuelPlan op je Watch op **Open in Work-out** en start daar. Je hebt hiervoor geen iPhone-app nodig. |

Probeer voor je eerste training in de bèta **Seintje testen → Test van 2 min**. Open **FuelPlan TEST 2 min** in Work-out. Pauzeer na 30 seconden en wacht langer dan een minuut. Controleer dat er tijdens de pauze geen wissel komt. Hervat. Na nog 30 actieve seconden verwacht je de stap **TEST · seintje**. Kijk of je de tekst ziet en de trilling voelt met je scherm in rust. Stop na twee actieve minuten. De test bevat geen eet- of drinkopdracht. Work-out kan de test als echte activiteit registreren.

Controleer bij een echte training de labels, het geluid en de trillingen van Work-out op je eigen horloge. Bij een lange naam kan de weergave verschillen per toestel. Na de laatste stap stop je de activiteit zelf. Als je een interval handmatig overslaat, verschuift het schema mee. De app rekent met actieve trainingstijd. Agenda is enkel geschikt voor vaste kloktijden.

## Een plan maken op iPhone of Apple Watch

De twee apps werken afzonderlijk. Vanaf de bèta 0.7.0 heb je op geen van beide toestellen een browser nodig om een plan te maken.

1. Kies **Lopen** of **Fietsen** op je eigen toestel. Beide sporten zijn voor buiten. Je kan voor elke sport één plan bewaren.
2. Heb je al een code van de webapp of iPhone? Kies **Plancode**, vul de zeven of acht cijfers in en tik op **Bekijk plan**. Controleer je sport, duur, eerste seintje en de lijst onder **Alle momenten**. Bevestig dat je minstens 18 bent en kies **Overnemen**. De sport staat niet in de code. Een code verandert geen ingeplande training.
3. Heb je geen code? Kies **Maak je plan**, bevestig dat je minstens 18 bent en kies een duur tussen 15 en 720 minuten. Je kan op de minuut nauwkeurig plannen. Zet je eet- en drinkmomenten aan. Die staan standaard uit. Tot en met 75 minuten staat eten vast uit. De softwaregrens voor drinkporties is 600 ml per uur. Dit is geen drinkdoel. Controleer je seintjes en kies **Bewaar plan**.
4. De startpagina toont je sport, duur, aantal meldingen en het eerste moment. Start de training op één toestel zoals hieronder. Wil je alleen de lokale plannen en je leeftijdsbevestiging verwijderen? Kies **Plannen wissen** op de Watch of **Lokale plannen wissen** op de iPhone. Je trainingen in Work-out blijven behouden.

In het plan en onder **Alle momenten** loopt de tijdlijn van links naar rechts. Boven de lijn zie je de eetmomenten, eronder de dorstchecks. Twee markeringen recht boven elkaar geven één seintje. De tijdlijn toont je geplande momenten. Tijdens de training zie je het eigen scherm van Work-out.

Voorbeeld voor een controle zonder eetopdracht. De code `2001028` maakt een plan van 20 minuten met één dorstcheck na 15 minuten. De markering staat op drie kwart van de tijdlijn. De code bevat geen account- of sensorgegevens en kan nooit uit zichzelf een timer starten. Plannen zonder seintjes of buiten het ondersteunde tijdsbereik geven geen geldige code.

## Voor testers met Xcode

Genereer op een Mac met Xcode 16 of hoger het project via `cd watches/apple && xcodegen generate`. Installeer zo nodig XcodeGen met `brew install xcodegen`. Open `FuelPlan.xcodeproj`, kies je ontwikkelteam en een beschikbare bundel-ID per app. Voor de iPhone-app heb je ook de HealthKit-capability nodig. De testbuild uit GitHub Actions is niet ondertekend voor toestelinstallatie. Er is geen publieke App Store-versie.

### Zelfstandige watchOS-app

1. Kies het doel `FuelPlanWatch` en installeer op een Apple Watch met watchOS 11 of hoger. Voor deze route volstaat de watchOS-app.
2. Kies je sport en maak een plan of neem de plancode over zoals hierboven.
3. Tik op **Open in Work-out**. Work-out toont je plan en laat je de training starten. De overgedragen intervallen volgen Work-out ook als je FuelPlan niet meer voor je hebt. Er worden geen aparte telefoonmeldingen gepland.
4. Bij een volgende training toont de app je bewaarde ritme. Controleer de duur en kies opnieuw **Open in Work-out**.

### iPhone-app met planning

1. Kies het doel `FuelPlan` voor een gekoppelde iPhone met iOS 18 en een Apple Watch met watchOS 11 of hoger.
2. Maak je plan in de iPhone-app of kies **Open een plan uit de webapp** voor de [webversie](https://app-phi-flame-83.vercel.app/?workoutkit=1&start=watch#log). Controleer profiel en duur opnieuw als je in Safari andere lokale gegevens hebt dan op je beginscherm. Kies **Apple Watch → Zonder telefoon trainen**, kies lopen of fietsen en tik op **Open met FuelPlan Work-out**. De parameter maakt de testknop zichtbaar en bewijst geen installatie.
3. De link `fuelplanworkout://v1/run/120/30/20/150` bevat enkel sport, duur, eetinterval, drinkinterval en volume. Controleer het voorstel en kies **Overnemen**. Controleer je trainingsdag in de app. Tik op **Zet klaar op Apple Watch** en geef toestemming voor planning via WorkoutKit. De iPhone controleert of het plan in de planning staat. Alleen op je Watch zie je of de synchronisatie echt klaar is.
4. Bij een eerdere openstaande FuelPlan-training voor dezelfde dag en sport voegt de app geen tweede plan via de planner toe. Bekijk de bestaande training. Als plannen niet lukt, kan je via **Bekijk in Work-out** de training zelf toevoegen. Gebruik één route.
5. Start op je Watch de training **FuelPlan 120 min**. Bij het voorbeeld hierboven zijn de wissels op 20, 30, 40, 60, 80, 90 en 100 minuten. Op minuut 60 horen 30 g en 150 ml bij dorst samen. Er is geen nieuw voedingsmoment op minuut 120. De webapp leest geen hartslag of pauzes van de Watch. Een verzonden plan geldt niet als afgewerkte training.

## Andere mogelijkheden

### Met iPhone tijdens de training

1. Open FuelPlan op je gekoppelde iPhone in Safari en voeg de webapp toe aan je beginscherm. Open daarna het icoon. Web Push vereist minimaal iOS 16.4.
2. Geef toestemming en controleer bij **Instellingen → Meldingen** en in de Watch-app of meldingen mogen doorkomen. Draag de Apple Watch ontgrendeld. Controleer of een Focus voor sport meldingen dempt.
3. Start de polstest, wacht tot de planning bevestigd is en vergrendel de iPhone. Lees de code op je horloge. Een ontgrendelde iPhone kan zelf de melding ontvangen. Test opnieuw met je sportactiviteit actief voor je erop vertrouwt.
4. Met automatische meldingen aan start, pauzeer en stop je de livecoach op de telefoon. Hou de iPhone met bluetooth en internet bij je. Je sportregistratie in Work-out bedien je apart. FuelPlan kan de aflevering op je pols niet zelf controleren.

### Handmatige intervallen en vaste kloktijden

Open **Zonder telefoon trainen**. Controleer de gekozen methode eerst bij een korte training.

* **Work-out** geeft de in te stellen werkintervallen in actieve minuten. De eerste stap is de start. Vanaf elke stapwissel geldt enkel de nieuw getoonde portie. Bij manuele invoer levert Work-out de overgang, de labels uit FuelPlan verschijnen niet vanzelf. Bij pauzes kies je deze methode.
* **Apple Agenda** werkt op vaste kloktijden. Kies een privéagenda op je iPhone die ook op je Watch staat. Gebruik eerst de agendatest. Bewaar of deel het .ics-bestand en open de bijlage in Apple Mail, bijvoorbeeld via een mail aan jezelf. Voeg de activiteiten toe en controleer de tijd, het alarm bij aanvang en de zichtbaarheid op de Watch. Vergrendel de iPhone en herhaal de test zonder verbinding als je zonder telefoon wil lopen. Alleen het maken van een bestand zet geen alarm. Import kan per agenda of account verschillen. Mail en Agenda kunnen de gekozen gegevens synchroniseren.
* De agenda-export vertrekt van de lokale starttijd op je toestel en rekent daarna in verstreken minuten. Een test heeft één alarm vijf minuten na aanmaak. Een echt plan bevat alleen momenten vóór de finish. Een agenda-import schuift niet mee bij pauzes. Verwijder bij wijzigingen eerst de eerdere afspraken. Controleer de tijden extra bij zomer- of wintertijd. Haal gemiste porties niet in.

## Na de training

In de iPhone-bèta geeft **Historiek → Lees trainingen uit Gezondheid** een optionele leesvraag voor work-outs. De app toont maximaal tien recente activiteiten uit Gezondheid. Een lege lijst kan ook betekenen dat geen leestoegang is verleend. Je kan de toestemming op je iPhone intrekken. Voor het plannen via Work-out is deze toestemming niet nodig.

Kies één training en bewaar de TCX-samenvatting bij voorkeur onder **Op mijn iPhone**. Ze bevat sport, starttijd, duur en indien beschikbaar afstand. De app schrijft niets naar Gezondheid en stuurt geen gegevens naar FuelPlan-servers. Open in de webapp **Historiek → Importeer een FIT of TCX**, selecteer Apple Watch en het bestand. Controleer een eventuele koppeling met je telefoonsessie. Verwijder het bestand als je het niet meer nodig hebt. De samenvatting is bedoeld voor de FuelPlan-import. Ze bevat geen trackpoints of fictieve ontbrekende waarden.

## Technische bronnen

* [Apple toont hoe een ingeplande training op Apple Watch start](https://developer.apple.com/documentation/workoutkit/customizing-workouts-with-workoutkit) en [hoe de horloge-app Work-out opent](https://developer.apple.com/documentation/workoutkit/workoutplan/openinworkoutapp%28%29)
* [WorkoutScheduler](https://developer.apple.com/documentation/workoutkit/workoutscheduler) en [één actieve HealthKit-work-out op Apple Watch](https://developer.apple.com/documentation/healthkit/hkworkoutsession)

* [WebKit over Web Push vanaf iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
* [Waar Apple Watch meldingen toont](https://support.apple.com/nl-be/108369) en [meldingsinstellingen voor Agenda](https://support.apple.com/nl-be/guide/watch/apd9b833c9f3/watchos)
* [iCalendar uit Mail importeren](https://support.apple.com/nl-be/guide/iphone/-ipha0d932e96/ios)
* [Aangepaste intervallen op Apple Watch](https://support.apple.com/en-gb/guide/watch/apd66fcd5c5c/26/watchos/26)
* [WorkoutKit](https://developer.apple.com/documentation/workoutkit/), [voorvertoning en toevoegen op de Watch](https://developer.apple.com/videos/play/wwdc2023/10016/?time=742) en [stapnamen](https://developer.apple.com/documentation/updates/workoutkit)
* [HealthKit-toestemming](https://developer.apple.com/documentation/healthkit/hkhealthstore/requestauthorization%28toshare%3Aread%3A%29) en [lokale query](https://developer.apple.com/documentation/healthkit/hksamplequerydescriptor)
