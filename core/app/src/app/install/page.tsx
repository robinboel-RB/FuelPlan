import type { Metadata } from "next";
import { Brand, Icon } from "@/ui/Navigation";
import "./install.css";

export const metadata: Metadata = {
  title: "FuelPlan 0.8.0 voor Android, Galaxy Watch, Garmin en COROS",
  description: "Download FuelPlan Test voor Android en stuur je plan vanuit de app naar je Galaxy Watch, Garmin of COROS-account."
};

const version = "0.8.0";
const phone = "FuelPlan-Android-Test-" + version + ".apk";
const watch = "FuelPlan-Galaxy-Watch-" + version + ".apk";
const helper = "https://play.google.com/store/apps/details?id=org.freepoc.wearinstaller2";

function Devices() {
  return <svg className="download-devices" viewBox="0 0 128 90" fill="none" aria-hidden="true">
    <g transform="rotate(-8,37,44)">
      <rect x="14" y="4" width="46" height="81" rx="10" stroke="#90b5ad" strokeWidth="2" fill="#101b1a"/>
      <rect x="30" y="9" width="14" height="3" rx="1.5" fill="#506763"/>
      <path d="M22 30h25M22 39h15" stroke="#cefa6a" strokeWidth="4" strokeLinecap="round"/>
      <path d="M22 50h29M22 57h22" stroke="#5d7972" strokeWidth="3" strokeLinecap="round"/>
      <rect x="21" y="66" width="32" height="10" rx="4" fill="#cefa6a"/>
    </g>
    <g transform="rotate(10,86,46)">
      <rect x="72" y="5" width="29" height="82" rx="6" fill="#324c47"/>
      <rect x="114" y="36" width="5" height="11" rx="2" fill="#90b5ad"/>
      <circle cx="86" cy="46" r="29" stroke="#90b5ad" strokeWidth="2" fill="#0b1312"/>
      <circle cx="86" cy="46" r="23" stroke="#29423d" strokeWidth="3"/>
      <path d="M86 23a23 23 0 1 1-19.92 34.5" stroke="#cefa6a" strokeWidth="3" strokeLinecap="round"/>
      <path d="M86 33c3 5 9 10 9 15a9 9 0 0 1-18 0c0-5 6-10 9-15Z" fill="#88d9fb"/>
      <path d="M81 48q0 3 3 4" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    </g>
  </svg>;
}

export default function AndroidInstall() {
  return <div className="download-shell">
    <header>
      <Brand href="/#home"/>
      <a href="/#home" className="fp-text-link"><Icon name="back" size={16}/>Webapp</a>
    </header>
    <main>
      <section className="fp-card download-intro">
        <div className="download-head">
          <div>
            <p className="fp-kicker">Testversie {version}</p>
            <h1 className="fp-title">FuelPlan voor Android</h1>
          </div>
          <Devices/>
        </div>
        <p className="fp-copy">Stuur je plan vanuit FuelPlan naar je Galaxy Watch, Garmin of COROS-account. Na de synchronisatie kan je zonder telefoon trainen.</p>
        <a className="fp-primary" href={"/apps/" + phone} download={phone}>
          <Icon name="install"/>Download voor Android
        </a>
        <p className="download-note">APK · 6,5 MB · buiten de Play Store</p>
        <ol className="download-steps">
          <li><div><h2>Installeer op je telefoon</h2>
            <p>Open de APK in Downloads en kies <strong>Installeren</strong>. <strong>FuelPlan Test</strong> staat naast versie 0.7.0 en heeft een eigen profiel en historiek. Laat je huidige app staan.</p>
          </div></li>
          <li><div><h2>Kies je horloge</h2>
            <p>Ga naar <strong>Horloges</strong> en kies je merk. Stel je plan in op <strong>Home</strong>. Bekijk hieronder wat je per horloge nodig hebt.</p>
          </div></li>
        </ol>
      </section>
      <section className="fp-card download-help" aria-label="Andere opties">
        <details className="fp-details">
          <summary><Icon name="watch"/>Alleen de Galaxy Watch installeren</summary>
          <p>De Galaxy Watch-app zit al in de Android-download. Kies <strong>Galaxy Watch installeren</strong> in FuelPlan Test. Gebruik op beide toestellen dezelfde versie. Voor een losse installatie op Wear OS verbind je beide toestellen met hetzelfde vertrouwde wifinetwerk.</p>
          <a className="fp-secondary" href={"/apps/" + watch} download={watch}>
            <Icon name="install"/>Download voor Galaxy Watch
          </a>
          <p>Laat dit bestand in <strong>Downloads</strong> staan. Open het enkel in de installatiehulp.</p>
          <ol className="download-steps">
            <li><div>Installeer <a href={helper} target="_blank" rel="noopener noreferrer">Wear Installer 2</a> van Malcolm Bryant op je telefoon.</div></li>
            <li><div>Op je horloge ga je naar <strong>Instellingen → Info horloge → Software-info</strong>. Tik vijf keer op <strong>Softwareversie</strong>. Zet in <strong>Ontwikkelaarsopties</strong> de ADB-foutopsporing en draadloze foutopsporing aan.</div></li>
            <li><div>Vul op het startscherm van Wear Installer 2 het IP-adres van je horloge in en tik op <strong>Done</strong>. Kies <strong>Pair with watch → Enable</strong>.</div></li>
            <li><div>Tik op je horloge bij draadloze foutopsporing op <strong>Nieuw apparaat koppelen</strong>. Vul in Wear Installer 2 de koppelcode in, gevolgd door een spatie en de koppelpoort. Tik op <strong>Done</strong>. Deel die code met niemand.</div></li>
            <li><div>Ga op je horloge één scherm terug. Vul de <strong>verbindingspoort</strong> naast het IP-adres in op het startscherm van Wear Installer 2. Die poort verschilt van de koppelpoort.</div></li>
            <li><div>Kies <strong>Custom APK → Downloads → {watch} → Install</strong>. Zet beide opties voor foutopsporing na afloop uit, ook bij een fout. Je kan de installatiehulp daarna verwijderen.</div></li>
          </ol>
          <p>Bekijk de <a href="https://developer.samsung.com/health/sensor/guide/connect-watch.html" target="_blank" rel="noopener noreferrer">schermbeelden van Samsung</a> of de <a href="https://freepoc.org/wear-installer-2-help-page/" target="_blank" rel="noopener noreferrer">uitleg van Wear Installer 2</a> als je menu verschilt.</p>
          <a className="fp-secondary" href="/?start=watch#log">Naar mijn plancode<Icon name="arrow" size={17}/></a>
        </details>
        <details className="fp-details">
          <summary>Garmin installeren en koppelen</summary>
          <p>Koppel je horloge met Garmin Connect. Kies hieronder één bestand voor je exacte Forerunner-model. De S- en Music-varianten zijn niet getest.</p>
          <p>Het <strong>gegevensveld</strong> volgt je gewone activiteit met gps. <strong>Solo</strong> registreert de training en je inname zonder gps-route.</p>
          <div className="download-garmin">
            {["255", "265", "965"].map(model => <div key={model}>
              <strong>Forerunner {model}</strong>
              <a className="fp-secondary" aria-label={"Gegevensveld voor Forerunner " + model}
                href={"/apps/garmin/FuelPlan-fr" + model + ".prg"} download>Gegevensveld</a>
              <a className="fp-secondary" aria-label={"Solo voor Forerunner " + model}
                href={"/apps/garmin/FuelPlanSolo-fr" + model + ".prg"} download>Solo</a>
            </div>)}
          </div>
          <ol className="download-steps">
            <li><div>Kopieer het PRG-bestand één keer via USB naar <strong>GARMIN/APPS</strong>. Koppel veilig los.</div></li>
            <li><div>Voeg het veld toe aan Lopen of Fietsen. Zet <strong>Waarschuwingen → Connect IQ → FuelPlan</strong> aan en open de veldinstellingen. Gebruik je Solo? Open dan FuelPlan Solo op het horloge.</div></li>
            <li><div>Kies <strong>Plan naar Garmin</strong> op Home in FuelPlan Test. Kies het veld of Solo, zoek je horloge en bevestig. Garmin Connect moet gekoppeld blijven tijdens de overdracht.</div></li>
            <li><div>Controleer binnen tien minuten <strong>Plancode → Van telefoon → Bewaren</strong> op je horloge. Start je gewone activiteit of Solo. Laat de telefoontimer uit.</div></li>
          </ol>
        </details>
        <details className="fp-details">
          <summary>COROS koppelen en synchroniseren</summary>
          <p>Je gebruikt de ingebouwde trainingsspeler van COROS. Je hoeft geen extra app op je horloge te installeren.</p>
          <ol className="download-steps">
            <li><div>Kies <strong>Plan naar COROS</strong> op Home. Kies je accountregio en meld je via <strong>COROS koppelen</strong> aan bij COROS. Sluit het inlogvenster. Bij verlopen toegang meld je je opnieuw aan.</div></li>
            <li><div>Kies in FuelPlan <strong>Naar kalender</strong> of <strong>Naar bibliotheek</strong>. Controleer de blokken en bevestig. Kijk bij twijfel eerst in COROS of de training al bestaat.</div></li>
            <li><div>Synchroniseer de kalender in de COROS-app of kies <strong>Send to Device</strong> in de bibliotheek. Controleer de blokken op je horloge.</div></li>
            <li><div>Zet <strong>Auto Advance</strong> aan. Zet Nutrition Alert en de telefoontimer uit. Start de opgeslagen training. Een blokwissel is je seintje. Onthoud zelf de porties.</div></li>
          </ol>
        </details>
        <details className="fp-details">
          <summary>Vorige versie 0.7.0</summary>
          <p>Gebruik deze bestanden samen als je bij de vorige versie wilt blijven. Versie 0.8.0 heeft een aparte historiek. Verwijder je bestaande app niet.</p>
          <a className="fp-secondary" href="/apps/FuelPlan-Android-0.7.0.apk" download>Android 0.7.0</a>
          <a className="fp-secondary" href="/apps/FuelPlan-Galaxy-Watch-0.7.0.apk" download>Galaxy Watch 0.7.0</a>
        </details>
        <details className="fp-details">
          <summary>Ander horloge</summary>
          <p>Kies <strong>Horloges → Ander horloge</strong> en controleer met de polstest of de meldingen van je telefoon aankomen.</p>
        </details>
        <details className="fp-details">
          <summary>Apple Watch met iPhone</summary>
          <p>Stel je training in met de app Work-out op je Apple Watch. Kies in FuelPlan <strong>Apple Watch</strong> voor de juiste tijdsblokken. De aparte FuelPlan-app voor Apple is nog niet in de App Store beschikbaar.</p>
          <a className="fp-secondary" href="/?start=watch#log">Horloges openen</a>
        </details>
        <details className="fp-details">
          <summary>Android blokkeert de installatie</summary>
          <p>Controleer eerst of je het bestand hier hebt gedownload. Vraagt Android toestemming voor deze bron? Geef die alleen voor deze installatie en zet ze daarna weer uit. Laat Play Protect aan.</p>
          <p>Kan je niet bijwerken? Verwijder je vorige app niet zomaar. Daarmee kan je lokale trainingen verliezen. Je kan de webapp blijven gebruiken.</p>
        </details>
        <details className="fp-details">
          <summary>Mijn bestaande plan overnemen</summary>
          <p>Stel je plan in FuelPlan Test opnieuw in op Home. De bestaande webkoppeling opent versie 0.7.0. Ga daarvoor in de webapp naar <a href="/?start=watch#log">Horloges</a>. Kies bij Galaxy Watch <strong>Plan naar de Android-app</strong> of bij Garmin en COROS <strong>Verder in de Android-app</strong>. Controleer je plan en bevestig in de app. Je historiek en profiel uit de webapp blijven in deze browser.</p>
          <p>Rond een lopende webtraining af voor je een andere timer start. Gebruik één bron voor je meldingen.</p>
        </details>
      </section>
      <a href="/?start=phone#log" className="fp-text-link download-browser">Webapp en meldingen instellen<Icon name="arrow" size={17}/></a>
    </main>
  </div>;
}
