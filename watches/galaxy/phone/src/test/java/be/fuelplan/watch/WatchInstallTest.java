package be.fuelplan.watch;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipInputStream;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {34,35})
@LooperMode(LooperMode.Mode.PAUSED)
public class WatchInstallTest {
    private static Button button(View v, String text) {
        if (v instanceof Button && text.contentEquals(((Button) v).getText())) return (Button) v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) v;
            for (int i = 0; i < group.getChildCount(); i++) {
                Button b = button(group.getChildAt(i), text);
                if (b != null) return b;
            }
        }
        return null;
    }

    @Test public void setupResumesAndNeverStartsAnExerciseOrRequestsAnInstallByItself() {
        try (ActivityController<WatchInstallActivity> c = Robolectric.buildActivity(WatchInstallActivity.class).setup()) {
            WatchInstallActivity a = c.get();
            View root = a.findViewById(android.R.id.content);
            assertNotNull(button(root, "Bewaar in Downloads"));
            assertNull(shadowOf(a).getNextStartedActivity());
            button(root, "Ik heb het horlogebestand al").performClick();
            button(root, "Wear Installer 2 in Google Play").performClick();
            Intent store = shadowOf(a).getNextStartedActivity();
            assertEquals("com.android.vending", store.getPackage());
            assertEquals("org.freepoc.wearinstaller2", store.getData().getQueryParameter("id"));
            button(root, "Verder naar koppelen").performClick();
            c.pause().stop().destroy();
        }
        try (ActivityController<WatchInstallActivity> c = Robolectric.buildActivity(WatchInstallActivity.class).setup()) {
            WatchInstallActivity a = c.get();
            View root = a.findViewById(android.R.id.content);
            button(root, "Verder naar controle").performClick();
            assertNotNull(button(root, "Controleer verbinding"));
            assertNull(PhoneAlarm.current(a));
            assertNull(shadowOf(a).getNextStartedActivity());
            button(root, "Terug naar FuelPlan").performClick();
            assertTrue(a.isFinishing());
        }
    }

    @Test public void exportsOnlyTheBundledApkVerbatim() throws Exception {
        Context app = RuntimeEnvironment.getApplication();
        assertTrue(WatchPackage.included(app));
        Uri target = Uri.parse("content://downloads/file/123");
        ByteArrayOutputStream written = new ByteArrayOutputStream();
        shadowOf(app.getContentResolver()).registerOutputStreamSupplier(target, () -> written);
        WatchPackage.copy(app, target);
        try (InputStream source = app.getAssets().open(WatchPackage.FILE)) {
            assertArrayEquals(source.readAllBytes(), written.toByteArray());
        }
        try (ZipInputStream zip = new ZipInputStream(new java.io.ByteArrayInputStream(written.toByteArray()))) {
            boolean manifest = false;
            for (java.util.zip.ZipEntry entry; (entry = zip.getNextEntry()) != null;)
                if ("AndroidManifest.xml".equals(entry.getName())) manifest = true;
            assertTrue(manifest);
        }
        assertThrows(IOException.class, () -> WatchPackage.copy(app, Uri.parse("file:///example")));
        assertThrows(IOException.class, () -> WatchPackage.copy(app, Uri.parse("https://example.org")));
    }
}
