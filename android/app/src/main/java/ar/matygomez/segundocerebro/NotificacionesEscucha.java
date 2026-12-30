package ar.matygomez.segundocerebro;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// Gastos e ingresos desde las notificaciones: Android le pasa a la app las notificaciones de las apps
// que elegiste (Mercado Pago, el banco…). Se guardan en una cola; la web las ordena con Gemini y
// quedan para confirmar en la lupa (o van directo a Finanzas, si elegiste eso para esa app). Solo lee las elegidas; de las demás anota el nombre de la app,
// para que puedas elegirla en Configuración (nunca el contenido).
public class NotificacionesEscucha extends NotificationListenerService {

    private static final String PREFS = "notificaciones";
    private static final String ELEGIDAS = "elegidas";   // JSON array de paquetes
    private static final String VISTAS = "vistas";       // JSON { paquete: nombre }
    private static final String COLA = "cola";           // JSON array { app, texto, cuando }
    private static final String ULTIMA = "ultima";       // para no anotar dos veces la misma
    private static final String CONFIG = "config";       // JSON { paquete: { modo: confirmar|finanzas, cuenta } }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean permiso(Context ctx) {
        return NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.getPackageName());
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;
        Notification n = sbn.getNotification();
        if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        SharedPreferences p = prefs(this);
        recordarApp(p, pkg);
        if (!elegidas(p).contains("\"" + pkg + "\"")) return;
        Bundle e = n.extras;
        String titulo = texto(e, Notification.EXTRA_TITLE);
        String cuerpo = texto(e, Notification.EXTRA_BIG_TEXT);
        if (cuerpo.isEmpty()) cuerpo = texto(e, Notification.EXTRA_TEXT);
        String todo = (titulo + " " + cuerpo).trim();
        if (todo.isEmpty() || !todo.matches("(?s).*\\d.*")) return;   // sin números no hay plata
        String huella = pkg + "|" + todo;
        if (huella.equals(p.getString(ULTIMA, ""))) return;
        try {
            JSONArray cola = new JSONArray(p.getString(COLA, "[]"));
            JSONObject cfg = new JSONObject(p.getString(CONFIG, "{}")).optJSONObject(pkg);
            cola.put(new JSONObject().put("app", nombre(pkg)).put("texto", todo).put("cuando", System.currentTimeMillis())
                    .put("modo", cfg == null ? "confirmar" : cfg.optString("modo", "confirmar"))
                    .put("cuenta", cfg == null ? "" : cfg.optString("cuenta", "")));
            p.edit().putString(COLA, cola.toString()).putString(ULTIMA, huella).apply();
        } catch (JSONException ex) { return; }
        SincronizarFondo.ahora(this);   // se ordena enseguida y aparece en la lupa
    }

    private static String texto(Bundle e, String clave) {
        CharSequence c = e == null ? null : e.getCharSequence(clave);
        return c == null ? "" : c.toString();
    }

    private String nombre(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (PackageManager.NameNotFoundException ex) { return pkg; }
    }

    private void recordarApp(SharedPreferences p, String pkg) {
        try {
            JSONObject vistas = new JSONObject(p.getString(VISTAS, "{}"));
            if (vistas.has(pkg)) return;
            vistas.put(pkg, nombre(pkg));
            p.edit().putString(VISTAS, vistas.toString()).apply();
        } catch (JSONException ex) { /* nada */ }
    }

    private static String elegidas(SharedPreferences p) {
        return p.getString(ELEGIDAS, "[]");
    }

    // ── Para la web (Configuración › App de Android) ──

    // { permiso, apps: [{ paquete, nombre, elegida }] }
    static String estado(Context ctx) {
        SharedPreferences p = prefs(ctx);
        JSONObject o = new JSONObject();
        try {
            o.put("permiso", permiso(ctx));
            JSONObject vistas = new JSONObject(p.getString(VISTAS, "{}"));
            JSONObject config = new JSONObject(p.getString(CONFIG, "{}"));
            String elegidas = elegidas(p);
            JSONArray apps = new JSONArray();
            for (java.util.Iterator<String> it = vistas.keys(); it.hasNext(); ) {
                String pkg = it.next();
                apps.put(new JSONObject().put("paquete", pkg).put("nombre", vistas.optString(pkg, pkg))
                        .put("elegida", elegidas.contains("\"" + pkg + "\""))
                        .put("modo", config.optJSONObject(pkg) == null ? "confirmar" : config.optJSONObject(pkg).optString("modo", "confirmar"))
                        .put("cuenta", config.optJSONObject(pkg) == null ? "" : config.optJSONObject(pkg).optString("cuenta", "")));
            }
            o.put("apps", apps);
        } catch (JSONException ex) { /* nada */ }
        return o.toString();
    }

    static void elegir(Context ctx, String pkg, boolean si) {
        SharedPreferences p = prefs(ctx);
        try {
            JSONArray viejas = new JSONArray(elegidas(p)), nuevas = new JSONArray();
            for (int i = 0; i < viejas.length(); i++) if (!pkg.equals(viejas.optString(i))) nuevas.put(viejas.optString(i));
            if (si) nuevas.put(pkg);
            p.edit().putString(ELEGIDAS, nuevas.toString()).apply();
        } catch (JSONException ex) { /* nada */ }
    }

    // Adónde va lo de esa app: "confirmar" (la lupa) o "finanzas" (directo, a esa cuenta).
    static void configurar(Context ctx, String pkg, String modo, String cuenta) {
        SharedPreferences p = prefs(ctx);
        try {
            JSONObject config = new JSONObject(p.getString(CONFIG, "{}"));
            config.put(pkg, new JSONObject().put("modo", "finanzas".equals(modo) ? "finanzas" : "confirmar").put("cuenta", cuenta == null ? "" : cuenta));
            p.edit().putString(CONFIG, config.toString()).apply();
        } catch (JSONException ex) { /* nada */ }
    }

    // No se pudieron subir: vuelven adelante de la cola.
    static synchronized void devolver(Context ctx, JSONArray items) {
        SharedPreferences p = prefs(ctx);
        try {
            JSONArray cola = new JSONArray(p.getString(COLA, "[]"));
            for (int i = 0; i < cola.length(); i++) items.put(cola.get(i));
            p.edit().putString(COLA, items.toString()).apply();
        } catch (JSONException ex) { /* nada */ }
    }

    // Devuelve la cola y la vacía (la web ya la guardó para confirmar).
    static synchronized String tomar(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String cola = p.getString(COLA, "[]");
        p.edit().putString(COLA, "[]").apply();
        return cola;
    }
}
