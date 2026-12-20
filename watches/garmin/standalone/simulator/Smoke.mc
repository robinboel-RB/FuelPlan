using Toybox.Application;
using Toybox.Activity;
using Toybox.System;
using Toybox.Timer;

// Only the temporary simulator project includes this directory. Exercise the
// actual SoloView, delegate, Garmin session, FIT fields and timer. Supply an
// in-memory example code without touching settings or using a phone.
class SmokeApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new SmokeView();
        return [view, new SoloKeys(view)];
    }
}

class SmokeView extends SoloView {
    private var _keys;
    private var _driver;
    private var _step = 0;
    private var _pausedAt = 0;

    function initialize() {
        SoloView.initialize();
        _keys = new SoloKeys(self);
        _driver = new Timer.Timer();
    }

    function readCode(cycling) { return 12022239; }

    function onShow() {
        SoloView.onShow();
        if (_step == 0) { _driver.start(method(:advance), 1500, true); }
    }

    function check(ok) {
        if (!ok) {
            _driver.stop();
            System.error("SOLO SMOKE FAILED step=" + _step.toString() + " page=" + _page.toString());
        }
    }

    function advance() {
        _step++;
        var info = Activity.getActivityInfo();
        System.println("SOLO step=" + _step.toString() + " page=" + _page.toString() +
            " timer=" + info.timerTime + " state=" + info.timerState + " notice=" + _info);
        if (_step == 1) {
            _keys.onNextPage();
            _keys.onSelect();
            check(_page == :review && _workout.ready());
        } else if (_step == 2) {
            _keys.onSelect();
            check(_page == :live);
        } else if (_step == 3) {
            check(info.timerState == Activity.TIMER_STATE_ON && info.timerTime > 0);
            _keys.onBack();
            _keys.onSelect();
            check(_workout.grams == 15 && _page == :stats);
        } else if (_step == 4) {
            _keys.onBack();
            _keys.onNextPage();
            _keys.onSelect();
            check(_workout.grams == 45);
        } else if (_step == 5) {
            _keys.onBack();
            _keys.onPreviousPage();
            _keys.onSelect();
            check(_workout.grams == 15);
        } else if (_step == 6) {
            _keys.onBack();
            _keys.onNextPage();
            _keys.onNextPage();
            _keys.onSelect();
            check(_workout.drinks == 1 && _workout.waterMl() == 150);
        } else if (_step == 7) {
            _keys.onSelect();
            check(_page == :pause);
        } else if (_step == 8) {
            check(info.timerState != Activity.TIMER_STATE_ON);
            _pausedAt = info.timerTime;
        } else if (_step == 9) {
            check(info.timerTime == _pausedAt);
            _keys.onSelect();
            check(_page == :live);
        } else if (_step == 10) {
            check(info.timerState == Activity.TIMER_STATE_ON && info.timerTime > _pausedAt);
            _keys.onSelect();
            check(_page == :pause);
        } else if (_step == 11) {
            _keys.onNextPage();
            _keys.onSelect();
            check(_page == :result && _info.equals("Opgeslagen"));
        } else {
            _driver.stop();
            check(_workout.timer.alertCount() == 0);
            System.println("SOLO SMOKE SAVED 12022239 0 15 150 1");
            System.exit();
        }
    }
}
