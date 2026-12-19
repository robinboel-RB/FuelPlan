package be.fuelplan.watch;

import java.util.ArrayList;
import java.util.List;

/** Active-minute boundaries, including a final stage that ends without a cue. */
final class WatchSchedule {
    final PhonePlan plan;
    final List<Integer> marks = new ArrayList<>();
    final List<String> cues = new ArrayList<>();
    final List<Integer> stages = new ArrayList<>();
    final int cadence;
    final boolean sameCue;
    final int hourWidth, repeats;

    WatchSchedule(PhonePlan plan) {
        this.plan = plan;
        AlertPlan timer = AlertPlan.parse(plan.link("phone"));
        int previous = 0;
        boolean regular = true, same = true;
        for (long at = timer.next(0); at > 0; at = timer.next(at)) {
            int minute = (int) (at / AlertPlan.MIN);
            String cue = timer.cue(at);
            marks.add(minute);
            cues.add(cue);
            stages.add(minute - previous);
            regular &= stages.get(0) == minute - previous;
            same &= cues.get(0).equals(cue);
            previous = minute;
        }
        stages.add(plan.duration - previous);
        cadence = regular && previous > 0 && plan.duration - previous <= stages.get(0) ? stages.get(0) : 0;
        sameCue = previous > 0 && same;

        // All programmable periods divide an hour. Only collapse exact repetitions.
        int width = marks.indexOf(60) + 1, complete = plan.duration / 60;
        boolean repeatable = width > 0 && complete > 1 && width * complete <= stages.size();
        for (int i = width; repeatable && i < width * complete; i++)
            repeatable = stages.get(i).equals(stages.get(i % width));
        hourWidth = repeatable ? width : stages.size();
        repeats = repeatable ? complete : 1;
    }

    private String join(int from, int to) {
        StringBuilder text = new StringBuilder();
        for (int i = from; i < to; i++) {
            if (i > from) text.append(" · ");
            text.append(stages.get(i));
        }
        return text + " min";
    }

    String blocks() {
        String line = join(0, hourWidth);
        if (repeats == 1) return line;
        int remainder = repeats * hourWidth;
        return repeats + " × (" + line + ")" +
            (remainder < stages.size() ? "\nDaarna " + join(remainder, stages.size()) : "");
    }

    String times() {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < marks.size(); i++) {
            if (i > 0) text.append('\n');
            text.append(marks.get(i)).append(" min  ·  ").append(cues.get(i));
        }
        return text.toString();
    }

    /** The faster alert recurs every time. Only one of the two targets recurs less often. */
    String rhythm() {
        if (cadence == 0 || sameCue) return "";
        int ratio = Math.max(plan.interval, plan.drink) / cadence;
        String ordinal = ratio == 2 ? "tweede" : ratio == 3 ? "derde" : "vierde";
        String food = "30 g koolhydraten";
        String water = plan.ml > 0 ? plan.ml + " ml bij dorst" : "een dorstcheck";
        boolean eatFirst = plan.interval < plan.drink;
        return "Bij elk signaal " + (eatFirst ? food : water) + ". Bij elk " + ordinal +
                " signaal ook " + (eatFirst ? water : food) + ".";
    }

    String title() { return "FuelPlan " + plan.duration + "m " + (plan.cycling ? "Bike" : "Run"); }
}
