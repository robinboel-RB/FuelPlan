package be.fuelplan.watch;

/** Private entry from the existing planner. No external link may replace its selection. */
public final class GarminActivity extends be.fuelplan.garmin.TransferActivity {
    @Override protected boolean integrated() { return true; }

    @Override protected boolean stillCurrent(int code, boolean cycling) {
        PhonePlan current = HomeActivity.savedPlan(this);
        return Watches.available(this, current) && current.cycling == cycling &&
            current.code().equals(Integer.toString(code));
    }
}
