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
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

import java.security.SecureRandom;
import java.util.UUID;

/**
 * Single main-thread writer. Android holds a one-shot PendingIntent, not a process-local
 * callback. Saved targets belong to one generation and one boot of the phone.
 */
public final class PhoneAlarm extends BroadcastReceiver {
    static final String CHANNEL = "planchecks";
    private static final String RUN = "run", TEST = "test";
    private static final int RUN_ID = 101, TEST_ID = 102;
    private static final long VERIFY = 5 * AlertPlan.MIN;

    static SharedPreferences store(Context c) {
        return c.getSharedPreferences("alerts-v1", Context.MODE_PRIVATE);
    }

    private static int boot(Context c) {
        return Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    }

    static void channel(Context c) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Training en test",
                NotificationManager.IMPORTANCE_HIGH);
        channel.enableVibration(true);
        c.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    static boolean notifications(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled()
            && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean ready(Context c) {
        return boot(c) >= 0 && notifications(c) && exact(c);
    }

    static long confirmedAt(Context c, String watch) {
        return AlertPlan.validWatch(watch) ? store(c).getLong("confirmed." + watch, 0) : 0;
    }

    static final class Session {
        final AlertPlan offer;
        final long startedAt, base, since;
        final boolean interrupted;

        Session(SharedPreferences p, AlertPlan offer, int boot) {
            this.offer = offer;
            startedAt = p.getLong("id", 0);
            base = p.getLong("base", 0);
            long start = p.getLong("since", -1);
            interrupted = start >= 0 && (boot < 0 || p.getInt("boot", -1) != boot
                    || start > SystemClock.elapsedRealtime());
            since = interrupted ? -1 : start;
        }

        boolean running() { return since >= 0; }

        long elapsed(long now) {
            return Math.min(offer.end(), base + (running() ? Math.max(0, now - since) : 0));
        }

        long elapsed() { return elapsed(SystemClock.elapsedRealtime()); }

        long untilNext() {
            long elapsed = elapsed(), next = offer.next(elapsed);
            return !running() || next < 0 ? -1 : next - elapsed;
        }

        String status() {
            if (interrupted) return "Onderbroken door herstart";
            if (!running()) return "Gepauzeerd";
            if (elapsed() >= offer.end()) return "Afgelopen";
            return offer.next(0) < 0 ? "Timer zonder seintjes" : "Timer loopt";
        }
    }

    static Session current(Context c) {
        SharedPreferences p = store(c);
        AlertPlan offer = AlertPlan.parse(p.getString("link", null));
        return offer == null || offer.plan == null ? null : new Session(p, offer, boot(c));
    }

    private static boolean same(Context c, Session expected) {
        return expected != null && expected.startedAt == store(c).getLong("id", -1)
                && expected.since == store(c).getLong("since", -1);
    }

    private static void cancel(Context c, String kind) {
        int id = TEST.equals(kind) ? TEST_ID : RUN_ID;
        store(c).edit().remove(kind + ".token").remove(kind + ".due").apply();
        PendingIntent old = PendingIntent.getBroadcast(c, id,
                new Intent(c, PhoneAlarm.class).setAction(kind),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_NO_CREATE);
        if (old != null) {
            c.getSystemService(AlarmManager.class).cancel(old);
            old.cancel();
        }
        c.getSystemService(NotificationManager.class).cancel(id);
    }

    private static boolean arm(Context c, String kind, long target, boolean precise) {
        boolean test = TEST.equals(kind);
        String token = UUID.randomUUID().toString();
        Intent intent = new Intent(c, PhoneAlarm.class).setAction(kind).putExtra("token", token);
        PendingIntent operation = PendingIntent.getBroadcast(c, test ? TEST_ID : RUN_ID,
                intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_CANCEL_CURRENT);
        store(c).edit().putString(kind + ".token", token).putLong(kind + ".due", target).apply();
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        try {
            if (precise) {
                if (Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms()) {
                    cancel(c, kind);
                    return false;
                }
                alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, target, operation);
            } else {
                // A silent history update can wait until Android wakes on its own.
                alarms.set(AlarmManager.ELAPSED_REALTIME, target, operation);
            }
            return true;
        } catch (SecurityException | IllegalStateException failure) {
            cancel(c, kind);
            return false;
        }
    }

    private static boolean schedule(Context c, Session session) {
        long next = session.offer.next(session.elapsed());
        long due = session.since + (next < 0 ? session.offer.end() : next) - session.base;
        if (next >= 0 && !ready(c)) return false;
        return arm(c, RUN, due, next >= 0);
    }

    static boolean start(Context c, String link) {
        AlertPlan offer = AlertPlan.parse(link);
        if (offer == null || offer.plan == null || current(c) != null || boot(c) < 0) return false;
        if (offer.next(0) >= 0 && (!ready(c) || ageRestricted(c))) return false;
        long now = SystemClock.elapsedRealtime();
        SharedPreferences.Editor start = store(c).edit().putString("link", link);
        if (!offer.phoneOnly()) start.putString("watch", offer.watch);
        start
                .putLong("id", System.currentTimeMillis()).putLong("since", now)
                .putLong("base", 0).putInt("boot", boot(c)).remove("notice").remove("last").apply();
        Session s = current(c);
        if (schedule(c, s)) return true;
        cancel(c, RUN);
        store(c).edit().remove("link").remove("id").remove("since").apply();
        return false;
    }

    static boolean ageRestricted(Context c) {
        int age = c.getSharedPreferences("phone-profile-v1", Context.MODE_PRIVATE).getInt("age",0);
        return age != 0 && (age < 18 || age > 90);
    }

    static void pause(Context c, Session s) {
        if (!same(c, s) || !s.running()) return;
        store(c).edit().putLong("base", s.elapsed()).putLong("since", -1).apply();
        cancel(c, RUN);
    }

    static boolean resume(Context c, Session s) {
        if (!same(c, s) || s.running() || boot(c) < 0 || s.elapsed() >= s.offer.end()) return false;
        if (s.offer.next(s.elapsed()) >= 0 && !ready(c)) return false;
        store(c).edit().putLong("since", SystemClock.elapsedRealtime()).putInt("boot", boot(c))
                .remove("notice").apply();
        Session active = current(c);
        if (schedule(c, active)) return true;
        pause(c, active);
        return false;
    }

    static void finish(Context c, Session s) {
        if (!same(c, s)) return;
        Logbook.finish(c, s.startedAt, s.elapsed(), s.offer);
        cancel(c, RUN);
        store(c).edit().remove("link").remove("id").remove("base").remove("since").remove("last")
                .putString("notice", "Training afgelopen. Bekijk je historiek.").apply();
    }

    static void reconcile(Context c) {
        Session s = current(c);
        if (s != null && s.interrupted) {
            cancel(c, RUN);
            store(c).edit().putLong("since", -1)
                    .putString("notice", "Telefoon herstart. Tijd sinds het laatste bewaarmoment ontbreekt. Controleer voor je hervat.").apply();
        } else if (s != null && s.elapsed() >= s.offer.end()) {
            finish(c, s);
        } else if (s != null && s.running()) {
            long target = store(c).getLong("run.due", -1);
            if (s.offer.next(s.elapsed()) >= 0 && !ready(c)) {
                unavailable(c, s);
            } else if (target < 0 || SystemClock.elapsedRealtime() >= target + 2 * AlertPlan.MIN
                    || target > SystemClock.elapsedRealtime() + 5_000) {
                // Restore after a force-stop or permission reset. Leave imminent alarms alone.
                if (!schedule(c, s)) unavailable(c, s);
            }
        }
        SharedPreferences p = store(c);
        if (p.contains("testWatch") && (boot(c) != p.getInt("testBoot", -1) ||
                (p.contains("test.due") && SystemClock.elapsedRealtime() >=
                    p.getLong("test.due", -1) + AlertPlan.TEST_WINDOW))) {
            clearTest(c, "Test verlopen. Start een nieuwe test.");
        } else if (p.contains("code") && !canVerify(c)) {
            clearTest(c, "Code verlopen. Start een nieuwe test.");
        }
    }

    private static void unavailable(Context c, Session s) {
        pause(c, s);
        store(c).edit().putString("notice", "Timer gepauzeerd. Controleer je toestemmingen en hervat.").apply();
    }

    static boolean test(Context c, String watch) {
        if (!AlertPlan.validWatch(watch) || !ready(c)) return false;
        clearTest(c, "");
        long target = SystemClock.elapsedRealtime() + 30_000;
        SharedPreferences.Editor request = store(c).edit().putString("testWatch", watch)
                .putInt("testBoot", boot(c));
        if (current(c) == null) request.putString("watch", watch);
        request.apply();
        if (arm(c, TEST, target, true)) return true;
        clearTest(c, "Test niet gepland.");
        return false;
    }

    static void clearTest(Context c, String message) {
        cancel(c, TEST);
        store(c).edit().remove("testWatch").remove("testBoot").remove("code").remove("sent")
                .remove("tries").putString("testNotice", message).apply();
    }

    static boolean canVerify(Context c) {
        SharedPreferences p = store(c);
        long now = SystemClock.elapsedRealtime(), at = p.getLong("sent", -1);
        return p.contains("code") && boot(c) == p.getInt("testBoot", -1)
                && at >= 0 && now >= at && now - at < VERIFY;
    }

    static boolean verify(Context c, String watch, String digits) {
        SharedPreferences p = store(c);
        if (!AlertPlan.validWatch(watch) || !watch.equals(p.getString("testWatch", null))
                || !canVerify(c)) return false;
        if (!p.getString("code", "").equals(digits)) {
            int tries = p.getInt("tries", 0) + 1;
            if (tries >= 3) clearTest(c, "Code ongeldig. Start een nieuwe test.");
            else p.edit().putInt("tries", tries).apply();
            return false;
        }
        p.edit().putLong("confirmed." + watch, System.currentTimeMillis()).apply();
        clearTest(c, "");
        return true;
    }

    private boolean notifyPhone(Context c, boolean test, boolean localOnly, String title, String body, long lifetime) {
        if (lifetime <= 0 || !notifications(c)) return false;
        int id = test ? TEST_ID : RUN_ID;
        Intent screen = new Intent(c, AlertsActivity.class);
        if (test) {
            String watch = store(c).getString("testWatch", null);
            if (!AlertPlan.validWatch(watch)) return false;
            screen.setAction(Intent.ACTION_VIEW).setData(Uri.parse("fuelplan://alerts/v1?watch=" + watch));
        }
        PendingIntent open = PendingIntent.getActivity(c, id, screen,
                PendingIntent.FLAG_IMMUTABLE);
        Notification message = new Notification.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title).setContentText(body).setCategory(Notification.CATEGORY_REMINDER)
                .setLocalOnly(localOnly).setAutoCancel(true).setTimeoutAfter(lifetime).setContentIntent(open).build();
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return false;
        try {
            c.getSystemService(NotificationManager.class).notify(id, message);
            return true;
        } catch (SecurityException denied) {
            return false;
        }
    }

    @Override public void onReceive(Context c, Intent intent) {
        String kind = intent.getAction();
        if (!RUN.equals(kind) && !TEST.equals(kind)) return;
        SharedPreferences p = store(c);
        String token = intent.getStringExtra("token");
        if (token == null || !token.equals(p.getString(kind + ".token", null))) return;
        long now = SystemClock.elapsedRealtime(), due = p.getLong(kind + ".due", -1);
        if (due < 0 || now < due) return;
        p.edit().remove(kind + ".token").remove(kind + ".due").apply();
        if (TEST.equals(kind)) {
            if (boot(c) == p.getInt("testBoot", -1) && AlertPlan.testVisible(now, due)) {
                String digits = Integer.toString(1000 + new SecureRandom().nextInt(9000));
                if (notifyPhone(c, true, false, digits + " · FuelPlan test", "Onthoud de code op je horloge.",
                        due + AlertPlan.TEST_WINDOW - now)) {
                    p.edit().putString("code", digits).putLong("sent", now).apply();
                    return;
                }
            }
            clearTest(c, "Testmelding niet op tijd geplaatst. Controleer de instellingen.");
            return;
        }
        Session s = current(c);
        if (s == null || !s.running()) return;
        long elapsed = s.elapsed(now), slot = due - s.since + s.base;
        if (elapsed >= s.offer.end()) {
            finish(c, s);
            return;
        }
        long ttl = s.offer.lifetime(elapsed, slot);
        if (!schedule(c, s)) {
            unavailable(c, s);
            return;
        }
        if (ttl > 0) {
            String minute = slot / AlertPlan.MIN + " min";
            String cue = s.offer.cue(slot);
            boolean sent = notifyPhone(c, false, s.offer.phoneOnly(), cue, minute + " · Tik om te noteren.", ttl);
            p.edit().putString("last", minute + " · " + cue + (sent ? "" : " · melding geblokkeerd")).apply();
        } else {
            p.edit().putString("last", "Te laat voor dit seintje. Overgeslagen.").apply();
        }
    }
}
