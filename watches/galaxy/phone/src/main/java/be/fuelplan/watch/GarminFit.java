package be.fuelplan.watch;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/** Offline timed running workout. No activity records, user profile or device serial. */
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
        if (minutes < 1 || minutes > 1440 ||
                (interval != 0 && (minutes <= 75 || (interval != 30 && interval != 60)))) {
            throw new IllegalArgumentException("Controleer de duur en het interval.");
        }
        int width = interval == 0 ? minutes : interval;
        int count = (minutes + width - 1) / width;
        if (count > 50) throw new IllegalArgumentException("Maximaal 50 stappen per training.");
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
        String name = "FuelPlan " + minutes + "m";
        data.definition(1, 26, 4,1,U8, 6,2,U16, 8,name.length()+1,STRING);
        data.bytes(1, 1);
        data.u16(count);
        data.string(name);

        // WORKOUT_STEP: timed, open target, active. The first step has different
        // string lengths and its own definition. No extra step at the finish.
        for (int i = 0; i < count; i++) {
            int local = i == 0 ? 2 : 3;
            String title = i == 0 ? "Lopen" : "Plancheck 30 g";
            String notes = i == 0 ? "Loop op eigen tempo." : "Check je plan. Haal niets in.";
            if (i <= 1) {
                data.definition(local, 27, 254,2,U16, 0,title.length()+1,STRING,
                    8,notes.length()+1,STRING, 1,1,U8, 2,4,U32, 3,1,U8, 4,4,U32, 7,1,U8);
            }
            data.bytes(local);
            data.u16(i);
            data.string(title);
            data.string(notes);
            data.bytes(0);
            data.u32(Math.min(width, minutes - i * width) * 60_000);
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

    private void string(String value) {
        byte[] chars = value.getBytes(StandardCharsets.US_ASCII);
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
