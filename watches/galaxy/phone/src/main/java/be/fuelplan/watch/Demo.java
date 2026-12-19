package be.fuelplan.watch;

import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** No context outside the current view, persisted history, alarms or notification calls. */
final class Demo {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final PhonePlan plan;
    private final TextView clock, hint, amount;
    private final Button toggle, log;
    private final ProgressBar progress;
    private int minute, taken;
    private boolean running;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!running) return;
            minute++;
            if (minute >= plan.duration) running = false;
            paint();
            if (running) handler.postDelayed(this, 1000);
        }
    };
    Demo(LinearLayout parent, PhonePlan plan) {
        this.plan = plan;
        LinearLayout c = Kit.card(parent);
        Kit.text(c, "SIMULATIE    /    60×", 13, Kit.WARN);
        Kit.text(c, "Probeer je plan", 26, Kit.INK);
        Kit.text(c, "1 seconde telt voor 1 minuut. Alleen dit scherm verandert. Je horloge en historiek blijven ongewijzigd.", 15, Kit.MUTED);
        clock = Kit.text(c, "", 28, Kit.WARN);
        progress = new ProgressBar(c.getContext(), null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(plan.duration);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Kit.WARN));
        c.addView(progress,-1,-2);
        hint = Kit.text(c,"",16,Kit.INK);
        amount = Kit.text(c,"",14,Kit.MUTED);
        toggle = Kit.button(c,"Start simulatie",true,v -> {
            if (running) { pause(); return; }
            if (minute == plan.duration) { minute = 0; taken = 0; }
            running = true;
            handler.postDelayed(tick, 1000);
            paint();
        });
        log = Kit.button(c,"Simuleer 30 g",false,v -> { taken++; paint(); });
        Kit.button(c,"Opnieuw beginnen",false,v -> { minute = 0; taken = 0; pause(); });
        paint();
    }
    void pause() { running = false; handler.removeCallbacks(tick); paint(); }
    private void paint() {
        boolean done = minute >= plan.duration;
        int due = plan.interval > 0 ? Math.min(plan.count(),minute/plan.interval) : 0;
        clock.setText(minute + " / " + plan.duration + " min");
        progress.setProgress(minute);
        hint.setText(done ? "Simulatie afgerond" : due > taken ? "Voorbeeldmelding · 30 g op minuut " + due*plan.interval
            : due < plan.count() ? "Volgend voorbeeld op minuut " + (due+1)*plan.interval : "Geen volgende melding");
        toggle.setText(done ? "Opnieuw simuleren" : running ? "Pauzeer" : minute > 0 ? "Hervat" : "Start simulatie");
        amount.setText("Gesimuleerde inname · " + taken*30 + " g");
        log.setVisibility(!done && due > taken ? View.VISIBLE : View.GONE);
    }
}
