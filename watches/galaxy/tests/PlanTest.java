package be.fuelplan.watch;

public class PlanTest {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    public static void main(String[] args) {
        final long m = Plan.MIN;
        Plan plan = new Plan();
        check(plan.interval == 60 && plan.duration == 120);
        check(plan.mode == Plan.OFF);
        plan.start(0);
        check(!plan.prompt(60*m) && plan.next(0) == -1 && plan.alarmAt(0) == -1);
        check(plan.claimAlarm(60*m, 60*m) == 0);
        plan.reset();
        plan.mode = Plan.VISIBLE;
        plan.start(100);
        check(plan.alarmAt(101) == -1);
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
        plan.mode = Plan.VISIBLE;
        plan.start(0);
        plan.interval = 30;
        check(!plan.prompt(30*m + 15_000));
        check(plan.prompt(90*m));
        check(!plan.prompt(90*m + 999));
        check(!plan.prompt(120*m));
        for (int duration = 15; duration <= 720; duration += 15) {
            for (int step = 30; step <= 120; step += 5) {
                plan.reset();
                plan.mode = Plan.VISIBLE;
                plan.duration = duration;
                plan.interval = step;
                plan.start(0);
                for (int minute = 1; minute <= duration + 1; minute++) {
                    boolean expected = duration > 75 && minute < duration && minute % step == 0;
                    check((plan.next(minute*m - 1) == minute*m) == expected);
                    check(plan.prompt(minute*m) == expected);
                    check(!plan.prompt(minute*m + 1));
                }
                plan.reset();
                plan.mode = Plan.LOCAL;
                plan.start(100);
                for (int minute = 1; minute <= duration + 1; minute++) {
                    boolean expected = duration > 75 && minute < duration && minute % step == 0;
                    long due = 100 + minute*m;
                    check((plan.alarmAt(due - 1) == due) == expected);
                    check(plan.claimAlarm(due - 1, due) == 0);
                    check((plan.claimAlarm(due, due) == Plan.EXPIRY) == expected);
                    check(plan.claimAlarm(due, due) == 0);
                    check(!plan.prompt(minute*m));
                }
            }
        }
        plan.reset();
        check(plan.mode == Plan.OFF);
        plan.duration = 180;
        plan.interval = 30;
        plan.mode = Plan.LOCAL;
        plan.start(0);
        check(plan.alarmAt(0) == 30*m);
        plan.pause(10*m);
        check(plan.alarmAt(30*m) == -1 && plan.claimAlarm(30*m, 30*m) == 0);
        plan.start(15*m);
        check(plan.alarmAt(15*m) == 35*m);
        check(plan.claimAlarm(35*m, 30*m) == 0); // stale after pause
        check(plan.claimAlarm(37*m, 35*m) == 0); // expired
        check(plan.claimAlarm(95*m, 65*m) == 0); // delivery at a later slot
        check(plan.alarmAt(95*m) == 125*m); // no catch-up
        check(plan.claimAlarm(126*m, 125*m) == m);
        check(!plan.prompt(120*m));
        plan.pause(155*m);
        plan.start(156*m);
        check(!plan.prompt(150*m));
        check(plan.alarmAt(156*m) == -1);
        check(plan.claimAlarm(186*m, 186*m) == 0);
        plan.reset();
        check(plan.claimAlarm(200*m, 155*m) == 0);
        plan.mode = Plan.LOCAL;
        plan.start(0);
        check(plan.prompt(30*m));
        check(plan.claimAlarm(30*m, 30*m) == 0);
        plan.mode = Plan.OFF;
        check(plan.claimAlarm(60*m, 60*m) == 0 && !plan.prompt(60*m));
        check(!plan.skipNext(60*m));
        plan.reset();
        plan.mode = Plan.LOCAL;
        plan.start(0);
        check(plan.skipNext(5*m) && !plan.skipNext(6*m));
        check(plan.alarmAt(10*m) == 60*m);
        plan.pause(20*m);
        check(!plan.skipNext(21*m));
        plan.start(25*m);
        check(plan.alarmAt(25*m) == 65*m);
        check(!plan.prompt(30*m) && plan.claimAlarm(35*m, 35*m) == 0);
        check(plan.prompt(60*m));
        check(!plan.skipNext(175*m));
        for (int duration = 15; duration <= 720; duration += 15) {
            for (int interval : new int[]{0, 30, 60}) {
                for (int drink : new int[]{0, 15, 20, 30, 60}) {
                    plan.reset();
                    plan.mode = Plan.LOCAL;
                    plan.interval = interval;
                    plan.duration = duration;
                    plan.drink = drink;
                    plan.ml = drink == 0 ? 0 : 150;
                    plan.start(0);
                    check(plan.report() == null);
                    int grams = 0, glasses = 0;
                    for (int minute = 1; minute <= duration; minute++) {
                        boolean food = duration > 75 && minute < duration && interval > 0 && minute % interval == 0;
                        boolean water = minute < duration && drink > 0 && minute % drink == 0;
                        boolean alert = food || water;
                        long due = minute*m;
                        check((plan.alarmAt(due - 1) == due) == alert);
                        check((plan.claimAlarm(due, due) > 0) == alert);
                        check(!plan.prompt(due));
                        check(plan.confirm(due, minute, Plan.FOOD) == food);
                        check(!plan.confirm(due, minute, Plan.FOOD));
                        check(plan.confirm(due, minute, Plan.WATER) == water);
                        check(!plan.confirm(due, minute, Plan.WATER));
                        if (food) grams += 30;
                        if (water) glasses++;
                        check(plan.grams == grams && plan.drinks == glasses);
                    }
                    plan.pause(duration*m);
                    check(plan.report().endsWith(":" + grams + ":" + glasses));
                    plan.start(duration*m);
                    check(!plan.running());
                }
            }
        }
        plan.reset();
        plan.mode = Plan.LOCAL;
        plan.interval = 30;
        plan.duration = 120;
        plan.drink = 20;
        plan.ml = 150;
        plan.start(0);
        plan.startUtc = 1_800_000_000_000L;
        check(plan.prompt(20*m));
        check(!plan.confirm(22*m, 20, Plan.WATER));
        check(plan.prompt(30*m) && plan.confirm(30*m, 30, Plan.FOOD));
        check(plan.prompt(40*m) && plan.confirm(40*m, 40, Plan.WATER));
        plan.pause(50*m);
        check(plan.report() == null);
        plan.start(55*m);
        check(plan.alarmAt(60*m) == 65*m);
        check(plan.claimAlarm(65*m, 65*m) > 0);
        check(!plan.confirm(65*m, 40, Plan.WATER));
        check(plan.confirm(65*m, 60, Plan.WATER));
        check(plan.confirm(65*m, 60, Plan.FOOD));
        plan.pause(125*m);
        check("FPW1:1800000000000:7200:120:30:20:150:60:2".equals(plan.report()));
        plan.reset();
        check(plan.report() == null && plan.drinks == 0 && plan.grams == 0);
        System.out.println("OK: 912 food plans, 720 combined plans, pause/resume, reset, expiry and duplicates.");
    }
}
