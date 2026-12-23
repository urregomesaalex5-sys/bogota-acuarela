package com.hieloeterno.bogota;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.VibrationEffect;
import android.os.Vibrator;
import java.util.Calendar;
import java.util.TimeZone;

final class Util {
    static SharedPreferences pref(Context c) { return c.getSharedPreferences("bogota", Context.MODE_PRIVATE); }
    static String lee(Context c, String k) { return pref(c).getString(k, ""); }
    static boolean si(Context c, String k) { return !"0".equals(lee(c, k)); }
    static int avisar(Context c) { try { return Math.max(1, Math.min(3, Integer.parseInt(lee(c, "avisar")))); } catch (NumberFormatException e) { return 2; } }
    static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    /** Segundos desde medianoche en Bogotá; de 12 a 3 de la mañana sigue contando el día anterior, como el horario. */
    static double ahora() {
        Calendar k = Calendar.getInstance(TimeZone.getTimeZone("America/Bogota"));
        double s = k.get(Calendar.HOUR_OF_DAY) * 3600 + k.get(Calendar.MINUTE) * 60 + k.get(Calendar.SECOND) + k.get(Calendar.MILLISECOND) / 1000.0;
        return s < 10800 ? s + 86400 : s;
    }

    static String hora(double s) {
        int m = (int) Math.round(s / 60), h = m / 60 % 24;
        return ((h + 11) % 12 + 1) + ":" + String.format(java.util.Locale.ROOT, "%02d", m % 60) + (h < 12 ? " a. m." : " p. m.");
    }

    /** Patrón como en la web: vibra, pausa, vibra... Con `repite` no para hasta que se apague. */
    static void vibra(Context c, long[] web, boolean repite) {
        Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null) return;
        v.cancel();
        if (web.length == 0 || web.length == 1 && web[0] <= 0) return;
        long[] p = new long[web.length + 1 + (repite && web.length % 2 == 1 ? 1 : 0)];
        System.arraycopy(web, 0, p, 1, web.length);
        if (p.length > web.length + 1) p[p.length - 1] = 250;
        try {
            v.vibrate(VibrationEffect.createWaveform(p, repite ? 0 : -1), new android.media.AudioAttributes.Builder()
                .setUsage(android.media.AudioAttributes.USAGE_ALARM).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        } catch (RuntimeException ignored) { }
    }

    private Util() { }
}
