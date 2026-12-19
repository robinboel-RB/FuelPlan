package be.fuelplan.watch;

import java.nio.ByteBuffer;

public final class TransferTest {
    private static final long UTC = 1_800_000_000_000L;
    private static final String URL = "fuelplan://plan/v1?duration=";

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    public static void main(String[] args) {
        for (int minutes = 14; minutes <= 721; minutes++) {
            for (int interval : new int[] {-1, 0, 15, 30, 45, 60, 120}) {
                boolean valid = minutes >= 15 && minutes <= 720 && (interval == 0 ||
                    (minutes > 75 && (interval == 30 || interval == 60)));
                Transfer proposal = Transfer.parse(URL + minutes + "&interval=" + interval);
                check((proposal != null) == valid);
                byte[] wire = ByteBuffer.allocate(16).putLong(UTC).putInt(minutes).putInt(interval).array();
                check((Transfer.decode(wire, UTC) != null) == valid);
                if (proposal != null) {
                    Transfer decoded = Transfer.decode(proposal.encode(UTC), UTC);
                    check(decoded.duration == minutes && decoded.interval == interval);
                }
            }
        }
        String link = URL + "95&interval=30";
        for (String invalid : new String[] { null, "", link + "&start=1", link + "#foo",
                link + "&interval=0", " " + link, link + "\n", link.replace("95", "095"),
                link.replace("95", "%39%35"), link.replace("v1", "v2"), link.replace("plan/", "plan:42/") }) {
            check(Transfer.parse(invalid) == null);
        }
        byte[] data = Transfer.parse(link).encode(UTC);
        check(Transfer.decode(null, UTC) == null);
        check(Transfer.decode(new byte[15], UTC) == null);
        check(Transfer.decode(new byte[17], UTC) == null);
        check(Transfer.decode(data, UTC + 15_001) == null);
        check(Transfer.decode(data, UTC - 5_001) == null);

        Transfer.Window window = new Transfer.Window();
        check(!window.offer(Transfer.PATH, data, UTC, 0, true));
        window.open(1);
        check(!window.offer(Transfer.PATH + "/start", data, UTC, 1, true));
        Plan timer = new Plan();
        timer.start(1);
        check(!window.offer(Transfer.PATH, data, UTC, 2, !timer.running() && timer.saved == 0));
        timer.pause(200);
        check(!window.offer(Transfer.PATH, data, UTC, 201, !timer.running() && timer.saved == 0));
        check(!window.offer(Transfer.PATH, data, UTC, 1 + Transfer.WINDOW_MS, true));

        window.open(100_000);
        check(window.offer(Transfer.PATH, data, UTC, 100_001, true));
        check(!window.offer(Transfer.PATH, data, UTC, 100_002, true));
        check(!window.offer(Transfer.PATH, Transfer.parse(URL + "90&interval=0").encode(UTC + 1),
            UTC + 1, 100_003, true));
        check(window.preview().duration == 95);
        check(window.accept(100_004, true).duration == 95);
        check(window.accept(100_005, true) == null);
        window.open(100_006);
        check(!window.offer(Transfer.PATH, data, UTC, 100_007, true));

        for (int i = 1; i <= 3; i++) {
            long now = 200_000L * i;
            window.open(now);
            check(window.offer(Transfer.PATH, Transfer.parse(link).encode(UTC + i), UTC + i, now, true));
            if (i == 1) window.close();
            check(window.accept(now + (i == 2 ? Transfer.WINDOW_MS : 1), i != 3) == null);
            check(window.preview() == null);
        }
        System.out.println("OK: 4956 plan inputs, URI, wire, expiry, replay, cancel, active and paused timer.");
    }
}
