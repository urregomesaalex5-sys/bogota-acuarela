package com.hieloeterno.bogota;

import android.content.Context;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * La ciudad que se está viendo. Bogotá viene en la app; las demás se bajan la primera vez que se entra y quedan guardadas.
 * El motor hace sus cuentas con el centro de Bogotá, así que para las demás se corre el GPS:
 * el mismo punto, medido desde el centro de esa ciudad.
 */
final class Ciudad {
    private static final double LAT = 4.65, LON = -74.10;
    private static final String PAQUETES = "https://github.com/urregomesaalex5-sys/bogota-acuarela/releases/download/ciudades-1/";
    interface Avance { void va(int porc); }
    private static JSONArray lista;
    private static String id;
    private static double lat = LAT, lon = LON;

    private static JSONObject ficha(Context c, String q) {
        try {
            if (lista == null) lista = new JSONArray(new String(Motor.lee(c, "web/c/ciudades.json"), StandardCharsets.UTF_8));
            for (int i = 0; i < lista.length(); i++) if (lista.getJSONObject(i).getString("id").equals(q)) return lista.getJSONObject(i);
        } catch (Exception ignored) { }
        return null;
    }

    static File carpeta(Context c, String q) { return new File(new File(c.getFilesDir(), "c"), q); }
    private static File sello(Context c, String q) { return new File(carpeta(c, q), "sello"); }

    /** Ya está bajada y es la versión que esta app espera. */
    static synchronized boolean tiene(Context c, String q) {
        if (q.equals("bogota")) return true;
        JSONObject o = ficha(c, q);
        try (InputStream e = new FileInputStream(sello(c, q))) {
            byte[] b = new byte[64];
            return o != null && e.read(b) == 64 && o.optString("h").equals(new String(b, StandardCharsets.US_ASCII));
        } catch (IOException x) { return false; }
    }

    static synchronized String id(Context c) {
        if (id != null) return id;
        String q = Util.lee(c, "ciudad");
        JSONObject o = q.isEmpty() || q.equals("bogota") || !sello(c, q).exists() ? null : ficha(c, q);
        id = o == null ? "bogota" : q;
        lat = o == null ? LAT : o.optDouble("lat", LAT);
        lon = o == null ? LON : o.optDouble("lon", LON);
        return id;
    }

    /** Deja escogida otra ciudad. El mapa se vuelve a abrir con ella. */
    static synchronized boolean escoge(Context c, String q) {
        if (ficha(c, q) == null || !tiene(c, q)) return false;
        Util.pref(c).edit().putString("ciudad", q).apply();
        id = null;
        id(c);
        if (!id.equals(q)) { // la preferencia todavía no se ve: se fija a mano
            JSONObject o = ficha(c, q);
            id = q; lat = o.optDouble("lat", LAT); lon = o.optDouble("lon", LON);
        }
        return true;
    }

    /** Baja el paquete, comprueba que llegó entero y lo pone en su sitio de una sola vez. */
    static void baja(Context c, String q, Avance a) throws Exception {
        JSONObject o = ficha(c, q);
        if (o == null) throw new IOException("ciudad");
        File raiz = new File(c.getFilesDir(), "c"), zip = new File(c.getCacheDir(), q + ".zip"), nueva = new File(raiz, q + ".nueva");
        HttpURLConnection h = (HttpURLConnection) new URL(PAQUETES + q + ".zip").openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(30000);
        try {
            if (h.getResponseCode() != 200) throw new IOException("" + h.getResponseCode());
            MessageDigest m = MessageDigest.getInstance("SHA-256");
            long total = h.getContentLengthLong(), va = 0;
            int antes = -1;
            try (InputStream e = h.getInputStream(); OutputStream s = new FileOutputStream(zip)) {
                byte[] b = new byte[1 << 16];
                for (int n; (n = e.read(b)) > 0; ) {
                    s.write(b, 0, n);
                    m.update(b, 0, n);
                    va += n;
                    int p = total > 0 ? (int) (va * 99 / total) : 0;
                    if (p != antes) a.va(antes = p);
                }
            }
            StringBuilder s = new StringBuilder();
            for (byte x : m.digest()) s.append(String.format(Locale.ROOT, "%02x", x));
            if (!s.toString().equals(o.getString("h"))) throw new IOException("incompleta");
            borra(nueva);
            abre(zip, nueva);
            try (OutputStream k = new FileOutputStream(new File(nueva, "sello"))) { k.write(s.toString().getBytes(StandardCharsets.US_ASCII)); }
            synchronized (Ciudad.class) {
                borra(carpeta(c, q));
                if (!nueva.renameTo(carpeta(c, q))) throw new IOException("espacio");
            }
        } finally { h.disconnect(); zip.delete(); borra(nueva); }
    }

    private static void abre(File zip, File a) throws IOException {
        String raiz = a.getCanonicalPath() + File.separator;
        if (!a.mkdirs()) throw new IOException("carpeta");
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(zip))) {
            byte[] b = new byte[1 << 16];
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File f = new File(a, e.getName());
                if (e.isDirectory() || !f.getCanonicalPath().startsWith(raiz)) throw new IOException(e.getName());
                File d = f.getParentFile();
                if (d != null && !d.isDirectory() && !d.mkdirs()) throw new IOException("carpeta");
                try (OutputStream s = new FileOutputStream(f)) { for (int n; (n = z.read(b)) > 0; ) s.write(b, 0, n); }
            }
        }
    }

    private static void borra(File f) {
        File[] l = f.listFiles();
        if (l != null) for (File x : l) borra(x);
        f.delete();
    }

    /** Un archivo del mapa: el de la ciudad bajada o el que viene en la app. */
    static InputStream archivo(Context c, String n) throws IOException {
        if (n.startsWith("c/") && !n.startsWith("c/pais/") && n.indexOf('/', 2) > 0) return new FileInputStream(new File(new File(c.getFilesDir(), "c"), n.substring(2)));
        return c.getAssets().open("web/" + n);
    }

    static boolean bogota(Context c) { return id(c).equals("bogota"); }
    static InputStream red(Context c, String archivo) throws IOException { return archivo(c, bogota(c) ? archivo : "c/" + id(c) + "/" + archivo); }
    static double lat() { return lat; }
    static double lon() { return lon; }
    static double latMotor(double la) { return LAT + la - lat; }
    static double lonMotor(double lo) { return LON + (lo - lon) * Math.cos(Math.toRadians(lat)) / Math.cos(Math.toRadians(LAT)); }

    private Ciudad() { }
}
