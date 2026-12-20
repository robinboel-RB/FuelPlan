# FuelPlan 0.8.0 bijwerken vanaf 0.7.0

Dit pakket is uitsluitend voor de beheerder die versie 0.7.0 heeft ondertekend.
De twee ongetekende bestanden zijn niet installeerbaar. Gebruik geen nieuwe sleutel.
Het pakket voor de telefoon blijft `be.fuelplan.watch` met versiecode 16, dat voor
Wear OS krijgt code 17. De eerdere codes waren 14 en 15. De aparte app
`be.fuelplan.watch.preview` blijft buiten deze update.

## Lokaal ondertekenen

Gebruik het CI-artifact van de gecontroleerde commit op een vertrouwde computer
met Python 3, Java en Android SDK Build Tools 35.0.0. Pak het uit in een lege map.
Controleer eerst de bestanden uit het archief en daarna het certificaat.
Het programma leest de wachtwoorden via de standaardprompt van apksigner.
Bewaar de sleutel en wachtwoorden buiten Git, chat en de downloadmap.

```sh
sha256sum -c SHA256SUMS
python3 sign_update.py --tools "$ANDROID_HOME/build-tools/35.0.0" --keystore "$KEYSTORE"
```

Gebruik bij meerdere vermeldingen ook `--alias` met de juiste sleutelnaam.
Het script ondertekent eerst de horloge-app en geeft geen bestanden vrij
als het certificaat afwijkt van dat van de gepubliceerde 0.7.0.
Het voegt de ondertekende horloge-app toe aan de telefoon-APK, controleert
de uitlijning, ondertekent de telefoon-APK en controleert beide APK's opnieuw.
De uitvoermap is `FuelPlan-0.8.0`. De verwachte SHA-256-vingerafdruk is
`f02074880c587b3eccdb555763d210fe6aff7fea001c36561c4835d04c50d578`.

## Controle vóór verspreiding

1. Installeer op een testtelefoon de originele FuelPlan 0.7.0 van de website.
   Vul fictieve gegevens in. Bewaar een proeftraining en feedback. Stop alle timers.
2. Open de ondertekende telefoon-APK. Android moet aanbieden om FuelPlan bij te
   werken. Annuleer bij een conflict of een voorstel tot verwijderen.
3. Controleer Profiel, beide sportplannen, Historiek en feedback na twee keer
   openen. De versie gebruikt dezelfde bestanden voor profiel en historiek.
4. Werk een gekoppelde Galaxy Watch zo nodig bij met de bijbehorende APK.
   Een Garmin- of COROS-gebruiker heeft alleen de telefoonupdate nodig.
5. Verspreid alleen de twee gecontroleerde, ondertekende APK's. Verwijder
   de bestaande installatie niet en wis geen appgegevens. Gegevens in de
   afzonderlijke app FuelPlan Test worden niet samengevoegd.
