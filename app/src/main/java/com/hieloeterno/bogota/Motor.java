package com.hieloeterno.bogota;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** El motor en Rust: busca rutas y acompaña el viaje. Las funciones devuelven "" si todo salió bien, o el error. */
final class Motor {
    private static boolean libreria;
    private static volatile boolean cargado;

    static {
        try { System.loadLibrary("motor"); libreria = true; } catch (Throwable e) { libreria = false; }
    }

    static native String abre(byte[] meta, byte[] red);
    static native boolean lista();
    static native String opciones(String consulta);
    static native String viajeNuevo(String plan, double segundo, int dia);
    static native String viajePaso(double segundo, boolean hay, double lat, double lon, double precision, double velocidad);
    static native void viajeManual(String que, double segundo);
    static native void viajeAvisar(int paradas);
    static native String buses(byte[] posiciones, double segundo, double epoca, int dia);
    static native void viajeFin();

    /** Lee la red de buses una sola vez. Se puede llamar desde cualquier hilo. */
    static synchronized boolean carga(Context c) {
        if (cargado) return true;
        if (!libreria) return false;
        try {
            String e = abre(lee(c, "web/red.json"), lee(c, "web/red.bin"));
            cargado = e.isEmpty();
        } catch (Exception e) { cargado = false; }
        return cargado;
    }

    static void viajeFinSeguro() { if (libreria) viajeFin(); }
    static boolean listo() { return cargado; }

    static byte[] lee(Context c, String ruta) throws java.io.IOException {
        try (InputStream e = c.getAssets().open(ruta); ByteArrayOutputStream s = new ByteArrayOutputStream(1 << 20)) {
            byte[] b = new byte[1 << 16];
            for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n);
            return s.toByteArray();
        }
    }

    private Motor() { }
}
