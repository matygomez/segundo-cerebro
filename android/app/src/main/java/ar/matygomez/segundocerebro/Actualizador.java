package ar.matygomez.segundocerebro;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// La app se actualiza sola (APK 11): baja la versión nueva de GitHub y se la pasa al instalador de Android.
// Así el permiso de "instalar apps" se le da una sola vez a Cerebro (no a Chrome) y no hay que ir a Descargas.
// Android igual muestra su cartel "¿Actualizar esta app?" (no se puede saltear, es a propósito).
// Va por PackageInstaller (no hace falta FileProvider ni guardar el archivo en el celular).
public class Actualizador extends BroadcastReceiver {

    static final String PENDIENTE = "actualizar-pendiente";   // url guardada mientras das el permiso

    static boolean puedeInstalar(Context ctx) {
        return Build.VERSION.SDK_INT < 26 || ctx.getPackageManager().canRequestPackageInstalls();
    }

    static void instalar(BaseWeb act, String url) {
        if (!puedeInstalar(act)) {
            // Primera vez: Android pide el permiso en su pantalla; al volver a la app sigue sola (MainActivity.onResume).
            Avisos.prefs(act).edit().putString(PENDIENTE, url).apply();
            avisar(act, "permiso", 0);
            act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
            return;
        }
        Context app = act.getApplicationContext();
        new Thread(() -> {
            PackageInstaller pi = app.getPackageManager().getPackageInstaller();
            int sesion = -1;
            try {
                avisar(act, "bajando", 0);
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);   // GitHub manda a objects.githubusercontent.com (sigue siendo https)
                c.setConnectTimeout(20_000);
                c.setReadTimeout(60_000);
                if (c.getResponseCode() >= 400) throw new Exception("GitHub " + c.getResponseCode());
                long total = c.getContentLengthLong();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(app.getPackageName());
                sesion = pi.createSession(p);
                try (PackageInstaller.Session s = pi.openSession(sesion);
                     InputStream in = c.getInputStream()) {
                    // El archivo se cierra a mano antes de confirmar (el instalador no acepta archivos abiertos).
                    OutputStream out = s.openWrite("cerebro.apk", 0, total > 0 ? total : -1);
                    byte[] buf = new byte[64 * 1024];
                    long leido = 0; int ultimo = -10, n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        leido += n;
                        int pct = total > 0 ? (int) (leido * 100 / total) : 0;
                        if (pct >= ultimo + 10) { ultimo = pct; avisar(act, "bajando", pct); }
                    }
                    s.fsync(out);
                    out.close();
                    avisar(act, "instalando", 100);
                    Intent listo = new Intent(app, Actualizador.class);
                    int banderas = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getBroadcast(app, 8100, listo, banderas).getIntentSender());
                }
                c.disconnect();
            } catch (Exception e) {
                if (sesion >= 0) try { pi.abandonSession(sesion); } catch (Exception x) { /* nada */ }
                avisar(act, "error", 0);
            }
        }, "cerebro-actualizar").start();
    }

    // Le cuenta a la web cómo va (la web muestra el aviso): permiso | bajando | instalando | error.
    private static void avisar(BaseWeb act, String estado, int pct) {
        act.js("window.__cerebroAndroid && window.__cerebroAndroid.actualizacion && window.__cerebroAndroid.actualizacion('" + estado + "'," + pct + ")");
    }

    // El instalador contesta acá: casi siempre pide que confirmes ("¿Actualizar esta app?").
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int estado = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (estado == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmar = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                    : intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirmar != null) {
                confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { ctx.startActivity(confirmar); } catch (Exception e) { Toast.makeText(ctx, "No se pudo abrir el instalador", Toast.LENGTH_LONG).show(); }
            }
        } else if (estado != PackageInstaller.STATUS_SUCCESS) {
            String msj = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            Toast.makeText(ctx, "No se instaló la actualización" + (msj != null ? ": " + msj : ""), Toast.LENGTH_LONG).show();
        }
    }
}
