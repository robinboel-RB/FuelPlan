package be.fuelplan.watch;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.text.format.DateUtils;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.function.Consumer;

import static be.fuelplan.watch.Kit.*;

/** A route is a local guide preference. Only a user-confirmed test is a receipt. */
final class Watches {
    private static final String[] IDS = {"galaxy", "garmin", "coros", "other"};
    private static final String[] NAMES = {"Galaxy Watch", "Garmin", "COROS", "Ander horloge"};

    static boolean available(Context context, PhonePlan plan) {
        PhonePlan current = HomeActivity.savedPlan(context);
        return current.total() > 0 && current.cycling == plan.cycling &&
            current.code().equals(plan.code()) && PhoneAlarm.current(context) == null &&
            !PhoneAlarm.store(context).contains("testWatch");
    }

    static void sendPlan(Activity a, PhonePlan plan, boolean coros) {
        if (!available(a, plan)) {
            Toast.makeText(a, "Controleer je huidige plan of stop de actieve sessie.", Toast.LENGTH_LONG).show();
            return;
        }
        a.startActivity(new Intent(a, coros ? CorosActivity.class : GarminActivity.class)
                .putExtra("code", plan.code()).putExtra("cycling", plan.cycling));
    }

    static boolean viaPhone(Context c, String watch) {
        return "other".equals(watch) || c.getSharedPreferences("watch-guides", Context.MODE_PRIVATE)
                .getBoolean("phone." + watch, false);
    }

    static void viaPhone(Context c, String watch, boolean selected) {
        if (AlertPlan.validWatch(watch) && !"other".equals(watch))
            c.getSharedPreferences("watch-guides", Context.MODE_PRIVATE)
                .edit().putBoolean("phone." + watch, selected).apply();
    }

    static void review(Activity a, PhonePlan plan) {
        a.startActivity(new Intent(a, TransferActivity.class)
            .setAction(Intent.ACTION_VIEW).setData(Uri.parse(plan.transfer()))
            .putExtra("cycling", plan.cycling));
    }

    private static void reviewResult(Activity a, PhonePlan plan) {
        a.startActivity(new Intent(a, TransferActivity.class)
            .setAction(Intent.ACTION_VIEW).setData(Uri.parse(plan.transfer())).putExtra("result", true));
    }

    static void render(Activity a, LinearLayout parent, String watch, PhonePlan plan,
                       boolean busy, Consumer<String> select, Runnable test) {
        render(a, parent, watch, plan, busy, select, test, () -> {});
    }

    static void render(Activity a, LinearLayout parent, String watch, PhonePlan plan,
                       boolean busy, Consumer<String> select, Runnable test, Runnable editPlan) {
        boolean locked = busy || PhoneAlarm.store(a).contains("testWatch");
        boolean chosen = AlertPlan.validWatch(watch);
        LinearLayout picker = chosen ? card(parent) : hero(parent);
        if (!chosen) {
            kicker(picker, "AAN DE SLAG", ACCENT);
            text(picker, "Kies je horloge", 26, INK);
            text(picker, "Stel je seintjes in voor de sport die je gaat doen.", 16, MUTED);
        } else kicker(picker, "MIJN HORLOGE", MUTED);
        boolean stack = a.getResources().getConfiguration().fontScale > 1.25f;
        LinearLayout buttons = null;
        for (int i = 0; i < IDS.length; i++) {
            if (i % 2 == 0 || stack) buttons = row(picker, 6);
            String id = IDS[i];
            boolean active = id.equals(watch);
            Button option = choice(buttons, NAMES[i], active, v -> {
                if (!active && !locked) select.accept(id);
            });
            option.setEnabled(!locked);
            if (locked && !active) option.setAlpha(.5f);
        }
        if (locked) {
            text(picker, "Rond eerst de lopende training of polstest op je telefoon af.", 15, WARN);
            return;
        }
        if (!chosen) {
            button(picker, "Galaxy Watch installeren", true, v -> {
                select.accept("galaxy");
                WatchInstallActivity.open(a);
            });
            // Connection status is queried only after an explicit tap.
            TransferActivity.connectionCheck(a, picker);
            return;
        }

        if ("other".equals(watch)) {
            mirrored(a, parent, watch, test, editPlan);
            return;
        }
        LinearLayout onWatch = column(parent), phone = column(parent);
        if ("galaxy".equals(watch)) galaxy(a, onWatch, plan, editPlan);
        else independent(a, onWatch, watch, plan, editPlan);
        mirrored(a, phone, watch, test, editPlan);
        LinearLayout routes = row(picker, 12);
        routes.setBackground(bg(a, 0x7f061512, 0xff35504a, 30));
        int gap = dp(a, 4);
        routes.setPadding(gap, gap, gap, gap);
        Consumer<Boolean> switchTo = new Consumer<Boolean>() {
            @Override public void accept(Boolean viaPhone) {
                routes.removeAllViews();
                choice(routes, "Op horloge", !viaPhone, v -> {
                    viaPhone(a, watch, false);
                    accept(false);
                });
                choice(routes, "Via telefoon", viaPhone, v -> {
                    viaPhone(a, watch, true);
                    accept(true);
                });
                onWatch.setVisibility(viaPhone ? View.GONE : View.VISIBLE);
                phone.setVisibility(viaPhone ? View.VISIBLE : View.GONE);
            }
        };
        switchTo.accept(viaPhone(a, watch));
    }

    private static void galaxy(Activity a, LinearLayout parent, PhonePlan plan, Runnable editPlan) {
        LinearLayout main = hero(parent);
        kicker(main, "GALAXY WATCH   /   WEAR OS", ACCENT);
        if (plan.total() > 0) {
            text(main, plan.sport() + "  ·  " + plan.duration + " min", 23, INK);
            text(main, count(plan) + "  ·  Laat de telefoontimer uit.", 15, MUTED);
            button(main, "Plan naar Galaxy Watch", true, v -> review(a, plan));
            text(main, "Of neem de plancode over op je horloge.", 14, MUTED).setPadding(0, dp(a, 16), 0, dp(a, 4));
            text(main, plan.code(), 28, ACCENT).setTextIsSelectable(true);
            button(main, "Plan aanpassen", false, v -> editPlan.run());
        } else empty(main, editPlan);
        LinearLayout install = card(parent);
        text(install, "Staat FuelPlan op je horloge?", 19, INK);
        button(install, "Galaxy Watch installeren", plan.total() == 0, v -> WatchInstallActivity.open(a));
        TransferActivity.connectionCheck(a, install);
        if (plan.total() > 0) {
            LinearLayout guide = card(parent);
            kicker(guide, "BIJ DE EERSTE TRAINING", MUTED);
            step(guide, 1, "Bevestig het plan", "Tik op Overnemen → Autostart → " + plan.sport() + ". Geef toegang tot activiteit en meldingen.");
            step(guide, 2, "Start je sport op je horloge", "Controleer of ‘FuelPlan gestart’ verschijnt. Pauzeer en hervat ook in FuelPlan.");
            step(guide, 3, "Bekijk je resultaat", "Stop je sport en controleer of de timer ook stopt. Kies Deel resultaat op je horloge.");
            text(guide, "Ontbreekt de startmelding? Kijk of de timer loopt. Start hem zo nodig zelf op je horloge.", 14, MUTED);
        }
        button(parent, "Resultaat van horloge halen", false, v -> reviewResult(a, plan));
    }

    private static String count(PhonePlan plan) {
        return plan.total() + (plan.total() == 1 ? " seintje" : " seintjes");
    }

    private static void empty(LinearLayout main, Runnable editPlan) {
        text(main, "Nog geen seintjes", 23, INK);
        text(main, "Controleer op Home je leeftijd, de duur en het ritme. Zet een vorig schema op je horloge uit.", 15, MUTED);
        button(main, "Naar mijn plan", true, v -> editPlan.run());
    }

    private static void independent(Activity a, LinearLayout parent, String id, PhonePlan plan, Runnable editPlan) {
        boolean coros = "coros".equals(id);
        String brand = coros ? "COROS" : "Garmin";
        WatchSchedule schedule = new WatchSchedule(plan);
        LinearLayout main = hero(parent);
        kicker(main, brand.toUpperCase(java.util.Locale.ROOT) + "   /   " + plan.sport().toUpperCase(java.util.Locale.ROOT), ACCENT);
        if (plan.total() == 0) {
            empty(main, editPlan);
            if (!coros) garminOptions(a, parent, plan);
            else if (new CorosVault(a).region() >= 0)
                button(main,"COROS beheren",false,v -> a.startActivity(new Intent(a,CorosActivity.class)));
            return;
        }
        boolean regular = schedule.cadence > 0;
        text(main, regular ? "Om de " + schedule.cadence + " min" : "Training met tijdsblokken", 24, INK);
        text(main, plan.duration + " min  ·  " + count(plan) + "  ·  Eerste na " + schedule.marks.get(0) + " min", 15, MUTED);
        if (plan.count() > 0) text(main, "30 g  ·  om de " + plan.interval + " min", 17, ACCENT);
        if (plan.drinks() > 0) text(main, (plan.ml > 0 ? plan.ml + " ml bij dorst" : "Dorstcheck") +
                "  ·  om de " + plan.drink + " min", 17, DRINK);
        text(main, "Start en pauzeer op je horloge. Laat de telefoontimer uit.", 15, MUTED);
        button(main, "Plan naar " + brand, true, v -> sendPlan(a, plan, coros));
        text(main, coros ? "Naar je COROS-kalender of bibliotheek. Synchroniseer daarna met je horloge." :
            "Via Garmin Connect naar het FuelPlan-veld of Solo. Bevestig op je horloge.", 14, MUTED);
        button(main, "Plan aanpassen", false, v -> editPlan.run());

        text(parent, "Zelf instellen als alternatief", 18, INK);
        text(parent, "Gebruik maar één methode. Zet een vorig voedingsalarm uit.", 14, MUTED);
        if (regular) {
            LinearLayout alarm = card(parent);
            kicker(alarm, "EENMALIG OP JE HORLOGE", ACCENT);
            step(alarm, 1, "Open " + (coros ? (plan.cycling ? "Road Bike" : "Run") : plan.sport()),
                coros ? "Kies Activity Alert → Nutrition Alert." :
                        "Kies in je activiteitsinstellingen Waarschuwingen → Tijd → Terugkerend.");
            step(alarm, 2, "Kies " + schedule.cadence + " min",
                schedule.sameCue ? "Elk signaal betekent hetzelfde. " + schedule.cues.get(0) + "." :
                schedule.rhythm());
            step(alarm, 3, "Start je gewone activiteit",
                "Het alarm volgt je sportprofiel. Sla een seintje op de finish over en controleer het interval bij een nieuw plan.");
            LinearLayout alternative = expand(parent, "Geen tijdalarm op mijn horloge");
            workout(a, alternative, id, schedule);
        } else workout(a, parent, id, schedule);

        LinearLayout times = expand(parent, plan.total() == 1 ? "Gepland seintje" : "Alle " + count(plan));
        text(times, schedule.times(), 16, INK).setTextIsSelectable(true);
        text(times, "Een seintje telt nooit automatisch als inname. Haal gemiste porties niet in.", 14, MUTED);
        if (!coros) garminOptions(a, parent, plan);

        LinearLayout check = expand(parent, "Eerst testen op je " + brand);
        text(check, regular ?
                "Stel het alarm tijdelijk in op 5 min. Start je sport en controleer de trilling. Zet het daarna terug op " + schedule.cadence + " min." :
                "Maak een proeftraining met twee blokken van één minuut. Controleer bij de wissel de trilling en of het volgende blok vanzelf start.", 15, INK);
        text(check, "Stop en verwijder de proefactiviteit. Geen seintje? Controleer trillingen, Niet storen, je sportprofiel en de opgeslagen tijden. Kies anders Via telefoon voor de polstest.", 15, MUTED);
    }

    private static void workout(Activity a, LinearLayout parent, String id, WatchSchedule schedule) {
        PhonePlan plan = schedule.plan;
        boolean coros = "coros".equals(id);
        String brand = coros ? "COROS" : "Garmin Connect";
        String sport = coros ? (plan.cycling ? "Bike" : "Run") : plan.sport();
        LinearLayout set = card(parent);
        kicker(set, "EENMALIG IN " + brand.toUpperCase(java.util.Locale.ROOT), ACCENT);
        text(set, schedule.title(), 20, INK);
        text(set, "Neem deze blokduren in volgorde over.", 15, MUTED);
        text(set, schedule.blocks(), 21, ACCENT).setTextIsSelectable(true);
        button(set, "Kopieer blokken en momenten", false, v -> {
            String content = schedule.title() + "\n" + schedule.blocks() + "\n\n" + schedule.times();
            try {
                a.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("FuelPlan", content));
                Toast.makeText(a, "Gekopieerd als tekst. Neem de blokken zelf over in " + brand + ".", Toast.LENGTH_LONG).show();
            } catch (RuntimeException unavailable) {
                Toast.makeText(a, "Kopiëren lukt niet. Neem de tijden hierboven over.", Toast.LENGTH_SHORT).show();
            }
        });
        step(set, 1, "Maak een training",
            (coros ? "Profile → Workout Library → Create → " : "Meer → Training en planning → Workouts → Maak workout → ") + sport + ".");
        companion(a, set, id);
        step(set, 2, "Voeg de blokken toe",
            (coros ? "Kies Training → Time en laat de intensiteit op Not set. " : "Kies per stap een duur op tijd, zonder intensiteitsdoel. ") +
            (schedule.repeats > 1 ? "Herhaal de reeks tussen haakjes " + schedule.repeats + " keer in totaal. " : "") +
            "Laat extra rust en opwarming weg.");
        step(set, 3, "Stuur naar je horloge", (coros ? "Save → Send to Device. " : "Bewaar en kies Verzenden naar toestel. Synchroniseer. ") +
                "Controleer de blokken en de totale duur van " + plan.duration + " min.");
        step(set, 4, "Start de bewaarde training", (coros ? "Open Workouts. Zet Auto Advance aan en Nutrition Alert uit." :
                "Open " + sport + " → Training → Workouts. Zet losse tijdwaarschuwingen uit.") +
                " Tik op Start. Controleer de tijden bij elke blokwissel, ook na een pauze.");
        text(set, "Je horloge geeft het signaal bij een wissel. Je porties vind je in FuelPlan. De laatste stap eindigt zonder extra portie.", 14, MUTED);
    }

    private static void garminOptions(Activity a, LinearLayout parent, PhonePlan plan) {
        LinearLayout fit = expand(parent, "Training als FIT-bestand");
        text(fit, "Voor Garmin met ondersteuning voor workouts via USB. Een computer is nodig voor de overdracht.", 15, INK);
        if (plan.total() > 0) button(fit, "Bewaar Garmin-training (.fit)", true, v -> WorkoutExport.request(a, plan, false));
        button(fit, "Bewaar test van 2 min (.fit)", plan.total() == 0, v -> WorkoutExport.request(a, plan, true));
        step(fit, 1, "Zet het bestand op je Garmin", "Sluit je horloge via USB aan op een computer. Kopieer de FIT naar GARMIN/NewFiles en koppel veilig los.");
        step(fit, 2, "Start op je horloge", "Open " + plan.sport() + " → Training → Workouts. Kies FuelPlan " +
                (plan.total() > 0 ? plan.duration + "m of FuelPlan " : "") + "TEST. Controleer de stappen en tik op Start.");
        text(fit, "De test toont na één minuut ‘TEST signaal’. Controleer de trilling en verwijder de proefactiviteit. Laat andere alarmen uit.", 15, MUTED);
        LinearLayout iq = expand(parent, "Ik heb het Connect IQ-veld");
        text(iq, "Het FuelPlan-veld is een aparte test voor de Forerunner 255, 265 en 965. Het staat nog niet in de Connect IQ Store.", 15, MUTED);
        text(iq, "Plancode " + plan.sport().toLowerCase(java.util.Locale.ROOT), 15, INK);
        text(iq, plan.total() == 0 ? "0" : plan.code(), 26, ACCENT).setTextIsSelectable(true);
        text(iq, "Voeg het veld toe in je sportprofiel. Vul bij de veldinstellingen de code voor je sport in en schakel Waarschuwingen → Connect IQ → FuelPlan in. Start daarna je gewone activiteit.", 15, INK);
        text(iq, "Ontbreken de instellingen? Controleer of het veld voor jouw model geïnstalleerd is. Code 1 test de trilling na één minuut. Vul daarna je eigen code in. Code 0 zet het veld uit. Gebruik het veld los van de FIT-training.", 14, MUTED);
    }

    private static void mirrored(Activity a, LinearLayout parent, String watch, Runnable test, Runnable editPlan) {
        LinearLayout main = hero(parent);
        kicker(main, "VIA JE TELEFOON", ACCENT);
        text(main, "Controleer op je pols", 22, INK);
        long when = PhoneAlarm.confirmedAt(a, watch);
        boolean ready = PhoneAlarm.ready(a);
        text(main, when > 0 ? "Zelf bevestigd op " + DateUtils.formatDateTime(a, when,
                DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_SHOW_TIME | DateUtils.FORMAT_SHOW_YEAR)
                : "Nog niet getest", 15, when > 0 ? ACCENT : MUTED);
        text(main, "Bij deze keuze start je op de telefoon. Hou die in de buurt met bluetooth aan. Zet de andere voedingstimer op je horloge uit.", 15, MUTED);
        if ("other".equals(watch)) text(main, "Je horloge moet appmeldingen ondersteunen tijdens het sporten. Test opnieuw als je van toestel wisselt.", 14, WARN);

        LinearLayout setup = card(parent);
        if ("garmin".equals(watch)) {
            step(setup, 1, "Open Garmin Connect", "Controleer je verbinding bij Meer → Garmin-toestellen. Ga naar Meer → Instellingen → Meldingen → App-meldingen en zet FuelPlan aan.");
            companion(a, setup, watch);
            step(setup, 2, "Tijdens een activiteit", "Zet Slimme meldingen → Apps aan, ook tijdens je activiteit. Controleer Niet storen.");
        } else if ("coros".equals(watch)) {
            step(setup, 1, "Open COROS", "Kies Profiel → je horloge → Meldingen. Zet FuelPlan of Other aan. Geef COROS toegang tot meldingen en laat de app op de achtergrond werken.");
            companion(a, setup, watch);
            step(setup, 2, "Tijdens een activiteit", "Kies System → Workout Interface → Msg. & Call Alerts → On. De eerste PACE toont geen berichten tijdens een training.");
        } else if ("galaxy".equals(watch)) {
            step(setup, 1, "Open Galaxy Wearable", "Ga naar Horloge-instellingen → Meldingen → App-meldingen. Zet FuelPlan aan.");
            companion(a, setup, watch);
            step(setup, 2, "Controleer de weergave", "Kies indien nodig ‘Altijd weergeven op beide’. Zet Niet storen en de slaapstand uit.");
        } else {
            step(setup, 1, "Open de app van je horloge", "Koppel je toestel en laat de app meldingen naar je horloge doorsturen. Kies FuelPlan bij App-meldingen.");
            step(setup, 2, "Controleer de sportmodus", "Laat berichten ook tijdens een activiteit toe. Zet Niet storen en de slaapstand uit.");
        }
        step(setup, 3, "Doe de polstest", "Start je sportactiviteit. Plan de test, vergrendel je telefoon en lees na 30 seconden de code op je horloge.");
        if (!ready) text(setup, "Controleer eerst de rechten op het testscherm.", 14, WARN);
        button(setup, "Test op mijn horloge", true, view -> test.run());
        button(setup, "Naar mijn plan", false, v -> editPlan.run());
        LinearLayout help = expand(parent, "Geen melding ontvangen?");
        text(help, "Kijk of FuelPlan meldingen mag sturen en exacte alarmen mag gebruiken. Controleer bluetooth en batterijbesparing. Probeer eerst in rust en daarna tijdens een activiteit.", 15, INK);
        text(help, "Vul de code enkel in als je die op je horloge zag. De app kan zelf niet zien of je horloge trilde.", 14, MUTED);
    }

    private static void step(LinearLayout parent, int n, String title, String detail) {
        Context c = parent.getContext();
        TextView heading = text(parent, n + "   " + title, 17, INK);
        heading.setPadding(0, dp(c, 12), 0, dp(c, 4));
        heading.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        text(parent, detail, 15, MUTED);
    }

    private static LinearLayout column(LinearLayout parent) {
        LinearLayout contents = new LinearLayout(parent.getContext());
        contents.setOrientation(LinearLayout.VERTICAL);
        parent.addView(contents, -1, -2);
        return contents;
    }

    private static LinearLayout row(LinearLayout parent, int margin) {
        LinearLayout buttons = column(parent);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        ((LinearLayout.LayoutParams) buttons.getLayoutParams()).topMargin = dp(parent.getContext(), margin);
        return buttons;
    }

    private static LinearLayout expand(LinearLayout parent, String label) {
        Button trigger = button(parent, label, false, null);
        LinearLayout details = column(parent);
        details.setVisibility(View.GONE);
        details.setPadding(0, dp(parent.getContext(), 12), 0, dp(parent.getContext(), 4));
        trigger.setOnClickListener(v -> {
            boolean open = details.getVisibility() != View.VISIBLE;
            details.setVisibility(open ? View.VISIBLE : View.GONE);
            trigger.setText(open ? label + "  −" : label);
            if (open) details.post(() -> details.requestRectangleOnScreen(
                new android.graphics.Rect(0, 0, details.getWidth(), Math.min(dp(parent.getContext(), 220), details.getHeight()))));
        });
        return details;
    }

    private static void companion(Activity a, LinearLayout parent, String watch) {
        String id = "garmin".equals(watch) ? "com.garmin.android.apps.connectmobile" :
            "coros".equals(watch) ? "com.yf.smart.coros.dist" : "com.samsung.android.app.watchmanager";
        String name = "garmin".equals(watch) ? "Garmin Connect" :
            "coros".equals(watch) ? "COROS" : "Galaxy Wearable";
        Intent launch = a.getPackageManager().getLaunchIntentForPackage(id);
        button(parent, launch != null ? "Open " + name : name + " in Google Play", false, v -> {
            try {
                a.startActivity(launch != null ? launch : new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + id)));
            } catch (android.content.ActivityNotFoundException | SecurityException e) {
                Toast.makeText(a, "Open " + name + " via je appoverzicht of zoek de app in Google Play.", Toast.LENGTH_LONG).show();
            }
        });
    }

    static void onActivityResult(Activity a, int request, int result, Intent data) {
        WorkoutExport.onActivityResult(a, request, result, data);
    }
}
