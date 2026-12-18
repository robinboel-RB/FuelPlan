using Toybox.Application;
using Toybox.Activity;
using Toybox.WatchUi;
using Toybox.Lang;

class FuelPlanApp extends Application.AppBase {
    private var _field;

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        _field = new FuelPlanField();
        return [_field];
    }

    function onSettingsChanged() {
        if (_field != null) {
            _field.loadPlan();
            WatchUi.requestUpdate();
        }
    }
}

class FuelPlanField extends WatchUi.SimpleDataField {
    private var _duration;
    private var _interval;

    function initialize() {
        SimpleDataField.initialize();
        label = "FuelPlan";
        loadPlan();
    }

    function loadPlan() {
        _duration = Application.Properties.getValue("DurationMin");
        _interval = Application.Properties.getValue("IntervalMin");
    }

    function compute(info) {
        return fuelDisplay(info.timerTime, info.timerState, _duration, _interval);
    }
}

// One visual window per scheduled portion, independent of update frequency.
// No consumption record and no catch-up for a missed window.
function fuelDisplay(ms, state, duration, interval) {
    if (!(duration instanceof Lang.Number) || duration < 0 || duration > 1440 ||
        !(interval instanceof Lang.Number) || interval < 30 || interval > 120) {
        return "Inst.";
    }
    if (duration <= 75 || interval >= duration) {
        return "Uit";
    }
    if (ms == null || ms < 0 || state == null) {
        return "--";
    }
    var endMs = duration * 60000;
    if (ms >= endMs) {
        return "Einde";
    }
    if (state != Activity.TIMER_STATE_ON) {
        return state == Activity.TIMER_STATE_OFF ? "Start" : "Pauze";
    }

    var stepMs = interval * 60000;
    var offset = ms % stepMs;
    if (ms >= stepMs && offset < 60000) {
        return "30 g";
    }
    var left = stepMs - offset;
    if (ms + left >= endMs) {
        return "Klaar";
    }
    return ((left + 59999) / 60000).toString() + " min";
}
