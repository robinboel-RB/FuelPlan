package be.fuelplan.watch;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Private, non-backed-up storage. Credentials are encrypted by Android Keystore. */
final class CorosVault {
    private static final String KEY = "fuelplan-coros-v1";
    private final SharedPreferences prefs;

    CorosVault(Context context) {
        prefs = context.getSharedPreferences(KEY,Context.MODE_PRIVATE);
    }

    int region() { return prefs.getInt("region",-1); }
    boolean pending() { return prefs.getBoolean("check",false); }
    boolean check(boolean value) { return prefs.edit().putBoolean("check",value).commit(); }

    String client(CorosGateway gateway) throws Exception {
        String name = "client" + gateway.region;
        String id = prefs.getString(name,null);
        if (id == null) {
            id = gateway.register();
            if (!prefs.edit().putString(name,id).commit()) throw new IOException();
        }
        return id;
    }

    private static SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(KEY,null);
        if (key != null) return key;
        if (!create) throw new IOException();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    void save(JSONObject data) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] encrypted = cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8));
        if (!prefs.edit().putInt("region",data.getInt("region"))
                .putString("iv",Base64.getEncoder().encodeToString(cipher.getIV()))
                .putString("session",Base64.getEncoder().encodeToString(encrypted)).commit()) throw new IOException();
    }

    String access(CorosGateway gateway) throws Exception {
        if (gateway.region != region()) throw new CorosGateway.LoginRequired();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        byte[] iv = Base64.getDecoder().decode(prefs.getString("iv",""));
        cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,iv));
        byte[] bytes = cipher.doFinal(Base64.getDecoder().decode(prefs.getString("session","")));
        JSONObject data = new JSONObject(new String(bytes,StandardCharsets.UTF_8));
        if (data.getInt("region") != gateway.region) throw new CorosGateway.LoginRequired();
        if (data.getLong("expires") < System.currentTimeMillis() + 90000) {
            data = gateway.token(data.getString("client"),data.getString("refresh"),null);
            save(data);
        }
        return data.getString("access");
    }

    void forget() throws IOException {
        if (!prefs.edit().remove("iv").remove("session").remove("region").commit()) throw new IOException();
    }
}
