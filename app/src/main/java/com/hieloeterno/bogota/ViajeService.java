package com.hieloeterno.bogota;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Acompaña el viaje con la pantalla apagada: lee el GPS cada 3 segundos, le pregunta al motor y pinta burbuja y aviso. */
public class ViajeService extends Service implements LocationListener {
    static final String EMPIEZA = "empieza", TERMINA = "termina", HACE = "hace";
    private static final String CANAL = "viaje", CANAL_ALTO = "bajate", CANAL_VIENE = "viene";
    static volatile boolean activo;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private HandlerThread hilo;
    private Handler tarea;
    private LocationManager gps;
    private Location ult;
    private boolean nueva;
    private Burbuja burbuja;
    private JSONArray tramos = new JSONArray();
    private JSONObject estado;
    private TextToSpeech voz;
    private boolean hablaLista, luz, sonando;
    private String luzId;
    private PowerManager.WakeLock despierto;
    private long ultAviso, fin;
    private String avisoTxt = "";

    static void termina(Context c) { if (activo) c.startService(new Intent(c, ViajeService.class).setAction(TERMINA)); }
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager n = getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(CANAL, "Viaje en curso", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel alto = new NotificationChannel(CANAL_ALTO, "Avisos para bajarte", NotificationManager.IMPORTANCE_HIGH);
        alto.enableVibration(false);
        n.createNotificationChannel(alto);
        NotificationChannel vi = new NotificationChannel(CANAL_VIENE, "Ya viene tu bus", NotificationManager.IMPORTANCE_HIGH);
        vi.enableVibration(false);
        n.createNotificationChannel(vi);
        hilo = new HandlerThread("viaje");
        hilo.start();
        tarea = new Handler(hilo.getLooper());
        gps = getSystemService(LocationManager.class);
        voz = new TextToSpeech(this, e -> {
            if (e != TextToSpeech.SUCCESS || voz == null) return;
            int r = voz.setLanguage(new Locale("es", "CO"));
            if (r < 0) r = voz.setLanguage(new Locale("es"));
            hablaLista = r >= 0;
        });
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        String que = i == null ? TERMINA : i.getAction();
        if (EMPIEZA.equals(que)) empieza(i.getStringExtra("plan"));
        else if (HACE.equals(que)) { alFrente(); hace(i.getStringExtra("accion")); }
        else cierra();
        return START_REDELIVER_INTENT;
    }

    private void alFrente() {
        Notification n = aviso();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(1, n);
        } catch (RuntimeException e) { cierra(); }
    }

    private void empieza(String plan) {
        alFrente();
        if (plan == null || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { cierra(); return; }
        activo = true;
        fin = 0;
        try { tramos = new JSONObject(plan).getJSONArray("tramos"); } catch (JSONException e) { cierra(); return; }
        if (despierto == null) {
            despierto = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "bogota:viaje");
            despierto.setReferenceCounted(false);
        }
        despierto.acquire(4 * 3600_000L);
        try {
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER})
                if (gps.getAllProviders().contains(p)) gps.requestLocationUpdates(p, 2500, 0, this, Looper.getMainLooper());
        } catch (SecurityException e) { cierra(); return; }
        if (burbuja == null && Settings.canDrawOverlays(this)) burbuja = new Burbuja(this);
        tarea.removeCallbacksAndMessages(null);
        tarea.post(() -> {
            String e = "No se pudo leer el horario";
            if (Motor.carga(this)) try { e = Motor.viajeNuevo(plan, Util.ahora(), new JSONObject(plan).optInt("dia")); Motor.viajeAvisar(Util.avisar(this)); } catch (JSONException x) { e = "plan"; }
            if (!e.isEmpty()) { ui.post(() -> { dice("No pude empezar el viaje."); cierra(); }); return; }
            paso.run();
        });
    }

    private final Runnable paso = new Runnable() {
        @Override public void run() {
            if (!activo) return;
            Location l;
            boolean n;
            synchronized (ViajeService.this) { l = ult; n = nueva; nueva = false; }
            boolean hay = n && l != null && (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) < 12_000_000_000L;
            double seg = Util.ahora();
            String r = Motor.viajePaso(seg, hay, hay ? l.getLatitude() : 0, hay ? l.getLongitude() : 0, hay && l.hasAccuracy() ? l.getAccuracy() : 40, hay && l.hasSpeed() ? l.getSpeed() : -1);
            ui.post(() -> llega(r, seg));
            if (hay) { String p = String.format(Locale.ROOT, "window.__punto&&__punto(%f,%f,%f)", l.getLatitude(), l.getLongitude(), l.getAccuracy()); MainActivity.manda(p); }
            tarea.postDelayed(this, 3000);
        }
    };

    @Override public void onLocationChanged(Location l) {
        synchronized (this) {
            // la antena de la red solo sirve si el GPS lleva rato callado
            if (ult != null && LocationManager.GPS_PROVIDER.equals(ult.getProvider()) && !LocationManager.GPS_PROVIDER.equals(l.getProvider()) && l.getElapsedRealtimeNanos() - ult.getElapsedRealtimeNanos() < 15_000_000_000L) return;
            ult = l;
            nueva = true;
        }
    }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    private void llega(String r, double seg) {
        if (!activo) return;
        JSONObject e;
        try {
            e = new JSONObject(r);
            if (e.has("error")) return;
            int n = Math.min(e.optInt("pierna"), Math.max(0, tramos.length() - 1));
            JSONObject t = tramos.optJSONObject(n), s = tramos.optJSONObject(n + 1);
            if (t != null) e.put("ver", t.optString("ver")).put("col", t.optString("col")).put("tin", t.optString("tin"));
            if (s != null) e.put("sigue", s.optString("ver"));
            e.put("seg", seg).put("alarma", Util.si(this, "alarma")).put("voz", Util.si(this, "voz")).put("avisar", Util.avisar(this)).put("luz", luz);
        } catch (JSONException x) { return; }
        estado = e;
        String ev = e.isNull("evento") ? "" : e.optString("evento");
        if (!ev.isEmpty()) evento(ev, e);
        confirma(e);
        if (sonando && !"abordo".equals(e.optString("fase"))) calla();
        if (burbuja != null) burbuja.pinta(e);
        String tx = resumen(e);
        if (!tx.equals(avisoTxt) || SystemClock.elapsedRealtime() - ultAviso > 60_000) { avisoTxt = tx; ultAviso = SystemClock.elapsedRealtime(); getSystemService(NotificationManager.class).notify(1, aviso()); }
        if ("llego".equals(e.optString("fase"))) { if (fin == 0) fin = SystemClock.elapsedRealtime(); else if (SystemClock.elapsedRealtime() - fin > 120_000) cierra(); }
    }

    private void evento(String ev, JSONObject e) {
        String v = e.optString("ver"), b = e.optString("baja"), t = null;
        switch (ev) {
            case "espera": t = "Llegaste a la parada. Espera el " + v + "."; break;
            case "viene": case "llega": if (Util.si(this, "viene")) t = viene(ev, e); break;
            case "abordo": getSystemService(NotificationManager.class).cancel(3); t = "Ya vas en el " + v + ". Te bajas en " + b + ", " + (e.optInt("faltan") == 1 ? "la próxima parada." : "en " + e.optInt("faltan") + " paradas."); break;
            case "preparate": t = e.optInt("faltan") <= 1 ? "La próxima parada es la tuya." : "Faltan " + e.optInt("faltan") + " paradas. Ve alistándote."; if (Util.si(this, "alarma")) Util.vibra(this, new long[]{250, 150, 250}, false); break;
            case "bajate": t = "Bájate en la próxima: " + b + "."; alarma(t); break;
            case "pasaste": t = "Te pasaste. Bájate en la siguiente parada."; alarma(t); break;
            case "transbordo": t = "Ahora busca el " + v + " en " + e.optString("sube") + "."; break;
            case "final": t = "Listo. De aquí sigues a pie hasta " + e.optString("destino") + "."; break;
            case "llegaste": t = "Llegaste a " + e.optString("destino") + "."; break;
            default: break;
        }
        if (t != null) dice(t);
    }

    private void dice(String t) {
        if (burbuja != null) burbuja.dice(t);
        if (hablaLista && Util.si(this, "voz")) voz.speak(t, TextToSpeech.QUEUE_FLUSH, null, "v");
    }

    /** Aviso de que tu bus está cerca. Dice si es un bus real o solo el horario. */
    private String viene(String ev, JSONObject e) {
        String v = e.optString("ver");
        boolean vivo = e.optBoolean("vivo");
        long m = Math.max(1, Math.round((e.optDouble("bus") - e.optDouble("seg")) / 60));
        String en = m == 1 ? "1 minuto" : m + " minutos";
        String t = "llega".equals(ev) ? (vivo ? "Ya llega tu " + v + ". Prepárate para subir." : "Ya debería estar llegando tu " + v + ". Míralo pasar.")
            : (vivo ? "Ya viene tu " + v + ". Llega en " + en + "." : "Según el horario, tu " + v + " pasa en " + en + ".") + ("camina".equals(e.optString("fase")) ? " Camina a " + e.optString("sube") + "." : "");
        Util.vibra(this, "llega".equals(ev) ? new long[]{400, 150, 400, 150, 400} : new long[]{300, 150, 300}, false);
        getSystemService(NotificationManager.class).notify(3, new Notification.Builder(this, CANAL_VIENE).setSmallIcon(R.drawable.ic_bus).setContentTitle("llega".equals(ev) ? "Llega el " + v : "Viene el " + v).setContentText(t).setAutoCancel(true).setTimeoutAfter(120_000)
            .setContentIntent(pide("mapa", 11)).addAction(new Notification.Action.Builder(null, "Ya me subí", pide("subi", 4)).build()).build());
        return t;
    }

    /** Si lo activaste y hay llave, confirma con los buses reales: máximo 3 lecturas por espera. */
    private int pierna = -1, lecturas;
    private long ultVivo;
    private boolean leyendo;
    private void confirma(JSONObject e) {
        String f = e.optString("fase");
        if (!"camina".equals(f) && !"espera".equals(f)) return;
        if (pierna != e.optInt("pierna")) { pierna = e.optInt("pierna"); lecturas = 0; ultVivo = 0; }
        if (leyendo || lecturas >= 3 || !Util.si(this, "viene") || !"1".equals(Util.lee(this, "vieneVivo")) || Util.lee(this, "llave").isEmpty() || e.isNull("bus") || !e.has("sube_x")) return;
        long hoy = SystemClock.elapsedRealtime();
        if (ultVivo > 0 && hoy - ultVivo < 150_000 || "camina".equals(f) && (e.isNull("metros") || e.optInt("metros") > 400) || e.optDouble("bus") - e.optDouble("seg") > 480) return;
        leyendo = true;
        lecturas++;
        ultVivo = hoy;
        String ruta = e.optString("ruta");
        double lat = 4.65 - e.optDouble("sube_z") / 110.57, lon = -74.10 + e.optDouble("sube_x") / (111.32 * Math.cos(Math.toRadians(4.65)));
        int mia = pierna;
        new Thread(() -> {
            JSONArray h = new JSONArray();
            try {
                String k = "parada-" + ruta + String.format(Locale.ROOT, "-%.4f-%.4f", lat, lon), id = Util.lee(this, k);
                if (id.isEmpty()) {
                    JSONObject r = datos(Nativo.consulta(this, "co/transmilenio/stops-search", new JSONObject().put("route", ruta).put("latitude", lat).put("longitude", lon).put("radius_m", 200).put("kind", "stop").put("per_page", 1).toString()));
                    JSONObject p = r.getJSONArray("stops").optJSONObject(0);
                    if (p != null) { id = p.getString("stop_id"); Util.pref(this).edit().putString(k, id).apply(); }
                }
                if (!id.isEmpty()) {
                    JSONArray l = datos(Nativo.consulta(this, "co/transmilenio/stop-arrivals", new JSONObject().put("stop_id", id).put("route", ruta).put("limit", 5).toString())).getJSONArray("arrivals");
                    double seg = Util.ahora();
                    for (int i = 0; i < l.length(); i++) h.put(seg + (java.time.OffsetDateTime.parse(l.getJSONObject(i).getString("predicted_at")).toInstant().toEpochMilli() - System.currentTimeMillis()) / 1000.0);
                }
            } catch (Exception ignored) { }
            ui.post(() -> { leyendo = false; if (activo && h.length() > 0 && mia == pierna) tarea.post(() -> Motor.viajeVivo(Util.ahora(), h.toString())); });
        }, "vivo").start();
    }
    private static JSONObject datos(String r) throws JSONException { JSONObject o = new JSONObject(r); return o.has("data") ? o.getJSONObject("data") : o; }

    /** Vibra sin parar hasta que te bajes o toques la burbuja (máximo un minuto). */
    private void alarma(String t) {
        if (!Util.si(this, "alarma")) return;
        sonando = true;
        Util.vibra(this, new long[]{600, 200, 600, 200, 250}, true);
        ui.removeCallbacks(callar);
        ui.postDelayed(callar, 60_000);
        getSystemService(NotificationManager.class).notify(2, new Notification.Builder(this, CANAL_ALTO).setSmallIcon(R.drawable.ic_bus).setContentTitle("Tu parada").setContentText(t).setAutoCancel(true).setTimeoutAfter(60_000)
            .setContentIntent(pide("calla", 7)).setDeleteIntent(pide("calla", 8)).addAction(new Notification.Action.Builder(null, "Entendido", pide("calla", 9)).build()).build());
    }
    private final Runnable callar = this::calla;
    void calla() {
        if (!sonando) return;
        sonando = false;
        ui.removeCallbacks(callar);
        Util.vibra(this, new long[0], false);
        getSystemService(NotificationManager.class).cancel(2);
    }

    /** Botones de la burbuja y de la notificación. */
    void hace(String a) {
        if (a == null) return;
        if (!activo) { cierra(); return; }
        calla();
        switch (a) {
            case "subi": case "baje": case "nosubi": case "llegue": tarea.post(() -> { Motor.viajeManual(a, Util.ahora()); tarea.removeCallbacks(paso); paso.run(); }); break;
            case "alarma": { // apagada, 1, 2, 3 paradas antes
                boolean si = Util.si(this, "alarma");
                int n = Util.avisar(this);
                boolean ap = si && n == 3;
                int m = si ? n % 3 + 1 : 1;
                Util.pref(this).edit().putString("alarma", ap ? "0" : "1").putString("avisar", "" + m).apply();
                tarea.post(() -> Motor.viajeAvisar(m));
                repinta();
                break;
            }
            case "voz": Util.pref(this).edit().putString("voz", Util.si(this, "voz") ? "0" : "1").apply(); if (!Util.si(this, "voz") && voz != null) voz.stop(); repinta(); break;
            case "luz": linterna(!luz); repinta(); break;
            case "sos": abre(new Intent(this, MainActivity.class).putExtra("sos", true)); break;
            case "mapa": abre(new Intent(this, MainActivity.class)); break;
            case "comparte": comparte(); break;
            case "fin": cierra(); break;
            default: break;
        }
    }
    private void repinta() { if (estado != null && burbuja != null) try { burbuja.pinta(estado.put("alarma", Util.si(this, "alarma")).put("voz", Util.si(this, "voz")).put("avisar", Util.avisar(this)).put("luz", luz)); } catch (JSONException ignored) { } }
    private void abre(Intent i) { if (burbuja != null) burbuja.cierra(); try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)); } catch (RuntimeException ignored) { } }

    private void comparte() {
        JSONObject e = estado;
        if (e == null) return;
        String t = "Voy para " + e.optString("destino") + (e.has("ver") && !"final".equals(e.optString("fase")) ? " en el " + e.optString("ver") : "") + (e.has("llegada") ? ". Llego más o menos a las " + Util.hora(e.optDouble("llegada")) : "") + ".";
        Location l = ult;
        if (l != null) t += String.format(Locale.ROOT, " Voy por aquí: https://maps.google.com/?q=%.5f,%.5f", l.getLatitude(), l.getLongitude());
        abre(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Enviar mi llegada"));
    }

    private void linterna(boolean v) {
        CameraManager m = getSystemService(CameraManager.class);
        try {
            if (luzId == null) for (String i : m.getCameraIdList()) if (Boolean.TRUE.equals(m.getCameraCharacteristics(i).get(CameraCharacteristics.FLASH_INFO_AVAILABLE))) { luzId = i; break; }
            if (luzId == null) return;
            m.setTorchMode(luzId, v);
            luz = v;
        } catch (Exception ignored) { luz = false; }
    }

    private String resumen(JSONObject e) {
        if (e == null) return "Preparando tu viaje…";
        String lle = e.has("llegada") ? " Llegas a las " + Util.hora(e.optDouble("llegada")) + "." : "";
        switch (e.optString("fase")) {
            case "camina": case "espera": return ("espera".equals(e.optString("fase")) ? "Espera en " : "Camina a ") + e.optString("sube") + "." + (e.isNull("bus") ? " No hay más buses hoy." : e.optBoolean("vivo") ? " En vivo, llega a las " : " Pasa a las ") + (e.isNull("bus") ? "" : Util.hora(e.optDouble("bus")) + ".") + lle;
            case "abordo": return (e.optInt("faltan") <= 1 ? "La próxima es la tuya: " : "Faltan " + e.optInt("faltan") + " paradas para ") + e.optString("baja") + "." + (e.optBoolean("lento") ? " Hay trancón." : "") + lle;
            case "final": return "Camina hasta " + e.optString("destino") + "." + lle;
            case "llego": return "Llegaste.";
            default: return "Viaje en curso.";
        }
    }

    private PendingIntent pide(String a, int n) { return PendingIntent.getService(this, n, new Intent(this, ViajeService.class).setAction(HACE).putExtra("accion", a), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    private Notification aviso() {
        JSONObject e = estado;
        String f = e == null ? "" : e.optString("fase"), t = resumen(e), v = e == null ? "" : e.optString("ver");
        Notification.Builder b = new Notification.Builder(this, CANAL).setSmallIcon(R.drawable.ic_bus).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .setContentTitle("abordo".equals(f) ? "Vas en el " + v : "camina".equals(f) || "espera".equals(f) ? "Tu bus: " + v : "Tu viaje").setContentText(t).setStyle(new Notification.BigTextStyle().bigText(t))
            .setContentIntent(PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE));
        if (e != null) try { b.setColor(Color.parseColor(e.optString("col", "#b8142f"))); } catch (IllegalArgumentException ignored) { }
        if ("abordo".equals(f)) { int n = Math.max(1, e.optInt("paradas")); b.setProgress(n, Math.max(0, n - e.optInt("faltan")), false).addAction(new Notification.Action.Builder(null, "Ya me bajé", pide("baje", 3)).build()); }
        if ("camina".equals(f) || "espera".equals(f)) b.addAction(new Notification.Action.Builder(null, "Ya me subí", pide("subi", 4)).build());
        return b.addAction(new Notification.Action.Builder(null, "Terminar", pide("fin", 5)).build()).build();
    }

    private void cierra() {
        activo = false;
        calla();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        MainActivity.manda("window.__viajando&&__viajando()");
    }

    @Override public void onDestroy() {
        activo = false;
        gps.removeUpdates(this);
        ui.removeCallbacksAndMessages(null);
        if (luz) linterna(false);
        if (burbuja != null) { burbuja.quita(); burbuja = null; }
        if (voz != null) { voz.shutdown(); voz = null; }
        if (despierto != null && despierto.isHeld()) despierto.release();
        tarea.removeCallbacksAndMessages(null);
        tarea.post(() -> { if (!activo) Motor.viajeFinSeguro(); });
        hilo.quitSafely();
        super.onDestroy();
    }
}
