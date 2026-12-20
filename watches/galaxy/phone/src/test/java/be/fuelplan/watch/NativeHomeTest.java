package be.fuelplan.watch;

import android.app.AlertDialog;
import android.app.Application;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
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
import org.robolectric.shadows.ShadowAlertDialog;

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
        if (value.equals(v.getContentDescription())) return v;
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


    @Test public void nativeTransfersStartFromHomeAndCannotSendStalePlans() {
        prefs.edit().putString("watch","garmin").putBoolean("introduced",true).putInt("drink",20).apply();
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            HomeActivity a = screen.get();
            View root = a.findViewById(android.R.id.content);
            tap(root,"Plan naar Garmin");
            Intent offer = shadowOf(a).getNextStartedActivity();
            assertEquals(GarminActivity.class.getName(),offer.getComponent().getClassName());
            assertEquals(HomeActivity.savedPlan(a).code(),offer.getStringExtra("code"));
            assertNull(offer.getData());
            try (ActivityController<GarminActivity> transfer = Robolectric.buildActivity(GarminActivity.class,offer).setup()) {
                View page = transfer.get().findViewById(android.R.id.content);
                tap(page,"Kies FuelPlan Solo");
                assertNotNull(find(page,"Kies gegevensveld"));
                PhoneAlarm.store(a).edit().putString("testWatch","garmin").apply();
                tap(page,"Zoek verbonden horloges");
                assertNotNull(find(page,"Controleer je plan"));
                assertNull(shadowOf(transfer.get()).getNextStartedActivity());
                PhoneAlarm.store(a).edit().clear().apply();
            }
            tap(root,"Horloges");
            tap(root,"COROS");
            tap(root,"Plan naar COROS");
            Intent link = shadowOf(a).getNextStartedActivity();
            assertEquals(CorosActivity.class.getName(),link.getComponent().getClassName());
            assertNull(link.getData());
            try (ActivityController<CorosActivity> transfer = Robolectric.buildActivity(CorosActivity.class,link).setup()) {
                View page = transfer.get().findViewById(android.R.id.content);
                assertNotNull(find(page,"COROS koppelen"));
                assertNull(find(page,"Naar kalender"));
                assertNull(shadowOf(transfer.get()).getNextStartedActivity());
            }
            CorosVault vault = new CorosVault(app);
            assertTrue(vault.check(true));
            try (ActivityController<CorosActivity> transfer = Robolectric.buildActivity(CorosActivity.class,link).setup()) {
                View page = transfer.get().findViewById(android.R.id.content);
                assertNotNull(find(page,"Ik heb COROS gecontroleerd"));
                assertNull(find(page,"Naar kalender"));
            }
            assertTrue(vault.check(false));
            prefs.edit().putInt("age",17).apply();
            try (ActivityController<CorosActivity> transfer = Robolectric.buildActivity(CorosActivity.class,link).setup()) {
                assertNull(find(transfer.get().findViewById(android.R.id.content),"COROS koppelen"));
            }
            assertNull(PhoneAlarm.current(a));
        }
    }

    @Test public void opensExisting070ProfileAndHistoryWithoutResetOrReimport() throws Exception {
        // Literal on-disk keys and JSON from the 0.7.0 format. All values are synthetic.
        SharedPreferences profile = app.getSharedPreferences("phone-profile-v1",Context.MODE_PRIVATE);
        SharedPreferences history = app.getSharedPreferences("fuelplan.logbook.v1",Context.MODE_PRIVATE);
        profile.edit().clear().putBoolean("introduced",true).putInt("age",35)
            .putString("watch","galaxy").putString("weightKg","68")
            .putInt("duration",135).putInt("interval",60).putInt("drink",20).putInt("ml",150)
            .putInt("cycling.duration",180).putInt("cycling.interval",30).commit();
        history.edit().clear()
            .putString("run.1700000000000","{\"sport\":\"Lopen\",\"elapsed\":4500000,\"duration\":135,"
                + "\"interval\":60,\"drink\":20,\"ml\":150,\"watch\":\"phone\",\"feedback\":1,"
                + "\"events\":[{\"elapsed\":3600000,\"grams\":30}]}")
            .putString("run.1700100000000","{\"elapsed\":6000000,\"duration\":180,\"interval\":30,"
                + "\"drink\":20,\"ml\":150,\"watch\":\"galaxy\",\"watchGrams\":60,\"watchDrinks\":2,\"events\":[]}")
            .commit();
        java.util.Map<String,?> profileBefore = profile.getAll(), historyBefore = history.getAll();
        assertEquals("be.fuelplan.watch",BuildConfig.APPLICATION_ID);
        assertEquals("0.8.0",BuildConfig.VERSION_NAME);
        assertTrue(BuildConfig.VERSION_CODE > 14);
        for (int launch=0;launch<2;launch++) {
            try (ActivityController<HomeActivity> screen = Robolectric.buildActivity(HomeActivity.class).setup()) {
                HomeActivity a = screen.get();
                View root = a.findViewById(android.R.id.content);
                PhonePlan plan = HomeActivity.savedPlan(a);
                assertEquals(135,plan.duration);
                assertEquals(20,plan.drink);
                assertEquals(150,plan.ml);
                tap(root,"Profiel");
                assertNotNull(find(root,"Leeftijd  ·  35 jaar"));
                tap(root,"Historiek");
                assertNotNull(find(root,"2 trainingen"));
                assertNotNull(find(root,"30 g genoteerd"));
                assertNotNull(find(root,"60 g · 300 ml"));
                assertNull(PhoneAlarm.current(a));
            }
            assertEquals(profileBefore,profile.getAll());
            assertEquals(historyBefore,history.getAll());
        }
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


    @Test public void durationEditorRejectsInvalidMinutesAndUpdatesTheSavedPlanOnConfirmation() {
        prefs.edit().putBoolean("introduced",true).apply();
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            View root = screen.get().findViewById(android.R.id.content);
            View editor = find(root,"Trainingsduur wijzigen, 90 minuten");
            assertNotNull(editor);
            assertTrue(editor.performClick());
            AlertDialog dialog = ShadowAlertDialog.getLatestAlertDialog();
            EditText field = (EditText)find(dialog.getWindow().getDecorView(),"90");
            assertNotNull(field);
            field.setText("9");
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
            assertTrue(dialog.isShowing());
            assertNotNull(field.getError());
            assertEquals(90,HomeActivity.savedPlan(app).duration);
            field.setText("155");
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
            assertEquals(155,HomeActivity.savedPlan(app).duration);
            assertNotNull(find(root,"Trainingsduur wijzigen, 155 minuten"));
            assertNull(PhoneAlarm.current(app));
        }
    }

    @Test public void linearTimelineUsesActiveMinutesAndListsCombinedCuesOnlyOnce() {
        prefs.edit().putBoolean("introduced",true).putInt("duration",120)
            .putInt("drink",20).putInt("ml",150).apply();
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            View root = screen.get().findViewById(android.R.id.content);
            PlanStrip timeline = (PlanStrip)find(root,"Tijdlijn van start tot 120 minuten, 5 seintjes");
            assertNotNull(timeline);
            assertEquals(20,timeline.firstMinute());
            String rows = timeline.times();
            assertEquals(7,rows.split("\n").length);
            assertTrue(rows.startsWith("0:00   ·   Start\n0:20   ·   150 ml bij dorst"));
            assertTrue(rows.contains("1:00   ·   30 g · 150 ml bij dorst"));
            assertTrue(rows.endsWith("1:40   ·   150 ml bij dorst\n2:00   ·   Einde"));
            assertTrue(timeline.performClick());
            AlertDialog details = ShadowAlertDialog.getLatestAlertDialog();
            assertNotNull(find(details.getWindow().getDecorView(),rows));
            assertNull(PhoneAlarm.current(app));
        }
    }

    @Test public void timelineSuppressesFinishCuesAndKeepsLongPlanDetails() {
        PhonePlan shortPlan = new PhonePlan(15,35,30,15,150,false);
        PlanStrip silent = new PlanStrip(app,AlertPlan.parse(shortPlan.link("phone")));
        assertEquals(-1,silent.firstMinute());
        assertFalse(silent.isClickable());
        assertEquals("0:00   ·   Start\n0:15   ·   Einde",silent.times());
        PhonePlan longPlan = new PhonePlan(720,35,30,15,0,true);
        PlanStrip longDay = new PlanStrip(app,AlertPlan.parse(longPlan.link("phone")));
        assertEquals(longPlan.total()+2,longDay.times().split("\n").length);
        assertTrue(longDay.times().endsWith("11:45   ·   Dorst?\n12:00   ·   Einde"));
    }

    @Test public void durationAndSportChangesRecalculateWithoutStartingTheTimer() {
        prefs.edit().putBoolean("introduced",true).putInt("drink",20).putInt("ml",150).apply();
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            HomeActivity a = screen.get();
            View root = a.findViewById(android.R.id.content);
            tap(root,"180");
            PhonePlan longRun = HomeActivity.savedPlan(a);
            assertEquals(180,longRun.duration);
            assertEquals(11,longRun.total());
            tap(root,"60");
            PhonePlan shortRun = HomeActivity.savedPlan(a);
            assertEquals(0,shortRun.count());
            assertEquals(2,shortRun.drinks());
            tap(root,"Fietsen");
            assertEquals(120,HomeActivity.savedPlan(a).duration);
            tap(root,"Lopen");
            assertEquals(60,HomeActivity.savedPlan(a).duration);
            assertNull(PhoneAlarm.current(a));
            assertNull(shadowOf(a).getNextStartedActivity());
            assertTrue(a.getSharedPreferences("fuelplan.logbook.v1",Context.MODE_PRIVATE).getAll().isEmpty());
        }
    }

    @Test public void phoneGuidanceAndNativePlanShortcutsRememberTheRightRoute() {
        prefs.edit().putString("watch","garmin").putBoolean("introduced",true).apply();
        try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
            View root = screen.get().findViewById(android.R.id.content);
            tap(root,"Meldingen via telefoon");
            assertTrue(Watches.viaPhone(app,"garmin"));
            assertNotNull(find(root,"Test op mijn horloge"));
            tap(root,"Naar mijn plan");
            assertNotNull(find(root,"Meldingen instellen"));
            tap(root,"Plan naar Garmin");
            assertFalse(Watches.viaPhone(app,"garmin"));
            assertNull(find(root,"Test op mijn horloge"));
            assertNull(PhoneAlarm.current(app));
        }
    }

    @Test public void planActionRoutesToTheSelectedWatchWithoutStartingAPhoneSession() {
        for (String id : new String[]{"garmin", "coros", "galaxy", "other"}) {
            prefs.edit().putString("watch",id).putBoolean("introduced",true).apply();
            try (ActivityController<HomeActivity> screen = start(PlanOffer.HOME)) {
                HomeActivity a = screen.get();
                View root = a.findViewById(android.R.id.content);
                String label = id.equals("garmin") ? "Plan naar Garmin" :
                    id.equals("coros") ? "Plan naar COROS" :
                    id.equals("galaxy") ? "Plan naar Galaxy Watch" : "Meldingen instellen";
                tap(root,label);
                Intent intent = shadowOf(a).getNextStartedActivity();
                if (id.equals("galaxy")) {
                    assertEquals(TransferActivity.class.getName(),intent.getComponent().getClassName());
                    assertEquals(HomeActivity.savedPlan(a).transfer(),intent.getDataString());
                } else if (id.equals("garmin") || id.equals("coros")) {
                    Class<?> target = id.equals("garmin") ? GarminActivity.class : CorosActivity.class;
                    assertEquals(target.getName(),intent.getComponent().getClassName());
                    assertEquals(HomeActivity.savedPlan(a).code(),intent.getStringExtra("code"));
                } else {
                    assertNull(intent);
                    assertNull(find(root,"Training op telefoon"));
                    assertNull(find(root,"Fietsen"));
                }
                assertNull(PhoneAlarm.current(a));
            }
        }
    }
}
