package be.fuelplan.watch;

/** Uses monotonic milliseconds within one boot. No catch-up prompts. */
final class Plan {
    static final long MIN = 60_000L;
    static final int OFF = 0, VISIBLE = 1, LOCAL = 2;
    static final long EXPIRY = 2 * MIN;
    int mode = OFF;
    int duration = 120, interval = 60;
    long saved, started = -1;
    int seen;

    boolean running() { return started >= 0; }
    long end() { return duration * MIN; }
    long elapsed(long now) {
        return Math.min(end(), saved + (running() ? Math.max(0, now - started) : 0));
    }
    void start(long now) {
        if (!running() && saved < end()) started = now;
    }
    void pause(long now) {
        saved = elapsed(now);
        // Pausing dismisses the current slot, even if a tick was pending.
        seen = Math.max(seen, (int) (saved / (interval * MIN)));
        started = -1;
    }
    void reset() {
        started = -1;
        saved = 0;
        seen = 0;
        mode = OFF;
    }
    long next(long elapsed) {
        long step = interval * MIN;
        long at = (Math.max(elapsed / step, seen) + 1) * step;
        return mode != OFF && duration > 75 && at < end() ? at : -1;
    }
    boolean skipNext(long now) {
        long elapsed = elapsed(now);
        long step = interval * MIN;
        long at = next(elapsed);
        if (!running() || at < 0 || seen > elapsed / step) return false;
        seen = (int) (at / step);
        return true;
    }

    // A one-shot alarm belongs to exactly one planned slot. Even after
    // hours of delay it must never impersonate a later reminder.
    long alarmAt(long now) {
        if (mode != LOCAL || !running()) return -1;
        long at = next(elapsed(now));
        return at < 0 ? -1 : started + at - saved;
    }

    long claimAlarm(long now, long target) {
        if (!running() || mode != LOCAL || duration <= 75 || now < target) return 0;
        long due = target - started + saved;
        long step = interval * MIN;
        if (due <= 0 || due >= end() || due % step != 0 || due / step <= seen) return 0;
        seen = (int) (due / step);
        return Math.max(0, Math.min(due + EXPIRY, end()) - elapsed(now));
    }

    boolean prompt(long elapsed) {
        if (mode == OFF || !running() || duration <= 75 || elapsed >= end()) return false;
        int slot = (int) (elapsed / (interval * MIN));
        if (slot <= seen) return false;
        seen = slot;
        return elapsed % (interval * MIN) < 15_000;
    }
}
