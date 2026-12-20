# COROS met FuelPlan

Wil je zonder telefoon trainen? Je COROS kan zelf een vast voedingsalarm geven of een training met tijdsblokken afspelen. Kies één van beide en laat de livecoach uit. Een melding telt nooit automatisch als inname.

Volgens de [COROS-handleiding voor gestructureerde trainingen](https://support.coros.com/hc/en-us/articles/360044426251-How-to-Follow-Structured-Workouts-on-COROS-Watches) ondersteunen alle COROS-horloges deze trainingen, bijvoorbeeld de PACE 3 en APEX 2. Controleer vóór vertrek altijd het menu en de blokken op je eigen model. In de [publieke ontwikkelaarsdocumentatie](https://support.coros.com/hc/en-us/articles/53181260265492-Connect-Your-Data) vonden we geen SDK om een eigen FuelPlan-app op het horloge te installeren of Nutrition Alert op afstand in te stellen. Tijdens de activiteit draaien de sportfuncties van COROS.

## Start alleen op je horloge

Stel in de FuelPlan-webapp op **Home** je sport, duur en ritmes in. Ga naar **Horloges → COROS → Zonder telefoon trainen**. Voor een vast ritme kan je het alarm op je horloge instellen. Voor elk plan met momenten kan je ook een training laten toevoegen via je account of de blokken zelf overnemen. De nieuwe accountoptie staat in de webapp. De bestaande Android-app houdt zijn eigen stappen.

| Plan van drie uur | Eenmalig klaarzetten | Wat je op de dag zelf start |
| --- | --- | --- |
| Elke 30 minuten eten | Nutrition Alert om de 30 minuten | Dezelfde sport op je COROS |
| Elke 30 minuten eten en om de 15 minuten een drinkmoment | Nutrition Alert om de 15 minuten. Elke tweede keer vallen beide samen. | Dezelfde sport op je COROS |
| Elke 30 minuten eten en om de 20 minuten een drinkmoment | Kies **Via account** of neem drie sets van 20, 10, 10 en 20 minuten zelf over. Synchroniseer en zet Nutrition Alert uit. | De opgeslagen training met Auto Advance |
| Geen momenten vóór de finish | Schakel een eerder alarm uit | Je gewone activiteit |

### Eén training toevoegen via je COROS-account

1. Kies **Via account**, controleer sport, duur en eerste wissel. Selecteer de regio van je account. Kies **Aanmelden bij COROS**. Log uitsluitend in bij COROS. Na toestemming keer je terug in dezelfde browser. Er is nog geen training toegevoegd.
2. Controleer het plan en kies een bestemming. Met **Toevoegen aan bibliotheek** maak je één herbruikbare training. Met **Toevoegen aan kalender** maak je één training voor de gekozen dag in de tijdzone van je account. Kijk vooraf of er al een training op die dag staat. De tijdsblokken hebben geen intensiteitsdoel.
3. Controleer in de COROS-app of de nieuwe training er één keer staat. Vergelijk ook de blokken, zeker als je eerder een training met dezelfde naam en duur maakte. Bij verbindingsverlies of een onduidelijk antwoord kijk je eerst in je account voor je opnieuw probeert.
4. Kies voor de **bibliotheek** in de COROS-app **Profile → Workout Library → je training → Send to Device**. Ga op je horloge naar **Workouts → je training**. Voor de **kalender** kies je **Training Calendar → … → Sync with your device**. Synchroniseer opnieuw kort voor vertrek als de training nog ver in de toekomst ligt. Open op de gekozen dag **Run** of **Road Bike** en volg de aangeboden training. Zie [een training overzetten](https://support.coros.com/hc/en-us/articles/47285577958932-Create-Custom-Workouts-in-Your-COROS-App) en [de kalender synchroniseren](https://support.coros.com/hc/en-us/articles/360048955151-Creating-and-Using-Training-Plans).
5. Kies op het horloge **View**. Controleer de totale duur en alle wissels. Schakel **Nutrition Alert uit** en **Auto Advance aan**. Met **Finish Pause** kan het horloge na het laatste blok vanzelf pauzeren. Kies **Start**. Pauzeer, hervat en beëindig op je horloge. Sla geen blokken over. De wissels dienen als herinnering. De porties in de beschrijving van de training verschijnen mogelijk niet op je pols.

De [officiële MCP-koppeling](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP) werkt per sporter, na eigen toestemming. FuelPlan gebruikt [createSingleWorkout](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md#createsingleworkout) voor de bibliotheek of [createScheduledWorkout](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md#createscheduledworkout) voor één kalenderdag. De tweede optie maakt geen extra kopie in de bibliotheek. De officiële toolspecificatie vermeldt vandaag tot en met 90 dagen later voor die losse training. De meerweekse trainingsplannen vallen buiten deze functie. FuelPlan wijzigt of verwijdert geen eerdere trainingen. Een accountantwoord bevestigt geen ontvangst op het horloge. De [Partner API](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access) voor onder meer doorlopende gegevensuitwisseling en webhooks vereist een aparte aanvraag en goedkeuring. Deze functie gebruikt die API niet.

Bij het aanmelden verwerkt de FuelPlan-server het gekozen schema om te controleren of het intussen veranderd is. Na terugkeer heb je maximaal twee minuten om te bevestigen. Pas dan vraagt FuelPlan met de eenmalige code toegang en stuurt het de sport, de blokken, de beschrijving met geplande porties en eventueel de datum naar COROS. Profiel, gps, historiek en hartslag gaan niet mee. Bij een gewijzigd plan, verlopen aanmelding of ontbrekende toegang blijft handmatige instelling beschikbaar. Wil je na afloop je resultaat ophalen, gebruik dan apart **Historiek**.

### Eén vast alarm op je horloge

1. Kies je sportmodus. Open **Activity Alert → Nutrition Alert** en stel de getoonde tijd zelf in. COROS ondersteunt [intervallen van 5 tot 60 minuten](https://support.coros.com/hc/en-us/articles/4956724088468-Setting-Up-Nutrition-Alerts) voor bepaalde sporten. Voor een korte proef kan je tijdelijk vijf minuten kiezen. Zet daarna je eigen ritme terug.
2. Druk op **Start** bij die sport. Je krijgt telkens hetzelfde seintje. Bekijk dus vooraf welke porties bij welke trainingstijd horen. Wijzig bij een ander plan ook het alarm op het horloge.
3. Pauzeer, hervat en stop op het horloge. Een vast alarm kent de geplande eindtijd niet. Sla een seintje op de finish over. Controleer op jouw model of de timing na een pauze klopt en of je de trilling voelt.

### Zelf een training maken zonder accountkoppeling

Met de [COROS-trainingsbibliotheek](https://support.coros.com/hc/en-us/articles/47285577958932-Create-Custom-Workouts-in-Your-COROS-App) kan je vooraf een loop- of fietstraining aanmaken die op de juiste tijdstippen van blok wisselt. Deze methode werkt ook als je sportmodus geen Nutrition Alert heeft, maar wel gestructureerde trainingen ondersteunt.

1. Neem in FuelPlan de **blokduren** over. **Kopieer blokken en momenten** maakt een tekstlijst voor eigen gebruik. Je maakt de training zelf aan in de COROS-app. Deel de lijst alleen als je dat wilt.
2. Kies in de COROS-app **Profile → Workout Library → Create → Run** of **Bike**. Gebruik de naam uit FuelPlan. Maak elk blok aan als **Training** met doel **Time** en intensiteit **Not set**. Sleep herhaalde blokken op elkaar om een set te maken en stel het aantal herhalingen in. Voeg een eventuele restduur toe na de laatste volledige set. Extra opwarming, rust of afkoeling zou de timing wijzigen.
3. Kies **Save → Send to Device**. Open **Workouts** op je horloge. Controleer onder **View** de volgorde, de duur van het eerste blok en de totale duur. Bij zeer lange trainingen kan de app of het toestel een limiet opleggen. Start alleen met een volledig overgenomen plan.
4. Zet **Nutrition Alert** uit en [**Auto Advance**](https://support.coros.com/hc/en-us/articles/360044426251-How-to-Follow-Structured-Workouts-on-COROS-Watches) aan. Kies eventueel **Finish Pause** voor een automatische pauze aan de finish. Test eerst met twee blokken van één minuut. Controleer of je een waarschuwing krijgt en de volgende stap vanzelf begint.
5. Kies bij vertrek **Workouts → je opgeslagen training → Start**. Een gewone losse activiteit volgt deze blokken niet. Het horloge kondigt de wissel kort van tevoren aan. De tekst en porties uit FuelPlan staan op de plankaart. Kijk naar de trainingstijd en sla geen blokken over. De laatste stap eindigt zonder extra portie.

In het voorbeeld van drie uur vallen de wissels op minuut 20, 30, 40, 60, 80, 90, 100, 120, 140, 150 en 160. Op minuut 60 en 120 vallen beide momenten samen. Minuut 180 is het einde. Een melding telt nooit automatisch als inname. Haal gemiste porties niet in.

Een geplande hoeveelheid drinken is je eigen keuze en kan je aanpassen aan je dorst. De grens van 600 ml per uur in de app is een softwarelimiet, geen persoonlijk streefdoel. Zie de [richtlijn over individuele vochtbehoefte](https://pmc.ncbi.nlm.nih.gov/articles/PMC5634236/).

## Met je telefoon

De accountkoppeling geeft geen livehartslag door. Je kan op sommige modellen apart [hartslag uitzenden](https://support.coros.com/hc/en-us/articles/360040256991-Broadcasting-Heart-Rate) en in een geschikte browser een bluetoothverbinding maken met de livecoach.

1. Kies **Horloges → COROS**. Geef FuelPlan toestemming om meldingen te sturen en zet de app of de browser aan in de COROS-app. Op sommige telefoons valt die onder **Other**.
2. Kies op het horloge **System → Workout Interface → Msg. & Call Alerts → On**. Laat **Nutrition Alert** uit. Doe de polstest tijdens een proefactiviteit met vergrendelde telefoon.
3. Start de livecoach met internet en bluetooth. Wacht tot de meldingen zijn ingepland. Pauzeer en hervat je horloge en de livecoach afzonderlijk. Registreer je inname op je telefoon wanneer dat veilig kan.

Volgens [COROS](https://support.coros.com/hc/en-us/articles/360039841292-Using-Notifications-During-Workouts) kan je meldingen tijdens een activiteit niet uitklappen of beheren. De oorspronkelijke PACE ondersteunt deze doorgifte tijdens trainingen niet.

## Eenmalig ophalen via je COROS-account

1. Kies **Historiek → Een training ophalen bij COROS**. Selecteer de dag en de regio van je account. Europa staat vooraf geselecteerd.
2. Tik op **Aanmelden bij COROS**. Log uitsluitend in bij COROS en beoordeel de gevraagde toegang. Na toestemming vraagt FuelPlan één afgeronde activiteit van die dag op. Voor een specifieke activiteit van een dag met meerdere trainingen kan je de lokale bestandsimport gebruiken.
3. Controleer bij terugkeer de starttijd, actieve duur en eventuele afstand. Kies pas daarna **Importeer deze training**. Bij een mogelijke overeenkomst kan je de inname uit je telefoonsessie behouden.

Deze optie verwerkt een FIT-bestand dat onder andere locatie en hartslag kan bevatten tijdelijk op de server. De route stuurt alleen de starttijd, actieve duur, sport en eventuele afstand terug. Het aanmeldvenster blijft maximaal tien minuten geldig. De samenvatting voor de terugkeer verloopt na twee minuten en verdwijnt uit de tijdelijke cookie zodra de app ze opgehaald heeft. De server bewaart geen toegangstokens of activiteiten. Het resultaat wordt pas na bevestiging aan de lokale historiek toegevoegd. Controleer bij gebruik van een geïnstalleerde webapp of COROS je naar dezelfde browser en hetzelfde adres terugbrengt.

De import gebruikt [COROS MCP](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP), de [officiële gateway](https://github.com/coroslab/COROS-MCP/blob/main/skill/coros_mcp_login_gateway/scripts/coros_mcp_login.py) en [downloadActivityFitFiles](https://github.com/coroslab/COROS-MCP/blob/main/docs/en/tools.md#downloadactivityfitfiles). De toestemming voor een import staat los van de bevestiging om een nieuwe training toe te voegen. Er is geen achtergrondkoppeling.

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

De tests `corosPlan.test.ts` en `corosMcp.test.ts` controleren onder meer de duur en herhaling van tijdsblokken, het samenvallen van meldingen, de finish, ongeldige intervallen, geweigerde aanmelding, OAuth met PKCE, de regiokeuze, de eenmalige FIT-import en de afwijzing van downloadlinks. `coros-offline.spec.ts` controleert de kaart op een smal scherm, het kopiëren van blokken, de fietsmodus, de afwezigheid van een telefoontimer, de bevestiging vóór import, het weigeren van dubbele activiteiten en het annuleren van de aanmelding.

De tests `corosWorkout.test.ts`, `corosDelivery.test.ts` en `coros-delivery.spec.ts` controleren de tijdsblokken, de eindtijd, herhalingen, de regiokeuze, de afzonderlijke bevestiging, de twee bestemmingen, gewijzigde plannen, dubbel tikken, annulering, ontbrekende mogelijkheden en onzekere uitkomsten. De browsertests gebruiken een schermbreedte van 320 pixels. Alle accountantwoorden zijn nagebootst. Er is geen echt account gewijzigd en geen overdracht naar een fysiek toestel bevestigd.

De velden voor de blokken zijn afgestemd op een [publiek gedeelde kopie van de MCP-specificatie](https://github.com/coroslab/COROS-MCP/issues/7) en de officiële toolbeschrijvingen. De actuele regionale `tools/list` vereist aanmelding. Vóór iedere bevestigde overdracht controleert FuelPlan daarom de beschikbare handeling en de benodigde velden bij COROS. Bij ontbrekende velden valt het terug op de handmatige route. Test vóór vrijgave met een toegelaten testaccount zowel de bibliotheek als de kalender. Controleer na synchronisatie op het horloge de volgorde, trilling, pauze, hervatting en finish zonder telefoon.

Aanmelden vereist HTTPS op de productie-URL, een Vercel-URL van de huidige deployment of het adres uit `NEXT_PUBLIC_APP_URL`. De callback op `/api/coros` gebruikt uitsluitend vaste regionale COROS-hosts. In een lokale HTTP-omgeving blijven de kaart en de gewone bestandsimport beschikbaar.

### Registratie van FuelPlan

Het vaste productieadres gebruikt voor elke regio één vooraf geregistreerde publieke OAuth-client met PKCE. De publieke identificatiecodes zijn gebonden aan de exacte terugkeer-URL. Tijdelijke testadressen gebruiken een eigen registratie. De aanmeldcode voor het toevoegen blijft maximaal twee minuten in een beveiligde HttpOnly-cookie. De server bewaart geen toegangstoken. De verzoeklimiet gebruikt een afdruk van de eenmalige code om gelijktijdige dubbele verzoeken te weren. Bij een onduidelijk antwoord probeert FuelPlan nooit automatisch opnieuw.
