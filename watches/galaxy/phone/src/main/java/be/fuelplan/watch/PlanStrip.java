package be.fuelplan.watch;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** Separate tracks for carbohydrates and water. A shared x position is one alert. */
final class PlanStrip extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final PhonePlan plan;
    PlanStrip(Context c, PhonePlan plan) {
        super(c);
        this.plan = plan;
        // Full text equivalents for both tracks are displayed next to this view.
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    private void track(Canvas canvas, float y, int interval, int color) {
        float d = getResources().getDisplayMetrics().density;
        float first = 6*d, width = Math.max(0, getWidth()-12*d);
        paint.setColor(Kit.LINE);
        paint.setStrokeWidth(3*d);
        paint.setStrokeCap(Paint.Cap.ROUND);
        canvas.drawLine(first,y,first+width,y,paint);
        paint.setColor(Kit.MUTED);
        canvas.drawCircle(first,y,2*d,paint);
        canvas.drawCircle(first+width,y,2*d,paint);
        if (interval <= 0) return;
        float radius = Math.min(4.5f*d, width*interval/(3f*plan.duration));
        for (int m=interval; m<plan.duration; m+=interval) {
            float x = first + width*m/plan.duration;
            paint.setColor(color);
            paint.setAlpha(42);
            canvas.drawCircle(x,y,radius*1.6f,paint);
            paint.setColor(color);
            canvas.drawCircle(x,y,radius,paint);
        }
    }
    @Override protected void onDraw(Canvas canvas) {
        boolean both = plan.count()>0 && plan.drinks()>0;
        if (plan.count()>0) track(canvas,getHeight()*(both ? .27f : .5f),plan.interval,Kit.ACCENT);
        if (plan.drinks()>0) track(canvas,getHeight()*(both ? .73f : .5f),plan.drink,Kit.DRINK);
    }
}
