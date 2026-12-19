package be.fuelplan.watch;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

/** Activity and receiver run on the same main looper. Only schedule while away. */
public final class Reminder extends BroadcastReceiver {
    private static final String CHANNEL = "plan-check";
    private static final int ID = 1;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("timer", Context.MODE_PRIVATE);
    }

    private static int boot(Context context) {
        return Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    }

    static boolean restore(Context context, Plan p) {
        SharedPreferences store = prefs(context);
        p.duration = store.getInt("duration", 120);
        p.interval = store.getInt("interval", 60);
        p.saved = store.getLong("saved", 0);
        p.seen = store.getInt("seenMinute", store.getInt("seen", 0) * p.interval);
        p.pending = store.getInt("pending", 0);
        p.drink = store.getInt("drink", 0);
        p.ml = store.getInt("ml", 0);
        p.grams = store.getInt("grams", 0);
        p.drinks = store.getInt("drinks", 0);
        p.startUtc = store.getLong("startUtc", 0);
        p.finished = store.getBoolean("finished", p.saved >= p.end());
        p.automatic = store.getBoolean("automatic", false);
        p.mode = store.getInt("mode", Plan.OFF);
        int current = boot(context);
        boolean same = current >= 0 && current == store.getInt("boot", -1);
        p.started = same ? store.getLong("started", -1) : -1;
        if (!same) p.pending = 0;
        return !same && store.getLong("started", -1) >= 0;
    }

    static void save(Context context, Plan p) {
        prefs(context).edit().putInt("duration", p.duration).putInt("interval", p.interval)
            .putLong("saved", p.saved).putLong("started", p.started)
            .putInt("drink", p.drink).putInt("ml", p.ml)
            .putLong("startUtc", p.startUtc).putBoolean("automatic", p.automatic).putBoolean("finished", p.finished)
            .putInt("grams", p.grams).putInt("drinks", p.drinks).putInt("pending", p.pending)
            .putInt("mode", p.mode).putInt("seenMinute", p.seen).putInt("boot", boot(context)).apply();
    }

    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean allowed(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return boot(c) >= 0 && manager.areNotificationsEnabled()
            && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    private static Intent intent(Context c) {
        return new Intent(c, Reminder.class);
    }

    static void cancel(Context c) {
        prefs(c).edit().remove("target").apply();
        PendingIntent old = PendingIntent.getBroadcast(c, ID, intent(c),
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (old != null) c.getSystemService(AlarmManager.class).cancel(old);
        c.getSystemService(NotificationManager.class).cancel(ID);
    }

    static void schedule(Context c, Plan p) {
        long target = p.alarmAt(SystemClock.elapsedRealtime());
        if (target < 0 || !allowed(c)) return;
        prefs(c).edit().putLong("target", target).apply();
        PendingIntent alarm = PendingIntent.getBroadcast(c, ID, intent(c).putExtra("target", target),
            PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        try {
            if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, target, alarm);
                return;
            }
        } catch (SecurityException ignored) {
            // Access may have been revoked since the settings check.
        }
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, target, alarm);
    }

    @Override public void onReceive(Context c, Intent intent) {
        long target = intent.getLongExtra("target", -1);
        if (target < 0 || target != prefs(c).getLong("target", -1)) return;
        prefs(c).edit().remove("target").apply();
        Plan p = new Plan();
        if (restore(c, p) || !allowed(c)) return;
        if (p.automatic && (AutoStart.sport(c) == null || !AutoStart.permitted(c))) {
            AutoStart.lost(c);
            return;
        }
        long ttl = p.claimAlarm(SystemClock.elapsedRealtime(), target);
        save(c, p);
        schedule(c, p);
        if (ttl <= 0) return;

        notify(c, p.label(p.pending), "Tik om te noteren. Haal niets in.", ttl);
    }

    static void started(Context c, String sport, Plan p) {
        long next = p.next(0);
        if (next < 0 || !allowed(c)) return;
        notify(c, "FuelPlan gestart", sport + " · " + p.label(p.kinds((int) (next / Plan.MIN))) +
            " na " + (next / Plan.MIN) + " min", 25_000);
    }

    private static void notify(Context c, String title, String body, long ttl) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL,
            "Plancontrole", NotificationManager.IMPORTANCE_HIGH);
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
        PendingIntent open = PendingIntent.getActivity(c, ID, new Intent(c, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        Notification notice = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setLocalOnly(true).setAutoCancel(true).setTimeoutAfter(ttl)
            .setContentIntent(open).build();
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        try {
            manager.notify(ID, notice);
        } catch (SecurityException ignored) {
            // A simultaneous permission change must not crash the receiver.
        }
    }
}
