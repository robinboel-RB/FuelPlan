package be.fuelplan.watch;

public class PhonePlanTest {
    private static void check(boolean value) {
        if (!value) throw new AssertionError();
    }
    public static void main(String[] args) {
        int cases = 0;
        long min = 60_000L;
        for (String watch : new String[]{"garmin","coros","galaxy","other"}) {
            AlertPlan test = AlertPlan.parse("fuelplan://alerts/v1?watch=" + watch);
            check(test != null && test.plan == null && test.next(0) == -1);
            for (int d=15; d<=720; d++) for (int age : new int[]{16,17,18,35,90})
                for (int mode : new int[]{-1,0,30,60}) {
                    PhonePlan phone = new PhonePlan(d,age,mode);
                    AlertPlan timer = AlertPlan.parse(phone.link(watch));
                    int step = age<18 || d<=75 ? 0 : mode<0 ? (d>150 ? 30 : 60) : mode;
                    check(timer != null && timer.watch.equals(watch) && timer.plan.duration==d);
                    check(phone.interval==step && timer.plan.interval==step);
                    int n = 0;
                    long at = 0;
                    while (true) {
                        long target = timer.next(at);
                        if (target < 0) break;
                        check(target==at+step*min && target<timer.end());
                        check(timer.lifetime(target-1,target)==0);
                        check(timer.lifetime(target,target)==Math.min(2*min,timer.end()-target));
                        check(timer.lifetime(target+2*min,target)==0);
                        at=target;
                        n++;
                    }
                    check(n==phone.count() && timer.next(timer.end())==-1);
                    cases++;
                }
        }
        for (String invalid : new String[]{"watch=unknown","watch=coros&start=1","duration=75&interval=30&watch=garmin",
                "duration=721&interval=30&watch=galaxy","duration=90&interval=15&watch=coros","watch=garmin&watch=coros"})
            check(AlertPlan.parse("fuelplan://alerts/v1?"+invalid)==null);
        check(AlertPlan.testVisible(30000,30000) && !AlertPlan.testVisible(60000,30000));
        System.out.println("OK: " + cases + " phone schedules and alarm boundaries.");
    }
}
