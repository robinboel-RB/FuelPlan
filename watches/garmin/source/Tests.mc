using Toybox.Activity;

(:test)
function boundaries(logger) {
    var on = Activity.TIMER_STATE_ON;
    return fuelDisplay(0, on, 120, 60).equals("60 min") &&
        fuelDisplay(3599999, on, 120, 60).equals("1 min") &&
        fuelDisplay(3600000, on, 120, 60).equals("30 g") &&
        fuelDisplay(3659999, on, 120, 60).equals("30 g") &&
        fuelDisplay(3660000, on, 120, 60).equals("Klaar") &&
        fuelDisplay(7200000, on, 120, 60).equals("Einde") &&
        fuelDisplay(7200000, on, 121, 120).equals("30 g") &&
        fuelDisplay(7200000, on, 121, 30).equals("30 g");
}

(:test)
function inactive(logger) {
    var on = Activity.TIMER_STATE_ON;
    return fuelDisplay(1800000, on, 0, 30).equals("Uit") &&
        fuelDisplay(1800000, on, 75, 30).equals("Uit") &&
        fuelDisplay(1800000, on, 76, 30).equals("30 g") &&
        fuelDisplay(1800000, on, 76, 76).equals("Uit") &&
        fuelDisplay(1800000, Activity.TIMER_STATE_PAUSED, 76, 30).equals("Pauze") &&
        fuelDisplay(1800000, Activity.TIMER_STATE_STOPPED, 76, 30).equals("Pauze") &&
        fuelDisplay(null, on, 120, 30).equals("--") &&
        fuelDisplay(1800000, on, 120, 29).equals("Inst.") &&
        fuelDisplay(1800000, on, 120, 121).equals("Inst.") &&
        fuelDisplay(1800000, on, null, 60).equals("Inst.");
}
