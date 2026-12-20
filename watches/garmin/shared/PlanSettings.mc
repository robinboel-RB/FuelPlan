using Toybox.Application;
using Toybox.Activity;
using Toybox.WatchUi;

// Both apps can configure a sideloaded PRG entirely on the watch. The phone
// app is optional. Its properties and this menu share the same two numbers.
class PlanSettings extends WatchUi.Menu2InputDelegate {
    private var _menu;
    private var _changed;
    private var _key;
    private var _pending = null;
    private var _inbox as PhonePlans or Null;
    private var _hasPhoneItem = false;
    private var _reviewing = null;

    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function views(changed) {
        _changed = changed;
        _menu = new WatchUi.Menu2({:title => "Plancode"});
        _menu.addItem(new WatchUi.MenuItem("Lopen", saved("PlanCode"), 0, null));
        _menu.addItem(new WatchUi.MenuItem("Fietsen", saved("BikeCode"), 1, null));
        return [_menu, self];
    }

    function withPhone(inbox, changed) {
        _inbox = inbox;
        var pair = views(changed);
        _inbox.onMenu(method(:updatePhone));
        updatePhone();
        return pair;
    }

    function removePhone() {
        if (!_hasPhoneItem) { return; }
        _menu.setFocus(0);
        _menu.deleteItem(2);
        _hasPhoneItem = false;
    }

    function updatePhone() {
        if (_inbox == null || _pending != null) { return; }
        var packet = _inbox.pending();
        if (packet == null) {
            removePhone();
            return;
        }
        var label = (packet[2].equals("running") ? "Lopen " : "Fietsen ") + packet[3].toString();
        if (_hasPhoneItem) {
            _menu.getItem(2).setSubLabel(label);
        } else {
            _menu.addItem(new WatchUi.MenuItem("Van telefoon", label, 4, null));
            _hasPhoneItem = true;
        }
        _menu.setFocus(2);
    }

    function saved(key) {
        var timer = new PlanTimer();
        timer.configure(Application.Properties.getValue(key));
        if (timer.planMinutes() < 0) { return "Code?"; }
        var code = timer.planCode();
        return code == 0 ? "Uit" : code == 1 ? "Test" : code.toString();
    }

    function inActivity() {
        var info = Activity.getActivityInfo();
        return info != null && info.timerState != null && info.timerState != Activity.TIMER_STATE_OFF;
    }

    function onSelect(item) {
        var id = item.getId();
        if (_pending == null) {
            if (inActivity()) {
                _menu.setTitle("Eerst stoppen");
                return;
            }
            if (id == 4) {
                var packet = _inbox.pending();
                if (packet == null) {
                    removePhone();
                    _menu.setTitle("Plan verlopen");
                    return;
                }
                _reviewing = packet[1];
                var prop = packet[2].equals("running") ? "PlanCode" : "BikeCode";
                preview(prop, packet[3].toString());
                return;
            }
            var key = id == 0 ? "PlanCode" : "BikeCode";
            WatchUi.pushView(new WatchUi.TextPicker(""), new PlanEntry(self, key), WatchUi.SLIDE_UP);
            return;
        }
        // Scroll or press SELECT through the two preview rows. Neither saves.
        if (id == 0 || id == 1) {
            _menu.setFocus(id == 0 ? 1 : 2);
            return;
        }
        if (id != 2) {
            restore("Plancode");
            return;
        }
        if (inActivity()) {
            restore("Eerst stoppen");
            return;
        }
        if (_reviewing != null) {
            var consumed = _inbox.consume(_reviewing);
            _reviewing = null;
            if (!consumed) {
                restore("Check nieuw plan");
                return;
            }
        }
        try {
            Application.Properties.setValue(_key, _pending);
        } catch (e) {
            restore("Niet bewaard");
            return;
        }
        restore("Bewaard");
        if (_changed != null) { _changed.invoke(); }
    }

    // TextPicker dismisses itself. Update the underlying menu instead of
    // pushing a second view during the native keyboard's closing animation.
    function preview(key, text) {
        _key = key;
        var timer = new PlanTimer();
        if (!timer.readCode(text)) {
            _menu.setTitle("Code ongeldig");
            return;
        }
        removePhone();
        _pending = timer.planCode();
        var sport = _key.equals("PlanCode") ? "Lopen" : "Fietsen";
        _menu.setTitle(sport + (_pending > 0 ? " " + timer.planMinutes().toString() + " min" : ""));
        var food = timer.foodInterval();
        var drink = timer.drinkInterval();
        var ml = timer.volume();
        var first = _menu.getItem(0);
        var second = _menu.getItem(1);
        first.setLabel(_pending == 1 ? "Polstest" : food > 0 ? "30 g" : "Eten uit");
        first.setSubLabel(_pending == 1 ? "Na 1 min" : food > 0 ? "Om de " + food.toString() + " min" : null);
        second.setLabel(drink == 0 ? "Dorstcheck uit" : ml > 0 ? ml.toString() + " ml bij dorst" : "Dorst?");
        second.setSubLabel(drink > 0 ? "Om de " + drink.toString() + " min" : null);
        _menu.addItem(new WatchUi.MenuItem("Bewaren", _pending.toString(), 2, null));
        _menu.addItem(new WatchUi.MenuItem("Annuleren", null, 3, null));
        _menu.setFocus(0);
    }

    function restore(title) {
        if (_reviewing != null) {
            _inbox.consume(_reviewing);
            _reviewing = null;
        }
        _pending = null;
        _menu.setFocus(0);
        _menu.deleteItem(3);
        _menu.deleteItem(2);
        _menu.setTitle(title);
        _menu.getItem(0).setLabel("Lopen");
        _menu.getItem(0).setSubLabel(saved("PlanCode"));
        _menu.getItem(1).setLabel("Fietsen");
        _menu.getItem(1).setSubLabel(saved("BikeCode"));
        _menu.setFocus(_key.equals("PlanCode") ? 0 : 1);
        updatePhone();
    }

    function onBack() {
        if (_pending != null) { restore("Plancode"); }
        else {
            if (_inbox != null) { _inbox.onMenu(null); }
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        }
    }
}

class PlanEntry extends WatchUi.TextPickerDelegate {
    private var _owner;
    private var _key;

    function initialize(owner, key) {
        TextPickerDelegate.initialize();
        _owner = owner;
        _key = key;
    }

    function onTextEntered(text, changed) {
        _owner.preview(_key, text);
        return true;
    }

    function onCancel() {
        return true;
    }
}
