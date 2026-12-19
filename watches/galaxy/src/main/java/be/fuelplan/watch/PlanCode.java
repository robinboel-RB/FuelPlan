package be.fuelplan.watch;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.function.Consumer;

/** Offline interchange with the web planner. The decimal check digits detect
 * typing errors only. A code is never authorization and never starts a timer. */
final class PlanCode {
    private static final int[] FOOD = {0, 30, 60};
    private static final int[] WATER = {0, 15, 20, 30, 60};
    private static final int[] ML = {0, 100, 150, 200};

    static Transfer decode(String value) {
        if (value == null || !value.matches("[1-9][0-9]{6,7}")) return null;
        int code = Integer.parseInt(value);
        int payload = code / 100;
        if (payload % 97 != code % 100) return null;
        int food = payload / 100 % 10, drink = payload / 10 % 10, ml = payload % 10;
        if (food >= FOOD.length || drink >= WATER.length || ml >= ML.length) return null;
        // Reuse every validation rule of the optional companion app.
        return Transfer.parse("fuelplan://plan/v2?duration=" + (payload / 1000)
                + "&interval=" + FOOD[food] + "&drink=" + WATER[drink] + "&ml=" + ML[ml]);
    }

    static void prompt(Activity activity, Consumer<Transfer> preview) {
        Dialog dialog = new Dialog(activity, android.R.style.Theme_Material_NoActionBar_Fullscreen);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        ScrollView scroll = new ScrollView(activity);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = Math.round(activity.getResources().getDisplayMetrics().density * 21);
        box.setPadding(pad, pad, pad, pad);
        scroll.addView(box, -1, -2);
        TextView title = new TextView(activity);
        title.setText("Plancode");
        title.setTextSize(15);
        title.setGravity(Gravity.CENTER);
        title.setTextColor(Color.rgb(205, 250, 105));
        title.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        box.addView(title, -1, -2);
        EditText input = new EditText(activity);
        input.setHint("7 of 8 cijfers");
        input.setContentDescription("Plancode van je schema");
        input.setTextSize(17);
        input.setGravity(Gravity.CENTER);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE);
        input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(9) });
        box.addView(input, -1, -2);
        Runnable submit = () -> {
            Transfer offer = decode(input.getText().toString());
            if (offer == null) {
                title.setText("Controleer code");
                input.selectAll();
                return;
            }
            if (!dialog.isShowing() || activity.isFinishing() || activity.isDestroyed()) return;
            dialog.dismiss();
            preview.accept(offer);
        };
        input.setOnEditorActionListener((view, action, event) -> {
            if (action != EditorInfo.IME_ACTION_DONE) return false;
            submit.run();
            return true;
        });
        Button check = new Button(activity);
        check.setAllCaps(false);
        check.setText("Bekijk plan");
        check.setOnClickListener(v -> submit.run());
        box.addView(check, -1, -2);
        Button cancel = new Button(activity);
        cancel.setAllCaps(false);
        cancel.setText("Annuleren");
        cancel.setOnClickListener(v -> dialog.cancel());
        box.addView(cancel, -1, -2);
        dialog.setContentView(scroll);
        dialog.setOwnerActivity(activity);
        dialog.setOnCancelListener(d -> preview.accept(null));
        Window window = dialog.getWindow();
        if (window != null) window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        dialog.show();
        input.requestFocus();
    }

    private PlanCode() {}
}
