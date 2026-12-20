using Toybox.Activity;

(:test)
function soloPlanGates(logger) {
    var run = Activity.SPORT_RUNNING;
    var wrong = [null, 0, 12022238, 7510022, 12111357, 12000011, 1502082];
    for (var i = 0; i < wrong.size(); i++) {
        var blocked = new SoloWorkout(run, wrong[i]);
        if (blocked.ready() || blocked.log(15) || blocked.log(0)) { return false; }
    }
    var swim = new SoloWorkout(Activity.SPORT_SWIMMING, 12022239);
    var test = new SoloWorkout(run, 1);
    return !swim.ready() && test.trial() && test.ready() &&
        !test.log(15) && !test.log(30) && !test.log(0) && !test.log(-1);
}

(:test)
function soloExplicitIntake(logger) {
    var plan = new SoloWorkout(Activity.SPORT_CYCLING, 12022239);
    if (!plan.ready() || plan.trial() || plan.log(5) || plan.log(-1)) { return false; }
    if (!plan.log(15) || !plan.log(0) || !plan.log(30) || plan.grams != 45 ||
            plan.drinks != 1 || plan.waterMl() != 150 || plan.last() != 30) { return false; }
    if (!plan.log(-1) || plan.grams != 15 || plan.last() != 0 ||
            !plan.log(-1) || plan.drinks != 0 || plan.waterMl() != 0) { return false; }
    return plan.log(-1) && plan.grams == 0 && plan.last() == null && !plan.log(-1);
}

(:test)
function soloThirstOnly(logger) {
    var plan = new SoloWorkout(Activity.SPORT_RUNNING, 12002031);
    var food = new SoloWorkout(Activity.SPORT_RUNNING, 12020017);
    return plan.ready() && !plan.log(30) && plan.log(0) && plan.drinks == 1 &&
        plan.waterMl() == 0 && plan.log(-1) && plan.drinks == 0 &&
        food.ready() && !food.log(0) && food.log(15) && food.grams == 15;
}

(:test)
function soloBoundedHistory(logger) {
    var plan = new SoloWorkout(Activity.SPORT_CYCLING, 12022239);
    for (var i = 0; i < 192; i++) {
        if (!plan.log(30)) { return false; }
    }
    return !plan.log(15) && !plan.log(0) && plan.grams == 5760 &&
        plan.log(-1) && plan.log(0) && plan.grams == 5730 && plan.waterMl() == 150;
}

(:test)
function soloPauseAndResume(logger) {
    var plan = new SoloWorkout(Activity.SPORT_RUNNING, 12022239);
    var timer = plan.timer;
    var on = Activity.TIMER_STATE_ON;
    timer.identify(900, null);
    plan.sample(3599999, on);
    timer.suspend();
    plan.sample(3600000, on);
    if (timer.notifyNow || timer.alertCount() != 0) { return false; }
    timer.resume();
    plan.sample(3600000, on);
    if (!timer.notifyNow || timer.kind != 3 ||
        !timer.isCurrent(timer.ticket, 3600000, on, 900)) { return false; }
    timer.displayed();
    timer.suspend();
    timer.resume();
    plan.sample(3601000, on);
    if (timer.notifyNow || timer.alertCount() != 1 ||
        plan.grams != 0 || plan.drinks != 0) { return false; }
    plan.sample(4810000, on);
    if (timer.notifyNow || timer.alertCount() != 1) { return false; }
    return plan.sample(7200000, on).equals("Einde") && !timer.notifyNow &&
        plan.sample(7230000, on).equals("Einde") && plan.seconds == 7230;
}

(:test)
function soloSessionGuards(logger) {
    var rec = new SoloRecording(new SoloWorkout(Activity.SPORT_RUNNING, 0));
    // Invalid plans must fail before touching the native recording API.
    return !rec.start() && !rec.running() && !rec.pause() && !rec.finish(true) && !rec.finish(false);
}

(:test)
function soloConfirmedCue(logger) {
    var plan = new SoloWorkout(Activity.SPORT_RUNNING, 12022239);
    var timer = plan.timer;
    var on = Activity.TIMER_STATE_ON;
    timer.identify(900, null);
    plan.sample(3600000, on);
    if (!timer.notifyNow || timer.kind != 3) { return false; }
    timer.displayed();
    if (!plan.log(15)) { return false; }
    plan.sample(3601000, on);
    if (timer.notifyNow || timer.kind != 2 || !plan.log(0)) { return false; }
    if (!plan.sample(3602000, on).equals("Genoteerd") || timer.notifyNow || !plan.log(-1)) {
        return false;
    }
    plan.sample(3603000, on);
    if (timer.notifyNow || timer.kind != 2 || !plan.log(-1)) { return false; }
    plan.sample(3604000, on);
    if (timer.notifyNow || timer.kind != 3 || timer.alertCount() != 1) { return false; }
    plan.sample(4800000, on);
    return timer.notifyNow && timer.kind == 2 && plan.grams == 0 && plan.drinks == 0;
}
