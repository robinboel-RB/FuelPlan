package be.fuelplan.watch;

import androidx.health.services.client.PassiveListenerService;
import androidx.health.services.client.data.UserActivityInfo;

/** Only Health Services can bind. Serialize binder callbacks with the timer and alarm receiver. */
public final class WorkoutListener extends PassiveListenerService {
    @Override public void onUserActivityInfoReceived(UserActivityInfo info) {
        getMainExecutor().execute(() -> AutoStart.activity(getApplicationContext(), info));
    }
    @Override public void onPermissionLost() {
        getMainExecutor().execute(() -> AutoStart.lost(getApplicationContext()));
    }
}
