package be.fuelplan.watch;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.annotation.LooperMode;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w192dp-h192dp-round")
@LooperMode(LooperMode.Mode.PAUSED)
public class WristActivityTest {
    private Context context;

    @Before public void setup() {
        context = RuntimeEnvironment.getApplication();
        Settings.Global.putInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, 7);
        context.getSharedPreferences("timer", Context.MODE_PRIVATE).edit().clear().commit();
        context.getSharedPreferences("auto", Context.MODE_PRIVATE).edit().clear().commit();
    }

    private static Button find(View v, String name) {
        if (v.getVisibility() != View.VISIBLE) return null;
        if (v instanceof Button && name.contentEquals(((Button)v).getText())) return (Button)v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0; i<group.getChildCount(); i++) {
                Button found = find(group.getChildAt(i), name);
                if (found != null) return found;
            }
        }
        return null;
    }

    private static void tap(View root, String name) {
        Button button = find(root, name);
        assertNotNull(name, button);
        assertTrue(button.isEnabled());
        assertTrue(button.performClick());
    }

    private Plan snapshot() {
        Plan p = new Plan();
        Reminder.restore(context, p);
        return p;
    }

    @Test public void timelineFollowsPlanSkipsAndEarlyFinish() {
        Plan p = new Plan();
        p.mode = Plan.VISIBLE;
        p.interval = 30;
        p.drink = 20;
        p.start(0);
        WristUi.Timeline line = new WristUi.Timeline(context, p);
        line.progress(45 * Plan.MIN);
        assertEquals(Plan.WATER, line.markersAt(20));
        assertEquals(Plan.FOOD, line.markersAt(30));
        assertEquals(Plan.FOOD | Plan.WATER, line.markersAt(60));
        assertEquals(0, line.markersAt(120));
        assertTrue(p.skipNext(45 * Plan.MIN));
        assertEquals(0, line.markersAt(60));
        assertEquals(Plan.WATER, line.markersAt(80));
        p.pause(45 * Plan.MIN);
        p.finished = true;
        assertEquals(0, line.markersAt(80));
        p.mode = Plan.OFF;
        assertEquals(0, line.markersAt(20));
    }

    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    @Config(qualifiers="w192dp-h192dp-round-xhdpi")
    @Test public void simultaneousRemindersStayVisibleAtTheCurrentPosition() {
        Plan p = new Plan();
        p.mode = Plan.VISIBLE;
        p.interval = 30;
        p.drink = 20;
        p.start(0);
        assertTrue(p.prompt(60 * Plan.MIN));
        WristUi.Timeline line = new WristUi.Timeline(context, p);
        line.progress(60 * Plan.MIN);
        int width = WristUi.dp(context, 150), height = WristUi.dp(context, 24);
        line.layout(0, 0, width, height);
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        line.draw(new Canvas(bitmap));
        int x = width / 2, y = height / 2, lane = WristUi.dp(context, 7);
        assertEquals(WristUi.INK, bitmap.getPixel(x, y));
        assertEquals(WristUi.LIME, bitmap.getPixel(x, y - lane));
        assertEquals(WristUi.SKY, bitmap.getPixel(x, y + lane));
        assertEquals(0, p.grams + p.drinks);
    }

    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    @Config(qualifiers="w192dp-h192dp-round-xhdpi")
    @Test public void setupActionsAreVisibleOnTheFirstRoundScreen() {
        try (ActivityController<MainActivity> app = Robolectric.buildActivity(MainActivity.class).setup()) {
            ViewGroup root = app.get().findViewById(android.R.id.content);
            int side = WristUi.dp(context, 192);
            int spec = View.MeasureSpec.makeMeasureSpec(side, View.MeasureSpec.EXACTLY);
            root.measure(spec, spec);
            root.layout(0, 0, side, side);
            for (String action : new String[]{"Van telefoon", "Plancode"}) {
                Button button = find(root, action);
                assertNotNull(button);
                Rect bounds = new Rect();
                button.getDrawingRect(bounds);
                root.offsetDescendantRectToMyCoords(button, bounds);
                assertTrue(action, bounds.height() >= WristUi.dp(context, 48));
                assertTrue(action + " " + bounds, bounds.top > 0 && bounds.bottom < side);
            }
            assertNull(find(root, "Drinkritme"));
        }
    }

    @Test public void manualPlanNeedsAnExplicitReminderChoiceAndStart() {
        try (ActivityController<MainActivity> app = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = app.get().findViewById(android.R.id.content);
            tap(root, "Zelf instellen");
            tap(root, "Drinkritme");
            tap(root, "Om de 20 min");
            assertEquals(20, snapshot().drink);
            assertEquals(Plan.OFF, snapshot().mode);
            tap(root, "Klaar");
            tap(root, "Voorgrond");
            assertEquals(Plan.VISIBLE, snapshot().mode);
            assertTrue(snapshot().idle());
            tap(root, "Autostart");
            tap(root, "Lopen");
            assertNotNull(find(root, "18+ · Inschakelen"));
            app.get().onBackPressed();
            assertNotNull(find(root, "Fietsen"));
            tap(root, "Terug");
            assertNull(AutoStart.sport(context));
            tap(root, "Start");
            assertTrue(snapshot().running());
            assertNull(find(root, "Plancode"));
        }
    }

    @Test public void combinedReminderSurvivesReopeningWithoutDoubleLogging() {
        Plan p = new Plan();
        p.interval = 30;
        p.drink = 20;
        p.ml = 150;
        p.mode = Plan.VISIBLE;
        p.saved = 60 * Plan.MIN;
        p.start(SystemClock.elapsedRealtime());
        assertTrue(p.prompt(p.saved));
        Reminder.save(context, p);
        try (ActivityController<MainActivity> app = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = app.get().findViewById(android.R.id.content);
            assertNull(find(root, "Van telefoon"));
            assertEquals(0, snapshot().grams);
            tap(root, "30 g genomen");
            assertNull(find(root, "30 g genomen"));
            app.pause().resume();
            assertEquals(30, snapshot().grams);
            assertEquals(0, snapshot().drinks);
            assertNull(find(root, "30 g genomen"));
            tap(root, "150 ml op");
            assertNull(find(root, "150 ml op"));
            tap(root, "Pauze");
            assertFalse(snapshot().running());
            assertEquals(1, snapshot().drinks);
            assertNull(find(root, "Van telefoon"));
            assertNull(find(root, "Deel resultaat"));
            tap(root, "Hervat");
            assertTrue(snapshot().running());
            assertEquals(30, snapshot().grams);
        }
    }

    @Test public void rebootRequiresExplicitResumeAndCannotReplayAnOpenAction() {
        Plan p = new Plan();
        p.mode = Plan.VISIBLE;
        p.saved = 60 * Plan.MIN;
        p.start(SystemClock.elapsedRealtime());
        assertTrue(p.prompt(p.saved));
        Reminder.save(context, p);
        Settings.Global.putInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, 8);
        try (ActivityController<MainActivity> app = Robolectric.buildActivity(MainActivity.class).setup()) {
            View root = app.get().findViewById(android.R.id.content);
            assertFalse(snapshot().running());
            assertNull(find(root, "30 g genomen"));
            tap(root, "Hervat");
            assertTrue(snapshot().running());
            assertNull(find(root, "30 g genomen"));
            assertEquals(0, snapshot().grams);
        }
    }
}
