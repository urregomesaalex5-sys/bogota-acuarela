package com.hieloeterno.bogota;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Posiciones abiertas de TransMilenio: sin llave y sin créditos. El mapa y el viaje comparten la misma lectura. */
final class Buses {
    private static final String FUENTE = "https://gtfs.transmilenio.gov.co/positions.pb";
    private static final int MAXIMO = 8 << 20;
    private static String ultimo = "", etiqueta;
    private static long cuando;

    /** Devuelve los buses montados en sus rutas, o {"error"}. Si la fuente avisa cuándo cambia se pregunta seguido, porque sin cambios no baja nada; si no, cada 40 segundos. */
    static synchronized String trae(Context c, int dia) {
        if (!Ciudad.bogota(c)) return "{\"error\":\"ciudad\"}";
        long hoy = android.os.SystemClock.elapsedRealtime();
        if (!ultimo.isEmpty() && hoy - cuando < (etiqueta != null ? 12_000 : 40_000)) return ultimo;
        if (!Motor.carga(c)) return "{\"error\":\"motor\"}";
        try {
            byte[] b = baja();
            if (b == null) { cuando = hoy; return ultimo; }
            String r = Motor.buses(b, Util.ahora(), System.currentTimeMillis() / 1000.0, dia);
            if (r == null || r.startsWith("{\"error\"")) return r == null ? "{\"error\":\"motor\"}" : r;
            ultimo = r;
            cuando = hoy;
            return r;
        } catch (IOException e) { return "{\"error\":\"red\"}"; }
    }

    private static byte[] baja() throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(FUENTE).openConnection();
        try {
            c.setConnectTimeout(9000);
            c.setReadTimeout(20000);
            if (etiqueta != null && !ultimo.isEmpty()) c.setRequestProperty("If-None-Match", etiqueta);
            int n = c.getResponseCode();
            if (n == 304) return null;
            if (n != 200) throw new IOException("HTTP " + n);
            try (InputStream e = c.getInputStream(); ByteArrayOutputStream s = new ByteArrayOutputStream(1 << 20)) {
                byte[] b = new byte[1 << 15];
                for (int k; (k = e.read(b)) > 0; ) { s.write(b, 0, k); if (s.size() > MAXIMO) throw new IOException("muy grande"); }
                etiqueta = c.getHeaderField("ETag");
                return s.toByteArray();
            }
        } finally { c.disconnect(); }
    }

    static synchronized void vence() { cuando = 0; etiqueta = null; }

    private Buses() { }
}
