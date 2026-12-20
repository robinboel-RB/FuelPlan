using Toybox.Activity;
using Toybox.ActivityRecording;
using Toybox.FitContributor as Fit;

// One immutable plan per recording. A notification never goes through log().
// A drink is a count, with a volume only when a specific portion was confirmed.
class SoloWorkout {
    var timer;
    var sport;
    var grams = 0;
    var drinks = 0;
    var seconds = 0;
    // Encode active minute and amount together so an undo also restores the
    // correct cue. Each entry uses one Number, even for long sessions.
    private var _history = new [192];
    private var _size = 0;

    function initialize(profile, code) {
        timer = new PlanTimer();
        sport = profile;
        timer.configure(code);
    }

    function trial() { return timer.planCode() == 1; }

    function ready() {
        var food = timer.foodInterval();
        var water = timer.drinkInterval();
        var duration = timer.planMinutes();
        return (sport == Activity.SPORT_RUNNING || sport == Activity.SPORT_CYCLING) &&
            (trial() || (food > 0 && food < duration) || (water > 0 && water < duration));
    }

    function waterMl() { return drinks * timer.volume(); }
    function last() { return _size == 0 ? null : _history[_size - 1] % 100; }

    // Only the explicit in-app commands use this entry point. Zero stands for
    // the plan's drink, -1 for undo. Bounded even if a key repeats indefinitely.
    function log(amount) {
        if (trial() || !ready()) { return false; }
        if (amount == -1) {
            if (_size == 0) { return false; }
            _size--;
            var previous = _history[_size] % 100;
            if (previous == 0) { drinks--; }
            else { grams -= previous; }
            return true;
        }
        if (_size >= _history.size()) { return false; }
        if (amount == 0 && timer.drinkInterval() > 0) { drinks++; }
        else if ((amount == 15 || amount == 30) && timer.foodInterval() > 0) { grams += amount; }
        else { return false; }
        _history[_size] = (seconds / 60) * 100 + amount;
        _size++;
        return true;
    }

    function sample(ms, state) {
        var message = timer.update(ms, state);
        if (ms != null && ms >= 0 && !message.equals("--")) { seconds = ms / 1000; }
        if (timer.seconds > 0 || timer.kind == 0 || timer.kind == 4) { return message; }

        // Do not display a suggestion again after an explicit entry during
        // that minute. A combined cue can still show its other part. Undo
        // restores the text without replaying the haptic or changing the plan.
        var initial = timer.kind;
        for (var i = _size - 1; i >= 0 && _history[i] / 100 == seconds / 60; i--) {
            timer.kind = timer.kind & (_history[i] % 100 == 0 ? 1 : 2);
        }
        if (initial == timer.kind) { return message; }
        if (timer.kind == 0) {
            timer.cancelAlert();
            return "Genoteerd";
        }
        return timer.kind == 1 ? "30 g" : "Dorst?";
    }
}

// Use Garmin's own timing and file lifecycle. A display refresh never advances
// the plan. A pause keeps the same Session, FIT fields and undo history.
class SoloRecording {
    var workout;
    private var _session;
    private var _code;
    private var _alerts;
    private var _grams;
    private var _water;
    private var _drinks;
    private var _running = false;
    private var _began = false;
    var fitPending = false;

    function initialize(plan) { workout = plan; }

    function running() { return _running; }

    function bindFields() {
        var kind = Fit.MESG_TYPE_SESSION;
        _code = _session.createField("fuelplan_code", 0, Fit.DATA_TYPE_UINT32, {:mesgType=>kind, :units=>"FP1S"});
        _alerts = _session.createField("fuelplan_alerts", 1, Fit.DATA_TYPE_UINT16, {:mesgType=>kind, :units=>"x"});
        _grams = _session.createField("fuelplan_grams", 2, Fit.DATA_TYPE_UINT16, {:mesgType=>kind, :units=>"g"});
        _water = _session.createField("fuelplan_water", 3, Fit.DATA_TYPE_UINT16, {:mesgType=>kind, :units=>"ml"});
        _drinks = _session.createField("fuelplan_drinks", 4, Fit.DATA_TYPE_UINT16, {:mesgType=>kind, :units=>"x"});
    }

    function writeSummary() {
        if (workout.trial()) { return; }
        try {
            _code.setData(workout.timer.planCode());
            _alerts.setData(workout.timer.alertCount());
            _grams.setData(workout.grams);
            _water.setData(workout.waterMl());
            _drinks.setData(workout.drinks);
            fitPending = false;
        } catch (e) {
            // Keep the entry visible and retry before stopping or saving.
            fitPending = true;
        }
    }

    function start() {
        if (!workout.ready() || _running) { return false; }
        try {
            if (_session == null) {
                var info = Activity.getActivityInfo();
                if (info != null && info.timerState != null && info.timerState != Activity.TIMER_STATE_OFF) {
                    return false;
                }
                _session = ActivityRecording.createSession({
                    :name=>"FuelPlan Solo", :sport=>workout.sport, :subSport=>Activity.SUB_SPORT_GENERIC
                });
                if (!workout.trial()) { bindFields(); }
            }
            if (_session.start()) {
                _began = true;
                _running = true;
                workout.timer.resume();
                writeSummary();
                return true;
            }
        } catch (e) {}
        // A failed resume must never discard an existing activity.
        if (!_began && _session != null) {
            try { _session.discard(); } catch (err) {}
            _session = null;
        }
        return false;
    }

    function pause() {
        if (!_running) { return false; }
        try {
            if (fitPending) { writeSummary(); }
            if (_session.isRecording() && !_session.stop()) { return false; }
            _running = false;
            workout.timer.suspend();
            return true;
        } catch (e) { return false; }
    }

    function finish(save) {
        if (!_began || _running || (save && workout.trial())) { return false; }
        try {
            if (save && fitPending) { writeSummary(); }
            if (save && fitPending) { return false; }
            if (!(save ? _session.save() : _session.discard())) { return false; }
            _began = false;
            _session = null;
            return true;
        } catch (e) { return false; }
    }
}
