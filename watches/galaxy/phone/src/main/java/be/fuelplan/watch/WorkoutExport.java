package be.fuelplan.watch;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.Toast;
import java.io.IOException;
import java.io.OutputStream;

/** Preserve the approved plan across file-picker rotations. Ignore stale results. */
final class WorkoutExport {
    private static final int EXPORT = 0x5000;
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("garmin-export", Context.MODE_PRIVATE);
    }

    @SuppressWarnings("deprecation")
    static void request(Activity a, PhonePlan plan, boolean test) {
        if (PhoneAlarm.current(a) != null || PhoneAlarm.store(a).contains("testWatch")) {
            Toast.makeText(a, "Rond eerst de test of training op je telefoon af.", Toast.LENGTH_SHORT).show();
            return;
        }
        String title = "FuelPlan-" + (test ? "TEST" : plan.duration + "m") + "-" + plan.sport() + ".fit";
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, title);
        SharedPreferences store = prefs(a);
        int request = EXPORT | ((store.getInt("sequence", 0) + 1) & 0x0fff);
        store.edit().putInt("sequence", request).putString("link", plan.link("garmin"))
            .putBoolean("test", test).apply();
        try { a.startActivityForResult(picker, request); }
        catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
            store.edit().remove("link").remove("test").apply();
            Toast.makeText(a, "Open de bestandskiezer van je telefoon en probeer opnieuw.", Toast.LENGTH_LONG).show();
        }
    }

    static void onActivityResult(Activity a, int request, int result, Intent data) {
        if ((request & 0xfffff000) != EXPORT || request != prefs(a).getInt("sequence", -1)) return;
        SharedPreferences store = prefs(a);
        AlertPlan offer = AlertPlan.parse(store.getString("link", null));
        boolean test = store.getBoolean("test", false);
        store.edit().remove("link").remove("test").apply();
        Uri uri = data == null ? null : data.getData();
        if (result != Activity.RESULT_OK || uri == null || !"content".equals(uri.getScheme())
                || offer == null || offer.plan == null || !"garmin".equals(offer.watch)) return;
        Context app = a.getApplicationContext();
        new Thread(() -> {
            String message;
            try {
                byte[] bytes = GarminFit.workout(offer.plan, offer.cycling, test);
                try (OutputStream out = app.getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException("Geen uitvoerstream");
                    out.write(bytes);
                }
                message = (test ? "Proeftraining" : "Training") + " bewaard. Zet het bestand nu op je Garmin.";
            } catch (IOException | RuntimeException e) {
                message = "Bewaren mislukt. Controleer de tijd en kies een lokale map met voldoende ruimte.";
            }
            String text = message;
            a.runOnUiThread(() -> Toast.makeText(app, text, Toast.LENGTH_LONG).show());
        }, "GarminFitExport").start();
    }

    private WorkoutExport() {}
}
