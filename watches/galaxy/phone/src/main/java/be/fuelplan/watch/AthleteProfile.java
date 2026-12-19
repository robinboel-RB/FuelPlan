package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.RippleDrawable;
import android.text.InputType;
import android.text.Editable;
import android.text.TextWatcher;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import static be.fuelplan.watch.Kit.*;

/** Each panel edits a private draft. Only an explicit save updates the local profile. */
final class AthleteProfile {
    private final Activity host;
    private final SharedPreferences prefs;
    private final Runnable update;

    private AthleteProfile(Activity a, SharedPreferences prefs, Runnable update) {
        this.host = a;
        this.prefs = prefs;
        this.update = update;
    }

    static void render(Activity a, LinearLayout body, SharedPreferences prefs, Runnable update) {
        new AthleteProfile(a, prefs, update).draw(body);
    }

    private void group(LinearLayout panel, String title, String value, int color, Runnable edit) {
        Button row = button(panel, "", false, v -> edit.run());
        Drawable pen = host.getDrawable(R.drawable.ic_edit).mutate();
        pen.setTint(color);
        row.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, pen, null);
        row.setCompoundDrawablePadding(dp(host, 10));
        row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33c6e8ca),
                bg(host, 0x66081210, 0, 20), null));
        row.setPadding(dp(host, 15), dp(host, 12), dp(host, 14), dp(host, 12));
        row.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        row.setTextSize(16);
        row.setLineSpacing(dp(host, 2), 1f);
        SpannableString label = new SpannableString(title + "\n" + value);
        label.setSpan(new StyleSpan(Typeface.BOLD), 0, title.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        label.setSpan(new RelativeSizeSpan(.9f), title.length()+1, label.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        label.setSpan(new ForegroundColorSpan(MUTED), title.length()+1, label.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        row.setText(label);
    }

    private LinearLayout form() {
        LinearLayout form = new LinearLayout(host);
        form.setOrientation(LinearLayout.VERTICAL);
        int edge = dp(host, 22);
        form.setPadding(edge, dp(host, 10), edge, dp(host, 6));
        return form;
    }

    private EditText number(LinearLayout form, String title, String hint, String current, int flags) {
        TextView heading = text(form, title, 15, INK);
        heading.setPadding(0, dp(host, 9), 0, dp(host, 5));
        EditText input = new EditText(host);
        input.setId(View.generateViewId());
        heading.setLabelFor(input.getId());
        input.setContentDescription(title);
        input.setSingleLine(true);
        // Keep both decimal separators, even when the keyboard locale differs.
        // Validate the full string on save, including pasted text.
        input.setRawInputType(InputType.TYPE_CLASS_NUMBER | flags);
        input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        input.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_ACTION_NEXT);
        input.setSelectAllOnFocus(true);
        input.setBackground(bg(host, BG, LINE, 18));
        input.setMinHeight(dp(host, 50));
        input.setPadding(dp(host,14), dp(host,8), dp(host,14), dp(host,8));
        input.setTextColor(INK);
        input.setTextSize(18);
        input.setHintTextColor(MUTED);
        input.setHint(hint);
        input.setText(current);
        form.addView(input, -1, -2);
        return input;
    }

    private void open(String title, LinearLayout form, EditText last, java.util.function.BooleanSupplier save) {
        ScrollView scroll = new ScrollView(host);
        scroll.addView(form);
        if (last != null) last.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_ACTION_DONE);
        AlertDialog dialog = Kit.dialog(host).setTitle(title).setView(scroll)
                .setNegativeButton("Annuleren", null).setPositiveButton("Bewaren", null).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (!save.getAsBoolean()) return;
            dialog.dismiss();
            update.run();
        });
    }

    private enum Field {
        WEIGHT("weightKg", "Gewicht (kg)", "%s kg", 35, 220, 2),
        HEIGHT("heightM", "Lengte (m)", "%s m", 1.2, 2.3, 2),
        SEX("gender", "Geslacht voor de berekening", "", "Geen keuze", "female", "Vrouw", "male", "Man"),
        FAT("bodyFatPct", "Vetpercentage (%)", "%s\u00a0% vet", 3, 60, 1),

        REST("restingHrBpm", "Rustpols (bpm)", "Rust %s bpm", 30, 120, 0),
        MAX("maxHrBpm", "Maximale hartslag (bpm)", "Max. %s bpm", 90, 240, 0),
        HR("heartRate", "Verwachte trainingspols (bpm)", "Training %s bpm", 40, 240, 0),
        VO2("vo2MaxMlKgMin", "VO₂max (ml/kg/min)", "VO₂max %s", 20, 90, 1),

        EFFORT("effort", "Geplande inspanning", "", "Geen keuze", "easy", "Rustig", "steady", "Matig", "hard", "Zwaar"),
        PACE("paceSec", "Looptempo (min/km)", "%s min/km", 120, 1200, 0),
        TEMP("ambientTempC", "Buitentemperatuur (°C)", "%s °C", -25, 55, 1),
        SLOPE("slopePct", "Helling (%), dalen is negatief", "Helling %s\u00a0%", -45, 45, 2),
        ASCENT("cumulativeAscentM", "Totale stijging (m)", "%s m stijgen", 0, 20000, 0),
        DESCENT("cumulativeDescentM", "Totale daling (m)", "%s m dalen", 0, 20000, 0),
        TERRAIN("terrainFactor", "Ondergrond bij het lopen", "", "Geen keuze", "1", "Asfalt", "1.05", "Licht pad",
            "1.12", "Technisch pad", "1.2", "Zeer zwaar"),

        CARBS("testedCarbs", "Koolhydraten die je goed verdraagt", "", "Nog niet getest", "30", "30 g/u", "60", "60 g/u"),
        SWEAT("sweatRateMlH", "Zweetverlies (ml/u)", "Zweetverlies %s ml/u", 50, 4000, 0);

        final String key, title, display;
        final double min, max;
        final int digits;
        final String[] choices;

        Field(String key, String title, String display, double min, double max, int digits) {
            this.key = key;
            this.title = title;
            this.display = display;
            this.min = min;
            this.max = max;
            this.digits = digits;
            choices = null;
        }

        Field(String key, String title, String... pairs) {
            this.key = key;
            this.title = title;
            this.choices = pairs;
            min = max = digits = 0;
            display = "%s";
        }

        String label(String stored) {
            if (choices != null) {
                for (int i = 0; i < choices.length; i += 2)
                    if (choices[i].equals(stored)) return choices[i+1];
                return choices[1];
            }
            if (this == PACE && !stored.isEmpty()) {
                try {
                    int sec = Integer.parseInt(stored);
                    return String.format(Locale.ROOT, "%d:%02d", sec/60, sec%60);
                } catch (NumberFormatException invalid) { return ""; }
            }
            return stored.replace('.', ',');
        }

        String hint() {
            if (this == PACE) return "bv. 5:30 of 530";
            return label(decimal(min)) + " tot " + label(decimal(max));
        }

        String parse(String raw) {
            String input = raw.trim();
            if (input.isEmpty()) return "";
            if (this == PACE) {
                if (!input.matches("[0-9]{1,2}:?[0-5][0-9]"))
                    throw new IllegalArgumentException("Gebruik minuten en seconden, bv. 5:30 of 530.");
                int mmss = Integer.parseInt(input.replace(":", ""));
                int seconds = mmss / 100 * 60 + mmss % 100;
                if (seconds < min || seconds > max)
                    throw new IllegalArgumentException("Kies een tempo van 2:00 tot 20:00 min/km.");
                return Integer.toString(seconds);
            }
            BigDecimal n = readNumber(input, digits);
            if (n.compareTo(BigDecimal.valueOf(min)) < 0 || n.compareTo(BigDecimal.valueOf(max)) > 0)
                throw new IllegalArgumentException("Vul een waarde in van " + hint() + ".");
            return n.toPlainString();
        }
    }

    private static String decimal(double number) {
        return BigDecimal.valueOf(number).stripTrailingZeros().toPlainString();
    }

    private static BigDecimal readNumber(String raw, int digits) {
        String input = raw.trim().replace(',', '.');
        if (input.length() > 18 || !input.matches("-?(?:[0-9]+(?:[.][0-9]+)?|[.][0-9]+)"))
            throw new IllegalArgumentException("Vul een geldig getal in.");
        BigDecimal value = new BigDecimal(input).stripTrailingZeros();
        if (value.scale() > digits)
            throw new IllegalArgumentException(digits == 0 ? "Gebruik een geheel getal."
                    : digits == 1 ? "Gebruik maximaal één cijfer na de komma." : "Gebruik maximaal twee cijfers na de komma.");
        return value;
    }

    private void draw(LinearLayout body) {
        LinearLayout panel = card(body);
        kicker(panel, "JE SPORTPROFIEL", ACCENT);
        text(panel, "Vul in wat je weet. Deze gegevens blijven op je telefoon.", 15, MUTED);
        section(panel, "Je lichaam", "Gewicht, lengte, geslacht en vetpercentage", ACCENT,
                Field.WEIGHT, Field.HEIGHT, Field.SEX, Field.FAT);
        section(panel, "Hartslag en conditie", "Rustpols, maximale hartslag, trainingspols en VO₂max", ACCENT,
                Field.REST, Field.MAX, Field.HR, Field.VO2);
        section(panel, "Je training", "Inspanning, looptempo en temperatuur", ACCENT,
                Field.EFFORT, Field.PACE, Field.TEMP);
        section(panel, "Terrein en hoogte", "Ondergrond, helling en hoogtemeters", DRINK,
                Field.TERRAIN, Field.SLOPE, Field.ASCENT, Field.DESCENT);
        section(panel, "Eten en drinken", "Geteste koolhydraten en zweetmeting", DRINK,
                Field.CARBS, Field.SWEAT);
    }

    private String stored(Field field) {
        Object value = prefs.getAll().get(field.key);
        return value instanceof String || value instanceof Number ? value.toString() : "";
    }

    private void section(LinearLayout panel, String title, String hint, int color, Field... fields) {
        StringBuilder values = new StringBuilder();
        for (Field field : fields) {
            String current = stored(field);
            if (current.isEmpty()) continue;
            if (values.length() > 0) values.append("  ·  ");
            values.append(field.display.replace("%s", field.label(current)));
        }
        group(panel, title, values.length() == 0 ? hint : values.toString(), color, () -> edit(title, fields));
    }

    private void edit(String title, Field[] fields) {
        LinearLayout form = form();
        text(form, "Alles is optioneel. Maak een veld leeg en bewaar om die waarde te wissen.", 14, MUTED);
        Map<Field, TextView> controls = new LinkedHashMap<>();
        EditText last = null;
        for (Field field : fields) {
            String current = stored(field);
            if (field.choices != null) {
                controls.put(field, selection(form, field, current));
            } else {
                int flags = (field.digits > 0 ? InputType.TYPE_NUMBER_FLAG_DECIMAL : 0)
                        | (field.min < 0 ? InputType.TYPE_NUMBER_FLAG_SIGNED : 0);
                EditText item = number(form, field.title, field.hint(), field.label(current), flags);
                controls.put(field, item);
                last = item;
                if (field == Field.VO2)
                    text(form, "VO₂max is je maximale zuurstofopname. Vul ze in als je die kent.", 14, MUTED)
                        .setPadding(0, dp(host, 10), 0, 0);
                if (field == Field.SWEAT) {
                    button(form, "Zweetverlies berekenen", false, v -> measure(item));
                    text(form, "Gebruik een meting bij een gelijkaardige inspanning en temperatuur. Dit is geen drinkdoel.", 14, MUTED)
                        .setPadding(0, dp(host, 10), 0, 0);
                }
            }
        }
        open(title, form, last, () -> save(controls));
    }

    private Button selection(LinearLayout form, Field field, String current) {
        text(form, field.title, 15, INK).setPadding(0, dp(host, 12), 0, 0);
        Button pick = button(form, field.label(current), false, null);
        pick.setTag(current);
        pick.setContentDescription(field.title + ", " + field.label(current));
        Drawable arrow = host.getDrawable(R.drawable.ic_next).mutate();
        arrow.setTint(ACCENT);
        pick.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, arrow, null);
        pick.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        pick.setPadding(dp(host,14), dp(host,8), dp(host,14), dp(host,8));
        pick.setOnClickListener(v -> {
            String[] options = new String[field.choices.length / 2];
            int selected = 0;
            for (int i = 0; i < options.length; i++) {
                options[i] = field.choices[2*i+1];
                if (field.choices[2*i].equals(pick.getTag())) selected = i;
            }
            Kit.dialog(host).setTitle(field.title).setSingleChoiceItems(options, selected, (dialog, index) -> {
                pick.setTag(field.choices[2*index]);
                pick.setText(options[index]);
                pick.setContentDescription(field.title + ", " + options[index]);
                dialog.dismiss();
            }).setNegativeButton("Annuleren", null).show();
        });
        return pick;
    }

    private boolean error(TextView field, String message) {
        field.requestFocus();
        field.setError(message);
        return false;
    }

    private boolean save(Map<Field, TextView> controls) {
        Map<Field, String> draft = new LinkedHashMap<>();
        for (Map.Entry<Field, TextView> entry : controls.entrySet()) {
            Field field = entry.getKey();
            TextView control = entry.getValue();
            control.setError(null);
            try {
                draft.put(field, field.choices == null ? field.parse(control.getText().toString()) : (String)control.getTag());
            } catch (IllegalArgumentException invalid) {
                return error(control, invalid.getMessage());
            }
        }
        if (draft.containsKey(Field.REST)) {
            String rest = draft.get(Field.REST), max = draft.get(Field.MAX), training = draft.get(Field.HR);
            if (!rest.isEmpty() && !max.isEmpty() && Integer.parseInt(rest) >= Integer.parseInt(max))
                return error(controls.get(Field.MAX), "Kies een hogere waarde dan je rustpols.");
            if (!training.isEmpty() && ((!rest.isEmpty() && Integer.parseInt(training) <= Integer.parseInt(rest))
                    || (!max.isEmpty() && Integer.parseInt(training) >= Integer.parseInt(max))))
                return error(controls.get(Field.HR), "Je trainingspols moet boven je rustpols en onder je maximum liggen.");
        }
        SharedPreferences.Editor changes = prefs.edit();
        for (Map.Entry<Field, String> entry : draft.entrySet()) {
            String key = entry.getKey().key;
            if (entry.getValue().isEmpty()) changes.remove(key);
            else changes.putString(key, entry.getValue());
        }
        changes.apply();
        return true;
    }

    /** Mass difference in kg plus net fluids in ml, normalised to one hour. */
    static int sweatRate(String before, String after, String consumed, String urine, String minutes) {
        if (before.trim().isEmpty() || after.trim().isEmpty())
            throw new IllegalArgumentException("Vul beide gewichten in.");
        BigDecimal start = new BigDecimal(Field.WEIGHT.parse(before));
        BigDecimal finish = new BigDecimal(Field.WEIGHT.parse(after));
        BigDecimal drinks = readNumber(consumed, 0);
        BigDecimal lost = urine.trim().isEmpty() ? BigDecimal.ZERO : readNumber(urine, 0);
        BigDecimal duration = readNumber(minutes, 0);
        if (drinks.signum() < 0 || lost.signum() < 0 || duration.signum() <= 0)
            throw new IllegalArgumentException("Controleer de volumes en vul een duur van minstens 1 minuut in.");
        BigDecimal hourly = start.subtract(finish).movePointRight(3).add(drinks).subtract(lost)
                .multiply(BigDecimal.valueOf(60));
        if (hourly.compareTo(duration.multiply(BigDecimal.valueOf(50))) < 0
                || hourly.compareTo(duration.multiply(BigDecimal.valueOf(4000))) > 0)
            throw new IllegalArgumentException("Controleer de meting. Je kan 50 tot 4000 ml/u bewaren.");
        return hourly.divide(duration, 0, RoundingMode.HALF_UP).intValueExact();
    }

    private static void feedback(TextView result, String message, int color) {
        result.setText(message);
        result.setTextColor(color);
    }

    private void measure(EditText target) {
        LinearLayout form = form();
        text(form, "Weeg je vlak voor en na dezelfde training in droge kleren. Alleen de uitkomst kan je bewaren.", 14, MUTED);
        EditText before = number(form, "Gewicht vooraf (kg)", "bv. 70,5", "", InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText after = number(form, "Gewicht achteraf (kg)", "bv. 70,1", "", InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText drinks = number(form, "Gedronken (ml)", "0 als je niets dronk", "", 0);
        EditText urine = number(form, "Urine (ml)", "Leeg telt als 0", "", 0);
        EditText duration = number(form, "Trainingsduur (min)", "bv. 60", "", 0);
        duration.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_ACTION_DONE);
        TextView result = text(form, "Vul de meting in.", 16, MUTED);
        result.setPadding(0, dp(host,12), 0, dp(host,6));
        result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        ScrollView scroll = new ScrollView(host);
        scroll.addView(form);
        AlertDialog dialog = Kit.dialog(host).setTitle("Je zweetmeting").setView(scroll)
                .setNegativeButton("Annuleren", null).setPositiveButton("Overnemen", null).show();
        Button use = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
        use.setEnabled(false);
        use.setTextColor(MUTED);
        TextWatcher recalculate = new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) {
                use.setEnabled(false);
                use.setOnClickListener(null);
                use.setTextColor(MUTED);
                if (before.length()==0 || after.length()==0 || drinks.length()==0 || duration.length()==0) {
                    feedback(result, "Vul beide gewichten in, hoeveel je dronk en hoelang je trainde.", MUTED);
                    return;
                }
                try {
                    int rate = sweatRate(before.getText().toString(), after.getText().toString(),
                            drinks.getText().toString(), urine.getText().toString(), duration.getText().toString());
                    feedback(result, "Geschat zweetverlies  ·  " + rate + " ml/u", ACCENT);
                    use.setEnabled(true);
                    use.setTextColor(ACCENT);
                    use.setOnClickListener(v -> {
                        dialog.dismiss();
                        target.setText(String.valueOf(rate));
                        target.setError(null);
                        target.requestFocus();
                    });
                } catch (IllegalArgumentException invalid) {
                    feedback(result, invalid.getMessage(), WARN);
                }
            }
        };
        for (EditText field : new EditText[]{before, after, drinks, urine, duration}) field.addTextChangedListener(recalculate);
    }
}
