package be.fuelplan.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.text.format.DateUtils;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;
import java.util.function.Consumer;

/** The selected brand only changes the instructions and the test history.
 * Android forwards notifications through the user's own companion app. */
final class Watches {
    private static final String[] IDS = {"garmin", "coros", "galaxy"};
    private static final String[] NAMES = {"Garmin", "COROS", "Galaxy Watch"};
    private static final int EXPORT = 0x5000;

    static void render(Activity a, LinearLayout parent, String watch, int duration, int interval,
                       boolean busy, Consumer<String> select, Runnable test) {
        LinearLayout choose = Kit.card(parent);
        Kit.text(choose, "1. Kies je horloge", 19, Kit.INK);
        boolean chosen = AlertPlan.validWatch(watch);
        if (!chosen) {
            Kit.text(choose, "Je telefoon geeft je seintjes door. We helpen je dat eerst te testen.", 15, Kit.MUTED);
        }
        // Keep full-size labels for onboarding, narrow screens and enlarged text.
        boolean compact = chosen && a.getResources().getConfiguration().screenWidthDp >= 360
                && a.getResources().getConfiguration().fontScale <= 1.1f;
        LinearLayout row = new LinearLayout(a);
        row.setOrientation(compact ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        choose.addView(row, -1, -2);
        for (int i = 0; i < IDS.length; i++) {
            String id = IDS[i];
            boolean active = id.equals(watch);
            Button option = Kit.button(row, compact && i == 2 ? "Galaxy" : NAMES[i],
                    active, view -> { if (!active) select.accept(id); });
            option.setSelected(active);
            if (compact && i == 2) option.setContentDescription(NAMES[i]);
            option.setEnabled(!busy || active);
            if (compact) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1f);
                if (i > 0) lp.setMarginStart(Kit.dp(a, 5));
                option.setLayoutParams(lp);
                option.setPadding(0, Kit.dp(a, 8), 0, Kit.dp(a, 8));
                option.setMinWidth(0);
                option.setTextSize(14);
            }
        }
        if (!chosen) return;

        if ("galaxy".equals(watch) && !busy) {
            LinearLayout autostart = Kit.card(parent);
            Kit.text(autostart, "Starten met je training", 19, Kit.INK);
            Kit.text(autostart, "Open FuelPlan 0.4.0 op je horloge. Controleer je plan en kies Autostart. Kies Lopen of Fietsen en sta fysieke activiteit en meldingen toe.", 15, Kit.INK);
            Kit.text(autostart, "Start je sport op je horloge. Wacht op ‘FuelPlan gestart’. Zonder dit bericht controleer je de timer op je horloge. Pauzes regel je ook in FuelPlan. Laat de telefoontimer uit.", 15, Kit.MUTED);
        }
        LinearLayout setup = Kit.card(parent);
        Kit.text(setup, "2. Meldingen via je telefoon", 19, Kit.INK);
        if ("garmin".equals(watch)) {
            Kit.text(setup, "Open Garmin Connect. Controleer bij Meer → Garmin-toestellen of je horloge verbonden is.", 15, Kit.INK);
            Kit.text(setup, "Ga naar Meer → Instellingen → Meldingen → App-meldingen. Geef toegang en zet FuelPlan aan.", 15, Kit.INK);
            Kit.text(setup, "Zet op je horloge ook Slimme meldingen → Apps aan voor Tijdens activiteit, als die optie er is.", 15, Kit.MUTED);
        } else if ("coros".equals(watch)) {
            Kit.text(setup, "Geef COROS toegang tot meldingen en laat de app op de achtergrond werken.", 15, Kit.INK);
            Kit.text(setup, "Open COROS → Profiel → je horloge → Meldingen. Kies FuelPlan of ‘Other’ en laat meldingen toe tijdens de training.", 15, Kit.INK);
            Kit.text(setup, "Controleer op je horloge System → Workout Interface → Msg. & Call Alerts. De eerste PACE toont geen berichten tijdens een training.", 15, Kit.MUTED);
        } else {
            Kit.text(setup, "Open Galaxy Wearable → Horloge-instellingen → Meldingen → App-meldingen. Zet FuelPlan aan.", 15, Kit.INK);
            Kit.text(setup, "Kies bij Telefoonmeldingen op horloge indien nodig ‘Altijd weergeven op beide’.", 15, Kit.MUTED);
        }
        companion(a, setup, watch);
        Kit.text(setup, "Keer hier terug na het instellen. Hou je telefoon bij je met bluetooth aan. Laat de aparte voedingstimer op je horloge uit om dubbele meldingen te vermijden.", 14, Kit.MUTED);

        LinearLayout check = Kit.card(parent);
        Kit.text(check, "3. Controleer op je pols", 19, Kit.INK);
        long when = PhoneAlarm.confirmedAt(a, watch);
        boolean ready = PhoneAlarm.ready(a);
        Kit.text(check, when > 0 ? "Laatst door jou bevestigd op " + DateUtils.formatDateTime(a, when,
                DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_SHOW_TIME | DateUtils.FORMAT_SHOW_YEAR)
                : "Nog niet getest", 15, when > 0 ? Kit.ACCENT : Kit.MUTED);
        Kit.text(check, ready ? "Telefoon klaar voor de test" : "Controleer eerst de rechten op het testscherm.",
                14, ready ? Kit.ACCENT : Kit.WARN);
        Kit.text(check, "Draag je horloge, zet Niet storen uit en start een sportactiviteit. Start de test en vergrendel je telefoon. Lees na 30 seconden de code op je horloge en vul die hier in.", 15, Kit.INK);
        Button tryTest = Kit.button(check, "Test op mijn horloge", true, view -> test.run());
        tryTest.setEnabled(!busy);
        tryTest.setAlpha(busy ? 0.55f : 1f);
        if (busy) Kit.text(check, "Rond eerst de lopende sessie af.", 14, Kit.WARN);

        LinearLayout extra = Kit.card(parent);
        Button expand = Kit.button(extra, "Zonder telefoon trainen", false, null);
        LinearLayout details = new LinearLayout(a);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setVisibility(View.GONE);
        extra.addView(details, -1, -2);
        expand.setOnClickListener(v -> {
            boolean open = details.getVisibility() != View.VISIBLE;
            details.setVisibility(open ? View.VISIBLE : View.GONE);
            expand.setText(open ? "Uitleg verbergen" : "Zonder telefoon trainen");
            if (open) details.post(() -> details.requestRectangleOnScreen(
                new android.graphics.Rect(0, 0, details.getWidth(), Math.min(Kit.dp(a, 220), details.getHeight()))));
        });

        String link = "fuelplan://plan/v1?duration=" + duration + "&interval=" + interval;
        Transfer plan = Transfer.parse(link);
        if (plan == null) {
            Kit.text(details, "Maak eerst een geldig plan op je telefoon.", 15, Kit.MUTED);
            return;
        }
        if (busy) {
            Kit.text(details, "Rond eerst de lopende sessie af voor je een andere timer kiest.", 15, Kit.WARN);
            return;
        }
        Kit.text(details, plan.summary(), 17, Kit.INK);
        Kit.text(details, "Laat de telefoontimer uit. Start, pauzeer en stop op je horloge. Je telefoon volgt deze training niet live.", 15, Kit.MUTED);
        if ("galaxy".equals(watch)) {
            Kit.text(details, "Open FuelPlan op je Galaxy Watch met Wear OS en kies ‘Van telefoon’. Bevestig het plan op je horloge. " +
                    (interval == 0 ? "Laat de seintjes uit en tik op Start."
                            : "Kies Autostart en start je sport op je horloge zodra alles ingesteld is."), 15, Kit.INK);
            Kit.button(details, "Plan naar Galaxy Watch", false, v -> {
                Intent offer = new Intent(a, TransferActivity.class)
                        .setAction(Intent.ACTION_VIEW).setData(Uri.parse(link));
                a.startActivity(offer);
            });
        } else if ("coros".equals(watch)) {
            Kit.text(details, interval == 0 ? "Laat Nutrition Alert uit. Er zijn geen geplande seintjes."
                : "Kies je sport op je horloge. Zet Activity Alert → Nutrition Alert op " + interval +
                  " minuten. Stop bij aankomst en sla een seintje op de finish over. Ontbreekt deze optie? Gebruik dan de telefoontimer.", 15, Kit.INK);
        } else {
            Kit.text(details, "Bewaar de looptraining. Kopieer het FIT-bestand via je computer naar GARMIN/NewFiles op een compatibel horloge. Koppel veilig los en controleer de stappen bij je looptrainingen.", 15, Kit.INK);
            Kit.button(details, "Bewaar Garmin-training (.fit)", false,
                    v -> export(a, duration, interval));
        }
    }

    private static void companion(Activity a, LinearLayout parent, String watch) {
        String id = "garmin".equals(watch) ? "com.garmin.android.apps.connectmobile" :
            "coros".equals(watch) ? "com.yf.smart.coros.dist" : "com.samsung.android.app.watchmanager";
        String name = "garmin".equals(watch) ? "Garmin Connect" :
            "coros".equals(watch) ? "COROS" : "Galaxy Wearable";
        Intent launch = a.getPackageManager().getLaunchIntentForPackage(id);
        Kit.button(parent,launch != null ? "Open " + name : name + " in Google Play",false,v -> {
            try {
                a.startActivity(launch != null ? launch : new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + id)));
            } catch (android.content.ActivityNotFoundException | SecurityException e) {
                Toast.makeText(a,"Open " + name + " via je appoverzicht of zoek de app in Google Play.",
                    Toast.LENGTH_LONG).show();
            }
        });
    }

    // Encode the validated plan in the 16-bit request code, so rotating or
    // recreating the Activity while choosing a file cannot change the workout.
    @SuppressWarnings("deprecation")
    private static void export(Activity a, int duration, int interval) {
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, "FuelPlan-" + duration + "m.fit");
        try {
            a.startActivityForResult(picker, EXPORT | (duration << 2) | (interval / 30));
        } catch (android.content.ActivityNotFoundException e) {
            Toast.makeText(a, "Geen bestandskiezer gevonden.", Toast.LENGTH_LONG).show();
        }
    }

    static void onActivityResult(Activity a, int request, int result, Intent data) {
        if ((request & 0xfffff000) != EXPORT || result != Activity.RESULT_OK || data == null) return;
        int duration = (request & 0xfff) >>> 2;
        int interval = (request & 3) * 30;
        Uri uri = data.getData();
        if (Transfer.parse("fuelplan://plan/v1?duration=" + duration + "&interval=" + interval) == null
                || uri == null || !"content".equals(uri.getScheme())) return;
        Context app = a.getApplicationContext();
        new Thread(() -> {
            String message;
            try {
                byte[] bytes = GarminFit.encode(duration, interval);
                try (OutputStream out = app.getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException("Geen uitvoerstream");
                    out.write(bytes);
                }
                message = "Training bewaard. Kopieer ze nu naar je Garmin.";
            } catch (IOException | RuntimeException e) {
                message = "Bewaren mislukt. Controleer de tijd en kies een lokale map met voldoende ruimte.";
            }
            String text = message;
            a.runOnUiThread(() -> Toast.makeText(app, text, Toast.LENGTH_LONG).show());
        }, "GarminFitExport").start();
    }
}
