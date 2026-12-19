package be.fuelplan.watch;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Wear OS controls, sized in dp for both small and large round watches. */
final class WristUi {
    static final int BASE = 0xff080e0e, INK = 0xfff4f9f8, MUTED = 0xffb2c5bf,
        LIME = 0xffcefa6a, SKY = 0xff88d9fb, AMBER = 0xffffce82, PANEL = 0xff1d2b2a;

    static int dp(Context c, int value) {
        return Math.round(c.getResources().getDisplayMetrics().density * value);
    }

    static GradientDrawable pill(Context c, int color) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(c, 56));
        if (color == PANEL) shape.setStroke(dp(c, 1), 0xff30413d);
        return shape;
    }

    static void style(Button button, int color) {
        Context c = button.getContext();
        button.setAllCaps(false);
        button.setGravity(Gravity.CENTER);
        button.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        button.setTextSize(15);
        button.setTextColor(color == PANEL ? INK : BASE);
        button.setStateListAnimator(null);
        button.setElevation(0);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setMinHeight(dp(c, 48));
        button.setMinimumHeight(dp(c, 48));
        button.setPadding(dp(c, 9), dp(c, 5), dp(c, 9), dp(c, 5));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x55ffffff), pill(c, color), null));
    }

    static Button addButton(LinearLayout parent, String value, int color, Runnable action) {
        Button b = new Button(parent.getContext());
        style(b, color);
        b.setText(value);
        b.setOnClickListener(v -> action.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(b.getContext(), 5);
        parent.addView(b, lp);
        return b;
    }

    static TextView addText(LinearLayout parent, String value, int size, int color) {
        TextView t = new TextView(parent.getContext());
        t.setGravity(Gravity.CENTER);
        t.setTextColor(color);
        t.setTextSize(size);
        t.setText(value);
        t.setIncludeFontPadding(false);
        t.setTypeface(Typeface.create("sans-serif", size >= 17 ? Typeface.BOLD : Typeface.NORMAL));
        t.setLetterSpacing(size >= 17 ? -.03f : -.01f);
        t.setPadding(0, dp(t.getContext(), 2), 0, dp(t.getContext(), 2));
        parent.addView(t, -1, -2);
        return t;
    }

    static LinearLayout content(ScrollView scroll) {
        Context c = scroll.getContext();
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setVerticalFadingEdgeEnabled(true);
        scroll.setFadingEdgeLength(dp(c, 24));
        scroll.setOverScrollMode(ScrollView.OVER_SCROLL_NEVER);
        LinearLayout body = new LinearLayout(c);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER_HORIZONTAL);
        int width = c.getResources().getDisplayMetrics().widthPixels;
        body.setPadding(width / 9, width / 10, width / 9, width / 3);
        scroll.addView(body, -1, -2);
        return body;
    }

    /** The outer arc always measures elapsed session time, never an estimated fuel level. */
    static final class Dial extends FrameLayout {
        private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF ring = new RectF();
        private int color = LIME;
        private float fraction = -1;

        Dial(Context context) {
            super(context);
            setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{0xff14231f, BASE, 0xff070b0b}));
            brush.setStrokeCap(Paint.Cap.ROUND);
            brush.setStyle(Paint.Style.STROKE);
            brush.setStrokeWidth(dp(context, 3));
        }

        void progress(float elapsed, int ink) {
            if (fraction == elapsed && color == ink) return;
            fraction = elapsed;
            color = ink;
            invalidate();
        }

        @Override protected void dispatchDraw(Canvas canvas) {
            super.dispatchDraw(canvas);
            if (fraction < 0) return;
            float radius = Math.min(getWidth(), getHeight()) / 2f - dp(getContext(), 5);
            if (radius <= 0) return;
            float x = getWidth() / 2f, y = getHeight() / 2f;
            ring.set(x - radius, y - radius, x + radius, y + radius);
            brush.setColor(0xff31403b);
            canvas.drawArc(ring, -90, 360, false, brush);
            brush.setColor(color);
            canvas.drawArc(ring, -90, Math.max(1f, 360f * fraction), false, brush);
        }
    }

    private WristUi() {}
}
