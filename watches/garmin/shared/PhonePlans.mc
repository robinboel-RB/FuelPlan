using Toybox.Activity;
using Toybox.Application;
using Toybox.Communications;
using Toybox.Lang;
using Toybox.Time;

// One short-lived proposal per Connect IQ app, never a command to start,
// replace settings, or record intake. Only an explicit watch review can save.
class PhonePlans {
    private var _home;
    private var _menu;
    private var _listening = false;

    function initialize() {}

    function listen(changed) {
        _home = changed;
        if (_listening) { return; }
        if (!(Toybox has :Communications) || !(Communications has :registerForPhoneAppMessages)) {
            return;
        }
        try {
            _listening = true;
            Communications.registerForPhoneAppMessages(method(:receive));
        } catch (e) {
            _listening = false;
        }
    }

    function stop() {
        _home = null;
        _menu = null;
        if (_listening) {
            _listening = false;
            try { Communications.registerForPhoneAppMessages(null); } catch (e) {}
        }
    }

    function onMenu(changed) {
        _menu = changed;
    }

    function receive(message as Communications.PhoneAppMessage) as Void {
        if (!_listening || message == null) { return; }
        var info = Activity.getActivityInfo();
        if (info != null && info.timerState != null && info.timerState != Activity.TIMER_STATE_OFF) {
            return;
        }
        if (offer(message.data)) {
            if (_menu != null) { _menu.invoke(); }
            if (_home != null) { _home.invoke(); }
        }
    }

    function now() {
        return Time.now().value();
    }

    function stored() {
        return Application.Storage.getValue("PhonePlan");
    }

    function put(packet) {
        Application.Storage.setValue("PhonePlan", packet);
    }

    function valid(packet, epoch) {
        if (!(packet instanceof Lang.Array) || packet.size() != 4 ||
                !(packet[0] instanceof Lang.String) || !packet[0].equals("FP1") ||
                !(packet[1] instanceof Lang.Number) || packet[1] < epoch - 600 || packet[1] > epoch + 60 ||
                !(packet[2] instanceof Lang.String) ||
                !(packet[2].equals("running") || packet[2].equals("cycling")) ||
                !(packet[3] instanceof Lang.Number) || packet[3] <= 1) { return false; }
        var timer = new PlanTimer();
        timer.configure(packet[3]);
        var food = timer.foodInterval();
        var drink = timer.drinkInterval();
        var duration = timer.planMinutes();
        return (food > 0 && food < duration) || (drink > 0 && drink < duration);
    }

    function offer(packet) {
        if (!(packet instanceof Lang.Array) || !valid(packet, now())) { return false; }
        try {
            var previous = stored();
            if (previous instanceof Lang.Array && previous.size() >= 2 &&
                    previous[1] instanceof Lang.Number && packet[1] <= previous[1]) {
                return false;
            }
            put(packet);
            return true;
        } catch (e) { return false; }
    }

    function pending() as Lang.Array or Null {
        try {
            var packet = stored();
            if (packet instanceof Lang.Array && valid(packet, now())) { return packet; }
        } catch (e) {}
        return null;
    }

    // Check again on save. A newer message must never replace a preview
    // under the athlete's thumb. Keep just the timestamp after a decision.
    function consume(sent) {
        var packet = pending();
        if (packet == null || packet[1] != sent) { return false; }
        try {
            put(["FP1", sent]);
            return true;
        } catch (e) { return false; }
    }
}
