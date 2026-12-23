package com.hieloeterno.bogota;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** La burbuja que te acompaña encima de otras apps: número grande, aro de avance y, al tocarla, el panel completo. */
@SuppressLint({"ViewConstructor", "ClickableViewAccessibility", "SetJavaScriptEnabled"})
final class Burbuja {
    private final ViajeService s;
    private final WindowManager wm;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Bola bola;
    private final WindowManager.LayoutParams lb;
    private final int tam;
    private FrameLayout caja;
    private WindowManager.LayoutParams lp;
    private WebView web;
    private boolean lista;
    private TextView globo;
    private JSONObject ult;

    Burbuja(ViajeService s) {
        this.s = s;
        wm = (WindowManager) s.getSystemService(Context.WINDOW_SERVICE);
        tam = Util.dp(s, 72);
        bola = new Bola(s);
        lb = capa(tam, tam, true);
        int[] p = pantalla();
        lb.x = p[0] - tam - Util.dp(s, 6);
        lb.y = Util.pref(s).getInt("burbujaY", p[1] / 3);
        bola.setContentDescription("Burbuja de viaje. Toca para ver los detalles.");
        bola.setOnTouchListener(new Arrastre());
        try { wm.addView(bola, lb); } catch (RuntimeException ignored) { }
    }

    private WindowManager.LayoutParams capa(int w, int al, boolean toca) {
        WindowManager.LayoutParams l = new WindowManager.LayoutParams(w, al, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | (toca ? 0 : WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE), PixelFormat.TRANSLUCENT);
        l.gravity = Gravity.TOP | Gravity.START;
        return l;
    }
    private int[] pantalla() { DisplayMetrics m = new DisplayMetrics(); wm.getDefaultDisplay().getRealMetrics(m); return new int[]{m.widthPixels, m.heightPixels}; }

    void pinta(JSONObject e) {
        ult = e;
        bola.pon(e);
        if (caja != null && lista) web.evaluateJavascript("pinta(" + e + ")", null);
    }

    /** Un mensaje corto al lado de la burbuja. */
    void dice(String t) {
        if (caja != null) return;
        quitaGlobo();
        TextView v = new TextView(s);
        v.setText(t);
        v.setTextColor(Color.WHITE);
        v.setTextSize(16);
        int p = Util.dp(s, 13);
        v.setPadding(p, p * 3 / 4, p, p * 3 / 4);
        v.setMaxWidth(Util.dp(s, 236));
        GradientDrawable f = new GradientDrawable();
        f.setColor(Color.parseColor("#28233f"));
        f.setCornerRadius(Util.dp(s, 15));
        v.setBackground(f);
        v.measure(View.MeasureSpec.makeMeasureSpec(Util.dp(s, 236), View.MeasureSpec.AT_MOST), 0);
        WindowManager.LayoutParams l = capa(v.getMeasuredWidth(), v.getMeasuredHeight(), true);
        boolean der = lb.x > pantalla()[0] / 2;
        l.x = der ? lb.x - v.getMeasuredWidth() - Util.dp(s, 8) : lb.x + tam + Util.dp(s, 8);
        l.y = lb.y + (tam - v.getMeasuredHeight()) / 2;
        v.setOnClickListener(x -> { quitaGlobo(); s.calla(); });
        try { wm.addView(v, l); globo = v; } catch (RuntimeException ignored) { return; }
        h.postDelayed(adios, 7000);
    }
    private final Runnable adios = this::quitaGlobo;
    private void quitaGlobo() { h.removeCallbacks(adios); if (globo != null) { try { wm.removeView(globo); } catch (RuntimeException ignored) { } globo = null; } }

    private void abre() {
        s.calla();
        quitaGlobo();
        if (caja != null) { cierra(); return; }
        int[] p = pantalla();
        int w = Math.min(p[0] - Util.dp(s, 20), Util.dp(s, 330));
        lista = false;
        web = new WebView(s);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setTextZoom(100);
        web.setVerticalScrollBarEnabled(false);
        web.addJavascriptInterface(new Botones(), "Burbuja");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String n = u.getLastPathSegment();
                if (n == null || !u.toString().startsWith(MainActivity.SITIO)) return new WebResourceResponse("text/plain", "utf-8", null);
                try { return new WebResourceResponse(n.endsWith("html") ? "text/html" : "font/woff2", n.endsWith("html") ? "utf-8" : null, s.getAssets().open(n.endsWith("html") ? "web/burbuja.html" : "web/f/" + n)); } catch (java.io.IOException e) { return new WebResourceResponse("text/plain", "utf-8", null); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String u) { if (v != web) return; lista = true; if (ult != null) pinta(ult); }
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { cierra(); return true; }
        });
        caja = new FrameLayout(s);
        caja.addView(web);
        caja.setOnTouchListener((v, e) -> { if (e.getAction() == MotionEvent.ACTION_OUTSIDE) cierra(); return false; });
        lp = capa(w, Util.dp(s, 440), true);
        lp.flags |= WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        lp.x = (p[0] - w) / 2;
        acomoda();
        try { wm.addView(caja, lp); } catch (RuntimeException e) { caja = null; return; }
        web.loadUrl(MainActivity.SITIO + "burbuja.html");
    }
    private void acomoda() {
        int alto = pantalla()[1], m = Util.dp(s, 10);
        lp.y = lb.y + tam + m + lp.height < alto - Util.dp(s, 40) ? lb.y + tam + m : Math.max(Util.dp(s, 34), lb.y - lp.height - m);
    }

    void cierra() {
        if (caja == null) return;
        try { wm.removeView(caja); } catch (RuntimeException ignored) { }
        WebView w = web;
        caja = null;
        web = null;
        h.post(w::destroy);
    }
    void quita() { quitaGlobo(); cierra(); h.removeCallbacksAndMessages(null); try { wm.removeView(bola); } catch (RuntimeException ignored) { } }

    private final class Botones {
        @JavascriptInterface public void accion(String a) { h.post(() -> { if ("oculta".equals(a)) cierra(); else s.hace(a); }); }
        @JavascriptInterface public void alto(int px) {
            h.post(() -> {
                int n = Math.min(Util.dp(s, px + 2), pantalla()[1] - Util.dp(s, 60));
                if (caja == null || Math.abs(n - lp.height) < 3) return;
                lp.height = n;
                acomoda();
                try { wm.updateViewLayout(caja, lp); } catch (RuntimeException ignored) { }
            });
        }
    }

    /** Arrastrar la mueve; al soltar se pega al borde. Un toque corto abre el panel. */
    private final class Arrastre implements View.OnTouchListener {
        private float x0, y0;
        private int bx, by;
        private boolean mueve;
        @Override public boolean onTouch(View v, MotionEvent e) {
            switch (e.getAction()) {
                case MotionEvent.ACTION_DOWN: x0 = e.getRawX(); y0 = e.getRawY(); bx = lb.x; by = lb.y; mueve = false; return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - x0, dy = e.getRawY() - y0;
                    if (!mueve && Math.hypot(dx, dy) < ViewConfiguration.get(s).getScaledTouchSlop()) return true;
                    if (!mueve) { mueve = true; quitaGlobo(); cierra(); }
                    lb.x = bx + (int) dx;
                    lb.y = by + (int) dy;
                    pega();
                    return true;
                case MotionEvent.ACTION_UP:
                    if (!mueve) { v.performClick(); abre(); return true; }
                    int[] p = pantalla();
                    lb.x = lb.x + tam / 2 < p[0] / 2 ? Util.dp(s, 6) : p[0] - tam - Util.dp(s, 6);
                    lb.y = Math.max(Util.dp(s, 30), Math.min(p[1] - tam - Util.dp(s, 60), lb.y));
                    Util.pref(s).edit().putInt("burbujaY", lb.y).apply();
                    pega();
                    return true;
                default: return false;
            }
        }
        private void pega() { try { wm.updateViewLayout(bola, lb); } catch (RuntimeException ignored) { } }
    }

    /** El círculo: aro con el avance, número grande y qué significa. */
    private static final class Bola extends View {
        private final Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private final Typeface letra = Typeface.create("sans-serif-medium", Typeface.BOLD);
        private String num = "…", txt = "";
        private int col = Color.parseColor("#28233f");
        private float av;
        private boolean ya;

        Bola(Context c) { super(c); }

        void pon(JSONObject e) {
            String f = e.optString("fase");
            double seg = e.optDouble("seg");
            try { col = Color.parseColor(e.optString("col", "#28233f")); } catch (IllegalArgumentException ignored) { }
            ya = false;
            av = 0;
            if (f.equals("abordo")) {
                int n = e.optInt("faltan");
                num = e.optBoolean("pasado") ? "!" : "" + n;
                txt = e.optBoolean("pasado") ? "te pasaste" : e.optBoolean("lento") ? "trancón" : n == 1 ? "parada" : "paradas";
                av = (float) e.optDouble("hecho", 0);
                ya = n <= 1;
            } else if (f.equals("camina") || f.equals("espera")) {
                double w = e.isNull("bus") ? -1 : e.optDouble("bus") - seg;
                num = w < 0 && e.isNull("bus") ? "–" : w < 45 ? "ya" : "" + Math.round(w / 60);
                txt = e.optString("ver");
                if (txt.length() > 6) txt = txt.split(" ")[0];
                if (num.length() < 3 && Character.isDigit(num.charAt(0))) num += "′";
            } else if (f.equals("final")) {
                int m = e.optInt("metros");
                num = m >= 1000 ? String.format(java.util.Locale.ROOT, "%.1f", m / 1000f).replace('.', ',') : "" + Math.round(m / 10f) * 10;
                txt = m >= 1000 ? "km a pie" : "m a pie";
            } else if (f.equals("llego")) { num = "✓"; txt = "llegaste"; av = 1; }
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            float d = getResources().getDisplayMetrics().density, w = getWidth(), k = w / 2, g = 6 * d;
            q.setStyle(Paint.Style.FILL);
            q.setColor(0x33000000);
            c.drawCircle(k, k + 1.5f * d, k - 1.5f * d, q);
            q.setColor(ya ? Color.parseColor("#ffd23f") : Color.parseColor("#fbf6f3"));
            c.drawCircle(k, k, k - 3 * d, q);
            q.setStyle(Paint.Style.STROKE);
            q.setStrokeWidth(g);
            q.setColor((col & 0xffffff) | 0x40000000);
            r.set(3 * d + g / 2, 3 * d + g / 2, w - 3 * d - g / 2, w - 3 * d - g / 2);
            c.drawOval(r, q);
            q.setColor(col);
            q.setStrokeCap(Paint.Cap.ROUND);
            if (av > 0) c.drawArc(r, -90, 360 * Math.min(1, av), false, q); else c.drawOval(r, q);
            q.setStyle(Paint.Style.FILL);
            q.setTypeface(letra);
            q.setTextAlign(Paint.Align.CENTER);
            q.setColor(Color.parseColor("#28233f"));
            escribe(c, num, k, k + 5 * d, 27 * d, w * .62f);
            escribe(c, txt, k, k + 19 * d, 12 * d, w * .60f);
        }
        private void escribe(Canvas c, String t, float x, float y, float tam, float max) { q.setTextSize(tam); float m = q.measureText(t); if (m > max) q.setTextSize(tam * max / m); c.drawText(t, x, y, q); }
    }
}
