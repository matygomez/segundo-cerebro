// ─────────────────────────────────────────────────────────────
// Copia de seguridad diaria del texto en tu Drive.
//
// Una vez por día (la primera vez que la app sincroniza ese día,
// en cualquier equipo) guarda todo en
//   Segundo Cerebro/Copias de seguridad/copia-AAAA-MM-DD.json
// y deja las últimas 30: las más viejas van a la papelera de Drive.
//
// Desde 0.49 también se puede volver a una copia (Configuración ›
// Tu perfil › Copias de seguridad): antes de restaurar se guarda
// otra copia de cómo está todo en ese momento, por las dudas.
// ─────────────────────────────────────────────────────────────

import * as db from './db.js';
import * as drive from './drive.js';
import { CARPETA_DRIVE } from '../config.js';
import { VERSION } from '../modulos.js';
import { restaurarRegistros } from './datos.js';

const CARPETA = 'Copias de seguridad';
const GUARDAR = 30;
const NOMBRE = /^copia-\d{4}-\d{2}-\d{2}\.json$/;

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// La carpeta "Copias de seguridad" dentro de Segundo Cerebro (se crea si no está).
async function carpetaCopias() {
  const mapa = (await db.leerMeta('drive:mapa')) || { raiz: '', carpetas: {}, archivos: {} };
  if (!mapa.raiz) { mapa.raiz = await drive.carpeta(CARPETA_DRIVE); await db.escribirMeta('drive:mapa', mapa); }
  return drive.carpeta(CARPETA, mapa.raiz);
}

// Lo que se guarda: todo lo que no está borrado.
async function registrosParaCopia() {
  return (await db.todosLosRegistros()).filter(r => !r.borrado)
    .map(r => ({ grupo: r.grupo, id: r.id, datos: r.datos, creado: r.creado, modificado: r.modificado }));
}

// Fecha (AAAA-MM-DD) de la última copia que este equipo hizo o vio hecha; null si nunca.
export const ultimaCopia = () => db.leerMeta('copia:ultima', null);

export async function copiaDiaria() {
  const fecha = hoy();
  if ((await db.leerMeta('copia:ultima')) === fecha) return;

  const carpetaId = await carpetaCopias();
  const copias = (await drive.hijos(carpetaId)).filter(a => NOMBRE.test(a.name));
  const nombre = `copia-${fecha}.json`;

  // Si otro equipo ya la hizo hoy, no se repite.
  if (!copias.some(a => a.name === nombre)) {
    const registros = await registrosParaCopia();
    if (!registros.length) return;
    await drive.crearJSON(nombre, carpetaId, { formato: 1, fecha, version: VERSION, cantidad: registros.length, registros });
    copias.push({ name: nombre });
  }

  const viejas = copias.sort((a, b) => (a.name < b.name ? 1 : -1)).slice(GUARDAR).filter(a => a.id);
  for (const a of viejas) await drive.aPapelera(a.id);
  await db.escribirMeta('copia:ultima', fecha);
}

// ── Volver a una copia ──────────────────────────────────────

// Las copias que hay en Drive, de la más nueva a la más vieja: [{ id, fecha }].
export async function listarCopias() {
  const carpetaId = await carpetaCopias();
  return (await drive.hijos(carpetaId)).filter(a => NOMBRE.test(a.name))
    .map(a => ({ id: a.id, fecha: a.name.slice(6, 16) }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

// Baja una copia y cuenta qué trae, por módulo: { copia, total, porModulo: { tareas: 120, … } }.
export async function leerCopia(id) {
  const copia = await drive.leerJSON(id);
  if (!Array.isArray(copia?.registros)) throw new Error('Ese archivo no es una copia de la app.');
  const porModulo = {};
  for (const r of copia.registros) { const m = String(r.grupo || '').split('/')[0]; porModulo[m] = (porModulo[m] || 0) + 1; }
  return { copia, total: copia.registros.length, porModulo };
}

// Vuelve todo a como estaba en la copia. Antes guarda otra copia de cómo está ahora
// ("antes-de-restaurar-…", no se borra sola). Lo creado después de la copia queda.
export async function restaurarCopia(copia) {
  const carpetaId = await carpetaCopias();
  const d = new Date();
  const marca = `${hoy()}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  const ahora = await registrosParaCopia();
  await drive.crearJSON(`antes-de-restaurar-${marca}.json`, carpetaId, { formato: 1, fecha: hoy(), version: VERSION, cantidad: ahora.length, registros: ahora });
  return restaurarRegistros(copia.registros);
}
