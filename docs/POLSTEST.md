# FuelPlan op je horloge testen

Wil je nagaan of de meldingen ook **tijdens het sporten** aankomen? Doe de polstest twee keer. Eerst in rust, daarna terwijl je een activiteit op je horloge registreert. Je kan dat thuis doen. Je hoeft voor de test niets te eten of te drinken.

## Met je telefoon op slot

1. Open [Horloges](https://app-phi-flame-83.vercel.app/#log) op je gekoppelde telefoon. Kies je merk en volg de stappen in FuelPlan. Controleer internet, bluetooth en de meldingsrechten op beide toestellen.
2. Draag je ontgrendelde horloge. Start de test van 30 seconden. Wacht tot je **Test ingepland** ziet. Verlaat FuelPlan en vergrendel je telefoon.
3. Controleer op je pols welk bericht verschijnt en of je horloge trilt. Lees de vier cijfers op je horloge en vul ze binnen vijf minuten in bij **Horloges**. Staat de code enkel op je telefoon? Laat de test dan onbevestigd.
4. Herhaal de test met een lopende sportactiviteit op je horloge. Controleer bij problemen of je horloge berichten toelaat tijdens een training. Stop de testactiviteit zonder ze te bewaren.
5. Kies pas na een geslaagde test **Gebruik bij trainingen**. Wacht bij de start van een echte training tot je **Meldingen ingepland** ziet. Neem je telefoon mee. Een test maakt geen training aan.

De telefoon kan vaststellen dat hij een melding heeft getoond. Alleen de drager kan bevestigen dat ze ook op het horloge verscheen. Een geslaagde test geldt voor de gebruikte combinatie van horloge, telefoon, app en instellingen.

## Een reactie of een sensor testen

1. Controleer bij een echte trainingsmelding of je toestel actieknoppen toont. Duid alleen aan wat je genomen hebt. Kies anders **Overslaan**. Open de livecoach opnieuw en controleer of je keuze één keer verschijnt. De testcode op je pols is een aparte controle zonder voedingsregistratie.
2. Open **Hartslag via bluetooth**. Zet hartslag uitzenden aan op een geschikte sensor en kies **Koppel hartslagsensor**. Vergelijk met de meting op je sensor. Schakel de zender uit en controleer of de oude waarde verdwijnt.
3. Verbind opnieuw, vergrendel je telefoon en open daarna de livecoach. De meting is gestopt als de pagina verborgen werd. De actieve tijd loopt door en je meldingenschema blijft behouden.

## Zonder telefoon

Test één methode tegelijk. Laat de livecoach op de telefoon uit als je horloge het plan zelfstandig volgt.

| Horloge | Proef op het toestel | Wat controleer je? |
| --- | --- | --- |
| Garmin | Zet de afzonderlijke testtraining op het horloge en start ze. | Na één actieve minuut zie je de teststap. Controleer de trilling. Verwijder de testactiviteit achteraf. |
| COROS | Kies een schema met één vast interval en stel Nutrition Alert handmatig in. | Controleer de trilling en tijd tijdens je gekozen sport. Bij een wisselend ritme verwijst FuelPlan naar de telefoon. |
| Galaxy Watch met Wear OS | Draag het plan over met de twee bijbehorende testapps. Vergelijk op het horloge de duur en beide intervallen voor je start. | Controleer de ontvangst, de melding met het scherm uit en de actieve tijd na een pauze. Importeer na afloop één resultaatcode tweemaal. Je hoort maar één sessie te zien. |
| Apple Watch | Neem de intervallen over in Work-out. Test de eerste stapwissel. | Controleer de overgang vóór en na een pauze. Als je Apple Agenda apart test, gebruik dan de testafspraak en verwijder ze nadien. Agenda volgt vaste kloktijden en blijft melden tijdens pauzes. |

## Gezamenlijk controlescenario

Dit voorbeeld controleert de software met fictieve waarden. Voor de timing volstaat de simulatie.

Stel **180 minuten** in met een eetmoment om de 30 minuten en een drinkmoment om de 20 minuten van 150 ml.

| Actieve minuut | Verwachte melding |
| --- | --- |
| 20, 40, 80, 100, 140, 160 | Drinkmoment |
| 30, 90, 150 | Eetmoment |
| 60 en 120 | Eten en drinken samen in één melding |
| 180 | Einde zonder nieuwe melding |

Er zijn elf meldingen. De simulatie stuurt er geen naar je horloge en laat je historiek ongemoeid. In een echte sessie telt alleen wat je registreert. Als je na 65 minuten pauzeert, herlaadt en 25 minuten later hervat, valt het eerstvolgende seintje na nog 15 actieve minuten. De geplande pauze telt niet mee. Wacht na het stoppen op de bevestiging. Lukt dat niet, herstel de verbinding en controleer de status voor je opnieuw begint.

## Bewijs per toestel

Noteer model, versies van telefoon en horloge, gebruikte methode, verwachte en werkelijke tijd, schermstatus, trilling, tekst en eventuele dubbele of ontbrekende meldingen. Bewaar geen codes of persoonlijke trainingsgegevens in een publiek testrapport.

De automatische tests in `core/app/tests/unit/wrist.test.ts` controleren de serverplanning en de serviceworker met gesimuleerde externe diensten. De gebruikersscenario’s in `core/app/tests/e2e/wrist-stories.spec.ts` draaien in Chromium met testgegevens. Beide laten de fysieke polstest open.
