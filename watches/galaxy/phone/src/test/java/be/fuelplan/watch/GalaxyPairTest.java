package be.fuelplan.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.gms.wearable.Node;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.RobolectricTestRunner;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w320dp-h568dp")
@LooperMode(LooperMode.Mode.PAUSED)
public class GalaxyPairTest {
    private static View find(View view, String label) {
        if (view.getVisibility() != View.VISIBLE) return null;
        if (view instanceof TextView && label.contentEquals(((TextView) view).getText())) return view;
        if (!(view instanceof ViewGroup)) return null;
        ViewGroup group = (ViewGroup) view;
        for (int i = 0; i < group.getChildCount(); i++) {
            View found = find(group.getChildAt(i), label);
            if (found != null) return found;
        }
        return null;
    }

    private static Node watch(String name, boolean direct) {
        return new Node() {
            @Override public String getId() { return name; }
            @Override public String getDisplayName() { return name; }
            @Override public boolean isNearby() { return direct; }
        };
    }

    @Test public void onlyOneDirectlyReachableWatchCanBeSelected() {
        Node first = watch("A", true), other = watch("B", true), remote = watch("C", false);
        TransferActivity.selectWatch(new HashSet<>(), (selected, note) -> {
            assertNull(selected);
            assertTrue(note.contains("niet bereikbaar"));
        });
        TransferActivity.selectWatch(new HashSet<>(Arrays.asList(remote)), (selected, note) -> assertNull(selected));
        TransferActivity.selectWatch(new HashSet<>(Arrays.asList(first, remote)), (selected, note) -> {
            assertSame(first, selected);
            assertEquals("FuelPlan bereikbaar · A", note);
        });
        TransferActivity.selectWatch(new HashSet<>(Arrays.asList(other, first)), (selected, note) -> {
            assertNull(selected);
            assertTrue(note.contains("Meerdere"));
        });
    }

    @Test public void firstInstallOffersPhoneOnlyWizardAndSelectsGalaxyWithoutStartingAnyTimer() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            AtomicReference<String> selected = new AtomicReference<>();
            Watches.render(a, body, "", new PhonePlan(120, 0, -1), false, selected::set, () -> fail("No test"));
            assertNotNull(find(body, "Controleer verbinding"));
            assertNull(shadowOf(a).getNextStartedActivity());
            assertTrue(find(body, "Galaxy Watch installeren").performClick());
            assertEquals("galaxy", selected.get());
            assertEquals(WatchInstallActivity.class.getName(),
                shadowOf(a).getNextStartedActivity().getComponent().getClassName());
            assertNull(PhoneAlarm.current(a));
            assertEquals(0, PhoneAlarm.confirmedAt(a, "galaxy"));
        }
    }

    @Test public void standalonePlanOpensAnExplicitReviewAndKeepsThePhoneSilent() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            PhonePlan plan = new PhonePlan(20, 32, -1, 15, 0, true);
            Watches.render(a, body, "galaxy", plan, false, s -> {}, () -> fail("No test"));
            assertNotNull(find(body, "2001028"));
            assertNotNull(find(body, "Controleer verbinding"));
            assertNull(find(body, "Test op mijn horloge"));
            assertTrue(find(body, "Plan naar Galaxy Watch").performClick());
            Intent intent = shadowOf(a).getNextStartedActivity();
            assertEquals(TransferActivity.class.getName(), intent.getComponent().getClassName());
            assertEquals("fuelplan://plan/v2?duration=20&interval=0&drink=15&ml=0", intent.getDataString());
            assertTrue(intent.getBooleanExtra("cycling", false));
            try (ActivityController<TransferActivity> review = Robolectric.buildActivity(TransferActivity.class, intent).setup()) {
                View screen = review.get().findViewById(android.R.id.content);
                assertNotNull(find(screen, "Stuur naar mijn horloge"));
                assertNull(find(screen, "Bewaar in Historiek"));
                assertNull(find(screen, "Kopieer resultaatcode"));
                assertNull(shadowOf(review.get()).getNextStartedActivity());
                PhoneAlarm.store(a).edit().putString("testWatch", "galaxy").apply();
                assertTrue(find(screen, "Stuur naar mijn horloge").performClick());
                assertNotNull(find(screen, "Rond eerst de test of training op je telefoon af."));
            }
            assertNull(PhoneAlarm.current(a));
        }
    }

    @Test public void noPlanStillAllowsManualImportAndInvalidLinksCannotSend() {
        try (ActivityController<Activity> host = Robolectric.buildActivity(Activity.class).setup()) {
            Activity a = host.get();
            LinearLayout body = new LinearLayout(a);
            Watches.render(a, body, "galaxy", new PhonePlan(120, 0, -1), false, s -> {}, () -> fail("No test"));
            assertNull(find(body, "Plan naar Galaxy Watch"));
            assertTrue(find(body, "Resultaat van horloge halen").performClick());
            Intent intent = shadowOf(a).getNextStartedActivity();
            try (ActivityController<TransferActivity> review = Robolectric.buildActivity(TransferActivity.class, intent).setup()) {
                View screen = review.get().findViewById(android.R.id.content);
                assertNotNull(find(screen, "Haal resultaat op"));
                assertNull(find(screen, "Stuur naar mijn horloge"));
            }
            intent.setData(Uri.parse("fuelplan://plan/v2?duration=20&interval=30&drink=15&ml=0"));
            try (ActivityController<TransferActivity> review = Robolectric.buildActivity(TransferActivity.class, intent).setup()) {
                View screen = review.get().findViewById(android.R.id.content);
                assertNotNull(find(screen, "Naar Home"));
                assertNull(find(screen, "Stuur naar mijn horloge"));
                assertNull(find(screen, "Haal resultaat op"));
            }
        }
    }

    private TransferActivity.WatchResult parse(String fields) {
        return TransferActivity.WatchResult.parse(fields.getBytes(StandardCharsets.US_ASCII), 1800000000000L);
    }

    @Test public void confirmedIntakeRequiresReviewAndIsSavedOnlyOnce() {
        Context c = RuntimeEnvironment.getApplication();
        TransferActivity.WatchResult r = parse("FPW1:1799990000000:7200:120:30:20:150:60:4");
        assertNotNull(r);
        assertTrue(r.summary(c).contains("60 g · 600 ml"));
        assertTrue(c.getSharedPreferences("fuelplan.logbook.v1", Context.MODE_PRIVATE).getAll().isEmpty());
        assertTrue(r.save(c));
        assertFalse(r.save(c));
        assertNull(PhoneAlarm.current(c));
        assertNotNull(parse("FPW1:1799990000000:900:20:0:15:0:0:1"));
        assertNotNull(parse("FPW1:1799990000000:5700:95:35:20:150:60:4"));
        for (String invalid : new String[] {
                "FPW1:1799990000000:900:20:0:15:200:0:1",
                "FPW1:1799990000000:1200:20:0:20:0:0:1",
                "FPW1:1799990000000:1200:20:0:15:0:30:0",
                "FPW1:1799990000000:899:20:0:15:0:0:1",
                "FPW1:1799990000000:7200:120:30:20:150:120:4",
                "FPW1:1799990000000:7201:120:30:20:150:60:4",
                "FPW1:1800000000000:7200:120:30:20:150:60:4",
                "FPW1:1799990000000:7200:120:30:20:150:60:4:5",
                "garbage" }) assertNull(invalid, parse(invalid));
    }
}
