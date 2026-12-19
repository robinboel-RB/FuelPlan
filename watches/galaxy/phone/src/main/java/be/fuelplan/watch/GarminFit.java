package be.fuelplan.watch;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/** Offline timed running or cycling workout. No activity records, user profile or device serial. */
final class GarminFit {
    private static final long FIT_EPOCH_SECONDS = 631065600L;
    private static final int U8 = 2, U16 = 0x84, U32 = 0x86, U32Z = 0x8c, STRING = 7;

    private final ByteArrayOutputStream out = new ByteArrayOutputStream();

    static byte[] encode(int minutes, int interval) {
        int serial = new SecureRandom().nextInt();
        return encode(minutes, interval, System.currentTimeMillis(), serial == 0 ? 1 : serial);
    }

    // Package scope for deterministic comparison with the official JS encoder.
    static byte[] encode(int minutes, int interval, long utcMillis, int serial) {
        return build(minutes, interval, 0, 0, false, false, true, utcMillis, serial);
    }

    static byte[] workout(Transfer transfer, boolean cycling, boolean test) {
        int serial = new SecureRandom().nextInt();
        return workout(transfer, cycling, test, System.currentTimeMillis(), serial == 0 ? 1 : serial);
    }

    static byte[] workout(Transfer transfer, boolean cycling, boolean test, long utcMillis, int serial) {
        if (transfer == null) throw new IllegalArgumentException("Controleer het schema.");
        return build(transfer.duration, transfer.interval, transfer.drink, transfer.ml,
                cycling, test, false, utcMillis, serial);
    }

    private static byte[] build(int minutes, int interval, int drink, int ml, boolean cycling,
                                boolean test, boolean legacy, long utcMillis, int serial) {
        if (minutes < 1 || minutes > 1440 ||
                (interval != 0 && (minutes <= 75 || (interval != 30 && interval != 60)))) {
            throw new IllegalArgumentException("Controleer de duur en het interval.");
        }
        // The native planner tops out at 720 min, or at most 48 distinct steps.
        // Transfer validates volumes, supported intervals and age-gated plan shape.
        int[] starts = new int[51];
        int count = 1;
        if (test) {
            starts[count++] = 1;
            minutes = 2;
        } else {
            for (int minute = 1; minute < minutes; minute++) {
                if ((interval > 0 && minute % interval == 0) || (drink > 0 && minute % drink == 0)) {
                    if (count >= 50) throw new IllegalArgumentException("Maximaal 50 stappen per training.");
                    starts[count++] = minute;
                }
            }
        }
        starts[count] = minutes;
        long seconds = utcMillis / 1000 - FIT_EPOCH_SECONDS;
        if (seconds < 0x10000000L || seconds >= 0xffffffffL || serial == 0) {
            throw new IllegalArgumentException("Controleer de datum en tijd van je telefoon.");
        }
        GarminFit data = new GarminFit();
        // FILE_ID: workout, development manufacturer, product, created, random workout ID.
        data.definition(0, 0, 0,1,U8, 1,2,U16, 2,2,U16, 4,4,U32, 3,4,U32Z);
        data.bytes(0, 5);
        data.u16(255);
        data.u16(1);
        data.u32((int) seconds);
        data.u32(serial);

        // WORKOUT: sport, number of steps and a terminated ASCII name.
        String name = test ? "FuelPlan TEST" : "FuelPlan " + minutes + "m";
        data.definition(1, 26, 4,1,U8, 6,2,U16, 8,name.length()+1,STRING);
        data.bytes(1, cycling ? 2 : 1);
        data.u16(count);
        data.string(name);

        // Garmin's encoder reuses field definitions of equal byte widths.
        // Keep a definition for each of the four possible cue shapes, including
        // combined food + hydration, whose UTF-8 middle dot spans two bytes.
        int[] definitions = new int[4];
        int nextDefinition = 2;
        for (int i = 0; i < count; i++) {
            int minute = starts[i];
            boolean food = i > 0 && interval > 0 && minute % interval == 0;
            boolean fluid = i > 0 && drink > 0 && minute % drink == 0;
            int kind = test ? i : (food ? 1 : 0) + (fluid ? 2 : 0);
            String water = ml > 0 ? ml + " ml?" : "Dorst?";
            String portion = ml > 0 ? ml + " ml bij dorst" : "Drink op dorst";
            String title, notes;
            if (test) {
                title = i == 0 ? "TEST start" : "TEST signaal";
                notes = i == 0 ? "Controleer na 1 min het seintje." : "Geen inname. Verwijder deze test.";
            } else if (i == 0) {
                title = cycling ? "Fietsen" : "Lopen";
                notes = legacy ? "Loop op eigen tempo." : "Op eigen tempo.";
            } else {
                title = fluid ? (food ? "30 g + " : "") + water : "Plancheck 30 g";
                notes = (legacy ? "Check je plan" : (food ? "30 g koolhydraten" : "")
                    + (food && fluid ? " · " : "") + (fluid ? portion : "")) + ". Haal niets in.";
            }
            int local = definitions[kind];
            if (local == 0) {
                local = definitions[kind] = nextDefinition++;
                data.definition(local, 27, 254,2,U16, 0,byteLength(title)+1,STRING,
                    8,byteLength(notes)+1,STRING, 1,1,U8, 2,4,U32, 3,1,U8, 4,4,U32, 7,1,U8);
            }
            data.bytes(local);
            data.u16(i);
            data.string(title);
            data.string(notes);
            data.bytes(0);
            data.u32((starts[i + 1] - minute) * 60_000);
            data.bytes(2);
            data.u32(0);
            data.bytes(0);
        }
        byte[] body = data.out.toByteArray();
        GarminFit file = new GarminFit();
        file.bytes(14, 2);
        file.u16(21223); // Same profile and header as the web encoder (21.223).
        file.u32(body.length);
        file.bytes('.', 'F', 'I', 'T');
        file.u16(crc(file.out.toByteArray()));
        file.out.write(body, 0, body.length);
        file.u16(crc(body)); // 14-byte header including its checksum has zero remainder.
        return file.out.toByteArray();
    }

    private void definition(int local, int global, int... fields) {
        bytes(0x40 | local, 0, 0);
        u16(global);
        bytes(fields.length / 3);
        bytes(fields);
    }

    private void bytes(int... values) {
        for (int value : values) out.write(value);
    }

    private void u16(int value) { bytes(value, value >>> 8); }
    private void u32(int value) { u16(value); u16(value >>> 16); }

    private static int byteLength(String value) { return value.getBytes(StandardCharsets.UTF_8).length; }

    private void string(String value) {
        byte[] chars = value.getBytes(StandardCharsets.UTF_8);
        out.write(chars, 0, chars.length);
        out.write(0);
    }

    private static int crc(byte[] data) {
        int remainder = 0;
        for (byte b : data) {
            remainder ^= b & 255;
            for (int i = 0; i < 8; i++) {
                remainder = (remainder >>> 1) ^ ((remainder & 1) == 0 ? 0 : 0xa001);
            }
        }
        return remainder;
    }
}
