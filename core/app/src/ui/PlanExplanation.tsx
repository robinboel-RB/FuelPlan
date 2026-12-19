import type { CoachInput } from "@/engine/fuelingEngine";
import { drinkPlan, nutrition } from "@/engine/nutrition";
import type { FuelingCoreResult } from "@/types/fuelingCore";
import { Icon } from "./Navigation";

import {reason} from "@/engine/planAdvice";

const whole = (value: number) => Math.round(value).toLocaleString("nl-BE");

export function PlanExplanation({input, energy, saved}: {input: CoachInput; energy: FuelingCoreResult | null; saved:boolean}) {
  const minutes = input.segmentDurationMin;
  const food = nutrition(minutes,input.age,input.plannedCarbsPerHour,input);
  const grams = food.schedule.length * 30;
  const {drinkInterval,drinkMl} = drinkPlan(input);
  const drinks = drinkInterval ? Math.floor((minutes-1)/drinkInterval) : 0;
  const running = !input.sport || input.sport === "running";
  const keytel = energy?.timeline.reduce((sum, p)=>sum + p.keytelCorrectedKjMin / 4.184,0) || 0;
  const hrr = 100 * (input.heartRate - input.restingHrBpm) / (input.maxHrBpm - input.restingHrBpm);
  return <details className="fp-advice fp-details">
    <summary><Icon name="help" size={20}/>Waarom dit plan?</summary>
    <p>{reason(input)}</p>
    {grams > 0 && <p><strong>{grams} g gepland · gemiddeld {whole(grams * 60 / minutes)} g/u</strong><br/>
      Alleen de {food.schedule.length === 1 ? "portie" : "porties"} van 30 g vóór de finish {food.schedule.length === 1 ? "telt" : "tellen"} mee. Het gemiddelde kan daardoor lager liggen dan je ingestelde ritme.</p>}
    {input.age >= 18 && <>
      {drinks > 0 && <p>{drinkMl ? whole(drinks*drinkMl) + " ml voorzien, verdeeld over " + drinks + " momenten bij dorst." : "Je krijgt een dorstcheck zonder vast volume."} Alleen wat je bevestigt telt als inname.</p>}
      {input.sweatRateMlH && <p><strong>Gemeten zweetverlies · {whole(input.sweatRateMlH)} ml/u</strong><br/>
        Bij vergelijkbare omstandigheden verlies je over deze duur naar schatting {whole(input.sweatRateMlH*minutes/60)} ml. Je hoeft dit niet volledig aan te vullen. Drink op dorst.</p>}
      {input.ambientTempC > 24 && <p>Je plant bij {input.ambientTempC.toLocaleString("nl-BE")} °C. Kijk vooraf waar je kan drinken en gebruik alleen een zweetmeting in vergelijkbare warmte.</p>}
      {running && energy && energy.totalKcal > 0 ? <section className="fp-energy" aria-label="Geschat energieverbruik">
        <p className="fp-kicker">{saved ? "Jouw invoer" : "Voorbeeldprofiel"} · lopen</p>
        <h3>± {whole(energy.totalKcal)} actieve kcal</h3>
        <p>Op basis van gewicht, tempo, helling, ondergrond en duur (Minetti).{energy.grossKcal != null &&
          " Inclusief rustverbruik is dat ongeveer " + whole(energy.grossKcal) + " kcal."}</p>
        {hrr >= 0 && hrr <= 100 && <p>De ingevulde trainingspols van {input.heartRate} bpm komt overeen met {whole(hrr)}% van je hartslagreserve.
          {keytel > 0 && " De aparte hartslagschatting (Keytel) geeft " + whole(keytel) + " actieve kcal."}</p>}
        {energy.totalFatBurnedG != null && hrr >= 0 && hrr <= 100 && <p><strong>Indicatieve brandstofmix</strong><br/>
          Ongeveer {whole(energy.totalCarbsBurnedG)} g koolhydraten en {whole(energy.totalFatBurnedG)} g vet verbruikt volgens het model. Dit is een ruwe schatting uit je geplande pols. Je lichaam gebruikt ook eigen voorraden. Dit getal bepaalt je eetmeldingen niet.</p>}
      </section> : <p>{running ? "Je tijdschema werkt ook zonder energieschatting." : "Bij fietsen en triatlon gebruiken we de actieve tijd. De loopformule is hier niet van toepassing."}</p>}
      <p>De berekening gebruikt je geplande inspanning. Je hartslag tijdens de training verandert een lopend schema niet.</p>
    </>}
    <a className="fp-text-link" href="#settings">Pas je sportprofiel aan</a>
    <p>Voor gezonde volwassenen. Drink op dorst en test je porties op training. Ben je minderjarig of heb je een medische beperking? Bespreek je aanpak met je arts of sportdiëtist.</p>
    <a className="fp-text-link" href="https://www.ausport.gov.au/ais/nutrition/supplements/group_a/sports-foods2/sports-bar2">Richtlijnen voor sportvoeding</a>
  </details>;
}
