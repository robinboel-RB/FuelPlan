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
    private static final String[] TABS = {"Home","Historiek","Horloges","Profiel"};
    private static final int HOME = 0, LOG = 1, WATCH = 2, PROFILE = 3;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private LinearLayout body, tabs;
    private ScrollView scroll;
    private int page;
    private boolean first;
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
            int restored = state.getInt("page", page);
            page = restored >= HOME && restored <= PROFILE ? restored : HOME;
            offer = PlanOffer.parse(state.getString("offer"));
        } else readIntent(getIntent());
        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);
        shell.setBackground(gradient(this,0xff142921,BG,0));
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
        tabs.setBackground(gradient(this,0xff1a3028,0xff142420,35));
        tabs.setBaselineAligned(false);
        tabs.setGravity(Gravity.CENTER_VERTICAL);
        tabs.setPadding(dp(this,3),dp(this,6),dp(this,3),dp(this,6));
        navContainer = new HorizontalScrollView(this);
        navContainer.setFillViewport(true);
        navContainer.setHorizontalScrollBarEnabled(false);
        navContainer.addView(tabs,-2,-2);
        LinearLayout.LayoutParams dock = new LinearLayout.LayoutParams(-1,-2);
        dock.setMargins(dp(this,10),dp(this,5),dp(this,10),dp(this,9));
        shell.addView(navContainer,dock);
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
        int minutes = p.getInt(prefix+"duration",120);
        int rhythm = PersonalModel.chooseInterval(minutes,p.getInt(prefix+"interval",PhonePlan.AUTO),p.getAll());
        return new PhonePlan(minutes,p.getInt("age",0),
            rhythm,p.getInt(prefix+"drink",0),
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
        body.removeAllViews();
        tabs.removeAllViews();
        scroll.scrollTo(0,0);
        nav();
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(0,0,0,dp(this,12));
        body.addView(head,-1,-2);
        TextView brand = text(head,"  FuelPlan",22,INK);
        brand.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        brand.setGravity(Gravity.CENTER_VERTICAL);
        Drawable logo = getDrawable(R.drawable.ic_fuel);
        logo.setBounds(0,0,dp(this,35),dp(this,35));
        brand.setCompoundDrawablesRelative(logo,null,null,null);
        brand.setPadding(0,0,0,0);
        if (page == HOME && !wideText()) {
            String label = AlertPlan.validWatch(watch()) ? watchName(watch()) : "Horloge kiezen";
            Button device = button(head,label,false,v -> go(WATCH));
            device.setContentDescription(label + ", open horloges");
            device.setTextSize(13);
            device.setTextColor(ACCENT);
            device.setCompoundDrawablePadding(dp(this,5));
            device.setCompoundDrawablesRelativeWithIntrinsicBounds(getDrawable(R.drawable.ic_watch),null,null,null);
            device.setLayoutParams(new LinearLayout.LayoutParams(-2,-2));
            device.setMinHeight(dp(this,48));
            device.setMinimumHeight(dp(this,48));
        }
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
                    () -> test(chosen), () -> go(HOME));
                if (!AlertPlan.validWatch(chosen))
                    button(body,first ? "Verder zonder horloge" : "Terug naar Home",false,v -> go(HOME));
                break;
            case PROFILE:
                profile();
                break;
            default:
                if (run == null) builder(plan); else live(run);
        }
    }

    private void nav() {
        boolean narrow = getResources().getConfiguration().screenWidthDp < 360;
        int cell = Math.max(dp(this,54), (getResources().getDisplayMetrics().widthPixels-dp(this,26))/TABS.length);
        for (int i=0;i<TABS.length;i++) {
            final int tab = i;
            boolean selected = i == page;
            Button b = button(tabs,TABS[i],false,v -> go(tab));
            b.setTextSize(narrow ? 11 : 12);
            b.setSelected(selected);
            b.setTextColor(selected ? ACCENT : MUTED);
            b.setBackground(bg(this,selected ? SELECTED : 0,0,30));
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
                R.drawable.ic_person}[i]).mutate();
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
        LinearLayout card = hero(body);
        kicker(card,"TRAINING",ACCENT);
        text(card,run.offer.sport() + "  ·  " + run.status(),22,INK);
        TextView clock = text(card,"",36,INK);
        clock.setTypeface(Typeface.DEFAULT_BOLD);
        clock.setFontFeatureSettings("tnum");
        PlanStrip timeline = new PlanStrip(this,run.offer);
        card.addView(timeline,-1,-2);
        TextView next = text(card,"",15,MUTED);
        button(card,"Open training",true,v -> ongoing());
        ui.post(new Runnable() {
            @Override public void run() {
                if (run.elapsed() >= run.offer.end() || !PhoneAlarm.store(HomeActivity.this).contains("link")) {
                    PhoneAlarm.reconcile(HomeActivity.this);
                    go(LOG);
                    return;
                }
                long active = run.elapsed();
                timeline.setElapsed(active);
                long t = active/1000;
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

    private boolean wideText() {
        return getResources().getConfiguration().fontScale > 1.15f
                || getResources().getConfiguration().screenWidthDp < 350;
    }

    private static String watchName(String id) {
        if ("garmin".equals(id)) return "Garmin";
        if ("coros".equals(id)) return "COROS";
        if ("galaxy".equals(id)) return "Galaxy Watch";
        return "Ander horloge";
    }

    private void planner(LinearLayout c, PhonePlan plan) {
        LinearLayout sport = new LinearLayout(this);
        sport.setPadding(dp(this,4),dp(this,4),dp(this,4),dp(this,4));
        sport.setBackground(bg(this,0x66071610,0,32));
        c.addView(sport,-1,-2);
        Button run = choice(sport,"Lopen",!plan.cycling,v -> switchSport(false));
        Button bike = choice(sport,"Fietsen",plan.cycling,v -> switchSport(true));
        if (!wideText()) {
            decorate(run,R.drawable.ic_run);
            decorate(bike,R.drawable.ic_cycle);
        }

        LinearLayout duration = new LinearLayout(this);
        duration.setGravity(Gravity.CENTER_VERTICAL);
        duration.setPadding(0,dp(this,9),0,dp(this,9));
        c.addView(duration,-1,-2);
        TextView title = text(duration,"Trainingsduur",16,INK);
        title.setPadding(0,0,dp(this,6),0);
        title.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        Button edit = button(duration,plan.duration + " min",false,v ->
            number("Trainingsduur in minuten",plan.duration,15,720,this::chooseDuration));
        edit.setContentDescription("Trainingsduur wijzigen, " + plan.duration + " minuten");
        edit.setLayoutParams(new LinearLayout.LayoutParams(-2,-2));
        edit.setTextSize(20);
        edit.setTextColor(ACCENT);
        edit.setPadding(dp(this,16),dp(this,6),dp(this,16),dp(this,6));
        edit.setCompoundDrawablesRelativeWithIntrinsicBounds(null,null,getDrawable(R.drawable.ic_edit),null);
        edit.setCompoundDrawablePadding(dp(this,9));
        if (getResources().getConfiguration().fontScale > 1.25f) {
            duration.setOrientation(LinearLayout.VERTICAL);
            title.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
            edit.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
        }

        LinearLayout presets = new LinearLayout(this);
        c.addView(presets,-1,-2);
        for (int m : new int[]{60,90,120,180}) {
            Button b = choice(presets,String.valueOf(m),m == plan.duration,v -> chooseDuration(m));
            b.setContentDescription(m + " minuten");
        }

        LinearLayout legend = new LinearLayout(this);
        legend.setPadding(0,dp(this,16),0,0);
        legend.setGravity(Gravity.CENTER);
        if (getResources().getConfiguration().fontScale > 1.15f)
            legend.setOrientation(LinearLayout.VERTICAL);
        c.addView(legend,-1,-2);
        if (plan.total()==0) {
            text(legend,"Stille timer",15,MUTED).setGravity(Gravity.CENTER);
        } else {
            if (plan.count()>0) legend(legend,plan.count()+" × 30 g",R.drawable.ic_bolt,ACCENT,
                "Eten, "+plan.count()+" keer 30 gram");
            if (plan.drinks()>0) legend(legend,plan.drinks()+" × "
                +(plan.ml==0 ? "dorstcheck" : plan.ml+" ml"),R.drawable.ic_drop,DRINK,
                "Drinken, "+plan.drinks()+" keer "+(plan.ml==0 ? "dorstcheck" : plan.ml+" milliliter bij dorst"));
        }
        PlanStrip timeline = new PlanStrip(this,AlertPlan.parse(plan.link("phone")));
        c.addView(timeline,-1,-2);
        if (plan.total()>0) {
            String label = (plan.total()==1 ? "1 seintje" : plan.total()+" seintjes   ·   Eerste")
                + " na " + timeline.firstMinute() + " min";
            Button details = button(c,label,false,v -> timeline.showTimes());
            details.setTextSize(14);
            details.setContentDescription("Eerste seintje na "+timeline.firstMinute()+" minuten. Bekijk alle tijden");
            details.setCompoundDrawablesRelativeWithIntrinsicBounds(null,null,getDrawable(R.drawable.ic_next),null);
            details.setCompoundDrawablePadding(dp(this,4));
        }
    }

    private void legend(LinearLayout row,String value,int icon,int color,String description) {
        TextView label = text(row,value,wideText() ? 15 : 17,color);
        label.setContentDescription(description);
        label.setLayoutParams(new LinearLayout.LayoutParams(-2,-2));
        label.setTypeface(Typeface.DEFAULT_BOLD);
        label.setGravity(Gravity.CENTER_VERTICAL);
        Drawable mark = getDrawable(icon).mutate();
        mark.setTint(color);
        label.setCompoundDrawablesRelativeWithIntrinsicBounds(mark,null,null,null);
        label.setCompoundDrawablePadding(dp(this,4));
        int gap = dp(this,wideText() ? 5 : 10);
        label.setPadding(gap,0,gap,dp(this,4));
    }

    private void decorate(Button target, int icon) {
        Drawable mark = getDrawable(icon).mutate();
        mark.setTint(target.getCurrentTextColor());
        target.setCompoundDrawablesRelativeWithIntrinsicBounds(mark,null,null,null);
        target.setCompoundDrawablePadding(dp(this,3));
        target.setPadding(dp(this,14),dp(this,6),dp(this,14),dp(this,6));
    }

    private Button setting(LinearLayout parent, String label, int icon, int color, View.OnClickListener action) {
        Button b = button(parent,label,false,action);
        Drawable mark = getDrawable(icon).mutate();
        mark.setTint(color);
        Drawable right = getDrawable(R.drawable.ic_next).mutate();
        right.setTint(MUTED);
        b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        b.setCompoundDrawablesRelativeWithIntrinsicBounds(mark,null,right,null);
        b.setCompoundDrawablePadding(dp(this,10));
        b.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x33c6e8ca),null,bg(this,INK,0,24)));
        b.setPadding(dp(this,3),dp(this,8),dp(this,3),dp(this,8));
        ((LinearLayout.LayoutParams)b.getLayoutParams()).topMargin = 0;
        return b;
    }

    private void builder(PhonePlan plan) {
        String device = watch();
        boolean selected = AlertPlan.validWatch(device);
        boolean galaxy = "galaxy".equals(device);
        boolean viaPhone = Watches.viaPhone(this,device);
        boolean pendingTest = PhoneAlarm.store(this).contains("testWatch");

        LinearLayout top = hero(body);
        planner(top,plan);
        if (age()==0) {
            TextView tip = text(top,"Geef je leeftijd op voor eet- en drinkmeldingen.",15,INK);
            tip.setPadding(0,dp(this,13),0,0);
            button(top,"Leeftijd invullen",true,v -> editAge());
        } else if (age()<18) {
            text(top,"Tot je 18 bent kan je de stille timer gebruiken.",15,MUTED)
                .setPadding(0,dp(this,14),0,0);
        } else {
            LinearLayout options = card(body);
            kicker(options,"JE RITME",MUTED);
            if (plan.duration<=75) text(options,"Geen eetmeldingen tot en met 75 min.",15,MUTED);
            else setting(options,"Eten  ·  " + modeLabel(),R.drawable.ic_bolt,ACCENT,v -> rhythm());
            drinkSettings(options,plan);
            PersonalModel model = new PersonalModel(plan,prefs.getAll());
            String caution = model.warning(plan);
            if (!caution.isEmpty()) text(options,caution,15,WARN);
            setting(options,"Waarom dit plan?",android.R.drawable.ic_menu_info_details,MUTED,v ->
                Kit.dialog(this).setTitle("Waarom dit plan?").setMessage(model.explanation(plan,mode()))
                  .setNegativeButton("Sluiten",null).setPositiveButton("Naar profiel",(dialog,which)->go(PROFILE)).show());
        }
        if (pendingTest) {
            text(body,"Rond eerst de polstest af voor je een training start.",15,WARN);
            return;
        }
        if (!selected) {
            button(body,"Training op telefoon",age()>0,v -> show(plan.link("phone")));
            button(body,"Horloge instellen",false,v -> go(WATCH));
            return;
        }
        if (viaPhone) phoneControls(plan,device);
        if (!"other".equals(device)) {
            String action = plan.total()>0 ? "Plan naar " + watchName(device)
                : galaxy ? "Stille timer op Galaxy Watch" : watchName(device) + " instellen";
            button(body,action,!viaPhone && age()>0,v -> {
                if (PhoneAlarm.current(this)!=null || PhoneAlarm.store(this).contains("testWatch")) { draw(); return; }
                Watches.viaPhone(this,device,false);
                if (galaxy) Watches.review(this,plan);
                else if (plan.total() > 0) Watches.sendPlan(this,plan,"coros".equals(device));
                else go(WATCH);
            });
            if (viaPhone) return;
            if (galaxy && plan.total()>0) {
                TextView code = text(body,"Plancode  ·  " + plan.code(),16,INK);
                code.setGravity(Gravity.CENTER);
                code.setPadding(0,dp(this,12),0,dp(this,8));
                code.setTextIsSelectable(true);
                text(body,"Kies Autostart voor " + plan.sport() + " op je horloge.",14,MUTED).setGravity(Gravity.CENTER);
            } else if (plan.total()==0) {
                text(body,"Je plan heeft geen seintjes. Zet eerdere meldingen ook op je horloge uit.",14,WARN)
                    .setPadding(dp(this,6),dp(this,10),dp(this,6),0);
            }
            button(body,"Meldingen via telefoon",false,v -> {
                Watches.viaPhone(this,device,true);
                go(WATCH);
            });
            button(body,"Enkel op telefoon",false,v -> show(plan.link("phone")));
        }
    }

    private void phoneControls(PhonePlan plan, String device) {
        LinearLayout phone = card(body);
        kicker(phone,"VIA JE TELEFOON",MUTED);
        boolean checked = PhoneAlarm.confirmedAt(this,device)>0;
        text(phone,!PhoneAlarm.ready(this) && plan.total()>0 ? "Controleer je meldingen en alarmen voor de start." :
            checked ? "Je hebt de polstest bevestigd." : "Doorgestuurde meldingen nog niet getest.",15,MUTED);
        text(phone,"Hou je telefoon bij je. Laat de voedingstimer op je horloge uit.",14,MUTED);
        if (!checked) button(phone,"Meldingen instellen",true,v -> go(WATCH));
        button(phone,"Bekijk en start mijn training",checked,v -> show(plan.link(device)));
        if (checked) button(phone,"Instellingen en polstest",false,v -> go(WATCH));
        button(phone,"Enkel op telefoon",false,v -> show(plan.link("phone")));
    }

    private void drinkSettings(LinearLayout c, PhonePlan plan) {
        setting(c,"Drinken  ·  " + (plan.drink==0 ? "Uit" : "Om de "+plan.drink+" min"),R.drawable.ic_drop,DRINK,v ->
            Kit.dialog(this).setTitle("Drinkmomenten")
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
        setting(c,"Per keer  ·  " + (plan.ml==0 ? "Op dorst" : plan.ml+" ml bij dorst"),R.drawable.ic_portion,DRINK,v ->
            Kit.dialog(this).setTitle("Eigen geteste portie")
                .setItems(plan.drink==15 ? new String[]{"Op dorst","100 ml","150 ml"} :
                        new String[]{"Op dorst","100 ml","150 ml","200 ml"},(d,index)-> {
                    prefs.edit().putInt(key("ml"),new int[]{0,100,150,200}[index]).apply();
                    update();
                }).setNegativeButton("Annuleren",null).show());
    }

    private String modeLabel() { return mode()==-1 ? "Automatisch" : mode()==0 ? "Uit" : "Om de " + mode() + " min"; }
    private void rhythm() {
        Kit.dialog(this).setTitle("Eetmeldingen")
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
        LinearLayout c = hero(body);
        text(c,"Profiel",27,INK);
        button(c,age()==0 ? "Leeftijd invullen" : "Leeftijd  ·  " + age() + " jaar",false,v -> editAge());
        button(c,"Horloge wijzigen of testen",false,v -> go(WATCH));
        AthleteProfile.render(this,body,prefs,this::update);
        LinearLayout info = card(body);
        text(info,plan.sport() + "  ·  " + plan.duration + " min",20,INK);
        text(info,"Wijzigingen gelden voor deze sport. Kies op Home een andere sport of zet je plan opnieuw op je horloge.",15,MUTED);
        if (age()>=18) {
            setting(info,"Eten  ·  " + modeLabel(),R.drawable.ic_bolt,ACCENT,v -> rhythm());
            drinkSettings(info,plan);
        }
        LinearLayout about = card(body);
        text(about,"Over je plan",20,INK);
        text(about,"Eetmeldingen starten pas bij een geplande duur van meer dan 75 minuten. De automatische stand kijkt ook naar je inspanning en wat je al hebt getest. Bekijk op Home waarom je dit ritme krijgt.",15,MUTED);
        text(about,"Drinkmomenten kies je apart. Een dorstcheck telt nooit als inname. Eet- en drinkseintjes zijn bedoeld voor volwassenen.",15,MUTED);
        text(about,"Je profiel, plannen en laatste 50 trainingen staan lokaal op je telefoon. De webversie heeft een eigen historiek. Alleen als je bevestigt, stuur je het gekozen plan naar Garmin of COROS.",15,MUTED);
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
        AlertDialog dialog = Kit.dialog(this).setTitle(title).setView(box)
            .setPositiveButton("Bewaren",null).setNegativeButton("Annuleren",null).show();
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
