package be.fuelplan.watch;

/** One monotonic clock per boot. A combined reminder is one opportunity, never an intake. */
final class Plan {
    static final long MIN = 60_000L;
    static final int OFF = 0, VISIBLE = 1, LOCAL = 2;
    static final long EXPIRY = 2 * MIN;
    static final int FOOD = 1, WATER = 2;
    int mode = OFF;
    int duration = 120, interval = 60, drink, ml;
    long saved, started = -1, startUtc;
    int seen, pending, grams, drinks; // seen is an elapsed minute, including a skipped one
    boolean finished, automatic;
    boolean idle() { return !running() && saved == 0 && startUtc == 0; }
    boolean running() { return started >= 0; }
    long end() { return duration * MIN; }
    long elapsed(long now) {
        return Math.min(end(), saved + (running() ? Math.max(0, now - started) : 0));
    }
    void start(long now) {
        if (!running() && !finished && saved < end()) {
            if (startUtc == 0) {
                startUtc = System.currentTimeMillis();
                if (mode == OFF || duration <= 75) interval = 0;
                if (mode == OFF) drink = ml = 0;
            }
            started = now;
        }
    }
    void pause(long now) {
        saved = elapsed(now);
        seen = Math.max(seen, (int) (saved / MIN));
        pending = 0;
        started = -1;
        finished = saved == end();
    }
    void reset() {
        started = -1;
        saved = startUtc = 0;
        seen = pending = grams = drinks = 0;
        mode = OFF;
        drink = ml = 0;
        if (interval <= 0) interval = 60;
        finished = automatic = false;
    }
    int kinds(int minute) {
        if (minute <= 0 || minute >= duration) return 0;
        int food = duration > 75 && interval > 0 && minute % interval == 0 ? FOOD : 0;
        return drink > 0 && minute % drink == 0 ? food | WATER : food;
    }
    String label(int types) {
        String water = ml > 0 ? ml + " ml bij dorst" : "Dorst?";
        if (types == (FOOD | WATER)) return "30 g · " + water;
        return types == FOOD ? "30 g" : water;
    }
    long next(long elapsed) {
        if (mode == OFF) return -1;
        int minute = Math.max((int) (elapsed / MIN), seen);
        int foodDue = duration > 75 && interval > 0 ? (minute / interval + 1) * interval : duration;
        int drinkDue = drink > 0 ? (minute / drink + 1) * drink : duration;
        int at = Math.min(foodDue, drinkDue);
        return at < duration ? at * MIN : -1;
    }
    boolean skipNext(long now) {
        long elapsed = elapsed(now), at = next(elapsed);
        if (!running() || at < 0 || seen > elapsed / MIN || open(elapsed) != 0) return false;
        seen = (int) (at / MIN);
        pending = 0;
        return true;
    }

    long alarmAt(long now) {
        if (mode != LOCAL || !running()) return -1;
        long at = next(elapsed(now));
        return at < 0 ? -1 : started + at - saved;
    }

    long claimAlarm(long now, long target) {
        if (!running() || mode != LOCAL || now < target) return 0;
        long due = target - started + saved;
        if (due <= 0 || due >= end() || due % MIN != 0 || due / MIN <= seen) return 0;
        int minute = (int) (due / MIN);
        if (kinds(minute) == 0) return 0;
        seen = minute;
        long ttl = Math.max(0, Math.min(due + EXPIRY, end()) - elapsed(now));
        pending = ttl == 0 ? 0 : kinds(minute);
        return ttl;
    }

    boolean prompt(long elapsed) {
        if (mode == OFF || !running() || elapsed >= end()) return false;
        int minute = (int) (elapsed / MIN);
        if (minute <= seen || kinds(minute) == 0) return false;
        seen = minute;
        pending = elapsed % MIN < 15_000 ? kinds(minute) : 0;
        return pending != 0;
    }

    int open(long elapsed) {
        return running() && mode != OFF && elapsed >= seen * MIN &&
            elapsed < Math.min(end(), seen * MIN + EXPIRY) ? pending : 0;
    }

    boolean confirm(long now, int minute, int kind) {
        if (minute != seen || (kind != FOOD && kind != WATER) || (open(elapsed(now)) & kind) == 0) return false;
        if (kind == FOOD) grams += 30;
        else drinks++;
        pending &= ~kind;
        return true;
    }

    // A summary is shared only on explicit request after the timer has stopped for good.
    String report() {
        if (!finished || running() || startUtc <= 0 || saved < 1000) return null;
        return "FPW1:" + startUtc + ":" + saved / 1000 + ":" + duration + ":" + interval +
            ":" + drink + ":" + ml + ":" + grams + ":" + drinks;
    }
}
