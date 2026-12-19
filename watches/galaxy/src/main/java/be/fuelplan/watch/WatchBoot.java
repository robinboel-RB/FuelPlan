package be.fuelplan.watch;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Health Services forgets passive registrations on a reboot. Never restart a workout here. */
public final class WatchBoot extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if ((!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) &&
                !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) ||
                AutoStart.sport(context) == null) return;
        PendingResult result = goAsync();
        AutoStart.register(context.getApplicationContext(), AutoStart.sport(context), true, result::finish);
    }
}
