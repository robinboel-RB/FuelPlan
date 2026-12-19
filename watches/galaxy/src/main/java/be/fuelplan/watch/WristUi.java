package be.fuelplan.watch;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

/** Wear OS controls, sized in dp for both small and large round watches. */
final class WristUi {
    static final int BASE = 0xff080e0e, INK = 0xfff4f9f8, MUTED = 0xffb2c5bf,
        LIME = 0xffcefa6a, SKY = 0xff88d9fb, AMBER = 0xffffce82, PANEL = 0xff1d2b2a;

    static int dp(Context c, int value) {
        return Math.round(c.getResources().getDisplayMetrics().density * value);
    }

    static boolean compact(Context c) {
        return c.getResources().getConfiguration().screenWidthDp < 180;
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
        scroll.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{0xff14231f, BASE, 0xff070b0b}));
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setVerticalFadingEdgeEnabled(true);
        scroll.setFadingEdgeLength(dp(c, compact(c) ? 12 : 24));
        scroll.setOverScrollMode(ScrollView.OVER_SCROLL_NEVER);
        LinearLayout body = new LinearLayout(c);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER_HORIZONTAL);
        int width = c.getResources().getDisplayMetrics().widthPixels;
        body.setPadding(width / 9, width / 10, width / 9, width / 3);
        scroll.addView(body, -1, -2);
        return body;
    }

    /** One linear scale for active time and planned reminders. Dots never mean logged intake. */
    @android.annotation.SuppressLint("ViewConstructor") // Built in code with the active plan, never inflated.
    static final class Timeline extends View {
        private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Plan plan;
        private final float unit;
        private long elapsed;

        Timeline(Context context, Plan source) {
            super(context);
            plan = source;
            unit = context.getResources().getDisplayMetrics().density;
            brush.setStrokeCap(Paint.Cap.ROUND);
            brush.setStrokeWidth(3 * unit);
            setContentDescription(plan.mode == Plan.OFF ? "Trainingstijd"
                : "Tijdlijn. Groen voor eten, blauw voor drinken.");
        }

        void progress(long activeTime) {
            elapsed = Math.max(0, Math.min(activeTime, plan.end()));
            invalidate();
        }

        @Override public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo info) {
            super.onInitializeAccessibilityNodeInfo(info);
            info.setClassName(ProgressBar.class.getName());
            info.setRangeInfo(AccessibilityNodeInfo.RangeInfo.obtain(
                AccessibilityNodeInfo.RangeInfo.RANGE_TYPE_INT, 0, plan.duration, elapsed / Plan.MIN));
        }

        int markersAt(int minute) {
            if (plan.mode == Plan.OFF) return 0;
            // skipNext advances seen to the skipped minute without advancing the clock.
            if (minute * Plan.MIN > elapsed && (plan.finished || minute <= plan.seen)) return 0;
            return plan.kinds(minute);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float left = 7 * unit, span = getWidth() - 2 * left, y = getHeight() / 2f;
            if (span <= 0 || plan.duration <= 0) return;
            float x = left + span * elapsed / plan.end();
            brush.setColor(0xff405551);
            canvas.drawLine(left, y, left + span, y, brush);
            brush.setColor(LIME);
            canvas.drawLine(left, y, x, y, brush);
            // Two lanes keep both indications visible at a shared minute.
            float step = span / plan.duration;
            float foodRadius = Math.min(2.4f * unit, step * plan.interval * .35f);
            float waterRadius = Math.min(2.4f * unit, step * plan.drink * .35f);
            int open = plan.open(elapsed);
            for (int minute = 1; minute < plan.duration; minute++) {
                int kinds = markersAt(minute);
                if (kinds == 0) continue;
                float at = left + minute * step;
                boolean past = minute * Plan.MIN <= elapsed;
                int current = minute == plan.seen ? open : 0;
                if ((kinds & Plan.FOOD) != 0) {
                    brush.setColor(past && (current & Plan.FOOD) == 0 ? 0x80cefa6a : LIME);
                    canvas.drawCircle(at, y - 7 * unit, foodRadius, brush);
                }
                if ((kinds & Plan.WATER) != 0) {
                    brush.setColor(past && (current & Plan.WATER) == 0 ? 0x8088d9fb : SKY);
                    canvas.drawCircle(at, y + 7 * unit, waterRadius, brush);
                }
            }
            brush.setColor(BASE);
            canvas.drawCircle(x, y, 4.5f * unit, brush);
            brush.setColor(INK);
            canvas.drawCircle(x, y, 3.25f * unit, brush);
        }
    }

    private WristUi() {}
}
