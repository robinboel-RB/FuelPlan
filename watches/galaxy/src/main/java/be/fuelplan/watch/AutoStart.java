package be.fuelplan.watch;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.health.services.client.HealthServices;
import androidx.health.services.client.PassiveMonitoringClient;
import androidx.health.services.client.data.ExerciseInfo;
import androidx.health.services.client.data.ExerciseType;
import androidx.health.services.client.data.PassiveListenerConfig;
import androidx.health.services.client.data.PassiveMonitoringCapabilities;
import androidx.health.services.client.data.UserActivityInfo;
import androidx.health.services.client.data.UserActivityState;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static androidx.health.services.client.data.UserActivityState.*;

/** Opt-in companion. Does not take exercise ownership or request any sensor measurements. */
final class AutoStart {
    static final String RUN = "Lopen", BIKE = "Fietsen";
    static final String LOST = "Autostart uit. Geef toegang tot activiteit en meldingen.";
    // The SDK exposes an int. Its @RestrictTo annotation class is not a public API.
    private static final int OTHER_APP_IN_PROGRESS = 1;
    private static final long MAX_LAG = 2 * Plan.MIN;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static Runnable foreground;
    private static int generation;
    private static boolean registering;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("auto", Context.MODE_PRIVATE);
    }

    static void observe(Runnable listener) { foreground = listener; }
    static String sport(Context c) { return prefs(c).getString("sport", null); }
    static boolean registering() { return registering; }
    static String note(Context c) { return prefs(c).getString("note", ""); }

    static boolean permitted(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED &&
            (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) && Reminder.allowed(c);
    }

    static boolean supports(Set<UserActivityState> states) {
        return states.contains(USER_ACTIVITY_EXERCISE) && states.contains(USER_ACTIVITY_PASSIVE);
    }

    static boolean matches(String sport, ExerciseInfo exercise) {
        if (exercise == null || exercise.getExerciseTrackedStatus() != OTHER_APP_IN_PROGRESS) return false;
        ExerciseType t = exercise.getExerciseType();
        if (RUN.equals(sport)) return t.equals(ExerciseType.RUNNING) || t.equals(ExerciseType.RUNNING_TREADMILL);
        return BIKE.equals(sport) && (t.equals(ExerciseType.BIKING) ||
            t.equals(ExerciseType.BIKING_STATIONARY) || t.equals(ExerciseType.MOUNTAIN_BIKING));
    }

    /** Reject callbacks from earlier registrations. Limit the boot receiver's lifetime. */
    static void register(Context c, String selected, boolean restore, Runnable done) {
        final int request = ++generation;
        registering = true;
        class Registration {
            boolean finished;
            void finish(String failure) {
                if (finished) return;
                finished = true;
                MAIN.removeCallbacks(timeout);
                if (request == generation) {
                    registering = false;
                    if (failure != null || !permitted(c)) {
                        disable(c, failure == null ? LOST : failure);
                    } else {
                        Plan p = new Plan();
                        boolean reboot = Reminder.restore(c, p);
                        if (!restore && !p.idle()) {
                            disable(c, "Autostart uit. Rond je timer eerst af.");
                        } else {
                            if (!restore) {
                                p.mode = Plan.LOCAL;
                                Reminder.save(c, p);
                            }
                            if (reboot && p.automatic) finishSession(c, p, SystemClock.elapsedRealtime());
                            arm(c, selected);
                            if (restore && !reboot && p.automatic && p.running() && foreground == null) {
                                Reminder.cancel(c);
                                Reminder.schedule(c, p);
                            }
                        }
                    }
                    if (foreground != null) foreground.run();
                }
                done.run();
            }

            final Runnable timeout = () -> finish("Geen antwoord van Health Services. Probeer opnieuw.");

            void run() {
                if (!permitted(c)) { finish(LOST); return; }
                final String error = "Autostart niet beschikbaar. Gebruik Start op je horloge.";
                MAIN.postDelayed(timeout, 8000);
                try {
                    PassiveMonitoringClient client = HealthServices.getClient(c).getPassiveMonitoringClient();
                    ListenableFuture<PassiveMonitoringCapabilities> capabilities = client.getCapabilitiesAsync();
                    capabilities.addListener(() -> {
                        if (finished || request != generation) { finish(error); return; }
                        try {
                            if (!supports(capabilities.get().getSupportedUserActivityStates())) {
                                finish(error);
                                return;
                            }
                            PassiveListenerConfig config = new PassiveListenerConfig.Builder()
                                .setShouldUserActivityInfoBeRequested(true).build();
                            ListenableFuture<Void> registration = client.setPassiveListenerServiceAsync(
                                WorkoutListener.class, config);
                            registration.addListener(() -> {
                                try { registration.get(); finish(null); }
                                catch (Exception ex) { finish(error); }
                            }, c.getMainExecutor());
                        } catch (Exception ex) { finish(error); }
                    }, c.getMainExecutor());
                } catch (RuntimeException ex) { finish(error); }
            }
        }
        new Registration().run();
    }

    static void arm(Context c, String selected) {
        prefs(c).edit().putString("sport", selected).putLong("cursor", System.currentTimeMillis())
            .putBoolean("inExercise", false).putString("note", "Klaar voor " + selected).apply();
    }

    static void disable(Context c, String reason) {
        generation++;
        registering = false;
        prefs(c).edit().remove("sport").remove("cursor").remove("inExercise").putString("note", reason).apply();
        Plan p = new Plan();
        Reminder.restore(c, p);
        if (p.automatic && !p.finished) finishSession(c, p, SystemClock.elapsedRealtime());
        try { HealthServices.getClient(c).getPassiveMonitoringClient().clearPassiveListenerServiceAsync(); }
        catch (RuntimeException ignored) { /* opt-out is already effective locally */ }
    }

    static void lost(Context c) {
        if (sport(c) == null && !registering) return;
        disable(c, LOST);
        if (foreground != null) foreground.run();
    }

    /** Called on the main looper by the protected WHS service. */
    static void activity(Context c, UserActivityInfo event) {
        activity(c, event, System.currentTimeMillis());
    }

    static void activity(Context c, UserActivityInfo event, long receivedUtc) {
        String selected = sport(c);
        if (selected == null || registering) return;
        if (!permitted(c)) { lost(c); return; }
        long utc = event.getStateChangeTime().toEpochMilli();
        long age = receivedUtc - utc;
        long now = SystemClock.elapsedRealtime();
        SharedPreferences store = prefs(c);
        if (utc <= store.getLong("cursor", Long.MAX_VALUE) || age < -2000) return;
        UserActivityState state = event.getUserActivityState();
        boolean exercise = USER_ACTIVITY_EXERCISE.equals(state);
        boolean ended = USER_ACTIVITY_PASSIVE.equals(state) || USER_ACTIVITY_ASLEEP.equals(state);
        if (!exercise && !ended) return;
        boolean inExercise = store.getBoolean("inExercise", false);
        store.edit().putLong("cursor", utc).putBoolean("inExercise", exercise).apply();
        Plan p = new Plan();
        boolean reboot = Reminder.restore(c, p);
        if (reboot) {
            if (p.automatic) finishSession(c, p, now);
            return;
        }
        if (ended) {
            if (!p.automatic || p.finished || utc < p.startUtc) return;
            finishSession(c, p, Math.max(0, now - Math.max(0, age)));
            store.edit().putString("note", "Training gestopt · " + selected).apply();
        } else {
            // A manual session, including a paused one, always takes precedence.
            if (inExercise || age > MAX_LAG || age > now || !matches(selected, event.getExerciseInfo())) return;
            if (p.automatic && p.running() && p.elapsed(now) >= p.end()) finishSession(c, p, now);
            if ((!p.idle() && !p.finished) || p.mode != Plan.LOCAL || p.next(0) < 0) return;
            archive(c, p);
            Reminder.cancel(c);
            p = fresh(p);
            p.automatic = true;
            p.start(now - Math.max(0, age));
            p.startUtc = utc;
            Reminder.save(c, p);
            store.edit().putString("note", "FuelPlan gestart · " + selected).apply();
            if (foreground == null) {
                Reminder.schedule(c, p);
                Reminder.started(c, selected, p);
            }
        }
        if (foreground != null) foreground.run();
    }

    static Plan fresh(Plan p) {
        Plan clean = new Plan();
        clean.duration = p.duration;
        clean.interval = p.interval;
        clean.drink = p.drink;
        clean.ml = p.ml;
        clean.mode = p.mode;
        return clean;
    }

    private static void finishSession(Context c, Plan p, long now) {
        Reminder.cancel(c);
        if (p.running()) p.pause(now);
        p.finished = true;
        p.pending = 0;
        Reminder.save(c, p);
        archive(c, p);
    }

    static List<String> history(Context c) {
        List<String> rows = new ArrayList<>();
        SharedPreferences store = prefs(c);
        for (int i = 0; i < 10; i++) {
            String entry = store.getString("result" + i, null);
            if (entry != null) rows.add(entry);
        }
        return rows;
    }

    static void clearHistory(Context c) {
        SharedPreferences.Editor edit = prefs(c).edit();
        for (int i = 0; i < 10; i++) edit.remove("result" + i);
        edit.apply();
    }

    static void archive(Context c, Plan p) {
        String report = p.report();
        if (report == null) return;
        List<String> rows = history(c);
        if (rows.contains(report)) return;
        SharedPreferences.Editor edit = prefs(c).edit().putString("result0", report);
        for (int i = 0; i < Math.min(rows.size(), 9); i++) edit.putString("result" + (i + 1), rows.get(i));
        edit.apply();
    }
}
