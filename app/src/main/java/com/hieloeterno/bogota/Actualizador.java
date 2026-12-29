package com.hieloeterno.bogota;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Mira en GitHub si hay versión nueva, la baja, revisa que llegó completa y se la pasa al instalador de Android. */
public class Actualizador extends BroadcastReceiver {
    private static final String REPO = "urregomesaalex5-sys/bogota-acuarela";
    private static String url, sha, nueva;
    private static boolean ocupado;

    static String version(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return "?"; } }

    /** Cuándo se instaló esta versión. */
    static long instalada(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).lastUpdateTime; } catch (PackageManager.NameNotFoundException e) { return 0; } }

    /** Compara 1.10 con 1.9 número por número. */
    static boolean mayor(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
            if (p != q) return p > q;
        }
        return false;
    }
    private static int num(String s) { try { return Integer.parseInt(s.replaceAll("\\D", "")); } catch (NumberFormatException e) { return 0; } }

    private static void di(String estado, Object... kv) {
        try {
            JSONObject j = new JSONObject().put("estado", estado);
            for (int i = 0; i < kv.length; i += 2) j.put((String) kv[i], kv[i + 1]);
            MainActivity.manda("window.__version&&__version(" + JSONObject.quote(j.toString()) + ")");
        } catch (JSONException ignored) { }
    }

    static void busca(Context c0, boolean ya) {
        Context c = c0.getApplicationContext();
        if (!ya && System.currentTimeMillis() - Util.pref(c).getLong("mirada", 0) < 3 * 3600_000L && Util.lee(c, "vista").equals(version(c))) return;
        new Thread(() -> {
            try {
                HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com/repos/" + REPO + "/releases/latest").openConnection();
                h.setConnectTimeout(9000);
                h.setReadTimeout(12000);
                h.setRequestProperty("Accept", "application/vnd.github+json");
                h.setRequestProperty("User-Agent", "bogota-acuarela");
                if (h.getResponseCode() != 200) throw new IOException("" + h.getResponseCode());
                JSONObject j = new JSONObject(Nativo.texto(h.getInputStream()));
                String v = j.getString("tag_name").replaceFirst("^v", "");
                JSONArray L = j.getJSONArray("assets");
                String u = null, d = "";
                for (int i = 0; i < L.length(); i++) if (L.getJSONObject(i).getString("name").endsWith(".apk")) { u = L.getJSONObject(i).getString("browser_download_url"); d = L.getJSONObject(i).optString("digest", ""); }
                String vista = v;
                if (u != null && u.startsWith("https://github.com/" + REPO + "/") && mayor(v, version(c))) {
                    url = u; sha = d.startsWith("sha256:") ? d.substring(7) : ""; nueva = v;
                    di("hay", "version", v, "notas", j.optString("body", ""));
                } else { vista = version(c); if (ya) di("aldia"); }
                Util.pref(c).edit().putLong("mirada", System.currentTimeMillis()).putString("vista", vista).apply();
            } catch (Exception e) { if (ya) di("error"); }
        }, "version").start();
    }

    static synchronized void baja(Context c0) {
        Context c = c0.getApplicationContext();
        if (ocupado || url == null) return;
        if (!c.getPackageManager().canRequestPackageInstalls()) { // Android pide este permiso una sola vez
            c.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            di("error", "notas", "Activa «Permitir desde esta fuente», vuelve y toca Reintentar.");
            return;
        }
        ocupado = true;
        new Thread(() -> {
            File f = new File(c.getCacheDir(), "nueva.apk");
            try {
                if (!f.exists() || sha.isEmpty() || !sha.equalsIgnoreCase(huella(f))) descarga(f);
                if (!sha.isEmpty() && !sha.equalsIgnoreCase(huella(f))) { f.delete(); throw new IOException("La descarga llegó incompleta."); }
                instala(c, f);
                di("instala");
            } catch (Exception e) { di("error", "notas", "No se pudo bajar. Revisa el internet y toca Reintentar."); }
            ocupado = false;
        }, "bajar").start();
    }

    private static void descarga(File f) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(30000);
        if (h.getResponseCode() != 200) throw new IOException("" + h.getResponseCode());
        long total = h.getContentLengthLong(), va = 0;
        int antes = -1;
        try (InputStream e = h.getInputStream(); OutputStream s = new FileOutputStream(f)) {
            byte[] b = new byte[1 << 16];
            for (int n; (n = e.read(b)) > 0; ) {
                s.write(b, 0, n);
                va += n;
                int p = total > 0 ? (int) (va * 100 / total) : 0;
                if (p != antes) { antes = p; di("baja", "porc", p); }
            }
        }
        if (total > 0 && va != total) throw new IOException("cortada");
    }

    private static String huella(File f) throws Exception {
        MessageDigest m = MessageDigest.getInstance("SHA-256");
        try (InputStream e = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; for (int n; (n = e.read(b)) > 0; ) m.update(b, 0, n); }
        StringBuilder s = new StringBuilder();
        for (byte x : m.digest()) s.append(String.format(java.util.Locale.ROOT, "%02x", x));
        return s.toString();
    }

    private static void instala(Context c, File f) throws IOException {
        PackageInstaller p = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        q.setAppPackageName(c.getPackageName());
        int id = p.createSession(q);
        try (PackageInstaller.Session s = p.openSession(id)) {
            try (InputStream e = new FileInputStream(f); OutputStream o = s.openWrite("app", 0, f.length())) {
                byte[] b = new byte[1 << 16];
                for (int n; (n = e.read(b)) > 0; ) o.write(b, 0, n);
                s.fsync(o);
            }
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Actualizador.class), fl).getIntentSender());
        }
    }

    /** Respuesta del instalador: pide confirmar, o dice por qué no se pudo. */
    @Override public void onReceive(Context c, Intent i) {
        int e = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (e == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent k = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (k != null) try { c.startActivity(k.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException x) { di("error", "notas", "Abre la app y toca Reintentar."); }
        } else if (e != PackageInstaller.STATUS_SUCCESS)
            di("error", "notas", e == PackageInstaller.STATUS_FAILURE_ABORTED ? "Cancelaste la instalación." : e == PackageInstaller.STATUS_FAILURE_CONFLICT || e == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ? "La firma no coincide con la de tu app instalada." : e == PackageInstaller.STATUS_FAILURE_STORAGE ? "No hay espacio en el celular." : "Android no pudo instalarla.");
    }
}
