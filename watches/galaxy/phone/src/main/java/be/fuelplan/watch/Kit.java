package be.fuelplan.watch;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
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
    static final int INK = 0xfff0f7ff, MUTED = 0xffabc1d5, ACCENT = 0xff61e6db,
        WARN = 0xffffc875, PANEL = 0xff112238, BG = 0xff081321, LINE = 0xff29435b;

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

    static LinearLayout card(LinearLayout parent) {
        Context c = parent.getContext();
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(c,18);
        box.setPadding(p,p,p,p);
        box.setBackground(bg(c,PANEL,LINE,22));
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
        btn.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        btn.setTextColor(primary ? BG : INK);
        btn.setMinHeight(dp(c,50));
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        btn.setGravity(Gravity.CENTER);
        btn.setElevation(0);
        btn.setStateListAnimator(null);
        btn.setBackground(new RippleDrawable(ColorStateList.valueOf(0x3371b2f3),
            bg(c,primary ? ACCENT : 0xff19324b,primary ? 0 : 0xff33506b,15),null));
        btn.setPadding(dp(c,10),dp(c,10),dp(c,10),dp(c,10));
        btn.setOnClickListener(onClick);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin = dp(c,8);
        parent.addView(btn,lp);
        return btn;
    }

    private Kit() {}
}
