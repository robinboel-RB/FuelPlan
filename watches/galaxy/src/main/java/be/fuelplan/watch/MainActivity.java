package be.fuelplan.watch;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

public final class MainActivity extends Activity {
    private final Plan plan = new Plan();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private ScrollView scroll;
    private LinearLayout column;
    private TextView clock, status, duration, interval, summary;
    private Button toggle;
    private int boot;
    private long messageUntil;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("timer", MODE_PRIVATE);
        boot = Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        plan.duration = prefs.getInt("duration", 120);
        plan.interval = prefs.getInt("interval", 60);
        plan.saved = prefs.getLong("saved", 0);
        plan.seen = prefs.getInt("seen", 0);
        if (boot >= 0 && prefs.getInt("boot", -1) == boot) {
            plan.started = prefs.getLong("started", -1);
        } else if (prefs.getLong("started", -1) >= 0) {
            Toast.makeText(this, "Herstart. Controleer de bewaarde tijd.", Toast.LENGTH_LONG).show();
        }

        scroll = new ScrollView(this);
        column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        int width = getResources().getDisplayMetrics().widthPixels;
        column.setPadding(width / 8, width / 6, width / 8, width / 5);
        scroll.addView(column);
        setContentView(scroll);
        render();
    }

    private void save() {
        prefs.edit().putInt("duration", plan.duration).putInt("interval", plan.interval)
            .putLong("saved", plan.saved).putLong("started", plan.started)
            .putInt("seen", plan.seen).putInt("boot", boot).apply();
    }

    private TextView label(String value, int size) {
        TextView text = new TextView(this);
        text.setGravity(Gravity.CENTER);
        text.setTextColor(Color.WHITE);
        text.setTextSize(size);
        text.setText(value);
        column.addView(text, -1, -2);
        return text;
    }

    private Button button(String value, Runnable action) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(value);
        button.setMinHeight((int) (48 * getResources().getDisplayMetrics().density));
        button.setOnClickListener(v -> action.run());
        column.addView(button, -1, -2);
        return button;
    }

    private void settings() {
        summary.setText(plan.duration + " min · 30 g/" + plan.interval + " min");
        duration.setText("Duur " + plan.duration + " min");
        interval.setText("30 g om de " + plan.interval + " min");
        status.setText(plan.next(0) < 0 ? "Geen seintjes" : "Enkel op voorgrond");
        save();
    }

    private void render() {
        handler.removeCallbacks(tick);
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        if (!plan.running() && plan.saved == 0) {
            summary = label("", 15);
            status = label("", 13);
            button("Start", () -> {
                plan.start(SystemClock.elapsedRealtime());
                save();
                render();
            });
            duration = label("", 16);
            button("Duur +15 min", () -> { plan.duration = Math.min(720, plan.duration + 15); settings(); });
            button("Duur −15 min", () -> { plan.duration = Math.max(15, plan.duration - 15); settings(); });
            interval = label("", 16);
            button("Interval +5 min", () -> { plan.interval = Math.min(120, plan.interval + 5); settings(); });
            button("Interval −5 min", () -> { plan.interval = Math.max(30, plan.interval - 5); settings(); });
            label("Neem je eigen plan over. Geen sync. Tot en met 75 min geen seintjes.", 13);
            settings();
            return;
        }
        clock = label("", 23);
        clock.setTextColor(Color.rgb(126, 238, 193));
        status = label("", 15);
        toggle = button(plan.running() ? "Pauze" : "Hervat", () -> {
            long now = SystemClock.elapsedRealtime();
            if (plan.running()) plan.pause(now);
            else plan.start(now);
            save();
            render();
        });
        label(plan.duration + " min · 30 g om de " + plan.interval + " min", 13);
        if (!plan.running()) {
            button("Reset", () -> {
                plan.reset();
                messageUntil = 0;
                save();
                render();
            });
        }
        update();
        if (plan.running() && hasWindowFocus()) handler.post(tick);
    }

    private static String time(long millis) {
        long seconds = millis / 1000;
        return String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }

    private void update() {
        long elapsed = plan.elapsed(SystemClock.elapsedRealtime());
        if (elapsed == plan.end()) {
            if (plan.running()) {
                plan.pause(SystemClock.elapsedRealtime());
                save();
                render();
                return;
            }
            toggle.setVisibility(View.GONE);
            status.setText("Training klaar");
        } else if (!plan.running()) {
            status.setText("Gepauzeerd");
        } else if (elapsed < messageUntil) {
            status.setText("Plancheck · 30 g?");
        } else {
            long next = plan.next(elapsed);
            status.setText(next < 0 ? "Geen seintjes meer" : "30 g over " + time(next - elapsed + 999));
        }
        clock.setText(time(elapsed));
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (plan.running()) {
                long elapsed = plan.elapsed(SystemClock.elapsedRealtime());
                int previous = plan.seen;
                if (plan.prompt(elapsed)) {
                    messageUntil = elapsed + 15_000;
                    scroll.scrollTo(0, 0);
                    status.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                    status.announceForAccessibility("Plancheck. 30 gram koolhydraten?");
                }
                if (previous != plan.seen) save();
                update();
            }
            if (plan.running()) handler.postDelayed(this, 1000);
        }
    };

    @Override protected void onResume() {
        super.onResume();
        handler.removeCallbacks(tick);
        if (plan.running()) handler.post(tick);
    }

    @Override protected void onPause() {
        handler.removeCallbacks(tick);
        if (plan.running()) {
            long now = SystemClock.elapsedRealtime();
            plan.saved = plan.elapsed(now);
            plan.started = now;
        }
        save();
        super.onPause();
    }
}
