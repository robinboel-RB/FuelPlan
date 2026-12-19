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

class FuelPlanField extends WatchUi.DataField {
    private var _timer;
    private var _profile;
    private var _receipt;
    private var _message = "--";
    private var _face;

    function initialize() {
        DataField.initialize();
        _face = new PlanFace();
        _timer = new PlanTimer();
        try {
            _receipt = Application.Storage.getValue("LastFuelCue");
        } catch (e) {
            _receipt = null;
        }
        loadPlan();
    }

    function sport() {
        var profile = Activity.getProfileInfo();
        return profile == null ? null : profile.sport;
    }

    function loadPlan() {
        _message = "--";
        _profile = sport();
        _timer.configureSport(_profile,
            Application.Properties.getValue("PlanCode"),
            Application.Properties.getValue("BikeCode"));
    }

    // START is also sent after a manual stop and when the field is loaded
    // mid-activity. Only a reset, or a new activity identity, clears history.
    function onTimerStart() {
        loadPlan();
        _timer.resume();
    }

    function onTimerPause() { _timer.suspend(); _message = "Pauze"; }
    function onTimerStop() { _timer.suspend(); _message = "Pauze"; }
    function onTimerResume() { _timer.resume(); }

    function onTimerReset() {
        _message = "--";
        _timer.reset();
        _timer.suspend();
        _receipt = null;
    }

    function compute(info) {
        if (sport() != _profile) { loadPlan(); }
        if (info.timerState == Activity.TIMER_STATE_ON && info.startTime != null) {
            _timer.identify(info.startTime.value(), _receipt);
        }
        _message = _timer.update(info.timerTime, info.timerState);
        if (_timer.notifyNow) {
            try {
                showAlert(new PlanAlert(_message, _timer, _face));
            } catch (e) {
                _timer.retry();
            }
        }
    }

    // A redraw can arrive before the first compute or just after a pause.
    function onUpdate(dc) {
        var current = _message.equals("--") || _message.equals("Pauze") ? null : _timer;
        _face.draw(dc, getBackgroundColor(), getObscurityFlags(), _message, current);
    }
}

// Garmin can paint after a pause or after another alert. Recheck the live
// activity on first display and redraw; a queued view is not proof of display.
class PlanAlert extends WatchUi.DataFieldAlert {
    private var _message;
    private var _timer;
    private var _ticket;
    private var _shown = false;
    private var _face;

    function initialize(message, timer, face) {
        DataFieldAlert.initialize();
        _face = face;
        _message = message;
        _timer = timer;
        _ticket = timer.ticket;
    }

    function onUpdate(dc) {
        var info = Activity.getActivityInfo();
        var id = info.startTime == null ? null : info.startTime.value();
        var valid = _timer.isCurrent(_ticket, info.timerTime, info.timerState, id);
        var text = valid ? _message : "Vervallen";
        _face.draw(dc, Graphics.COLOR_BLACK, 0, text, valid ? _timer : null);
        if (valid && !_shown) {
            _shown = true;
            var receipt = _timer.displayed();
            if (receipt != null) {
                try {
                    Application.Storage.setValue("LastFuelCue", receipt);
                } catch (e) {
                    // In-memory de-duplication remains active if storage is full.
                }
            }
            if (Attention has :vibrate) {
                try {
                    Attention.vibrate([new Attention.VibeProfile(80, 450)]);
                } catch (e) {
                    // A device without vibration still shows the data field.
                }
            }
        }
    }
}

// Decode the setting emitted by garminCode.ts. There is no device identifier,
// network request or health profile in the code. 1 checks a real device alert.
class PlanTimer {
    private var _duration = 0;
    private var _food = 0;
    private var _drink = 0;
    private var _volume = 0;
    private var _test = false;
    private var _code = -1;
    private var _start = null;
    private var _last = -1;
    private var _queued = -1;
    private var _suspended = false;
    private var _failures = 0;
    private var _failureMinute = -1;
    var notifyNow = false;
    var ticket = 0;

    // UI snapshot. Active seconds only; no wall-clock or extra timer.
    // 1 food, 2 thirst check, 3 both, 4 real notification test.
    var kind = 0;
    var seconds = 0;
    var elapsed = 0;
    function planMinutes() {
        return _duration;
    }

    function foodInterval() {
        return _food;
    }

    function drinkInterval() {
        return _drink;
    }

    function volume() {
        return _volume;
    }

    function initialize() {}

    function cancelAlert() {
        if (_queued >= 0) { ticket++; }
        _queued = -1;
        notifyNow = false;
    }

    function reset() {
        cancelAlert();
        _last = -1;
        _start = null;
        _failures = 0;
        _suspended = false;
    }

    function suspend() {
        cancelAlert();
        _suspended = true;
    }

    function resume() {
        _suspended = false;
    }

    function identify(start, receipt) {
        if (_start == start) { return; }
        if (_start != null) {
            cancelAlert();
            _last = -1;
            _failures = 0;
        }
        _start = start;
        if (receipt instanceof Lang.Array && receipt.size() == 2 &&
            receipt[0] == start && receipt[1] instanceof Lang.Number &&
            receipt[1] > _last && receipt[1] < 1440) {
            _last = receipt[1];
            if (_queued > 0 && _queued <= _last) { cancelAlert(); }
        }
    }

    function isCurrent(token, ms, state, start) {
        return token == ticket && _queued > 0 && !_suspended &&
            state == Activity.TIMER_STATE_ON && ms != null &&
            ms / 60000 == _queued && (_start == null || start == null || start == _start);
    }

    function displayed() {
        _last = _queued;
        return _start == null ? null : [_start, _last];
    }

    // Limit synchronous showAlert failures to three attempts per active minute.
    function retry() {
        _failureMinute = _queued;
        _failures++;
        cancelAlert();
    }

    function configureSport(sport, running, cycling) {
        if (sport == Activity.SPORT_RUNNING) { configure(running); }
        else if (sport == Activity.SPORT_CYCLING) { configure(cycling); }
        else { configure(0); }
    }

    function configure(code) {
        if (code instanceof Lang.Number && code == _code && code >= 0) { return; }
        _code = code;
        cancelAlert();
        _failures = 0;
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
        kind = 0;
        seconds = 0;
        elapsed = 0;
        if (_duration < 0) { return "Code?"; }
        if (!_test && _food == 0 && _drink == 0) { return "Uit"; }
        if (ms == null || ms < 0 || state == null) { return "--"; }
        var minute = ms / 60000;
        if (minute != _failureMinute) { _failures = 0; }
        if (_queued >= 0 && _queued != minute) { cancelAlert(); }
        if (state != Activity.TIMER_STATE_ON || _suspended) {
            cancelAlert();
            return state == Activity.TIMER_STATE_OFF ? "Start" : "Pauze";
        }
        if (minute >= _duration) { elapsed = _duration * 60; return "Einde"; }
        elapsed = ms / 1000;

        // A combined event occupies one active minute. Never look back to
        // earlier windows, and never re-alert after a pause or Auto Pause.
        var food = _food > 0 && minute > 0 && minute % _food == 0;
        var drink = _drink > 0 && minute > 0 && minute % _drink == 0;
        if (food || drink || (_test && minute == 1)) {
            kind = _test ? 4 : (food ? 1 : 0) + (drink ? 2 : 0);
            if (_last < minute && _queued != minute && _failures < 3) {
                ticket++;
                _queued = minute;
                notifyNow = true;
            }
            if (_test) { return "TEST"; }
            if (!drink) { return "30 g"; }
            var water = _volume == 0 ? "Dorst?" : _volume.toString() + " ml?";
            return food ? "30 g + " + water : water;
        }
        if (_test) {
            kind = 4;
            seconds = 60 - elapsed;
            return "Test 1m";
        }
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
        var due = minute + next;
        kind = (_food > 0 && due % _food == 0 ? 1 : 0) +
            (_drink > 0 && due % _drink == 0 ? 2 : 0);
        seconds = due * 60 - elapsed;
        return next.toString() + " min";
    }
}
