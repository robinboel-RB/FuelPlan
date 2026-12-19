package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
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

    private static int total(JSONArray events) throws JSONException {
        int grams = 0;
        for (int i = 0; i < events.length(); i++) grams += events.getJSONObject(i).getInt("grams");
        return grams;
    }

    private static String time(long millis) {
        long seconds = Math.max(0, millis) / 1000;
        return String.format(NL, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }

    private static String entry(JSONObject event) throws JSONException {
        return event.getInt("grams") + " g na " + time(event.getLong("elapsed"));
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
        if (startedAt <= 0 || elapsedMs < 0) return;
        LinearLayout card = Kit.card(parent);
        TextView amount = Kit.text(card, "Inname", 21, Kit.ACCENT);
        amount.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        TextView latest = Kit.text(card, "", 14, Kit.MUTED);
        LinearLayout buttons = row(card);
        Button undo = Kit.button(card, "Laatste inname ongedaan maken", false, null);
        Runnable refresh = () -> {
            try {
                JSONArray events = draft(store(a), startedAt);
                amount.setText(String.format(NL, "%d g genoteerd", total(events)));
                latest.setText(events.length() == 0 ? "Noteer alleen wat je echt hebt ingenomen."
                    : "Laatst · " + entry(events.getJSONObject(events.length() - 1)));
                undo.setVisibility(events.length() > 0 ? View.VISIBLE : View.GONE);
            } catch (JSONException e) {
                latest.setText("Je inname kon niet gelezen worden.");
                buttons.setVisibility(View.GONE);
                undo.setVisibility(View.GONE);
            }
        };
        action(buttons, "+15 g", true, v -> record(a, startedAt, 15, refresh));
        action(buttons, "+30 g", true, v -> record(a, startedAt, 30, refresh));
        undo.setOnClickListener(v -> record(a, startedAt, 0, refresh));
        refresh.run();
    }

    private static synchronized void record(Activity a, long start, int grams, Runnable refresh) {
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
            if (grams == 0) {
                if (events.length() == 0) return;
                events.remove(events.length() - 1);
            } else {
                events.put(new JSONObject().put("elapsed", Math.max(0L, elapsed)).put("grams", grams));
            }
            prefs.edit().putLong(DRAFT_ID, start).putString(DRAFT, events.toString()).apply();
            refresh.run();
        } catch (JSONException e) {
            Toast.makeText(a, "Je inname kon niet bewaard worden.", Toast.LENGTH_SHORT).show();
        }
    }

    // Only the real-session completion path calls this. Repeated delivery preserves feedback and taps.
    static synchronized void finish(Context c, long startedAt, long elapsedMs, int durationMin,
                                    int intervalMin, String watch) {
        if (startedAt <= 0 || elapsedMs < 0 || durationMin < 1 || intervalMin < 0) return;
        SharedPreferences prefs = store(c);
        String key = RUN + startedAt;
        if (prefs.contains(key)) return;
        try {
            JSONObject data = new JSONObject()
                .put("elapsed", elapsedMs).put("duration", durationMin).put("interval", intervalMin)
                .put("watch", watch).put("events", draft(prefs, startedAt));
            SharedPreferences.Editor edit = prefs.edit().putString(key, data.toString());
            if (prefs.getLong(DRAFT_ID, 0) == startedAt) edit.remove(DRAFT_ID).remove(DRAFT);
            List<Long> sessions = ids(prefs);
            sessions.add(startedAt);
            sessions.sort(Collections.reverseOrder());
            for (int i = LIMIT; i < sessions.size(); i++) edit.remove(RUN + sessions.get(i));
            edit.apply();
        } catch (JSONException e) {
            Toast.makeText(c, "De training kon niet bewaard worden.", Toast.LENGTH_LONG).show();
        }
    }

    private static String watchLabel(String watch) {
        switch (watch) {
            case "coros": return "COROS";
            case "garmin": return "Garmin";
            case "galaxy": return "Galaxy Watch";
            default: return "Telefoon";
        }
    }

    private static String details(JSONObject data) throws JSONException {
        int duration = data.getInt("duration"), interval = data.getInt("interval");
        // Schedule excludes a reminder at the finish. Actual intake comes solely from the event list.
        int planned = interval > 0 ? (duration - 1) / interval * 30 : 0;
        StringBuilder text = new StringBuilder("Plan voor ").append(duration).append(" min");
        if (interval > 0) text.append(" · ").append(planned).append(" g\n30 g om de ").append(interval).append(" min");
        else text.append(" · geen seintjes gepland");
        JSONArray events = data.getJSONArray("events");
        for (int i = 0; i < events.length(); i++) text.append('\n').append(entry(events.getJSONObject(i)));
        return text.toString();
    }

    private static String feedback(JSONObject data) {
        int index = data.optInt("feedback", 0);
        return FEEDBACK[index < 0 || index >= FEEDBACK.length ? 0 : index];
    }

    private static void editFeedback(Activity a, String key, JSONObject data, Button label) {
        new AlertDialog.Builder(a).setTitle("Hoe voelde het?").setItems(FEEDBACK, (dialog, index) -> {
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
        new AlertDialog.Builder(a).setTitle("Training wissen?")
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
        Kit.text(parent, "Je laatste 50 trainingen op deze telefoon. Simulaties en tests tellen niet mee.", 14, Kit.MUTED);
        LinearLayout list = new LinearLayout(a);
        list.setOrientation(LinearLayout.VERTICAL);
        parent.addView(list, -1, -2);
        populate(a, list);
    }

    private static void populate(Activity a, LinearLayout list) {
        SharedPreferences prefs = store(a);
        List<Long> sessions = ids(prefs);
        if (sessions.isEmpty()) {
            Kit.text(Kit.card(list), "Nog geen trainingen bewaard.", 17, Kit.INK);
            return;
        }
        for (long start : sessions) {
            String key = RUN + start;
            LinearLayout card = Kit.card(list);
            String date = DATE.format(Instant.ofEpochMilli(start).atZone(ZoneId.systemDefault()));
            Kit.text(card, date, 15, Kit.MUTED);
            try {
                JSONObject data = new JSONObject(prefs.getString(key, "{}"));
                JSONArray events = data.getJSONArray("events");
                String summary = time(data.getLong("elapsed")) + " actief · " + watchLabel(data.optString("watch"));
                String taken = events.length() == 0 ? "Geen inname genoteerd" : total(events) + " g genoteerd";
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
