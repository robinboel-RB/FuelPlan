package be.fuelplan.watch;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.time.Duration;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.shadows.ShadowAlarmManager;
import org.robolectric.shadows.ShadowNotificationManager;
import org.robolectric.shadows.ShadowSystemClock;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35})
@LooperMode(LooperMode.Mode.PAUSED)
public class MixedPlanTest {
    private Application app;
    private ShadowAlarmManager alarms;
    private ShadowNotificationManager notifications;
    private SharedPreferences history;

    @Before public void setup() {
        app = RuntimeEnvironment.getApplication();
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, 7);
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS);
        ShadowAlarmManager.setCanScheduleExactAlarms(true);
        ShadowAlarmManager.setAutoSchedule(false);
        alarms = shadowOf(app.getSystemService(AlarmManager.class));
        notifications = shadowOf(app.getSystemService(NotificationManager.class));
        notifications.setNotificationsEnabled(true);
        PhoneAlarm.channel(app);
        history = app.getSharedPreferences("fuelplan.logbook.v1", Context.MODE_PRIVATE);
        app.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE).edit().putInt("age", 31).apply();
    }

    private Notification dispatch(long lateMs) {
        ShadowAlarmManager.ScheduledAlarm alarm = alarms.getNextScheduledAlarm();
        assertNotNull(alarm);
        ShadowSystemClock.advanceBy(Duration.ofMillis(alarm.getTriggerAtMs() - SystemClock.elapsedRealtime() + lateMs));
        Intent delivery = shadowOf(alarm.operation).getSavedIntent();
        new PhoneAlarm().onReceive(app, delivery);
        new PhoneAlarm().onReceive(app, delivery);
        assertTrue(alarms.getScheduledAlarms().size() <= 1);
        assertTrue(notifications.size() <= 1);
        return notifications.getNotification(101);
    }

    private TextView find(View root, String text) {
        if (root instanceof TextView && text.contentEquals(((TextView) root).getText())) return (TextView) root;
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) root;
            for (int i = 0; i < group.getChildCount(); i++) {
                TextView match = find(group.getChildAt(i), text);
                if (match != null) return match;
            }
        }
        return null;
    }

    private void tap(View root, String text) {
        TextView view = find(root, text);
        assertTrue(text, view instanceof Button && view.isEnabled() && view.performClick());
    }

    @Test public void exactSameShortPlanAsWebAndWatch() {
        PhonePlan thirst = new PhonePlan(20, 33, PhonePlan.AUTO, 15, 0, false);
        assertEquals("2001028", thirst.code());
        assertEquals(1, thirst.drinks());
        assertEquals(0, thirst.count());
        assertEquals(1, thirst.total());
        assertEquals(15, Transfer.parse(thirst.transfer()).drink);
        String link = thirst.link("phone");
        assertNull(AlertPlan.parse(link + "&start=true"));
        assertNull(AlertPlan.parse(link.replace("ml=0", "ml=200")));
        assertNull(AlertPlan.parse(link.replace("running", "other")));
        assertEquals(0, new PhonePlan(180, 17, 30, 20, 100, true).total());
        assertEquals(0, new PhonePlan(20, 33, 30, 15, 200, false).ml);
        assertTrue(PhoneAlarm.start(app, link));
        assertEquals(15 * AlertPlan.MIN, PhoneAlarm.current(app).untilNext());
        Notification msg = dispatch(0);
        assertEquals("Dorst?", msg.extras.getString(Notification.EXTRA_TITLE));
        assertTrue((msg.flags & Notification.FLAG_LOCAL_ONLY) != 0);
        assertNull(dispatch(0));
        assertNull(PhoneAlarm.current(app));
        assertEquals(1, history.getAll().size());
    }

    @Test public void remindersRequirePermissionButSilentPlansDoNot() {
        String link = new PhonePlan(20, 34, 30, 15, 0, false).link("phone");
        app.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE).edit().putInt("age", 17).apply();
        assertFalse(PhoneAlarm.start(app, link));
        app.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE).edit().putInt("age", 31).apply();
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS);
        assertFalse(PhoneAlarm.start(app, link));
        assertTrue(PhoneAlarm.start(app, new PhonePlan(15, 34, 30, 15, 0, false).link("phone")));
        assertEquals(AlarmManager.ELAPSED_REALTIME, alarms.peekNextScheduledAlarm().getType());
    }

    @Test public void oneCombinedAlertThenIndependentReceiptsSurviveRestart() throws Exception {
        PhonePlan plan = new PhonePlan(95, 31, 30, 20, 150, true);
        assertEquals(6, plan.total());
        PhoneAlarm.store(app).edit().putString("watch", "galaxy").apply();
        Intent open = new Intent(app, AlertsActivity.class).setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse(plan.link("phone")));
        try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class, open).setup()) {
            View root = flow.get().findViewById(android.R.id.content);
            assertNull(PhoneAlarm.current(app));
            assertNull(find(root, "Test eerst mijn horloge"));
            tap(root, "Start training");
        }
        assertEquals("galaxy", PhoneAlarm.store(app).getString("watch", ""));
        assertNull(dispatch(2 * AlertPlan.MIN));
        assertEquals("30 g koolhydraten", dispatch(0).extras.getString(Notification.EXTRA_TITLE));
        assertEquals("150 ml bij dorst", dispatch(0).extras.getString(Notification.EXTRA_TITLE));
        PhoneAlarm.pause(app, PhoneAlarm.current(app));
        ShadowSystemClock.advanceBy(Duration.ofMinutes(10));
        assertTrue(PhoneAlarm.resume(app, PhoneAlarm.current(app)));
        assertEquals(20 * AlertPlan.MIN, PhoneAlarm.current(app).untilNext());
        assertEquals("30 g · 150 ml bij dorst", dispatch(0).extras.getString(Notification.EXTRA_TITLE));
        assertTrue(history.getAll().isEmpty());
        try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class).setup()) {
            View root = flow.get().findViewById(android.R.id.content);
            tap(root, "+150 ml");
            tap(root, "+30 g");
            tap(root, "Laatste inname ongedaan maken");
        }
        PhoneAlarm.Session session = PhoneAlarm.current(app);
        PhoneAlarm.finish(app, session);
        JSONObject data = new JSONObject(history.getString("run." + session.startedAt, "{}"));
        assertEquals("Fietsen", data.getString("sport"));
        assertEquals(20, data.getInt("drink"));
        assertEquals(1, data.getJSONArray("events").length());
        assertEquals(150, data.getJSONArray("events").getJSONObject(0).getInt("water"));
        assertNull(alarms.peekNextScheduledAlarm());
    }

    @Test public void watchImportKeepsAggregatesWithoutInventedTimesOrLostPhoneDraft() throws Exception {
        assertTrue(PhoneAlarm.start(app, new PhonePlan(120, 32, 60).link("phone")));
        long phone = PhoneAlarm.current(app).startedAt, start = phone - 8_000_000;
        try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class).setup()) {
            View root = flow.get().findViewById(android.R.id.content);
            tap(root, "+15 g");
            assertTrue(Logbook.saveWatch(app, start, 95 * AlertPlan.MIN, 95, 30, 60, 3, 150, 20));
            assertFalse(Logbook.saveWatch(app, start, 95 * AlertPlan.MIN, 95, 30, 60, 3, 150, 20));
            LinearLayout parent = new LinearLayout(flow.get());
            Logbook.render(flow.get(), parent);
            assertNotNull(find(parent, "60 g · 450 ml"));
        }
        PhoneAlarm.finish(app, PhoneAlarm.current(app));
        assertEquals(2, history.getAll().size());
        JSONObject watch = new JSONObject(history.getString("run." + start, "{}"));
        assertEquals(0, watch.getJSONArray("events").length());
        JSONObject local = new JSONObject(history.getString("run." + phone, "{}"));
        assertEquals(15, local.getJSONArray("events").getJSONObject(0).getInt("grams"));
    }
}
