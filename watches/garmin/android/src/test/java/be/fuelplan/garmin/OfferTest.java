package be.fuelplan.garmin;

import static org.junit.Assert.*;
import com.garmin.monkeybrains.serialization.MonkeyType;
import com.garmin.monkeybrains.serialization.Serializer;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public final class OfferTest {
    private static final String LINK = "fuelplan-garmin://offer/v1?code=12022239&sport=running&target=field";

    @Test public void acceptsOnlyRecognisedOffers() {
        Offer field = Offer.fromLink(LINK);
        assertEquals(12022239, field.code);
        assertFalse(field.solo);
        assertFalse(field.cycling);
        assertEquals(120, field.minutes);
        assertEquals(60, field.food);
        assertEquals(20, field.drink);
        assertEquals(150, field.ml);
        assertEquals("2269f79434754509ae2a666dc52dc4c8", field.appId());
        Offer solo = Offer.fromLink(LINK.replace("running", "cycling").replace("field", "solo"));
        assertTrue(solo.solo);
        assertTrue(solo.cycling);
        assertEquals("add6facd0cde40a6871beb9642604cba", solo.appId());
        assertTrue(solo.matchesApp("ADD6FACD-0CDE-40A6-871B-EB9642604CBA"));
        assertFalse(solo.matchesApp(field.appId()));
        for (String invalid : new String[]{null, "", LINK + "&send=true", LINK + "&code=12022239", LINK + "#x",
                LINK + "\n", LINK.replace("field", "app"), LINK.replace("offer/", "offer@other/"),
                LINK.replace("v1", "v2"), LINK.replace("running", "triathlon"),
                LINK.replace("12022239", "12022238"), LINK.replace("12022239", "012022239")})
            assertNull(invalid, Offer.fromLink(invalid));
    }

    private String code(int digits) { return Integer.toString(digits * 100 + digits % 97); }

    @Test public void beforeFinishAndSafetyRules() {
        for (String invalid : new String[]{null, "", "0", "1", " 12022239", "12022239 ", "1202223900",
                code(75_100), code(120_000), code(120_300), code(120_050), code(120_014), code(120_003),
                code(120_013), code(1441_100), code(60_040)}) {
            assertNull(invalid, Offer.parse(invalid, false, false));
        }
        assertNotNull(Offer.parse(code(61_040), true, true));
        assertNotNull(Offer.parse(code(1440_243), true, false));
        assertNotNull(Offer.parse(code(16_012), false, false));
    }

    @Test public void checksScheduleCombinations() {
        for (int min = 1; min <= 1440; min++) {
            for (int food = 0; food < 3; food++) for (int drink = 0; drink < 5; drink++)
                for (int ml = 0; ml < 4; ml++) {
                    int interval = new int[] {0, 15, 20, 30, 60}[drink];
                    int amount = new int[] {0, 100, 150, 200}[ml];
                    boolean valid = (food == 0 || min > 75) && (food > 0 || (interval > 0 && min > interval)) &&
                        (amount * 60 <= 600 * interval);
                    int payload = min * 1000 + food * 100 + drink * 10 + ml;
                    assertEquals(valid, Offer.parse(code(payload), false, false) != null);
                }
        }
    }

    @Test public void officialSerializerKeepsOneArrayAndTwo32BitNumbers() throws Exception {
        Offer offer = Offer.fromLink(LINK);
        List<Object> message = offer.message(1797770000L);
        assertEquals(Arrays.asList("FP1", 1797770000, "running", 12022239), message);
        byte[] bytes = Serializer.serialize(message);
        assertTrue(bytes.length < 16384);
        List<?> decoded = Serializer.deserialize(bytes);
        assertEquals(1, decoded.size());
        List<?> array = (List<?>) ((MonkeyType<?>) decoded.get(0)).toJava();
        assertEquals(message.size(), array.size());
        for (int i = 0; i < array.size(); i++) {
            Object value = array.get(i);
            assertEquals(message.get(i), value instanceof MonkeyType<?> ? ((MonkeyType<?>) value).toJava() : value);
        }
        assertThrows(IllegalArgumentException.class, () -> offer.message(1797770000000L));
    }
}
