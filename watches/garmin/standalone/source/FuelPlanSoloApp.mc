using Toybox.Activity;
using Toybox.Application;
using Toybox.Attention;
using Toybox.Graphics;
using Toybox.Timer;
using Toybox.WatchUi;

class FuelPlanSoloApp extends Application.AppBase {
    private var _view;

    function initialize() { AppBase.initialize(); }

    function getInitialView() {
        _view = new SoloView();
        _view.watchForPhone();
        return [_view, new SoloKeys(_view)];
    }

    function onSettingsChanged() {
        if (_view != null) { _view.planChanged(); }
    }

    function onStop(state) {
        if (_view != null) { _view.shutdown(); }
    }
}

class SoloKeys extends WatchUi.BehaviorDelegate {
    private var _view;

    function initialize(view) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onNextPage() { return _view.move(1); }
    function onPreviousPage() { return _view.move(-1); }
    function onSelect() { return _view.select(); }
    function onBack() { return _view.back(); }
}

// A single foreground view keeps sampling the Garmin timer while choosing
// a portion. A cue takes priority over the intake page but never logs a dose.
class SoloView extends WatchUi.View {
    private var _face;
    private var _refresh;
    protected var _workout;
    private var _rec;
    private var _inbox;
    private var _canLog = false;
    protected var _page = :home;
    private var _index = 0;
    private var _options;
    protected var _info = null;

    function initialize() {
        View.initialize();
        _face = new PlanFace();
        _refresh = new Timer.Timer();
        _options = ["Plancode", "Lopen", "Fietsen"];
    }

    function watchForPhone() {
        if (_inbox == null) { _inbox = new PhonePlans(); }
        _inbox.listen(method(:refresh));
    }

    function page(id, entries) {
        _page = id;
        _options = entries;
        _index = 0;
        _info = null;
        WatchUi.requestUpdate();
    }

    function home() {
        _rec = null;
        _workout = null;
        if (_inbox != null) { watchForPhone(); }
        page(:home, ["Plancode", "Lopen", "Fietsen"]);
    }

    function planChanged() {
        if (_rec == null) { home(); }
        // Never change a reviewed plan during recording or while paused.
    }

    function settings() {
        var pair = new PlanSettings().withPhone(_inbox, method(:planChanged));
        WatchUi.pushView(pair[0], pair[1], WatchUi.SLIDE_UP);
    }

    function readCode(cycling) {
        return Application.Properties.getValue(cycling ? "BikeCode" : "PlanCode");
    }

    function review(cycling) {
        var code = readCode(cycling);
        _workout = new SoloWorkout(cycling ? Activity.SPORT_CYCLING : Activity.SPORT_RUNNING, code);
        page(:review, null);
    }

    function move(delta) {
        if (_options != null) {
            var n = _options.size();
            _index = (_index + delta + n) % n;
            _info = null;
            WatchUi.requestUpdate();
        } else if (_page == :live || _page == :stats) {
            page(_page == :live ? :stats : :live, null);
        }
        return true;
    }

    function back() {
        if (_page == :home) { return false; }
        if (_page == :review || _page == :result) { home(); }
        else if (_page == :discard) { paused(); }
        else if (_page == :intake) { page(:live, null); }
        else if (_page == :live || _page == :stats) {
            if (_workout.trial()) { page(:live, null); }
            else if (_canLog) { intake(); }
        }
        // BACK must never exit an unfinished session.
        return true;
    }

    function select() {
        if (_page == :home) {
            if (_index == 0) { settings(); }
            else { review(_index == 2); }
        } else if (_page == :review) {
            if (!_workout.ready()) { settings(); }
            else {
                if (_inbox != null) { _inbox.stop(); }
                _rec = new SoloRecording(_workout);
                if (!start()) {
                    _rec = null;
                    if (_inbox != null) { watchForPhone(); }
                }
            }
        } else if (_page == :live || _page == :stats) {
            if (_rec.pause()) {
                _refresh.stop();
                paused();
            } else { error("Pauze mislukt"); }
        } else if (_page == :pause) {
            if (_index == 0) { start(); }
            else if (_index == 1 && !_workout.trial()) { finish(true); }
            else { page(:discard, ["Terug", "Verwijder"]); }
        } else if (_page == :discard) {
            if (_index == 0) { paused(); }
            else { finish(false); }
        } else if (_page == :intake) {
            if (!_canLog) { page(:live, null); }
            else if (_workout.log(_options[_index])) {
                _rec.writeSummary();
                page(:stats, null);
            } else { error("Logboek vol"); }
        } else if (_page == :result) { home(); }
        return true;
    }

    function error(text) {
        _info = text;
        WatchUi.requestUpdate();
    }

    function start() {
        if (!_rec.start()) {
            error("Start mislukt");
            return false;
        }
        _canLog = false;
        page(:live, null);
        _refresh.start(method(:refresh), 1000, true);
        return true;
    }

    function refresh() { WatchUi.requestUpdate(); }

    function paused() {
        page(:pause, _workout.trial() ? ["Hervatten", "Verwijderen"] :
            ["Hervatten", "Opslaan", "Verwijderen"]);
    }

    function finish(save) {
        if (!_rec.finish(save)) {
            error(save ? "Opslaan mislukt" : "Niet verwijderd");
            return;
        }
        page(:result, null);
        _info = save ? "Opgeslagen" : "Verwijderd";
    }

    function shutdown() {
        if (_inbox != null) { _inbox.stop(); }
        // As in the SDK RecordSample, preserve a real session on forced
        // shutdown. An ordinary exit is possible only from the home screen.
        if (_rec != null && _page != :result) {
            if (_rec.running()) {
                _refresh.stop();
                _rec.pause();
            }
            _rec.finish(!_workout.trial());
        }
    }

    function intake() {
        var choices = [];
        if (_workout.timer.foodInterval() > 0) {
            choices.add(15);
            choices.add(30);
        }
        if (_workout.timer.drinkInterval() > 0) { choices.add(0); }
        if (_workout.last() != null) { choices.add(-1); }
        page(:intake, choices);
    }

    function portion(amount) {
        if (amount > 0) { return amount.toString() + " g"; }
        var ml = _workout.timer.volume();
        return ml == 0 ? "Gedronken" : ml.toString() + " ml";
    }

    function drinkTotal() {
        if (_workout.timer.volume() == 0) { return _workout.drinks.toString() + "x water"; }
        return _workout.waterMl().toString() + " ml";
    }

    function totals() {
        return _workout.grams.toString() + " g  /  " + drinkTotal();
    }

    function menu(dc) {
        var title = "FuelPlan Solo";
        var value = _options[_index];
        var detail = _index == 0 ? "Code invoeren" : "Plan bekijken";
        if (_page == :home && _index == 0 && _inbox != null && _inbox.pending() != null) {
            detail = "Van telefoon";
        }
        if (_page == :intake) {
            title = value == -1 ? "Ongedaan maken" : "Genomen";
            value = portion(value == -1 ? _workout.last() : value);
            detail = totals();
        } else if (_page == :pause) {
            title = "Pauze  " + _face.clock(_workout.seconds);
            detail = _workout.trial() ? "Polstest" : totals();
        } else if (_page == :discard) {
            title = "Verwijderen?";
            detail = "Zonder opslaan";
        }
        var index = (_index + 1).toString() + "/" + _options.size().toString();
        panel(dc, title, value, _info == null ? detail : _info, "UP/DOWN  " + index);
    }

    function preview(dc) {
        var name = _workout.sport == Activity.SPORT_CYCLING ? "Fietsen" : "Lopen";
        var plan = _workout.timer;
        if (!_workout.ready()) {
            panel(dc, name, plan.planMinutes() < 0 ? "Code?" : "Geen seintjes",
                "START voor code", "BACK terug");
            return;
        }
        var food = plan.foodInterval() > 0 ? "30 g / " + plan.foodInterval().toString() + " min" : "Eten uit";
        var water = "Dorstcheck uit";
        if (plan.drinkInterval() > 0) {
            var volume = plan.volume() == 0 ? "Dorst" : plan.volume().toString() + " ml?";
            water = volume + " / " + plan.drinkInterval().toString() + " min";
        }
        if (_workout.trial()) { food = "Polstest"; water = "Na 1 minuut"; }
        panel(dc, name + " " + plan.planMinutes().toString() + " min", food,
            _info == null ? water : _info, "START  " + plan.planCode().toString());
    }

    // Keep every line inside the corresponding chord of a round display.
    function panel(dc, title, value, detail, hint) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var x = w / 2;
        dc.setColor(0xCCFF55, Graphics.COLOR_BLACK);
        dc.clear();
        _face.line(dc, x, h * 22 / 100, w * 68 / 100, h * 15 / 100, title, Graphics.FONT_SMALL);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        _face.line(dc, x, h * 44 / 100, w * 88 / 100, h * 23 / 100, value, Graphics.FONT_LARGE);
        dc.setColor(0x88DDFF, Graphics.COLOR_BLACK);
        _face.line(dc, x, h * 63 / 100, w * 84 / 100, h * 14 / 100, detail, Graphics.FONT_SMALL);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        _face.line(dc, x, h * 79 / 100, w * 63 / 100, h * 12 / 100, hint, Graphics.FONT_TINY);
    }

    function onUpdate(dc) {
        if (_page == :review) { preview(dc); }
        else if (_page == :result) {
            panel(dc, _info, _face.clock(_workout.seconds), totals(), "START terug");
        } else if (_rec != null && _rec.running()) { live(dc); }
        else { menu(dc); }
    }

    function live(dc) {
        var current = Activity.getActivityInfo();
        var timer = _workout.timer;
        var id = current == null || current.startTime == null ? null : current.startTime.value();
        if (id == null || (timer.startId() != null && timer.startId() != id)) {
            _canLog = false;
            if (_page == :intake) { page(:live, null); }
            timer.cancelAlert();
            panel(dc, "FuelPlan Solo", "Wacht op tijd", "Controleer timer", "START pauze");
            return;
        }
        timer.identify(id, null);
        var message = _workout.sample(current.timerTime, current.timerState);
        _canLog = current.timerState == Activity.TIMER_STATE_ON && !message.equals("--");
        if (!_canLog && _page == :intake) { page(:live, null); }
        var show = timer.notifyNow &&
            timer.isCurrent(timer.ticket, current.timerTime, current.timerState, id);
        if (show) {
            // New cues interrupt the secondary screen, never a button press.
            _page = :live;
            _options = null;
            _info = null;
        }
        if (_page == :intake) { menu(dc); }
        else if (_page == :stats || _info != null || message.equals("Einde") || message.equals("Genoteerd")) {
            var heading = message.equals("Einde") ? "Plan klaar" :
                message.equals("Genoteerd") ? message : _canLog ? "Opname" : "Pauze";
            var hint = _workout.trial() ? "START pauze" : "BACK inname";
            if (_rec.fitPending) { hint = "FIT fout"; }
            if (message.equals("Einde")) { hint = "START stop"; }
            panel(dc, _info == null ? heading : _info, _face.clock(_workout.seconds), totals(), hint);
        } else {
            _face.draw(dc, Graphics.COLOR_BLACK, 0, message, timer);
        }
        if (show) {
            timer.displayed();
            _rec.writeSummary();
            if (Attention has :vibrate) {
                try { Attention.vibrate([new Attention.VibeProfile(80, 450)]); } catch (e) {}
            }
            if (Attention has :backlight) {
                try { Attention.backlight(true); } catch (e) {}
            }
        }
    }
}
