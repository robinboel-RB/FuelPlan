package be.fuelplan.watch;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Run with JDK 17. Optional argument: an existing folder for independent FIT decoding. */
public final class GarminFitTest {
    private static void matches(int duration, int interval, String expected, String[] args) throws Exception {
        byte[] file = GarminFit.encode(duration, interval, 1797685200000L, 0x12345678);
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(file);
        if (!HexFormat.of().formatHex(digest).equals(expected)) {
            throw new AssertionError("Workout differs from Garmin SDK: " + duration + "/" + interval);
        }
        if (args.length == 1) Files.write(Paths.get(args[0], duration + "-" + interval + ".fit"), file);
    }

    public static void main(String[] args) throws Exception {
        // Golden files from @garmin/fitsdk 21.223 at 2026-12-19T13:00Z with the
        // serial above, using the web app's order, units, labels and schedule.
        matches(15, 0, "c178e337b8a1fd60f56836d5663b7299c60bded9d0dad6d5d50fe7025f6ba1a8", args);
        matches(95, 60, "d13673ccb1e547950ca7095f519f3012d55a4f55d31881ea911a6e9b700f500c", args);
        matches(90, 30, "2aa507677a6d8b7dfd19e60cf0b507bfdd94e3ce6bb9dd100e41742f43a691ee", args);
        matches(720, 30, "87fb41fef01258131b683bad44aae8abffaac56fa0dbf02263d27b85a4bb9da5", args);
        matches(1411, 30, "576ecfafe4dcf938895bf69b2f9c3b672126fc74dc0f19c2a6a775df1f8f51e0", args);
        matches(1440, 60, "622085b9a6117094421ac7a49592c14087e0379381e35143c65890f12613cab0", args);
        for (int[] invalid : new int[][] {{0,0},{1441,60},{75,30},{75,60},{100,15},{100,-1}}) {
            try {
                GarminFit.encode(invalid[0], invalid[1]);
                throw new AssertionError("Invalid workout accepted");
            } catch (IllegalArgumentException expected) { /* validation worked */ }
        }
        System.out.println("OK: 6 Garmin SDK workout matches and 6 invalid workouts rejected.");
    }
}
