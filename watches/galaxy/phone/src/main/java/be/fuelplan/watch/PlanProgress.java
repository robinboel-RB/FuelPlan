package be.fuelplan.watch;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** Read-only timeline. The neighbouring labels announce elapsed time and the next cue. */
final class PlanProgress extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final AlertPlan plan;
    private long elapsed;

    PlanProgress(Context context, AlertPlan plan) {
        super(context);
        this.plan = plan;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void update(long millis) {
        elapsed = Math.max(0, Math.min(millis, plan.end()));
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float radius = Kit.dp(getContext(), 6), y = getHeight() / 2f;
        float width = getWidth() - 2*radius;
        if (width <= 0 || plan.end() <= 0) return;
        float x = radius + width * elapsed / plan.end();
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(radius);
        paint.setColor(0xff3d534b);
        canvas.drawLine(radius, y, radius + width, y, paint);
        paint.setColor(Kit.ACCENT);
        canvas.drawLine(radius, y, x, y, paint);
        float previous = x;
        for (long t = plan.next(elapsed); t >= 0; t = plan.next(t)) {
            float marker = radius + width * t / plan.end();
            if (marker - previous < 1.5f * radius) continue;
            previous = marker;
            boolean carbs = plan.plan.interval > 0 && t % (plan.plan.interval * AlertPlan.MIN) == 0;
            paint.setColor(carbs ? Kit.ACCENT : Kit.DRINK);
            canvas.drawCircle(marker, y, radius * .55f, paint);
        }
        paint.setColor(Kit.INK);
        canvas.drawCircle(x, y, radius, paint);
    }
}
