package be.fuelplan.watch;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.gms.tasks.TaskCompletionSource;
import com.google.android.gms.wearable.MessageClient;
import com.google.android.gms.wearable.Wearable;

import java.util.Locale;

public final class MainActivity extends Activity {
    private final Plan plan = new Plan();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean resumed;
    private ScrollView scroll;
    private LinearLayout column;
    private TextView clock, status, duration, interval, summary;
    private Button toggle, skip, less, more;

    private long messageUntil;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Reminder.restore(this, plan)) {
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
        Reminder.save(this, plan);
    }

    private void choose(int mode) {
        if (mode == Plan.LOCAL && !Reminder.allowed(this)) {
            mode = Plan.VISIBLE;
            Toast.makeText(this, "Meldingen niet beschikbaar. Enkel op de voorgrond.",
                Toast.LENGTH_LONG).show();
        }
        plan.mode = mode;
        settings();
        scroll.scrollTo(0, 0);
    }

    private void requestLocal() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        } else {
            choose(Plan.LOCAL);
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] result) {
        super.onRequestPermissionsResult(request, permissions, result);
        if (request == 1 && !plan.running() && plan.saved == 0) choose(Plan.LOCAL);
    }

    private String modeLabel() {
        if (plan.mode == Plan.OFF) return "Seintjes uit";
        if (plan.mode == Plan.VISIBLE) return "Enkel op voorgrond";
        return "Ook op achtergrond · timing onzeker";
    }

    private String details() {
        return plan.duration + " min" + (plan.mode == Plan.OFF || plan.next(0) < 0
            ? "" : " · 30 g/" + plan.interval + " min");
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
        summary.setText(details());
        duration.setText("Duur " + plan.duration + " min");
        interval.setText(plan.mode == Plan.OFF ? "Interval uit" : "30 g om de " + plan.interval + " min");
        less.setEnabled(plan.mode != Plan.OFF && plan.interval > 30);
        more.setEnabled(plan.mode != Plan.OFF && plan.interval < 120);
        status.setText(modeLabel() + (plan.mode != Plan.OFF && plan.next(0) < 0 ? " · geen momenten" : ""));
        save();
    }

    private final Transfer.Window transfer = new Transfer.Window();
    private MessageClient.RpcService receiver;
    private final Runnable expire = () -> closeTransfer("Overdracht verlopen.");

    private boolean canReceive() {
        return resumed && !plan.running() && plan.saved == 0;
    }

    private void stopReceiving() {
        transfer.close();
        handler.removeCallbacks(expire);
        scroll.setKeepScreenOn(false);
        if (receiver != null) {
            Wearable.getMessageClient(this).removeRpcService(receiver);
            receiver = null;
        }
    }

    private void closeTransfer(String notice) {
        stopReceiving();
        if (resumed) {
            render();
            if (notice != null) Toast.makeText(this, notice, Toast.LENGTH_LONG).show();
        }
    }

    private void showTransfer() {
        handler.removeCallbacks(expire);
        handler.postDelayed(expire, Transfer.WINDOW_MS);
        scroll.setKeepScreenOn(true);
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        Transfer pending = transfer.preview();
        if (pending == null) {
            label("Van telefoon", 17);
            label("Stuur je plan binnen 60 seconden via de Android-app.", 15);
        } else {
            label("Van telefoon", 15);
            label(pending.summary(), 17);
            if (pending.interval != 0) label("18+ · enkel voorgrond. Zet telefoonseintjes uit.", 14);
            button("Overnemen", () -> {
                Transfer selected = transfer.accept(SystemClock.elapsedRealtime(), canReceive());
                if (selected == null) {
                    closeTransfer("Geen geldig plan meer.");
                    return;
                }
                plan.reset();
                plan.duration = selected.duration;
                if (selected.interval != 0) {
                    plan.interval = selected.interval;
                    plan.mode = Plan.VISIBLE;
                }
                save();
                closeTransfer("Plan klaar. Start zelf.");
            });
        }
        button("Annuleren", () -> closeTransfer(null));
    }

    private void receive() {
        if (!canReceive() || receiver != null) return;
        transfer.open(SystemClock.elapsedRealtime());
        showTransfer();
        // Bind callbacks to this window, even if a previous removal is still in flight.
        MessageClient.RpcService service = new MessageClient.RpcService() {
            @Override public com.google.android.gms.tasks.Task<byte[]> onRequest(
                    String node, String path, byte[] data) {
                TaskCompletionSource<byte[]> reply = new TaskCompletionSource<>();
                handler.post(() -> {
                    boolean received = receiver == this && transfer.offer(path, data,
                        System.currentTimeMillis(), SystemClock.elapsedRealtime(), canReceive());
                    if (received) showTransfer();
                    reply.setResult(new byte[] { received ? Transfer.RECEIVED : Transfer.UNAVAILABLE });
                });
                return reply.getTask();
            }
        };
        receiver = service;
        Wearable.getMessageClient(this).addRpcService(service, Transfer.PATH)
            .addOnFailureListener(error -> {
                if (receiver == service) closeTransfer("Controleer Google Play-services of stel manueel in.");
            });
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
            button("Van telefoon", this::receive);
            label("Jonger dan 18? Kies enkel de timer.", 13);
            button("Seintjes uit", () -> choose(Plan.OFF));
            label("18+ · eigen plan", 13);
            button("Voorgrond", () -> choose(Plan.VISIBLE));
            label("Lokale meldingen kunnen te laat komen of wegvallen.", 13);
            button("Ook achtergrond", this::requestLocal);
            duration = label("", 16);
            button("Duur +15 min", () -> { plan.duration = Math.min(720, plan.duration + 15); settings(); });
            button("Duur −15 min", () -> { plan.duration = Math.max(15, plan.duration - 15); settings(); });
            interval = label("", 16);
            more = button("Interval +5 min", () -> { plan.interval = Math.min(120, plan.interval + 5); settings(); });
            less = button("Interval −5 min", () -> { plan.interval = Math.max(30, plan.interval - 5); settings(); });
            label("Geen live sync. Tot en met 75 min geen seintjes.", 13);
            settings();
            return;
        }
        clock = label("", 23);
        clock.setTextColor(Color.rgb(126, 238, 193));
        status = label("", 15);
        toggle = button(plan.running() ? "Pauze" : "Hervat", () -> {
            long now = SystemClock.elapsedRealtime();
            if (plan.running()) { plan.pause(now); messageUntil = 0; }
            else plan.start(now);
            save();
            render();
        });
        label(modeLabel(), 13);
        label(details(), 13);
        skip = null;
        if (plan.running() && plan.mode != Plan.OFF) {
            skip = button("Volgende overslaan", () -> {
                if (plan.skipNext(SystemClock.elapsedRealtime())) {
                    save();
                    Toast.makeText(this, "Volgend seintje overgeslagen", Toast.LENGTH_SHORT).show();
                    render();
                }
            });
        }
        if (plan.mode != Plan.OFF && plan.saved < plan.end()) {
            button("Seintjes uit", () -> {
                plan.mode = Plan.OFF;
                messageUntil = 0;
                Reminder.cancel(this);
                save();
                render();
            });
        }
        if (!plan.running()) {
            button("Reset", () -> {
                plan.reset();
                messageUntil = 0;
                save();
                render();
            });
        }
        update();
        if (plan.running() && resumed) handler.post(tick);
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
        } else if (plan.mode == Plan.OFF) {
            status.setText("Nog " + time(plan.end() - elapsed + 999));
        } else if (elapsed < messageUntil) {
            status.setText("Plancheck · 30 g?");
        } else {
            long next = plan.next(elapsed);
            status.setText(next < 0 ? "Geen seintjes meer" : "30 g over " + time(next - elapsed + 999));
        }
        if (skip != null) {
            boolean available = plan.next(elapsed) >= 0
                && plan.seen <= elapsed / (plan.interval * Plan.MIN) && elapsed >= messageUntil;
            skip.setVisibility(available ? View.VISIBLE : View.GONE);
        }
        clock.setText(time(elapsed));
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (plan.running()) {
                long elapsed = plan.elapsed(SystemClock.elapsedRealtime());
                int previous = plan.seen;
                if (plan.prompt(elapsed)) {
                    messageUntil = plan.seen * plan.interval * Plan.MIN + 15_000;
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
        resumed = true;
        Reminder.cancel(this);
        Reminder.restore(this, plan);
        if (plan.mode == Plan.LOCAL && !Reminder.allowed(this)) {
            plan.mode = Plan.VISIBLE;
            Toast.makeText(this, "Lokale meldingen uit. Enkel op de voorgrond.", Toast.LENGTH_LONG).show();
            save();
        }
        render();
    }

    @Override protected void onPause() {
        resumed = false;
        stopReceiving();
        handler.removeCallbacks(tick);
        if (plan.running()) {
            long now = SystemClock.elapsedRealtime();
            plan.saved = plan.elapsed(now);
            plan.started = now;
        }
        save();
        Reminder.schedule(this, plan);
        super.onPause();
    }
}
