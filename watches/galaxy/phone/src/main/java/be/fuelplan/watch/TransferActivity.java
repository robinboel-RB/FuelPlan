package be.fuelplan.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.os.Build;
import android.os.PersistableBundle;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.format.DateUtils;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.google.android.gms.wearable.CapabilityClient;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;

import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.function.BiConsumer;

/** Foreground, user-initiated, one nearby watch only. No server or background retry. */
public final class TransferActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Transfer proposal;
    private TextView status, details;
    private Button send, fetch, copy, save;
    private WatchResult report;
    private int attempt;
    private String activation;
    private static final String FAILED =
        "Geen ontvangst bevestigd. Kijk eerst op je horloge. Open daar ‘Van telefoon’ en probeer opnieuw.";
    private static final String MISSING =
        "FuelPlan is niet bereikbaar. Controleer bluetooth en de koppeling in Galaxy Wearable. " +
        "Open FuelPlan op je horloge of installeer de horlogeapp als die ontbreekt.";
    private static final String SERVICES =
        "Geen antwoord van Google Play-services. Controleer je Wear OS-koppeling of gebruik de plancode.";
    private static final String BUSY = "Rond eerst de test of training op je telefoon af.";

    // FILTER_REACHABLE can also include remote devices. Never guess which of two nearby watches to target.
    static void selectWatch(Set<Node> nodes, BiConsumer<Node,String> answer) {
        Node watch = null;
        for (Node node : nodes) {
            if (!node.isNearby()) continue;
            if (watch != null) {
                answer.accept(null, "Meerdere horloges in de buurt. Verbind één horloge en probeer opnieuw.");
                return;
            }
            watch = node;
        }
        answer.accept(watch, watch == null ? MISSING : "FuelPlan bereikbaar · " + watch.getDisplayName());
    }

    private static void find(Activity activity, String capability, BiConsumer<Node,String> answer) {
        try {
            Wearable.getCapabilityClient(activity)
                .getCapability(capability, CapabilityClient.FILTER_REACHABLE)
                .addOnCompleteListener(activity, found -> {
                    if (!found.isSuccessful() || found.getResult() == null) answer.accept(null, SERVICES);
                    else selectWatch(found.getResult().getNodes(), answer);
                });
        } catch (RuntimeException unavailable) {
            answer.accept(null, SERVICES);
        }
    }

    /** A snapshot only. This button sends no plans and never counts as a successful notification test. */
    static void connectionCheck(Activity a, LinearLayout parent) {
        Button check = Kit.button(parent, "Controleer verbinding", false, null);
        TextView note = Kit.text(parent, "", 15, Kit.MUTED);
        note.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        note.setVisibility(View.GONE);
        check.setOnClickListener(v -> {
            if (!check.isEnabled()) return;
            check.setEnabled(false);
            note.setTextColor(Kit.MUTED);
            note.setText("FuelPlan op je horloge zoeken…");
            note.setVisibility(View.VISIBLE);
            Object attempt = new Object();
            check.setTag(attempt);
            Runnable timeout = () -> {
                if (check.getTag() != attempt) return;
                check.setTag(null);
                check.setEnabled(true);
                note.setText(SERVICES);
            };
            check.postDelayed(timeout, 12_000);
            find(a, Transfer.CAPABILITY_V2, (node, message) -> {
                if (check.getTag() != attempt) return;
                check.removeCallbacks(timeout);
                check.setTag(null);
                check.setEnabled(true);
                note.setTextColor(node == null ? Kit.WARN : Kit.ACCENT);
                note.setText(message);
            });
        });
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Kit.BG);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        int pad = Kit.dp(this, 16);
        content.setPadding(pad, pad, pad, pad);
        scroll.addView(content);
        setContentView(scroll);
        Kit.insets(scroll);
        Kit.text(content, "Galaxy Watch", 26, Kit.INK);
        Intent intent = getIntent();
        if (Intent.ACTION_VIEW.equals(intent.getAction())) proposal = Transfer.parse(intent.getDataString());
        if (proposal == null) {
            Kit.text(content, "Geen geldig plan. Open Home en kies de duur en het ritme van je training.", 16, Kit.WARN);
            Kit.button(content, "Naar Home", true, v -> openHome());
            return;
        }
        boolean resultOnly = intent.getBooleanExtra("result", false);
        boolean alerts = proposal.interval > 0 || (proposal.drink > 0 && proposal.drink < proposal.duration);
        String sport = !intent.hasExtra("cycling") ? "je sport" :
            intent.getBooleanExtra("cycling", false) ? "Fietsen" : "Lopen";
        activation = alerts ? "Kies daarna Autostart → " + sport + " en geef de gevraagde rechten."
            : "Dit plan heeft geen seintjes. Autostart blijft uit.";
        LinearLayout offer = Kit.hero(content);
        if (resultOnly) offer.setVisibility(View.GONE);
        Kit.text(offer, "Je plan", 20, Kit.INK);
        Kit.text(offer, proposal.summary(), 17, Kit.ACCENT);
        Kit.text(offer, "Open FuelPlan op je horloge en tik op ‘Van telefoon’. Hou beide apps open en tik hieronder op Stuur naar mijn horloge.", 16, Kit.INK);
        Kit.text(offer, "Alleen de duur en het ritme gaan mee. Je bevestigt het voorstel op je horloge via Overnemen. " + activation, 15, Kit.MUTED);
        send = Kit.button(offer, "Stuur naar mijn horloge", true, v -> request(false));
        send.setFilterTouchesWhenObscured(true);
        status = Kit.text(content, "", 16, Kit.ACCENT);
        status.setVisibility(View.GONE);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);

        LinearLayout result = resultOnly ? Kit.hero(content) : Kit.card(content);
        Kit.text(result, "Na je training", 20, Kit.INK);
        Kit.text(result, "Kies ‘Deel resultaat’ op je horloge en laat het scherm open. Je kan je tijd, schema en bevestigde innames op deze telefoon bewaren.", 15, Kit.MUTED);
        fetch = Kit.button(result, "Haal resultaat op", resultOnly, v -> request(true));
        fetch.setFilterTouchesWhenObscured(true);
        details = Kit.text(result, "", 16, Kit.INK);
        details.setVisibility(View.GONE);
        save = Kit.button(result, "Bewaar in Historiek", true, v -> saveResult());
        save.setFilterTouchesWhenObscured(true);
        save.setVisibility(View.GONE);
        copy = Kit.button(result, "Kopieer resultaatcode", false, v -> copyResult());
        copy.setFilterTouchesWhenObscured(true);
        copy.setVisibility(View.GONE);
        Kit.button(content, "Galaxy Watch installeren", false, v -> WatchInstallActivity.open(this));
        Kit.button(content, "Terug naar FuelPlan", false, v -> openHome());
    }

    private void openHome() {
        if (isTaskRoot()) startActivity(new Intent(this, HomeActivity.class));
        finish();
    }

    private void copyResult() {
        if (report == null) return;
        ClipData clip = ClipData.newPlainText("FuelPlan", report.code);
        PersistableBundle extras = new PersistableBundle();
        extras.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE :
            "android.content.extra.IS_SENSITIVE", true);
        clip.getDescription().setExtras(extras);
        getSystemService(ClipboardManager.class).setPrimaryClip(clip);
        message("Gekopieerd. De code bevat je training en innames.", false);
    }

    private void saveResult() {
        if (report == null || !save.isEnabled()) return;
        boolean added = report.save(this);
        save.setEnabled(false);
        save.setText(added ? "Bewaard in Historiek" : "Niet toegevoegd");
        message(added ? "Je training staat in Historiek op deze telefoon." :
            "Al bewaard of ouder dan je laatste 50 trainingen.", false);
    }

    private void message(String text, boolean warning) {
        status.setTextColor(warning ? Kit.WARN : Kit.ACCENT);
        status.setText(text);
        status.setVisibility(View.VISIBLE);
        status.post(() -> status.requestRectangleOnScreen(new android.graphics.Rect(0, 0,
            status.getWidth(), status.getHeight())));
    }

    private void finishAttempt(int id, String result, boolean success) {
        if (attempt != id) return;
        attempt++;
        handler.removeCallbacksAndMessages(null);
        message(result, !success);
        send.setEnabled(true);
        fetch.setEnabled(true);
    }

    private boolean busy() {
        return PhoneAlarm.current(this) != null || PhoneAlarm.store(this).getString("testWatch", null) != null;
    }

    private void request(boolean result) {
        if (!send.isEnabled()) return;
        if (!result && busy()) {
            message(BUSY, true);
            return;
        }
        send.setEnabled(false);
        fetch.setEnabled(false);
        if (result) {
            report = null;
            copy.setVisibility(View.GONE);
            save.setVisibility(View.GONE);
            details.setVisibility(View.GONE);
        }
        String failure = result ? "Geen resultaat ontvangen. Rond af, kies ‘Deel resultaat’ en probeer opnieuw." : FAILED;
        int id = ++attempt;
        message("Horloge zoeken…", false);
        handler.postDelayed(() -> finishAttempt(id, failure, false), 15_000);
        find(this, result || proposal.v2 ? Transfer.CAPABILITY_V2 : Transfer.CAPABILITY, (watch, note) -> {
            if (attempt != id) return;
            if (watch == null || (!result && busy())) {
                finishAttempt(id, watch == null ? note : BUSY, false);
                return;
            }
            message("Wachten op ontvangst…", false);
            try {
                Wearable.getMessageClient(this)
                    .sendRequest(watch.getId(), result ? Transfer.REPORT : Transfer.PATH,
                        result ? new byte[] {1} : proposal.encode(System.currentTimeMillis()))
                    .addOnCompleteListener(this, reply -> {
                        if (id != attempt) return;
                        byte[] data = reply.isSuccessful() ? reply.getResult() : null;
                        if (result) {
                            report = WatchResult.parse(data, System.currentTimeMillis());
                            if (report == null) {
                                finishAttempt(id, failure, false);
                                return;
                            }
                            details.setText(report.summary(this));
                            details.setVisibility(View.VISIBLE);
                            copy.setVisibility(View.VISIBLE);
                            save.setText("Bewaar in Historiek");
                            save.setVisibility(View.VISIBLE);
                            save.setEnabled(true);
                            finishAttempt(id, "Resultaat ontvangen. Controleer je training en tik op Bewaar.", true);
                            return;
                        }
                        boolean received = data != null && data.length == 1 && data[0] == Transfer.RECEIVED;
                        if (received) send.setText("Opnieuw sturen");
                        finishAttempt(id, received
                            ? "Voorstel ontvangen op je horloge. Tik daar binnen 60 seconden op Overnemen. " + activation
                            : FAILED, received);
                    });
            } catch (RuntimeException unavailable) {
                finishAttempt(id, failure, false);
            }
        });
    }

    @Override protected void onPause() {
        if (send != null && !send.isEnabled()) finishAttempt(attempt, "Overdracht onderbroken. Kijk op je horloge en probeer opnieuw.", false);
        super.onPause();
    }

    /** Decode the stopped timer's summary, independently of the phone's current plan. */
    static final class WatchResult {
        final String code;
        final long start;
        final int seconds, duration, interval, drink, ml, grams, drinks;

        private WatchResult(String value) {
            code = value;
            String[] fields = value.split(":");
            start = Long.parseLong(fields[1]);
            seconds = Integer.parseInt(fields[2]);
            duration = Integer.parseInt(fields[3]);
            interval = Integer.parseInt(fields[4]);
            drink = Integer.parseInt(fields[5]);
            ml = Integer.parseInt(fields[6]);
            grams = Integer.parseInt(fields[7]);
            drinks = Integer.parseInt(fields[8]);
        }

        static WatchResult parse(byte[] data, long now) {
            if (data == null || data.length > 100) return null;
            String value = new String(data, StandardCharsets.US_ASCII);
            if (!value.matches("FPW1:[0-9]{13}:[0-9]{1,5}:[0-9]{2,3}:[0-9]{1,3}:[0-9]{1,2}:[0-9]{1,3}:[0-9]{1,3}:[0-9]{1,2}")) return null;
            WatchResult r = new WatchResult(value);
            if (r.start < 1577836800000L || r.start + r.seconds * 1000L > now + 60_000L ||
                r.seconds < 1 || r.duration < 15 || r.duration > 720 || r.seconds > r.duration * 60) return null;
            if (r.interval != 0 && (r.interval < 30 || r.interval > 120 || r.interval % 5 != 0 || r.duration <= 75)) return null;
            if (r.drink != 0 && r.drink != 15 && r.drink != 20 && r.drink != 30 && r.drink != 60) return null;
            if ((r.ml != 0 && r.ml != 100 && r.ml != 150 && r.ml != 200) || r.ml * 60 > 600 * r.drink) return null;
            int active = Math.min(r.seconds, r.duration * 60 - 1);
            if (r.grams % 30 != 0 || r.grams > (r.interval == 0 ? 0 : active / (r.interval * 60) * 30)
                    || r.drinks > (r.drink == 0 ? 0 : active / (r.drink * 60))) return null;
            return r;
        }

        String summary(Context context) {
            return DateUtils.formatDateTime(context, start, DateUtils.FORMAT_SHOW_DATE |
                DateUtils.FORMAT_SHOW_TIME | DateUtils.FORMAT_SHOW_YEAR) + " · " +
                seconds / 60 + " min " + seconds % 60 + " s\n" + grams + " g · " +
                (ml > 0 ? ml * drinks + " ml" : drinks + " keer gedronken");
        }

        boolean save(Context context) {
            return Logbook.saveWatch(context, start, seconds * 1000L, duration, interval, grams, drinks, ml, drink);
        }
    }
}
