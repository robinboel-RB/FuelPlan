package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.shadows.ShadowAlertDialog;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w320dp-h568dp")
@LooperMode(LooperMode.Mode.PAUSED)
public class AthleteProfileTest {
    private ActivityController<Activity> screen;
    private SharedPreferences prefs;
    private LinearLayout root;
    private int updates;

    @Before public void setup() {
        screen = Robolectric.buildActivity(Activity.class).setup();
        Activity a = screen.get();
        prefs = a.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE);
        prefs.edit().clear().putInt("age", 31).putInt("cycling.duration", 125).putString("watch", "coros").apply();
        root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        a.setContentView(root);
        draw();
    }

    private void draw() {
        root.removeAllViews();
        AthleteProfile.render(screen.get(), root, prefs, () -> {
            updates++;
            draw();
        });
    }

    @After public void close() {
        screen.close();
    }

    private static TextView find(View v, String prefix) {
        if (v instanceof TextView && (((TextView)v).getText().toString().startsWith(prefix)
                || (v.getContentDescription() != null && v.getContentDescription().toString().startsWith(prefix))))
            return (TextView)v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i = 0; i < group.getChildCount(); i++) {
                TextView match = find(group.getChildAt(i),prefix);
                if (match != null) return match;
            }
        }
        return null;
    }

    private static void tap(View parent, String label) {
        TextView button = find(parent, label);
        assertTrue(label, button instanceof Button && button.isEnabled() && button.performClick());
    }

    private static AlertDialog dialog() { return ShadowAlertDialog.getLatestAlertDialog(); }

    private static EditText input(AlertDialog form, String label, String raw) {
        EditText field = editText(form.getWindow().getDecorView(), label);
        assertNotNull(label, field);
        field.setText(raw);
        return field;
    }

    private static EditText editText(View v, String label) {
        if (v instanceof EditText && label.contentEquals(v.getContentDescription())) return (EditText)v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0; i<group.getChildCount(); i++) {
                EditText match = editText(group.getChildAt(i),label);
                if (match != null) return match;
            }
        }
        return null;
    }

    private static void choose(AlertDialog form, String label, int index) {
        tap(form.getWindow().getDecorView(),label);
        ListView list = dialog().getListView();
        assertTrue(list.performItemClick(null, index, list.getAdapter().getItemId(index)));
    }

    private static void confirm(AlertDialog form) {
        Button save = form.getButton(AlertDialog.BUTTON_POSITIVE);
        assertTrue(save.isEnabled() && save.performClick());
    }

    @Test public void aDraftIsOptionalLocalAndOnlyCommitsAsOneValidGroup() {
        assertEquals(3, prefs.getAll().size());
        tap(root, "Je lichaam");
        AlertDialog form = dialog();
        input(form, "Gewicht (kg)", "68,75");
        EditText height = input(form, "Lengte (m)", "172");
        input(form, "Vetpercentage (%)", "16.5");
        choose(form, "Geen keuze", 1);
        confirm(form);
        assertTrue(form.isShowing());
        assertNotNull(height.getError());
        assertEquals(0, updates);
        assertFalse(prefs.contains("weightKg"));
        height.setText("1.72");
        confirm(form);
        assertEquals(1, updates);
        assertEquals("68.75", prefs.getString("weightKg", null));
        assertEquals("1.72", prefs.getString("heightM", null));
        assertEquals("female", prefs.getString("gender", null));
        assertEquals("16.5", prefs.getString("bodyFatPct", null));
        assertTrue(find(root, "Je lichaam").getText().toString().contains("68,75 kg"));
        tap(root, "Je lichaam");
        form = dialog();
        input(form, "Gewicht (kg)", "");
        choose(form, "Vrouw", 0);
        confirm(form);
        assertFalse(prefs.contains("weightKg"));
        assertFalse(prefs.contains("gender"));
        assertEquals("1.72", prefs.getString("heightM", null));
        assertEquals("coros", prefs.getString("watch", null));
        assertEquals(31, prefs.getInt("age", 0));
        assertEquals(125, prefs.getInt("cycling.duration", 0));
    }

    @Test public void heartRateOrderAndPrecisionAreCheckedWithoutWritingPartialData() {
        tap(root, "Hartslag en conditie");
        AlertDialog form = dialog();
        input(form, "Rustpols (bpm)", "90");
        EditText max = input(form, "Maximale hartslag (bpm)", "90");
        EditText training = input(form, "Verwachte trainingspols (bpm)", "185");
        EditText vo2 = input(form, "VO₂max (ml/kg/min)", "58,55");
        confirm(form);
        assertNotNull(vo2.getError());
        vo2.setText("58,5");
        confirm(form);
        assertNotNull(max.getError());
        max.setText("180");
        confirm(form);
        assertNotNull(training.getError());
        assertFalse(prefs.contains("restingHrBpm"));
        training.setText("150");
        confirm(form);
        assertEquals(1, updates);
        assertEquals("90", prefs.getString("restingHrBpm", null));
        assertEquals("180", prefs.getString("maxHrBpm", null));
        assertEquals("150", prefs.getString("heartRate", null));
        assertEquals("58.5", prefs.getString("vo2MaxMlKgMin", null));
    }

    @Test public void weatherPaceAndEffortUseCanonicalValuesAndRespectCancellation() {
        tap(root, "Je training");
        AlertDialog form = dialog();
        choose(form, "Geplande inspanning, ", 2);
        input(form, "Buitentemperatuur (°C)", "-3,5");
        EditText pace = input(form, "Looptempo (min/km)", "5:60");
        confirm(form);
        assertNotNull(pace.getError());
        pace.setText("530");
        confirm(form);
        assertEquals("steady", prefs.getString("effort",null));
        assertEquals("-3.5", prefs.getString("ambientTempC",null));
        assertEquals("330", prefs.getString("paceSec",null));
        assertTrue(find(root, "Je training").getText().toString().contains("5:30 min/km"));
        tap(root, "Je training");
        form = dialog();
        input(form, "Looptempo (min/km)", "2:30");
        form.getButton(AlertDialog.BUTTON_NEGATIVE).performClick();
        assertEquals("330", prefs.getString("paceSec", null));
        assertEquals(1, updates);
    }

    @Test public void terrainKeepsZeroAndRejectsFractionalOrOutOfRangeElevation() {
        tap(root, "Terrein en hoogte");
        AlertDialog form = dialog();
        choose(form, "Ondergrond bij het lopen, ", 2);
        input(form, "Helling (%), dalen is negatief", "-2.25");
        EditText rise = input(form, "Totale stijging (m)", "20,5");
        EditText descent = input(form, "Totale daling (m)", "20001");
        confirm(form);
        assertNotNull(rise.getError());
        rise.setText("0");
        confirm(form);
        assertNotNull(descent.getError());
        descent.setText("20000");
        assertFalse(prefs.contains("terrainFactor"));
        confirm(form);
        assertEquals("0", prefs.getString("cumulativeAscentM",null));
        assertEquals("20000", prefs.getString("cumulativeDescentM",null));
        assertEquals("1.05", prefs.getString("terrainFactor",null));
        assertEquals("-2.25", prefs.getString("slopePct",null));
    }

    @Test public void sweatEstimateNeverSavesRawMeasurementsOrAnUnconfirmedResult() {
        tap(root, "Eten en drinken");
        AlertDialog parent = dialog();
        choose(parent, "Nog niet getest", 2);
        tap(parent.getWindow().getDecorView(), "Zweetverlies berekenen");
        AlertDialog measure = dialog();
        input(measure, "Gewicht vooraf (kg)", "68,5");
        input(measure, "Gewicht achteraf (kg)", "68.1");
        input(measure, "Gedronken (ml)", "600");
        input(measure, "Urine (ml)", "100");
        EditText duration = input(measure, "Trainingsduur (min)", "90");
        Button apply = measure.getButton(AlertDialog.BUTTON_POSITIVE);
        assertTrue(apply.isEnabled());
        duration.setText("0");
        assertFalse(apply.isEnabled());
        duration.setText("90");
        confirm(measure);
        assertEquals(3, prefs.getAll().size());
        confirm(parent);
        assertEquals(5, prefs.getAll().size());
        assertEquals("600", prefs.getString("sweatRateMlH",null));
        assertEquals("60", prefs.getString("testedCarbs",null));
        assertEquals(1, updates);
        assertEquals(300, AthleteProfile.sweatRate("70", "70", "150", "", "30"));
        for (String invalid : new String[]{"-1","0","3000","NaN","100.5"}) {
            try {
                AthleteProfile.sweatRate("70","70",invalid,"0","30");
                fail(invalid);
            } catch (IllegalArgumentException expected) { /* invalid measurement */ }
        }
    }
}
