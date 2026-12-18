package be.fuelplan.watch;

/** Uses monotonic milliseconds within one boot. No catch-up prompts. */
final class Plan {
    static final long MIN = 60_000L;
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
        started = -1;
    }
    void reset() {
        started = -1;
        saved = 0;
        seen = 0;
    }
    long next(long elapsed) {
        long step = interval * MIN;
        long at = (elapsed / step + 1) * step;
        return duration > 75 && at < end() ? at : -1;
    }
    boolean prompt(long elapsed) {
        if (!running() || duration <= 75 || elapsed >= end()) return false;
        int slot = (int) (elapsed / (interval * MIN));
        if (slot <= seen) return false;
        seen = slot;
        return elapsed % (interval * MIN) < 15_000;
    }
}
