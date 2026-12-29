// ─────────────────────────────────────────────────────────────
// Servidor del texto (Firebase): tu usuario y contraseña, y el
// lugar donde viven tareas, finanzas, notas y todo lo demás.
//
// La app sigue leyendo y escribiendo en el dispositivo (así anda
// sin internet); esto lleva los cambios al servidor y trae los de
// tus otros equipos. Los archivos (fotos, PDF) siguen en Drive.
//
// En el servidor: usuarios/<tu id>/registros/<modulo~coleccion~id>
// con los mismos campos que en el dispositivo. "datos" va como
// texto JSON, así cualquier forma de dato entra sin sorpresas.
// ─────────────────────────────────────────────────────────────

import { FIREBASE } from './firebase-config.js';
import * as db from './db.js';
import { emitir } from './eventos.js';
import { aviso } from './ui.js';
import { aplicarServidor, quitarPendientesServidor, marcarFaltantesServidor, pendientesServidor } from './datos.js';

const BASE = '../vendor/firebase/';
// Margen al pedir "lo cambiado desde la última vez": el servidor pone la hora
// al guardar y algún cambio puede aparecer un poco tarde. Repetir es inofensivo.
const MARGEN = 2 * 60_000;
// Firestore acepta hasta 500 cambios por envío y ~1 MB por registro.
const POR_ENVIO = 300;
const BYTES_POR_ENVIO = 4_000_000;
const MAX_REGISTRO = 900_000;

let carga = null;
let usuarioActual = null;

// El código de Firebase pesa: se carga recién cuando hace falta, después de abrir la app.
function cargar() {
  carga ??= (async () => {
    const [app, auth, fs] = await Promise.all([
      import(`${BASE}firebase-app.js`), import(`${BASE}firebase-auth.js`), import(`${BASE}firebase-firestore.js`)]);
    const a = app.initializeApp(FIREBASE);
    // Sin la ventanita de Google (no la usamos): la sesión queda guardada en este equipo.
    const au = auth.initializeAuth(a, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] });
    au.languageCode = 'es';   // los mails de Firebase (cambiar contraseña) llegan en castellano
    const base = fs.getFirestore(a);
    au.onAuthStateChanged((u) => {
      const antes = usuarioActual?.uid;
      usuarioActual = u;
      if (antes && antes !== u?.uid) dejarDeEscuchar();
      emitir('servidor', u ? 'adentro' : 'afuera');
    });
    return { auth, fs, au, base };
  })().catch((e) => { carga = null; throw e; });
  return carga;
}

// Tu usuario si ya entraste en este equipo (null si no).
export async function usuario() {
  const { au } = await cargar();
  await au.authStateReady();
  usuarioActual = au.currentUser;
  return usuarioActual;
}

// Sin esperar: el mail con el que entraste, si ya se sabe.
export const mailActual = () => usuarioActual?.email || '';
export const nombreActual = () => usuarioActual?.displayName || '';

// Tu nombre para mostrar (perfil). Queda guardado en el servidor, igual en todos tus equipos.
export async function cambiarNombre(nombre) {
  const { auth, au } = await cargar();
  if (!au.currentUser) throw new Error('Primero entrá con tu usuario.');
  await auth.updateProfile(au.currentUser, { displayName: String(nombre).trim() });
  usuarioActual = au.currentUser;
  emitir('servidor', 'adentro');
}

// Firebase te manda un mail con un link para elegir una contraseña nueva.
export async function recuperarClave(mail) {
  const { auth, au } = await cargar();
  await auth.sendPasswordResetEmail(au, String(mail || mailActual()).trim());
}

export async function entrar(mail, clave) {
  const { auth, au } = await cargar();
  await auth.signInWithEmailAndPassword(au, String(mail).trim(), clave);
}

export async function salir() {
  const { auth, au } = await cargar();
  dejarDeEscuchar();
  await auth.signOut(au);
}

// Los errores de Firebase, en criollo.
export function mensajeError(e) {
  const codigo = String(e?.code || '');
  return ({
    'auth/invalid-credential': 'Mail o contraseña incorrectos.',
    'auth/wrong-password': 'Mail o contraseña incorrectos.',
    'auth/user-not-found': 'Mail o contraseña incorrectos.',
    'auth/invalid-email': 'Ese mail no es válido.',
    'auth/missing-password': 'Falta la contraseña.',
    'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
    'auth/network-request-failed': 'No hay conexión con el servidor. Revisá internet.',
    'auth/missing-email': 'Escribí tu mail.',
    'auth/user-disabled': 'Ese usuario está desactivado en Firebase.',
    'permission-denied': 'El servidor no dejó guardar: revisá las reglas de Firestore.',
    unavailable: 'El servidor no responde. Se reintenta solo.',
  })[codigo] || (codigo ? `Error del servidor (${codigo}).` : (e?.message || 'Error desconocido'));
}

// ── Ida y vuelta de datos ───────────────────────────────────

const idDoc = (r) => `${r.modulo}~${r.coleccion}~${r.id}`;

function aDoc(r, fs) {
  return {
    grupo: r.grupo, modulo: r.modulo, coleccion: r.coleccion, id: r.id,
    datos: JSON.stringify(r.datos ?? {}), creado: r.creado, modificado: r.modificado,
    borrado: !!r.borrado, dispositivo: r.dispositivo || '',
    actualizado: fs.serverTimestamp(),
  };
}

function deDoc(d) {
  const x = d.data();
  let datos = {};
  try { datos = JSON.parse(x.datos || '{}'); } catch { /* registro dañado: queda vacío */ }
  return {
    grupo: x.grupo, id: x.id, datos, creado: x.creado, modificado: x.modificado,
    borrado: !!x.borrado, dispositivo: x.dispositivo || '',
    hora: x.actualizado?.toMillis?.() || 0,
  };
}

function coleccionDe(fb, uid) {
  return fb.fs.collection(fb.base, 'usuarios', uid, 'registros');
}

function consultaDesde(fb, uid, desde) {
  const col = coleccionDe(fb, uid);
  return desde ? fb.fs.query(col, fb.fs.where('actualizado', '>', fb.fs.Timestamp.fromMillis(desde - MARGEN))) : col;
}

async function moverMarca(uid, remotos) {
  const clave = `servidor:marca:${uid}`;
  const marca = await db.leerMeta(clave, 0);
  const nueva = remotos.reduce((m, r) => Math.max(m, r.hora), marca);
  if (nueva > marca) await db.escribirMeta(clave, nueva);
}

// Una vuelta completa: trae lo nuevo del servidor y sube lo pendiente de acá.
export async function pasada() {
  const fb = await cargar();
  const u = await usuario();
  if (!u) throw Object.assign(new Error('Falta entrar con tu usuario'), { code: 'sin-usuario' });

  // 1. Traer (la primera vez, todo; después, solo lo cambiado)
  const marca = await db.leerMeta(`servidor:marca:${u.uid}`, 0);
  const remotos = (await fb.fs.getDocs(consultaDesde(fb, u.uid, marca))).docs.map(deDoc);
  await aplicarServidor(remotos);
  if (!marca) await marcarFaltantesServidor(new Set(remotos.map(r => `${r.grupo}/${r.id}`)));
  await moverMarca(u.uid, remotos);

  // 2. Subir
  await subir(fb, u.uid);
}

// Registros que no entran en el servidor (se avisa una sola vez por registro).
const avisados = new Set();

async function subir(fb, uid) {
  const pendientes = await pendientesServidor();
  for (let i = 0; i < pendientes.length; i += POR_ENVIO) {
    const claves = pendientes.slice(i, i + POR_ENVIO);
    const registros = await db.leerRegistros(claves);
    const subidos = [];
    let lote = fb.fs.writeBatch(fb.base), enLote = 0, bytes = 0;
    for (const [k, r] of registros.entries()) {
      if (!r) { subidos.push({ clave: claves[k], modificado: null }); continue; }
      const doc = aDoc(r, fb.fs);
      if (doc.datos.length > MAX_REGISTRO) {
        // Demasiado grande para el servidor: queda en este equipo y en la copia de Drive.
        // No se da por subido: sigue contando como "sin subir" hasta que se achique.
        if (!avisados.has(r.clave)) {
          avisados.add(r.clave);
          const nombre = r.datos?.titulo || r.datos?.nombre || 'Un registro';
          aviso(`"${nombre}" es demasiado grande para guardarse en el servidor. Quedó en este equipo y en la copia de Drive: achicalo (por ejemplo, partiendo la nota en dos) para que llegue a tus otros equipos.`, { duracion: 0, accion: 'Entendido' });
        }
        continue;
      }
      subidos.push({ clave: r.clave, modificado: r.modificado });
      // Cada envío tiene un tope de tamaño: si este no entra, se manda lo juntado y se sigue.
      if (enLote && bytes + doc.datos.length > BYTES_POR_ENVIO) {
        await lote.commit();
        lote = fb.fs.writeBatch(fb.base); enLote = 0; bytes = 0;
      }
      lote.set(fb.fs.doc(coleccionDe(fb, uid), idDoc(r)), doc);
      enLote++; bytes += doc.datos.length + 500;
    }
    if (enLote) await lote.commit();
    await quitarPendientesServidor(subidos);
  }
}

// ── Cambios al instante desde tus otros equipos ─────────────

let quitarEscucha = null;

export async function escucharCambios() {
  if (quitarEscucha) return;
  const fb = await cargar();
  const u = await usuario();
  if (!u || quitarEscucha) return;
  const marca = await db.leerMeta(`servidor:marca:${u.uid}`, 0);
  quitarEscucha = fb.fs.onSnapshot(consultaDesde(fb, u.uid, marca || Date.now()), async (foto) => {
    const remotos = foto.docChanges()
      .filter(c => c.type !== 'removed' && !c.doc.metadata.hasPendingWrites)
      .map(c => deDoc(c.doc));
    if (!remotos.length) return;
    await aplicarServidor(remotos);
    await moverMarca(u.uid, remotos);
  }, (e) => {
    // Si se corta, la próxima sincronización la vuelve a abrir.
    console.warn('Escucha del servidor cortada:', e);
    quitarEscucha = null;
  });
}

function dejarDeEscuchar() {
  quitarEscucha?.();
  quitarEscucha = null;
}
