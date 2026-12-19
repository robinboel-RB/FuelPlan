package be.fuelplan.watch;

import android.Manifest;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import androidx.health.services.client.data.ExerciseInfo;
import androidx.health.services.client.data.ExerciseType;
import androidx.health.services.client.data.UserActivityInfo;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashSet;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.shadows.ShadowSystemClock;

import static androidx.health.services.client.data.UserActivityState.*;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w192dp-h192dp-round")
@LooperMode(LooperMode.Mode.PAUSED)
public class AutoStartTest {
    private Application app;
    private NotificationManager notices;
    private long anchor, elapsedAnchor;
    private long wall() { return anchor + SystemClock.elapsedRealtime() - elapsedAnchor; }

    private static void advance(long ms) {
        ShadowSystemClock.advanceBy(Duration.ofMillis(ms));
    }

    @Before public void setup() {
        app = RuntimeEnvironment.getApplication();
        notices = app.getSystemService(NotificationManager.class);
        shadowOf(app).grantPermissions(Manifest.permission.ACTIVITY_RECOGNITION,
            Manifest.permission.POST_NOTIFICATIONS);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, 7);
        app.getSharedPreferences("auto", Context.MODE_PRIVATE).edit().clear().commit();
        app.getSharedPreferences("timer", Context.MODE_PRIVATE).edit().clear().commit();
        AutoStart.observe(null);
        advance(600_000);
        Plan p = new Plan();
        p.mode = Plan.LOCAL;
        p.duration = 180;
        p.interval = 30;
        p.drink = 20;
        p.ml = 150;
        Reminder.save(app, p);
        AutoStart.arm(app, AutoStart.RUN);
        anchor = app.getSharedPreferences("auto", Context.MODE_PRIVATE).getLong("cursor", -1);
        elapsedAnchor = SystemClock.elapsedRealtime();
        advance(5000);
    }

    private Plan snapshot() {
        Plan p = new Plan();
        Reminder.restore(app, p);
        return p;
    }

    private long alarm() {
        return app.getSharedPreferences("timer", Context.MODE_PRIVATE).getLong("target", -1);
    }

    private void start(long time, ExerciseType type) {
        AutoStart.activity(app, UserActivityInfo.createActiveExerciseState(
            new ExerciseInfo(1, type), Instant.ofEpochMilli(time)), wall());
    }

    private void end(long time) {
        AutoStart.activity(app, UserActivityInfo.createPassiveActivityState(Instant.ofEpochMilli(time)), wall());
    }

    private static Button find(View v, String name) {
        if (v.getVisibility() != View.VISIBLE) return null;
        if (v instanceof Button && name.contentEquals(((Button)v).getText())) return (Button)v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0; i<group.getChildCount(); i++) {
                Button b = find(group.getChildAt(i), name);
                if (b != null) return b;
            }
        }
        return null;
    }

    @Test public void onlyConfirmedMatchingThirdPartySportStarts() {
        assertFalse(AutoStart.supports(new HashSet<>(Arrays.asList(USER_ACTIVITY_EXERCISE))));
        assertTrue(AutoStart.supports(new HashSet<>(Arrays.asList(USER_ACTIVITY_EXERCISE, USER_ACTIVITY_PASSIVE))));
        assertFalse(AutoStart.matches(AutoStart.RUN, null));
        for (int status : new int[]{0,2,3})
            assertFalse(AutoStart.matches(AutoStart.RUN, new ExerciseInfo(status, ExerciseType.RUNNING)));
        assertTrue(AutoStart.matches(AutoStart.BIKE, new ExerciseInfo(1, ExerciseType.BIKING_STATIONARY)));
        assertTrue(AutoStart.matches(AutoStart.BIKE, new ExerciseInfo(1, ExerciseType.MOUNTAIN_BIKING)));
        assertFalse(AutoStart.matches(AutoStart.RUN, new ExerciseInfo(1, ExerciseType.WALKING)));
        start(anchor - 100, ExerciseType.RUNNING);
        start(anchor + 50000, ExerciseType.RUNNING);
        start(anchor + 1, ExerciseType.BIKING);
        assertTrue(snapshot().idle());
        end(anchor + 2);
        start(anchor + 3, ExerciseType.RUNNING_TREADMILL);
        assertTrue(snapshot().automatic);
    }

    @Test public void duplicateSignalsDoNotRestartAndFirstAlarmUsesActualStart() {
        long start = wall() - 3000;
        start(start, ExerciseType.RUNNING);
        Plan p = snapshot();
        assertTrue(p.running() && p.automatic);
        assertEquals(start, p.startUtc);
        assertEquals(20 * Plan.MIN - 3000, alarm() - SystemClock.elapsedRealtime(), 50);
        long first = alarm();
        start(start, ExerciseType.RUNNING);
        start(start + 1, ExerciseType.RUNNING);
        end(start - 1);
        assertEquals(first, alarm());
        assertEquals(1, shadowOf(notices).size());
        Notification started = shadowOf(notices).getNotification(1);
        assertEquals("FuelPlan gestart", started.extras.getString(Notification.EXTRA_TITLE));
        advance(first - SystemClock.elapsedRealtime());
        Intent due = new Intent().putExtra("target", first);
        new Reminder().onReceive(app, due);
        assertEquals(Plan.WATER, snapshot().pending);
        assertEquals(0, snapshot().drinks);
        assertEquals(first + 10 * Plan.MIN, alarm());
        new Reminder().onReceive(app, due);
        assertEquals(first + 10 * Plan.MIN, alarm());
        end(wall());
        assertTrue(snapshot().finished);
        assertFalse(snapshot().running());
        assertEquals(0, snapshot().pending);
        assertEquals(0, shadowOf(notices).size());
        assertEquals(-1, alarm());
        assertEquals(1, AutoStart.history(app).size());
        String result = snapshot().report();
        advance(2000);
        start(wall(), ExerciseType.RUNNING);
        assertEquals(result, AutoStart.history(app).get(0));
        assertTrue(snapshot().running());
        assertEquals(0, snapshot().seen);
        assertEquals(150, snapshot().ml);
    }

    @Test public void aManualTimerIsNeverReplacedOrStopped() {
        Plan p = snapshot();
        p.start(SystemClock.elapsedRealtime());
        Reminder.save(app, p);
        start(anchor + 1, ExerciseType.RUNNING);
        end(anchor + 2);
        assertTrue(snapshot().running());
        assertFalse(snapshot().automatic);
        p.pause(SystemClock.elapsedRealtime());
        Reminder.save(app, p);
        start(anchor + 3, ExerciseType.RUNNING);
        end(anchor + 4);
        assertFalse(snapshot().running());
        assertFalse(snapshot().finished);
    }

    @Test public void lostPermissionDisarmsAndCancelsPendingAlarm() {
        start(anchor + 1, ExerciseType.RUNNING);
        assertTrue(snapshot().running());
        shadowOf(app).denyPermissions(Manifest.permission.ACTIVITY_RECOGNITION);
        AutoStart.lost(app);
        assertNull(AutoStart.sport(app));
        assertFalse(snapshot().running());
        assertEquals(-1, alarm());
        assertEquals(0, shadowOf(notices).size());
        start(anchor + 2, ExerciseType.RUNNING);
        assertFalse(snapshot().running());
    }

    @Test public void oldActivitiesAndNoOptInAreIgnored() {
        advance(10 * Plan.MIN);
        start(anchor + 1, ExerciseType.RUNNING);
        assertTrue(snapshot().idle());
        end(wall());
        app.getSharedPreferences("auto", Context.MODE_PRIVATE).edit().clear().commit();
        start(wall(), ExerciseType.RUNNING);
        assertTrue(snapshot().idle());
    }

    @Test public void callbackRefreshesVisibleActivityAndPauseBlocksReplay() {
        try (ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = controller.get().findViewById(android.R.id.content);
            assertNotNull(find(root,"Autostart"));
            start(anchor + 1, ExerciseType.RUNNING);
            assertNull(find(root,"Start"));
            assertNotNull(find(root,"Pauze"));
            assertEquals(-1, alarm());
            find(root, "Pauze").performClick();
            assertFalse(snapshot().running());
            start(anchor + 2, ExerciseType.RUNNING);
            assertFalse(snapshot().running());
            find(root, "Hervat").performClick();
            controller.pause();
            assertTrue(alarm() > 0);
            controller.resume();
            end(wall());
            assertNotNull(find(root, "Naar mijn plan"));
            assertNotNull(find(root, "Vorige trainingen"));
            find(root, "Naar mijn plan").performClick();
            assertTrue(snapshot().idle());
            assertEquals(Plan.LOCAL, snapshot().mode);
            assertEquals(1, AutoStart.history(app).size());
        }
    }

    @Test public void setupCanBeCompletedWithoutPhoneAndRequiresSeparateConsent() {
        app.getSharedPreferences("auto", Context.MODE_PRIVATE).edit().clear().commit();
        shadowOf(app).denyPermissions(Manifest.permission.ACTIVITY_RECOGNITION);
        try (ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).setup()) {
            MainActivity a = controller.get();
            View root = a.findViewById(android.R.id.content);
            find(root, "Plancode").performClick();
            android.app.Dialog d = org.robolectric.shadows.ShadowDialog.getLatestDialog();
            android.widget.EditText input = (android.widget.EditText) d.getWindow().getDecorView().findFocus();
            int payload = 180122;
            input.setText(String.valueOf(payload * 100 + payload % 97));
            input.onEditorAction(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
            find(root, "Overnemen").performClick();
            assertTrue(snapshot().idle());
            assertEquals(150, snapshot().ml);
            assertEquals(Plan.VISIBLE, snapshot().mode);
            find(root, "Autostart").performClick();
            find(root, "Fietsen").performClick();
            find(root, "18+ · Inschakelen").performClick();
            a.onRequestPermissionsResult(2, new String[]{Manifest.permission.ACTIVITY_RECOGNITION},
                new int[]{android.content.pm.PackageManager.PERMISSION_DENIED});
            assertNull(AutoStart.sport(app));
            start(anchor + 1, ExerciseType.BIKING);
            assertTrue(snapshot().idle());
            assertNotNull(find(root, "Start"));
        }
    }

    @Test public void turningOffAutomaticModeEndsOnlyTheCompanionAndClearsItsAlarm() {
        start(anchor + 1, ExerciseType.RUNNING);
        advance(6000);
        try (ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = controller.get().findViewById(android.R.id.content);
            find(root, "Autostart uitzetten").performClick();
            assertNull(AutoStart.sport(app));
            assertTrue(snapshot().finished);
            assertFalse(snapshot().running());
            assertEquals(-1, alarm());
            assertEquals(1, AutoStart.history(app).size());
            end(wall());
            advance(1000);
            start(wall(), ExerciseType.RUNNING);
            assertFalse(snapshot().running());
        }
    }

    private void enterWebPlan() {
        AutoStart.disable(app, "");
        try (ActivityController<MainActivity> controller = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = controller.get().findViewById(android.R.id.content);
            assertTrue(find(root, "Plancode").performClick());
            android.app.Dialog d = org.robolectric.shadows.ShadowDialog.getLatestDialog();
            android.widget.EditText txt = (android.widget.EditText) d.getWindow().getDecorView().findFocus();
            txt.setText("2001028"); // 20 min, no food, one thirst check after 15 min
            assertTrue(find(d.getWindow().getDecorView(), "Bekijk plan").performClick());
            assertTrue(find(root, "Overnemen").performClick());
            assertTrue(snapshot().idle());
            assertEquals(20, snapshot().duration);
            assertEquals(15, snapshot().drink);
            assertEquals(0, snapshot().ml);
            assertEquals(0, snapshot().interval);
            assertTrue(find(root, "Autostart").performClick());
            assertTrue(find(root, "Lopen").performClick());
            assertNotNull(find(root, "18+ · Inschakelen"));
        }
        // Replace hardware registration with its successful completion.
        Plan p = snapshot();
        p.mode = Plan.LOCAL;
        Reminder.save(app, p);
        AutoStart.arm(app, AutoStart.RUN);
        anchor = app.getSharedPreferences("auto", Context.MODE_PRIVATE).getLong("cursor", -1);
        elapsedAnchor = SystemClock.elapsedRealtime();
        advance(3000);
        start(wall(), ExerciseType.RUNNING);
        assertEquals(15 * Plan.MIN, alarm() - SystemClock.elapsedRealtime());
    }
    @Test public void oneThirstCheckAtMinuteFifteen() {
        enterWebPlan();
        long target = alarm();
        advance(15 * Plan.MIN);
        new Reminder().onReceive(app, new Intent().putExtra("target", target));
        assertEquals(Plan.WATER, snapshot().pending);
        assertEquals("Dorst?", shadowOf(notices).getNotification(1).extras.getString(Notification.EXTRA_TITLE));
        assertEquals(-1, alarm());
        assertEquals(0, snapshot().drinks);
        advance(Plan.MIN);
        end(wall());
        assertTrue(snapshot().finished);
        assertEquals(0, shadowOf(notices).size());
    }
    @Test public void noThirstCheckAfterEarlyFinish() {
        enterWebPlan();
        long target = alarm();
        advance(Plan.MIN);
        end(wall());
        advance(14 * Plan.MIN);
        new Reminder().onReceive(app, new Intent().putExtra("target", target));
        assertTrue(snapshot().finished);
        assertEquals(0, shadowOf(notices).size());
        assertEquals(-1, alarm());
    }
}
