// ─────────────────────────────────────────────────────────────
// Archivos (adjuntos). Servicio del núcleo que puede usar
// cualquier módulo con ctx.archivos.
//
// subir(archivo)  → lo guarda en Drive, en
//                   Segundo Cerebro/<modulo>/adjuntos.
//                   Sin internet o sin sesión, queda en espera en
//                   el dispositivo y se sube en la próxima
//                   sincronización. Devuelve:
//                   { driveId, nombre, tipo, url }  si ya se subió
//                   { pendiente, nombre, tipo }     si quedó en espera
// elegirDeDrive() → abre el selector de Google y devuelve los
//                   archivos elegidos (mismo formato).
// resolver(id)    → para un archivo que estaba en espera, devuelve
//                   sus datos de Drive si ya se subió.
//
// Cuando un archivo en espera se sube, el núcleo avisa al módulo
// llamando a su función archivoSubido(info, ctx).
// ─────────────────────────────────────────────────────────────

import * as db from './db.js';
import * as drive from './drive.js';
import { nuevoId } from './datos.js';
import { emitir } from './eventos.js';
import { asegurarOrden, carpetaDeArchivos } from './reordenar.js';
import { CARPETA_DRIVE, GOOGLE_API_KEY, GOOGLE_APP_ID } from '../config.js';

const deDrive = (r) => ({ driveId: r.id, nombre: r.name, tipo: r.mimeType || '', url: r.webViewLink || `https://drive.google.com/file/d/${r.id}/view` });

// Los archivos que subís van a "Segundo Cerebro/Archivos de <módulo>"
// (Bitácora: "Archivos para revisar"). Antes de la primera subida se
// ordena Drive (reordenar.js), para no crear la carpeta dos veces.
async function carpetaAdjuntos(modulo) {
  await asegurarOrden();
  const mapa = (await db.leerMeta('drive:mapa')) || { raiz: '', carpetas: {}, archivos: {} };
  if (!mapa.raiz) mapa.raiz = await drive.carpeta(CARPETA_DRIVE);
  const clave = `archivos:${modulo}`;
  if (!mapa.carpetas[clave]) mapa.carpetas[clave] = await drive.carpeta(carpetaDeArchivos(modulo), mapa.raiz);
  await db.escribirMeta('drive:mapa', mapa);
  return mapa.carpetas[clave];
}

// ── Imágenes: se bajan una vez y quedan guardadas en el dispositivo ──
const CACHE_IMG = 'sc-imagenes';
const claveImg = (id) => new URL(`./__imagenes/${encodeURIComponent(id)}`, location.href).href;
export const esImagen = (a) => /^image\//.test(a?.tipo || '') || /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(a?.nombre || '');
async function guardarImagen(id, blob) {
  try { if (blob && /^image\//.test(blob.type || '')) await (await caches.open(CACHE_IMG)).put(claveImg(id), new Response(blob)); } catch { /* sin caché */ }
}
// Devuelve una dirección para mostrar la imagen, o null si no se puede (sin conexión y sin copia).
export async function urlImagen(adj) {
  if (!adj) return null;
  if (adj.pendiente) {
    const local = (await db.listarArchivos()).find(f => f.id === adj.pendiente);
    if (local) return URL.createObjectURL(local.blob);
    adj = await resolver(adj.pendiente);
    if (!adj) return null;
  }
  if (!adj.driveId) return null;
  try {
    const guardada = await (await caches.open(CACHE_IMG)).match(claveImg(adj.driveId));
    if (guardada) return URL.createObjectURL(await guardada.blob());
  } catch { /* sin caché */ }
  if (!drive.conectado() || !navigator.onLine) return null;
  const blob = await drive.descargar(adj.driveId);
  guardarImagen(adj.driveId, blob);
  return URL.createObjectURL(blob);
}

// Miniatura de Google para mostrar en una grilla. No se guarda nada en el
// dispositivo: se pide cada vez (solo se recuerda la dirección un rato, en memoria).
// Devuelve una dirección, o null sin conexión o si Google todavía no la armó.
const miniaturas = new Map();   // driveId → { url, hora }
export async function urlMiniatura(adj) {
  if (adj?.pendiente) adj = await resolver(adj.pendiente);
  const id = adj?.driveId;
  if (!id || !drive.conectado() || !navigator.onLine) return null;
  const ya = miniaturas.get(id);
  if (ya && Date.now() - ya.hora < 30 * 60000) return ya.url;
  try {
    const url = await drive.miniatura(id);
    if (url) miniaturas.set(id, { url, hora: Date.now() });   // sin miniatura todavía: se vuelve a pedir la próxima
    return url || null;
  } catch { return null; }
}

export async function subir(modulo, archivo) {
  const nombre = archivo.name || `archivo-${Date.now()}`;
  if (drive.conectado() && navigator.onLine) {
    try {
      const info = deDrive(await drive.subirArchivo(nombre, await carpetaAdjuntos(modulo), archivo));
      guardarImagen(info.driveId, archivo);
      return info;
    } catch (e) {
      if (!(e instanceof drive.ErrorSesion) && navigator.onLine) throw e;
    }
  }
  const id = nuevoId();
  await db.guardarArchivo({ id, modulo, nombre, tipo: archivo.type || '', blob: archivo, creado: Date.now() });
  emitir('archivos-pendientes');
  return { pendiente: id, nombre, tipo: archivo.type || '' };
}

export async function resolver(idPendiente) {
  const subidos = await db.leerMeta('archivos:subidos', {});
  return subidos[idPendiente] || null;
}

// Baja el contenido de un archivo (en espera en el dispositivo o ya en Drive).
export async function descargar(adj) {
  if (adj?.pendiente) {
    const local = (await db.listarArchivos()).find(f => f.id === adj.pendiente);
    if (local) return local.blob;
    adj = await resolver(adj.pendiente);
  }
  if (!adj?.driveId) throw new Error('El archivo todavía no está disponible.');
  return drive.descargar(adj.driveId);
}

// Manda un archivo a la papelera (de Drive, o lo borra del dispositivo si estaba en espera).
export async function borrar(adj) {
  if (adj?.pendiente && !(await resolver(adj.pendiente))) { await db.borrarArchivo(adj.pendiente); return; }
  const id = adj?.driveId || (await resolver(adj?.pendiente))?.driveId;
  if (id) await drive.aPapelera(id);
}

export async function cantidadPendientes() {
  return (await db.listarArchivos()).length;
}

// La sincronización llama a esto cuando hay conexión.
export async function subirPendientes() {
  const lista = await db.listarArchivos();
  for (const f of lista) {
    const info = deDrive(await drive.subirArchivo(f.nombre, await carpetaAdjuntos(f.modulo), f.blob));
    await guardarImagen(info.driveId, f.blob);
    const subidos = await db.leerMeta('archivos:subidos', {});
    subidos[f.id] = info;
    await db.escribirMeta('archivos:subidos', subidos);
    await db.borrarArchivo(f.id);
    emitir('archivo-subido', { modulo: f.modulo, pendiente: f.id, archivo: info });
  }
}

// ── Selector de Google ──────────────────────────────────────

export const selectorDisponible = () => !!GOOGLE_API_KEY && !!GOOGLE_APP_ID;

function cargarPicker() {
  if (window.google?.picker) return Promise.resolve();
  return new Promise((ok, mal) => {
    const listo = () => window.gapi.load('picker', { callback: ok, onerror: () => mal(new Error('No se pudo cargar el selector de Google')) });
    if (window.gapi) return listo();
    const s = document.createElement('script');
    s.src = 'https://apis.google.com/js/api.js';
    s.onload = listo;
    s.onerror = () => mal(new Error('No se pudo cargar el selector de Google. Revisá la conexión.'));
    document.head.append(s);
  });
}

export async function elegirDeDrive() {
  if (!selectorDisponible()) throw new Error('Falta configurar la clave del selector (GOOGLE_API_KEY en js/config.js).');
  if (!drive.conectado()) throw new Error('Conectá tu cuenta de Google para elegir archivos de Drive.');
  await cargarPicker();
  const P = window.google.picker;
  return new Promise((ok) => {
    const vista = new P.DocsView(P.ViewId.DOCS).setIncludeFolders(false).setOwnedByMe(true);
    new P.PickerBuilder()
      .addView(vista)
      .addView(new P.DocsView(P.ViewId.DOCS).setOwnedByMe(false))
      .enableFeature(P.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(drive.tokenActual())
      .setDeveloperKey(GOOGLE_API_KEY)
      .setAppId(GOOGLE_APP_ID)
      .setLocale('es')
      .setCallback((r) => {
        if (r.action === P.Action.PICKED) {
          ok(r.docs.map(d => ({ driveId: d.id, nombre: d.name, tipo: d.mimeType || '', url: d.url || `https://drive.google.com/file/d/${d.id}/view` })));
        } else if (r.action === P.Action.CANCEL) {
          ok([]);
        }
      })
      .build()
      .setVisible(true);
  });
}
