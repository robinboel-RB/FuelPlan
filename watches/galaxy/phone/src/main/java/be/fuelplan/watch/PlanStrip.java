package be.fuelplan.watch;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Time starts at twelve o'clock. Food and drink occupy separate tracks, so
 * coincident events align. Tapping the dial edits the planned duration. */
final class PlanStrip extends FrameLayout {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final PhonePlan plan;
    private final float d;

    PlanStrip(Context c, PhonePlan plan, OnClickListener edit) {
        super(c);
        this.plan = plan;
        this.d = getResources().getDisplayMetrics().density;
        setWillNotDraw(false);
        setForeground(new RippleDrawable(ColorStateList.valueOf(0x30ddffbb),null,
                Kit.bg(c,Kit.INK,0,140)));
        setContentDescription("Trainingsduur wijzigen, " + plan.duration + " minuten");
        setFocusable(true);
        setOnClickListener(edit);
        LinearLayout labels = new LinearLayout(c);
        labels.setOrientation(LinearLayout.VERTICAL);
        labels.setGravity(Gravity.CENTER);
        labels.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        addView(labels,new LayoutParams(-1,-1,Gravity.CENTER));
        TextView time = Kit.text(labels,String.valueOf(plan.duration),36,Kit.INK);
        time.setPadding(Kit.dp(c,19),0,Kit.dp(c,19),0);
        time.setGravity(Gravity.CENTER);
        time.setIncludeFontPadding(false);
        time.setMaxLines(1);
        time.setAutoSizeTextTypeUniformWithConfiguration(17,36,1,TypedValue.COMPLEX_UNIT_DIP);
        TextView unit = Kit.text(labels,"min",14,Kit.MUTED);
        unit.setGravity(Gravity.CENTER);
        unit.setIncludeFontPadding(false);
        unit.setTextSize(TypedValue.COMPLEX_UNIT_DIP,14);
        unit.setLayoutParams(new LinearLayout.LayoutParams(-2,-2));
        Drawable pen = c.getDrawable(R.drawable.ic_edit).mutate();
        pen.setTint(Kit.MUTED);
        int size = Kit.dp(c,12);
        pen.setBounds(0,0,size,size);
        unit.setCompoundDrawablesRelative(null,null,pen,null);
        unit.setCompoundDrawablePadding(Kit.dp(c,4));
    }

    private void track(Canvas canvas, float radius, int interval, int color) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setColor(0x33bbd3c8);
        paint.setStrokeWidth(2*d);
        canvas.drawCircle(0,0,radius,paint);
        if (interval <= 0) return;
        float dot = Math.min(3.9f*d, 1.8f*radius*interval/plan.duration);
        paint.setStyle(Paint.Style.FILL);
        for (int m=interval; m<plan.duration; m+=interval) {
            double theta = 2*Math.PI*m/plan.duration;
            float x = radius*(float)Math.sin(theta), y = -radius*(float)Math.cos(theta);
            paint.setColor(color);
            paint.setAlpha(44);
            canvas.drawCircle(x,y,dot*1.65f,paint);
            paint.setColor(color);
            canvas.drawCircle(x,y,dot,paint);
        }
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        canvas.save();
        canvas.translate(getWidth()*.5f, getHeight()*.5f);
        float edge = Math.min(getWidth(), getHeight())/2f;
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0x5404110d);
        canvas.drawCircle(0,0,edge-4*d,paint);
        paint.setStrokeCap(Paint.Cap.ROUND);
        track(canvas,edge-7*d,plan.interval,Kit.ACCENT);
        track(canvas,edge-17*d,plan.drink,Kit.DRINK);
        paint.setColor(Kit.INK);
        paint.setStrokeWidth(2.5f*d);
        canvas.drawLine(0,-edge+5*d,0,-edge+19*d,paint);
        canvas.restore();
    }

    @Override public CharSequence getAccessibilityClassName() {
        return android.widget.Button.class.getName();
    }
}
