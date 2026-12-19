# COROS met FuelPlan

Je stelt een vaste herinnering op je horloge in en leest na afloop één training in op je telefoon. FuelPlan krijgt geen live gegevens van COROS en schrijft geen plan naar je horloge. Een melding bewijst ook niet dat je iets gegeten of gedronken hebt.

## Voor en tijdens je training

1. Maak je plan op **Home** en kies bij de horloges **COROS**. De instructies horen bij je echte plan. Laat Nutrition Alert uit als er geen eetmomenten zijn. Een simulatie stuurt niets naar je horloge.
2. Open op je horloge de gewenste sport, ga naar **Activity Alert → Nutrition Alert**, schakel de melding in en kies een interval van 5 tot 60 minuten. Kies één bron van herinneringen om dubbele meldingen te vermijden.
3. Start, pauzeer, hervat en stop de activiteit op het horloge zelf. Een pauze op je telefoon verandert niets op je horloge. COROS herhaalt de melding zolang de activiteit loopt. Voor een training van 180 minuten met een interval van 30 minuten zijn de geplande momenten 30, 60, 90, 120 en 150 minuten. Sla een seintje bij aankomst over. Als de telefoonverbinding wegvalt, bewaar de activiteit op het horloge en synchroniseer later met de COROS-app.

COROS vermeldt onder meer Run, Trail Run, Track Run, Hike, Road Bike, Gravel Bike en Mountain Bike in de [uitleg over voedingsmeldingen](https://support.coros.com/hc/en-us/articles/4956724088468-Setting-Up-Nutrition-Alerts). De [handleiding voor Hike](https://support.coros.com/hc/en-us/articles/360040257491-Hike) noemt onder meer PACE 3, APEX 2 en VERTIX 2. Controleer de gekozen sportmodus en firmware op je eigen model. Als de optie ontbreekt, volg je het plan op je telefoon.

## Kan de webapp dit automatisch instellen?

De [COROS-handleiding voor gestructureerde trainingen](https://support.coros.com/hc/en-us/articles/360044426251-How-to-Follow-Structured-Workouts-on-COROS-Watches) beschrijft de COROS-app en ondersteunde platforms. [COROS MCP](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP) laat na persoonlijke OAuth-toestemming onder meer trainingsplannen schrijven. De [Partner API](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access) biedt onder meer synchronisatie voor meerdere gebruikers na goedkeuring. Geen van die handleidingen beschrijft hoe een website Nutrition Alert instelt of de lopende activiteit bestuurt. FuelPlan gebruikt geen van beide koppelingen. De Garmin-training uit FuelPlan is evenmin bedoeld om een COROS-alarm in te stellen.

## Na afloop via de telefoon

Open de gesynchroniseerde training in de COROS-app, tik op de drie puntjes en kies **Export Data → FIT**. Bewaar het bestand op de telefoon. Kies in FuelPlan **COROS** en open de FIT via **Historiek**. De app controleert de integriteit en leest de actieve tijd en eventueel de afstand. Een multisportbestand met meerdere sessies wordt geweigerd. Zie de [officiële exportstappen](https://support.coros.com/hc/en-us/articles/4408620041620-Manually-Import-Export-an-Activity-to-3rd-Party-Sites).

## Alternatief via Training Hub

1. Controleer of je training gesynchroniseerd is. Meld je op een computer aan bij **COROS Training Hub → Activity List → Export Data**. Kies **.TCX** en laat de export naar je eigen e-mailadres sturen. Zie [COROS Training Hub-export](https://support.coros.com/hc/en-us/articles/33125636125204-Bulk-Export-Historical-Activity-Data).
2. Open de export op je telefoon en pak een eventueel archief uit. Kies in FuelPlan één afzonderlijk `.tcx`-bestand van maximaal 8 MiB. Een GPX-bestand uit de [mobiele COROS-export](https://support.coros.com/hc/en-us/articles/360043975752-Exporting-Workout-Data-and-Uploading-to-3rd-Party-Apps) werkt hier niet. Enkel de extensie wijzigen helpt niet.
3. Controleer startuur, sport en duur. FuelPlan telt de rondetijden op. De duur kan verschillen van de verstreken tijd met pauzes. Bij ontbrekende rondeafstanden blijft de totale afstand onbekend. TCX groepeert sporten als Running, Biking of Other.

De import verwerkt het bestand in je browser. Je hoeft FuelPlan geen COROS-wachtwoord, gps-toegang of bluetoothtoegang te geven. De parser geeft enkel het starttijdstip, de sport, de duur en eventueel de afstand door. Het originele bestand en de e-mail kunnen wel routes en gezondheidsgegevens bevatten. Bewaar ze privé.

## Dubbele of mislukte import

Bij dezelfde starttijd, sport en actieve duur in seconden bewaart FuelPlan de eerste import. Dat geldt ook als je eerst FIT en daarna TCX kiest of omgekeerd. Bij een mogelijke overeenkomst controleer je het startuur en de duur. Koppel de activiteit aan de bijbehorende telefoonsessie om je genoteerde innames te bewaren. Staat dezelfde training al in de historiek zonder koppeloptie, kies dan **Annuleer**.

Controleer bij een fout of je FIT-bestand één sessie met een starttijd en timertijd bevat. Voor TCX heb je een starttijd met tijdzone en minstens één ronde met een duur nodig. Vraag een nieuwe export aan als het bestand beschadigd is.

## Validatie

De tests in `core/app/tests/unit/activityImport.test.ts`, `core/app/tests/unit/fitImport.test.ts` en `core/app/tests/e2e/mobile-plan.spec.ts` gebruiken synthetische TCX- en FIT-activiteiten. De extra browsertest in `core/app/tests/e2e/coros-realistic.spec.ts` maakt beide bestanden tijdens de test aan. Hij gebruikt de [FIT-structuur van Garmin](https://developer.garmin.com/fit/articles/file-types/activity.html) en [TCX v2](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd) met fictieve posities en hartslagwaarden.

De test importeert in beide volgordes twee rondes van 5 km met 122 meetpunten en een pauze van twee minuten. Verwacht resultaat na herladen is één training van 10 km en 60 actieve minuten. De test controleert ook de inhoud van de lokale browseropslag en de netwerkverzoeken tijdens de import. De export en het alarm op een fysiek COROS-horloge zijn nog niet getest.
