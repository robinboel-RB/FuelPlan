package be.fuelplan.watch;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Tests use their own alarm and never start a training. A URI can only populate a preview. */
public final class AlertsActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private static final String[] WATCHES = {"garmin", "coros", "galaxy", "other"};
    private static final String[] NAMES = {"Garmin", "COROS", "Galaxy Watch", "Ander horloge"};
    private ScrollView scroll;
    private LinearLayout root;
    private SharedPreferences prefs;
    private AlertPlan proposal;
    private PhoneAlarm.Session session;
    private PlanProgress progress;
    private TextView clock, next, countdown, last;
    private String watch;
    private boolean testing, invalid;
    private long target;
    private boolean enteredCode;

    private static String label(String watch) {
        if ("phone".equals(watch)) return "Telefoon";
        for (int i = 0; i < WATCHES.length; i++) if (WATCHES[i].equals(watch)) return NAMES[i];
        return "Horloge";
    }

    private static String time(long millis) {
        long seconds = Math.max(0, millis) / 1000;
        return String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = PhoneAlarm.store(this);
        PhoneAlarm.channel(this);
        scroll = new ScrollView(this);
        scroll.setBackgroundColor(Kit.BG);
        scroll.setFillViewport(true);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Kit.dp(this, 18);
        root.setPadding(pad, pad, pad, pad * 2);
        scroll.addView(root);
        setContentView(scroll);
        Kit.insets(scroll);
        readIntent(getIntent());
        if (state != null && AlertPlan.validWatch(state.getString("watch"))) {
            watch = state.getString("watch");
            testing = state.getBoolean("testing");
        }
    }

    private void readIntent(Intent intent) {
        boolean link = Intent.ACTION_VIEW.equals(intent.getAction());
        proposal = link ? AlertPlan.parse(intent.getDataString()) : null;
        invalid = link && proposal == null;
        PhoneAlarm.Session active = PhoneAlarm.current(this);
        testing = proposal != null ? proposal.plan == null : active == null;
        watch = proposal != null ? proposal.watch : prefs.getString("testWatch",
                active != null ? active.offer.watch : prefs.getString("watch", "galaxy"));
        if (!AlertPlan.validWatch(watch)) watch = "galaxy";
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Opening the pending test from the notification should keep the plan being reviewed.
        if (testing && proposal != null && proposal.plan != null && PhoneAlarm.canVerify(this)
                && ("fuelplan://alerts/v1?watch=" + watch).equals(intent.getDataString())) return;
        setIntent(intent);
        readIntent(intent);
        scroll.scrollTo(0, 0);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("watch", watch);
        state.putBoolean("testing", testing);
    }

    @Override protected void onResume() {
        super.onResume();
        render();
        handler.removeCallbacks(tick);
        handler.postDelayed(tick, 500);
    }

    @Override protected void onPause() {
        handler.removeCallbacks(tick);
        super.onPause();
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private static void available(Button button, boolean enabled) {
        button.setEnabled(enabled);
        button.setAlpha(enabled ? 1f : .45f);
        button.setFilterTouchesWhenObscured(true);
    }

    private void settings(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException e) {
            toast("Open de Android-instellingen voor FuelPlan en controleer de toegangen.");
        }
    }

    private void notifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED && (!prefs.getBoolean("asked", false)
                || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            prefs.edit().putBoolean("asked", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4);
        } else {
            boolean app = getSystemService(NotificationManager.class).areNotificationsEnabled();
            settings(new Intent(app ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS
                    : Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                    .putExtra(Settings.EXTRA_CHANNEL_ID, PhoneAlarm.CHANNEL));
        }
    }

    private void permissions() {
        LinearLayout card = Kit.card(root);
        if (!PhoneAlarm.notifications(this)) {
            Kit.text(card, "1  ·  Meldingen toestaan", 19, Kit.INK);
            Kit.text(card, "Geef FuelPlan toegang tot meldingen en laat ‘Training en test’ toe.", 15, Kit.MUTED);
            Kit.button(card, "Meldingen toelaten", true, v -> notifications());
        } else if (Build.VERSION.SDK_INT >= 31 && !PhoneAlarm.exact(this)) {
            Kit.text(card, "2  ·  Alarmen en herinneringen", 19, Kit.INK);
            Kit.text(card, "Zet de schakelaar voor FuelPlan aan. Keer daarna hier terug.", 15, Kit.MUTED);
            Kit.button(card, "Toegang tot alarmen", true, v -> settings(
                    new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))));
        } else {
            Kit.text(card, "De klok van je toestel kan niet worden gecontroleerd. Herstart je telefoon.", 16, Kit.WARN);
        }
    }

    private void render() {
        PhoneAlarm.reconcile(this);
        session = PhoneAlarm.current(this);
        root.removeAllViews();
        progress = null;
        clock = next = countdown = last = null;
        if (invalid) Kit.text(root, "Deze link is ongeldig. Open een nieuw plan vanuit FuelPlan.", 16, Kit.WARN);
        if (testing) {
            testScreen();
        } else if (session != null) {
            training(session);
        } else if (proposal != null && proposal.plan != null) {
            preview();
        } else {
            Kit.text(Kit.card(root), prefs.getString("notice", "Geen actieve training."), 19, Kit.INK);
        }
        Kit.button(root, "Terug naar overzicht", false, v -> finish());
        updateTime();
    }

    private void preview() {
        LinearLayout card = Kit.hero(root);
        Kit.text(card, "Nieuwe training", 25, Kit.INK);
        Kit.text(card, proposal.sport() + " · " + label(proposal.watch), 17, Kit.MUTED);
        Kit.text(card, proposal.plan.summary(), 20, Kit.ACCENT);
        boolean alerts = proposal.next(0) >= 0;
        if (alerts && PhoneAlarm.ageRestricted(this)) {
            Kit.text(card, "Je profiel laat alleen een stille timer toe. Kies op Home een plan zonder meldingen.", 15, Kit.WARN);
            return;
        }
        if (alerts) {
            Kit.text(card, "18+ · Volg je eigen geteste plan. Kies één meldingsbron en zet andere timers uit.", 15, Kit.MUTED);
            long first = proposal.next(0);
            Kit.text(card, "Na " + first / AlertPlan.MIN + " min · " + proposal.cue(first), 17, Kit.INK);
            Kit.text(card, proposal.phoneOnly() ? "Je telefoon geeft je seintjes, ook offline. Je hebt geen horloge nodig."
                    : "Je telefoon geeft de seintjes. Laat je horloge meldingen van FuelPlan overnemen. "
                    + "Pauzeren en stoppen doe je hier.", 15, Kit.MUTED);
            if (!PhoneAlarm.ready(this)) permissions();
        } else {
            Kit.text(card, "Enkel de timer en je historiek. Je krijgt geen seintjes.", 15, Kit.MUTED);
        }
        available(Kit.button(root, "Start training", true, v -> {
            if (!PhoneAlarm.start(this, getIntent().getDataString())) {
                toast("Starten mislukt. Controleer je toestemmingen.");
            } else {
                proposal = null;
                setIntent(new Intent(this, AlertsActivity.class));
                scroll.scrollTo(0, 0);
            }
            render();
        }), !alerts || PhoneAlarm.ready(this));
        if (alerts && !proposal.phoneOnly()) Kit.button(root, "Test eerst mijn horloge", false, v -> showTest());
    }

    private void training(PhoneAlarm.Session s) {
        if (proposal != null && proposal.plan != null) {
            Kit.text(root, "Je hebt al een training. Die blijft behouden.", 15, Kit.WARN);
            proposal = null;
            setIntent(new Intent(this, AlertsActivity.class));
        }
        String remark = prefs.getString("notice", "");
        if (!remark.isEmpty()) Kit.text(root, remark, 15, Kit.WARN);
        LinearLayout card = Kit.hero(root);
        Kit.text(card, s.offer.sport() + " · " + s.status() + " · " + label(s.offer.watch), 18, Kit.INK);
        clock = Kit.text(card, "", 40, Kit.ACCENT);
        clock.setFontFeatureSettings("tnum");
        progress = new PlanProgress(this, s.offer);
        card.addView(progress, -1, Kit.dp(this, 24));
        Kit.text(card, s.offer.plan.summary(), 16, Kit.INK);
        next = Kit.text(card, "", 18, Kit.DRINK);
        last = Kit.text(card, "", 14, Kit.MUTED);
        boolean blocked = s.offer.next(s.elapsed()) >= 0 && !PhoneAlarm.ready(this);
        if (blocked) permissions();
        available(Kit.button(card, s.running() ? "Pauze" : "Hervat", true, v -> {
            if (s.running()) PhoneAlarm.pause(this, s);
            else if (!PhoneAlarm.resume(this, s)) toast("Hervatten mislukt. Controleer je toestemmingen.");
            render();
        }), s.running() || !blocked);
        Kit.button(card, "Stop training", false, v -> Kit.dialog(this)
                .setTitle("Training afronden?").setMessage("Je timer stopt en je training komt in je historiek.")
                .setNegativeButton("Terug", null)
                .setPositiveButton("Stop en bewaar", (dialog, id) -> {
                    PhoneAlarm.finish(this, s);
                    finish();
                }).show());
        Logbook.controls(this, root, s.startedAt, s.elapsed());
        Kit.text(root, "Je mag dit scherm sluiten. Bedien de timer op je telefoon.", 14, Kit.MUTED);
        if (!s.offer.phoneOnly()) Kit.button(root, "Horlogemelding testen", false, v -> showTest());
    }

    private void showTest() {
        testing = true;
        watch = prefs.getString("testWatch", session != null ? session.offer.watch : watch);
        render();
        scroll.scrollTo(0, 0);
    }

    private void backToPlan() {
        if (session != null || (proposal != null && proposal.plan != null)) {
            testing = false;
            render();
            scroll.scrollTo(0, 0);
        } else finish();
    }

    private void testScreen() {
        String active = prefs.getString("testWatch", null);
        target = prefs.getLong("test.due", -1);
        enteredCode = PhoneAlarm.canVerify(this);
        if (active != null) watch = active;
        LinearLayout card = Kit.hero(root);
        Kit.text(card, "Meldingen testen", 25, Kit.INK);
        Kit.text(card, label(watch), 19, Kit.ACCENT);
        if (active == null) Kit.button(card, "Kies een ander horloge", false, v ->
            Kit.dialog(this).setTitle("Je horloge").setItems(NAMES, (dialog, index) -> {
                watch = WATCHES[index];
                render();
            }).show());
        Kit.text(card, "Deze keuze houdt je testresultaat bij. Welke horloges de melding krijgen, "
                + "bepaal je in de app van je horloge.", 14, Kit.MUTED);
        String notice = prefs.getString("testNotice", "");
        if (!notice.isEmpty()) Kit.text(card, notice, 15, Kit.WARN);
        boolean ready = PhoneAlarm.ready(this);
        if (!ready) permissions();
        if (active == null) {
            long confirmed = PhoneAlarm.confirmedAt(this, watch);
            String confirmedText = confirmed > 0 ? "Laatst zelf bevestigd op " +
                    DateTimeFormatter.ofPattern("d MMM yyyy · HH:mm", Locale.forLanguageTag("nl-BE"))
                            .format(Instant.ofEpochMilli(confirmed).atZone(ZoneId.systemDefault()))
                    : "Nog geen ontvangst bevestigd";
            Kit.text(card, confirmedText, 15, Kit.INK);
            if (ready) Kit.text(card, "Je telefoon mag meldingen en alarmen gebruiken.", 14, Kit.MUTED);
            available(Kit.button(root, "Test over 30 seconden", true, v -> {
                if (!PhoneAlarm.test(this, watch)) toast("Test niet gestart. Controleer je toestemmingen.");
                render();
            }), ready);
            Kit.text(root, "Draag je horloge. Vergrendel je telefoon na de start en onthoud de vier cijfers "
                    + "op je horloge. Test ook tijdens een training.", 15, Kit.MUTED);
        } else {
            if (enteredCode) {
                Kit.text(card, "Melding aan Android doorgegeven", 16, Kit.INK);
                Kit.text(card, "Vul binnen vijf minuten de vier cijfers in die je op je " + label(watch)
                        + " zag. Een melding op je telefoon alleen telt niet.", 15, Kit.MUTED);
                EditText code = new EditText(this);
                code.setInputType(InputType.TYPE_CLASS_NUMBER);
                code.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4)});
                code.setHint("Code op je horloge");
                code.setTextColor(Kit.INK);
                code.setHintTextColor(Kit.MUTED);
                code.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
                card.addView(code, -1, -2);
                Kit.button(card, "Gezien op " + label(watch), true, v -> {
                    if (code.length() != 4) {
                        code.setError("Vul vier cijfers in.");
                    } else if (PhoneAlarm.verify(this, watch, code.getText().toString())) {
                        toast("Zelf bevestigd op " + label(watch) + ".");
                        if (proposal != null && proposal.plan == null) finish();
                        else backToPlan();
                    } else if (PhoneAlarm.canVerify(this)) {
                        code.setError("Deze code klopt niet.");
                    } else render();
                });
            } else {
                countdown = Kit.text(card, "", 21, Kit.ACCENT);
                Kit.text(card, "Sluit de app en vergrendel je telefoon. Kijk op je " + label(watch)
                        + " en keer terug met de code.", 15, Kit.MUTED);
            }
            Kit.button(card, "Test annuleren", false, v -> {
                PhoneAlarm.clearTest(this, "Test geannuleerd.");
                render();
            });
        }
        Kit.button(root, "Geen melding?", false, v -> help());
        if (session != null || (proposal != null && proposal.plan != null)) {
            Kit.button(root, session != null ? "Naar mijn training" : "Naar mijn plan", false, v -> backToPlan());
        }
    }

    private void help() {
        String app = "garmin".equals(watch) ? "Garmin Connect" :
                "coros".equals(watch) ? "de COROS-app" : "Galaxy Wearable";
        Kit.dialog(this).setTitle("Geen melding?")
                .setMessage("1. Controleer op je telefoon of het meldingskanaal ‘Training en test’ aanstaat "
                    + "en mag trillen. Kijk ook naar batterijbeperkingen.\n\n"
                    + "2. Enkel op je telefoon? Controleer Bluetooth, zet Niet storen uit en sta meldingen "
                    + "van FuelPlan toe in " + app + ", ook tijdens een activiteit.\n\n"
                    + "3. Android kan alarmen vertragen of overslaan. Test opnieuw met je telefoon vergrendeld. "
                    + "Na een gedwongen stop of herstart open je FuelPlan opnieuw.")
                .setPositiveButton("Meldingsinstellingen", (dialog, which) -> notifications())
                .setNegativeButton("Sluiten", null).show();
    }

    private void updateTime() {
        if (clock != null) {
            long elapsed = session.elapsed(), due = session.offer.next(elapsed);
            clock.setText(time(elapsed));
            progress.update(elapsed);
            next.setText(due < 0 ? "Resterend · " + time(session.offer.end() - elapsed)
                    : session.offer.cue(due) + " over " + time(due - elapsed + 999));
            last.setText(prefs.getString("last", ""));
            last.setVisibility(last.length() == 0 ? View.GONE : View.VISIBLE);
        }
        if (countdown != null) {
            long remaining = target - SystemClock.elapsedRealtime();
            countdown.setText(remaining <= 0 ? "Wachten op Android…" :
                    "Test over " + ((remaining + 999) / 1000) + " s");
        }
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            boolean elapsed = session != null && (session.elapsed() >= session.offer.end()
                    || prefs.getLong("since", -1) != session.since || !prefs.contains("link"));
            boolean testChanged = testing && (enteredCode != PhoneAlarm.canVerify(AlertsActivity.this)
                    || target != prefs.getLong("test.due", -1)
                    || (target >= 0 && SystemClock.elapsedRealtime() >= target + AlertPlan.TEST_WINDOW));
            if (elapsed || testChanged) render();
            else updateTime();
            handler.postDelayed(this, 500);
        }
    };
}
