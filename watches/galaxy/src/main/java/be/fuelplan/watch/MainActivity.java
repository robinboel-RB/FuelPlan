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
import android.graphics.Typeface;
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

import static be.fuelplan.watch.WristUi.*;

public final class MainActivity extends Activity {
    private Plan plan = new Plan();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean resumed;
    private ScrollView scroll;
    private LinearLayout column;
    private Timeline timeline;
    private Runnable back;
    private boolean editing;
    private TextView clock, status, context;
    private int lastAction;
    private Button toggle, skip, food, water, dismiss;
    private TextView totals;
    private int shownMinute;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Reminder.restore(this, plan)) {
            Toast.makeText(this, "Herstart. Controleer de bewaarde tijd.", Toast.LENGTH_LONG).show();
        }

        scroll = new ScrollView(this);
        column = content(scroll);
        setContentView(scroll);
    }

    private void screen(Runnable previous) {
        back = previous;
        editing = false;
        column.removeAllViews();
        scroll.scrollTo(0, 0);
    }

    @Override public void onBackPressed() {
        if (back == null) super.onBackPressed();
        else back.run();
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
        save();
        render();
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
        if (request == 1 && plan.idle() && AutoStart.sport(this) == null) choose(Plan.LOCAL);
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
        return addText(column, value, size, size >= 16 ? INK : MUTED);
    }

    private TextView title(String value) {
        return addText(column, value, 19, INK);
    }

    private TextView caption(String value) {
        TextView text = addText(column, value, 13, LIME);
        text.setTypeface(Typeface.DEFAULT_BOLD);
        return text;
    }

    private Button button(String value, Runnable action) {
        return addButton(column, value, PANEL, action);
    }

    private Button primary(String value, Runnable action) {
        return addButton(column, value, LIME, action);
    }

    private String pendingSport;
    private String selectedReport;

    private void showAutoStart() {
        screen(this::render);
        title("Autostart");
        if (AutoStart.sport(this) != null) {
            caption(AutoStart.sport(this));
            label("Start je training in je sportapp. Wacht op ‘FuelPlan gestart’.", 14);
            primary("Naar mijn plan", this::render);
            label(details(), 14);
            label("Pauzeer en hervat ook in FuelPlan.", 14);
            button("Autostart uitzetten", this::disableAuto);
        } else {
            label("Voor welke sport?", 14);
            primary("Lopen", () -> reviewAuto(AutoStart.RUN));
            button("Fietsen", () -> reviewAuto(AutoStart.BIKE));
            button("Terug", this::render);
        }
    }

    private void reviewAuto(String sport) {
        screen(this::showAutoStart);
        title(sport);
        Plan proposal = AutoStart.fresh(plan);
        proposal.mode = Plan.LOCAL;
        if (proposal.next(0) < 0) {
            label("Geen seintjes. Pas je plan aan.", 15);
            primary("Plan wijzigen", this::settings);
        } else {
            label(describe(proposal), 15);
            label("Bij elke gemelde training.", 14);
            primary("18+ · Inschakelen", () -> authorize(sport));
            label("Geef toegang tot activiteit en meldingen. We lezen enkel sport en status.", 13);
            label("Laat de telefoontimer uit. Controleer bij de start of FuelPlan loopt.", 13);
            label("Pauzeer en hervat ook in FuelPlan. De laatste 10 resultaten blijven op je horloge.", 13);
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
        screen(this::render);
        caption("Historiek");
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

    private void home() {
        String sport = AutoStart.sport(this);
        boolean fresh = plan.mode == Plan.OFF && sport == null;
        if (fresh) {
            caption("FuelPlan");
            title("Kies je plan");
            primary("Van telefoon", () -> exchange(false));
            button("Plancode", this::showCode);
            button("Zelf instellen", this::settings);
            label(plan.duration + " min · stille timer", 14);
            button("Start", this::manual);
            button("Autostart", this::showAutoStart);
        } else {
            if (sport != null) {
                caption("Autostart aan");
                title(sport);
                label("Start je training in je sportapp.", 15);
                button("Autostart", this::showAutoStart);
                label("Geen startmelding? Controleer de timer en start zo nodig zelf.", 13);
            } else {
                caption("Jouw plan");
                title(plan.duration + " min");
                label(modeLabel(), 14);
                if (plan.next(0) >= 0) primary("Autostart", this::showAutoStart);
                else label("Geen seintjes in dit plan.", 14);
            }
            if (plan.next(0) >= 0) {
                long first = plan.next(0) / Plan.MIN;
                label(plan.label(plan.kinds((int)first)) + " na " + first + " min", 14);
            }
            button("Start", this::manual);
            label(details(), 14);
            if (sport != null) label(modeLabel(), 13);
            if (plan.mode == Plan.LOCAL && !Reminder.exact(this))
                button("Exacte alarmen toestaan", this::requestTiming);
            button("Plan wijzigen", this::settings);
            button("Van telefoon", () -> exchange(false));
            button("Plancode", this::showCode);
        }
        if (!AutoStart.history(this).isEmpty()) button("Vorige trainingen", this::previous);
        String note = AutoStart.note(this);
        if (sport == null && !note.isEmpty()) label(note, 13).setTextColor(AMBER);
    }

    private void manual() {
        if (!plan.idle()) return;
        plan.start(SystemClock.elapsedRealtime());
        save();
        render();
    }

    private void settings() {
        if (!plan.idle()) return;
        int position = editing ? scroll.getScrollY() : 0;
        screen(this::render);
        editing = true;
        title("Mijn plan");
        primary("Klaar", () -> {
            if (plan.mode == Plan.OFF) modes();
            else render();
        });
        caption("Trainingsduur");
        stepper(plan.duration + " min", plan.duration > 15, plan.duration < 720,
            () -> plan.duration = Math.max(15, plan.duration - 15),
            () -> plan.duration = Math.min(720, plan.duration + 15), "15 minuten");
        caption("Eten");
        if (plan.duration > 75) {
            label(plan.interval == 0 ? "Uit" : "30 g om de", 14);
            stepper(plan.interval == 0 ? "Uit" : plan.interval + " min", plan.interval > 30, plan.interval < 120,
                () -> plan.interval = Math.max(30, plan.interval - 5),
                () -> plan.interval = Math.max(30, Math.min(120, plan.interval + 5)), "5 minuten");
            if (plan.interval != 0) button("Eten uit", () -> edit(() -> plan.interval = 0));
        } else label("Uit tot en met 75 min.", 14);
        caption("Drinken");
        if (plan.drink > 0) {
            label(plan.ml > 0 ? plan.ml + " ml bij dorst" : "Dorstcheck", 14);
            label(plan.drink < plan.duration ? "Om de " + plan.drink + " min" : "Pas na afloop", 14);
        }
        button("Drinkritme", this::drinks);
        caption("Meldingen");
        label(modeLabel(), 14);
        button("Seintjes kiezen", this::modes);
        button("Terug", this::render);
        if (position > 0) scroll.post(() -> { if (editing) scroll.scrollTo(0, position); });
    }

    private void modes() {
        screen(this::settings);
        title("Meldingen");
        label("Onder 18? Kies de stille timer.", 14);
        button("Stille timer", () -> choose(Plan.OFF));
        caption("Vanaf 18 jaar");
        primary("Ook achtergrond", this::requestLocal);
        button("Voorgrond", () -> choose(Plan.VISIBLE));
        if (!Reminder.exact(this)) button("Exacte alarmen toestaan", this::requestTiming);
        label("Meldingen kunnen te laat komen.", 13);
        button("Terug", this::settings);
    }

    private void stepper(String value, boolean minus, boolean plus, Runnable decrease, Runnable increase,
                         String amount) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        column.addView(row, -1, -2);
        Button less = addButton(row, "−", PANEL, () -> edit(decrease));
        TextView duration = addText(row, value, 14, INK);
        Button more = addButton(row, "+", PANEL, () -> edit(increase));
        int size = dp(this, 48);
        less.setLayoutParams(new LinearLayout.LayoutParams(size, size));
        more.setLayoutParams(new LinearLayout.LayoutParams(size, size));
        duration.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        less.setContentDescription(amount + " minder");
        more.setContentDescription(amount + " meer");
        less.setEnabled(minus);
        less.setAlpha(minus ? 1f : .45f);
        more.setEnabled(plus);
        more.setAlpha(plus ? 1f : .45f);
    }

    private void drinks() {
        screen(this::settings);
        title("Dorstcheck");
        label("Kies je ritme", 14);
        for (int minutes : new int[]{15,20,30,60}) {
            if (minutes >= plan.duration) continue;
            button("Om de " + minutes + " min", () -> edit(() -> {
                plan.drink = minutes;
                plan.ml = 0;
            }));
        }
        if (plan.duration <= 15) label("Verleng eerst je training.", 14);
        button("Drinken uit", () -> edit(() -> plan.drink = plan.ml = 0));
        button("Terug", this::settings);
    }

    private void edit(Runnable apply) {
        if (!plan.idle()) return;
        apply.run();
        if (AutoStart.sport(this) != null && plan.next(0) < 0)
            AutoStart.disable(getApplicationContext(), "Autostart uit. Geen seintjes meer.");
        save();
        settings();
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
        screen(() -> closeTransfer(null));
        Transfer pending = transfer.preview();
        if (pending == null) {
            title("Van telefoon");
            label("Stuur je plan binnen 60 seconden via de Android-app.", 15);
        } else {
            caption(receiver == null ? "Plancode" : "Van telefoon");
            label(pending.summary(), 17);
            if (pending.interval != 0 || pending.drink != 0) label("18+ · eerst enkel op het scherm", 13);
            primary("Overnemen", () -> {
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
                closeTransfer(null);
            });
        }
        button("Annuleren", () -> closeTransfer(null));
    }

    private void exchange(boolean share) {
        final String report = selectedReport != null ? selectedReport : plan.report();
        if (receiver != null || !resumed || (share ? report == null : !canReceive())) return;
        transfer.open(SystemClock.elapsedRealtime());
        if (share) {
            screen(() -> closeTransfer(null));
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
        screen(null);
        if (plan.idle()) {
            if (AutoStart.registering()) {
                label("Autostart instellen…", 16);
                label("Wacht even op Health Services.", 14);
                button("Annuleren", this::disableAuto);
                return;
            }
            home();
            return;
        }
        lastAction = 0;
        context = caption("");
        clock = title("");
        clock.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        clock.setFontFeatureSettings("tnum");
        status = label("", compact(this) ? 13 : 14);
        timeline = new Timeline(this, plan);
        column.addView(timeline, -1, dp(this, compact(this) ? 21 : 24));
        food = primary("30 g genomen", () -> confirm(Plan.FOOD));
        water = addButton(column, plan.ml > 0 ? plan.ml + " ml op" : "Gedronken", SKY,
            () -> confirm(Plan.WATER));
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
        if (!plan.running()) style(toggle, LIME);
        totals = label(intake(), 15);
        if (plan.finished && plan.report() != null) primary("Deel resultaat", () -> exchange(true));
        if (plan.automatic) label(plan.finished ? "Sessie via Autostart" : "FuelPlan gestart · " + AutoStart.sport(this), 14);
        if (!plan.running() && !plan.finished && plan.saved >= 1000)
            button("Afronden", this::finishTraining);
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

    private void finishTraining() {
        new AlertDialog.Builder(this).setTitle("Training afronden?")
            .setMessage("Je kan hierna je resultaat delen.")
            .setNegativeButton("Terug", null)
            .setPositiveButton("Afronden", (dialog, which) -> {
                if (plan.idle() || plan.running() || plan.finished) return;
                plan.finished = true;
                save();
                if (plan.automatic) AutoStart.archive(this, plan);
                render();
            }).show();
    }

    private static String time(long millis) {
        long seconds = millis / 1000;
        return seconds < 3600 ? String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
            : String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }

    private void update() {
        long elapsed = plan.elapsed(SystemClock.elapsedRealtime());
        int pending = plan.open(elapsed);
        shownMinute = plan.seen;
        food.setVisibility((pending & Plan.FOOD) == 0 ? View.GONE : View.VISIBLE);
        water.setVisibility((pending & Plan.WATER) == 0 ? View.GONE : View.VISIBLE);
        dismiss.setVisibility(pending == 0 ? View.GONE : View.VISIBLE);
        boolean changing = lastAction != pending;
        lastAction = pending;
        totals.setText(intake());
        int color = pending == Plan.WATER ? SKY : LIME;
        timeline.progress(elapsed);
        boolean combined = pending == (Plan.FOOD | Plan.WATER);
        context.setVisibility(combined ? View.GONE : View.VISIBLE);
        context.setTextColor(color);
        clock.setTextColor(INK);
        status.setVisibility(View.VISIBLE);
        if (plan.finished || elapsed == plan.end()) {
            if (plan.running()) {
                plan.pause(SystemClock.elapsedRealtime());
                save();
                render();
                return;
            }
            toggle.setVisibility(View.GONE);
            context.setText("Training klaar");
            clock.setText(time(elapsed));
            status.setVisibility(View.GONE);
        } else if (!plan.running()) {
            context.setText("Gepauzeerd");
            context.setTextColor(AMBER);
            clock.setText(time(elapsed));
            status.setText("Nog " + time(plan.end() - elapsed + 999));
        } else if (pending != 0) {
            context.setText("Nu · " + time(elapsed));
            // On a small round face, the two full-size buttons already carry the quantities.
            String prompt = combined && compact(this) ? "Eten · dorst?" : plan.label(pending);
            clock.setText(prompt);
            clock.setTextColor(color);
            clock.setTextSize(combined ? 14 : prompt.length() > 10 ? 17 : 23);
            status.setVisibility(View.GONE);
        } else {
            long next = plan.next(elapsed);
            boolean more = next >= 0;
            context.setText(more ? "Volgende over" : "Nog te gaan");
            clock.setText(time((more ? next : plan.end()) - elapsed + 999));
            if (more) {
                int upcoming = plan.kinds((int) (next / Plan.MIN));
                status.setText(plan.label(upcoming));
                status.setTextColor(upcoming == Plan.WATER ? SKY : LIME);
            } else {
                status.setText(plan.mode == Plan.OFF ? "Stille timer" : "Geen seintjes meer");
                status.setTextColor(MUTED);
            }
            if (changing) scroll.scrollTo(0,0);
        }
        if (pending == 0) clock.setTextSize(compact(this) ? 23 : 28);
        if (skip != null) {
            boolean available = plan.next(elapsed) >= 0
                && plan.seen <= elapsed / Plan.MIN && pending == 0;
            skip.setVisibility(available ? View.VISIBLE : View.GONE);
        }
        if (plan.running() && pending == 0) totals.setText("Actief  " + time(elapsed) + "\n" + intake());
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
