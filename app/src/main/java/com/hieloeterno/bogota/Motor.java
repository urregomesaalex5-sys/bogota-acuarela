package com.hieloeterno.bogota;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Busca rutas, monta los buses en vivo y acompaña el viaje.
 * Trabaja en Blood. Si el celular no lo puede cargar, o falla una vez, sigue en Rust sin que se note:
 * el viaje en curso se vuelve a abrir donde iba.
 * abre y viajeNuevo devuelven "" si todo salió bien; las demás, su JSON o {"error"}.
 */
final class Motor {
    private static final String FALLO = "{\"error\":\"fallo interno\"}";
    private static Context app;
    private static volatile boolean cargado;
    private static boolean rust;
    private static long llave;
    /** El motor no suelta una red ya abierta, así que se guardan para no abrir dos veces la misma ciudad. */
    private static final java.util.Map<String, Long> abiertas = new java.util.HashMap<>();
    private static String plan, enRust;
    private static double planSeg;
    private static int planDia, avisar;

    /** Lee la red de buses una sola vez. Se puede llamar desde cualquier hilo. */
    static synchronized boolean carga(Context c) {
        if (cargado) return true;
        app = c.getApplicationContext();
        if (Sangre.HAY && !cayo()) {
            try { Long k = abiertas.get(Ciudad.id(app)); llave = k != null ? k : Sangre.abre(red("red.json"), red("red.bin")); if (llave != 0) abiertas.put(Ciudad.id(app), llave); } catch (Exception | LinkageError e) { llave = 0; }
        }
        return cargado = llave != 0 || abreRust();
    }

    /** Suelta la red para abrir la de otra ciudad. Solo sin viaje en curso. */
    static synchronized void otraCiudad() { cargado = false; llave = 0; rust = false; }

    static boolean listo() { return cargado; }
    static synchronized String cual() { return !cargado ? "" : rust ? "Rust" : "Blood"; }

    static synchronized String opciones(String q) {
        if (!rust) { String r = texto(Sangre.opciones(llave, bytes(q))); if (r != null || !cambia()) return r == null ? FALLO : r; }
        return Respaldo.opciones(q);
    }

    static synchronized String viajeNuevo(String p, double seg, int dia) {
        String e = null;
        if (!rust) e = texto(Sangre.viajeNuevo(llave, bytes(p), seg, dia));
        if (e == null) { if (!rust && !cambia()) return "fallo interno"; e = Respaldo.viajeNuevo(p, seg, dia); }
        if (e.isEmpty()) { plan = p; planSeg = seg; planDia = dia; avisar = 0; }
        return e;
    }

    static synchronized String viajePaso(double seg, boolean hay, double lat, double lon, double prec, double vel) {
        if (hay) { lat = Ciudad.latMotor(lat); lon = Ciudad.lonMotor(lon); }
        if (!rust) { String r = texto(Sangre.viajePaso(llave, seg, hay, lat, lon, prec, vel)); if (r != null || !cambia()) return r == null ? FALLO : r; }
        return Respaldo.viajePaso(seg, hay, lat, lon, prec, vel);
    }

    static synchronized String buses(byte[] pb, double seg, double epoca, int dia) {
        if (!rust) { String r = texto(Sangre.buses(llave, pb, seg, epoca, dia)); if (r != null || !cambia()) return r == null ? FALLO : r; }
        return Respaldo.buses(pb, seg, epoca, dia);
    }

    static synchronized void viajeManual(String que, double seg) {
        if (!rust && (Sangre.viajeManual(llave, bytes(que), seg) != 0 || !cambia())) return;
        Respaldo.viajeManual(que, seg);
    }

    static synchronized void viajeAvisar(int n) {
        avisar = n;
        if (!rust && (Sangre.viajeAvisar(llave, n) != 0 || !cambia())) return;
        Respaldo.viajeAvisar(n);
    }

    static synchronized void viajeFinSeguro() {
        plan = null;
        if (!cargado) return;
        if (rust) Respaldo.viajeFin(); else Sangre.viajeFin(llave);
    }

    /** Pasa al motor de respaldo y le entrega el viaje que iba en curso. */
    private static boolean cambia() {
        if (!abreRust()) return false;
        if (plan != null && Respaldo.viajeNuevo(plan, planSeg, planDia).isEmpty() && avisar > 0) Respaldo.viajeAvisar(avisar);
        return true;
    }

    private static boolean abreRust() {
        if (!Respaldo.HAY) return false;
        try { rust = Ciudad.id(app).equals(enRust) && Respaldo.lista() || Respaldo.abre(red("red.json"), red("red.bin")).isEmpty(); if (rust) enRust = Ciudad.id(app); } catch (Exception e) { return false; }
        return rust;
    }

    /** Blood es muy nuevo: si la app se cerró por un fallo nativo, esta versión no lo vuelve a usar. */
    private static boolean cayo() {
        String v = Actualizador.version(app);
        if (v.equals(Util.lee(app, "sinSangre"))) return true;
        if (Build.VERSION.SDK_INT < 30) return false;
        try {
            List<ApplicationExitInfo> l = app.getSystemService(ActivityManager.class).getHistoricalProcessExitReasons(null, 0, 1);
            if (l.isEmpty() || l.get(0).getReason() != ApplicationExitInfo.REASON_CRASH_NATIVE || l.get(0).getTimestamp() < Actualizador.instalada(app)) return false;
        } catch (RuntimeException e) { return false; }
        Util.pref(app).edit().putString("sinSangre", v).apply();
        return true;
    }

    private static byte[] bytes(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    private static String texto(byte[] b) { return b == null ? null : new String(b, StandardCharsets.UTF_8); }

    private static byte[] red(String archivo) throws java.io.IOException { try (InputStream e = Ciudad.red(app, archivo)) { return todo(e); } }
    static byte[] lee(Context c, String ruta) throws java.io.IOException { try (InputStream e = c.getAssets().open(ruta)) { return todo(e); } }
    private static byte[] todo(InputStream e) throws java.io.IOException {
        try (ByteArrayOutputStream s = new ByteArrayOutputStream(1 << 20)) {
            byte[] b = new byte[1 << 16];
            for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n);
            return s.toByteArray();
        }
    }

    private Motor() { }
}
