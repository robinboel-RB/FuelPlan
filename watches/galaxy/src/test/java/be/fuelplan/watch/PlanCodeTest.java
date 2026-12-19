package be.fuelplan.watch;

import android.app.Dialog;
import android.widget.EditText;
import android.view.inputmethod.EditorInfo;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowDialog;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, qualifiers="w192dp-h192dp-round")
public class PlanCodeTest {
    private String code(int payload) { return String.valueOf(payload * 100 + payload % 97); }

    @Test public void decodesOnlyValidStandalonePlans() {
        Transfer plan = PlanCode.decode(code(180122));
        assertNotNull(plan);
        assertEquals(180, plan.duration);
        assertEquals(30, plan.interval);
        assertEquals(20, plan.drink);
        assertEquals(150, plan.ml);
        assertNotNull(PlanCode.decode(code(15000)));
        assertNotNull(PlanCode.decode(code(720243)));
        for (String invalid : new String[]{null, "", "1", "01234567", "123456789",
            code(120300), code(721200), code(60000 + 100), code(120013), code(15001),
            code(180152), code(120124), String.valueOf(Integer.parseInt(code(180122)) + 1)})
            assertNull(invalid, PlanCode.decode(invalid));
    }

    @Test public void codeEntryRequiresAnExplicitReviewAndDoesNotStart() {
        try (org.robolectric.android.controller.ActivityController<MainActivity> app = Robolectric.buildActivity(MainActivity.class).setup()) {
            AtomicReference<Transfer> offer = new AtomicReference<>();
            PlanCode.prompt(app.get(), offer::set);
            Dialog dialog = ShadowDialog.getLatestDialog();
            EditText input = (EditText)dialog.getWindow().getDecorView().findFocus();
            assertNotNull(input);
            input.setText("99999999");
            input.onEditorAction(EditorInfo.IME_ACTION_DONE);
            assertNull(offer.get());
            assertTrue(dialog.isShowing());
            input.setText(code(180122));
            input.onEditorAction(EditorInfo.IME_ACTION_DONE);
            assertFalse(dialog.isShowing());
            assertEquals(30, offer.get().interval);
        }
    }
}
