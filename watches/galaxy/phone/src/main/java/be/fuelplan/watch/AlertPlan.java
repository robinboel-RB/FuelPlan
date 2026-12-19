package be.fuelplan.watch;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only an offer. No link can start, stop, acknowledge or modify an active timer. */
final class AlertPlan {
    static final long MIN = 60_000L;
    static final long TEST_WINDOW = 30_000L;
    private static final Pattern LINK = Pattern.compile(
        "fuelplan://alerts/v1[?](?:(duration=[0-9]{2,3}&interval=[0-9]{1,2})&)?watch=(garmin|coros|galaxy|other)");
    private static final Pattern MIXED = Pattern.compile(
        "fuelplan://alerts/v2[?](duration=[0-9]{2,3}&interval=[0-9]{1,2}&drink=[0-9]{1,2}&ml=[0-9]{1,3})"
        + "&sport=(running|cycling)&watch=(phone|garmin|coros|galaxy|other)");

    final String watch;
    final Transfer plan; // absent if the user only wants to test
    final boolean cycling;

    private AlertPlan(String watch, Transfer plan, boolean cycling) {
        this.watch = watch;
        this.plan = plan;
        this.cycling = cycling;
    }

    static boolean validWatch(String watch) {
        return "garmin".equals(watch) || "coros".equals(watch) || "galaxy".equals(watch) || "other".equals(watch);
    }

    static AlertPlan parse(String link) {
        if (link == null || link.length() > 100) return null;
        Matcher mixed = MIXED.matcher(link);
        if (mixed.matches()) {
            Transfer offer = Transfer.parse("fuelplan://plan/v2?" + mixed.group(1));
            return offer == null ? null : new AlertPlan(mixed.group(3), offer, "cycling".equals(mixed.group(2)));
        }
        Matcher parts = LINK.matcher(link);
        if (!parts.matches() || !validWatch(parts.group(2))) return null;
        String params = parts.group(1);
        Transfer offer = params == null ? null : Transfer.parse("fuelplan://plan/v1?" + params);
        if (params != null && offer == null) return null;
        return new AlertPlan(parts.group(2), offer, false);
    }

    boolean phoneOnly() { return "phone".equals(watch); }
    String sport() { return cycling ? "Fietsen" : "Lopen"; }
    long end() { return plan == null ? 0 : plan.duration * MIN; }

    private long after(long elapsedMs, int interval) {
        if (interval == 0) return end();
        long step = interval * MIN;
        return (elapsedMs / step + 1) * step;
    }

    long next(long elapsedMs) {
        if (plan == null || elapsedMs < 0 || elapsedMs >= end()) return -1;
        long due = Math.min(after(elapsedMs, plan.interval), after(elapsedMs, plan.drink));
        return due < end() ? due : -1;
    }

    String cue(long targetMs) {
        if (plan == null || targetMs <= 0 || targetMs >= end()) return "";
        boolean food = plan.interval > 0 && targetMs % (plan.interval * MIN) == 0;
        boolean drink = plan.drink > 0 && targetMs % (plan.drink * MIN) == 0;
        if (!drink) return food ? "30 g koolhydraten" : "";
        String water = plan.ml == 0 ? "Dorst?" : plan.ml + " ml bij dorst";
        return food ? "30 g · " + water : water;
    }

    long lifetime(long elapsedMs, long targetMs) {
        if (elapsedMs < targetMs || cue(targetMs).isEmpty()) return 0;
        return Math.max(0, Math.min(end(), targetMs + 2 * MIN) - elapsedMs);
    }

    static boolean testVisible(long now, long target) {
        return target >= 0 && now >= target && now - target < TEST_WINDOW;
    }
}
