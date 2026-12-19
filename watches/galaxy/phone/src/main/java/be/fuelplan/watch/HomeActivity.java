package be.fuelplan.watch;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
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
import android.view.View;
import android.widget.HorizontalScrollView;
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
    private PlanOffer offer;
    private String notice;
    private HorizontalScrollView navContainer;
    private static final String STORE = "phone-profile-v1";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences(STORE, MODE_PRIVATE);
        PhoneAlarm.channel(this);
        first = !prefs.getBoolean("introduced",false);
        page = first && PhoneAlarm.current(this) == null ? WATCH : HOME;
        if (state != null) {
            page = state.getInt("page", page);
            offer = PlanOffer.parse(state.getString("offer"));
        } else readIntent(getIntent());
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
        tabs.setBackgroundColor(PANEL);
        tabs.setBaselineAligned(false);
        tabs.setGravity(Gravity.CENTER_VERTICAL);
        tabs.setPadding(dp(this,3),dp(this,6),dp(this,3),dp(this,6));
        navContainer = new HorizontalScrollView(this);
        navContainer.setFillViewport(true);
        navContainer.setHorizontalScrollBarEnabled(false);
        navContainer.addView(tabs,-2,-2);
        shell.addView(navContainer,-1,-2);
        setContentView(shell);
        insets(shell);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putInt("page",page);
        if (offer != null) state.putString("offer",offer.uri);
    }

    private void readIntent(Intent intent) {
        offer = null;
        notice = null;
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        String link = intent.getDataString();
        if (PlanOffer.HOME.equals(link)) return;
        offer = PlanOffer.parse(link);
        if (offer == null) notice = "Ongeldige plancode of link. Je instellingen zijn behouden.";
        else page = HOME;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readIntent(intent);
        draw();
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
        offer = null;
        notice = null;
        if (target != WATCH) introduced();
        page = target;
        draw();
    }

    private String watch() { return prefs.getString("watch",""); }
    private int age() { return prefs.getInt("age",0); }
    private String key(String field) { return prefs.getBoolean("cycling",false) ? "cycling."+field : field; }
    private int mode() { return prefs.getInt(key("interval"),PhonePlan.AUTO); }

    // Existing running settings survive the upgrade. A cycling plan has its own saved rhythm.
    static PhonePlan savedPlan(Context context) {
        SharedPreferences p = context.getSharedPreferences(STORE,MODE_PRIVATE);
        boolean cycling = p.getBoolean("cycling",false);
        String prefix = cycling ? "cycling." : "";
        return new PhonePlan(p.getInt(prefix+"duration",120),p.getInt("age",0),
            p.getInt(prefix+"interval",PhonePlan.AUTO),p.getInt(prefix+"drink",0),
            p.getInt(prefix+"ml",0),cycling);
    }

    private void review(PlanOffer proposal) {
        Transfer t = proposal.transfer;
        boolean alerts = t.interval>0 || t.drink>0;
        LinearLayout c = card(body);
        kicker(c,"VOORSTEL UIT EEN LINK",ACCENT);
        text(c,proposal.cycling ? "Fietsen" : "Lopen",26,INK);
        text(c,t.summary(),18,INK);
        if (t.drink>0 && t.drink>=t.duration) {
            text(c,"Drinkritme om de "+t.drink+" min. De training eindigt vóór of op het eerste drinkmoment.",15,MUTED);
        }
        text(c,"Dit vervangt je plan voor deze sport op je telefoon. Je start geen training en je horloge blijft ongewijzigd.",15,MUTED);
        if (alerts && age()<18) {
            text(c,age()==0 ? "Vul eerst je leeftijd in om seintjes te gebruiken." : "Seintjes zijn enkel beschikbaar vanaf 18 jaar.",15,WARN);
            if (age()==0) button(c,"Leeftijd invullen",true,v -> editAge());
        } else {
            Button accept = button(c,"Plan overnemen",true,v -> {
                if (offer != proposal || PhoneAlarm.current(this) != null ||
                        PhoneAlarm.store(this).contains("testWatch") || (alerts && age()<18)) {
                    draw();
                    return;
                }
                String prefix = proposal.cycling ? "cycling." : "";
                prefs.edit().putBoolean("cycling",proposal.cycling)
                    .putInt(prefix+"duration",t.duration).putInt(prefix+"interval",t.interval)
                    .putInt(prefix+"drink",t.drink).putInt(prefix+"ml",t.ml).apply();
                go(HOME);
            });
            accept.setFilterTouchesWhenObscured(true);
        }
        button(c,"Mijn plan behouden",false,v -> go(HOME));
    }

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
        PhonePlan plan = savedPlan(this);
        String test = PhoneAlarm.store(this).getString("testWatch",null);
        if (offer != null) {
            if (run == null && test == null) {
                review(offer);
                return;
            }
            offer = null;
            notice = "Rond eerst je training of polstest af. Open daarna de link opnieuw.";
        }
        if (notice != null) text(body,notice,15,WARN);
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
                text(body,"Historiek",27,INK);
                Logbook.render(this,body);
                break;
            case WATCH:
                String chosen = run != null && AlertPlan.validWatch(run.offer.watch) ? run.offer.watch : watch();
                Watches.render(this,body,chosen,plan,run != null,
                    choice -> { prefs.edit().putString("watch",choice).apply(); draw(); },
                    () -> test(chosen));
                button(body,first ? "Verder zonder horloge" : "Terug naar Home",false,v -> go(HOME));
                break;
            case PROFILE:
                profile();
                break;
            case DEMO:
                if (run == null && test == null) demo = new Demo(body,plan);
                else text(card(body),run==null ? "Rond eerst je polstest af." : "Rond eerst je echte training af.",18,WARN);
                break;
            default:
                if (run == null) builder(plan); else live(run);
        }
    }

    private void nav() {
        boolean narrow = getResources().getConfiguration().screenWidthDp < 360;
        int cell = Math.max(dp(this,54), (getResources().getDisplayMetrics().widthPixels-dp(this,6))/TABS.length);
        for (int i=0;i<TABS.length;i++) {
            final int tab = i;
            boolean selected = i == page;
            Button b = button(tabs,TABS[i],false,v -> go(tab));
            b.setTextSize(narrow ? 11 : 12);
            b.setSelected(selected);
            b.setTextColor(selected ? ACCENT : MUTED);
            b.setBackground(bg(this,selected ? SELECTED : 0,0,14));
            int pad = dp(this,8);
            b.setPadding(0,pad,0,pad);
            int needed = Math.round(b.getPaint().measureText(TABS[i])) + dp(this,4);
            b.setLayoutParams(new LinearLayout.LayoutParams(Math.max(cell,needed),-2));
            if (selected) b.post(() -> {
                if (b.getParent()==tabs) {
                    int left = b.getLeft(), right = b.getRight();
                    navContainer.scrollTo(Math.max(right-navContainer.getWidth(),Math.min(left,navContainer.getScrollX())),0);
                }
            });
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
        kicker(card,"ECHTE TRAINING",ACCENT);
        text(card,run.offer.sport() + "  ·  " + run.status(),22,INK);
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
                long due = run.offer.next(run.elapsed());
                next.setText(delay > 0 && due > 0 ? run.offer.cue(due) + " over " + ((delay+59999)/60000) + " min" :
                    run.running() ? "Geen volgende melding" : "Hervat in je training.");
                if (run.running()) ui.postDelayed(this,1000);
            }
        });
    }

    private void update() {
        int position = scroll.getScrollY();
        draw();
        if (position > 0) ui.post(() -> scroll.scrollTo(0,position));
    }

    private void chooseDuration(int value) {
        prefs.edit().putInt(key("duration"),value).apply();
        update();
    }

    private void switchSport(boolean cycling) {
        prefs.edit().putBoolean("cycling",cycling).apply();
        update();
    }

    private void installWatch() {
        if (PhoneAlarm.current(this) != null) { draw(); return; }
        prefs.edit().putString("watch","galaxy").apply();
        WatchInstallActivity.open(this);
    }

    private void builder(PhonePlan plan) {
        String device = watch();
        boolean selected = AlertPlan.validWatch(device);
        boolean galaxy = "galaxy".equals(device);
        LinearLayout c = card(body);
        kicker(c,"JE TRAININGSPLAN",ACCENT);
        LinearLayout sport = new LinearLayout(this);
        c.addView(sport,-1,-2);
        choice(sport,"Lopen",!plan.cycling,v -> switchSport(false));
        choice(sport,"Fietsen",plan.cycling,v -> switchSport(true));

        Button duration = button(c,plan.duration + " min",false,v ->
            number("Trainingsduur in minuten",plan.duration,15,720,this::chooseDuration));
        duration.setTextSize(28);
        duration.setTypeface(Typeface.DEFAULT_BOLD);
        duration.setContentDescription("Trainingsduur wijzigen, " + plan.duration + " minuten");
        Drawable edit = getDrawable(R.drawable.ic_edit).mutate();
        edit.setTint(MUTED);
        duration.setCompoundDrawablesRelativeWithIntrinsicBounds(null,null,edit,null);
        LinearLayout presets = new LinearLayout(this);
        LinearLayout.LayoutParams space = new LinearLayout.LayoutParams(-1,-2);
        space.topMargin = dp(this,6);
        space.bottomMargin = dp(this,8);
        c.addView(presets,space);
        for (int m : new int[]{60,90,120,180}) {
            Button b = choice(presets,String.valueOf(m),m == plan.duration,v -> chooseDuration(m));
            b.setContentDescription(m + " minuten");
        }
        if (age()==0) {
            text(c,"Wil je eet- en drinkmeldingen? Vul eenmalig je leeftijd in. Je kan ook een stille timer gebruiken.",15,MUTED);
            button(c,"Leeftijd invullen",true,v -> editAge());
        } else if (age()<18) {
            text(c,"Tot je 18 bent kan je de stille timer gebruiken.",15,MUTED);
        } else {
            if (plan.duration<=75) text(c,"Geen eetmeldingen tot en met 75 min.",15,MUTED);
            else button(c,"Eten  ·  " + modeLabel(),false,v -> rhythm());
            drinkSettings(c,plan);
            if (plan.total()>0) {
                c.addView(new PlanStrip(this,plan),-1,dp(this,plan.count()>0 && plan.drinks()>0 ? 44 : 30));
                if (plan.count()>0) text(c,plan.count()+" × 30 g  ·  om de "+plan.interval+" min",16,ACCENT);
                if (plan.drinks()>0) text(c,plan.drinks()+" × "
                    +(plan.ml==0 ? "dorstcheck" : plan.ml+" ml bij dorst")+"  ·  om de "+plan.drink+" min",16,DRINK);
                button(c,plan.total() + (plan.total()==1 ? " seintje" : " seintjes") + "  ·  Bekijk tijden",false,v -> timing(plan));
            }
        }
        if (PhoneAlarm.store(this).contains("testWatch")) {
            text(c,"Rond eerst de polstest af voor je een training start.",15,WARN);
            return;
        }

        if (galaxy || !selected) {
            LinearLayout wrist = card(body);
            kicker(wrist,"GALAXY WATCH",ACCENT);
            if (!selected) {
                text(wrist,"Train zonder telefoon",21,INK);
                button(wrist,"Galaxy Watch installeren",true,v -> installWatch());
                button(wrist,"Ander horloge kiezen",false,v -> go(WATCH));
            } else {
                button(wrist,"Plan naar Galaxy Watch",true,v -> Watches.review(this,plan));
                if (plan.total()>0) {
                    TextView code = text(wrist,"Plancode  ·  " + plan.code(),21,INK);
                    code.setPadding(0,dp(this,10),0,dp(this,6));
                    code.setTextIsSelectable(true);
                    text(wrist,"Neem de code over of stuur je plan door. Kies daarna Autostart voor " + plan.sport() + " op je horloge.",15,MUTED);
                } else {
                    text(wrist,"Stille timer",21,INK).setPadding(0,dp(this,10),0,dp(this,6));
                    text(wrist,"Voor Autostart heb je minstens één seintje nodig. Zet een vorig schema zelf uit op het horloge.",15,MUTED);
                }
                button(wrist,"Galaxy Watch installeren",false,v -> installWatch());
            }
        }

        LinearLayout phone = card(body);
        kicker(phone,"VIA JE TELEFOON",MUTED);
        if (galaxy) text(phone,"Gebruik dit alleen als je timer op je horloge uitstaat.",15,MUTED);
        if (selected) {
            boolean checked = PhoneAlarm.confirmedAt(this,device)>0;
            String name = galaxy ? "Galaxy Watch" : "garmin".equals(device) ? "Garmin" : "COROS";
            text(phone,name,19,INK);
            text(phone,!PhoneAlarm.ready(this) && plan.total()>0 ? "Controleer je meldingen en alarmen voor de start." :
                checked ? "Je hebt de polstest bevestigd." : "Doorgestuurde meldingen nog niet getest.",15,MUTED);
            button(phone,"Bekijk en start mijn training",!galaxy,v -> show(plan.link(device)));
            button(phone,"Enkel op telefoon",false,v -> show(plan.link("phone")));
            button(phone,"Instellingen en polstest",false,v -> go(WATCH));
        } else {
            text(phone,"Je kan rechtstreeks op deze telefoon trainen. Je hebt geen horloge nodig.",15,MUTED);
            button(phone,"Training op telefoon",true,v -> show(plan.link("phone")));
        }
    }

    private void timing(PhonePlan plan) {
        StringBuilder rows = new StringBuilder();
        for (int minute=1; minute<plan.duration; minute++) {
            boolean food = plan.interval > 0 && minute%plan.interval==0;
            boolean drink = plan.drink > 0 && minute%plan.drink==0;
            if (!food && !drink) continue;
            if (rows.length() > 0) rows.append('\n');
            rows.append(String.format(Locale.ROOT,"%d:%02d   ·   ",minute/60,minute%60));
            if (food) rows.append("30 g");
            if (food && drink) rows.append(" + ");
            if (drink) rows.append(plan.ml>0 ? plan.ml + " ml bij dorst" : "Dorstcheck");
        }
        new AlertDialog.Builder(this).setTitle("Tijd sinds de start")
            .setMessage(rows.toString()).setNegativeButton("Sluiten",null)
            .setPositiveButton("Simuleer",(dialog,index)->go(DEMO)).show();
    }

    private void drinkSettings(LinearLayout c, PhonePlan plan) {
        button(c,"Drinken  ·  " + (plan.drink==0 ? "Uit" : "Om de "+plan.drink+" min"),false,v ->
            new AlertDialog.Builder(this).setTitle("Drinkmomenten")
                .setItems(new String[]{"Uit","Om de 15 min","Om de 20 min","Om de 30 min","Om de 60 min"},(d,index)-> {
                    int every = new int[]{0,15,20,30,60}[index];
                    // Never silently substitute a different volume when switching interval.
                    int portion = plan.ml*60<=600*every ? plan.ml : 0;
                    prefs.edit().putInt(key("drink"),every).putInt(key("ml"),portion).apply();
                    update();
                }).setNegativeButton("Annuleren",null).show());
        if (plan.drink==0) return;
        if (plan.drinks()==0) {
            text(c,"De training eindigt vóór of op het eerste drinkmoment.",14,MUTED);
            return;
        }
        button(c,"Per keer  ·  " + (plan.ml==0 ? "Op dorst" : plan.ml+" ml bij dorst"),false,v ->
            new AlertDialog.Builder(this).setTitle("Eigen geteste portie")
                .setItems(plan.drink==15 ? new String[]{"Op dorst","100 ml","150 ml"} :
                        new String[]{"Op dorst","100 ml","150 ml","200 ml"},(d,index)-> {
                    prefs.edit().putInt(key("ml"),new int[]{0,100,150,200}[index]).apply();
                    update();
                }).setNegativeButton("Annuleren",null).show());
    }

    private String modeLabel() { return mode()==-1 ? "Automatisch" : mode()==0 ? "Uit" : "Om de " + mode() + " min"; }
    private void rhythm() {
        new AlertDialog.Builder(this).setTitle("Eetmeldingen")
            .setItems(new String[]{"Automatisch","Uit","Om de 60 min","Om de 30 min"},(d,i)-> {
                prefs.edit().putInt(key("interval"),new int[]{-1,0,60,30}[i]).apply();
                update();
            }).setNegativeButton("Annuleren",null).show();
    }
    private void editAge() {
        number("Je leeftijd",age(),16,90,n -> { prefs.edit().putInt("age",n).apply(); update(); });
    }
    private void profile() {
        PhonePlan plan = savedPlan(this);
        LinearLayout c = card(body);
        text(c,"Profiel",27,INK);
        button(c,age()==0 ? "Leeftijd invullen" : "Leeftijd  ·  " + age() + " jaar",false,v -> editAge());
        button(c,"Horloge wijzigen of testen",false,v -> go(WATCH));
        LinearLayout info = card(body);
        text(info,"Je volgende training",20,INK);
        text(info,"Lopen en fietsen hebben elk een eigen plan. Op Home kies je de sport. Wijzigingen zet je zelf opnieuw op je horloge.",15,MUTED);
        if (age()>=18) {
            button(info,plan.sport()+"  ·  Eten  ·  " + modeLabel(),false,v -> rhythm());
            drinkSettings(info,plan);
        }
        LinearLayout about = card(body);
        text(about,"Over je plan",20,INK);
        text(about,"Eetmeldingen starten pas bij een geplande duur van meer dan 75 minuten. De automatische stand gebruikt dan een interval van 60 minuten en boven 150 minuten een interval van 30 minuten.",15,MUTED);
        text(about,"Drinkmomenten kies je apart. Een dorstcheck telt nooit als inname. Eet- en drinkseintjes zijn bedoeld voor volwassenen.",15,MUTED);
        text(about,"Je profiel, plannen en laatste 50 trainingen staan lokaal op je telefoon. De webversie heeft een eigen historiek.",15,MUTED);
    }

    private void number(String title,int current,int min,int max,java.util.function.IntConsumer done) {
        EditText field = new EditText(this);
        field.setInputType(InputType.TYPE_CLASS_NUMBER);
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        field.setContentDescription(title);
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
        field.requestFocus();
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
