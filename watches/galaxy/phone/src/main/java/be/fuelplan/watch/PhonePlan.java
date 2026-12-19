package be.fuelplan.watch;

/** Same schedule as src/engine/nutrition.ts within the Android transfer limits. */
final class PhonePlan {
    static final int AUTO = -1;
    final int duration, interval, drink, ml;
    final boolean cycling;

    PhonePlan(int minutes, int age, int preferred) {
        this(minutes, age, preferred, 0, 0, false);
    }

    PhonePlan(int minutes, int age, int preferred, int drinkInterval, int volume, boolean cycling) {
        if (minutes < 15 || minutes > 720) throw new IllegalArgumentException("Duur");
        duration = minutes;
        this.cycling = cycling;
        boolean adult = age >= 18 && age <= 90;
        interval = minutes <= 75 || !adult ? 0
            : preferred == AUTO ? (minutes > 150 ? 30 : 60)
            : preferred == 30 || preferred == 60 ? preferred : 0;
        drink = adult && (drinkInterval == 15 || drinkInterval == 20 || drinkInterval == 30 ||
                drinkInterval == 60) ? drinkInterval : 0;
        // Don't replace a disallowed volume with a different dose. Use a thirst check.
        ml = (volume == 100 || volume == 150 || volume == 200) && volume * 60 <= 600 * drink ? volume : 0;
    }

    int count() { return interval == 0 ? 0 : (duration - 1) / interval; }
    int drinks() { return drink == 0 ? 0 : (duration - 1) / drink; }
    int total() {
        int n = count() + drinks();
        if (interval > 0 && drink > 0) {
            for (int m = interval; m < duration; m += interval) if (m % drink == 0) n--;
        }
        return n;
    }

    String sport() { return cycling ? "Fietsen" : "Lopen"; }

    String moments() {
        StringBuilder text = new StringBuilder();
        for (int i = 1; i <= count(); i++) {
            if (i > 1) text.append(" · ");
            text.append(i * interval);
        }
        return text.toString();
    }

    private String parameters() {
        return "?duration=" + duration + "&interval=" + interval + "&drink=" + drink + "&ml=" + ml;
    }

    String transfer() { return "fuelplan://plan/v2" + parameters(); }

    // Keep this mapping aligned with the web planner and PlanCode on Wear OS.
    String code() {
        int foodIndex = interval == 60 ? 2 : interval == 30 ? 1 : 0;
        int drinkIndex = drink == 60 ? 4 : drink == 30 ? 3 : drink == 20 ? 2 : drink == 15 ? 1 : 0;
        int mlIndex = ml == 200 ? 3 : ml == 150 ? 2 : ml == 100 ? 1 : 0;
        int payload = duration * 1000 + foodIndex * 100 + drinkIndex * 10 + mlIndex;
        return String.valueOf(payload * 100 + payload % 97);
    }

    String link(String watch) {
        if (!AlertPlan.validWatch(watch) && !"phone".equals(watch)) throw new IllegalArgumentException("Horloge");
        if (!cycling && drink == 0 && AlertPlan.validWatch(watch)) {
            return "fuelplan://alerts/v1?duration=" + duration + "&interval=" + interval + "&watch=" + watch;
        }
        return "fuelplan://alerts/v2" + parameters() + "&sport=" + (cycling ? "cycling" : "running")
                + "&watch=" + watch;
    }
}
