package be.fuelplan.watch;

import java.util.Map;

/**
 * Local active-time planner. See docs/SPORTVOEDING.md. Reference values are
 * shared with the Python minute model; missing measurements stay unknown.
 */
final class PersonalModel {
    private final Map<String, ?> fields;
    final String effort;
    final int tested, age, sweat;
    final double temp, weight, hr, hrr;
    final double activeKcal, restingKcal, keytelKcal, carbsUsed, fatUsed;

    private double read(String key,double low,double high) {
        try {
            double value = Double.parseDouble(String.valueOf(fields.get(key)));
            if (value >= low && value <= high) return value;
        } catch (NumberFormatException ignored) { }
        return Double.NaN;
    }
    private double or(String key,double low,double high,double fallback) {
        double n = read(key,low,high);
        return Double.isFinite(n) ? n : fallback;
    }

    /** PhonePlan uses minutes per portion, unlike the web rate in grams/hour. */
    static int chooseInterval(int duration,int manual,Map<String,?> p) {
        if (manual != PhonePlan.AUTO) return manual;
        Object effort = p.get("effort");
        String tested = String.valueOf(p.get("testedCarbs"));
        if ("easy".equals(effort) || "30".equals(tested)) return 60;
        boolean trained = "60".equals(tested) && (("hard".equals(effort) && duration >= 90)
            || ("steady".equals(effort) && duration >= 120));
        return duration > 150 || trained ? 30 : 60;
    }

    PersonalModel(PhonePlan plan, Map<String,?> data) {
        fields = data;
        effort = String.valueOf(data.get("effort"));
        tested = (int)or("testedCarbs",30,60,0);
        sweat = (int)or("sweatRateMlH",50,4000,0);
        age = (int)or("age",16,90,0);
        weight = read("weightKg",35,220);
        temp = read("ambientTempC",-25,55);
        hr = read("heartRate",40,240);
        double rest = read("restingHrBpm",30,120), max = read("maxHrBpm",90,240);
        hrr = max > rest && hr >= rest && hr <= max ? (hr-rest)/(max-rest) : Double.NaN;
        double pace = read("paceSec",120,1200);
        if (plan.cycling || age<18 || !Double.isFinite(weight) || !Double.isFinite(pace)) {
            activeKcal = restingKcal = keytelKcal = carbsUsed = fatUsed = Double.NaN;
            return;
        }

        // Minetti's grade polynomial in J/kg/m. Uphill and downhill are signed.
        double slope = or("slopePct",-45,45,0)/100.0;
        double cost = (((((155.4*slope - 30.4)*slope - 43.3)*slope + 46.3)*slope + 19.5)*slope + 3.6);
        double base = 60.0 / pace * cost * weight * or("terrainFactor",1,1.6,1);
        double vertical = (.01*or("cumulativeAscentM",0,20000,0)+.02*or("cumulativeDescentM",0,20000,0))/300;
        double totalKj = 0;
        for (int minute=1;minute<=plan.duration;minute++) {
            double hours = minute/60.0;
            double time = Math.min(.10,.005*Math.min(hours,12)+.0025*Math.max(0,hours-12));
            totalKj += base * (1 + Math.min(.25,time+vertical*minute/plan.duration));
        }
        activeKcal = totalKj / 4.184;
        double share = Math.max(0, Math.min(1,(.7+.3*hrr-.707)/.293));
        carbsUsed = totalKj * share / 17.6;
        fatUsed = totalKj * (1-share) / 39.4;

        double fat = read("bodyFatPct",3,60), height = read("heightM",1.2,2.3);
        boolean male = "male".equals(data.get("gender")), female = "female".equals(data.get("gender"));
        double restingDay = Double.isFinite(fat) ? 370 + 21.6 * weight * (1-fat/100)
            : male || female ? 10*weight + 625*height - 5*age + (male ? 5 : -161) : Double.NaN;
        restingKcal = restingDay * plan.duration / 1440.0;
        double pulse = hr * (1-.0015*(Double.isFinite(temp) ? Math.max(0,temp-24) : 0));
        double vo2 = read("vo2MaxMlKgMin",20,90);
        double gross;
        if (!male && !female) gross = Double.NaN;
        else if (Double.isFinite(vo2)) gross = male
            ? -95.7735 + .6344*pulse + .3942*weight + .2713*age + .4044*vo2
            : -59.3954 + .4498*pulse + .1032*weight + .2735*age + .3802*vo2;
        else gross = male
            ? -55.0969 + .6309*pulse + .1988*weight + .2017*age
            : -20.4022 + .4472*pulse - .1263*weight + .0740*age;
        keytelKcal = Math.max(0,gross*plan.duration/4.184 - restingKcal);
    }

    String warning(PhonePlan p) {
        String caution = p.interval == 30 && tested == 30
            ? "Je eigen eetritme ligt boven de 30 g/u die je getest hebt." : "";
        if (sweat>0 && p.drinks()>0 && p.ml*60>sweat*p.drink)
            caution += (caution.isEmpty() ? "" : "\n") + "Je drinkritme ligt boven je gemeten zweetverlies. Kies een dorstcheck of een kleinere portie.";
        return caution;
    }

    String explanation(PhonePlan p, int mode) {
        StringBuilder text = new StringBuilder();
        if (p.duration<=75) text.append("Tot en met 75 min plant FuelPlan geen volledige portie van 30 g.");
        else if (mode==0) text.append("Je hebt de eetmeldingen uitgezet.");
        else if (mode!=PhonePlan.AUTO) text.append("Je hebt zelf het ritme gekozen. Dit krijgt voorrang.");
        else if (tested==30) text.append("Je hebt 30 g per uur getest. Je krijgt maximaal één portie per uur.");
        else if ("easy".equals(effort)) text.append("Je koos een rustige inspanning. Het ritme blijft op één portie per uur.");
        else if (p.duration>150) text.append("Bij meer dan 150 minuten laat de app standaard een halfuur tussen twee porties.");
        else if (p.interval==30) text.append("Je koos een zwaardere of langere training en hebt 60 g per uur getest. De app laat een halfuur tussen twee porties.");
        else text.append("Voor deze duur krijg je standaard één eetmoment per uur. Geef je inspanning en geteste hoeveelheid op in Profiel.");
        if (p.count()>0) text.append("\n\n").append(p.count()*30).append(" g gepland · gemiddeld ")
            .append(Math.round(p.count()*1800.0/p.duration)).append(" g/u. Alleen porties vóór de finish tellen mee.");
        if (p.drinks()>0) text.append("\n\n").append(p.ml>0 ? (p.ml*p.drinks())+" ml voorzien bij dorst." : "Dorstchecks zonder vast volume.");
        if (sweat>0) text.append("\n\nZweetverlies · ").append(sweat).append(" ml/u. Bij vergelijkbare omstandigheden ongeveer ")
            .append(Math.round(sweat*p.duration/60.0)).append(" ml over deze duur. Dit is geen drinkdoel. Drink op dorst.");
        if (temp>24) text.append("\n\nWarm weer gepland. Kijk vooraf waar je kan drinken en gebruik een zweetmeting bij vergelijkbare warmte.");
        if (Double.isFinite(hrr)) text.append("\n\nJe geplande hartslag komt overeen met ").append(Math.round(hrr*100)).append("% van je hartslagreserve.");
        if (p.cycling) text.append("\n\nDe loopformule geldt niet voor fietsen. Je rit gebruikt de actieve tijd.");
        else if (!Double.isFinite(activeKcal)) text.append("\n\nVul je gewicht en je looptempo in voor een schatting van je energieverbruik.");
        else {
            text.append("\n\nLopen · ± ").append(Math.round(activeKcal)).append(" actieve kcal. Geschat via Minetti met gewicht, tempo, helling, ondergrond en duur. Zonder terreingegevens rekenen we op vlak asfalt.");
            if (Double.isFinite(restingKcal)) text.append(" Inclusief rustverbruik ongeveer ").append(Math.round(activeKcal+restingKcal)).append(" kcal.");
            if (keytelKcal>0) text.append("\n\nAfzonderlijke schatting via de trainingspols (Keytel) · ").append(Math.round(keytelKcal)).append(" actieve kcal.");
            if (Double.isFinite(carbsUsed)) text.append("\n\nIndicatieve brandstofmix · ongeveer ").append(Math.round(carbsUsed))
                .append(" g koolhydraten en ").append(Math.round(fatUsed)).append(" g vet verbruikt op basis van je geplande hartslag. Je lichaam gebruikt eigen voorraden. Dit bepaalt je eetmeldingen niet.");
        }
        return text.append("\n\nSchatting voor gezonde volwassenen. Test porties op training. Een lopend schema verandert niet op basis van je hartslag.").toString();
    }
}
