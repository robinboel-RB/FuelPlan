package be.fuelplan.watch;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** The markers are positioned at the actual reminder times, excluding the finish. */
final class PlanStrip extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final PhonePlan plan;
    PlanStrip(Context c, PhonePlan plan) {
        super(c);
        this.plan = plan;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    @Override protected void onDraw(Canvas canvas) {
        float d = getResources().getDisplayMetrics().density;
        float first = 8*d, width = getWidth()-16*d, y = getHeight()/2f;
        paint.setColor(Kit.LINE);
        paint.setStrokeWidth(3*d);
        paint.setStrokeCap(Paint.Cap.ROUND);
        canvas.drawLine(first,y,first+width,y,paint);
        paint.setColor(Kit.MUTED);
        canvas.drawCircle(first,y,3*d,paint);
        canvas.drawCircle(first+width,y,3*d,paint);
        float radius = Math.min(5*d, width/(3f*(plan.count()+1)));
        for (int i=1;i<=plan.count();i++) {
            float x = first + width*(i*plan.interval)/plan.duration;
            paint.setColor(0x4461e6db);
            canvas.drawCircle(x,y,radius*1.65f,paint);
            paint.setColor(Kit.ACCENT);
            canvas.drawCircle(x,y,radius,paint);
        }
    }
}
