package be.fuelplan.watch;

import android.app.Application;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.TextView;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, qualifiers="w320dp-h568dp")
@LooperMode(LooperMode.Mode.PAUSED)
public class NativeHomeTest {
    private static final String MIXED = "fuelplan://home/v1?duration=180&interval=30&drink=20&ml=150&sport=cycling";
    private SharedPreferences prefs;
    private Application app;

    @Before public void setup() {
        app = RuntimeEnvironment.getApplication();
        prefs = app.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE);
        prefs.edit().clear().putInt("age",32).putInt("duration",90).apply();
        PhoneAlarm.store(app).edit().clear().apply();
        Settings.Global.putInt(app.getContentResolver(),Settings.Global.BOOT_COUNT,7);
    }

    private ActivityController<HomeActivity> start(String url) {
        Intent link = new Intent(app, HomeActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse(url));
        return Robolectric.buildActivity(HomeActivity.class,link).setup();
    }

    private View find(View v, String value) {
        if (v.getVisibility()!=View.VISIBLE) return null;
        if (v instanceof TextView && value.contentEquals(((TextView)v).getText())) return v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0; i<group.getChildCount(); i++) {
                View item = find(group.getChildAt(i),value);
                if (item != null) return item;
            }
        }
        return null;
    }

    private void tap(View root, String text) {
        View target = find(root,text);
        assertTrue(text,target instanceof Button && target.isEnabled() && target.performClick());
    }

    @Test public void initialSetupOpensNativeInstallerOnlyWhenTapped() {
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            HomeActivity a = screen.get();
            assertNull(shadowOf(a).getNextStartedActivity());
            assertEquals(90,HomeActivity.savedPlan(a).duration);
            tap(a.findViewById(android.R.id.content),"Galaxy Watch installeren");
            Intent installer = shadowOf(a).getNextStartedActivity();
            assertEquals(WatchInstallActivity.class.getName(),installer.getComponent().getClassName());
            assertEquals("galaxy",prefs.getString("watch",""));
            assertNull(PhoneAlarm.current(a));
        }
    }

    @Test public void explicitConfirmationAndSeparateSportDefaultsSurviveReopen() {
        try (ActivityController<HomeActivity> screen = start(MIXED)) {
            HomeActivity a = screen.get();
            View root = a.findViewById(android.R.id.content);
            assertNotNull(find(root,"Plan overnemen"));
            assertEquals(90,HomeActivity.savedPlan(a).duration);
            assertFalse(prefs.contains("cycling.duration"));
            tap(root,"Plan overnemen");
            PhonePlan saved = HomeActivity.savedPlan(a);
            assertEquals(180,saved.duration);
            assertEquals(11,saved.total());
            assertTrue(saved.cycling);
            assertNull(PhoneAlarm.current(a));
            assertNull(shadowOf(a).getNextStartedActivity());
            tap(root,"Lopen");
            assertEquals(90,HomeActivity.savedPlan(a).duration);
            tap(root,"Fietsen");
            tap(root,"Training op telefoon");
            Intent phone = shadowOf(a).getNextStartedActivity();
            assertEquals(AlertsActivity.class.getName(),phone.getComponent().getClassName());
            assertEquals(saved.link("phone"),phone.getDataString());
            assertNull(PhoneAlarm.current(a));
        }
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            PhonePlan plan = HomeActivity.savedPlan(screen.get());
            assertEquals(180,plan.duration);
            assertEquals(20,plan.drink);
            assertEquals(150,plan.ml);
            assertEquals(30,plan.interval);
            assertTrue(plan.cycling);
        }
    }

    @Test public void refuseMalformedOrUnconfirmedLinks() {
        for (String invalid : new String[]{null, PlanOffer.HOME, MIXED+"&start=true",
            MIXED+"#extra", MIXED.replace("cycling","swim"), MIXED.replace("180","75"),
            MIXED.replace("ml=150","ml=999"), MIXED.replace("ml=150","ml=150&age=30"),
            MIXED.replace("interval=30&drink=20","drink=20&interval=30")})
            assertNull(invalid,PlanOffer.parse(invalid));
        try (ActivityController<HomeActivity> screen = start(MIXED)) {
            tap(screen.get().findViewById(android.R.id.content),"Mijn plan behouden");
            assertEquals(90,HomeActivity.savedPlan(app).duration);
            assertFalse(prefs.contains("cycling.duration"));
        }
        prefs.edit().putInt("age",17).apply();
        try (ActivityController<HomeActivity> screen = start(MIXED)) {
            assertNull(find(screen.get().findViewById(android.R.id.content),"Plan overnemen"));
            assertFalse(prefs.contains("cycling.duration"));
        }
    }

    @Test public void appLinkCannotReplaceAnOngoingSession() {
        assertTrue(PhoneAlarm.start(app,new PhonePlan(90,32,0).link("phone")));
        long startedAt = PhoneAlarm.current(app).startedAt;
        try (ActivityController<HomeActivity> screen = start(MIXED)) {
            assertNull(find(screen.get().findViewById(android.R.id.content),"Plan overnemen"));
            assertEquals(startedAt,PhoneAlarm.current(app).startedAt);
            assertFalse(prefs.contains("cycling.duration"));
        }
    }

    @Test public void offlineSimulationPausesOnMixedCuesAndNeverRecords() {
        prefs.edit().putString("watch","galaxy").apply();
        String offer = MIXED.replace("drink=20","drink=30");
        try (ActivityController<HomeActivity> screen = start(offer)) {
            HomeActivity a = screen.get();
            View root = a.findViewById(android.R.id.content);
            tap(root,"Plan overnemen");
            tap(root,"Simulatie");
            tap(root,"Naar volgende testmelding");
            tap(root,"Simuleer 30 g");
            assertNull(find(root,"Simuleer 30 g"));
            tap(root,"Simuleer 150 ml");
            assertNotNull(find(root,"Gesimuleerde inname · 30 g · 150 ml"));
            tap(root,"Naar de finish");
            assertNotNull(find(root,"Simulatie afgerond"));
            assertNull(PhoneAlarm.current(a));
            assertNull(shadowOf(a).getNextStartedActivity());
            assertTrue(a.getSharedPreferences("fuelplan.logbook.v1",Context.MODE_PRIVATE).getAll().isEmpty());
        }
    }
}
