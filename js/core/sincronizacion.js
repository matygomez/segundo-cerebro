// ─────────────────────────────────────────────────────────────
// Sincronización.
//
// El texto (tareas, finanzas, notas…) va y viene del servidor
// (Firebase, servidor.js). Drive queda para los archivos (fotos,
// PDF), la copia .md de la Bitácora y la copia diaria.
//
// Se dispara sola: después de un cambio, al volver internet,
// al volver a la app y cada 5 minutos con la app abierta.
//
// (Hasta 0.47 el texto también se guardaba en Drive, un .json por
// colección. Desde 0.48 eso no existe más: los equipos ya pasaron
// todo al servidor.)
// ─────────────────────────────────────────────────────────────

import * as db from './db.js';
import * as drive from './drive.js';
import { subirPendientes, cantidadPendientes } from './archivos.js';
import { espejar } from './espejo.js';
import { emitir, escuchar } from './eventos.js';
import * as servidor from './servidor.js';
import { pendientesServidor } from './datos.js';
import { copiaDiaria, ultimaCopia } from './copia.js';
import { asegurarOrden } from './reordenar.js';
import { aviso } from './ui.js';

// copia: fecha (AAAA-MM-DD) de la última copia diaria en Drive, para avisar si se cortan.
const est = { fase: 'inactivo', error: '', ultima: 0, pendientes: 0, archivos: 0, copia: null };
export const estadoSync = () => ({ ...est });

function fase(f, error = '') {
  est.fase = f; est.error = error;
  emitir('sync', estadoSync());
}

let corriendo = null;
let repetir = false;

export function sincronizar() {
  if (corriendo) { repetir = true; return corriendo; }
  corriendo = (async () => {
    try {
      do {
        repetir = false;
        await ciclo();
      } while (repetir);
    } finally {
      corriendo = null;
    }
  })();
  return corriendo;
}

async function ciclo() {
  if (!navigator.onLine) return fase('sin-internet');
  if (!(await cicloServidor())) return;
  await cicloDrive();
}

// El texto con el servidor. Devuelve false si hubo un error (Drive espera a la próxima).
async function cicloServidor() {
  let u = null;
  try { u = await servidor.usuario(); } catch (e) { console.warn(e); fase('error', 'No se pudo abrir la conexión con el servidor.'); return false; }
  // Sin entrar con tu usuario, el texto espera en este equipo; los archivos igual van a Drive.
  if (!u) { fase('entrar'); return true; }

  fase('sincronizando');
  try {
    await servidor.pasada();
    servidor.escucharCambios().catch((e) => console.warn(e));
  } catch (e) {
    console.error(e);
    fase('error', servidor.mensajeError(e));
    return false;
  }
  est.pendientes = (await pendientesServidor()).length;
  est.ultima = Date.now();
  await db.escribirMeta('ultimaSync', est.ultima);
  fase('al-dia');
  return true;
}

// Drive: archivos en espera, copia diaria del texto y copia .md de la Bitácora.
async function cicloDrive() {
  if (!drive.conectado()) return;
  try {
    if (await asegurarOrden()) aviso('Listo: ordené tus carpetas de Drive. Todo sigue en su lugar dentro de la app.', { duracion: 8000 });
    await subirPendientes();
    est.archivos = await cantidadPendientes();
    emitir('sync', estadoSync());
    await copiaDiaria();
    est.copia = await ultimaCopia();
    emitir('sync', estadoSync());
    if (await espejar()) programar(2000);   // quedó trabajo: sigue en un ratito
  } catch (e) {
    if (e instanceof drive.ErrorSesion) return;
    console.warn('Drive:', e);
  }
}

// ── Disparadores automáticos ────────────────────────────────

let demora = null;
function programar(ms = 3000) {
  clearTimeout(demora);
  demora = setTimeout(() => sincronizar(), ms);
}

export async function iniciarSincronizacion() {
  est.ultima = await db.leerMeta('ultimaSync', 0);
  est.pendientes = (await pendientesServidor()).length;
  est.archivos = await cantidadPendientes();
  est.copia = await ultimaCopia();
  escuchar('archivos-pendientes', async () => { est.archivos = await cantidadPendientes(); emitir('sync', estadoSync()); programar(500); });
  // Solo un cambio nuevo dispara una vuelta: si algo no se puede subir (muy grande),
  // no se reintenta cada 3 segundos, sino en la vuelta de cada 5 minutos.
  escuchar('pendientes-servidor', (n) => { const mas = n > est.pendientes; est.pendientes = n; emitir('sync', estadoSync()); if (mas) programar(); });
  escuchar('servidor', (s) => { if (s === 'adentro') programar(100); else emitir('sync', estadoSync()); });
  escuchar('sesion', (s) => { if (s === 'conectado') programar(100); else emitir('sync', estadoSync()); });
  window.addEventListener('online', () => programar(500));
  window.addEventListener('offline', () => fase('sin-internet'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') programar(500); });
  setInterval(() => sincronizar(), 5 * 60_000);
  programar(300);
}
