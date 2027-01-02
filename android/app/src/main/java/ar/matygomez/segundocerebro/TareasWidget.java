package ar.matygomez.segundocerebro;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

// Widget de tareas, como el de Todoist: sin fondo, agrupado por área, la fecha a la derecha.
// Arriba: la lista elegida (toca para cambiarla), actualizar y nueva tarea.
// Tocar una tarea abre una ventanita con su detalle y el botón Completar.
public class TareasWidget extends AppWidgetProvider {

    // ↻: actualiza sin abrir la app (SincronizarFondo). Mientras tanto gira una ruedita en su lugar.
    static final String ACCION_ACTUALIZAR = "ar.matygomez.segundocerebro.ACTUALIZAR_WIDGET";
    static final String ACTUALIZANDO = "widget-girando-desde";   // cuándo se tocó ↻ (ms); se borra recién al terminar
    static final String FALLO = "widget-fallo";                  // la última vuelta no terminó: ↻ en rojo

    static final String REVISAR = "ar.matygomez.segundocerebro.REVISAR_WIDGET";   // pasó el tope: dejar de girar
    static final long TOPE = 3 * 60_000L;   // si en 3 min no terminó, algo se cortó (Android frenó el trabajo o se cerró la app)

    static long desde(Context ctx) { return Avisos.prefs(ctx).getLong(ACTUALIZANDO, 0); }

    // Gira solo mientras no pasó el tope: así nunca queda dando vueltas para siempre.
    static boolean girando(Context ctx) {
        long d = desde(ctx);
        return d > 0 && System.currentTimeMillis() - d < TOPE;
    }

    // Pasó el tope sin terminar: cuenta como fallo (↻ en rojo) y se puede volver a tocar.
    static boolean vencido(Context ctx) {
        long d = desde(ctx);
        return d > 0 && System.currentTimeMillis() - d >= TOPE;
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (ACCION_ACTUALIZAR.equals(intent.getAction())) {
            // La ruedita gira hasta que termine de verdad (o falle: entonces ↻ queda en rojo).
            Avisos.prefs(ctx).edit().putLong(ACTUALIZANDO, System.currentTimeMillis()).remove(FALLO).apply();
            actualizarTodos(ctx);
            SincronizarFondo.ahora(ctx);
            revisarDespues(ctx);
        } else if (REVISAR.equals(intent.getAction())) {
            if (vencido(ctx)) {
                Avisos.prefs(ctx).edit().remove(ACTUALIZANDO).putBoolean(FALLO, true).apply();
                SincronizarFondo.anotarCorte(ctx);
            }
            actualizarTodos(ctx);
        }
    }

    // Un despertador para repintar el widget cuando pase el tope (si terminó antes, no cambia nada).
    private static void revisarDespues(Context ctx) {
        android.app.AlarmManager am = ctx.getSystemService(android.app.AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 7001, new Intent(ctx, TareasWidget.class).setAction(REVISAR),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.set(android.app.AlarmManager.ELAPSED_REALTIME, android.os.SystemClock.elapsedRealtime() + TOPE + 5_000L, pi);
    }

    @Override
    public void onEnabled(Context ctx) {
        SincronizarFondo.programar(ctx);
    }

    // Listas: 'hoy' (hoy y vencidas), 'semana', 'todas' o 'area:<nombre>'. Modo: 'ampliado' o 'compacto'.
    static String lista(Context ctx, int id) {
        return opciones(ctx).getString("lista-" + id, "hoy");
    }

    static String modo(Context ctx, int id) {
        return opciones(ctx).getString("modo-" + id, "ampliado");
    }

    static void elegir(Context ctx, int id, String lista, String modo) {
        SharedPreferences.Editor e = opciones(ctx).edit();
        if (lista != null) e.putString("lista-" + id, lista);
        if (modo != null) e.putString("modo-" + id, modo);
        e.apply();
        actualizar(ctx, AppWidgetManager.getInstance(ctx), id);
    }

    static String nombreLista(String lista) {
        if (lista.startsWith("area:")) return lista.substring(5);
        if (lista.equals("semana")) return "Próximos 7 días";
        if (lista.equals("todas")) return "Todas";
        return "Hoy";
    }

    private static SharedPreferences opciones(Context ctx) {
        return ctx.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static void actualizarTodos(Context ctx) {
        AppWidgetManager am = AppWidgetManager.getInstance(ctx);
        for (int id : am.getAppWidgetIds(new ComponentName(ctx, TareasWidget.class))) actualizar(ctx, am, id);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager am, int[] ids) {
        SincronizarFondo.programar(ctx);
        for (int id : ids) actualizar(ctx, am, id);
    }

    @Override
    public void onDeleted(Context ctx, int[] ids) {
        SharedPreferences.Editor e = opciones(ctx).edit();
        for (int id : ids) e.remove("lista-" + id).remove("modo-" + id);
        e.apply();
    }

    static void actualizar(Context ctx, AppWidgetManager am, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_tareas);
        boolean actualizando = girando(ctx);
        v.setTextViewText(R.id.w_lista, nombreLista(lista(ctx, id)) + " ▾");
        v.setViewVisibility(R.id.w_actualizar, actualizando ? android.view.View.INVISIBLE : android.view.View.VISIBLE);
        v.setImageViewResource(R.id.w_actualizar, Avisos.prefs(ctx).getBoolean(FALLO, false) || vencido(ctx) ? R.drawable.ic_actualizar_error : R.drawable.ic_actualizar);
        v.setViewVisibility(R.id.w_girando, actualizando ? android.view.View.VISIBLE : android.view.View.GONE);

        Intent servicio = new Intent(ctx, WidgetServicio.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        servicio.setData(Uri.parse(servicio.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.w_tareas, servicio);
        v.setEmptyView(R.id.w_tareas, R.id.w_vacio);

        // Cada fila completa este pedido con la ventanita 'ver-tarea:<id>'.
        Intent abrir = new Intent(ctx, VentanaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.w_tareas, PendingIntent.getActivity(ctx, 5000 + id, abrir,
                PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));

        Intent opcionesLista = new Intent(ctx, WidgetOpciones.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_lista, PendingIntent.getActivity(ctx, 6000 + id, opcionesLista,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent refrescar = new Intent(ctx, TareasWidget.class).setAction(ACCION_ACTUALIZAR);
        PendingIntent piRefrescar = PendingIntent.getBroadcast(ctx, 7000, refrescar,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        v.setOnClickPendingIntent(R.id.w_actualizar, piRefrescar);
        v.setOnClickPendingIntent(R.id.w_girando, piRefrescar);   // tocar la ruedita vuelve a empezar
        v.setOnClickPendingIntent(R.id.w_mas, Avisos.ventanita(ctx, "tarea"));
        v.setOnClickPendingIntent(R.id.w_anotar, Avisos.ventanita(ctx, "dictar"));
        v.setOnClickPendingIntent(R.id.w_logo, Avisos.abrir(ctx, "tareas"));

        am.updateAppWidget(id, v);
        am.notifyAppWidgetViewDataChanged(id, R.id.w_tareas);
    }
}
