package be.fuelplan.watch;

/** Same schedule as src/engine/nutrition.ts within the Android transfer limits. */
final class PhonePlan {
    static final int AUTO = -1;
    final int duration, interval;
    PhonePlan(int minutes, int age, int preferred) {
        if (minutes < 15 || minutes > 720) throw new IllegalArgumentException("Duur");
        duration = minutes;
        interval = minutes <= 75 || age < 18 || age > 90 ? 0
            : preferred == AUTO ? (minutes > 150 ? 30 : 60)
            : preferred == 30 || preferred == 60 ? preferred : 0;
    }
    int count() { return interval == 0 ? 0 : (duration-1)/interval; }
    String moments() {
        StringBuilder text = new StringBuilder();
        for (int i = 1; i <= count(); i++) {
            if (i > 1) text.append(" · ");
            text.append(i * interval);
        }
        return text.toString();
    }
    String link(String watch) {
        if (!AlertPlan.validWatch(watch)) throw new IllegalArgumentException("Horloge");
        return "fuelplan://alerts/v1?duration=" + duration + "&interval=" + interval + "&watch=" + watch;
    }
}
