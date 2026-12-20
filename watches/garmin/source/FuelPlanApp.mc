using Toybox.Application;
using Toybox.Activity;
using Toybox.Attention;
using Toybox.Graphics;
using Toybox.System;
using Toybox.WatchUi;
using Toybox.FitContributor;

class FuelPlanApp extends Application.AppBase {
    private var _field;
    private var _inbox;

    function initialize() {
        AppBase.initialize();
        _inbox = new PhonePlans();
    }

    // Communications was opened to foreground data fields in CIQ 5.0.
    // On older firmware leave the manual on-watch code entry available.
    function listen() {
        if (System.getDeviceSettings().monkeyVersion[0] >= 5) { _inbox.listen(null); }
    }

    function getInitialView() {
        _field = new FuelPlanField();
        listen();
        return [_field];
    }

    function getSettingsView() {
        listen();
        return new PlanSettings().withPhone(_inbox, method(:onSettingsChanged));
    }

    function onStop(state) {
        _inbox.stop();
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
    private var _codeField;
    private var _countField;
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
        // Summary only. A painted reminder is never an intake registration.
        try {
            _codeField = createField("fuelplan_code", 0, FitContributor.DATA_TYPE_UINT32,
                {:mesgType => FitContributor.MESG_TYPE_SESSION, :units => "code"});
            _countField = createField("fuelplan_alerts", 1, FitContributor.DATA_TYPE_UINT16,
                {:mesgType => FitContributor.MESG_TYPE_SESSION, :units => "keer"});
        } catch (e) {
            // A FIT contribution failure must not disable wrist guidance.
            _codeField = null;
            _countField = null;
        }
        loadPlan();
    }

    function saveSession() {
        _receipt = _timer.snapshot();
        try {
            Application.Storage.setValue("LastFuelCue", _receipt);
        } catch (e) {
            // In-memory de-duplication remains active if storage is full.
        }
        if (_codeField != null && _countField != null) {
            try {
                _codeField.setData(_timer.planCode());
                _countField.setData(_timer.alertCount());
            } catch (e) {
                // A failed recording should not abort a scheduled alert.
            }
        }
    }

    function sport() {
        var profile = Activity.getProfileInfo();
        return profile == null ? null : profile.sport;
    }

    function loadPlan() {
        if (_timer.startId() != null) { return; }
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
        _timer.reset();
        _timer.suspend();
        _receipt = null;
        loadPlan();
    }

    function compute(info) {
        var current = sport();
        if (info.timerState == Activity.TIMER_STATE_OFF) {
            if (_timer.startId() != null) {
                _timer.reset();
                loadPlan();
            } else if (current != _profile) {
                loadPlan();
            }
        } else if (info.timerState != null) {
            if (info.startTime == null || current == null) {
                _timer.cancelAlert();
                _message = "--";
                return;
            }
            var start = info.startTime.value();
            if (_timer.startId() != start) {
                _profile = current;
                if (!_timer.bind(start, current, Application.Properties.getValue("PlanCode"),
                        Application.Properties.getValue("BikeCode"), _receipt)) {
                    _profile = null;
                }
                saveSession();
            }
            // Do not reinterpret a running plan mid-session as a cycling plan.
            if (current != _profile) {
                _timer.cancelAlert();
                _message = "Uit";
                return;
            }
        }
        _message = _timer.update(info.timerTime, info.timerState);
        if (_timer.notifyNow) {
            try {
                showAlert(new PlanAlert(_message, _timer, _face, self, _profile));
            } catch (e) {
                _timer.retry();
            }
        }
    }

    // A redraw can arrive before the first compute or just after a pause.
    function onUpdate(dc) {
        var current = _message.equals("--") || _message.equals("Pauze") ||
            _message.equals("Uit") ? null : _timer;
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
    private var _field;
    private var _profile;

    function initialize(message, timer, face, field, profile) {
        DataFieldAlert.initialize();
        _field = field;
        _profile = profile;
        _face = face;
        _message = message;
        _timer = timer;
        _ticket = timer.ticket;
    }

    function onUpdate(dc) {
        var info = Activity.getActivityInfo();
        var valid = info != null && info.startTime != null && _field.sport() == _profile &&
            _timer.isCurrent(_ticket, info.timerTime, info.timerState, info.startTime.value());
        var text = valid ? _message : "Vervallen";
        _face.draw(dc, Graphics.COLOR_BLACK, 0, text, valid ? _timer : null);
        if (valid && !_shown) {
            _shown = true;
            _timer.displayed();
            _field.saveSession();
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
