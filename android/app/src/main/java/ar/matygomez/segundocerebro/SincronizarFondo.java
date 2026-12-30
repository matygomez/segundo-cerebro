package ar.matygomez.segundocerebro;

import android.annotation.SuppressLint;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

// Actualiza el widget sin abrir la app: carga la app web en una ventana invisible (nadie la ve),
// la web trae lo nuevo del servidor, manda las tareas (guardarTareas) y avisa que terminó.
// Corre sola cada tanto (lo elegís en Configuración: 15, 30 o 60 min), al instante al tocar ↻ y cuando llega
// una notificación de una app elegida (gastos).
public class SincronizarFondo extends JobService {

    private static final int CADA_RATO = 41;      // id del trabajo que se repite
    private static final int AHORA = 42;          // id del pedido del botón ↻
    private static final long MAXIMO = 90_000;    // si la web no termina en 90 s, falla (↻ en rojo)
    // Cómo le fue a la última vuelta (se ve en Configuración › Este dispositivo): { cuando, ok, paso }.
    static final String ULTIMA = "fondo-ultima";

    // Cada cuántos minutos se actualiza solo (15, 30, 60; 0 = solo al tocar ↻). Android no deja menos de 15.
    static final String CADA = "widget-cada-min";

    static int cada(Context ctx) {
        return Avisos.prefs(ctx).getInt(CADA, 30);
    }

    static void elegirCada(Context ctx, int minutos) {
        Avisos.prefs(ctx).edit().putInt(CADA, minutos <= 0 ? 0 : Math.max(15, minutos)).apply();
        programar(ctx, true);
    }

    static void programar(Context ctx) {
        programar(ctx, false);
    }

    static void programar(Context ctx, boolean rehacer) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null) return;
        if (!rehacer && js.getPendingJob(CADA_RATO) != null) return;
        js.cancel(CADA_RATO);
        int min = cada(ctx);
        if (min <= 0) return;
        js.schedule(new JobInfo.Builder(CADA_RATO, new ComponentName(ctx, SincronizarFondo.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(min * 60_000L)
                .setPersisted(true)
                .build());
    }

    static void ahora(Context ctx) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null) return;
        js.schedule(new JobInfo.Builder(AHORA, new ComponentName(ctx, SincronizarFondo.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setOverrideDeadline(0)
                .build());
    }

    private WebView web;
    private JobParameters actual;
    private final Handler principal = new Handler(Looper.getMainLooper());

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    public boolean onStartJob(JobParameters p) {
        if (web != null) return false;   // ya hay una vuelta en curso
        actual = p;
        paso = "cargando la app";
        tareasListas = false;
        web = new WebView(getApplicationContext());
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " SegundoCerebroAndroid/" + BuildConfig.VERSION_CODE);
        web.addJavascriptInterface(new Puente(), "CerebroAndroid");
        web.loadUrl(BaseWeb.INICIO);
        principal.postDelayed(() -> terminar(false), MAXIMO);
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        limpiar();
        return true;   // Android lo vuelve a intentar más tarde
    }

    private String paso = "cargando la app";
    private boolean tareasListas = false;   // ya llegaron las tareas nuevas al widget

    private void terminar(boolean ok) {
        if (actual == null) return;
        JobParameters p = actual;
        limpiar();
        try {
            // Terminó de verdad: la ruedita para. Si falló, ↻ queda en rojo (no se hace como que actualizó).
            Avisos.prefs(this).edit()
                    .putString(ULTIMA, new org.json.JSONObject().put("cuando", System.currentTimeMillis()).put("ok", ok).put("paso", paso).toString())
                    .remove(TareasWidget.ACTUALIZANDO).putBoolean(TareasWidget.FALLO, !ok && !tareasListas).apply();
        } catch (org.json.JSONException e) { /* nada */ }
        TareasWidget.actualizarTodos(this);
        jobFinished(p, !ok);
    }

    private void limpiar() {
        principal.removeCallbacksAndMessages(null);
        actual = null;
        if (web != null) { web.destroy(); web = null; }
    }

    // Lo poquito que la web necesita en segundo plano (el resto del puente no existe acá y la web lo saltea).
    private class Puente {
        @JavascriptInterface public int version() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public String ventana() { return "fondo"; }
        // Con las tareas ya llegó lo que muestra el widget: la ruedita para acá (lo que sigue, ordenar lo anotado, no se espera).
        // Llegaron las tareas nuevas (ya trajo lo del servidor): el widget está al día y la ruedita para.
        // Lo que sigue (ordenar lo anotado) no se espera.
        @JavascriptInterface public void guardarTareas(String json) {
            tareasListas = paso.startsWith("mandando");
            if (tareasListas) Avisos.prefs(getApplicationContext()).edit().remove(TareasWidget.ACTUALIZANDO).remove(TareasWidget.FALLO).apply();
            Avisos.guardarTareas(getApplicationContext(), json);
        }
        @JavascriptInterface public String tomarNotificaciones() { return NotificacionesEscucha.tomar(getApplicationContext()); }
        // La web cuenta por dónde va (si se corta, en Configuración se ve dónde quedó).
        @JavascriptInterface public void paso(String que) { paso = que == null ? "" : que; }
        @JavascriptInterface public void cerrarVentana(boolean ok) { principal.post(() -> terminar(ok)); }
    }
}
