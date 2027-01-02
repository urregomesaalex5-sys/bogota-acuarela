package com.hieloeterno.bogota;

import android.content.Context;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Lo que la página del mapa le puede pedir al celular. */
final class Nativo {
    private static final List<String> CLAVES = Arrays.asList("llave", "voz", "alarma", "avisar", "energia", "viene", "vieneVivo", "reales", "tomtom");
    private static final List<String> RUTAS = Arrays.asList("co/transmilenio/vehicles", "co/transmilenio/alerts", "co/transmilenio/stop-arrivals", "co/transmilenio/stops-search", "co/idiger-sab/rainfall", "co/bogota-agenda/events-search", "global/web-search");
    private final MainActivity a;
    private final WebView web;
    private final ExecutorService red = Executors.newFixedThreadPool(4);

    Nativo(MainActivity a, WebView web) { this.a = a; this.web = web; }

    @JavascriptInterface public boolean motorListo() { return Motor.listo(); }
    @JavascriptInterface public String motor() { return Motor.cual(); }
    @JavascriptInterface public String opciones(String q) { return Motor.opciones(q); }
    @JavascriptInterface public String lee(String k) { return CLAVES.contains(k) ? Util.lee(a, k) : ""; }
    @JavascriptInterface public String guarda(String k, String v) { if (CLAVES.contains(k)) Util.pref(a).edit().putString(k, v).apply(); return v; }
    @JavascriptInterface public String version() { return Actualizador.version(a); }
    @JavascriptInterface public void buscaVersion(boolean ya) { Actualizador.busca(a, ya); }
    @JavascriptInterface public void actualiza() { Actualizador.baja(a); }
    @JavascriptInterface public void abre(String u) { if (u.startsWith("https://")) a.runOnUiThread(() -> a.abre(u)); }
    @JavascriptInterface public void empiezaViaje(String p) { a.runOnUiThread(() -> a.empieza(p)); }
    @JavascriptInterface public void terminaViaje() { ViajeService.termina(a); }
    @JavascriptInterface public boolean viajando() { return ViajeService.activo; }
    @JavascriptInterface public String ciudadAbierta() { return Ciudad.id(a); }
    @JavascriptInterface public boolean tieneCiudad(String id) { return Ciudad.tiene(a, id); }
    /** Cambia de ciudad: suelta la red del motor y vuelve a abrir el mapa. */
    @JavascriptInterface public boolean ciudad(String id) {
        if (ViajeService.activo || !Ciudad.escoge(a, id)) return false;
        Motor.otraCiudad();
        new Thread(() -> Motor.carga(a.getApplicationContext()), "motor").start();
        web.post(web::reload);
        return true;
    }
    /** Baja los mapas y rutas de una ciudad. Avisa a la página con el porcentaje; 100 es lista y -1 es que no se pudo. */
    @JavascriptInterface public void bajaCiudad(String id) {
        if (!id.matches("[a-z-]{3,20}")) return;
        red.execute(() -> {
            int fin = 100;
            try { Ciudad.baja(a.getApplicationContext(), id, p -> dice(id, p)); } catch (Exception e) { fin = -1; }
            dice(id, fin);
        });
    }
    private void dice(String id, int p) { web.post(() -> web.evaluateJavascript("window.__ciudad&&__ciudad('" + id + "'," + p + ")", null)); }

    @JavascriptInterface public void mapaListo() { a.runOnUiThread(a::listo); }

    @JavascriptInterface public void vibra(String p) {
        try {
            JSONArray j = new JSONArray(p);
            long[] v = new long[j.length()];
            for (int i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(3000, j.getLong(i)));
            Util.vibra(a, v, false);
        } catch (JSONException ignored) { }
    }

    /** Buses reales de toda la ciudad. */
    @JavascriptInterface public void buses(int dia) {
        red.execute(() -> {
            final String q = "window.__buses&&__buses(" + JSONObject.quote(Buses.trae(a, dia)) + ")";
            web.post(() -> web.evaluateJavascript(q, null));
        });
    }

    /** Una tesela de tráfico de TomTom, en base64. La llave solo viaja a api.tomtom.com. */
    @JavascriptInterface public void trafico(int id, int z, int x, int y) {
        red.execute(() -> {
            String b = "", cod = "red";
            String llave = Util.lee(a, "tomtom");
            if (!llave.matches("[\\w-]{16,80}") || z < 0 || z > 15 || x < 0 || y < 0) cod = "llave";
            else try {
                HttpURLConnection c = (HttpURLConnection) new URL("https://api.tomtom.com/traffic/map/4/tile/flow/relative/" + z + "/" + x + "/" + y + ".pbf?key=" + llave).openConnection();
                try {
                    c.setConnectTimeout(9000);
                    c.setReadTimeout(15000);
                    c.setInstanceFollowRedirects(false);
                    int n = c.getResponseCode();
                    if (n == 200) { b = android.util.Base64.encodeToString(bytes(c.getInputStream()), android.util.Base64.NO_WRAP); cod = ""; }
                    else if (n == 401 || n == 403) cod = "llave";
                    else if (n == 429) cod = "cupo";
                } finally { c.disconnect(); }
            } catch (Exception ignorada) { }
            final String q = "window.__trafico&&__trafico(" + id + ",'" + b + "','" + cod + "')";
            web.post(() -> web.evaluateJavascript(q, null));
        });
    }

    /** Consulta a TomTom. La página solo elige cuál; la dirección se arma aquí. */
    @JavascriptInterface public void tomtom(int id, String cual, String args) {
        red.execute(() -> {
            String r = "", cod = "red";
            try {
                String llave = Util.lee(a, "tomtom");
                if (!llave.matches("[\\w-]{16,80}")) cod = "llave";
                else {
                    HttpURLConnection c = (HttpURLConnection) new URL("https://api.tomtom.com/" + rutaTomTom(a, cual, new JSONObject(args)) + "&key=" + llave).openConnection();
                    try {
                        c.setConnectTimeout(9000);
                        c.setReadTimeout(15000);
                        c.setInstanceFollowRedirects(false);
                        int n = c.getResponseCode();
                        if (n == 200) { r = texto(c.getInputStream()); cod = ""; }
                        else if (n == 401 || n == 403) cod = "llave";
                        else if (n == 429) cod = "cupo";
                    } finally { c.disconnect(); }
                }
            } catch (Exception ignorada) { cod = "red"; }
            final String q = "window.__tomtom&&__tomtom(" + id + "," + JSONObject.quote(r) + ",'" + cod + "')";
            web.post(() -> web.evaluateJavascript(q, null));
        });
    }

    static String rutaTomTom(Context x, String cual, JSONObject o) throws Exception {
        switch (cual) {
            case "novedades":
                return "traffic/services/5/incidentDetails?bbox=-74.25,4.46,-73.99,4.84&language=es-ES&timeValidityFilter=present&fields="
                    + URLEncoder.encode("{incidents{type,geometry{type,coordinates},properties{iconCategory,magnitudeOfDelay,events{description},from,to,length,delay}}}", "UTF-8");
            case "ruta": {
                String modo = o.getString("modo"), sale = o.optString("sale");
                if (!modo.matches("car|motorcycle|bicycle")) throw new java.io.IOException(modo);
                if (!sale.isEmpty() && !sale.matches("\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:00-05:00")) throw new java.io.IOException(sale);
                org.json.JSONArray d = o.getJSONArray("de"), b = o.getJSONArray("a");
                return "routing/1/calculateRoute/" + d.getDouble(0) + "," + d.getDouble(1) + ":" + b.getDouble(0) + "," + b.getDouble(1)
                    + "/json?traffic=true&computeTravelTimeFor=all&travelMode=" + modo + (sale.isEmpty() ? "" : "&departAt=" + URLEncoder.encode(sale, "UTF-8"));
            }
            case "direccion": case "lugar": {
                String q = o.getString("q").trim();
                if (q.isEmpty() || q.length() > 120) throw new java.io.IOException("texto");
                boolean dir = cual.equals("direccion");
                return "search/2/" + (dir ? "geocode/" : "search/") + URLEncoder.encode(dir ? q + (Ciudad.bogota(x) ? ", Bogotá" : "") : q, "UTF-8").replace("+", "%20")
                    + ".json?countrySet=CO&lat=" + Ciudad.lat() + "&lon=" + Ciudad.lon() + "&radius=28000&language=es-ES&limit=" + (dir ? 4 : 8);
            }
            default: throw new java.io.IOException(cual);
        }
    }

    /** Consulta a Croma con la llave guardada. La llave solo viaja a api.croma.run. */
    @JavascriptInterface public void croma(int id, String ruta, String cuerpo) {
        red.execute(() -> {
            String r;
            try { r = consulta(a, ruta, cuerpo); } catch (Exception e) { r = "{\"error\":{\"code\":\"red\"}}"; }
            final String q = "window.__croma&&__croma(" + id + "," + JSONObject.quote(r) + ")";
            web.post(() -> web.evaluateJavascript(q, null));
        });
    }

    static String consulta(android.content.Context x, String ruta, String cuerpo) throws java.io.IOException {
        if (!RUTAS.contains(ruta)) throw new java.io.IOException(ruta);
        HttpURLConnection c = (HttpURLConnection) new URL("https://api.croma.run/" + ruta + "/v1").openConnection();
        try {
            c.setConnectTimeout(9000);
            c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setRequestProperty("Authorization", "Bearer " + Util.lee(x, "llave"));
            c.setRequestProperty("Content-Type", "application/json");
            c.setDoOutput(true);
            c.getOutputStream().write(cuerpo.getBytes(StandardCharsets.UTF_8));
            InputStream e = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
            return e == null ? "{\"error\":{\"code\":\"red\"}}" : texto(e);
        } finally { c.disconnect(); }
    }

    static String texto(InputStream e) throws java.io.IOException { return new String(bytes(e), StandardCharsets.UTF_8); }

    static byte[] bytes(InputStream e) throws java.io.IOException {
        try (InputStream i = e; ByteArrayOutputStream s = new ByteArrayOutputStream()) {
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0; ) { s.write(b, 0, n); if (s.size() > 12_000_000) throw new java.io.IOException("muy grande"); }
            return s.toByteArray();
        }
    }
}
