package be.fuelplan.watch;

import java.nio.ByteBuffer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only an offer of timer settings. Never accept profile, mode or commands from a URI. */
final class Transfer {
    static final String CAPABILITY = "fuelplan_timer_v1";
    static final String CAPABILITY_V2 = "fuelplan_timer_v2";
    static final String PATH = "/fuelplan/timer/v1";
    static final String REPORT = "/fuelplan/timer/v1/result";
    static final byte RECEIVED = 1, UNAVAILABLE = 2;
    static final long WINDOW_MS = 60_000;
    private static final String SUFFIX = "[?]duration=([1-9][0-9]{1,2})&interval=(0|30|60)";
    private static final Pattern LINK = Pattern.compile("fuelplan://plan/v1" + SUFFIX);
    private static final Pattern LINK_V2 = Pattern.compile("fuelplan://plan/v2" + SUFFIX +
        "&drink=(0|15|20|30|60)&ml=(0|100|150|200)");

    final int duration, interval, drink, ml;
    final boolean v2;

    private Transfer(int duration, int interval, int drink, int ml, boolean v2) {
        this.duration = duration;
        this.interval = interval;
        this.drink = drink;
        this.ml = ml;
        this.v2 = v2;
    }

    private static Transfer validate(int minutes, int step, int drink, int ml, boolean v2) {
        if (minutes < 15 || minutes > 720) return null;
        if (step != 0 && (minutes <= 75 || (step != 30 && step != 60))) return null;
        if (drink != 0 && drink != 15 && drink != 20 && drink != 30 && drink != 60) return null;
        if (ml != 0 && ml != 100 && ml != 150 && ml != 200) return null;
        if (ml * 60 > 600 * drink) return null;
        return new Transfer(minutes, step, drink, ml, v2);
    }

    static Transfer parse(String link) {
        if (link == null || link.length() > 84) return null;
        boolean v2 = link.startsWith("fuelplan://plan/v2?");
        Matcher m = (v2 ? LINK_V2 : LINK).matcher(link);
        if (!m.matches()) return null;
        return validate(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
            v2 ? Integer.parseInt(m.group(3)) : 0, v2 ? Integer.parseInt(m.group(4)) : 0, v2);
    }

    String summary() {
        String food = interval == 0 ? "" : " · 30 g om de " + interval + " min";
        String water = drink == 0 || duration <= drink ? "" :
            " · " + (ml == 0 ? "dorstcheck" : ml + " ml") + " om de " + drink + " min";
        return duration + " min" + (food.isEmpty() && water.isEmpty() ? " · seintjes uit" : food + water);
    }

    byte[] encode(long utc) {
        ByteBuffer data = ByteBuffer.allocate(v2 ? 24 : 16).putLong(utc).putInt(duration).putInt(interval);
        if (v2) data.putInt(drink).putInt(ml);
        return data.array();
    }

    static Transfer decode(byte[] bytes, long utc) {
        if (bytes == null || (bytes.length != 16 && bytes.length != 24)) return null;
        ByteBuffer data = ByteBuffer.wrap(bytes);
        long sent = data.getLong();
        if (sent < utc - 15_000 || sent > utc + 5_000) return null;
        boolean v2 = bytes.length == 24;
        return validate(data.getInt(), data.getInt(), v2 ? data.getInt() : 0, v2 ? data.getInt() : 0, v2);
    }

    // Only the owner of the receiving screen can accept. Leaving discards the offer.
    static final class Window {
        private long until;
        private long lastReceived = -1;
        private Transfer pending;
        void open(long now) {
            pending = null;
            until = now + WINDOW_MS;
        }
        void close() {
            pending = null;
            until = 0;
        }
        boolean openAt(long now) { return now < until; }
        Transfer preview() { return pending; }
        boolean offer(String path, byte[] bytes, long utc, long now, boolean idle) {
            if (!idle || !openAt(now) || pending != null || !PATH.equals(path)) return false;
            Transfer proposal = decode(bytes, utc);
            if (proposal == null) return false;
            long sent = ByteBuffer.wrap(bytes).getLong();
            if (sent <= lastReceived) return false;
            lastReceived = sent;
            pending = proposal;
            until = now + WINDOW_MS;
            return true;
        }
        Transfer accept(long now, boolean idle) {
            Transfer result = idle && openAt(now) ? pending : null;
            close();
            return result;
        }
    }
}
