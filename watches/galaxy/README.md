# FuelPlan voor Android en Galaxy Watch

## Eén download op je telefoon

### Android-testversie voor Garmin en COROS

Bouw met `gradle :phone:assembleDebug -PfuelPlanPreview` of gebruik het CI-artifact **FuelPlan-Android-Test-0.8.0**. Pak de zip uit en installeer alleen de telefoon-APK. **FuelPlan Test** draait naast de geïnstalleerde versie. De testapp heeft een eigen profiel en historiek. Voor Garmin en COROS is er geen Wear OS-installatie nodig. Laat de bestaande Galaxy Watch-installatie staan.

1. Kies bij **Horloges** het merk en **Op horloge**. Stel op Home de sport, duur en ritmes in. Tik op **Plan naar Garmin** of **Plan naar COROS**. Controleer het schema. Gebruik één meldingsbron en laat de telefoontimer uit.
2. **Garmin** gebruikt de [Connect IQ Mobile SDK](https://developer.garmin.com/connect-iq/core-topics/mobile-sdk-for-android/) in FuelPlan. Koppel het horloge eerst met Garmin Connect. Installeer op het juiste model het [gegevensveld](../garmin/README.md) of [Solo](../garmin/standalone/README.md). Open die bestemming voor de start, kies dezelfde bestemming op de telefoon en tik op **Zoek verbonden horloges**. Kies je horloge, bevestig verzending en kies op je Garmin binnen tien minuten **Plancode → Van telefoon → Bewaren**. Bekijk de sport en de code. Start de gewone activiteit met het veld of start Solo. Je hebt geen losse FuelPlan-zender nodig.
3. **COROS** gebruikt de [persoonlijke COROS-koppeling](https://github.com/coroslab/COROS-MCP/blob/main/skill/coros_mcp_login_gateway/scripts/coros_mcp_login.py). Kies je accountregio en **COROS koppelen**. Geef in het systeemvenster toestemming en sluit het. Kies daarna in FuelPlan **Naar kalender** met de gewenste datum, of **Naar bibliotheek**. Bevestig een training zonder intensiteitsdoel. Controleer de training in COROS en [synchroniseer de kalender of kies Send to Device](../../docs/COROS.md). Controleer de blokken op het horloge, schakel Nutrition Alert uit en Auto Advance in en start de opgeslagen training. Blokwissels zijn de signalen. Er is geen afzonderlijke FuelPlan-app op dit horloge.
4. Ontbreekt een bevestiging, controleer eerst het horloge of de COROS-account voor je opnieuw verstuurt. Een antwoord van de telefoon of de account bevestigt geen ontvangst op de pols.

De nieuwe internetmachtiging op de telefoon dient voor de rechtstreekse COROS-verbinding. Aanmelden gebeurt buiten FuelPlan via OAuth met PKCE en een tijdelijk lokaal terugkeeradres. Bewaar geen wachtwoord in FuelPlan. De app bewaart de hernieuwbare toegang versleuteld via Android Keystore. **COROS loskoppelen** verwijdert die toegang lokaal en laat de eerder gemaakte trainingen staan. Bij verlopen toestemming meld je je opnieuw aan. Alleen de gekozen training gaat bij bevestiging naar COROS. De kalenderdatum volgt de tijdzone van je account. De app leest geen trainingshistoriek uit COROS.

### Galaxy Watch installeren met de bestaande versie

De zelfstandige Android-app 0.7.0 bevat de Wear OS-app. Voor de installatie op het horloge gebruik je tijdelijk de Android-app [Wear Installer 2 van Malcolm Bryant](https://play.google.com/store/apps/details?id=org.freepoc.wearinstaller2). Gebruik hiervoor je eigen vertrouwde wifi. De telefoon en het horloge horen op hetzelfde netwerk te zitten. Voor oudere Tizen-horloges is de Wear OS-app niet geschikt.

1. Open op je telefoon [FuelPlan installeren](https://app-phi-flame-83.vercel.app/install) en kies **Download voor Android**. Tik op het bestand in Downloads en kies **Installeren** of **Bijwerken**. Beperk eventuele toestemming voor deze bron tot de installatie. Laat Play Protect aan.
2. Open FuelPlan en kies **Galaxy Watch installeren → Bewaar in Downloads**. Het horlogebestand wordt lokaal uit de getekende telefoonapp gehaald. Installeer dat bestand niet op je telefoon. Heb je enkel de horlogeapp nodig, download ze dan rechtstreeks via **Alleen de Galaxy Watch installeren**.
3. Volg de vier schermen in FuelPlan. Ga op je horloge naar **Instellingen → Info horloge → Software-info** en tik vijf keer op **Softwareversie**. Zet bij Ontwikkelaarsopties ADB-foutopsporing en Draadloze foutopsporing aan. Zo kan het hulpprogramma je horloge beheren.
4. Vul in Wear Installer 2 het IP-adres van de Watch in en kies **Done**. Kies op Wear OS 4 of hoger **Pair with watch → Enable** en op je horloge **Nieuw apparaat koppelen**. Vul in de installatiehulp de code, een spatie en de koppelpoort in. Deel deze gegevens nooit met anderen. FuelPlan vraagt ze niet.
5. Na **Pairing successful** ga je op je horloge één scherm terug. Gebruik nu de verbindingspoort van dat scherm bij het IP-adres in Wear Installer 2. Kies **Custom APK → Downloads → FuelPlan-Galaxy-Watch-0.7.0.apk → Install**.
6. Schakel beide opties voor foutopsporing meteen weer uit, ook bij een fout. Je kan de koppeling voor foutopsporing vergeten en de installatiehulp verwijderen. Open FuelPlan op je horloge en kies op je telefoon **Controleer verbinding**. Dat controleert of er één horloge met de juiste FuelPlan-functie in de buurt is. Het is geen bewijs dat een seintje je pols bereikt.

[Samsung toont de schermen op het horloge](https://developer.samsung.com/health/sensor/guide/connect-watch.html). De [uitleg van Wear Installer 2](https://freepoc.org/wear-installer-2-help-page/) licht de twee poorten toe. Een webpagina kan de bevestiging op je toestel niet overnemen. Er is geen publieke Play Store-versie van FuelPlan.

## Trainen zonder browser

* **Profiel** vraagt je leeftijd voor eet- en drinkmeldingen. Vul naar keuze je lichaamsgegevens, hartslag, training, terrein en geteste porties in. Met twee wegingen, de trainingsduur en je vochtinname en urineverlies kan je je zweetverlies schatten. Enkel de gekozen uitkomst in ml/u komt in je profiel terecht. Alle berekeningen gebeuren op je telefoon.
* **Home** bewaart je loop- en fietsinstellingen apart. Kijk voor het vertrek je intensiteit en de tijdlijn na. Groen geeft de eetmomenten aan, blauw de drinkmomenten. Open **Waarom dit plan?** voor de reden, geplande porties en bij het lopen een [energieschatting](../../docs/SPORTVOEDING.md). Bij een wijziging stuur je het plan opnieuw naar je horloge. Je persoonlijke metingen blijven op je telefoon.
* **Horloges → Galaxy Watch → Op horloge** biedt de plancode en de overdracht via Google Play-services. Start voor je training maar één timer. Bij een zelfstandige horlogetraining laat je de timer op de telefoon uit.
* **Historiek** bewaart resultaten lokaal. Na afloop kies je op het horloge **Deel resultaat** en in de Android-app **Horloges → Galaxy Watch → Resultaat van horloge halen → Haal resultaat op**. Controleer de samenvatting en kies **Bewaar in Historiek**.
* Wil je een bestaand plan uit de webapp overnemen? Kies daar **Horloges → Zonder telefoon trainen → Galaxy Watch → Plan naar de Android-app**. Bevestig het voorstel op je telefoon. Profiel en eerdere webtrainingen blijven in de browser. Een link kan geen training starten of je horloge aanpassen.

## Een ander horloge op Android

Bij **Garmin** en **COROS** kies je **Op horloge** om je plan vooraf klaar te zetten. De Android-app kiest de instructies voor een vast ritme of voor een volledige training met tijdsblokken. Je kan de blokken en de geplande porties kopiëren. Garmin biedt ook een lokale FIT-export. Volg de handleiding voor [Garmin](../garmin/README.md) of [COROS](../../docs/COROS.md). De knop op Home gebruikt je bewaarde route voor het gekozen merk.

Kies **Via telefoon** voor doorgestuurde meldingen. Bij **Ander horloge** is dat de enige optie. Gebruik **Test op mijn horloge** om de ontvangst te controleren. Deze route vereist dat je je telefoon bij je houdt. Er wordt geen app op het horloge geïnstalleerd.

## Autostart op de Galaxy Watch

1. Controleer in de Android-app bij **Horloges → Galaxy Watch** of je toestel bereikbaar is. Je kan ook de plancode van de [webversie](https://app-phi-flame-83.vercel.app/?start=watch#log) gebruiken als je alleen de horlogeapp hebt.
2. Kies op Home je sport, duur en ritme. Tik op het horloge in FuelPlan op **Plancode → Bekijk plan → Overnemen**. Vergelijk je schema. De code bevat alleen de duur en beide intervallen met een eventuele drinkportie. De controlecijfers helpen tikfouten herkennen. Je sport kies je op het horloge.
3. Kies **Autostart → Lopen of Fietsen → 18+ · Inschakelen**. Geef de gevraagde rechten en controleer het gekozen profiel. Voor een nieuw plan herhaal je stap 2 en 3. De telefoon past het plan op de pols nooit vanzelf aan.
4. Start de sport op je horloge. Bij **FuelPlan gestart** loopt het plan. Controleer de [eerste test](../../docs/POLSTEST.md) voordat je op de meldingen vertrouwt. Pauzeer en hervat ook in FuelPlan. Als een eindsignaal uitblijft, stop je op de pols via **Pauze → Afronden**.
5. Een ontvangen eindsignaal sluit de timer af. Je plan blijft klaar voor de volgende training. De laatste tien resultaten blijven op het horloge onder **Vorige trainingen**. De optionele Android-app is alleen nodig voor de overdracht van resultaten of als alternatief voor de plancode.

De app vraagt [passieve trainingsstatus](https://developer.android.com/reference/androidx/health/services/client/PassiveMonitoringClient) op het horloge. Alleen een nieuwe, actieve training van een andere app met een bekend, passend sporttype en een starttijd van maximaal twee minuten geleden telt. Lopen omvat ook de loopband, fietsen omvat ook hometrainer en mountainbike. Deze koppeling leest geen hartslag, locatie of privémeldingen. De timer verwerkt bij de start de verstreken seconden. Hij stopt bij een passieve status of slaap. Bij herstart van het horloge wordt de luisterfunctie opnieuw geregistreerd en wordt een onderbroken automatische training afgesloten. Een lopende manuele timer houdt voorrang.

Wear OS en de sportapp moeten de [status en het sporttype](https://developer.android.com/reference/androidx/health/services/client/data/UserActivityInfo) delen. De app controleert wat het toestel ondersteunt. Dat garandeert geen tijdige signalen van Samsung Health. Bij een ontbrekende startmelding open je FuelPlan en controleer je eerst de timer. Staat hij stil, start hem dan op het horloge. Gebruik telkens één bron voor seintjes.

## Optionele overdracht via Android

De Android-app kan nu je eet- én drinkritme naar de zelfstandige timer sturen. Samenvallende momenten geven één melding. Je bevestigt eten en drinken apart, kan pauzeren en neemt na afloop je bevestigde innames mee naar Historiek. De overdracht loopt via Google Play-services. Het trainingsschema werkt na ontvangst op het horloge zelf.

De doeltoestellen zijn [Galaxy Watch4 en latere Galaxy Watches met Wear OS](https://developer.samsung.com/galaxy-watch-tizen/notice.html) vanaf API 30. De koppeling vraagt een Android-telefoon vanaf API 26 die aan de vereisten van je horloge voldoet. De testapps horen bij dezelfde build en ondertekening. De oudere Tizen-horloges ondersteunen deze app niet. Fysieke controle blijft nodig.

### Plan overdragen met twee apps

1. Koppel je horloge aan je telefoon en zet bluetooth en automatische tijd aan. Installeer op beide toestellen de bijbehorende testapp uit dezelfde build van versie 0.7.0. De telefoonapp bevat het horlogebestand.
2. Open de Android-app. Maak op Home je plan van 15 tot 720 hele minuten. Als volwassene kan je voor een training langer dan 75 minuten 30 g om de 30 of 60 minuten kiezen. Drinkmeldingen kan je apart instellen op 15, 20, 30 of 60 minuten. Kies een dorstcheck of je eigen vooraf geteste portie. De app laat voor dit schema maximaal 600 ml per uur toe. Dit is een softwaregrens.
3. Kies **Horloges → Galaxy Watch → Plan naar Galaxy Watch**. Laat de telefoontimer uit. Op je horloge kies je **Van telefoon**. Laat dat scherm open. Controleer het voorstel op de telefoon en kies binnen 60 seconden **Stuur naar mijn horloge**.
4. Ontvangst betekent dat je horloge het voorstel toont. Alleen **Overnemen** op het horloge vervangt je instellingen. Tik binnen 60 seconden of kies **Annuleren**. Een lopende of gepauzeerde sessie blokkeert de overdracht.
5. Kies **Autostart** zoals hierboven, of werk met de manuele timer. Kies daarvoor op het horloge **Ook achtergrond** voor een seintje als het scherm slaapt. Geef toestemming voor meldingen. Zie je **Exacte alarmen toestaan**, dan kan je die speciale toegang inschakelen voor een betere timing. Controleer de status bovenaan vóór je op **Start** tikt.
6. Laat je telefoon pas achter nadat je de instellingen en trillingen op je eigen toestel hebt getest. De browser leest de toestand van het horloge niet uit. Pauzeer en hervat ook in FuelPlan.

### Tijdens en na de training

* **30 g genomen** en **Gedronken** of de getoonde hoeveelheid registreren alleen wat je zelf aantikt. Bij één gecombineerde melding kan je elk onderdeel apart bevestigen. Tik op de achtergrondmelding om de knoppen te zien. Je kan ook overslaan. Een gemist moment wordt nooit als inname geteld of ingehaald.
* **Pauze** bevriest de actieve tijd en sluit openstaande meldingen. **Hervat** neemt het resterende plan over. **Volgende overslaan** slaat één toekomstig moment over. **Seintjes uit** laat de timer lopen.
* De timer stopt bij de geplande duur. Voor een vroegere finish kies je **Pauze → Afronden**. Controleer de totalen en kies **Deel resultaat**. Tik binnen 60 seconden op **Haal resultaat op** in het overdrachtsscherm van de Android-app. Kies **Bewaar in Historiek** om het resultaat lokaal bij te houden. Je hoeft geen nieuw plan te sturen.
* Optioneel voor de webversie. Kies **Kopieer resultaatcode**, plak de code in Chrome bij **Training van je horloge bewaren** en controleer de samenvatting vóór je ze bewaart. De code bevat starttijd, actieve duur, schema en bevestigde hoeveelheden. Het klembord kan op je telefoon zichtbaar zijn. Deel de code alleen waar je deze gegevens wil bewaren. Een tweede import van dezelfde code maakt geen duplicaat.
* **Reset** wist het resultaat op het horloge. Wacht hiermee tot je de training in Historiek ziet. De losse timer heeft geen GPS of hartslagkoppeling. Een FIT- of TCX-activiteit kan je nadien lokaal koppelen.

### Timing en manuele bediening

Je kan ook rechtstreeks op het horloge een timer starten. **Stille timer** is standaard en is de stand voor wie jonger is dan 18. Volwassenen met een eigen plan kunnen **Voorgrond** of **Ook achtergrond** kiezen en hun intervallen manueel instellen. Op de pols kan je een dorstcheck om de 30 minuten kiezen. Voor andere drinkritmes neem je de plancode over of stuur je het schema vanuit de Android-app.

* Op de [voorgrond](https://developer.android.com/training/wearables/always-on) probeert de app één korte trilling te geven zodra een moment begint. Een verlopen seintje wordt niet opnieuw afgespeeld.
* Op de achtergrond gebruikt de app [lokale Android-alarmen](https://developer.android.com/develop/background-work/services/alarms). Met toestemming gebruikt ze een exact alarm. Bij ontbrekende speciale toegang plant ze een minder precies alarm en toont ze een waarschuwing. Bij geweigerde [meldingen](https://developer.android.com/develop/ui/compose/notifications/notification-permission) blijft alleen de voorgrondstand beschikbaar. Controleer het kanaal **Plancontrole**.
* Batterijbesparing, niet storen, geforceerd afsluiten en het intrekken van toestemmingen kunnen de timing en trillingen beïnvloeden. Controleer de werking op een oefentraining met het scherm uit. Elke bevestiging vervalt na maximaal twee minuten of bij de finish. De voorgrond en achtergrond gebruiken dezelfde teller.
* De timer gebruikt [elapsedRealtime](https://developer.android.com/reference/android/os/SystemClock#elapsedRealtime()). Na een herstart controleer je de laatst bewaarde tijd en hervat je zelf. Tijd sinds het laatste bewaarmoment kan ontbreken.

### Technische koppeling

De [Chrome-intent](https://developer.chrome.com/docs/android/intents) richt zich op pakket `be.fuelplan.watch`. De link voor de horlogeoverdracht bevat alleen duur, eetinterval, drinkinterval en volume. De link voor Home bevat ook de sport. Elke website kan zo'n link aanbieden. Controleer daarom het voorstel. Bij een te oude app of een ontbrekende koppeling blijf je bij de telefoontimer.

De Android-app zoekt [één nabije installatie](https://developer.android.com/training/wearables/data/discover-devices) via de [Wear OS Data Layer](https://developer.android.com/training/wearables/data/overview). `fuelplan_timer_v2` identificeert de nieuwe ontvanger. De oudere v1-link met uitsluitend duur en eetritme blijft leesbaar. [MessageClient.sendRequest](https://developers.google.com/android/reference/com/google/android/gms/wearable/MessageClient) stuurt een kort verzoek naar `/fuelplan/timer/v1`. Het horloge weigert berichten ouder dan 15 seconden of meer dan vijf seconden in de toekomst. Verzoeken starten nooit de timer. De telefoon wacht maximaal 15 seconden op antwoord.

De terugweg via `/fuelplan/timer/v1/result` is alleen beschikbaar terwijl het scherm **Deel resultaat** open is na afronding. De Android-app en de browser controleren grenzen en de bevestigde porties vóór de lokale import. Beschouw een geplakte tekstcode als handmatig ingevoerde gegevens. Er is geen achtergrondwachtrij, live synchronisatie, serveropslag of automatische Samsung Health-import.

## Ondertekende testbestanden voor de website

De directe download en de Play Store vereisen aparte builds. De publieke testdownload bevat geen sleutel of debugfuncties. Gebruik voor updates dezelfde ondertekening als de vorige testversie. Laat apksigner interactief om de wachtwoorden vragen. Bewaar de sleutel buiten de broncode. Plaats uitsluitend de twee geverifieerde APK-bestanden in `core/app/public/apps/`. Kies bij een nieuwe versie twee nieuwe versiecodes, pas bestandsnamen en de installatiepagina aan en controleer de hash van beide downloads.

```sh
gradle :assembleRelease
mkdir -p phone/build/pairedAssets build/paired
watch=phone/build/pairedAssets/FuelPlan-Galaxy-Watch-0.7.0.apk
phone=build/paired/FuelPlan-Android-0.7.0.apk
tools="$ANDROID_HOME/build-tools/35.0.0"
"$tools/apksigner" sign --ks "$KEYSTORE" --out "$watch" build/outputs/apk/release/*-unsigned.apk
gradle :phone:assembleRelease
"$tools/apksigner" sign --ks "$KEYSTORE" --out "$phone" phone/build/outputs/apk/release/*-unsigned.apk
python3 verify-pair.py "$tools" "$phone" "$watch"
```

Het hulpprogramma controleert de pakketnaam, versies, apparaattypes, ondertekeningen en of de ingesloten APK byte voor byte overeenkomt. Voor een afzonderlijke Play-release gebruik je een schoon project zonder `pairedAssets` en aparte appbundels voor telefoon en Wear OS.

## Bouwen en testen

Gebruik JDK 17, Android SDK 35 en Gradle 8.11.1. Dit project bevat geen wrapper. Zie [AGP 8.9](https://developer.android.com/build/releases/agp-8-9-0-release-notes) en [de Wear OS-manifestvereisten](https://developer.android.com/training/wearables/packaging).

```sh
gradle :assembleDebug :phone:assembleDebug :testDebugUnitTest :phone:testDebugUnitTest :lintDebug :phone:lintDebug
adb devices
adb -s "$WATCH_SERIAL" install -r build/outputs/apk/debug/*-debug.apk
adb -s "$PHONE_SERIAL" install -r phone/build/outputs/apk/debug/*-debug.apk
```

Gebruik de serienummers uit `adb devices`. In **FuelPlan CI** kun je ook de archieven **FuelPlan-Galaxy-Watch-debug** en **FuelPlan-Android-phone-debug** uit dezelfde geslaagde run downloaden. De testbestanden blijven zeven dagen beschikbaar. Een andere ondertekening kan een update blokkeren. Verwijderen wist lokale gegevens.

```sh
mkdir -p build/check
javac -d build/check src/main/java/be/fuelplan/watch/Plan.java shared/be/fuelplan/watch/Transfer.java tests/PlanTest.java tests/TransferTest.java
java -cp build/check be.fuelplan.watch.PlanTest
java -cp build/check be.fuelplan.watch.TransferTest
```

Controleer op een gekoppeld testpaar ook een sessie van 95 minuten met eten om de 30 en drinken om de 20 minuten. Verwacht één gecombineerd seintje op minuut 60. Test weigeren, verlopen, pauzeren, het scherm vergrendelen, heropenen, tweemaal aanraken, vroeg afronden en tweemaal dezelfde resultaatcode importeren. Controleer de kleine ronde schermmaat, grote letters en TalkBack.
