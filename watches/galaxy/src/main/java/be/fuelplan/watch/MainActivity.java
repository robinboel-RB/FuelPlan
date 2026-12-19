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
    private Plan plan = new Plan();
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
        if (mode != Plan.LOCAL && AutoStart.sport(this) != null)
            AutoStart.disable(getApplicationContext(), "Autostart uit. Vereist achtergrondmeldingen.");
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
        if ((request == 2 || request == 3) && pendingSport != null && plan.idle()) {
            if (result.length > 0 && result[0] == PackageManager.PERMISSION_GRANTED) {
                authorize(pendingSport);
            } else {
                pendingSport = null;
                Toast.makeText(this, AutoStart.LOST, Toast.LENGTH_LONG).show();
                render();
            }
        }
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

    private String details() { return describe(plan); }

    private static String describe(Plan plan) {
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

    private String pendingSport;
    private String selectedReport;

    private void showAutoStart() {
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        label("Autostart", 19);
        if (AutoStart.sport(this) != null) {
            label(AutoStart.sport(this) + " · " + details(), 15);
            label("Start de sport op je horloge. Wacht op ‘FuelPlan gestart’. Pauzeer en hervat apart in FuelPlan.", 14);
            button("Autostart uitzetten", this::disableAuto);
        } else {
            label("Volg mijn volgende trainingen op dit horloge.", 14);
            button("Lopen", () -> reviewAuto(AutoStart.RUN));
            button("Fietsen", () -> reviewAuto(AutoStart.BIKE));
        }
        button("Terug", this::render);
    }

    private void reviewAuto(String sport) {
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        label(sport, 18);
        Plan proposal = AutoStart.fresh(plan);
        proposal.mode = Plan.LOCAL;
        if (proposal.next(0) < 0) {
            label("Er zijn geen seintjes. Pas je duur of intervallen aan.", 15);
        } else {
            label(describe(proposal), 15);
            label("Start bij elke gemelde training van deze sport. Zet telefoonseintjes uit.", 14);
            label("Geef toegang tot activiteit en meldingen. We lezen enkel sport en status.", 13);
            button("18+ · Inschakelen", () -> authorize(sport));
            label("Geen startmelding? Je sportapp deelt de training mogelijk niet. Start FuelPlan dan zelf.", 13);
            label("Pauzeer en hervat ook in FuelPlan. De laatste 10 afgeronde resultaten blijven op je horloge.", 13);
        }
        button("Terug", this::showAutoStart);
    }

    private void authorize(String sport) {
        if (!plan.idle()) return;
        pendingSport = sport;
        if (checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.ACTIVITY_RECOGNITION }, 2);
        } else if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 3);
        } else {
            pendingSport = null;
            AutoStart.register(getApplicationContext(), sport, false, () -> {});
            render();
        }
    }

    private void disableAuto() {
        AutoStart.disable(getApplicationContext(), "Autostart uit");
        Reminder.restore(this, plan);
        render();
    }

    private void refreshFromService() {
        if (!resumed) return;
        stopReceiving();
        Reminder.cancel(this);
        Reminder.restore(this, plan);
        render();
    }

    private void previous() {
        column.removeAllViews();
        scroll.scrollTo(0, 0);
        label("Vorige trainingen", 17);
        label("Kies een resultaat om te delen.", 14);
        java.text.SimpleDateFormat format = new java.text.SimpleDateFormat("dd/MM HH:mm", Locale.ROOT);
        for (String report : AutoStart.history(this)) {
            String[] parts = report.split(":");
            if (parts.length != 9) continue;
            try {
                String time = format.format(new java.util.Date(Long.parseLong(parts[1])));
                button(time + " · " + Long.parseLong(parts[2]) / 60 + " min", () -> {
                    selectedReport = report;
                    exchange(true);
                });
            } catch (NumberFormatException ignored) { /* Skip unreadable local summaries. */ }
        }
        button("Historiek wissen", () -> new AlertDialog.Builder(this)
            .setTitle("Vorige trainingen wissen?")
            .setMessage("De huidige timer blijft bewaard.")
            .setNegativeButton("Terug", null)
            .setPositiveButton("Wissen", (dialog, which) -> {
                AutoStart.clearHistory(this);
                render();
            }).show());
        button("Terug", this::render);
    }

    private void showCode() {
        PlanCode.prompt(this, selected -> {
            if (selected == null || !canReceive()) return;
            long time = SystemClock.elapsedRealtime();
            long utc = System.currentTimeMillis();
            transfer.open(time);
            if (transfer.offer(Transfer.PATH, selected.encode(utc), utc, time, true)) showTransfer();
            else closeTransfer("Ongeldige plancode.");
        });
    }

    private void settings() {
        if (AutoStart.sport(this) != null && plan.next(0) < 0)
            AutoStart.disable(getApplicationContext(), "Autostart uit. Geen seintjes meer.");
        summary.setText(details());
        duration.setText("Duur " + plan.duration + " min");
        interval.setText(plan.mode == Plan.OFF || plan.interval == 0 || plan.duration <= 75 ? "Eten uit" : "30 g om de " + plan.interval + " min");
        less.setEnabled(plan.mode != Plan.OFF && plan.interval > 30);
        more.setEnabled(plan.mode != Plan.OFF && plan.duration > 75 && plan.interval < 120);
        String auto = AutoStart.sport(this) == null ? AutoStart.note(this) : "Autostart · " + AutoStart.sport(this);
        status.setText((auto.isEmpty() ? "" : auto + "\n") + modeLabel() + (plan.mode != Plan.OFF && plan.next(0) < 0 ? " · geen momenten" : ""));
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
        selectedReport = null;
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
            label(receiver == null ? "Plancode" : "Van telefoon", 15);
            label(pending.summary(), 17);
            if (pending.interval != 0 || pending.drink != 0) label("18+ · enkel voorgrond. Zet telefoonseintjes uit.", 14);
            button("Overnemen", () -> {
                Transfer selected = transfer.accept(SystemClock.elapsedRealtime(), canReceive());
                if (selected == null) {
                    closeTransfer("Geen geldig plan meer.");
                    return;
                }
                if (AutoStart.sport(this) != null) AutoStart.disable(getApplicationContext(), "Nieuw plan. Kies Autostart opnieuw.");
                plan.reset();
                plan.duration = selected.duration;
                plan.drink = selected.drink;
                plan.ml = selected.ml;
                plan.interval = selected.interval;
                if (selected.interval != 0 || selected.drink != 0) {
                    plan.mode = Plan.VISIBLE;
                }
                save();
                closeTransfer("Plan klaar. Kies Autostart of Start.");
            });
        }
        button("Annuleren", () -> closeTransfer(null));
    }

    private void exchange(boolean share) {
        final String report = selectedReport != null ? selectedReport : plan.report();
        if (receiver != null || !resumed || (share ? report == null : !canReceive())) return;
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
                            transfer.openAt(SystemClock.elapsedRealtime()) ? report : null;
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
            if (AutoStart.registering()) {
                label("Autostart instellen…", 16);
                label("Wacht even op Health Services.", 14);
                button("Annuleren", this::disableAuto);
                return;
            }
            summary = label("", 15);
            status = label("", 13);
            button("Start", () -> {
                plan.start(SystemClock.elapsedRealtime());
                save();
                render();
            });
            button("Autostart", this::showAutoStart);
            button("Plancode", this::showCode);
            button("Van telefoon", () -> exchange(false));
            if (!AutoStart.history(this).isEmpty()) button("Vorige trainingen", this::previous);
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
        if (plan.automatic) label(plan.finished ? "Sessie via Autostart" : "FuelPlan gestart · " + AutoStart.sport(this), 14);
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
                if (AutoStart.sport(this) != null) {
                    // This control mutes reminders but keeps the timer running manually.
                    plan.automatic = false;
                    save();
                    AutoStart.disable(getApplicationContext(), "Autostart uit");
                }
                plan.mode = Plan.OFF;
                plan.pending = 0;
                Reminder.cancel(this);
                save();
                render();
            });
        }
        if (AutoStart.sport(this) != null) {
            if (plan.automatic && !plan.finished)
                label("Autostart uitzetten stopt ook je FuelPlan-timer.", 13);
            button("Autostart uitzetten", this::disableAuto);
        }
        if (!plan.running()) {
            if (plan.finished && AutoStart.sport(this) != null) {
                label("Klaar voor de volgende training.", 14);
                button("Naar mijn plan", () -> {
                    AutoStart.archive(this, plan);
                    plan = AutoStart.fresh(plan);
                    save();
                    render();
                });
            }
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
            if (!AutoStart.history(this).isEmpty()) button("Vorige trainingen", this::previous);
            button("Reset", () -> new AlertDialog.Builder(this)
                .setTitle("Training wissen?")
                .setMessage("Deel je resultaat eerst als je het wil bewaren.")
                .setNegativeButton("Terug", null)
                .setPositiveButton("Wissen", (dialog, which) -> {
                    if (AutoStart.sport(this) != null) AutoStart.disable(getApplicationContext(), "Autostart uit");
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
        AutoStart.observe(this::refreshFromService);
        if (AutoStart.sport(this) != null && !AutoStart.permitted(this)) AutoStart.lost(this);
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
        AutoStart.observe(null);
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
