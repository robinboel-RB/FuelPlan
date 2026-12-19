package be.fuelplan.watch;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Private phone log. Only taps during a real session can change recorded intake. */
final class Logbook {
    private static final String RUN = "run.";
    private static final String DRAFT_ID = "activeId", DRAFT = "activeEvents";
    private static final int LIMIT = 50;
    private static final Locale NL = Locale.forLanguageTag("nl-BE");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy · HH:mm", NL);
    private static final String[] FEEDBACK = {
        "Nog geen feedback", "Goed verdragen", "Maaglast", "Moeilijk om het plan te volgen"
    };

    private Logbook() {}

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences("fuelplan.logbook.v1", Context.MODE_PRIVATE);
    }

    private static List<Long> ids(SharedPreferences prefs) {
        List<Long> result = new ArrayList<>();
        for (String key : prefs.getAll().keySet()) {
            if (!key.startsWith(RUN)) continue;
            try { result.add(Long.parseLong(key.substring(RUN.length()))); }
            catch (NumberFormatException ignored) { /* Ignore unknown entries. */ }
        }
        result.sort(Collections.reverseOrder());
        return result;
    }

    private static JSONArray draft(SharedPreferences prefs, long start) throws JSONException {
        if (prefs.getLong(DRAFT_ID, 0) != start) return new JSONArray();
        return new JSONArray(prefs.getString(DRAFT, "[]"));
    }

    private static String total(int grams, int drinks, int ml) {
        if (drinks == 0) return grams == 0 ? "Geen inname genoteerd" : grams + " g genoteerd";
        String water = ml > 0 ? ml + " ml" : drinks + " keer gedronken";
        return grams > 0 ? grams + " g · " + water : water;
    }

    private static String total(JSONArray events) throws JSONException {
        int grams = 0, drinks = 0, ml = 0;
        for (int i = 0; i < events.length(); i++) {
            JSONObject item = events.getJSONObject(i);
            grams += item.getInt("grams");
            if (item.has("water")) {
                drinks++;
                ml += item.getInt("water");
            }
        }
        return total(grams, drinks, ml);
    }

    private static String time(long millis) {
        long seconds = Math.max(0, millis) / 1000;
        return String.format(NL, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }

    private static String entry(JSONObject event) throws JSONException {
        String item = event.has("water") ? (event.getInt("water") > 0 ? event.getInt("water") + " ml" : "Gedronken")
                : event.getInt("grams") + " g";
        return item + " na " + time(event.getLong("elapsed"));
    }

    private static LinearLayout row(LinearLayout parent) {
        LinearLayout row = new LinearLayout(parent.getContext());
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, Kit.dp(parent.getContext(), 8), 0, 0);
        parent.addView(row, -1, -2);
        return row;
    }

    private static Button action(LinearLayout row, String label, boolean primary, View.OnClickListener click) {
        Button button = Kit.button(row, label, primary, click);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, -2, 1f);
        if (row.getChildCount() > 1) params.setMarginStart(Kit.dp(row.getContext(), 8));
        button.setLayoutParams(params);
        return button;
    }

    static void controls(Activity a, LinearLayout parent, long startedAt, long elapsedMs) {
        PhoneAlarm.Session session = PhoneAlarm.current(a);
        if (startedAt <= 0 || elapsedMs < 0 || session == null || session.startedAt != startedAt) return;
        LinearLayout card = Kit.card(parent);
        TextView amount = Kit.text(card, "Inname", 21, Kit.ACCENT);
        amount.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        TextView latest = Kit.text(card, "", 14, Kit.MUTED);
        LinearLayout buttons = row(card);
        int ml = session.offer.plan.ml;
        Button drink = Kit.button(card, ml > 0 ? "+" + ml + " ml" : "Gedronken", false, null);
        Button undo = Kit.button(card, "Laatste inname ongedaan maken", false, null);
        Runnable refresh = () -> {
            try {
                JSONArray events = draft(store(a), startedAt);
                amount.setText(total(events));
                latest.setText(events.length() == 0 ? "Noteer alleen wat je echt hebt ingenomen."
                    : "Laatst · " + entry(events.getJSONObject(events.length() - 1)));
                undo.setVisibility(events.length() > 0 ? View.VISIBLE : View.GONE);
            } catch (JSONException e) {
                latest.setText("Je inname kon niet gelezen worden.");
                buttons.setVisibility(View.GONE);
                drink.setVisibility(View.GONE);
                undo.setVisibility(View.GONE);
            }
        };
        action(buttons, "+15 g", true, v -> record(a, startedAt, 15, null, refresh));
        action(buttons, "+30 g", true, v -> record(a, startedAt, 30, null, refresh));
        drink.setOnClickListener(v -> record(a, startedAt, 0, ml, refresh));
        undo.setOnClickListener(v -> record(a, startedAt, 0, null, refresh));
        refresh.run();
    }

    private static synchronized void record(Activity a, long start, int grams, Integer water, Runnable refresh) {
        PhoneAlarm.Session session = PhoneAlarm.current(a);
        SharedPreferences prefs = store(a);
        long elapsed = session == null ? 0 : session.elapsed();
        if (session == null || session.startedAt != start || session.interrupted
                || elapsed >= session.offer.end() || prefs.contains(RUN + start)) {
            Toast.makeText(a, "Deze training is niet meer actief.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            JSONArray events = draft(prefs, start);
            if (grams == 0 && water == null) {
                if (events.length() == 0) return;
                events.remove(events.length() - 1);
            } else {
                JSONObject entry = new JSONObject().put("elapsed", Math.max(0L, elapsed)).put("grams", grams);
                if (water != null) entry.put("water", water); // zero = confirmed drink, no volume recorded
                events.put(entry);
            }
            prefs.edit().putLong(DRAFT_ID, start).putString(DRAFT, events.toString()).apply();
            refresh.run();
        } catch (JSONException e) {
            Toast.makeText(a, "Je inname kon niet bewaard worden.", Toast.LENGTH_SHORT).show();
        }
    }

    // Only the real-session completion path calls this. Repeated delivery preserves feedback and taps.
    static synchronized void finish(Context c, long startedAt, long elapsedMs, AlertPlan offer) {
        if (startedAt <= 0 || elapsedMs < 0 || offer == null || offer.plan == null) return;
        SharedPreferences prefs = store(c);
        try {
            JSONObject data = new JSONObject()
                .put("elapsed", elapsedMs).put("duration", offer.plan.duration).put("interval", offer.plan.interval)
                .put("drink", offer.plan.drink).put("ml", offer.plan.ml).put("sport", offer.sport())
                .put("watch", offer.watch).put("events", draft(prefs, startedAt));
            save(prefs, startedAt, data, true);
        } catch (JSONException e) {
            Toast.makeText(c, "De training kon niet bewaard worden.", Toast.LENGTH_LONG).show();
        }
    }

    // TransferActivity validates each result and asks the user to confirm. FPW1 contains
    // totals, not individual event timestamps or the name of the recorded sport.
    static synchronized boolean saveWatch(Context c, long startedAt, long elapsedMs, int durationMin,
            int intervalMin, int carbs, int drinks, int mlPerDrink, int drinkInterval) {
        if (startedAt <= 0 || elapsedMs < 1000 || durationMin < 15 || durationMin > 720
                || elapsedMs > durationMin * AlertPlan.MIN || carbs < 0 || drinks < 0 || mlPerDrink < 0) return false;
        PhoneAlarm.Session other = PhoneAlarm.current(c);
        if (other != null && other.startedAt == startedAt) return false;
        try {
            JSONObject data = new JSONObject()
                    .put("elapsed", elapsedMs).put("duration", durationMin).put("interval", intervalMin)
                    .put("drink", drinkInterval).put("ml", mlPerDrink).put("watch", "galaxy")
                    .put("watchGrams", carbs).put("watchDrinks", drinks).put("events", new JSONArray());
            return save(store(c), startedAt, data, false);
        } catch (JSONException e) {
            return false;
        }
    }

    private static boolean save(SharedPreferences prefs, long startedAt, JSONObject data, boolean clearDraft) {
        String key = RUN + startedAt;
        if (prefs.contains(key)) return false;
        List<Long> sessions = ids(prefs);
        sessions.add(startedAt);
        sessions.sort(Collections.reverseOrder());
        if (sessions.indexOf(startedAt) >= LIMIT) return false;
        SharedPreferences.Editor edit = prefs.edit().putString(key, data.toString());
        if (clearDraft && prefs.getLong(DRAFT_ID, 0) == startedAt) edit.remove(DRAFT_ID).remove(DRAFT);
        for (int i = LIMIT; i < sessions.size(); i++) edit.remove(RUN + sessions.get(i));
        edit.apply();
        return true;
    }

    private static String watchLabel(String watch) {
        switch (watch) {
            case "coros": return "COROS";
            case "garmin": return "Garmin";
            case "galaxy": return "Galaxy Watch";
            case "other": return "Ander horloge";
            default: return "Telefoon";
        }
    }

    private static String details(JSONObject data) throws JSONException {
        int duration = data.getInt("duration"), interval = data.getInt("interval");
        // Schedule excludes a reminder at the finish. Actual intake comes solely from the event list.
        int planned = interval > 0 ? (duration - 1) / interval * 30 : 0;
        StringBuilder text = new StringBuilder("Plan voor ").append(duration).append(" min");
        if (interval > 0) text.append(" · ").append(planned).append(" g\n30 g om de ").append(interval).append(" min");
        int drink = data.optInt("drink"), ml = data.optInt("ml");
        if (drink > 0 && drink < duration) {
            text.append("\n").append(ml > 0 ? ml + " ml bij dorst" : "Dorstcheck").append(" om de ")
                    .append(drink).append(" min");
        } else if (interval == 0) text.append(" · geen seintjes gepland");
        JSONArray events = data.getJSONArray("events");
        for (int i = 0; i < events.length(); i++) text.append('\n').append(entry(events.getJSONObject(i)));
        return text.toString();
    }

    private static String feedback(JSONObject data) {
        int index = data.optInt("feedback", 0);
        return FEEDBACK[index < 0 || index >= FEEDBACK.length ? 0 : index];
    }

    private static void editFeedback(Activity a, String key, JSONObject data, Button label) {
        Kit.dialog(a).setTitle("Hoe voelde het?").setItems(FEEDBACK, (dialog, index) -> {
            SharedPreferences prefs = store(a);
            if (!prefs.contains(key)) return;
            try {
                data.put("feedback", index);
                prefs.edit().putString(key, data.toString()).apply();
                label.setText(feedback(data));
            } catch (JSONException e) {
                Toast.makeText(a, "Feedback bewaren is mislukt.", Toast.LENGTH_SHORT).show();
            }
        }).setNegativeButton("Annuleren", null).show();
    }

    private static void remove(Activity a, LinearLayout list, String key) {
        Kit.dialog(a).setTitle("Training wissen?")
            .setMessage("Je wist deze training, je inname en je feedback op deze telefoon.")
            .setNegativeButton("Annuleren", null)
            .setPositiveButton("Wissen", (dialog, which) -> {
                store(a).edit().remove(key).apply();
                list.removeAllViews();
                populate(a, list);
            }).show();
    }

    private static void share(Activity a, String text) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        try {
            a.startActivity(Intent.createChooser(send, "Training delen"));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(a, "Geen app gevonden om je training te delen.", Toast.LENGTH_SHORT).show();
        }
    }

    static void render(Activity a, LinearLayout parent) {
        Kit.text(parent, "Je laatste 50 trainingen op deze telefoon. Polstests tellen niet mee.", 14, Kit.MUTED);
        LinearLayout list = new LinearLayout(a);
        list.setOrientation(LinearLayout.VERTICAL);
        parent.addView(list, -1, -2);
        populate(a, list);
    }

    private static void populate(Activity a, LinearLayout list) {
        SharedPreferences prefs = store(a);
        List<Long> sessions = ids(prefs);
        if (sessions.isEmpty()) {
            LinearLayout empty = Kit.hero(list);
            Kit.text(empty, "Nog geen trainingen bewaard.", 20, Kit.INK);
            Kit.text(empty, "Na je eerste training zie je hier je actieve tijd en bevestigde innames.", 15, Kit.MUTED);
            return;
        }
        long totalMs = 0;
        int valid = 0;
        for (long start : sessions) {
            try {
                long millis = new JSONObject(prefs.getString(RUN + start, "{}")).getLong("elapsed");
                if (millis >= 0 && millis <= 720 * AlertPlan.MIN) { totalMs += millis; valid++; }
            } catch (JSONException ignored) { /* Keep damaged entries available below. */ }
        }
        if (valid > 0) {
            LinearLayout total = Kit.hero(list);
            Kit.kicker(total, valid == 1 ? "1 training" : valid + " trainingen", Kit.MUTED);
            Kit.text(total, time(totalMs) + " actief", 25, Kit.ACCENT);
        }
        for (long start : sessions) {
            String key = RUN + start;
            LinearLayout card = Kit.card(list);
            String date = DATE.format(Instant.ofEpochMilli(start).atZone(ZoneId.systemDefault()));
            Kit.text(card, date, 15, Kit.MUTED);
            try {
                JSONObject data = new JSONObject(prefs.getString(key, "{}"));
                JSONArray events = data.getJSONArray("events");
                String summary = (data.has("sport") ? data.getString("sport") + " · " : "")
                        + time(data.getLong("elapsed")) + " actief · " + watchLabel(data.optString("watch"));
                String taken = data.has("watchGrams")
                        ? total(data.getInt("watchGrams"), data.getInt("watchDrinks"), data.getInt("watchDrinks") * data.getInt("ml"))
                        : total(events);
                String plan = details(data);
                Kit.text(card, summary, 18, Kit.INK);
                Kit.text(card, taken, 16, Kit.ACCENT);
                LinearLayout more = new LinearLayout(a);
                more.setOrientation(LinearLayout.VERTICAL);
                more.setPadding(0, Kit.dp(a, 12), 0, 0);
                more.setVisibility(View.GONE);
                Button toggle = Kit.button(card, "Details en feedback", false, null);
                toggle.setOnClickListener(v -> {
                    boolean show = more.getVisibility() == View.GONE;
                    more.setVisibility(show ? View.VISIBLE : View.GONE);
                    toggle.setText(show ? "Details sluiten" : "Details en feedback");
                });
                card.addView(more, -1, -2);
                Kit.text(more, plan, 15, Kit.MUTED);
                Kit.text(more, "Hoe voelde het?", 16, Kit.INK);
                Button label = Kit.button(more, feedback(data), false, null);
                label.setOnClickListener(v -> editFeedback(a, key, data, label));
                LinearLayout actions = row(more);
                action(actions, "Delen", false, v -> share(a, "FuelPlan · " + date + "\n" + summary
                    + "\n" + taken + "\n" + plan + "\n" + feedback(data)));
                action(actions, "Wissen", false, v -> remove(a, list, key)).setTextColor(Kit.WARN);
            } catch (JSONException e) {
                Kit.text(card, "Deze training is niet leesbaar.", 15, Kit.WARN);
                Kit.button(card, "Wissen", false, v -> remove(a, list, key));
            }
        }
    }
}
