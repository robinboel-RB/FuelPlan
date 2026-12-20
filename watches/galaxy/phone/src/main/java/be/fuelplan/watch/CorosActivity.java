package be.fuelplan.watch;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import androidx.browser.customtabs.CustomTabsIntent;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import static be.fuelplan.watch.Kit.*;

/** Private Android planner route. Only the confirmation button may create a workout. */
public final class CorosActivity extends Activity {
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private CorosVault vault;
    private PhonePlan plan;
    private int region;
    private volatile boolean closed;
    private volatile CorosLogin listener;
    private boolean busy;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        vault = new CorosVault(this);
        plan = HomeActivity.savedPlan(this);
        region = Math.max(0,vault.region());
        show("");
    }

    private boolean current() {
        return !closed && plan.code().equals(getIntent().getStringExtra("code")) &&
            plan.cycling == getIntent().getBooleanExtra("cycling",false) && Watches.available(this,plan);
    }

    @Override protected void onDestroy() {
        closed = true;
        CorosLogin login = listener;
        if (login != null) login.close();
        super.onDestroy();
    }

    private void show(String status) {
        if (closed) return;
        ScrollView root = new ScrollView(this);
        root.setBackgroundColor(BG);
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int p = dp(this,16);
        body.setPadding(p,p,p,p);
        root.addView(body);
        insets(root);
        setContentView(root);
        LinearLayout main = hero(body);
        kicker(main,"COROS   /   " + CorosGateway.REGIONS[region],ACCENT);
        if (!status.isEmpty()) text(main,status,16,WARN);
        if (busy) {
            button(main,"Terug naar FuelPlan",false,v -> finish());
            return;
        }
        boolean connected = vault.region() >= 0;
        boolean pending = vault.pending();
        if (pending) {
            text(main,"Controleer eerst of de training al in COROS staat. Opnieuw sturen kan een dubbele training maken.",16,INK);
            Intent open = getPackageManager().getLaunchIntentForPackage("com.yf.smart.coros.dist");
            if (open != null) button(main,"Open COROS",true,v -> {
                try { startActivity(open); } catch (android.content.ActivityNotFoundException e) { show("Open COROS op je telefoon."); }
            });
            button(main,"Ik heb COROS gecontroleerd",false,v -> run("Even geduld…",() -> {
                if (!vault.check(false)) throw new java.io.IOException();
                return "";
            }));
        } else if (!current()) {
            text(main,"Controleer je plan of stop de actieve training of polstest.",17,INK);
        } else {
            WatchSchedule schedule = new WatchSchedule(plan);
            text(main,plan.sport() + "  ·  " + plan.duration + " min",24,INK);
            text(main,schedule.blocks(),17,ACCENT);
            text(main,"Bij elke blokwissel krijg je een trainingssignaal. Onthoud zelf wat je neemt. Geen tempodoel of voedingsbericht op het horloge.",15,MUTED);
            if (!connected) {
                text(main,"Kies je accountregio. Je meldt je via het beveiligde COROS-inlogvenster aan. Sluit het daarna. Bij verlopen toegang meld je je opnieuw aan. FuelPlan bewaart de toegang versleuteld op deze telefoon. Koppelen verstuurt nog geen plan.",15,INK);
                button(main,"Regio kiezen",false,v -> dialog(this).setTitle("COROS-regio")
                    .setItems(CorosGateway.REGIONS,(d,i) -> { region = i; show(""); }).show());
                button(main,"COROS koppelen",true,v -> run("Meld je aan bij COROS en sluit daarna het venster.",this::link));
            } else {
                button(main,"Naar kalender",true,v -> pickDate());
                button(main,"Naar bibliotheek",false,v -> confirm(null));
            }
            LinearLayout cues = card(body);
            kicker(cues,"JOUW MOMENTEN",ACCENT);
            text(cues,schedule.times(),16,INK);
        }
        text(body,"Synchroniseer de kalender in COROS of kies Send to Device in de bibliotheek. Controleer de blokken op je horloge. Zet Auto Advance aan. Zet Nutrition Alert en de telefoontimer uit. Start de training op je horloge.",15,MUTED);
        if (connected) button(body,"COROS loskoppelen",false,v -> dialog(this)
            .setMessage("Verwijder de toegang op deze telefoon. Trainingen in COROS blijven bewaard.")
            .setPositiveButton("Loskoppelen",(d,w) -> run("Loskoppelen…",() -> { vault.forget(); return "Lokaal losgekoppeld."; }))
            .setNegativeButton("Annuleren",null).show());
        button(body,"Terug naar FuelPlan",false,v -> finish());
    }

    private void pickDate() {
        LocalDate now = LocalDate.now();
        ZoneId zone = ZoneId.systemDefault();
        DatePickerDialog picker = new DatePickerDialog(this,(view,y,m,d) -> confirm(LocalDate.of(y,m+1,d)),
                now.getYear(),now.getMonthValue()-1,now.getDayOfMonth());
        picker.getDatePicker().setMinDate(now.atStartOfDay(zone).toInstant().toEpochMilli());
        picker.getDatePicker().setMaxDate(now.plusDays(90).atStartOfDay(zone).toInstant().toEpochMilli());
        picker.show();
    }

    private void confirm(LocalDate date) {
        String destination = date == null ? "bibliotheek" : "kalender op " + date.format(DateTimeFormatter.ofPattern("dd-MM-yyyy"));
        dialog(this).setTitle("Training toevoegen aan COROS?")
            .setMessage(plan.sport() + " · " + plan.duration + " min · " + destination +
                "\n\nStuur sport, titel, tijdsblokken en eet- en drinkritme naar je account. Dit maakt één nieuwe training zonder intensiteitsdoel. Controleer daarna de synchronisatie.")
            .setNegativeButton("Annuleren",null)
            .setPositiveButton("Stuur zonder intensiteitsdoel",(d,w) -> run("COROS controleren en training versturen…",() -> {
                if (!current() || vault.pending()) throw new java.io.IOException();
                CorosGateway gateway = new CorosGateway(region);
                gateway.send(vault.access(gateway),plan,date,() -> current() && !vault.pending() && vault.check(true));
                return "COROS heeft geantwoord. Controleer je " + destination + " en synchroniseer je horloge.";
            })).show();
    }

    private String link() throws Exception {
        if (!current() || vault.region() >= 0) throw new java.io.IOException();
        CorosGateway gateway = new CorosGateway(region);
        String client = vault.client(gateway);
        try (CorosLogin login = new CorosLogin()) {
            listener = login;
            if (closed) return "";
            Uri uri = login.url(gateway,client);
            runOnUiThread(() -> {
                if (closed || isFinishing()) { login.close(); return; }
                try { new CustomTabsIntent.Builder().build().launchUrl(this,uri); }
                catch (RuntimeException unavailable) { login.close(); }
            });
            String code = login.awaitCode();
            if (closed) return "";
            org.json.JSONObject data = gateway.token(client,code,login.verifier);
            if (!closed) vault.save(data);
            return "Gekoppeld. Kies waar je de training wilt bewaren.";
        } finally { listener = null; }
    }

    private interface Work { String perform() throws Exception; }
    private void run(String status,Work work) {
        if (busy || closed) return;
        busy = true;
        show(status);
        IO.execute(() -> {
            if (closed) return;
            String message;
            try { message = work.perform(); }
            catch (CorosGateway.Unsupported e) { message = "Deze COROS-koppeling ondersteunt dit schema niet. Gebruik de handmatige stappen."; }
            catch (CorosGateway.UnknownResult e) { message = "Geen betrouwbare bevestiging. FuelPlan probeert het niet automatisch opnieuw."; }
            catch (CorosGateway.LoginRequired e) {
                try { vault.forget(); } catch (java.io.IOException ignored) { }
                message = "Meld je opnieuw aan bij COROS.";
            }
            catch (Exception e) { message = "Niet gelukt. Controleer je plan, je verbinding en de COROS-regio. Koppel zo nodig opnieuw."; }
            String result = message;
            runOnUiThread(() -> { busy = false; show(result); });
        });
    }
}
