package be.fuelplan.watch;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.time.Duration;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.android.controller.ActivityController;
import org.json.JSONObject;
import org.robolectric.shadows.*;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35})
@LooperMode(LooperMode.Mode.PAUSED)
public class PhoneTest {
    Application c;
    ShadowAlarmManager alarms;
    ShadowNotificationManager notifications;

    @Before public void grant() {
        c = RuntimeEnvironment.getApplication();
        Settings.Global.putInt(c.getContentResolver(),Settings.Global.BOOT_COUNT,7);
        shadowOf(c).grantPermissions(Manifest.permission.POST_NOTIFICATIONS);
        ShadowAlarmManager.setCanScheduleExactAlarms(true);
        ShadowAlarmManager.setAutoSchedule(false);
        alarms = shadowOf(c.getSystemService(AlarmManager.class));
        notifications = shadowOf(c.getSystemService(NotificationManager.class));
        notifications.setNotificationsEnabled(true);
        PhoneAlarm.channel(c);
        assertTrue(PhoneAlarm.ready(c));
    }

    private static String offer(String watch) {
        return "fuelplan://alerts/v1?duration=120&interval=30&watch=" + watch;
    }

    private SharedPreferences history() {
        return c.getSharedPreferences("fuelplan.logbook.v1", Context.MODE_PRIVATE);
    }

    private Intent intent(ShadowAlarmManager.ScheduledAlarm alarm) {
        assertTrue(alarm.operation.isImmutable());
        Intent intent = shadowOf(alarm.operation).getSavedIntent();
        assertEquals(PhoneAlarm.class.getName(),intent.getComponent().getClassName());
        return intent;
    }

    // Android dispatch itself is simulated. Reuse the app's actual persisted alarm data
    // and call a new receiver, never the activity callback or an in-process timer.
    private Intent dispatch(long lateMs) {
        ShadowAlarmManager.ScheduledAlarm alarm = alarms.getNextScheduledAlarm();
        assertNotNull(alarm);
        long delay = alarm.getTriggerAtMs() - SystemClock.elapsedRealtime();
        assertTrue("Unexpected past alarm", delay >= 0);
        ShadowSystemClock.advanceBy(Duration.ofMillis(delay + lateMs));
        Intent delivery = intent(alarm);
        new PhoneAlarm().onReceive(c,delivery);
        return delivery;
    }

    private String code() {
        assertEquals(1,notifications.size());
        Notification msg = notifications.getAllNotifications().get(0);
        assertEquals(0,msg.flags & Notification.FLAG_LOCAL_ONLY);
        assertEquals(PhoneAlarm.CHANNEL,msg.getChannelId());
        String title = msg.extras.getString(Notification.EXTRA_TITLE);
        assertTrue(title.matches("[1-9][0-9]{3}.*"));
        return title.substring(0,4);
    }

    @Test public void testEachBrandAfterClosingActivity() {
        for (String brand : new String[]{"garmin", "coros", "galaxy"}) {
            Intent i = new Intent(c,AlertsActivity.class).setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("fuelplan://alerts/v1?watch=" + brand));
            long beforeClick,afterClick;
            try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class,i).setup()) {
                assertNull(PhoneAlarm.current(c));
                assertTrue(alarms.getScheduledAlarms().isEmpty());
                beforeClick = SystemClock.elapsedRealtime();
                assertTrue(tap(flow.get().findViewById(android.R.id.content), "Test over 30 seconden"));
                afterClick = SystemClock.elapsedRealtime();
                assertNotNull(alarms.peekNextScheduledAlarm());
            }
            ShadowAlarmManager.ScheduledAlarm alarm = alarms.peekNextScheduledAlarm();
            assertTrue(alarm.isAllowWhileIdle());
            assertEquals(AlarmManager.ELAPSED_REALTIME_WAKEUP,alarm.getType());
            assertTrue(alarm.getTriggerAtMs() >= beforeClick + 30_000);
            assertTrue(alarm.getTriggerAtMs() <= afterClick + 30_000);
            dispatch(0);
            String digits = code();
            assertEquals(0,PhoneAlarm.confirmedAt(c,brand));
            assertFalse(PhoneAlarm.verify(c,"garmin".equals(brand) ? "galaxy" : "garmin",digits));
            assertTrue(PhoneAlarm.verify(c,brand,digits));
            assertTrue(PhoneAlarm.confirmedAt(c,brand)>0);
            assertFalse(PhoneAlarm.verify(c,brand,digits));
            assertEquals(0,notifications.size());
            assertTrue(history().getAll().isEmpty());
        }
    }

    private boolean tap(View root, String text) {
        if (root instanceof Button && ((Button)root).getText().toString().equals(text)) {
            assertTrue(root.isEnabled());
            return root.performClick();
        }
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)root;
            for (int i=0;i<group.getChildCount();i++) if (tap(group.getChildAt(i),text)) return true;
        }
        return false;
    }

    @Test public void lateTestCannotConfirmAnything() {
        assertTrue(PhoneAlarm.test(c,"coros"));
        dispatch(30_000);
        assertEquals(0,notifications.size());
        assertFalse(PhoneAlarm.canVerify(c));
        assertEquals(0,PhoneAlarm.confirmedAt(c,"coros"));
    }

    @Test public void wrongAndExpiredCodesNeverVerify() {
        assertTrue(PhoneAlarm.test(c,"galaxy"));
        dispatch(0);
        String digits = code();
        for (int i=0; i<3; i++) assertFalse(PhoneAlarm.verify(c,"galaxy","0000"));
        assertFalse(PhoneAlarm.verify(c,"galaxy",digits));
        assertTrue(PhoneAlarm.test(c,"galaxy"));
        dispatch(0);
        digits = code();
        ShadowSystemClock.advanceBy(Duration.ofMinutes(5));
        assertFalse(PhoneAlarm.verify(c,"galaxy",digits));
        assertEquals(0,PhoneAlarm.confirmedAt(c,"galaxy"));
    }

    @Test public void pauseResumeCancelAndFinish() throws Exception {
        assertTrue(PhoneAlarm.start(c,offer("garmin")));
        assertFalse(PhoneAlarm.start(c,offer("galaxy")));
        Intent stale = intent(alarms.peekNextScheduledAlarm());
        ShadowSystemClock.advanceBy(Duration.ofMinutes(12));
        PhoneAlarm.pause(c,PhoneAlarm.current(c));
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        ShadowSystemClock.advanceBy(Duration.ofMinutes(40));
        PhoneAlarm.Session s = PhoneAlarm.current(c);
        assertFalse(s.running());
        assertEquals(720_000,s.elapsed());
        assertTrue(PhoneAlarm.resume(c,s));
        new PhoneAlarm().onReceive(c,stale);
        assertEquals(0,notifications.size());
        assertEquals(18*60_000,PhoneAlarm.current(c).untilNext());
        Intent delivered = dispatch(0);
        assertEquals(1,notifications.size());
        assertEquals(30*60_000,PhoneAlarm.current(c).untilNext());
        new PhoneAlarm().onReceive(c,delivered);
        assertEquals(1,alarms.getScheduledAlarms().size());
        PhoneAlarm.Session active = PhoneAlarm.current(c);
        PhoneAlarm.finish(c,active);
        PhoneAlarm.finish(c,active);
        assertNull(PhoneAlarm.current(c));
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        assertEquals(0,notifications.size());
        assertEquals(1,history().getAll().size());
        JSONObject log = new JSONObject(history().getString("run."+active.startedAt,"{}"));
        assertEquals(0,log.getJSONArray("events").length());
        assertEquals(30*60_000,log.getLong("elapsed"));
    }

    @Test public void expiredSlotNeverCausesCatchupOrFinishAlert() {
        assertTrue(PhoneAlarm.start(c,offer("coros")));
        dispatch(2*60_000);
        assertEquals(0,notifications.size());
        assertEquals(28*60_000,PhoneAlarm.current(c).untilNext());
        dispatch(60*60_000);
        assertEquals(0,notifications.size());
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        assertNull(PhoneAlarm.current(c));
        assertEquals(1,history().getAll().size());
    }

    @Test public void missingPermissionsBlockOnlyRealNotifications() {
        ShadowAlarmManager.setCanScheduleExactAlarms(false);
        assertFalse(PhoneAlarm.ready(c));
        assertFalse(PhoneAlarm.start(c,offer("coros")));
        assertFalse(PhoneAlarm.test(c,"galaxy"));
        ShadowAlarmManager.setCanScheduleExactAlarms(true);
        shadowOf(c).denyPermissions(Manifest.permission.POST_NOTIFICATIONS);
        assertFalse(PhoneAlarm.start(c,offer("garmin")));
        assertFalse(PhoneAlarm.test(c,"coros"));
        assertTrue(PhoneAlarm.start(c,offer("galaxy").replace("interval=30","interval=0")));
        assertEquals(AlarmManager.ELAPSED_REALTIME,alarms.peekNextScheduledAlarm().getType());
        dispatch(0);
        assertNull(PhoneAlarm.current(c));
        assertEquals(0,notifications.size());
    }

    @Test public void rebootInvalidatesTestAndPausesRun() {
        assertTrue(PhoneAlarm.start(c,offer("galaxy")));
        assertTrue(PhoneAlarm.test(c,"galaxy"));
        dispatch(0);
        String digits = code();
        Settings.Global.putInt(c.getContentResolver(),Settings.Global.BOOT_COUNT,8);
        PhoneAlarm.reconcile(c);
        assertFalse(PhoneAlarm.current(c).running());
        assertFalse(PhoneAlarm.verify(c,"galaxy",digits));
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        assertEquals(0,notifications.size());
    }

    @Test public void removingAlarmPermissionWhileRunningPauses() {
        assertTrue(PhoneAlarm.start(c,offer("garmin")));
        ShadowSystemClock.advanceBy(Duration.ofMinutes(1));
        ShadowAlarmManager.setCanScheduleExactAlarms(false);
        PhoneAlarm.reconcile(c);
        assertFalse(PhoneAlarm.current(c).running());
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        assertFalse(PhoneAlarm.resume(c,PhoneAlarm.current(c)));
        ShadowAlarmManager.setCanScheduleExactAlarms(true);
        assertTrue(PhoneAlarm.resume(c,PhoneAlarm.current(c)));
        assertEquals(29*60_000,PhoneAlarm.current(c).untilNext());
    }

    @Test public void resumeInNewActivityAndKeepIntakeAcrossRecreation() throws Exception {
        Intent plan = new Intent(c,AlertsActivity.class).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse(offer("coros")));
        try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class,plan).setup()) {
            assertNull(PhoneAlarm.current(c));
            View content = flow.get().findViewById(android.R.id.content);
            assertTrue(tap(content,"Start training"));
            assertTrue(tap(content,"+15 g"));
        }
        ShadowSystemClock.advanceBy(Duration.ofMinutes(5));
        try (ActivityController<AlertsActivity> flow = Robolectric.buildActivity(AlertsActivity.class).setup()) {
            View content = flow.get().findViewById(android.R.id.content);
            assertTrue(tap(content,"Pauze"));
            assertTrue(tap(content,"+30 g"));
            assertTrue(tap(content,"Laatste inname ongedaan maken"));
            assertTrue(tap(content,"Hervat"));
        }
        PhoneAlarm.Session active = PhoneAlarm.current(c);
        assertTrue(active.running());
        assertTrue(active.elapsed() >= 5*60_000);
        dispatch(0);
        assertEquals(1,notifications.size());
        PhoneAlarm.finish(c,PhoneAlarm.current(c));
        JSONObject log = new JSONObject(history().getString("run."+active.startedAt,"{}"));
        assertEquals(1,log.getJSONArray("events").length());
        assertEquals(15,log.getJSONArray("events").getJSONObject(0).getInt("grams"));
    }

    @Test public void savedAgeDisablesFoodRemindersEvenForImportedPlans() {
        c.getSharedPreferences("phone-profile-v1",Context.MODE_PRIVATE).edit().putInt("age",17).apply();
        assertFalse(PhoneAlarm.start(c,offer("coros")));
        assertTrue(PhoneAlarm.start(c,offer("garmin").replace("interval=30","interval=0")));
    }

    @Test public void demoCannotTouchTheRealTimerOrWriteHistory() {
        LinearLayout parent = new LinearLayout(c);
        Demo demo = new Demo(parent,new PhonePlan(120,32,30));
        assertTrue(tap(parent,"Start simulatie"));
        shadowOf(android.os.Looper.getMainLooper()).idleFor(Duration.ofSeconds(30));
        assertTrue(tap(parent,"Simuleer 30 g"));
        demo.pause();
        assertNull(PhoneAlarm.current(c));
        assertTrue(alarms.getScheduledAlarms().isEmpty());
        assertEquals(0,notifications.size());
        assertTrue(history().getAll().isEmpty());
    }

    private EditText input(View root) {
        if (root instanceof EditText) return (EditText) root;
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)root;
            for (int i=0;i<group.getChildCount();i++) {
                EditText found = input(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    @Test public void roundTripFromWatchPickerToVerificationAndNewRun() {
        String[] names = {"Garmin", "COROS", "Galaxy Watch"};
        String[] ids = {"garmin","coros","galaxy"};
        for (int i=0; i<ids.length; i++) {
            c.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE).edit().clear().putInt("age",35).apply();
            PhoneAlarm.store(c).edit().clear().apply();
            try (ActivityController<HomeActivity> start = Robolectric.buildActivity(HomeActivity.class).setup()) {
                HomeActivity a = start.get();
                View root = a.findViewById(android.R.id.content);
                assertTrue(names[i],tap(root,names[i]));
                assertTrue(tap(root,"Test op mijn horloge"));
                Intent opened = shadowOf(a).getNextStartedActivity();
                assertEquals(AlertsActivity.class.getName(),opened.getComponent().getClassName());
                assertEquals("fuelplan://alerts/v1?watch="+ids[i],opened.getDataString());
                start.pause().stop();
                try (ActivityController<AlertsActivity> phone = Robolectric.buildActivity(AlertsActivity.class,opened).setup()) {
                    assertTrue(tap(phone.get().findViewById(android.R.id.content),"Test over 30 seconden"));
                }
                assertNull(PhoneAlarm.current(c));
                dispatch(0);
                String digits = code();
                Intent reopen = shadowOf(notifications.getAllNotifications().get(0).contentIntent).getSavedIntent();
                try (ActivityController<AlertsActivity> verify = Robolectric.buildActivity(AlertsActivity.class,reopen).setup()) {
                    View screen = verify.get().findViewById(android.R.id.content);
                    EditText codeField = input(screen);
                    assertNotNull(codeField);
                    codeField.setText(digits);
                    assertTrue(tap(screen,"Gezien op "+names[i]));
                    assertTrue(PhoneAlarm.confirmedAt(c,ids[i])>0);
                    assertTrue(verify.get().isFinishing());
                }
                start.restart().start().resume();
                assertTrue(tap(root,"Bekijk en start mijn training"));
                Intent offered = shadowOf(a).getNextStartedActivity();
                assertEquals("fuelplan://alerts/v1?duration=120&interval=60&watch="+ids[i],offered.getDataString());
                assertNull(PhoneAlarm.current(c));
            }
        }
    }

    @Test public void staleTestDoesNotReplaceNewTestOrChangeRealTimer() {
        assertTrue(PhoneAlarm.start(c,offer("coros")));
        assertTrue(PhoneAlarm.test(c,"garmin"));
        Intent stale = intent(alarms.peekNextScheduledAlarm());
        ShadowSystemClock.advanceBy(Duration.ofSeconds(15));
        assertTrue(PhoneAlarm.test(c,"galaxy"));
        ShadowSystemClock.advanceBy(Duration.ofSeconds(15));
        new PhoneAlarm().onReceive(c,stale);
        assertEquals(0,notifications.size());
        assertEquals(2,alarms.getScheduledAlarms().size());
        dispatch(0);
        assertTrue(PhoneAlarm.verify(c,"galaxy",code()));
        assertEquals("coros",PhoneAlarm.current(c).offer.watch);
        assertEquals("coros",PhoneAlarm.store(c).getString("watch",""));
        assertEquals(1,alarms.getScheduledAlarms().size());
    }

    @Test public void cancelledTestHasNoSideEffects() {
        assertTrue(PhoneAlarm.test(c,"garmin"));
        Intent stale = intent(alarms.peekNextScheduledAlarm());
        PhoneAlarm.clearTest(c,"");
        ShadowSystemClock.advanceBy(Duration.ofSeconds(30));
        new PhoneAlarm().onReceive(c,stale);
        assertFalse(PhoneAlarm.canVerify(c));
        assertEquals(0,notifications.size());
        assertTrue(alarms.getScheduledAlarms().isEmpty());
    }
}
