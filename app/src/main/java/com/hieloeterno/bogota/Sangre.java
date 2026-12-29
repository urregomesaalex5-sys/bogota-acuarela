package com.hieloeterno.bogota;

/** El motor en Blood. Guarda su estado detrás de una llave y devuelve null o 0 si algo falla; quien llama decide el respaldo. */
final class Sangre {
    static final boolean HAY;

    static {
        boolean b;
        try { System.loadLibrary("sangre"); b = true; } catch (Throwable e) { b = false; } // sin 64 bits o con Android 8 no carga
        HAY = b;
    }

    static native long abre(byte[] meta, byte[] red);
    static native byte[] opciones(long llave, byte[] consulta);
    static native byte[] viajeNuevo(long llave, byte[] plan, double segundo, int dia);
    static native byte[] viajePaso(long llave, double segundo, boolean hay, double lat, double lon, double precision, double velocidad);
    static native byte[] buses(long llave, byte[] posiciones, double segundo, double epoca, int dia);
    static native byte viajeManual(long llave, byte[] que, double segundo);
    static native byte viajeAvisar(long llave, int paradas);
    static native byte viajeFin(long llave);

    private Sangre() { }
}
