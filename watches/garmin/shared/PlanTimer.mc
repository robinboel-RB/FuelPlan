using Toybox.Activity;
using Toybox.Lang;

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
    private var _alerts = 0;
    private var _sport = null;
    private var _latestMs = -1;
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
    function planCode() {
        return _duration <= 0 ? 0 : _code;
    }

    function alertCount() {
        return _alerts;
    }

    // toNumber alone would silently ignore a suffix such as "ml".
    function readCode(text) {
        var code = null;
        if (text instanceof Lang.String && text.length() > 0 && text.length() <= 9) {
            var n = text.toNumber();
            if (n != null && text.equals(n.toString())) { code = n; }
        }
        configure(code);
        return _duration >= 0;
    }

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
        _alerts = 0;
        _sport = null;
        _latestMs = -1;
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

    function startId() {
        return _start;
    }

    // Lock the plan at the first trustworthy activity sample. A settings
    // change (including a sync during STOP) belongs to the next activity.
    // The local snapshot keeps this rule across a field unload / reload.
    function bind(start, sport, running, cycling, stored) {
        if (start == null || sport == null) { return false; }
        if (_start == start) { return sport == _sport; }
        var paused = _suspended;
        reset();
        _suspended = paused;
        _sport = sport;
        if (stored instanceof Lang.Array && stored.size() == 5 && stored[0] == start) {
            _sport = stored[4];
            if (_sport == Activity.SPORT_RUNNING || _sport == Activity.SPORT_CYCLING) {
                configure(stored[3]);
            } else {
                configure(0);
            }
        } else {
            configureSport(sport, running, cycling);
        }
        identify(start, stored);
        return _sport == sport;
    }

    function snapshot() {
        return _start == null ? null : [_start, _last, _alerts, planCode(), _sport];
    }

    function identify(start, receipt) {
        if (_start == start) { return; }
        if (_start != null) {
            cancelAlert();
            _last = -1;
            _alerts = 0;
            _latestMs = -1;
            _failures = 0;
        }
        _start = start;
        if (receipt instanceof Lang.Array && (receipt.size() == 2 || receipt.size() == 5) &&
            receipt[0] == start && receipt[1] instanceof Lang.Number &&
            receipt[1] > _last && receipt[1] < 1440) {
            _last = receipt[1];
            if (receipt.size() == 5 && receipt[2] instanceof Lang.Number &&
                    receipt[2] >= 0 && receipt[2] <= _last) {
                _alerts = receipt[2];
            }
            if (_queued > 0 && _queued <= _last) { cancelAlert(); }
        }
    }

    function isCurrent(token, ms, state, start) {
        return token == ticket && _queued > 0 && !_suspended &&
            state == Activity.TIMER_STATE_ON && ms != null &&
            ms / 60000 == _queued && ms >= _latestMs &&
            (_last == _queued || ms % 60000 < 10000) &&
            _start != null && start == _start;
    }

    function displayed() {
        if (_queued > 0 && _queued > _last) {
            _last = _queued;
            _alerts++;
        }
        return snapshot();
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
        _latestMs = -1;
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
        if (state == Activity.TIMER_STATE_OFF) {
            cancelAlert();
            return "Start";
        }
        if (ms == null || ms < 0 || state == null ||
                (state == Activity.TIMER_STATE_ON && ms < _latestMs)) {
            cancelAlert();
            return "--";
        }
        var minute = ms / 60000;
        if (minute != _failureMinute) { _failures = 0; }
        if (_queued >= 0 && _queued != minute) { cancelAlert(); }
        if (state != Activity.TIMER_STATE_ON || _suspended) {
            cancelAlert();
            return "Pauze";
        }
        _latestMs = ms;
        if (minute >= _duration) { elapsed = _duration * 60; return "Einde"; }
        elapsed = ms / 1000;

        // A combined event occupies one active minute. Never look back to
        // earlier windows, and never re-alert after a pause or Auto Pause.
        var food = _food > 0 && minute > 0 && minute % _food == 0;
        var drink = _drink > 0 && minute > 0 && minute % _drink == 0;
        if (food || drink || (_test && minute == 1)) {
            kind = _test ? 4 : (food ? 1 : 0) + (drink ? 2 : 0);
            // The field remains readable for a minute. Suppress an initial
            // buzz more than ten active seconds after its planned instant.
            if (ms % 60000 < 10000 && _last < minute && _queued != minute && _failures < 3) {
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
