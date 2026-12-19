package be.fuelplan.watch;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only an offer. No link can start, stop, acknowledge or modify an active timer. */
final class AlertPlan {
    static final long MIN = 60_000L;
    static final long TEST_WINDOW = 30_000L;
    private static final Pattern LINK = Pattern.compile(
        "fuelplan://alerts/v1[?](?:(duration=[0-9]{2,3}&interval=[0-9]{1,2})&)?watch=(garmin|coros|galaxy)");

    final String watch;
    final Transfer plan; // absent if the user only wants to test
    private AlertPlan(String watch, Transfer plan) {
        this.watch = watch;
        this.plan = plan;
    }

    static boolean validWatch(String watch) {
        return "garmin".equals(watch) || "coros".equals(watch) || "galaxy".equals(watch);
    }

    static AlertPlan parse(String link) {
        if (link == null || link.length() > 80) return null;
        Matcher parts = LINK.matcher(link);
        if (!parts.matches() || !validWatch(parts.group(2))) return null;
        String params = parts.group(1);
        Transfer offer = params == null ? null : Transfer.parse("fuelplan://plan/v1?" + params);
        if (params != null && offer == null) return null;
        return new AlertPlan(parts.group(2), offer);
    }

    long end() { return plan == null ? 0 : plan.duration * MIN; }

    long next(long elapsedMs) {
        if (plan == null || plan.interval == 0 || elapsedMs < 0 || elapsedMs >= end()) return -1;
        long step = plan.interval * MIN;
        long due = (elapsedMs / step + 1) * step;
        return due < end() ? due : -1;
    }

    long lifetime(long elapsedMs, long targetMs) {
        if (plan == null || plan.interval == 0 || targetMs <= 0 || targetMs >= end()
                || targetMs % (plan.interval * MIN) != 0 || elapsedMs < targetMs) return 0;
        return Math.max(0, Math.min(end(), targetMs + 2 * MIN) - elapsedMs);
    }

    static boolean testVisible(long now, long target) {
        return target >= 0 && now >= target && now - target < TEST_WINDOW;
    }
}
