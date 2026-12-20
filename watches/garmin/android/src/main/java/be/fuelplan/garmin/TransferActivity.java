package be.fuelplan.garmin;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

import com.garmin.android.connectiq.ConnectIQ;
import com.garmin.android.connectiq.IQApp;
import com.garmin.android.connectiq.IQDevice;

import java.util.List;

/** A foreground-only sender. No listener can start a transfer or apply a plan. */
public class TransferActivity extends Activity {
    private static final int INK = 0xfff6fbf7, MUTED = 0xffbbcfc6, LIME = 0xffb9f76c, DARK = 0xff101814;
    private static final String UNKNOWN =
        "Geen bevestiging van de overdracht. Kijk eerst op je horloge of het voorstel er al is.";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private LinearLayout panel;
    private ConnectIQ sdk;
    private Offer plan;
    private int page;
    private boolean sending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (integrated() && state != null) getIntent().putExtra("solo", state.getBoolean("solo"));
        open(getIntent(), state != null && state.getBoolean("pending"));
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        open(intent, sending);
    }

    // The host phone app locks the offer to the current plan. Only the
    // standalone sender supports links and manual editing.
    protected boolean integrated() { return false; }
    protected boolean stillCurrent(int code, boolean cycling) { return true; }

    private boolean checkPlan() {
        if (plan != null && stillCurrent(plan.code, plan.cycling)) return true;
        release();
        screen("Controleer je plan");
        label("Je plan is gewijzigd of er loopt een training of polstest.", 16, MUTED);
        action("Terug naar FuelPlan", true, this::finish);
        return false;
    }

    private void open(Intent intent, boolean interrupted) {
        release();
        if (integrated()) {
            plan = Offer.parse(intent.getStringExtra("code"), intent.getBooleanExtra("cycling", false),
                    intent.getBooleanExtra("solo", false));
            if (!checkPlan()) return;
            if (interrupted) failed(UNKNOWN);
            else review();
            return;
        }
        boolean link = Intent.ACTION_VIEW.equals(intent.getAction());
        plan = link ? Offer.fromLink(intent.getDataString()) : null;
        if (plan != null && !interrupted) review();
        else edit(interrupted ? UNKNOWN : link ? "Ongeldige link. Controleer je plancode in FuelPlan." : "");
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("pending", sending);
        if (integrated() && plan != null) state.putBoolean("solo", plan.solo);
        super.onSaveInstanceState(state);
    }

    @Override protected void onDestroy() {
        release();
        super.onDestroy();
    }

    private void release() {
        ++page;
        ui.removeCallbacksAndMessages(null);
        sending = false;
        if (sdk != null) {
            try { sdk.shutdown(getApplicationContext()); } catch (Exception ignored) { }
            sdk = null;
        }
    }

    private void edit(String error) {
        release();
        screen("Plancode overnemen");
        if (!error.isEmpty()) label(error, 16, 0xffffce7e);
        label("Neem de code uit FuelPlan over via Horloges → Garmin → Connect IQ.", 16, MUTED);
        EditText code = new EditText(this);
        code.setHint("Plancode");
        code.setInputType(InputType.TYPE_CLASS_NUMBER);
        code.setFilters(new InputFilter[] { new InputFilter.LengthFilter(12) });
        code.setTextColor(LIME);
        if (plan != null) code.setText(Integer.toString(plan.code));
        panel.addView(code);
        RadioButton bike = choice("Sport", "Lopen", "Fietsen", plan != null && plan.cycling);
        RadioButton solo = choice("Op je Garmin", "Gegevensveld", "FuelPlan Solo", plan != null && plan.solo);
        action("Controleer plan", true, () -> {
            Offer entered = Offer.parse(code.getText().toString(), bike.isChecked(), solo.isChecked());
            if (entered == null) {
                code.setError("Gebruik een geldige code met seintjes. Stel 0 of 1 in op je horloge.");
                code.requestFocus();
                return;
            }
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(code.getWindowToken(), 0);
            plan = entered;
            review();
        });
    }

    private void review() {
        release();
        screen("Klaar voor overdracht");
        summary();
        label("Controleer je eigen FuelPlan-schema (18–90 jaar). Kies één bron voor je meldingen.", 16, MUTED);
        label("Laat Garmin Connect gekoppeld en bluetooth aan. Open " + plan.target() +
                " op je horloge voordat je de activiteit start.", 16, MUTED);
        action("Zoek verbonden horloges", true, this::connect);
        if (integrated()) {
            action(plan.solo ? "Kies gegevensveld" : "Kies FuelPlan Solo", false, () -> {
                getIntent().putExtra("solo", !plan.solo);
                open(getIntent(), false);
            });
            label(plan.solo ? "Solo maakt een eigen opname zonder gps-route. BACK opent je inname." :
                "Het veld volgt je gewone activiteit. Zet Waarschuwingen → Connect IQ → FuelPlan aan.", 16, MUTED);
            action("Terug naar FuelPlan", false, this::finish);
        } else action("Wijzig plan of bestemming", false, () -> edit(""));
    }

    private void summary() {
        label(plan.target() + "  ·  " + plan.code, 18, LIME);
        label(plan.overview(), 18, INK);
    }

    private void connect() {
        if (!checkPlan()) return;
        int step = waitFor("Verbinden met Garmin", "Geen verbinding. Controleer Garmin Connect en bluetooth.");
        try {
            sdk = ConnectIQ.getInstance(getApplicationContext(), ConnectIQ.IQConnectType.WIRELESS);
            sdk.initialize(getApplicationContext(), false, new ConnectIQ.ConnectIQListener() {
                public void onSdkReady() { post(step, TransferActivity.this::devices); }
                public void onInitializeError(ConnectIQ.IQSdkErrorStatus error) {
                    post(step, () -> failed(error == ConnectIQ.IQSdkErrorStatus.GCM_NOT_INSTALLED ?
                        "Installeer eerst Garmin Connect en koppel je horloge." :
                        error == ConnectIQ.IQSdkErrorStatus.GCM_UPGRADE_NEEDED ?
                        "Werk Garmin Connect bij en open de app." : "Open Garmin Connect opnieuw."));
                }
                public void onSdkShutDown() { post(step, () -> failed("De verbinding is verbroken.")); }
            });
        } catch (Exception e) { failed("Garmin Connect is niet beschikbaar."); }
    }

    private void devices() {
        try {
            List<IQDevice> connected = sdk.getConnectedDevices();
            if (connected == null || connected.isEmpty()) {
                failed("Geen horloge verbonden. Open Garmin Connect en controleer bluetooth.");
                return;
            }
            screen("Kies je Garmin");
            summary();
            for (IQDevice watch : connected) action(name(watch), false, () -> check(watch));
            action("Terug", false, this::review);
        } catch (Exception e) { failed("Kan de verbonden horloges niet ophalen."); }
    }

    private String name(IQDevice watch) {
        String id = Long.toString(watch.getDeviceIdentifier());
        return watch.getFriendlyName() + "  ·  …" + id.substring(Math.max(0, id.length() - 4));
    }

    private void check(IQDevice watch) {
        int step = waitFor("Installatie controleren", "Geen antwoord. Controleer de installatie op je horloge.");
        try {
            sdk.getApplicationInfo(plan.appId(), watch, new ConnectIQ.IQApplicationInfoListener() {
                public void onApplicationNotInstalled(String id) { post(step, TransferActivity.this::missing); }
                public void onApplicationInfoReceived(IQApp app) {
                    post(step, () -> {
                        if (app == null || !plan.matchesApp(app.getApplicationId()) ||
                            app.getStatus() != IQApp.IQAppStatus.INSTALLED) {
                            missing();
                            return;
                        }
                        screen("Plan versturen?");
                        label(name(watch), 20, INK);
                        summary();
                        label("Alleen de sport, plancode en verzendtijd gaan naar dit horloge. " +
                            "Je kiest daar zelf of je het plan bewaart.", 16, MUTED);
                        action("Verstuur naar dit horloge", true, () -> send(watch, app));
                        action("Annuleren", false, TransferActivity.this::review);
                    });
                }
            });
        } catch (Exception e) { failed("Kan de installatie niet controleren."); }
    }

    private void missing() {
        failed("Garmin Connect herkent " + plan.target() +
            " niet op dit toestel. Controleer de installatie van de juiste PRG.");
    }

    private void send(IQDevice watch, IQApp app) {
        if (!checkPlan()) return;
        sending = true;
        int step = waitFor("Plan versturen", UNKNOWN);
        try {
            sdk.sendMessage(watch, app, plan.message(System.currentTimeMillis() / 1000),
                (device, target, status) -> post(step, () -> {
                    if (status != ConnectIQ.IQMessageStatus.SUCCESS || device == null || target == null ||
                        device.getDeviceIdentifier() != watch.getDeviceIdentifier() ||
                        !plan.matchesApp(target.getApplicationId())) {
                        failed(UNKNOWN);
                        return;
                    }
                    release();
                    screen("Verstuurd naar Garmin");
                    label(name(watch), 20, INK);
                    summary();
                    label("Nog niet bewaard. Open binnen 10 minuten de plancode op je horloge. " +
                        "Kies Van telefoon, controleer de gegevens en kies Bewaren.", 16, MUTED);
                    label("Geen voorstel? Open de instellingen opnieuw of voer de code zelf in. " +
                        "Start en pauzeer op je Garmin. Laat de telefoontimer uit.", 16, MUTED);
                    action("Sluiten", true, this::finish);
                }));
        } catch (Exception e) { failed(UNKNOWN); }
    }

    private void failed(String reason) {
        release();
        screen("Controleer je Garmin");
        label(reason, 17, 0xffffce7e);
        summary();
        label("Je kan de plancode ook zelf op het horloge invoeren.", 16, MUTED);
        action("Terug naar je plan", false, this::review);
    }

    private int waitFor(String title, String error) {
        screen(title + "…");
        int step = page;
        ui.postDelayed(() -> { if (current(step)) failed(error); }, 25_000);
        if (!sending) action("Annuleren", false, this::review);
        return step;
    }

    // Ignore timeouts, old Bluetooth callbacks and second taps once the screen changes.
    private boolean current(int step) { return page == step && !isFinishing() && !isDestroyed(); }
    private void post(int step, Runnable callback) {
        ui.post(() -> { if (current(step)) callback.run(); });
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private void screen(String title) {
        ++page;
        ui.removeCallbacksAndMessages(null);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(DARK);
        scroll.setFitsSystemWindows(true);
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(22), dp(28), dp(22), dp(28));
        scroll.addView(panel);
        setContentView(scroll);
        label("FUELPLAN   /   GARMIN", 13, LIME);
        label(title, 26, INK).setTypeface(Typeface.DEFAULT_BOLD);
    }

    private TextView label(String copy, int size, int color) {
        TextView view = new TextView(this);
        view.setText(copy);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setPadding(0, dp(4), 0, dp(10));
        panel.addView(view);
        return view;
    }

    private RadioButton choice(String title, String one, String two, boolean second) {
        label(title, 14, MUTED);
        RadioGroup group = new RadioGroup(this);
        RadioButton last = null;
        for (String text : new String[]{one, two}) {
            last = new RadioButton(this);
            last.setId(View.generateViewId());
            last.setText(text);
            last.setMinHeight(dp(48));
            group.addView(last);
        }
        group.check(group.getChildAt(second ? 1 : 0).getId());
        panel.addView(group);
        return last;
    }

    private void action(String text, boolean primary, Runnable fn) {
        int step = page;
        Button button = new Button(this);
        button.setText(text);
        button.setAllCaps(false);
        button.setTextColor(primary ? DARK : INK);
        button.setTextSize(16);
        button.setPadding(dp(12), dp(12), dp(12), dp(12));
        button.setMinHeight(dp(52));
        GradientDrawable shape = new GradientDrawable();
        shape.setCornerRadius(dp(18));
        shape.setColor(primary ? LIME : 0xff25352f);
        button.setBackground(shape);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(12);
        panel.addView(button, params);
        button.setOnClickListener(v -> { if (current(step)) fn.run(); });
    }
}
