package be.fuelplan.garmin;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;
import android.content.Intent;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.RadioButton;
import java.time.Duration;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "w320dp-h568dp", manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class TransferActivityTest {
    private static final String INTENT = "intent://offer/v1?code=12022239&sport=running&target=field" +
        "#Intent;scheme=fuelplan-garmin;package=be.fuelplan.garmin;end";

    private View find(View view, String text) {
        if (view instanceof EditText && text == null) return view;
        if (view instanceof TextView && text != null && text.contentEquals(((TextView) view).getText())) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); ++i) {
                View result = find(group.getChildAt(i), text);
                if (result != null) return result;
            }
        }
        return null;
    }

    private View get(TransferActivity activity, String text) {
        return find(activity.findViewById(android.R.id.content), text);
    }

    private void tap(TransferActivity activity, String text) {
        View view = get(activity, text);
        assertNotNull(text, view);
        boolean handled = view.performClick();
        if (view instanceof RadioButton) assertTrue(text, ((RadioButton) view).isChecked());
        else assertTrue(text, handled);
    }

    @Test public void chromeIntentStopsAtReviewWithoutGarminConnect() throws Exception {
        Intent intent = Intent.parseUri(INTENT, Intent.URI_INTENT_SCHEME);
        assertEquals("be.fuelplan.garmin", intent.getPackage());
        try (ActivityController<TransferActivity> host = Robolectric.buildActivity(TransferActivity.class, intent).setup()) {
            TransferActivity a = host.get();
            assertNotNull(get(a, "FuelPlan-veld  ·  12022239"));
            assertNotNull(get(a, "Lopen  ·  120 min\n30 g om de 60 min\n150 ml bij dorst om de 20 min"));
            assertNull(get(a, "Verstuur naar dit horloge"));
            tap(a, "Zoek verbonden horloges");
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(30));
            assertNotNull(get(a, "Controleer je Garmin"));
            assertNull(get(a, "Verstuurd naar Garmin"));
            assertNull(shadowOf(a).getNextStartedActivity());
            tap(a, "Terug naar je plan");
            assertNotNull(get(a, "Zoek verbonden horloges"));
        }
    }

    @Test public void unknownLinkAndSilentPlanDoNotReachReview() throws Exception {
        Intent intent = Intent.parseUri(INTENT.replace("&target=field", "&target=solo&send=1"), Intent.URI_INTENT_SCHEME);
        try (ActivityController<TransferActivity> host = Robolectric.buildActivity(TransferActivity.class, intent).setup()) {
            TransferActivity a = host.get();
            assertNotNull(get(a, "Ongeldige link. Controleer je plancode in FuelPlan."));
            EditText code = (EditText) get(a, null);
            code.setText("0");
            tap(a, "Controleer plan");
            assertNotNull(code.getError());
            assertNull(get(a, "Zoek verbonden horloges"));
            code.setText("12022239");
            tap(a, "Fietsen");
            tap(a, "FuelPlan Solo");
            tap(a, "Controleer plan");
            assertNotNull(get(a, "FuelPlan Solo  ·  12022239"));
            assertNotNull(get(a, "Fietsen  ·  120 min\n30 g om de 60 min\n150 ml bij dorst om de 20 min"));
            assertNull(get(a, "Verstuur naar dit horloge"));
        }
    }

    @Test public void newIntentDiscardsOldConfirmationAndInput() throws Exception {
        Intent original = Intent.parseUri(INTENT, Intent.URI_INTENT_SCHEME);
        Intent next = Intent.parseUri(INTENT.replace("field", "solo"), Intent.URI_INTENT_SCHEME);
        try (ActivityController<TransferActivity> host = Robolectric.buildActivity(TransferActivity.class, original).setup()) {
            TransferActivity a = host.get();
            View stale = get(a, "Zoek verbonden horloges");
            host.newIntent(next);
            stale.performClick();
            assertNull(get(a, "FuelPlan-veld  ·  12022239"));
            assertNotNull(get(a, "FuelPlan Solo  ·  12022239"));
            assertNotNull(get(a, "Zoek verbonden horloges"));
        }
    }
}
