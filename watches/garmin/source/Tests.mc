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
    if (!timer.update(0, on).equals("20 min") ||
        !timer.update(1200000, on).equals("150 ml?") || !timer.notifyNow ||
        !timer.update(3600000, Activity.TIMER_STATE_PAUSED).equals("Pauze") || timer.notifyNow ||
        !timer.update(3600000, on).equals("30 g + 150 ml?") || !timer.notifyNow) { return false; }
    timer.displayed();
    return timer.update(3601000, Activity.TIMER_STATE_STOPPED).equals("Pauze") && !timer.notifyNow &&
        timer.update(3601000, on).equals("30 g + 150 ml?") && !timer.notifyNow &&
        timer.update(3660000, on).equals("19 min") && !timer.notifyNow &&
        timer.update(7200000, on).equals("Einde") && !timer.notifyNow;
}

(:test)
function notificationTest(logger) {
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

(:test)
function watchStartAndStop(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configureSport(Activity.SPORT_RUNNING, 12022239, 12020017);
    if (!timer.update(0, Activity.TIMER_STATE_OFF).equals("Start") || timer.notifyNow) { return false; }
    timer.resume();
    timer.identify(1500, null);
    if (!timer.update(0, on).equals("20 min") || timer.notifyNow) { return false; }
    timer.suspend();
    if (!timer.update(1200000, on).equals("Pauze") || timer.notifyNow) { return false; }
    timer.resume();
    timer.update(1200000, on);
    if (!timer.notifyNow || !timer.isCurrent(timer.ticket, 1200000, on, 1500)) { return false; }
    var old = timer.ticket;
    timer.displayed();
    timer.suspend();
    if (timer.isCurrent(old, 1200000, on, 1500)) { return false; }
    timer.resume();
    timer.configureSport(Activity.SPORT_RUNNING, 12022239, 12020017);
    timer.update(1201000, on);
    if (timer.notifyNow) { return false; }
    timer.reset();
    timer.resume();
    timer.identify(1800, null);
    timer.update(1200000, on);
    return timer.notifyNow && !timer.isCurrent(old, 1200000, on, 1800);
}

(:test)
function staleOrInterruptedAlert(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(1);
    timer.identify(100, null);
    timer.update(60000, on);
    var old = timer.ticket;
    if (!timer.notifyNow || timer.isCurrent(old, 60000, on, 101) ||
        timer.isCurrent(old, 120000, on, 100) ||
        timer.isCurrent(old, 60000, Activity.TIMER_STATE_STOPPED, 100)) { return false; }
    // A view that never painted before auto-pause may be replaced during
    // the same active minute. The original view must never buzz later.
    timer.suspend();
    timer.resume();
    timer.update(61000, on);
    if (!timer.notifyNow || timer.isCurrent(old, 61000, on, 100)) { return false; }
    var replacement = timer.ticket;
    timer.configure(0);
    return !timer.isCurrent(replacement, 61000, on, 100) &&
        timer.update(62000, on).equals("Uit") && !timer.notifyNow;
}

(:test)
function fieldReload(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(12022239);
    timer.identify(1000, null);
    timer.update(3600000, on);
    var receipt = timer.displayed();
    var next = new PlanTimer();
    next.configure(12022239);
    next.update(3600000, on);
    var old = next.ticket;
    next.identify(1000, receipt);
    if (next.isCurrent(old, 3600000, on, 1000)) { return false; }
    next.update(3601000, on);
    if (next.notifyNow) { return false; }
    next.identify(2000, receipt);
    next.update(3601000, on);
    if (!next.notifyNow) { return false; }
    next.displayed();
    next.update(4800000, on);
    return next.notifyNow;
}

(:test)
function sportSelection(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configureSport(Activity.SPORT_CYCLING, 12022239, 12020017);
    if (!timer.update(0, on).equals("60 min")) { return false; }
    timer.configureSport(null, 12022239, 12020017);
    if (!timer.update(3600000, on).equals("Uit") || timer.notifyNow) { return false; }
    timer.configureSport(Activity.SPORT_SWIMMING, 12022239, 12020017);
    if (!timer.update(3600000, on).equals("Uit") || timer.notifyNow) { return false; }
    timer.configureSport(Activity.SPORT_RUNNING, 12022239, 0);
    return timer.update(0, on).equals("20 min");
}

(:test)
function boundedRetry(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(12022239);
    for (var i = 0; i < 3; i++) {
        timer.update(1200000 + i * 1000, on);
        if (!timer.notifyNow) { return false; }
        timer.retry();
    }
    timer.update(1203000, on);
    if (timer.notifyNow) { return false; }
    timer.update(2400000, on);
    return timer.notifyNow;
}

(:test)
function nextAction(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.configure(12022239);
    timer.update(0, on);
    if (timer.kind != 2 || timer.seconds != 1200 || timer.elapsed != 0 ||
            timer.planMinutes() != 120 || timer.foodInterval() != 60 || timer.drinkInterval() != 20 ||
            timer.volume() != 150 || timer.notifyNow) { return false; }
    timer.update(1199999, on);
    if (timer.seconds != 1 || timer.kind != 2 || timer.elapsed != 1199) { return false; }
    timer.update(1200000, on);
    if (timer.seconds != 0 || !timer.notifyNow || timer.kind != 2) { return false; }
    timer.displayed();
    timer.update(3599000, on);
    if (timer.seconds != 1 || timer.kind != 3 || timer.notifyNow) { return false; }
    timer.update(3600000, on);
    if (timer.elapsed != 3600 || timer.kind != 3 || timer.seconds != 0) { return false; }
    timer.update(3600000, Activity.TIMER_STATE_PAUSED);
    if (timer.kind != 0 || timer.seconds != 0 || timer.notifyNow) { return false; }
    timer.update(7200000, on);
    if (timer.elapsed != 7200 || timer.kind != 0 || timer.seconds != 0) { return false; }
    timer.configure(12020017);
    timer.update(1000, on);
    if (timer.kind != 1 || timer.seconds != 3599) { return false; }
    timer.configure(1);
    timer.update(0, on);
    if (timer.kind != 4 || timer.seconds != 60 || timer.notifyNow) { return false; }
    timer.configure(0);
    timer.update(0, on);
    return timer.kind == 0 && timer.seconds == 0 && !timer.notifyNow;
}

(:test)
function strictPlanEntry(logger) {
    var timer = new PlanTimer();
    if (!timer.readCode("12022239") || timer.planCode() != 12022239 ||
            timer.foodInterval() != 60 || timer.drinkInterval() != 20 || timer.volume() != 150 ||
            !timer.update(null, Activity.TIMER_STATE_OFF).equals("Start")) { return false; }
    var bad = [null, "", "0a", "+1", "01", " 1", "1.0", "1 ", "12022239x",
        "12022238", "15011354", "7510022", "1000000000", "999999999"];
    for (var i = 0; i < bad.size(); i++) {
        if (timer.readCode(bad[i]) || timer.planCode() != 0 || timer.planMinutes() >= 0 ||
                timer.foodInterval() != 0 || timer.drinkInterval() != 0 || timer.volume() != 0) { return false; }
    }
    return timer.readCode("1") && timer.planCode() == 1 && timer.planMinutes() == 2 &&
        timer.readCode("0") && timer.planCode() == 0 && timer.planMinutes() == 0;
}

(:test)
function activitySnapshot(logger) {
    var run = Activity.SPORT_RUNNING;
    var bike = Activity.SPORT_CYCLING;
    var on = Activity.TIMER_STATE_ON;
    var timer = new PlanTimer();
    if (timer.bind(null, run, 1, 0, null) || timer.bind(100, null, 1, 0, null)) { return false; }
    if (!timer.bind(100, run, 12022239, 12020017, null)) { return false; }
    var before = timer.snapshot();
    // A mobile sync between activity start and first alert belongs to the next session.
    if (!timer.bind(100, run, 1, 0, null) || timer.planCode() != 12022239 ||
            timer.bind(100, bike, 0, 1, null)) { return false; }
    var reload = new PlanTimer();
    if (!reload.bind(100, run, 1, 0, before) || reload.planCode() != 12022239) { return false; }
    reload.update(1200000, on);
    if (!reload.notifyNow || reload.alertCount() != 0) { return false; }
    reload.displayed();
    reload.displayed();
    if (reload.alertCount() != 1) { return false; }
    var resumed = new PlanTimer();
    if (!resumed.bind(100, run, 0, 0, reload.snapshot())) { return false; }
    resumed.update(1201000, on);
    if (resumed.notifyNow || resumed.alertCount() != 1) { return false; }
    if (!resumed.update(3600000, on).equals("30 g + 150 ml?") || !resumed.notifyNow) { return false; }
    resumed.displayed();
    if (resumed.alertCount() != 2) { return false; }
    var finalState = resumed.snapshot();
    resumed.reset();
    if (resumed.snapshot() != null || resumed.alertCount() != 0) { return false; }
    return resumed.bind(300, bike, 0, 12020017, finalState) && resumed.planCode() == 12020017 &&
        resumed.update(3600000, on).equals("30 g") && resumed.notifyNow && resumed.alertCount() == 0;
}

(:test)
function delayedOrAmbiguous(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.bind(100, Activity.SPORT_RUNNING, 1, 0, null);
    timer.update(60000, on);
    var ticket = timer.ticket;
    if (timer.isCurrent(ticket, 60000, on, null) ||
            !timer.isCurrent(ticket, 69999, on, 100) ||
            timer.isCurrent(ticket, 70000, on, 100)) { return false; }
    timer.update(null, on);
    if (timer.isCurrent(ticket, 60000, on, 100)) { return false; }
    timer.update(62000, on);
    if (!timer.notifyNow || timer.isCurrent(ticket, 62000, on, 100)) { return false; }
    ticket = timer.ticket;
    timer.update(63000, null);
    if (timer.isCurrent(ticket, 63000, on, 100) || timer.notifyNow) { return false; }
    // A late sample still shows the current minute. No new buzz or FIT count.
    if (!timer.update(71000, on).equals("TEST") || timer.notifyNow ||
            timer.alertCount() != 0) { return false; }
    timer.update(120000, on);
    return timer.update(60000, on).equals("--") && !timer.notifyNow && timer.alertCount() == 0;
}

(:test)
function legacyReceipt(logger) {
    var timer = new PlanTimer();
    var on = Activity.TIMER_STATE_ON;
    timer.bind(100, Activity.SPORT_RUNNING, 12022239, 0, [100, 20]);
    timer.update(1200000, on);
    if (timer.notifyNow || timer.alertCount() != 0) { return false; }
    timer.update(2400000, on);
    timer.displayed();
    if (timer.alertCount() != 1) { return false; }
    timer.bind(200, Activity.SPORT_SWIMMING, 1, 1, [200, 1, 1, 1, Activity.SPORT_SWIMMING]);
    return timer.update(60000, on).equals("Uit") && !timer.notifyNow;
}
