import type { CoachInput } from "./fuelingEngine";
import {drinkPlan} from "./nutrition";

export function reason(input: CoachInput) {
  const d = input.segmentDurationMin;
  if (input.age < 18) return "Onder 18 jaar blijft de timer stil.";
  if (d <= 75) return "Tot en met 75 minuten plant FuelPlan geen volledige portie van 30 g.";
  if (input.plannedCarbsPerHour === 0) return "Je hebt de eetmeldingen uitgezet.";
  if (input.plannedCarbsPerHour != null) return "Je kiest zelf het ritme. Dat krijgt voorrang op de automatische instelling.";
  if (input.testedCarbs === 30) return "Je hebt 30 g per uur getest. We houden het bij één portie per volledig uur.";
  if (input.effort === "easy") return "Je koos een rustige inspanning. Het automatische ritme blijft op één portie per uur.";
  if (d > 150) return "Bij meer dan 150 minuten gebruikt de app standaard een halfuur tussen twee porties.";
  if (input.testedCarbs === 60 && ((input.effort === "hard" && d >= 90) || (input.effort === "steady" && d >= 120)))
    return "Met je geplande intensiteit en je geteste 60 g per uur past de app het ritme aan naar één portie per halfuur.";
  return "Op basis van je duur krijg je standaard één eetmoment per uur. Je kan je intensiteit en geteste hoeveelheden toevoegen in Profiel.";
}

export function planCaution(input: CoachInput) {
  const {drinkMl,drinkInterval} = drinkPlan(input);
  const warnings = [];
  if (input.sweatRateMlH && drinkMl && drinkInterval < input.segmentDurationMin &&
      60 * drinkMl > input.sweatRateMlH * drinkInterval)
    warnings.push("Je drinkritme ligt boven je gemeten zweetverlies. Kies een dorstcheck of een kleinere portie.");
  if (input.age >= 18 && input.segmentDurationMin > 75 && input.plannedCarbsPerHour === 60 && input.testedCarbs === 30)
    warnings.push("Je eigen eetritme ligt boven de 30 g/u die je getest hebt.");
  return warnings.join(" ");
}
