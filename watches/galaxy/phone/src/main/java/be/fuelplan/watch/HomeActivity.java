package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.Locale;

import static be.fuelplan.watch.Kit.*;

/** Native Android entry point. The alarm receiver owns real sessions, never the UI clock. */
public final class HomeActivity extends Activity {
    private static final String[] TABS = {"Home","Historiek","Horloges","Profiel","Simulatie"};
    private static final int HOME = 0, LOG = 1, WATCH = 2, PROFILE = 3, DEMO = 4;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private LinearLayout body, tabs;
    private ScrollView scroll;
    private int page;
    private boolean first;
    private Demo demo;
    private String pending;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("phone-profile-v1", MODE_PRIVATE);
        PhoneAlarm.channel(this);
        first = !prefs.getBoolean("introduced",false);
        page = first && PhoneAlarm.current(this) == null ? WATCH : HOME;
        if (state != null) page = state.getInt("page", page);
        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);
        shell.setBackgroundColor(BG);
        scroll = new ScrollView(this);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int p = dp(this,16);
        int side = Math.max(p,(getResources().getDisplayMetrics().widthPixels-dp(this,580))/2);
        body.setPadding(side,p,side,p);
        scroll.addView(body);
        scroll.setFillViewport(true);
        shell.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        tabs = new LinearLayout(this);
        tabs.setBackgroundColor(0xff0f2136);
        tabs.setGravity(Gravity.CENTER_VERTICAL);
        tabs.setPadding(dp(this,3),dp(this,6),dp(this,3),dp(this,6));
        shell.addView(tabs,-1,-2);
        setContentView(shell);
        insets(shell);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putInt("page",page);
    }

    @Override protected void onResume() {
        super.onResume();
        PhoneAlarm.reconcile(this);
        SharedPreferences alarms = PhoneAlarm.store(this);
        String activeWatch = alarms.getString("watch", "");
        if (AlertPlan.validWatch(activeWatch) && (PhoneAlarm.current(this) != null ||
                (pending != null && PhoneAlarm.confirmedAt(this,activeWatch) > 0) ||
                !prefs.contains("watch"))) {
            prefs.edit().putString("watch",activeWatch).apply();
        }
        if (first && (PhoneAlarm.current(this) != null || PhoneAlarm.confirmedAt(this,watch()) > 0)) {
            introduced();
            page = HOME;
        }
        pending = null;
        draw();
    }

    @Override protected void onPause() {
        ui.removeCallbacksAndMessages(null);
        if (demo != null) demo.pause();
        super.onPause();
    }

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        Watches.onActivityResult(this,requestCode,resultCode,data);
    }

    private void introduced() {
        first = false;
        prefs.edit().putBoolean("introduced",true).apply();
    }

    private void go(int target) {
        if (target != WATCH) introduced();
        page = target;
        draw();
    }

    private String watch() { return prefs.getString("watch",""); }
    private int age() { return prefs.getInt("age",0); }
    private int mode() { return prefs.getInt("interval",PhonePlan.AUTO); }
    private PhonePlan plan() { return new PhonePlan(prefs.getInt("duration",120),age(),mode()); }

    private void draw() {
        ui.removeCallbacksAndMessages(null);
        if (demo != null) { demo.pause(); demo = null; }
        body.removeAllViews();
        tabs.removeAllViews();
        scroll.scrollTo(0,0);
        nav();
        TextView brand = text(body,"  FuelPlan",22,INK);
        brand.setGravity(Gravity.CENTER_VERTICAL);
        Drawable logo = getDrawable(R.drawable.ic_fuel);
        logo.setBounds(0,0,dp(this,35),dp(this,35));
        brand.setCompoundDrawablesRelative(logo,null,null,null);
        brand.setPadding(0,0,0,dp(this,14));
        PhoneAlarm.Session run = PhoneAlarm.current(this);
        PhonePlan plan = plan();
        String test = PhoneAlarm.store(this).getString("testWatch",null);
        if (test != null) {
            LinearLayout testCard = card(body);
            text(testCard,PhoneAlarm.canVerify(this) ? "Code op je horloge gezien?" : "Je test loopt",19,INK);
            button(testCard,"Naar mijn test",true,v -> test(test));
        }
        if (run != null && page != HOME) {
            Button running = button(body,run.status() + "  ·  Open training",false,v -> ongoing());
            ((LinearLayout.LayoutParams)running.getLayoutParams()).bottomMargin = dp(this,14);
        }
        switch (page) {
            case LOG:
                Logbook.render(this,body);
                break;
            case WATCH:
                String chosen = run != null ? run.offer.watch : watch();
                Watches.render(this,body,chosen,run == null ? plan.duration : run.offer.plan.duration,
                    run == null ? plan.interval : run.offer.plan.interval,run != null,
                    choice -> { prefs.edit().putString("watch",choice).apply(); draw(); },
                    () -> test(chosen));
                button(body,first ? "Voorlopig overslaan" : "Terug naar Home",false,v -> go(HOME));
                break;
            case PROFILE:
                profile();
                break;
            case DEMO:
                if (run == null) demo = new Demo(body,plan);
                else text(card(body),"Rond eerst je echte training af.",18,WARN);
                break;
            default:
                if (run == null) builder(plan); else live(run);
        }
    }

    private void nav() {
        boolean narrow = getResources().getConfiguration().screenWidthDp < 360;
        for (int i=0;i<TABS.length;i++) {
            final int tab = i;
            boolean selected = i == page;
            Button b = button(tabs,TABS[i],false,v -> go(tab));
            b.setTextSize(narrow ? 11 : 12);
            b.setSelected(selected);
            b.setTextColor(selected ? ACCENT : MUTED);
            b.setBackground(bg(this,selected ? 0xff173949 : 0,0,14));
            int pad = dp(this,8);
            b.setPadding(0,pad,0,pad);
            b.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
            b.setCompoundDrawablePadding(dp(this,4));
            Drawable icon = getDrawable(new int[]{R.drawable.ic_home,R.drawable.ic_log,R.drawable.ic_watch,
                R.drawable.ic_person,R.drawable.ic_demo}[i]).mutate();
            icon.setTint(selected ? ACCENT : MUTED);
            b.setCompoundDrawablesRelativeWithIntrinsicBounds(null,icon,null,null);
        }
    }

    private void test(String device) {
        pending = device;
        show("fuelplan://alerts/v1?watch=" + device);
    }
    private void show(String uri) {
        startActivity(new Intent(this,AlertsActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse(uri)));
    }
    private void ongoing() { startActivity(new Intent(this,AlertsActivity.class)); }

    private void live(PhoneAlarm.Session run) {
        LinearLayout card = card(body);
        text(card,"ECHTE TRAINING",13,ACCENT);
        text(card,run.status(),22,INK);
        TextView clock = text(card,"",36,INK);
        clock.setTypeface(Typeface.MONOSPACE,Typeface.BOLD);
        TextView next = text(card,"",15,MUTED);
        button(card,"Open training",true,v -> ongoing());
        ui.post(new Runnable() {
            @Override public void run() {
                if (run.elapsed() >= run.offer.end() || !PhoneAlarm.store(HomeActivity.this).contains("link")) {
                    PhoneAlarm.reconcile(HomeActivity.this);
                    go(LOG);
                    return;
                }
                long t = run.elapsed()/1000;
                clock.setText(String.format(Locale.ROOT,"%d:%02d:%02d",t/3600,t/60%60,t%60));
                long delay = run.untilNext();
                next.setText(delay > 0 ? "Volgend seintje over " + ((delay+59999)/60000) + " min" :
                    run.running() ? "Geen volgende melding" : "Hervat in je training.");
                if (run.running()) ui.postDelayed(this,1000);
            }
        });
    }

    private void chooseDuration(int value) {
        prefs.edit().putInt("duration",value).apply();
        draw();
    }
    private void builder(PhonePlan plan) {
        LinearLayout c = card(body);
        text(c,"ECHTE TRAINING",13,ACCENT);
        text(c,"Je loopplan",27,INK);
        text(c,"Duur in minuten",15,MUTED);
        LinearLayout choices = new LinearLayout(this);
        c.addView(choices,-1,-2);
        for (int m : new int[]{60,90,120,180}) {
            Button b = button(choices,String.valueOf(m),m == plan.duration,v -> chooseDuration(m));
            b.setContentDescription(m + " minuten");
            b.setSelected(m == plan.duration);
            b.setPadding(0,dp(this,8),0,dp(this,8));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0,-2,1);
            if (m != 60) p.setMarginStart(dp(this,6));
            b.setLayoutParams(p);
        }
        button(c,"Duur wijzigen  ·  " + plan.duration + " min",false,v ->
            number("Trainingsduur in minuten",plan.duration,15,720,this::chooseDuration));
        button(c, "Ritme  ·  " + modeLabel(), false,v -> rhythm());
        c.addView(new PlanStrip(this,plan),-1,dp(this,36));
        if (age()==0) {
            text(c,"Vul je leeftijd in om eetmeldingen te gebruiken. Zonder leeftijd start je met een stille timer.",15,MUTED);
            button(c,"Leeftijd invullen",false,v -> editAge());
        } else if (plan.interval == 0) {
            text(c,age()<18 ? "Stille timer voor lopers jonger dan 18." : plan.duration<=75 ?
                "Tot en met 75 min zijn er geen eetmeldingen." : "Je hebt de eetmeldingen uitgezet.",15,MUTED);
        } else {
            text(c,plan.count() + " × 30 g koolhydraten",20,INK);
            text(c,"Actieve minuten  ·  " + plan.moments(),15,ACCENT);
        }
        if (AlertPlan.validWatch(watch())) {
            button(c,"Bekijk en start mijn training",true,v -> show(plan.link(watch())));
        } else {
            button(c,"Kies eerst je horloge",true,v -> go(WATCH));
        }
        LinearLayout status = card(body);
        String device = watch();
        boolean checked = PhoneAlarm.confirmedAt(this,device)>0;
        text(status,"galaxy".equals(device) ? "Galaxy Watch" : "garmin".equals(device) ? "Garmin" :
            "coros".equals(device) ? "COROS" : "Horloge instellen",20,INK);
        text(status,!PhoneAlarm.ready(this) ? "Toestemming voor meldingen of alarmen ontbreekt." :
            checked ? "Je hebt de test op je pols bevestigd." : "Ontvangst op je horloge nog niet bevestigd.",
            15,checked && PhoneAlarm.ready(this) ? ACCENT : MUTED);
        button(status,checked ? "Instellingen en test" : "Horloge instellen en testen",false,v -> go(WATCH));
        text(body,"Laat één timer lopen. Start en pauzeer op het toestel dat je meldingen plant.",14,MUTED);
    }

    private String modeLabel() { return mode()==-1 ? "Automatisch" : mode()==0 ? "Uit" : "Om de " + mode() + " min"; }
    private void rhythm() {
        new AlertDialog.Builder(this).setTitle("Meldingsritme")
            .setItems(new String[]{"Automatisch","Uit","Om de 60 min","Om de 30 min"},(d,i)-> {
                prefs.edit().putInt("interval",new int[]{-1,0,60,30}[i]).apply();
                draw();
            }).show();
    }
    private void editAge() {
        number("Je leeftijd",age(),16,90,n -> { prefs.edit().putInt("age",n).apply(); draw(); });
    }
    private void profile() {
        LinearLayout c = card(body);
        text(c,"Profiel",27,INK);
        text(c,"Instellingen gelden voor je volgende training.",15,MUTED);
        button(c,age()==0 ? "Leeftijd invullen" : "Leeftijd  ·  " + age() + " jaar",false,v -> editAge());
        button(c,"Meldingsritme  ·  " + modeLabel(),false,v -> rhythm());
        button(c,"Horloge wijzigen of testen",false,v -> go(WATCH));
        LinearLayout info = card(body);
        text(info,"Over je plan",20,INK);
        text(info,"Je leeftijd, ritme en duur bepalen het schema. Tot en met 75 minuten of onder 18 jaar blijft de timer stil. De automatische stand geeft daarna om de 60 minuten een seintje en bij meer dan 150 minuten om de 30 minuten.",15,MUTED);
        text(info,"De timer registreert alleen wat je zelf aangeeft. Je gegevens en de laatste 50 trainingen staan lokaal op deze telefoon. De webversie heeft haar eigen historiek.",15,MUTED);
    }

    private void number(String title,int current,int min,int max,java.util.function.IntConsumer done) {
        EditText field = new EditText(this);
        field.setInputType(InputType.TYPE_CLASS_NUMBER);
        field.setHint(min+" tot "+max);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(3)});
        if (current>0) field.setText(String.valueOf(current));
        field.setSelectAllOnFocus(true);
        LinearLayout box = new LinearLayout(this);
        box.setPadding(dp(this,24),dp(this,8),dp(this,24),dp(this,6));
        box.addView(field,-1,-2);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(title).setView(box)
            .setPositiveButton("Bewaren",null).setNegativeButton("Annuleren",null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            int value;
            try { value = Integer.parseInt(field.getText().toString()); }
            catch (NumberFormatException invalid) { value = -1; }
            if (value<min || value>max) { field.setError("Kies "+min+" tot "+max+"."); return; }
            dialog.dismiss();
            done.accept(value);
        });
    }
}
