package be.fuelplan.watch;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.os.Build;
import android.os.PersistableBundle;
import java.nio.charset.StandardCharsets;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.google.android.gms.wearable.CapabilityClient;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;

/** Foreground, user-initiated, one nearby watch only. No server or background retry. */
public final class TransferActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Transfer proposal;
    private TextView status;
    private Button send, fetch, copy;
    private String code;
    private int attempt;
    private static final String FAILED =
        "Geen ontvangst bevestigd. Kijk eerst op je horloge. Open daar ‘Van telefoon’ en probeer opnieuw.";

    private TextView label(LinearLayout content, String text, int size) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(Color.WHITE);
        view.setPadding(0, 0, 0, Math.round(16 * getResources().getDisplayMetrics().density));
        content.addView(view, -1, -2);
        return view;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        content.setPadding(pad, pad * 2, pad, pad * 2);
        scroll.addView(content);
        setContentView(scroll);
        Kit.insets(scroll);
        label(content, "FuelPlan · Galaxy Watch", 24);
        if (Intent.ACTION_VIEW.equals(getIntent().getAction())) {
            proposal = Transfer.parse(getIntent().getDataString());
        }
        if (proposal == null) {
            label(content, "Geen geldig timerplan. Open FuelPlan in Chrome en kies bij Horloges de Galaxy Watch.", 18);
            return;
        }
        label(content, proposal.summary(), 21);
        label(content, "Controleer de waarden. Open op je horloge FuelPlan en tik op ‘Van telefoon’. " +
            "Hou beide apps open en je horloge in de buurt.", 17);
        label(content, "Enkel de timerinstellingen gaan mee. Je bevestigt en start apart op je horloge. " +
            "Gebruik maar één meldingsbron.", 17);
        send = new Button(this);
        send.setText("Stuur naar mijn horloge");
        send.setAllCaps(false);
        send.setFilterTouchesWhenObscured(true);
        send.setOnClickListener(view -> send(false));
        content.addView(send, -1, -2);
        label(content, "Na je training", 21);
        label(content, "Kies ‘Deel resultaat’ op je horloge om je tijd, schema en bevestigde innames op te halen.", 16);
        fetch = new Button(this);
        fetch.setText("Haal resultaat op");
        fetch.setAllCaps(false);
        fetch.setFilterTouchesWhenObscured(true);
        fetch.setOnClickListener(view -> send(true));
        content.addView(fetch, -1, -2);
        copy = new Button(this);
        copy.setText("Kopieer resultaatcode");
        copy.setVisibility(View.GONE);
        copy.setAllCaps(false);
        copy.setFilterTouchesWhenObscured(true);
        copy.setOnClickListener(view -> copyResult());
        content.addView(copy, -1, -2);
        status = label(content, "", 17);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
    }

    private void copyResult() {
        if (code == null) return;
        ClipData clip = ClipData.newPlainText("FuelPlan", code);
        PersistableBundle extras = new PersistableBundle();
        extras.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE :
            "android.content.extra.IS_SENSITIVE", true);
        clip.getDescription().setExtras(extras);
        getSystemService(ClipboardManager.class).setPrimaryClip(clip);
        status.setText("Gekopieerd. Open FuelPlan in Chrome, kies je Galaxy Watch en plak de code bij ‘Training van je horloge bewaren’.");
    }

    private void finishAttempt(int id, String result, boolean received) {
        if (attempt != id) return;
        attempt++;
        handler.removeCallbacksAndMessages(null);
        status.setText(result);
        if (received) send.setText("Opnieuw sturen");
        send.setEnabled(true);
        fetch.setEnabled(true);
        status.post(() -> status.requestRectangleOnScreen(new android.graphics.Rect(0, 0,
            status.getWidth(), status.getHeight())));
    }

    private void send(boolean result) {
        if (!send.isEnabled()) return;
        send.setEnabled(false);
        fetch.setEnabled(false);
        code = null;
        copy.setVisibility(View.GONE);
        String failure = result ? "Geen resultaat ontvangen. Rond af, kies ‘Deel resultaat’ en probeer opnieuw." : FAILED;
        int id = ++attempt;
        status.setText("Horloge zoeken…");
        handler.postDelayed(() -> finishAttempt(id, failure, false), 15_000);
        Wearable.getCapabilityClient(this)
            .getCapability(result || proposal.v2 ? Transfer.CAPABILITY_V2 : Transfer.CAPABILITY, CapabilityClient.FILTER_REACHABLE)
            .addOnCompleteListener(found -> {
                if (id != attempt) return;
                if (!found.isSuccessful()) {
                    finishAttempt(id, "Controleer Google Play-services en de Wear OS-koppeling.", false);
                    return;
                }
                Node watch = null;
                for (Node node : found.getResult().getNodes()) {
                    if (!node.isNearby()) continue;
                    if (watch != null) {
                        finishAttempt(id, "Meerdere horloges in de buurt. Verbind slechts één horloge.", false);
                        return;
                    }
                    watch = node;
                }
                if (watch == null) {
                    finishAttempt(id, "Geen compatibel horloge in de buurt. Controleer bluetooth en installeer beide apps uit dezelfde build van 0.4.0.", false);
                    return;
                }
                status.setText("Wachten op ontvangst…");
                Wearable.getMessageClient(this)
                    .sendRequest(watch.getId(), result ? Transfer.REPORT : Transfer.PATH,
                        result ? new byte[] {1} : proposal.encode(System.currentTimeMillis()))
                    .addOnCompleteListener(reply -> {
                        if (id != attempt) return;
                        byte[] data = reply.isSuccessful() ? reply.getResult() : null;
                        if (result) {
                            String value = data != null && data.length <= 100 ?
                                new String(data, StandardCharsets.US_ASCII) : "";
                            if (!value.matches("FPW1:[0-9]{13}(:[0-9]{1,5}){7}")) {
                                finishAttempt(id, failure, false);
                                return;
                            }
                            code = value;
                            copy.setVisibility(View.VISIBLE);
                            finishAttempt(id, "Resultaat ontvangen. Kopieer de code om je training in de webapp te bewaren.", false);
                            return;
                        }
                        boolean received = data != null && data.length == 1 && data[0] == Transfer.RECEIVED;
                        finishAttempt(id, received
                            ? "Ontvangen op het horloge. Bevestig binnen 60 seconden. Kies op je horloge Autostart voor een volgende training of Start voor de losse timer."
                            : FAILED, received);
                    });
            });
    }

    @Override protected void onPause() {
        if (send != null && !send.isEnabled()) finishAttempt(attempt, "Overdracht onderbroken. Kijk op je horloge en probeer opnieuw.", false);
        super.onPause();
    }
}
