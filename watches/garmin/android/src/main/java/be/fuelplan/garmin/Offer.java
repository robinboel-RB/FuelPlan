package be.fuelplan.garmin;

import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only the plan code and sport reach Connect IQ. A link can never select a watch or send. */
final class Offer {
    private static final String FIELD_ID = "2269f79434754509ae2a666dc52dc4c8";
    private static final String SOLO_ID = "add6facd0cde40a6871beb9642604cba";
    private static final Pattern LINK = Pattern.compile(
        "fuelplan-garmin://offer/v1\\?code=([1-9][0-9]{5,8})&sport=(running|cycling)&target=(field|solo)");
    private static final int[] DRINK = {0, 15, 20, 30, 60};
    private static final int[] AMOUNT = {0, 100, 150, 200};

    final int code, minutes, food, drink, ml;
    final boolean cycling, solo;

    private Offer(int code, int minutes, int food, int drink, int ml, boolean cycling, boolean solo) {
        this.code = code;
        this.minutes = minutes;
        this.food = food;
        this.drink = drink;
        this.ml = ml;
        this.cycling = cycling;
        this.solo = solo;
    }

    static Offer fromLink(String uri) {
        if (uri == null || uri.length() > 100) return null;
        Matcher match = LINK.matcher(uri);
        if (!match.matches()) return null;
        return parse(match.group(1), match.group(2).equals("cycling"), match.group(3).equals("solo"));
    }

    // Mirror garminCode.ts and PlanTimer. Off, test and silent plans stay local to the watch.
    static Offer parse(String text, boolean cycling, boolean solo) {
        if (text == null || !text.matches("[1-9][0-9]{5,8}")) return null;
        int code = Integer.parseInt(text);
        int digits = code / 100;
        int minutes = digits / 1000;
        int food = (digits / 100 % 10) * 30;
        int check = digits / 10 % 10;
        int amount = digits % 10;
        if (digits % 97 != code % 100 || minutes < 1 || minutes > 1440 ||
                food > 60 || (minutes <= 75 && food > 0) ||
                check >= DRINK.length || amount >= AMOUNT.length) return null;
        int drink = DRINK[check], ml = AMOUNT[amount];
        if (ml > drink * 10 || (food == 0 && (drink == 0 || drink >= minutes))) return null;
        return new Offer(code, minutes, food, drink, ml, cycling, solo);
    }

    String appId() { return solo ? SOLO_ID : FIELD_ID; }

    boolean matchesApp(String id) {
        return id != null && id.length() <= 36 && appId().equalsIgnoreCase(id.replace("-", ""));
    }

    String target() { return solo ? "FuelPlan Solo" : "FuelPlan-veld"; }

    String overview() {
        return (cycling ? "Fietsen" : "Lopen") + "  ·  " + minutes + " min\n" +
            (food == 0 ? "Geen eetmeldingen" : "30 g om de " + food + " min") + "\n" +
            (drink == 0 ? "Geen drinkmeldingen" :
                (ml == 0 ? "Dorstcheck" : ml + " ml bij dorst") + " om de " + drink + " min");
    }

    List<Object> message(long epochSeconds) {
        // Both numbers must arrive as Lang.Number, not Long.
        if (epochSeconds < 1_600_000_000L || epochSeconds > Integer.MAX_VALUE)
            throw new IllegalArgumentException("Controleer de klok van je telefoon.");
        return Arrays.asList("FP1", (int) epochSeconds, cycling ? "cycling" : "running", code);
    }
}
