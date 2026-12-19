# COROS met FuelPlan

Kies voor de start één bron voor je meldingen. Met je telefoon krijg je de tekst van FuelPlan. Zonder telefoon gebruik je het herhaalde alarm van het horloge zelf. Een melding telt nooit automatisch als inname. De accountkoppeling geeft geen livehartslag door. Je kan op sommige modellen apart [hartslag uitzenden](https://support.coros.com/hc/en-us/articles/360040256991-Broadcasting-Heart-Rate) en in een geschikte browser een bluetoothverbinding maken met de livecoach.

## Met je telefoon

1. Kies **Horloges → COROS**. Geef FuelPlan toestemming om meldingen te sturen en zet de app of de browser aan in de COROS-app. Op sommige telefoons valt die onder **Other**.
2. Kies op het horloge **System → Workout Interface → Msg. & Call Alerts → On**. Laat **Nutrition Alert** uit. Doe de polstest tijdens een proefactiviteit met vergrendelde telefoon.
3. Start de livecoach met internet en bluetooth. Wacht tot de meldingen zijn ingepland. Pauzeer en hervat je horloge en de livecoach afzonderlijk. Registreer je inname op je telefoon wanneer dat veilig kan.

Volgens [COROS](https://support.coros.com/hc/en-us/articles/360039841292-Using-Notifications-During-Workouts) kan je meldingen tijdens een activiteit niet uitklappen of beheren. De oorspronkelijke PACE ondersteunt deze doorgifte tijdens trainingen niet.

## Zonder telefoon

Open **Horloges → COROS → Zonder telefoon trainen**. De kaart berekent het ritme van de geplande eetmomenten en drinkmomenten samen. COROS kan één vast alarm om de 5 tot 60 minuten herhalen. Controleer op je eigen horloge of de sportmodus [Nutrition Alert](https://support.coros.com/hc/en-us/articles/4956724088468-Setting-Up-Nutrition-Alerts) aanbiedt.

| Plan voor 180 minuten | Wat je op de COROS instelt |
| --- | --- |
| Elke 30 minuten eten | 30 min. Je geplande momenten zijn 30, 60, 90, 120 en 150 min. |
| Elke 30 minuten eten en elke 15 minuten een drinkmoment | 15 min. Elke tweede keer vallen beide samen. |
| Elke 30 minuten eten en elke 20 minuten een drinkmoment | Laat het vaste alarm uit. Gebruik de telefoon voor het wisselende ritme. |
| Geen momenten vóór de finish | Laat het alarm uit. |

Kies je sport op het horloge, open **Activity Alert → Nutrition Alert** en stel de getoonde tijd zelf in. Het alarm geeft telkens hetzelfde signaal. Bekijk vooraf de porties op de kaart. Een geplande hoeveelheid drinken is je eigen keuze en kan je aanpassen aan je dorst. De grens van 600 ml per uur in de app is een softwarelimiet, geen persoonlijk streefdoel. Zie de [richtlijn over individuele vochtbehoefte](https://pmc.ncbi.nlm.nih.gov/articles/PMC5634236/).

Start, pauzeer, hervat en stop op je horloge. Start geen tweede meldingenschema in de livecoach. Sla een seintje aan de finish over. Synchroniseer na je training met de COROS-app.

## Eenmalig ophalen via je COROS-account

1. Kies **Historiek → Een training ophalen bij COROS**. Selecteer de dag en de regio van je account. Europa staat vooraf geselecteerd.
2. Tik op **Aanmelden bij COROS**. Log uitsluitend in bij COROS en beoordeel de gevraagde toegang. Na toestemming vraagt FuelPlan één afgeronde activiteit van die dag op. Voor een specifieke activiteit van een dag met meerdere trainingen kan je de lokale bestandsimport gebruiken.
3. Controleer bij terugkeer de starttijd, actieve duur en eventuele afstand. Kies pas daarna **Importeer deze training**. Bij een mogelijke overeenkomst kan je de inname uit je telefoonsessie behouden.

Deze optie verwerkt een FIT-bestand dat onder andere locatie en hartslag kan bevatten tijdelijk op de server. De route stuurt alleen de starttijd, actieve duur, sport en eventuele afstand terug. Het aanmeldvenster blijft maximaal tien minuten geldig. De samenvatting voor de terugkeer verloopt na twee minuten en verdwijnt uit de tijdelijke cookie zodra de app ze opgehaald heeft. De server bewaart geen toegangstokens of activiteiten. Het resultaat wordt pas na bevestiging aan de lokale historiek toegevoegd. Controleer bij gebruik van een geïnstalleerde webapp of COROS je naar dezelfde browser en hetzelfde adres terugbrengt.

De koppeling gebruikt [COROS MCP](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP), de [officiële gateway](https://github.com/coroslab/COROS-MCP/blob/main/skill/coros_mcp_login_gateway/scripts/coros_mcp_login.py) en [downloadActivityFitFiles](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md#downloadactivityfitfiles). Er is geen achtergrondkoppeling. De app stuurt geen trainingen of alarmen naar je COROS-account. De [Partner API](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access) vereist afzonderlijke goedkeuring. Geen van deze bronnen documenteert het op afstand instellen van Nutrition Alert.

Als de gegevens ontbreken, het account niet opent of het horloge nog niet gesynchroniseerd is, kan je hieronder een bestand importeren. De accountkoppeling is getest met gesimuleerde antwoorden en een synthetische FIT. Een aanmelding met een echt account en controle op een fysiek horloge blijven nodig.

## Lokaal importeren via de telefoon

Open de gesynchroniseerde training in de COROS-app, tik op de drie puntjes en kies **Export Data → FIT**. Bewaar het bestand op de telefoon. Kies in FuelPlan **COROS** en open de FIT via **Historiek**. De app controleert de integriteit en leest de actieve tijd en eventueel de afstand. Een multisportbestand met meerdere sessies wordt geweigerd. Zie de [officiële exportstappen](https://support.coros.com/hc/en-us/articles/4408620041620-Manually-Import-Export-an-Activity-to-3rd-Party-Sites).

## Alternatief via Training Hub

1. Controleer of je training gesynchroniseerd is. Meld je op een computer aan bij **COROS Training Hub → Activity List → Export Data**. Kies **.TCX** en laat de export naar je eigen e-mailadres sturen. Zie [COROS Training Hub-export](https://support.coros.com/hc/en-us/articles/33125636125204-Bulk-Export-Historical-Activity-Data).
2. Open de export op je telefoon en pak een eventueel archief uit. Kies in FuelPlan één afzonderlijk `.tcx`-bestand van maximaal 8 MiB. Een GPX-bestand uit de [mobiele COROS-export](https://support.coros.com/hc/en-us/articles/360043975752-Exporting-Workout-Data-and-Uploading-to-3rd-Party-Apps) werkt hier niet. Enkel de extensie wijzigen helpt niet.
3. Controleer startuur, sport en duur. FuelPlan telt de rondetijden op. De duur kan verschillen van de verstreken tijd met pauzes. Bij ontbrekende rondeafstanden blijft de totale afstand onbekend. TCX groepeert sporten als Running, Biking of Other.

Bij handmatige bestandsimport verwerkt je browser het bestand lokaal. Je hoeft FuelPlan geen COROS-wachtwoord, gps-toegang of bluetoothtoegang te geven. De parser geeft enkel het starttijdstip, de sport, de duur en eventueel de afstand door. Het originele bestand en de e-mail kunnen wel routes en gezondheidsgegevens bevatten. Bewaar ze privé.

## Dubbele of mislukte import

Bij dezelfde starttijd, sport en actieve duur in seconden bewaart FuelPlan de eerste import. Dat geldt ook als je eerst FIT en daarna TCX kiest of omgekeerd. Bij een mogelijke overeenkomst controleer je het startuur en de duur. Koppel de activiteit aan de bijbehorende telefoonsessie om je genoteerde innames te bewaren. Staat dezelfde training al in de historiek zonder koppeloptie, kies dan **Annuleer**.

Controleer bij een fout of je FIT-bestand één sessie met een starttijd en timertijd bevat. Voor TCX heb je een starttijd met tijdzone en minstens één ronde met een duur nodig. Vraag een nieuwe export aan als het bestand beschadigd is.

## Validatie

De tests in `core/app/tests/unit/activityImport.test.ts`, `core/app/tests/unit/fitImport.test.ts` en `core/app/tests/e2e/mobile-plan.spec.ts` gebruiken synthetische TCX- en FIT-activiteiten. De extra browsertest in `core/app/tests/e2e/coros-realistic.spec.ts` maakt beide bestanden tijdens de test aan. Hij gebruikt de [FIT-structuur van Garmin](https://developer.garmin.com/fit/articles/file-types/activity.html) en [TCX v2](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd) met fictieve posities en hartslagwaarden.

De test importeert in beide volgordes twee rondes van 5 km met 122 meetpunten en een pauze van twee minuten. Verwacht resultaat na herladen is één training van 10 km en 60 actieve minuten. De test controleert ook de inhoud van de lokale browseropslag en de netwerkverzoeken tijdens de import. De export en het alarm op een fysiek COROS-horloge zijn nog niet getest.

De tests `corosPlan.test.ts` en `corosMcp.test.ts` behandelen het samenvallen van meldingen, de finish, ongeldige intervallen, geweigerde aanmelding, OAuth met PKCE, de regiokeuze, de eenmalige FIT-import en de afwijzing van downloadlinks. `coros-offline.spec.ts` controleert de kaart op een smal scherm, de bevestiging vóór import, het weigeren van dubbele activiteiten en het annuleren van de aanmelding.

De accountimport vereist HTTPS op de productie-URL, een Vercel-URL van de huidige deployment of het adres uit `NEXT_PUBLIC_APP_URL`. De callback op `/api/coros` gebruikt uitsluitend vaste regionale COROS-hosts. In een lokale HTTP-omgeving blijven de kaart en de gewone bestandsimport beschikbaar.

### Registratie van FuelPlan

Het vaste productieadres gebruikt voor elke regio één vooraf geregistreerde publieke OAuth-client met PKCE. De publieke identificatiecodes zijn gebonden aan de exacte terugkeer-URL. Nieuwe app-instanties kunnen de aanmelding meteen starten. Tijdelijke testadressen gebruiken een eigen registratie. De aanmelding en het opvragen van een training zijn afzonderlijke stappen. Zonder toestemming van de sporter haalt FuelPlan niets op.
