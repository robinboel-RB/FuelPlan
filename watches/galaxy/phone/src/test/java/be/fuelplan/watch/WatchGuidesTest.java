package be.fuelplan.watch;

import android.app.Activity;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w320dp-h568dp")
@LooperMode(LooperMode.Mode.PAUSED)
public class WatchGuidesTest {
    private static View find(View view, String label) {
        if (view.getVisibility() != View.VISIBLE) return null;
        if (view instanceof TextView && label.contentEquals(((TextView) view).getText())) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View found = find(group.getChildAt(i), label);
                if (found != null) return found;
            }
        }
        return null;
    }

    private static void tap(View root, String text) {
        View target = find(root, text);
        assertNotNull(text, target);
        assertTrue(text, target.isEnabled() && target.performClick());
    }

    @Test public void corosCopiesIntervalsAndOnlyTestsViaPhoneWhenSelected() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            PhonePlan plan = new PhonePlan(180, 35, 30, 20, 150, true);
            AtomicInteger tests = new AtomicInteger(), edits = new AtomicInteger();
            Watches.render(a, body, "coros", plan, false, ignored -> fail(), tests::incrementAndGet, edits::incrementAndGet);
            assertNull(find(body, "Test op mijn horloge"));
            assertNull(find(body, "Training als FIT-bestand"));
            tap(body, "Kopieer blokken en momenten");
            String copied = a.getSystemService(ClipboardManager.class).getPrimaryClip().getItemAt(0).getText().toString();
            assertTrue(copied.startsWith("FuelPlan 180m Bike\n3 × (20 · 10 · 10 · 20 min)"));
            assertTrue(copied.contains("60 min  ·  30 g · 150 ml bij dorst"));
            assertFalse(copied.contains("180 min"));
            tap(body, "Plan aanpassen");
            assertEquals(1, edits.get());
            tap(body, "Via telefoon");
            assertTrue(Watches.viaPhone(a, "coros"));
            assertFalse(Watches.viaPhone(a, "garmin"));
            assertNull(find(body, "Kopieer blokken en momenten"));
            assertEquals(0, tests.get());
            tap(body, "Test op mijn horloge");
            assertEquals(1, tests.get());
            tap(body, "Op horloge");
            assertFalse(Watches.viaPhone(a, "coros"));
            assertNull(PhoneAlarm.current(a));
            assertNull(shadowOf(a).getNextStartedActivity());
        }
    }

    @Test public void garminExportsOnlyOnRequestAndDiscardsStaleOrCancelledPicker() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            PhonePlan plan = new PhonePlan(180, 35, 30, 20, 150, true);
            Watches.render(a, body, "garmin", plan, false, ignored -> fail(), () -> fail());
            assertNull(find(body, "Bewaar Garmin-training (.fit)"));
            tap(body, "Training als FIT-bestand");
            assertNull(shadowOf(a).getNextStartedActivity());
            tap(body, "Bewaar Garmin-training (.fit)");
            Intent picker = shadowOf(a).getNextStartedActivity();
            assertEquals(Intent.ACTION_CREATE_DOCUMENT, picker.getAction());
            assertEquals("FuelPlan-180m-Fietsen.fit", picker.getStringExtra(Intent.EXTRA_TITLE));
            SharedPreferences prefs = a.getSharedPreferences("garmin-export", Context.MODE_PRIVATE);
            int first = prefs.getInt("sequence", -1);
            assertEquals(plan.link("garmin"), prefs.getString("link", null));
            tap(body, "Bewaar test van 2 min (.fit)");
            assertEquals("FuelPlan-TEST-Fietsen.fit", shadowOf(a).getNextStartedActivity().getStringExtra(Intent.EXTRA_TITLE));
            int second = prefs.getInt("sequence", -1);
            assertNotEquals(first, second);
            Watches.onActivityResult(a, first, Activity.RESULT_CANCELED, null);
            assertTrue(prefs.getBoolean("test", false));
            Watches.onActivityResult(a, second, Activity.RESULT_CANCELED, null);
            assertFalse(prefs.contains("link"));
            assertFalse(prefs.contains("test"));
            assertNull(PhoneAlarm.current(a));
        }
    }

    @Test public void anotherBrandOnlyOffersMirroringAndNeverClaimsConnection() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            PhonePlan plan = new PhonePlan(180, 35, 30, 20, 150, true);
            AtomicInteger tests = new AtomicInteger();
            Watches.render(a, body, "other", plan, false, ignored -> fail(), tests::incrementAndGet);
            assertTrue(Watches.viaPhone(a, "other"));
            assertNull(find(body, "Op horloge"));
            assertNotNull(find(body, "Nog niet getest"));
            tap(body, "Test op mijn horloge");
            assertEquals(1, tests.get());
            assertEquals(0, PhoneAlarm.confirmedAt(a, "other"));
            for (String id : new String[]{"galaxy", "garmin", "coros", "other"}) {
                body.removeAllViews();
                Watches.render(a, body, id, plan, true, ignored -> fail(), () -> fail());
                assertNull(find(body, "Test op mijn horloge"));
                assertFalse(find(body, "Garmin").isEnabled());
                assertNull(find(body, "Op horloge"));
            }
        }
    }

    @Test public void mergedMomentsAndRemaindersMatchTheActiveTimer() {
        WatchSchedule mixed = new WatchSchedule(new PhonePlan(155, 35, 30, 20, 150, true));
        assertEquals(0, mixed.cadence);
        assertEquals("2 × (20 · 10 · 10 · 20 min)\nDaarna 20 · 10 · 5 min", mixed.blocks());
        WatchSchedule regular = new WatchSchedule(new PhonePlan(120, 35, 60, 20, 0, false));
        assertEquals(20, regular.cadence);
        assertFalse(regular.sameCue);
        assertEquals("Bij elk signaal een dorstcheck. Bij elk derde signaal ook 30 g koolhydraten.", regular.rhythm());
        WatchSchedule fourth = new WatchSchedule(new PhonePlan(120, 35, 60, 15, 150, false));
        assertTrue(fourth.rhythm().contains("vierde signaal"));
        WatchSchedule water = new WatchSchedule(new PhonePlan(120, 35, 30, 60, 150, false));
        assertTrue(water.rhythm().contains("tweede signaal ook 150 ml bij dorst"));
        assertEquals(Arrays.asList(20, 40, 60, 80, 100), regular.marks);
        assertEquals("30 g · Dorst?", regular.cues.get(2));
        WatchSchedule empty = new WatchSchedule(new PhonePlan(75, 35, 30));
        assertEquals(0, empty.cadence);
        assertTrue(empty.marks.isEmpty());
    }

    // Generated by the web app with @garmin/fitsdk 21.223 at the same timestamp and serial.
    @Test public void nativeWorkoutsMatchGarminSdk() throws Exception {
        Transfer mixed = Transfer.parse(new PhonePlan(95, 35, 30, 20, 150, true).transfer());
        Transfer full = Transfer.parse(new PhonePlan(720, 35, 60, 15, 0, false).transfer());
        fixture(mixed, true, false, "1e03cb88c4b2e4bc29d40be046d359360d8eeefb0cfdc865489a0645a1f988dd");
        fixture(mixed, false, false, "71d7e3aa6b74c83aeb0aadaf1c74587ec52c840476065adf9ce7908cc95f3af8");
        fixture(full, true, false, "fe2772483f81498ab761458bcda79487a9ae9dc42bfaaf9df9b24cd5dc6c28f3");
        fixture(full, false, false, "95580a44744e017826e32ed1ca4986e995db409fc5ffaddf073fbb01911935d9");
        fixture(mixed, true, true, "8cdd8713922c57c8b108f4abdb73a657adde50331a8e8941232de1144acc891f");
        fixture(mixed, false, true, "06d2cf97c26f299b459bc8f88c01494e543c02401d7bef1785f6a45c70681c20");
    }

    private static void fixture(Transfer plan, boolean cycling, boolean test, String expected) throws Exception {
        byte[] file = GarminFit.workout(plan, cycling, test, 1797685200000L, 0x12345678);
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(file);
        StringBuilder actual = new StringBuilder();
        for (byte b : digest) actual.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        assertEquals(expected, actual.toString());
    }
}
