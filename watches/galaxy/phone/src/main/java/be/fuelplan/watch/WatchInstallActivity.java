package be.fuelplan.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Toast;

import static be.fuelplan.watch.Kit.*;

/** Guided beta setup. Only the user and Wear Installer 2 handle watch pairing. */
public final class WatchInstallActivity extends Activity {
    private static final String HELPER = "org.freepoc.wearinstaller2";
    private static final int EXPORT = 66;
    private ScrollView scroll;
    private LinearLayout body;
    private SharedPreferences progress;
    private int step;
    private boolean saving;
    private String error = "";

    static void open(Context c) {
        c.startActivity(new Intent(c, WatchInstallActivity.class));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        progress = getSharedPreferences("watch-install-" + BuildConfig.VERSION_CODE, MODE_PRIVATE);
        step = progress.getInt("step", 1);
        scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int p = dp(this, 18);
        body.setPadding(p, p, p, p);
        scroll.addView(body, -1, -2);
        insets(scroll);
        setContentView(scroll);
    }

    @Override protected void onResume() {
        super.onResume();
        if (!saving) render();
    }

    private void go(int next) {
        step = next;
        error = "";
        progress.edit().putInt("step", next).apply();
        render();
        scroll.scrollTo(0, 0);
    }

    private void render() {
        body.removeAllViews();
        kicker(body, "Galaxy Watch", ACCENT);
        text(body, "Stap " + step + " van 4", 15, MUTED);
        LinearLayout steps = new LinearLayout(this);
        steps.setPadding(0, dp(this, 8), 0, dp(this, 4));
        body.addView(steps, -1, -2);
        for (int i = 1; i <= 4; i++) {
            android.view.View segment = new android.view.View(this);
            segment.setBackground(bg(this, i <= step ? ACCENT : 0xff3d534b, 0, 4));
            LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(0, dp(this, 5), 1f);
            if (i > 1) size.setMarginStart(dp(this, 6));
            steps.addView(segment, size);
        }
        LinearLayout box = hero(body);
        if (saving) {
            text(box, "Horlogeapp bewaren…", 22, INK);
            return;
        }
        if (!error.isEmpty()) text(box, error, 15, WARN);
        if (step == 1) {
            text(box, "Zet je horlogeapp klaar", 24, INK);
            text(box, "Voor Galaxy Watch met Wear OS. Verbind je telefoon en je horloge met hetzelfde vertrouwde wifinetwerk.", 16, MUTED);
            if (WatchPackage.included(this)) {
                text(box, "De horlogeapp zit al in FuelPlan. Bewaar ze nu. Straks open je het bestand in Wear Installer 2.", 16, INK);
                button(box, "Bewaar in Downloads", true, v -> {
                    if (Build.VERSION.SDK_INT >= 29) save(null);
                    else chooseDestination();
                });
                if (!error.isEmpty() && Build.VERSION.SDK_INT >= 29)
                    button(box, "Zelf een map kiezen", false, v -> chooseDestination());
            } else {
                text(box, "In deze build ontbreekt het horlogebestand. Haal de losse horlogeapp op via de installatiepagina en bewaar ze in Downloads.", 15, WARN);
                button(box, "Naar de installatiepagina", true, v -> launch(new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://app-phi-flame-83.vercel.app/install"))));
            }
            button(box, "Ik heb het horlogebestand al", false, v -> {
                progress.edit().remove("name").apply();
                go(2);
            });
            LinearLayout test = card(body);
            text(test, "FuelPlan staat al op je horloge?", 17, INK);
            TransferActivity.connectionCheck(this, test);
        } else if (step == 2) {
            text(box, "Maak verbinding via wifi", 23, INK);
            text(box, progress.getString("name", WatchPackage.FILE), 14, ACCENT);
            text(box, "Gebruik Wear Installer 2 van Malcolm Bryant op je telefoon. Die app kan tijdens het koppelen je horloge beheren. Doe dit alleen op je eigen netwerk.", 15, MUTED);
            helperButton(box);
            line(box, "1", "Op je horloge", "Instellingen → Info horloge → Software-info. Tik vijf keer op Softwareversie.");
            line(box, "2", "Open Ontwikkelaarsopties", "Ga terug naar Instellingen. Zet ADB-foutopsporing en Draadloze foutopsporing aan.");
            line(box, "3", "Open Wear Installer 2", "Vul eerst alleen het IP-adres van je horloge in en tik op Done. Laat het poortnummer nog even weg.");
            button(box, "Verder naar koppelen", true, v -> go(3));
        } else if (step == 3) {
            text(box, "Koppel en installeer", 23, INK);
            text(box, "Al gekoppeld? Ga naar het tweede punt.", 15, MUTED);
            line(box, "1", "Pair with watch → Enable", "Kies op je horloge bij Draadloze foutopsporing ‘Nieuw apparaat koppelen’. Tik in Wear Installer 2 de zescijferige code, een spatie en de koppelpoort. Tik op Done. Deel de code met niemand.");
            line(box, "2", "Gebruik de verbindingspoort", "Na ‘Pairing successful’ ga je op je horloge één scherm terug. Vul in Wear Installer 2 bij het IP-adres de poort van dat scherm in. Die verschilt van de koppelpoort.");
            line(box, "3", "Custom APK → Downloads", "Kies " + progress.getString("name", WatchPackage.FILE) + " en tik op Install. Kies enkel het bestand voor je horloge.");
            helperButton(box);
            text(box, "Zet na je poging beide foutopsporingsopties weer uit, ook bij een fout.", 14, WARN);
            button(box, "Verder naar controle", false, v -> go(4));
        } else {
            text(box, "Controleer je horloge", 23, INK);
            text(box, "Zet Draadloze foutopsporing en ADB-foutopsporing uit. Je kan de koppeling onder Draadloze foutopsporing ook vergeten.", 16, WARN);
            text(box, "Open FuelPlan op je horloge. Controleer met bluetooth aan of beide apps elkaar vinden.", 15, INK);
            TransferActivity.connectionCheck(this, box);
            LinearLayout plan = card(body);
            text(plan, "Klaar voor je eerste plan", 20, INK);
            text(plan, "Kies Horloges → Galaxy Watch. Stuur je plan of neem de plancode over. Schakel op je horloge Autostart in voor één sport. Controleer bij je eerste training of ‘FuelPlan gestart’ verschijnt.", 16, MUTED);
            button(plan, "Terug naar FuelPlan", true, v -> {
                progress.edit().clear().apply();
                finish();
            });
            button(plan, "Installatie opnieuw bekijken", false, v -> go(1));
        }
        if (step > 1) button(body, "Vorige stap", false, v -> go(step - 1));
        if (step != 4) {
            if (step == 2 || step == 3) text(body, "Stop je hier? Zet beide foutopsporingsopties uit op je horloge.", 14, WARN);
            button(body, "Later verdergaan", false, v -> finish());
        }
    }

    private void line(LinearLayout box, String number, String title, String detail) {
        text(box, number + "   " + title, 17, INK).setPadding(0, dp(this, 15), 0, dp(this, 5));
        text(box, detail, 15, MUTED);
    }

    private void helperButton(LinearLayout box) {
        Intent installed = getPackageManager().getLaunchIntentForPackage(HELPER);
        button(box, installed == null ? "Wear Installer 2 in Google Play" : "Open Wear Installer 2", true, v -> {
            if (installed != null) launch(installed);
            else launch(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + HELPER)).setPackage("com.android.vending"));
        });
    }

    private void launch(Intent intent) {
        try { startActivity(intent); }
        catch (RuntimeException noHandler) {
            Toast.makeText(this, "Open Google Play en zoek Wear Installer 2 van Malcolm Bryant.", Toast.LENGTH_LONG).show();
        }
    }

    private void chooseDestination() {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(WatchPackage.MIME).putExtra(Intent.EXTRA_TITLE, WatchPackage.FILE);
        try { startActivityForResult(intent, EXPORT); }
        catch (RuntimeException noPicker) { error = "Kan de bestandskiezer niet openen."; render(); }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == EXPORT && result == RESULT_OK && data != null && data.getData() != null)
            save(data.getData());
    }

    private void save(Uri destination) {
        if (saving) return;
        saving = true;
        render();
        Context app = getApplicationContext();
        new Thread(() -> {
            try {
                Uri uri = destination;
                if (uri != null) WatchPackage.copy(app, uri);
                else if (Build.VERSION.SDK_INT >= 29) uri = WatchPackage.downloads(app);
                else throw new java.io.IOException();
                String file = WatchPackage.label(app, uri);
                progress.edit().putString("name", file).putInt("step", 2).apply();
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    saving = false;
                    go(2);
                });
            } catch (Exception failure) {
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    saving = false;
                    error = "Opslaan lukt niet. Controleer de vrije ruimte of kies zelf Downloads.";
                    render();
                });
            }
        }, "watch-export").start();
    }
}
