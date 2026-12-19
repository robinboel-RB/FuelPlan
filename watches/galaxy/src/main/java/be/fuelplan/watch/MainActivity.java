package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import java.nio.charset.StandardCharsets;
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
    private Button toggle, skip, less, more, food, water, dismiss;
    private TextView totals;
    private int shownMinute;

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
        if (request == 1 && plan.idle()) choose(Plan.LOCAL);
    }

    private String modeLabel() {
        if (plan.mode == Plan.OFF) return "Seintjes uit";
        if (plan.mode == Plan.VISIBLE) return "Enkel op voorgrond";
        return Reminder.exact(this) ? "Lokale alarmen aan" : "Achtergrond · kan te laat komen";
    }

    private void requestTiming() {
        if (Build.VERSION.SDK_INT < 31) return;
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            Toast.makeText(this, "Open Instellingen en controleer Alarmen en herinneringen.", Toast.LENGTH_LONG).show();
        }
    }

    private String details() {
        String food = plan.mode != Plan.OFF && plan.interval > 0 && plan.duration > 75 &&
            plan.interval < plan.duration ? " · 30 g/" + plan.interval + " min" : "";
        String water = plan.mode != Plan.OFF && plan.drink > 0 && plan.drink < plan.duration ?
            " · " + (plan.ml > 0 ? plan.ml + " ml" : "dorst") + "/" + plan.drink + " min" : "";
        return plan.duration + " min" + food + water;
    }

    private String intake() {
        return plan.grams + " g · " + (plan.ml > 0 ? (plan.ml * plan.drinks) + " ml" : plan.drinks + "× gedronken");
    }

    private void confirm(int kind) {
        if (plan.confirm(SystemClock.elapsedRealtime(), shownMinute, kind)) {
            save();
            Toast.makeText(this, "Genoteerd", Toast.LENGTH_SHORT).show();
        }
        update();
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
        interval.setText(plan.mode == Plan.OFF || plan.interval == 0 || plan.duration <= 75 ? "Eten uit" : "30 g om de " + plan.interval + " min");
        less.setEnabled(plan.mode != Plan.OFF && plan.interval > 30);
        more.setEnabled(plan.mode != Plan.OFF && plan.duration > 75 && plan.interval < 120);
        status.setText(modeLabel() + (plan.mode != Plan.OFF && plan.next(0) < 0 ? " · geen momenten" : ""));
        save();
    }

    private final Transfer.Window transfer = new Transfer.Window();
    private MessageClient.RpcService receiver;
    private final Runnable expire = () -> closeTransfer("Overdracht verlopen.");

    private boolean canReceive() {
        return resumed && plan.idle();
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
            if (pending.interval != 0 || pending.drink != 0) label("18+ · enkel voorgrond. Zet telefoonseintjes uit.", 14);
            button("Overnemen", () -> {
                Transfer selected = transfer.accept(SystemClock.elapsedRealtime(), canReceive());
                if (selected == null) {
                    closeTransfer("Geen geldig plan meer.");
                    return;
                }
                plan.reset();
                plan.duration = selected.duration;
                plan.drink = selected.drink;
                plan.ml = selected.ml;
                plan.interval = selected.interval;
                if (selected.interval != 0 || selected.drink != 0) {
                    plan.mode = Plan.VISIBLE;
                }
                save();
                closeTransfer("Plan klaar. Start zelf.");
            });
        }
        button("Annuleren", () -> closeTransfer(null));
    }

    private void exchange(boolean share) {
        if (receiver != null || !resumed || (share ? plan.report() == null : !canReceive())) return;
        transfer.open(SystemClock.elapsedRealtime());
        if (share) {
            column.removeAllViews();
            scroll.scrollTo(0, 0);
            scroll.setKeepScreenOn(true);
            label("Deel resultaat", 17);
            label("Tik binnen 60 s op ‘Haal resultaat op’ op je telefoon.", 14);
            button("Annuleren", () -> closeTransfer(null));
            handler.postDelayed(expire, Transfer.WINDOW_MS);
        } else showTransfer();
        // Bind callbacks to this window, even if a previous removal is still in flight.
        MessageClient.RpcService service = new MessageClient.RpcService() {
            @Override public com.google.android.gms.tasks.Task<byte[]> onRequest(
                    String node, String path, byte[] data) {
                TaskCompletionSource<byte[]> reply = new TaskCompletionSource<>();
                handler.post(() -> {
                    if (share) {
                        String result = receiver == this && resumed && Transfer.REPORT.equals(path) &&
                            data != null && data.length == 1 && data[0] == 1 &&
                            transfer.openAt(SystemClock.elapsedRealtime()) ? plan.report() : null;
                        reply.setResult(result == null ? new byte[] { Transfer.UNAVAILABLE } :
                            result.getBytes(StandardCharsets.US_ASCII));
                        if (result != null) handler.post(() -> {
                            if (receiver == this) closeTransfer("Kijk op je telefoon.");
                        });
                        return;
                    }
                    boolean received = receiver == this && transfer.offer(path, data,
                        System.currentTimeMillis(), SystemClock.elapsedRealtime(), canReceive());
                    if (received) showTransfer();
                    reply.setResult(new byte[] { received ? Transfer.RECEIVED : Transfer.UNAVAILABLE });
                });
                return reply.getTask();
            }
        };
        receiver = service;
        Wearable.getMessageClient(this).addRpcService(service, share ? Transfer.REPORT : Transfer.PATH)
            .addOnFailureListener(error -> {
                if (receiver == service) closeTransfer("Controleer Google Play-services of stel manueel in.");
            });
    }

    private void render() {
        handler.removeCallbacks(tick);
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        if (plan.idle()) {
            summary = label("", 15);
            status = label("", 13);
            button("Start", () -> {
                plan.start(SystemClock.elapsedRealtime());
                save();
                render();
            });
            button("Van telefoon", () -> exchange(false));
            label("Jonger dan 18? Kies enkel de timer.", 13);
            button("Seintjes uit", () -> choose(Plan.OFF));
            label("18+ · eigen plan", 13);
            button("Voorgrond", () -> choose(Plan.VISIBLE));
            label("Lokale meldingen kunnen te laat komen of wegvallen.", 13);
            button("Ook achtergrond", this::requestLocal);
            if (!Reminder.exact(this)) button("Exacte alarmen toestaan", this::requestTiming);
            duration = label("", 16);
            button("Duur +15 min", () -> { plan.duration = Math.min(720, plan.duration + 15); settings(); });
            button("Duur −15 min", () -> { plan.duration = Math.max(15, plan.duration - 15); settings(); });
            interval = label("", 16);
            more = button("Interval +5 min", () -> { plan.interval = Math.max(30, Math.min(120, plan.interval + 5)); settings(); });
            less = button("Interval −5 min", () -> { plan.interval = Math.max(30, plan.interval - 5); settings(); });
            button("Eten uit", () -> { plan.interval = 0; settings(); });
            button("Dorst om de 30 min", () -> { plan.drink = 30; plan.ml = 0; settings(); });
            button("Drinken uit", () -> { plan.drink = plan.ml = 0; settings(); });
            label("Geen live sync. Tot en met 75 min geen eetmeldingen.", 13);
            settings();
            return;
        }
        clock = label("", 23);
        clock.setTextColor(Color.rgb(126, 238, 193));
        status = label("", 15);
        food = button("30 g genomen", () -> confirm(Plan.FOOD));
        water = button(plan.ml > 0 ? plan.ml + " ml op" : "Gedronken", () -> confirm(Plan.WATER));
        dismiss = button("Overslaan", () -> {
            if (shownMinute == plan.seen) { plan.pending = 0; save(); update(); }
        });
        toggle = button(plan.running() ? "Pauze" : "Hervat", () -> {
            long now = SystemClock.elapsedRealtime();
            if (plan.running()) plan.pause(now);
            else plan.start(now);
            save();
            render();
        });
        totals = label(intake(), 15);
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
        if (!plan.finished && plan.mode != Plan.OFF && plan.saved < plan.end()) {
            button("Seintjes uit", () -> {
                plan.mode = Plan.OFF;
                plan.pending = 0;
                Reminder.cancel(this);
                save();
                render();
            });
        }
        if (!plan.running()) {
            if (plan.report() != null) button("Deel resultaat", () -> exchange(true));
            else if (!plan.finished && plan.saved >= 1000) button("Afronden", () ->
                new AlertDialog.Builder(this).setTitle("Training afronden?")
                    .setMessage("Je kan hierna je resultaat delen.")
                    .setNegativeButton("Terug", null)
                    .setPositiveButton("Afronden", (dialog, which) -> {
                        plan.finished = true;
                        save();
                        render();
                    }).show());
            button("Reset", () -> new AlertDialog.Builder(this)
                .setTitle("Training wissen?")
                .setMessage("Deel je resultaat eerst als je het wil bewaren.")
                .setNegativeButton("Terug", null)
                .setPositiveButton("Wissen", (dialog, which) -> {
                    plan.reset();
                    save();
                    render();
                }).show());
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
        int pending = plan.open(elapsed);
        shownMinute = plan.seen;
        food.setVisibility((pending & Plan.FOOD) == 0 ? View.GONE : View.VISIBLE);
        water.setVisibility((pending & Plan.WATER) == 0 ? View.GONE : View.VISIBLE);
        dismiss.setVisibility(pending == 0 ? View.GONE : View.VISIBLE);
        totals.setText(intake());
        if (plan.finished || elapsed == plan.end()) {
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
        } else if (pending != 0) {
            status.setText(plan.label(pending));
        } else {
            long next = plan.next(elapsed);
            status.setText(next < 0 ? "Geen seintjes meer" : plan.label(plan.kinds((int) (next / Plan.MIN))) + " over " + time(next - elapsed + 999));
        }
        if (skip != null) {
            boolean available = plan.next(elapsed) >= 0
                && plan.seen <= elapsed / Plan.MIN && pending == 0;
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
                    scroll.scrollTo(0, 0);
                    status.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                    status.announceForAccessibility(plan.label(plan.pending));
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
