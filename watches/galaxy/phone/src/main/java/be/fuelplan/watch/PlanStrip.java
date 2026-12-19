package be.fuelplan.watch;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.util.TypedValue;
import android.view.View;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Linear active time. The same schedule drives the timer, the chart and the accessible list. */
final class PlanStrip extends View {
    private final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final List<Long> marks = new ArrayList<>();
    private final List<String> labels = new ArrayList<>();
    private final AlertPlan timer;
    private final float d;
    private final boolean food, drink;
    private final String endLabel;
    private long elapsed = -1;

    PlanStrip(Context c, AlertPlan timer) {
        super(c);
        this.timer = timer;
        d = getResources().getDisplayMetrics().density;
        food = timer.plan.interval > 0 && timer.plan.interval < timer.plan.duration;
        drink = timer.plan.drink > 0 && timer.plan.drink < timer.plan.duration;
        endLabel = time(timer.end());
        for (long at = timer.next(0); at > 0; at = timer.next(at)) {
            marks.add(at);
            labels.add(time(at));
        }
        pen.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,12,
            getResources().getDisplayMetrics()));
        pen.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        pen.setTextAlign(Paint.Align.CENTER);
        setContentDescription("Tijdlijn van start tot " + timer.plan.duration + " minuten, "
            + marks.size() + (marks.size()==1 ? " seintje" : " seintjes"));
        if (!marks.isEmpty()) {
            setFocusable(true);
            setOnClickListener(v -> showTimes());
        }
    }

    private static String time(long millis) {
        long minutes = millis / AlertPlan.MIN;
        return String.format(Locale.ROOT,"%d:%02d",minutes / 60, minutes % 60);
    }

    long firstMinute() { return marks.isEmpty() ? -1 : marks.get(0) / AlertPlan.MIN; }

    String times() {
        StringBuilder rows = new StringBuilder("0:00   ·   Start");
        for (int i=0; i<marks.size(); i++) {
            rows.append('\n').append(labels.get(i)).append("   ·   ").append(timer.cue(marks.get(i)));
        }
        return rows.append('\n').append(endLabel).append("   ·   Einde").toString();
    }

    void showTimes() {
        Kit.dialog(getContext()).setTitle("Tijd sinds de start")
            .setMessage(times()).setNegativeButton("Sluiten",null).show();
    }

    void setElapsed(long activeMillis) {
        elapsed = Math.max(0, Math.min(timer.end(),activeMillis));
        invalidate();
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        float height = (food && drink ? 50 : 34) * d + pen.getFontSpacing();
        setMeasuredDimension(getDefaultSize(getSuggestedMinimumWidth(),widthSpec),
            resolveSize((int)Math.ceil(height),heightSpec));
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float start = pen.measureText("Start")/2 + d;
        float finish = getWidth() - pen.measureText(endLabel)/2 - d;
        float width = finish - start;
        if (width <= 0) return;
        float top = 13*d, bottom = top + (food && drink ? 16*d : 0);
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setStrokeWidth(3*d);
        pen.setColor(0x68547363);
        canvas.drawLine(start,top,finish,top,pen);
        if (bottom != top) canvas.drawLine(start,bottom,finish,bottom,pen);
        pen.setStrokeWidth(2*d);
        pen.setColor(Kit.MUTED);
        canvas.drawLine(start,top-5*d,start,bottom+5*d,pen);
        canvas.drawLine(finish,top-5*d,finish,bottom+5*d,pen);

        float baseline = bottom + 12*d - pen.ascent();
        pen.setColor(Kit.INK);
        canvas.drawText("Start",start,baseline,pen);
        canvas.drawText(endLabel,finish,baseline,pen);
        float last = start + pen.measureText("Start")/2;
        float limit = finish - pen.measureText(endLabel)/2;
        float gap = 7*d;
        for (int i=0; i<marks.size(); i++) {
            long at = marks.get(i);
            float x = start + width * at / timer.end();
            if (food && at % (timer.plan.interval * AlertPlan.MIN)==0)
                mark(canvas,x,top,width,timer.plan.interval,Kit.ACCENT);
            if (drink && at % (timer.plan.drink * AlertPlan.MIN)==0)
                mark(canvas,x,bottom,width,timer.plan.drink,Kit.DRINK);
            // Keep every event on its track. Omit only crowded labels, never invent a time.
            String label = labels.get(i);
            float half = pen.measureText(label)/2;
            if (x-half < last+gap || x+half > limit-gap) continue;
            pen.setColor(Kit.MUTED);
            canvas.drawText(label,x,baseline,pen);
            last = x+half;
        }
        if (elapsed >= 0) {
            float x = start + width * elapsed / timer.end();
            pen.setColor(Kit.INK);
            canvas.drawLine(x,top-8*d,x,bottom+8*d,pen);
        }
    }

    private void mark(Canvas canvas,float x,float y,float width,int interval,int color) {
        float r = Math.min(4.5f*d, .32f*width*interval/timer.plan.duration);
        pen.setColor(color);
        pen.setAlpha(44);
        canvas.drawCircle(x,y,r*1.52f,pen);
        pen.setColor(color);
        canvas.drawCircle(x,y,r,pen);
    }
}
