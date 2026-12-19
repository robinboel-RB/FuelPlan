using Toybox.Activity;

(:test)
function boundaries(logger) {
    var on = Activity.TIMER_STATE_ON;
    var timer = new PlanTimer();
    timer.configure(12020017);
    return timer.update(0, on).equals("60 min") &&
        timer.update(3599999, on).equals("1 min") &&
        timer.update(3600000, on).equals("30 g") && timer.notifyNow &&
        timer.update(3659999, on).equals("30 g") && !timer.notifyNow &&
        timer.update(3660000, on).equals("Klaar") &&
        timer.update(7200000, on).equals("Einde") && !timer.notifyNow;
}

(:test)
function inactive(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(0);
    if (!timer.update(0, on).equals("Uit")) { return false; }
    timer.configure(12022239);
    if (!timer.update(null, on).equals("--")) { return false; }
    // Wrong check digits, too much fluid, carbs at 75 minutes.
    var bad = [null, 12022238, 15011354, 7510022, 150000000];
    for (var i = 0; i < bad.size(); i++) {
        timer.configure(bad[i]);
        if (!timer.update(3600000, on).equals("Code?") || timer.notifyNow) { return false; }
    }
    return true;
}

(:test)
function hydration(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(12022239);
    return timer.update(0, on).equals("20 min") &&
        timer.update(1200000, on).equals("150 ml?") && timer.notifyNow &&
        timer.update(3600000, Activity.TIMER_STATE_PAUSED).equals("Pauze") && !timer.notifyNow &&
        timer.update(3600000, on).equals("30 g + 150 ml?") && timer.notifyNow &&
        timer.update(3601000, Activity.TIMER_STATE_STOPPED).equals("Pauze") && !timer.notifyNow &&
        timer.update(3601000, on).equals("30 g + 150 ml?") && !timer.notifyNow &&
        timer.update(3660000, on).equals("19 min") && !timer.notifyNow &&
        timer.update(7200000, on).equals("Einde") && !timer.notifyNow;
}

(:test)
function rehearsal(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(1);
    if (!timer.update(60000, on).equals("TEST") || !timer.notifyNow) { return false; }
    if (!timer.update(120000, on).equals("Einde") || timer.notifyNow) { return false; }
    timer.reset();
    if (!timer.update(60000, on).equals("TEST") || !timer.notifyNow) { return false; }
    timer.reset();
    timer.configure(9013017);
    return timer.update(1800000, on).equals("30 g + Dorst?") && timer.notifyNow;
}
