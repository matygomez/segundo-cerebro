package ar.matygomez.segundocerebro;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

// Actualiza el widget sin abrir la app y sin cargar la app web (APK 9): habla directo con el servidor
// (Firebase, el mismo que usa la app) en un hilo aparte. Trae las tareas, arma la lista del widget
// igual que la web ('tareas-android') y sube lo que llegó por notificaciones, sin ordenar: lo ordena
// con Gemini el primer equipo con la app abierta (la PC, o el celular al abrirla).
// La sesión (usuario y llave para renovar el permiso) la pasa la web al abrir la app (guardarSesion).
public class SincronizarFondo extends JobService {

    private static final int CADA_RATO = 41;      // id del trabajo que se repite
    private static final int AHORA = 42;          // id del pedido del botón ↻ o de una notificación
    static final String ULTIMA = "fondo-ultima";  // { cuando, ok, paso } para Configuración
    static final String SESION = "fb-sesion";     // { uid, refresh, apiKey, proyecto }
    private static final String CACHE = "fondo-cache";   // tareas, áreas y carpetas del servidor (solo lo que sirve)
    private static final String MARCA = "fondo-marca";   // hasta cuándo ya se trajo (ms del servidor)
    private static final long MARGEN = 2 * 60_000L;      // igual que la web: se pide un poco de más por los relojes

    // ── Cuándo corre ──
    static final String CADA = "widget-cada-min";

    static int cada(Context ctx) { return Avisos.prefs(ctx).getInt(CADA, 30); }

    static void elegirCada(Context ctx, int minutos) {
        Avisos.prefs(ctx).edit().putInt(CADA, minutos <= 0 ? 0 : Math.max(15, minutos)).apply();
        programar(ctx, true);
    }

    static void programar(Context ctx) { programar(ctx, false); }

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

    // ↻ o una notificación: "urgente" (expedited, Android 12+) para que Android no lo deje para más tarde;
    // si no se puede (sin cupo), como pedido común.
    static void ahora(Context ctx) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null) return;
        if (android.os.Build.VERSION.SDK_INT >= 31) {
            try {
                int r = js.schedule(new JobInfo.Builder(AHORA, new ComponentName(ctx, SincronizarFondo.class))
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setExpedited(true)
                        .build());
                if (r == JobScheduler.RESULT_SUCCESS) return;
            } catch (Exception e) { /* sigue abajo */ }
        }
        js.schedule(new JobInfo.Builder(AHORA, new ComponentName(ctx, SincronizarFondo.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setOverrideDeadline(0)
                .build());
    }

    // El widget se cansó de esperar: que Configuración › Última actualización lo diga.
    static void anotarCorte(Context ctx) {
        try {
            Avisos.prefs(ctx).edit().putString(ULTIMA, new JSONObject().put("cuando", System.currentTimeMillis()).put("ok", false)
                    .put("paso", "no terminó en 3 minutos (Android frenó la actualización o se cortó la conexión)").toString()).apply();
        } catch (JSONException e) { /* nada */ }
    }

    static void guardarSesion(Context ctx, String json) {
        Avisos.prefs(ctx).edit().putString(SESION, json).apply();
    }

    // ── El trabajo ──
    private volatile Thread hilo;
    private String paso = "";

    @Override
    public boolean onStartJob(JobParameters p) {
        if (hilo != null) return false;
        hilo = new Thread(() -> {
            boolean ok = false;
            try { vuelta(getApplicationContext()); ok = true; }
            catch (Throwable e) { paso = paso + " (" + e + ")"; }   // también errores graves (memoria): que nunca quede girando
            terminar(ok);
            hilo = null;
            jobFinished(p, false);
        }, "cerebro-fondo");
        hilo.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        Thread h = hilo;
        if (h != null) h.interrupt();
        return true;   // Android lo reintenta
    }

    private void terminar(boolean ok) {
        try {
            // Terminó de verdad: la ruedita para. Si falló, ↻ queda en rojo (no se hace como que actualizó).
            Avisos.prefs(this).edit()
                    .putString(ULTIMA, new JSONObject().put("cuando", System.currentTimeMillis()).put("ok", ok).put("paso", paso).toString())
                    .remove(TareasWidget.ACTUALIZANDO).putBoolean(TareasWidget.FALLO, !ok).apply();
        } catch (JSONException e) { /* nada */ }
        TareasWidget.actualizarTodos(this);
    }

    private void vuelta(Context ctx) throws Exception {
        SharedPreferences pr = Avisos.prefs(ctx);
        paso = "sin sesión: abrí la app una vez";
        JSONObject s = new JSONObject(pr.getString(SESION, "{}"));
        String uid = s.optString("uid"), refresh = s.optString("refresh"), key = s.optString("apiKey"), proyecto = s.optString("proyecto");
        if (uid.isEmpty() || refresh.isEmpty() || key.isEmpty() || proyecto.isEmpty()) throw new Exception("falta la sesión");

        paso = "renovando el permiso";
        JSONObject tok = new JSONObject(pedir("https://securetoken.googleapis.com/v1/token?key=" + key, null,
                "grant_type=refresh_token&refresh_token=" + java.net.URLEncoder.encode(refresh, "UTF-8"), "application/x-www-form-urlencoded"));
        String token = tok.getString("id_token");
        String nuevo = tok.optString("refresh_token", refresh);
        if (!nuevo.equals(refresh)) pr.edit().putString(SESION, s.put("refresh", nuevo).toString()).apply();

        String base = "https://firestore.googleapis.com/v1/projects/" + proyecto + "/databases/(default)/documents/usuarios/" + uid;

        paso = "subiendo lo que llegó por notificaciones";
        subirNotificaciones(ctx, base, token);

        paso = "trayendo del servidor";
        traer(pr, base, token);

        paso = "mandando las tareas al widget";
        Avisos.guardarTareas(ctx, armarLista(pr).toString());
        paso = "listo";
    }

    // ── Servidor ──

    // Trae lo cambiado desde la última vez (la primera, todo lo de Tareas) y lo guarda en la caché.
    private void traer(SharedPreferences pr, String base, String token) throws Exception {
        long marca = pr.getLong(MARCA, 0);
        JSONObject q = new JSONObject();
        JSONObject from = new JSONObject().put("collectionId", "registros");
        q.put("from", new JSONArray().put(from));
        if (marca > 0) {
            q.put("where", new JSONObject().put("fieldFilter", new JSONObject()
                    .put("field", new JSONObject().put("fieldPath", "actualizado")).put("op", "GREATER_THAN")
                    .put("value", new JSONObject().put("timestampValue", rfc(marca - MARGEN)))));
        } else {
            JSONArray grupos = new JSONArray();
            for (String g : new String[]{"tareas/tareas", "tareas/areas", "tareas/proyectos"}) grupos.put(new JSONObject().put("stringValue", g));
            q.put("where", new JSONObject().put("fieldFilter", new JSONObject()
                    .put("field", new JSONObject().put("fieldPath", "grupo")).put("op", "IN")
                    .put("value", new JSONObject().put("arrayValue", new JSONObject().put("values", grupos)))));
        }
        JSONArray filas = new JSONArray(pedir(base + ":runQuery", token, new JSONObject().put("structuredQuery", q).toString(), "application/json"));
        JSONObject cache = new JSONObject(pr.getString(CACHE, "{}"));
        long nuevaMarca = marca;
        for (int i = 0; i < filas.length(); i++) {
            JSONObject doc = filas.getJSONObject(i).optJSONObject("document");
            if (doc == null) continue;
            JSONObject f = doc.getJSONObject("fields");
            String grupo = texto(f, "grupo");
            nuevaMarca = Math.max(nuevaMarca, ms(f.optJSONObject("actualizado")));
            if (!grupo.startsWith("tareas/") || !(grupo.equals("tareas/tareas") || grupo.equals("tareas/areas") || grupo.equals("tareas/proyectos"))) continue;
            String id = texto(f, "id");
            String clave = grupo + "/" + id;
            JSONObject datos;
            try { datos = new JSONObject(texto(f, "datos")); } catch (JSONException e) { datos = new JSONObject(); }
            boolean borrado = f.optJSONObject("borrado") != null && f.getJSONObject("borrado").optBoolean("booleanValue");
            if (borrado || datos.has("enPapelera") && !datos.isNull("enPapelera") && datos.optLong("enPapelera") > 0
                    || grupo.equals("tareas/tareas") && "hecha".equals(datos.optString("estado"))) {
                cache.remove(clave);   // ya no se muestra: no hace falta guardarla
                continue;
            }
            cache.put(clave, recortar(grupo, id, datos));
        }
        pr.edit().putString(CACHE, cache.toString()).putLong(MARCA, nuevaMarca).apply();
    }

    // Solo los campos que usa el widget (la caché queda chica).
    private static JSONObject recortar(String grupo, String id, JSONObject d) throws JSONException {
        JSONObject r = new JSONObject().put("id", id);
        String[] campos = grupo.equals("tareas/tareas")
                ? new String[]{"titulo", "areaId", "proyectoId", "fecha", "hora", "recordatorio", "para", "inicio", "aviso", "creado"}
                : grupo.equals("tareas/areas") ? new String[]{"nombre", "archivada", "orden"} : new String[]{"nombre", "ocultoHasta", "orden"};
        for (String c : campos) if (d.has(c) && !d.isNull(c)) r.put(c, d.get(c));
        return r;
    }

    // Lo mismo que arma la web en 'tareas-android' (no hechas, sin avisos, sin las de Paula, sin programadas
    // ni carpetas ocultas), para que el widget se vea igual venga de donde venga.
    private static JSONObject armarLista(SharedPreferences pr) throws JSONException {
        JSONObject cache = new JSONObject(pr.getString(CACHE, "{}"));
        Map<String, JSONObject> areas = new HashMap<>(), proyectos = new HashMap<>();
        List<JSONObject> tareas = new ArrayList<>(), listaAreas = new ArrayList<>();
        for (Iterator<String> it = cache.keys(); it.hasNext(); ) {
            String k = it.next();
            JSONObject x = cache.getJSONObject(k);
            if (k.startsWith("tareas/areas/")) { areas.put(x.optString("id"), x); if (!x.optBoolean("archivada")) listaAreas.add(x); }
            else if (k.startsWith("tareas/proyectos/")) proyectos.put(x.optString("id"), x);
            else tareas.add(x);
        }
        String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        long ahora = System.currentTimeMillis();
        Collections.sort(listaAreas, (a, b) -> Double.compare(a.optDouble("orden", 0), b.optDouble("orden", 0)));
        JSONArray nombres = new JSONArray().put("Bandeja");
        for (JSONObject a : listaAreas) nombres.put(a.optString("nombre"));
        Collections.sort(tareas, (a, b) -> Long.compare(a.optLong("creado", 0), b.optLong("creado", 0)));
        JSONArray salida = new JSONArray();
        for (JSONObject t : tareas) {
            if (salida.length() >= 400) break;
            if (t.optBoolean("aviso") || "pareja".equals(t.optString("para"))) continue;
            String inicio = t.optString("inicio", "");
            if (!inicio.isEmpty() && inicio.compareTo(hoy) > 0) continue;   // programada
            JSONObject p = proyectos.get(t.optString("proyectoId"));
            if (p != null) { long oh = p.optLong("ocultoHasta", 0); if (oh == -1 || oh > ahora) continue; }
            JSONObject a = areas.get(t.optString("areaId"));
            salida.put(new JSONObject().put("id", t.optString("id")).put("titulo", t.optString("titulo"))
                    .put("area", a == null ? "Bandeja" : a.optString("nombre")).put("proyecto", p == null ? "" : p.optString("nombre"))
                    .put("fecha", t.optString("fecha", "")).put("hora", t.optString("hora", "")).put("recordatorio", t.optString("recordatorio", ""))
                    .put("aviso", momentoAviso(t)));
        }
        return new JSONObject().put("areas", nombres).put("tareas", salida);
    }

    // Igual que la web: el recordatorio o la fecha+hora, en la hora del teléfono.
    private static long momentoAviso(JSONObject t) {
        String txt = t.optString("recordatorio", "");
        if (txt.isEmpty() && !t.optString("fecha").isEmpty() && !t.optString("hora").isEmpty()) txt = t.optString("fecha") + "T" + t.optString("hora");
        if (txt.isEmpty()) return 0;
        try { return new SimpleDateFormat(txt.length() > 16 ? "yyyy-MM-dd'T'HH:mm:ss" : "yyyy-MM-dd'T'HH:mm", Locale.US).parse(txt).getTime(); }
        catch (Exception e) { return 0; }
    }

    // Lo que llegó por notificaciones se sube como "sin ordenar" a la Bandeja (la web lo ordena con Gemini).
    private void subirNotificaciones(Context ctx, String base, String token) throws Exception {
        JSONArray cola = new JSONArray(NotificacionesEscucha.tomar(ctx));
        if (cola.length() == 0) return;
        JSONArray writes = new JSONArray();
        String doc = base.substring(base.indexOf("projects/")) + "/registros/";
        for (int i = 0; i < cola.length(); i++) {
            JSONObject n = cola.getJSONObject(i);
            long cuando = n.optLong("cuando", System.currentTimeMillis());
            String id = "n" + Long.toString(cuando, 36) + i;
            String texto = n.optString("app") + ": " + n.optString("texto");
            JSONObject datos = new JSONObject().put("tipo", "crudo").put("titulo", texto.length() > 80 ? texto.substring(0, 80) : texto)
                    .put("texto", texto).put("grupo", "n" + cuando).put("estado", "sin-ordenar").put("cuando", cuando)
                    .put("origen", "notificacion").put("app", n.optString("app")).put("mensaje", n.optString("texto"))
                    .put("modo", n.optString("modo", "confirmar")).put("cuenta", n.optString("cuenta", ""));
            JSONObject campos = new JSONObject()
                    .put("grupo", sv("bandeja/entradas")).put("modulo", sv("bandeja")).put("coleccion", sv("entradas")).put("id", sv(id))
                    .put("datos", sv(datos.toString())).put("creado", iv(cuando)).put("modificado", iv(cuando))
                    .put("borrado", new JSONObject().put("booleanValue", false)).put("dispositivo", sv("android-fondo"));
            writes.put(new JSONObject()
                    .put("update", new JSONObject().put("name", doc + "bandeja~entradas~" + id).put("fields", campos))
                    .put("updateTransforms", new JSONArray().put(new JSONObject().put("fieldPath", "actualizado").put("setToServerValue", "REQUEST_TIME"))));
        }
        try {
            pedir(base.substring(0, base.indexOf("/documents/") + 10) + ":commit", token, new JSONObject().put("writes", writes).toString(), "application/json");
        } catch (Exception e) {
            // No se pudo subir: vuelven a la cola para la próxima vuelta (o para la app al abrirse).
            NotificacionesEscucha.devolver(ctx, cola);
            throw e;
        }
    }

    // ── Ayudas ──
    private static JSONObject sv(String s) throws JSONException { return new JSONObject().put("stringValue", s); }
    private static JSONObject iv(long n) throws JSONException { return new JSONObject().put("integerValue", String.valueOf(n)); }
    private static String texto(JSONObject f, String k) { JSONObject v = f.optJSONObject(k); return v == null ? "" : v.optString("stringValue", ""); }

    private static long ms(JSONObject v) {
        if (v == null) return 0;
        String t = v.optString("timestampValue", "");
        if (t.isEmpty()) return 0;
        try {
            // 2026-12-30T14:00:00.123456Z → se recorta a milisegundos.
            String s = t.replaceAll("(\\.\\d{3})\\d*", "$1").replace("Z", "");
            SimpleDateFormat f = new SimpleDateFormat(s.contains(".") ? "yyyy-MM-dd'T'HH:mm:ss.SSS" : "yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            return f.parse(s).getTime();
        } catch (Exception e) { return 0; }
    }

    private static String rfc(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(ms));
    }

    private static String pedir(String url, String token, String cuerpo, String tipo) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15_000);
        c.setReadTimeout(30_000);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", tipo);
        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
        try (OutputStream o = c.getOutputStream()) { o.write(cuerpo.getBytes(StandardCharsets.UTF_8)); }
        int cod = c.getResponseCode();
        InputStream in = cod < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        if (in != null) { byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) b.write(buf, 0, n); in.close(); }
        c.disconnect();
        String r = b.toString("UTF-8");
        if (cod >= 400) throw new Exception("servidor " + cod);
        return r;
    }
}
