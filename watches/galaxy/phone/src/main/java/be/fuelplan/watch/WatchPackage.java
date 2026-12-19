package be.fuelplan.watch;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Only an offline, user-initiated export of the watch payload in this signed APK.
 * No installer, pairing credentials, network permissions or arbitrary source URLs. */
final class WatchPackage {
    static final String FILE = "FuelPlan-Galaxy-Watch-" + BuildConfig.VERSION_NAME + ".apk";
    static final String MIME = "application/vnd.android.package-archive";

    static boolean included(Context c) {
        try (InputStream source = c.getAssets().open(FILE)) {
            return source.read() == 'P' && source.read() == 'K';
        } catch (IOException missing) { return false; }
    }

    static void copy(Context c, Uri output) throws IOException {
        if (output == null || !ContentResolver.SCHEME_CONTENT.equals(output.getScheme()))
            throw new IOException("Invalid output");
        try (InputStream source = c.getAssets().open(FILE);
             OutputStream out = c.getContentResolver().openOutputStream(output, "w")) {
            if (out == null) throw new IOException("Unavailable");
            byte[] buffer = new byte[32768];
            int count;
            while ((count = source.read(buffer)) != -1) out.write(buffer, 0, count);
        }
    }

    static String label(Context c, Uri uri) {
        try (Cursor cursor = c.getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                if (name != null && name.startsWith("FuelPlan-Galaxy-Watch-") && name.endsWith(".apk")) return name;
            }
        } catch (RuntimeException unavailable) { /* SAF may be write-only. */ }
        return FILE;
    }

    @android.annotation.TargetApi(Build.VERSION_CODES.Q)
    static Uri downloads(Context c) throws IOException {
        ContentResolver store = c.getContentResolver();
        ContentValues info = new ContentValues();
        info.put(MediaStore.Downloads.DISPLAY_NAME, FILE);
        info.put(MediaStore.Downloads.MIME_TYPE, MIME);
        info.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        info.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = store.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, info);
        if (uri == null) throw new IOException("Downloads unavailable");
        try {
            copy(c, uri);
            info.clear();
            info.put(MediaStore.Downloads.IS_PENDING, 0);
            if (store.update(uri, info, null, null) != 1) throw new IOException("Not published");
            return uri;
        } catch (IOException | RuntimeException e) {
            try { store.delete(uri, null, null); } catch (RuntimeException ignored) {}
            throw e;
        }
    }

    private WatchPackage() {}
}
