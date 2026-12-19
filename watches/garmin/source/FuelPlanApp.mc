using Toybox.Application;
using Toybox.Activity;
using Toybox.Attention;
using Toybox.Graphics;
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
    private var _timer;

    function initialize() {
        SimpleDataField.initialize();
        label = "FuelPlan";
        _timer = new PlanTimer();
        loadPlan();
    }

    function loadPlan() {
        _timer.configure(Application.Properties.getValue("PlanCode"));
    }

    function onTimerReset() {
        _timer.reset();
    }

    function compute(info) {
        var message = _timer.update(info.timerTime, info.timerState);
        if (_timer.notifyNow) {
            try {
                showAlert(new PlanAlert(message));
            } catch (e) {
                // A competing Garmin alert must not interrupt the data field.
            }
        }
        return message;
    }
}

// API 3.2+: the activity's Connect IQ alert setting must be enabled.
// Only vibrate when Garmin presents this alert. A redraw is not a new event.
class PlanAlert extends WatchUi.DataFieldAlert {
    private var _message;
    private var _shown = false;

    function initialize(message) {
        DataFieldAlert.initialize();
        _message = message;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var align = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var font = Graphics.FONT_MEDIUM;
        if (dc.getTextWidthInPixels(_message, font) > w * 9 / 10) {
            font = Graphics.FONT_SMALL;
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(w / 2, h / 3, Graphics.FONT_SMALL, "FuelPlan", align);
        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_BLACK);
        dc.drawText(w / 2, h * 3 / 5, font, _message, align);
        if (!_shown && (Attention has :vibrate)) {
            _shown = true;
            Attention.vibrate([new Attention.VibeProfile(80, 450)]);
        }
    }
}

// Decode the setting emitted by garminCode.ts. There is no device identifier,
// network request or health profile in the code. 0 disables, 1 rehearses.
class PlanTimer {
    private var _duration = 0;
    private var _food = 0;
    private var _drink = 0;
    private var _volume = 0;
    private var _test = false;
    private var _last = -1;
    var notifyNow = false;

    function initialize() {}

    function reset() {
        _last = -1;
        notifyNow = false;
    }

    function configure(code) {
        // Fail closed on bad input. Never reuse an earlier valid plan.
        _duration = -1;
        _food = 0;
        _drink = 0;
        _volume = 0;
        _test = false;
        notifyNow = false;
        if (!(code instanceof Lang.Number) || code < 0 || code > 144024396) {
            return;
        }
        if (code == 0) {
            _duration = 0;
            return;
        }
        if (code == 1) {
            _test = true;
            _duration = 2;
            return;
        }
        var value = code / 100;
        var duration = value / 1000;
        var food = (value / 100) % 10;
        var drink = (value / 10) % 10;
        var amount = value % 10;
        if (value % 97 != code % 100 || duration < 1 || duration > 1440 ||
            food > 2 || (duration <= 75 && food != 0) || drink > 4 || amount > 3) {
            return;
        }
        var minutes = [0, 15, 20, 30, 60];
        var volumes = [0, 100, 150, 200];
        if (volumes[amount] * 60 > 600 * minutes[drink]) {
            return;
        }
        _duration = duration;
        _food = food * 30;
        _drink = minutes[drink];
        _volume = volumes[amount];
    }

    function update(ms, state) {
        notifyNow = false;
        if (_duration < 0) { return "Code?"; }
        if (!_test && _food == 0 && _drink == 0) { return "Uit"; }
        if (ms == null || ms < 0 || state == null) { return "--"; }
        var minute = ms / 60000;
        if (minute >= _duration) { return "Einde"; }
        if (state != Activity.TIMER_STATE_ON) {
            return state == Activity.TIMER_STATE_OFF ? "Start" : "Pauze";
        }

        // A combined event occupies one active minute. Never look back to
        // earlier windows, and never re-alert after a pause or Auto Pause.
        var food = _food > 0 && minute > 0 && minute % _food == 0;
        var drink = _drink > 0 && minute > 0 && minute % _drink == 0;
        if (food || drink || (_test && minute == 1)) {
            if (_last < minute) {
                _last = minute;
                notifyNow = true;
            }
            if (_test) { return "TEST"; }
            if (!drink) { return "30 g"; }
            var water = _volume == 0 ? "Dorst?" : _volume.toString() + " ml?";
            return food ? "30 g + " + water : water;
        }
        if (_test) { return "Test 1m"; }
        var next = _duration - minute;
        if (_food > 0) {
            var f = _food - minute % _food;
            if (f < next) { next = f; }
        }
        if (_drink > 0) {
            var d = _drink - minute % _drink;
            if (d < next) { next = d; }
        }
        if (minute + next >= _duration) { return "Klaar"; }
        return next.toString() + " min";
    }
}
