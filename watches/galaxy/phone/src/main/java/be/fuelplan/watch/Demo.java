package be.fuelplan.watch;

import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** No alarm, notification, logbook or persistence. One minute per second on this screen only. */
final class Demo {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final PhonePlan plan;
    private final TextView clock, hint, amount;
    private final Button toggle, log, water, jump, skip, finish;
    private final ProgressBar progress;
    private int minute, taken, drinks;
    private boolean running, foodPending, drinkPending;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!running) return;
            seek(minute+1);
            if (running) handler.postDelayed(this, 1000);
        }
    };
    Demo(LinearLayout parent, PhonePlan plan) {
        this.plan = plan;
        LinearLayout c = Kit.card(parent);
        Kit.kicker(c, "SIMULATIE    /    60×", Kit.WARN);
        Kit.text(c, plan.sport() + " · " + plan.duration + " min", 26, Kit.INK);
        Kit.text(c, "1 seconde telt voor 1 minuut. Bij elk seintje stopt de klok even. Je horloge en historiek blijven ongewijzigd.", 15, Kit.MUTED);
        clock = Kit.text(c, "", 28, Kit.WARN);
        progress = new ProgressBar(c.getContext(), null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(plan.duration);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Kit.WARN));
        c.addView(progress,-1,-2);
        hint = Kit.text(c,"",16,Kit.INK);
        hint.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        amount = Kit.text(c,"",14,Kit.MUTED);
        log = Kit.button(c, "Simuleer 30 g", true, v -> {
            if (!foodPending) return;
            taken++;
            foodPending = false;
            paint();
        });
        water = Kit.button(c, plan.ml == 0 ? "Simuleer drinken" : "Simuleer " + plan.ml + " ml", true, v -> {
            if (!drinkPending) return;
            drinks++;
            drinkPending = false;
            paint();
        });
        skip = Kit.button(c, "Overslaan", false, v -> {
            foodPending = drinkPending = false;
            paint();
        });
        toggle = Kit.button(c, "Start simulatie", true, v -> {
            if (running) { pause(); return; }
            if (minute == plan.duration) reset();
            running = true;
            handler.postDelayed(tick, 1000);
            paint();
        });
        jump = Kit.button(c,"Naar volgende testmelding",false,v -> {
            pause();
            seek(next());
        });
        finish = Kit.button(c,"Naar de finish",false,v -> {
            pause();
            seek(plan.duration);
        });
        Kit.button(c,"Opnieuw beginnen",false,v -> reset());
        paint();
    }
    void pause() { running = false; handler.removeCallbacks(tick); paint(); }
    private void reset() {
        minute = taken = drinks = 0;
        foodPending = drinkPending = false;
        pause();
    }
    private int next() {
        int f = plan.interval > 0 ? (minute / plan.interval + 1) * plan.interval : plan.duration;
        int w = plan.drink > 0 ? (minute / plan.drink + 1) * plan.drink : plan.duration;
        return Math.min(plan.duration, Math.min(f,w));
    }
    private void seek(int target) {
        minute = Math.min(plan.duration,target);
        foodPending = minute < plan.duration && plan.interval > 0 && minute % plan.interval == 0;
        drinkPending = minute < plan.duration && plan.drink > 0 && minute % plan.drink == 0;
        if (minute == plan.duration || foodPending || drinkPending) running = false;
        paint();
    }
    private void paint() {
        boolean done = minute >= plan.duration;
        boolean pending = foodPending || drinkPending;
        String cue = (foodPending ? "30 g" : "") + (foodPending && drinkPending ? " + " : "")
                + (drinkPending ? (plan.ml == 0 ? "Dorst?" : plan.ml + " ml bij dorst") : "");
        clock.setText(minute + " / " + plan.duration + " min");
        progress.setProgress(minute);
        hint.setText(done ? "Simulatie afgerond" : pending ? "Testmelding · " + cue + " op minuut " + minute
            : next() < plan.duration ? "Volgend voorbeeld op minuut " + next()
            : plan.total() == 0 ? "Je plan bevat geen seintjes. Pas je plan aan op Home." : "Geen volgende melding");
        toggle.setText(done ? "Opnieuw simuleren" : running ? "Pauzeer" : minute > 0 ? "Hervat" : "Start simulatie");
        amount.setText("Gesimuleerde inname · " + taken*30 + " g" + (plan.drinks()==0 ? "" : " · " +
            (plan.ml == 0 ? drinks + " keer gedronken" : (drinks*plan.ml) + " ml")));
        toggle.setVisibility(pending ? View.GONE : View.VISIBLE);
        log.setVisibility(foodPending ? View.VISIBLE : View.GONE);
        water.setVisibility(drinkPending ? View.VISIBLE : View.GONE);
        skip.setVisibility(pending ? View.VISIBLE : View.GONE);
        jump.setVisibility(!pending && next() < plan.duration ? View.VISIBLE : View.GONE);
        finish.setVisibility(!done ? View.VISIBLE : View.GONE);
    }
}
