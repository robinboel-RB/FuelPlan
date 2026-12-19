package be.fuelplan.watch;

import android.app.AlertDialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Phone components share large touch targets, wrapping labels and edge-to-edge insets. */
final class Kit {
    static final int INK = 0xfff5f8f6, MUTED = 0xffb5c7c1, ACCENT = 0xffcefa6a, DRINK = 0xff88d9fb,
        WARN = 0xffffc875, PANEL = 0xff152421, BG = 0xff081310, LINE = 0xff304540,
        SELECTED = 0xff324730, SOFT = 0xff213630;

    static int dp(Context c, int n) {
        return Math.round(n * c.getResources().getDisplayMetrics().density);
    }

    static void insets(View root) {
        int l = root.getPaddingLeft(), t = root.getPaddingTop();
        int r = root.getPaddingRight(), b = root.getPaddingBottom();
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets edges = in.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(l+edges.left, t+edges.top, r+edges.right, b+edges.bottom);
            } else {
                v.setPadding(l+in.getSystemWindowInsetLeft(), t+in.getSystemWindowInsetTop(),
                    r+in.getSystemWindowInsetRight(), b+in.getSystemWindowInsetBottom());
            }
            return in;
        });
        root.requestApplyInsets();
    }

    static GradientDrawable bg(Context c, int fill, int edge, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(c, radius));
        if (edge != 0) shape.setStroke(dp(c,1), edge);
        return shape;
    }

    static GradientDrawable gradient(Context c, int from, int to, int radius) {
        GradientDrawable shape = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{from, to});
        shape.setCornerRadius(dp(c, radius));
        return shape;
    }

    static AlertDialog.Builder dialog(Context c) {
        return new AlertDialog.Builder(c) {
            @Override public AlertDialog show() {
                AlertDialog dialog = super.show();
                dialog.getWindow().setBackgroundDrawable(new InsetDrawable(
                    gradient(c, 0xff233a30, PANEL, 28), dp(c,12)));
                for (int id : new int[]{AlertDialog.BUTTON_NEGATIVE, AlertDialog.BUTTON_POSITIVE, AlertDialog.BUTTON_NEUTRAL}) {
                    Button action = dialog.getButton(id);
                    if (action == null) continue;
                    action.setAllCaps(false);
                    action.setTextColor(id == AlertDialog.BUTTON_POSITIVE ? ACCENT : INK);
                    action.setMinHeight(dp(c,48));
                }
                return dialog;
            }
        };
    }

    static LinearLayout hero(LinearLayout parent) {
        LinearLayout box = card(parent);
        box.setBackground(gradient(parent.getContext(), 0xff2a4735, 0xff112521, 31));
        return box;
    }

    static LinearLayout card(LinearLayout parent) {
        Context c = parent.getContext();
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(c, c.getResources().getConfiguration().screenWidthDp < 360 ? 13 : 17);
        box.setPadding(p,p,p,p);
        box.setBackground(gradient(c, 0xff192b27, 0xff11201e, 28));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2);
        lp.bottomMargin = dp(c,14);
        parent.addView(box,lp);
        return box;
    }

    static TextView text(LinearLayout parent, String value, int sizeSp, int color) {
        Context c = parent.getContext();
        TextView t = new TextView(c);
        t.setText(value);
        t.setTextSize(sizeSp);
        t.setTextColor(color);
        t.setPadding(0,0,0,dp(c,6));
        t.setLineSpacing(0,1.08f);
        t.setTypeface(Typeface.create("sans-serif",sizeSp >= 19 ? Typeface.BOLD : Typeface.NORMAL));
        if (sizeSp >= 23) t.setLetterSpacing(-0.027f);
        if (Build.VERSION.SDK_INT >= 28 && sizeSp >= 21) t.setAccessibilityHeading(true);
        parent.addView(t,-1,-2);
        return t;
    }

    static Button button(LinearLayout parent, String label, boolean primary, View.OnClickListener onClick) {
        Context c = parent.getContext();
        Button btn = new Button(c);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(15);
        btn.setTypeface(Typeface.create(primary ? "sans-serif" : "sans-serif-medium", primary ? Typeface.BOLD : Typeface.NORMAL));
        btn.setTextColor(primary ? BG : INK);
        btn.setMinHeight(dp(c,50));
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        btn.setGravity(Gravity.CENTER);
        btn.setElevation(0);
        btn.setStateListAnimator(null);
        btn.setBackground(new RippleDrawable(ColorStateList.valueOf(primary ? 0x3211390d : 0x42c6e8ca),
            primary ? gradient(c, 0xffdbff86, 0xffbdf466, 40) : bg(c, SOFT, 0, 40), null));
        btn.setPadding(dp(c,10),dp(c,10),dp(c,10),dp(c,10));
        btn.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin = dp(c,8);
        parent.addView(btn,lp);
        return btn;
    }

    static TextView kicker(LinearLayout parent, String label, int color) {
        TextView t = text(parent, label, 12, color);
        t.setLetterSpacing(.10f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    /** Equally weighted choices with the same touch target as a full-width button. */
    static Button choice(LinearLayout parent, String label, boolean selected, View.OnClickListener action) {
        Context c = parent.getContext();
        Button item = button(parent,label,selected,action);
        item.setSelected(selected);
        item.setMinHeight(dp(c,48));
        item.setMinimumHeight(dp(c,48));
        item.setTextColor(selected ? ACCENT : MUTED);
        item.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33c6e8ca),
            bg(c, selected ? 0xff354f32 : 0x3405100f,0,28),null));
        item.setPadding(dp(c,2),dp(c,8),dp(c,2),dp(c,8));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0,-2,1);
        if (parent.getChildCount() > 1) p.setMarginStart(dp(c,6));
        parent.setBaselineAligned(false);
        item.setLayoutParams(p);
        return item;
    }

    private Kit() {}
}
