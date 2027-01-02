package com.hieloeterno.bogota;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** El mapa: una página que vive dentro de la app y no necesita internet. */
public class MainActivity extends Activity {
    static final String SITIO = "https://bogota.app/";
    private static final int P_GPS = 1, P_VIAJE = 2;
    private static MainActivity viva;
    private WebView web;
    private String plan;
    private String origenGps;
    private GeolocationPermissions.Callback pideGps;
    private boolean sosPendiente;
    private PowerManager.OnThermalStatusChangedListener calor;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        viva = this;
        getWindow().setStatusBarColor(Color.parseColor("#fbf6f3"));
        getWindow().setNavigationBarColor(Color.parseColor("#fbf6f3"));
        new Thread(() -> Motor.carga(getApplicationContext()), "motor").start();
        arma();
        if (Build.VERSION.SDK_INT >= 29) { // si el celular avisa que está caliente, el mapa baja el ritmo
            calor = n -> js("window.__calor&&__calor(" + n + ")");
            getSystemService(PowerManager.class).addThermalStatusListener(getMainExecutor(), calor);
        }
        recibe(getIntent());
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void arma() {
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#e9c9bf"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Nativo(this, web), "Nativo");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return archivo(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (r.getUrl().toString().startsWith(SITIO)) return false;
                abre(r.getUrl().toString());
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // se acabó la memoria: se arma de nuevo
                web.destroy();
                arma();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) {
                if (gps()) { c.invoke(o, true, false); return; }
                origenGps = o;
                pideGps = c;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, P_GPS);
            }
        });
        setContentView(web);
        web.loadUrl(SITIO + "index.html");
    }

    private WebResourceResponse archivo(Uri u) {
        if (!u.toString().startsWith(SITIO)) return null;
        String n = u.getPath() == null ? "" : u.getPath().substring(1);
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        try {
            if (n.contains("..")) throw new IOException(n);
            String e = n.substring(n.lastIndexOf('.') + 1), t;
            switch (e) {
                case "html": t = "text/html"; break;
                case "js": t = "text/javascript"; break;
                case "json": t = "application/json"; break;
                case "png": t = "image/png"; break;
                case "webp": t = "image/webp"; break;
                case "woff2": t = "font/woff2"; break;
                default: t = "application/octet-stream";
            }
            boolean texto = t.startsWith("text") || t.endsWith("json");
            return new WebResourceResponse(t, texto ? "utf-8" : null, 200, "OK", h, Ciudad.archivo(this, n));
        } catch (IOException x) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "No esta", h, new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    boolean gps() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }
    void abre(String u) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); } catch (RuntimeException ignored) { } }

    /** Pasos para arrancar un viaje: ubicación, aviso y burbuja. Si no hay burbuja, queda la notificación. */
    void empieza(String p) {
        plan = p;
        List<String> f = new ArrayList<>();
        if (!gps()) { f.add(Manifest.permission.ACCESS_FINE_LOCATION); f.add(Manifest.permission.ACCESS_COARSE_LOCATION); }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) f.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!f.isEmpty()) { requestPermissions(f.toArray(new String[0]), P_VIAJE); return; }
        burbuja();
    }

    private void burbuja() {
        if (plan == null) return;
        if (!gps()) { avisa("Sin permiso de ubicación no puedo acompañarte en el viaje."); plan = null; return; }
        if (!Settings.canDrawOverlays(this) && !"1".equals(Util.lee(this, "sinBurbuja"))) {
            new AlertDialog.Builder(this).setTitle("Burbuja de viaje")
                .setMessage("Para ver las paradas y la hora encima de otras apps, busca «Bogotá en acuarela» en la lista y activa el permiso. Al volver, el viaje empieza solo.")
                .setPositiveButton("Activar", (d, w) -> {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
                    catch (RuntimeException e) { arranca(); }
                })
                .setNegativeButton("Sin burbuja", (d, w) -> { Util.pref(this).edit().putString("sinBurbuja", "1").apply(); arranca(); })
                .setOnCancelListener(d -> plan = null).show();
            return;
        }
        arranca();
    }

    private void arranca() {
        String p = plan;
        plan = null;
        if (p == null) return;
        startForegroundService(new Intent(this, ViajeService.class).setAction(ViajeService.EMPIEZA).putExtra("plan", p));
        web.postDelayed(() -> js("window.__viajando&&__viajando()"), 900);
    }

    @Override public void onRequestPermissionsResult(int q, String[] n, int[] r) {
        if (q == P_GPS && pideGps != null) { pideGps.invoke(origenGps, gps(), false); pideGps = null; }
        if (q == P_VIAJE) burbuja();
    }

    private void recibe(Intent i) { if (i != null && i.getBooleanExtra("sos", false)) { sosPendiente = true; i.removeExtra("sos"); } }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); recibe(i); if (sosPendiente) listo(); }
    /** El mapa terminó de cargar. */
    void listo() {
        if (Build.VERSION.SDK_INT >= 29) js("window.__calor&&__calor(" + getSystemService(PowerManager.class).getCurrentThermalStatus() + ")");
        if (sosPendiente) { sosPendiente = false; js("window.__sos&&__sos()"); } }

    void avisa(String t) { js("document.getElementById('aviso').textContent=" + org.json.JSONObject.quote(t)); }
    void js(String s) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(s, null); }); }
    static void manda(String s) { MainActivity a = viva; if (a != null) a.js(s); }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        if (plan != null && Settings.canDrawOverlays(this)) arranca();
        js("window.__viajando&&__viajando()");
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (viva == this) viva = null; if (Build.VERSION.SDK_INT >= 29 && calor != null) getSystemService(PowerManager.class).removeThermalStatusListener(calor); web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { web.evaluateJavascript("!!(window.__atras&&__atras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
}
