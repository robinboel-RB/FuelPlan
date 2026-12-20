using Toybox.Application;
using Toybox.Lang;

// Use Garmin's native Menu2, TextPickerDelegate and application properties in
// the simulator. The guard keeps the test deterministic during FIT playback.
(:test)
class SettingsUnderTest extends PlanSettings {
    var busy = false;

    function initialize() {
        PlanSettings.initialize();
    }

    function inActivity() { return busy; }
}

(:test)
function onDevicePreview(logger) {
    var settings = new SettingsUnderTest();
    var pair = settings.views(null);
    if (!(pair instanceof Lang.Array) || pair.size() != 2) { return false; }
    var menu = pair[0];
    var entry = new PlanEntry(settings, "BikeCode");
    var previous = Application.Properties.getValue("BikeCode");
    var run = Application.Properties.getValue("PlanCode");
    try {
        entry.onTextEntered("12022239x", true);
        if (!menu.getItem(1).getLabel().equals("Fietsen")) { return false; }
        entry.onTextEntered("12022239", true);
        if (!menu.getItem(0).getLabel().equals("30 g") ||
                !menu.getItem(1).getLabel().equals("150 ml bij dorst") ||
                !menu.getItem(2).getLabel().equals("Bewaren")) { return false; }
        settings.onBack();
        if (Application.Properties.getValue("BikeCode") != previous) { return false; }
        entry.onTextEntered("12022239", true);
        settings.busy = true;
        settings.onSelect(menu.getItem(2));
        if (Application.Properties.getValue("BikeCode") != previous) { return false; }
        settings.busy = false;
        entry.onTextEntered("12022239", true);
        settings.onSelect(menu.getItem(0));
        settings.onSelect(menu.getItem(1));
        settings.onSelect(menu.getItem(2));
        return Application.Properties.getValue("BikeCode") == 12022239 &&
            Application.Properties.getValue("PlanCode") == run &&
            menu.getItem(1).getSubLabel().equals("12022239");
    } finally {
        Application.Properties.setValue("BikeCode", previous);
    }
}

// Only the clock and persistence are isolated. The parser, replay check,
// menu and property save use the same path as an actual received proposal.
(:test)
class InboxUnderTest extends PhonePlans {
    var epoch = 1800000000;
    var packet = null;

    function initialize() { PhonePlans.initialize(); }
    function now() { return epoch; }
    function stored() { return packet; }
    function put(value) { packet = value; }
}

(:test)
function packetValidation(logger) {
    var inbox = new InboxUnderTest();
    var now = inbox.epoch;
    var bad = [null, 1, [], ["FP1"], ["FP2", now, "running", 12022239],
        ["FP1", now, "running", 12022239, 0], ["FP1", now, "running", "12022239"],
        ["FP1", now, "running", 12022238], ["FP1", now, "running", 0], ["FP1", now, "cycling", 1],
        ["FP1", now, "cycling", 1501072], ["FP1", now, "running", 12000011],
        ["FP1", now, "swimming", 12022239], ["FP1", null, "running", 12022239],
        ["FP1", now - 601, "running", 12022239], ["FP1", now + 61, "cycling", 12022239]];
    for (var i = 0; i < bad.size(); i++) {
        if (inbox.offer(bad[i]) || inbox.pending() != null) { return false; }
    }
    var old = ["FP1", now - 600, "running", 12022239];
    var recent = ["FP1", now + 60, "cycling", 12020017];
    if (!inbox.offer(old) || inbox.offer(old) || !inbox.offer(recent) || inbox.offer(old) ||
            inbox.consume(old[1]) || inbox.pending()[3] != 12020017) { return false; }
    return inbox.consume(recent[1]) && inbox.pending() == null && !inbox.offer(recent);
}

(:test)
function phoneReview(logger) {
    var settings = new SettingsUnderTest();
    var inbox = new InboxUnderTest();
    var stamp = inbox.epoch;
    var run = Application.Properties.getValue("PlanCode");
    var bike = Application.Properties.getValue("BikeCode");
    try {
        Application.Properties.setValue("PlanCode", 0);
        Application.Properties.setValue("BikeCode", 0);
        inbox.offer(["FP1", stamp, "cycling", 12022239]);
        var pair = settings.withPhone(inbox, null);
        if (!(pair instanceof Lang.Array) || pair.size() != 2) { return false; }
        var menu = pair[0];
        if (!menu.getItem(2).getLabel().equals("Van telefoon")) { return false; }
        settings.onSelect(menu.getItem(2));
        if (!menu.getItem(2).getLabel().equals("Bewaren") ||
                Application.Properties.getValue("BikeCode") != 0) { return false; }
        // While reviewing cycling, a newer running plan arrives.
        inbox.offer(["FP1", stamp + 1, "running", 12020017]);
        settings.updatePhone();
        settings.onSelect(menu.getItem(2));
        if (!menu.getItem(2).getLabel().equals("Van telefoon") ||
                Application.Properties.getValue("BikeCode") != 0 ||
                Application.Properties.getValue("PlanCode") != 0) { return false; }
        settings.onSelect(menu.getItem(2));
        inbox.epoch += 602;
        settings.onSelect(menu.getItem(2));
        if (Application.Properties.getValue("PlanCode") != 0) { return false; }
        inbox.offer(["FP1", inbox.epoch, "cycling", 12022239]);
        settings.updatePhone();
        settings.onSelect(menu.getItem(2));
        settings.onSelect(menu.getItem(2));
        return inbox.pending() == null && Application.Properties.getValue("PlanCode") == 0 &&
            Application.Properties.getValue("BikeCode") == 12022239;
    } finally {
        inbox.stop();
        Application.Properties.setValue("PlanCode", run);
        Application.Properties.setValue("BikeCode", bike);
    }
}
