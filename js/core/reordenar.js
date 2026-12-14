// ─────────────────────────────────────────────────────────────
// Orden de la carpeta de Drive (una sola vez, desde 0.47.0).
//
// Antes:  Segundo Cerebro/Bitácora/<carpetas de la Bitácora>
//         Segundo Cerebro/<modulo>/*.json  (+ bitacora/adjuntos, tareas/adjuntos)
// Ahora:  Segundo Cerebro/<carpetas de la Bitácora>   (1 - Documentacion, Lecturas…)
//         Segundo Cerebro/Archivos para revisar        (era bitacora/adjuntos)
//         Segundo Cerebro/Archivos de tareas           (era tareas/adjuntos)
//         Segundo Cerebro/Copias de seguridad
//
// Todo se MUEVE (no se copia): cada archivo y carpeta conserva su id de
// Drive, así los links guardados en la app siguen andando. Las carpetas
// viejas de cada módulo (solo .json, que ahora viven en el servidor) van
// a la papelera de Drive, que las guarda 30 días.
// ─────────────────────────────────────────────────────────────

import * as db from './db.js';
import * as drive from './drive.js';
import { coleccion } from './datos.js';
import { CARPETA_DRIVE } from '../config.js';
import { MODULOS } from '../modulos.js';

export const CARPETA_BITACORA_VIEJA = 'Bitácora';
const NOMBRES_ARCHIVOS = { bitacora: 'Archivos para revisar', tareas: 'Archivos de tareas' };
export const carpetaDeArchivos = (modulo) => NOMBRES_ARCHIVOS[modulo] || `Archivos de ${modulo}`;
const ES_CARPETA = 'application/vnd.google-apps.folder';

let enCurso = null;

// Se llama antes de subir archivos y en cada sincronización con Drive.
// Devuelve true solo la vez que reordenó algo (para avisarte).
export function asegurarOrden() {
  enCurso ??= (async () => {
    if (await db.leerMeta('drive:ordenado')) return false;
    const cambio = await ordenar();
    await db.escribirMeta('drive:ordenado', true);
    return cambio;
  })().finally(() => { enCurso = null; });
  return enCurso;
}

async function ordenar() {
  const mapa = (await db.leerMeta('drive:mapa')) || { raiz: '', carpetas: {}, archivos: {} };
  if (!mapa.raiz) mapa.raiz = await drive.carpeta(CARPETA_DRIVE);
  const raiz = mapa.raiz;
  const enRaiz = await drive.hijos(raiz);
  const carpetaLlamada = (nombre) => enRaiz.find(x => x.mimeType === ES_CARPETA && x.name === nombre);
  const nombresEnRaiz = new Set(enRaiz.map(x => x.name));
  let cambio = false;

  // 1. Las carpetas "adjuntos" de cada módulo pasan a la raíz con su nombre nuevo.
  for (const modulo of Object.keys(NOMBRES_ARCHIVOS)) {
    const viejo = carpetaLlamada(modulo);
    if (!viejo) continue;
    const adj = (await drive.hijos(viejo.id)).find(x => x.mimeType === ES_CARPETA && x.name === 'adjuntos');
    if (!adj) continue;
    const nombre = carpetaDeArchivos(modulo);
    const yaEsta = carpetaLlamada(nombre);
    if (!yaEsta) {
      await drive.cambiarArchivo(adj.id, { nombre, padreNuevo: raiz, padreViejo: viejo.id });
      mapa.carpetas[`archivos:${modulo}`] = adj.id;
      nombresEnRaiz.add(nombre);
    } else {
      // Ya existía (raro): se pasa el contenido adentro y se avisa al espejo dónde quedó.
      for (const x of await drive.hijos(adj.id)) await drive.cambiarArchivo(x.id, { padreNuevo: yaEsta.id, padreViejo: adj.id });
      await cambiarCarpetaEnEspejo(adj.id, yaEsta.id);
      mapa.carpetas[`archivos:${modulo}`] = yaEsta.id;
    }
    cambio = true;
  }

  // 2. Lo de adentro de "Bitácora" sube un nivel. Si algo se llama igual que
  //    lo que ya está en la raíz, queda donde estaba (no se pisa nada).
  const bit = carpetaLlamada(CARPETA_BITACORA_VIEJA);
  if (bit) {
    for (const x of await drive.hijos(bit.id)) {
      if (nombresEnRaiz.has(x.name)) continue;
      await drive.cambiarArchivo(x.id, { padreNuevo: raiz, padreViejo: bit.id });
      nombresEnRaiz.add(x.name);
    }
    await cambiarCarpetaEnEspejo(bit.id, raiz);
    if (!(await drive.hijos(bit.id)).length) await drive.aPapelera(bit.id);
    cambio = true;
  }

  // 3. Carpetas viejas de los módulos: si solo tienen .json (los datos de antes), a la papelera.
  const modulos = new Set(['app', ...MODULOS.map(m => m.id)]);
  for (const c of enRaiz) {
    if (c.mimeType !== ES_CARPETA || !modulos.has(c.name)) continue;
    const dentro = await drive.hijos(c.id);
    if (dentro.every(x => x.mimeType !== ES_CARPETA && x.name.endsWith('.json'))) {
      await drive.aPapelera(c.id);
      cambio = true;
    }
    delete mapa.carpetas[c.name];
  }
  for (const k of Object.keys(mapa.carpetas)) if (k.endsWith('/adjuntos')) delete mapa.carpetas[k];
  mapa.archivos = {};
  await db.escribirMeta('drive:mapa', mapa);
  return cambio;
}

// El espejo de la Bitácora anota en qué carpeta está cada cosa: se actualiza
// para que, al mover o renombrar algo después, use la carpeta nueva.
async function cambiarCarpetaEnEspejo(vieja, nueva) {
  const col = coleccion('bitacora', 'espejo');
  for (const r of await col.listar()) {
    const cambios = {};
    if (r.padreId === vieja) cambios.padreId = nueva;
    if (r.origen === vieja) cambios.origen = nueva;
    if (Object.keys(cambios).length) await col.actualizar(r.id, cambios);
  }
}
