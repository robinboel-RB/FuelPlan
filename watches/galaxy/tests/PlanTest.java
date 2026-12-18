package be.fuelplan.watch;

public class PlanTest {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    public static void main(String[] args) {
        final long m = Plan.MIN;
        Plan plan = new Plan();
        check(plan.interval == 60 && plan.duration == 120);
        plan.start(100);
        plan.start(200);
        plan.pause(100 + 15*m);
        check(plan.elapsed(100*m) == 15*m);
        check(!plan.prompt(60*m));
        plan.start(100*m);
        check(plan.elapsed(145*m) == 60*m);
        check(plan.prompt(60*m));
        check(!plan.prompt(60*m + 1));
        check(plan.elapsed(300*m) == plan.end());
        plan.pause(300*m);
        plan.start(301*m);
        check(!plan.running());
        plan.reset();
        check(plan.seen == 0 && plan.elapsed(302*m) == 0);
        plan.start(0);
        plan.interval = 30;
        check(!plan.prompt(30*m + 15_000));
        check(plan.prompt(90*m));
        check(!plan.prompt(90*m + 999));
        check(!plan.prompt(120*m));
        for (int duration = 15; duration <= 720; duration += 15) {
            for (int step = 30; step <= 120; step += 5) {
                plan.reset();
                plan.duration = duration;
                plan.interval = step;
                plan.start(0);
                for (int minute = 1; minute <= duration + 1; minute++) {
                    boolean expected = duration > 75 && minute < duration && minute % step == 0;
                    check((plan.next(minute*m - 1) == minute*m) == expected);
                    check(plan.prompt(minute*m) == expected);
                    check(!plan.prompt(minute*m + 1));
                }
            }
        }
        System.out.println("OK: 912 plans, pause/resume, reset, duplicates and missed reminders.");
    }
}
