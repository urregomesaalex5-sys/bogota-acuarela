package com.hieloeterno.bogota;

/** El motor en Rust. Entra cuando el de Blood no carga o falla. */
final class Respaldo {
    static final boolean HAY;

    static {
        boolean b;
        try { System.loadLibrary("motor"); b = true; } catch (Throwable e) { b = false; }
        HAY = b;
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

    private Respaldo() { }
}
