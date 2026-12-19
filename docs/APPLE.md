# FuelPlan op Apple Watch

Kies in **Horloges → Apple Watch** één route. Eenzelfde portie kan anders twee keer gemeld worden. Een seintje registreert nooit een inname. Eten en drinken die samenvallen, leveren één seintje op.

## Met iPhone tijdens de training

1. Open FuelPlan op je gekoppelde iPhone in Safari en voeg de webapp toe aan je beginscherm. Open daarna het icoon. Web Push vereist minimaal iOS 16.4.
2. Geef toestemming en controleer bij **Instellingen → Meldingen** en in de Watch-app of meldingen mogen doorkomen. Draag de Apple Watch ontgrendeld. Controleer of een Focus voor sport meldingen dempt.
3. Start de polstest, wacht tot de planning bevestigd is en vergrendel de iPhone. Lees de code op je horloge. Een ontgrendelde iPhone kan zelf de melding ontvangen. Test opnieuw met je sportactiviteit actief voor je erop vertrouwt.
4. Met automatische meldingen aan start, pauzeer en stop je de livecoach op de telefoon. Hou de iPhone met bluetooth en internet bij je. Je sportregistratie in Work-out bedien je apart. FuelPlan kan de aflevering op je pols niet zelf controleren.

## Zonder livecoach op de telefoon

Open **Zonder telefoon trainen**. Controleer de gekozen methode eerst bij een korte training.

* **Work-out** geeft de in te stellen werkintervallen in actieve minuten. De eerste stap is de start. Vanaf elke stapwissel geldt enkel de nieuw getoonde portie. Bij manuele invoer levert Work-out de overgang, de labels uit FuelPlan verschijnen niet vanzelf. Bij pauzes kies je deze methode.
* **Apple Agenda** werkt op vaste kloktijden. Kies een privéagenda op je iPhone die ook op je Watch staat. Gebruik eerst de agendatest. Bewaar of deel het .ics-bestand en open de bijlage in Apple Mail, bijvoorbeeld via een mail aan jezelf. Voeg de activiteiten toe en controleer de tijd, het alarm bij aanvang en de zichtbaarheid op de Watch. Vergrendel de iPhone en herhaal de test zonder verbinding als je zonder telefoon wil lopen. Alleen het maken van een bestand zet geen alarm. Import kan per agenda of account verschillen. Mail en Agenda kunnen de gekozen gegevens synchroniseren.
* De agenda-export vertrekt van de lokale starttijd op je toestel en rekent daarna in verstreken minuten. Een test heeft één alarm vijf minuten na aanmaak. Een echt plan bevat alleen momenten vóór de finish. Een agenda-import schuift niet mee bij pauzes. Verwijder bij wijzigingen eerst de eerdere afspraken. Controleer de tijden extra bij zomer- of wintertijd. Haal gemiste porties niet in.

## Work-out via de iPhone-bèta

De broncode in `watches/apple` bouwt een aparte iPhone-app voor iOS 18 en een gekoppelde Apple Watch met watchOS 11 of hoger. Er is geen publieke installatie of App Store-versie. De normale webapp vereist deze bèta niet.

1. Genereer op een Mac met Xcode 16 of hoger het project via `cd watches/apple && xcodegen generate`. Installeer zo nodig XcodeGen met `brew install xcodegen`. Open `FuelPlan.xcodeproj`, kies je ontwikkelteam en een beschikbare bundel-ID met HealthKit-capability. Installeer op een gekoppelde iPhone. De CI-job bouwt voor de simulator zonder ondertekening.
2. Open via de app de webpagina met `?workoutkit=1#log`. Controleer profiel en duur opnieuw als je in Safari andere lokale gegevens hebt dan op je beginscherm. Kies **Apple Watch → Zonder telefoon trainen**, kies lopen of fietsen en tik op **Open met FuelPlan Work-out**. De parameter maakt de testknop zichtbaar en bewijst geen installatie.
3. De link `fuelplanworkout://v1/run/120/30/20/150` bevat enkel sport, duur, eetinterval, drinkinterval en volume. Controleer het plan in de app. Tik op **Bekijk in Work-out** en voeg de training via de Apple-voorvertoning toe aan je horloge. Start, pauzeer, hervat en stop op je horloge. Controleer de stapnamen op het toestel. Een stapnaam geeft één portie bij de overgang. Het is geen herhaald advies zolang de naam zichtbaar blijft.
4. Test dit voorbeeld met 20, 30, 40, 60, 80, 90 en 100 minuten als wissels. Bij minuut 60 horen 30 g en 150 ml bij dorst samen. Er is geen alarm op minuut 120. De webapp leest geen hartslag of pauzes van de Watch. Een verzonden plan geldt niet als afgewerkte training.

## Na de training

In de iPhone-bèta geeft **Historiek → Lees trainingen uit Gezondheid** een optionele leesvraag voor work-outs. De app toont maximaal tien recente activiteiten uit Gezondheid. Een lege lijst kan ook betekenen dat geen leestoegang is verleend. Je kan de toestemming op je iPhone intrekken. Voor het plannen via Work-out is deze toestemming niet nodig.

Kies één training en bewaar de TCX-samenvatting bij voorkeur onder **Op mijn iPhone**. Ze bevat sport, starttijd, duur en indien beschikbaar afstand. De app schrijft niets naar Gezondheid en stuurt geen gegevens naar FuelPlan-servers. Open in de webapp **Historiek → Importeer een FIT of TCX**, selecteer Apple Watch en het bestand. Controleer een eventuele koppeling met je telefoonsessie. Verwijder het bestand als je het niet meer nodig hebt. De samenvatting is bedoeld voor de FuelPlan-import. Ze bevat geen trackpoints of fictieve ontbrekende waarden.

## Technische bronnen

* [WebKit over Web Push vanaf iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
* [Waar Apple Watch meldingen toont](https://support.apple.com/nl-be/108369) en [meldingsinstellingen voor Agenda](https://support.apple.com/nl-be/guide/watch/apd9b833c9f3/watchos)
* [iCalendar uit Mail importeren](https://support.apple.com/nl-be/guide/iphone/-ipha0d932e96/ios)
* [Aangepaste intervallen op Apple Watch](https://support.apple.com/en-gb/guide/watch/apd66fcd5c5c/26/watchos/26)
* [WorkoutKit](https://developer.apple.com/documentation/workoutkit/), [voorvertoning en toevoegen op de Watch](https://developer.apple.com/videos/play/wwdc2023/10016/?time=742) en [stapnamen](https://developer.apple.com/documentation/updates/workoutkit)
* [HealthKit-toestemming](https://developer.apple.com/documentation/healthkit/hkhealthstore/requestauthorization%28toshare%3Aread%3A%29) en [lokale query](https://developer.apple.com/documentation/healthkit/hksamplequerydescriptor)
