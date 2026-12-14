// ─────────────────────────────────────────────────────────────
// Copia de seguridad diaria del texto en tu Drive.
//
// Una vez por día (la primera vez que la app sincroniza ese día,
// en cualquier equipo) guarda todo en
//   Segundo Cerebro/Copias de seguridad/copia-AAAA-MM-DD.json
// y deja las últimas 30: las más viejas van a la papelera de Drive.
// ─────────────────────────────────────────────────────────────

import * as db from './db.js';
import * as drive from './drive.js';
import { CARPETA_DRIVE } from '../config.js';
import { VERSION } from '../modulos.js';

const CARPETA = 'Copias de seguridad';
const GUARDAR = 30;
const NOMBRE = /^copia-\d{4}-\d{2}-\d{2}\.json$/;

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function copiaDiaria() {
  const fecha = hoy();
  if ((await db.leerMeta('copia:ultima')) === fecha) return;

  const mapa = (await db.leerMeta('drive:mapa')) || { raiz: '', carpetas: {}, archivos: {} };
  if (!mapa.raiz) { mapa.raiz = await drive.carpeta(CARPETA_DRIVE); await db.escribirMeta('drive:mapa', mapa); }
  const carpetaId = await drive.carpeta(CARPETA, mapa.raiz);
  const copias = (await drive.hijos(carpetaId)).filter(a => NOMBRE.test(a.name));
  const nombre = `copia-${fecha}.json`;

  // Si otro equipo ya la hizo hoy, no se repite.
  if (!copias.some(a => a.name === nombre)) {
    const registros = (await db.todosLosRegistros()).filter(r => !r.borrado)
      .map(r => ({ grupo: r.grupo, id: r.id, datos: r.datos, creado: r.creado, modificado: r.modificado }));
    if (!registros.length) return;
    await drive.crearJSON(nombre, carpetaId, { formato: 1, fecha, version: VERSION, cantidad: registros.length, registros });
    copias.push({ name: nombre });
  }

  const viejas = copias.sort((a, b) => (a.name < b.name ? 1 : -1)).slice(GUARDAR).filter(a => a.id);
  for (const a of viejas) await drive.aPapelera(a.id);
  await db.escribirMeta('copia:ultima', fecha);
}
