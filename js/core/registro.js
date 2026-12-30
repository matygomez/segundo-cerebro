// ─────────────────────────────────────────────────────────────
// Registro de módulos.
//
// Cada módulo es una carpeta en /modules con un archivo modulo.js
// que exporta un objeto así (solo "id", "nombre" y "pantalla" son
// obligatorios):
//
// export default {
//   id: 'tareas',
//   nombre: 'Tareas',
//
//   // Pantalla del módulo. Puede devolver una función de limpieza.
//   pantalla(contenedor, ctx, subruta) { ... },
//
//   // Su configuración, dentro de Configuración › <módulo> (#/ajustes/<id>): dibuja sus paneles con
//   // ctx.molde en el contenedor. Puede devolver una función de limpieza.
//   configuracion(contenedor, ctx) { ... },
//   // Sus claves de servicios (Gemini, TMDB…), en Configuración › Claves: dibuja paneles en el contenedor.
//   claves(contenedor, ctx) { ... },
//
//   // Columna de la PC y, con pestañasCel: true, pestañas en la barra de arriba del celular
//   // (contrato completo en barra-pc.js). El contenido se arma con ctx.molde (molde.js).
//   columna(ctx) { return { contexto, botones, grupos: [{ titulo, pestañas }] }; },
//
//   // Paneles del Inicio en la PC (una sola pantalla, sin columna). Cada uno va a un lugar fijo:
//   //   dia, semana, habitos, mes, bitacora, viendo (tarjetas) · aviso, clima (franja de arriba).
//   // dibujar puede devolver una función de limpieza. En "aviso", mostrar(true) le dice al Inicio que
//   // el aviso ocupa el lugar del memento mori. Clases comunes para el contenido: ip-fila, ip-tx,
//   // ip-der, ip-tag (a, r, v, z), ip-sec, ip-barra, ip-nota (estilos en modules/home/pc.css).
//   panelesPC(ctx) { return [{ lugar, titulo, enlace: { texto, href }, dibujar(contenedor, { mostrar }) {} }]; },
//
//   // Sin columna en la PC (el Inicio): la barra de módulos queda sola a la izquierda.
//   sinColumna: true,
//
//   // Botón principal de la columna si el módulo no da columna().botones (el primero).
//   botonesInicio(ctx) { return [{ id, texto, icono, alTocar() {} }]; },
//
//   // Búsqueda general: devuelve resultados para lo que escribiste.
//   buscar(texto, ctx, { coincide, fragmento }) { return [{ grupo, icono, titulo, sub, der, fecha, abrir() }]; },
//
//   // Lo que muestra la búsqueda cuando todavía no escribiste nada (ej. la Bandeja: lo que falta confirmar).
//   vacioBusqueda(contenedor, ctx, { cerrar }) { ... },
//
//   // Recibe lo que escribís en la captura rápida.
//   capturar(texto, ctx) { ... },
//
//   // Acciones que otros módulos pueden pedir por mensaje.
//   acciones: { 'crear-tarea': (datos, ctx) => { ... } },
//
//   // Aviso de que un adjunto que estaba en espera ya se subió a Drive.
//   archivoSubido({ pendiente, archivo }, ctx) { ... },
//
//   // Se llama una vez al abrir la app (aunque no entres al módulo).
//   alIniciar(ctx) { ... },
//
//   // Lo que el módulo publica para el widget (a futuro).
//   resumen(ctx) { return { ... }; },
// }
//
// Reglas: un módulo nunca importa código de otro módulo. Solo usa
// lo que recibe en "ctx". Si quiere algo de otro, lo pide con
// ctx.pedir('nombre-de-accion', datos).
// ─────────────────────────────────────────────────────────────

import { MODULOS } from '../modulos.js';
import { coleccion } from './datos.js';
import { visible } from './preferencias.js';
import { abrirFormulario } from './formularios.js';
import { aviso, confirmar, conNuevo, h, icono, pedirNombre } from './ui.js';
import { escuchar } from './eventos.js';
import * as archivos from './archivos.js';
import * as calendario from './calendario.js';
import * as drive from './drive.js';
import * as espejo from './espejo.js';
import * as compartido from './compartido.js';
import { crearEditor } from './editor-texto.js';
import { armarInicio } from './inicio.js';
import * as molde from './molde.js';
import { abrirBusqueda, barraBusqueda } from './busqueda.js';

const cargados = new Map();

// oculto: módulos que no van en el menú (se abren desde otro lado).
export const listaModulos = () => MODULOS.map(m => ({ id: m.id, nombre: m.nombre, icono: m.icono, oculto: !!m.oculto, ocultoPorDefecto: !!m.ocultoPorDefecto, fueraDeBarra: !!m.fueraDeBarra, fueraDePC: !!m.fueraDePC }));

export async function cargar(id) {
  if (cargados.has(id)) return cargados.get(id);
  const fila = MODULOS.find(m => m.id === id);
  if (!fila) return null;
  const promesa = import(new URL(fila.archivo, document.baseURI).href)
    .then(m => {
      const def = m.default;
      if (!def || def.id !== id || typeof def.pantalla !== 'function') {
        throw new Error(`El módulo "${id}" no cumple el formato (id, nombre y pantalla)`);
      }
      return def;
    });
  cargados.set(id, promesa);
  promesa.catch(() => cargados.delete(id));
  return promesa;
}

// Carga todos los módulos; si alguno falla, los demás siguen.
export async function cargarTodos() {
  const res = await Promise.allSettled(MODULOS.map(m => cargar(m.id)));
  return res.map((r, i) => {
    if (r.status === 'rejected') console.error(`No se pudo cargar "${MODULOS[i].id}"`, r.reason);
    return r.status === 'fulfilled' ? r.value : null;
  }).filter(Boolean);
}

// Contexto que recibe cada módulo: solo sus datos y servicios generales.
export function contexto(moduloId) {
  return {
    modulo: moduloId,
    datos: (nombre) => coleccion(moduloId, nombre),
    alCambiarDatos: (fn) => escuchar('datos', (e) => { if (e.modulo === moduloId) fn(e); }),
    // Solo para mirar: avisa cuando cambian los datos de otro módulo (ej. el Calendario mira Tareas).
    alCambiarDatosDe: (otro, fn) => escuchar('datos', (e) => { if (e.modulo === otro) fn(e); }),
    // ¿Está instalado este módulo?
    hayModulo: (id) => MODULOS.some(m => m.id === id),
    // Avisa cada vez que la cuenta de Google queda conectada.
    alConectarGoogle: (fn) => escuchar('sesion', (e) => { if (e === 'conectado') fn(); }),
    formulario: abrirFormulario,
    aviso,
    confirmar,
    // Desplegable con "+ Nuevo…" al final y ventanita para escribir un nombre.
    conNuevo,
    pedirNombre,
    h,
    icono,
    navegar: (ruta) => { location.hash = '#/' + ruta.replace(/^#?\/?/, ''); },
    pedir,
    existeAccion,
    capturar,
    archivos: {
      subir: (archivo) => archivos.subir(moduloId, archivo),
      elegirDeDrive: archivos.elegirDeDrive,
      resolver: archivos.resolver,
      urlImagen: archivos.urlImagen,
      urlMiniatura: archivos.urlMiniatura,
      esImagen: archivos.esImagen,
      selectorDisponible: archivos.selectorDisponible,
      descargar: archivos.descargar,
      borrar: archivos.borrar,
    },
    // Editor de texto con formato (se guarda como Markdown).
    editorTexto: (opciones) => crearEditor(opciones),
    // Copia legible en Drive (archivos de texto en carpetas reales).
    espejo: {
      definir: (raiz, lista) => espejo.definir(moduloId, raiz, lista),
      estado: () => espejo.estado(moduloId),
    },
    // Lo que llega desde "Compartir" de Android.
    compartido: { leer: compartido.leer, limpiar: compartido.limpiar },
    // Google Calendar, solo lectura.
    calendario: {
      disponible: calendario.disponible,
      configurado: calendario.configurado,
      calendarios: calendario.calendarios,
      eventos: calendario.eventos,
      conectar: drive.conectar,
      FERIADOS_AR: calendario.FERIADOS_AR,
    },
    // Molde común de las pantallas (paneles en cuadrícula en la PC, en columna en el celular).
    molde: { pantalla: molde.pantalla, panel: molde.panel, vacio: molde.vacio, detalle: molde.detalle, encajar: molde.encajar, vigilarEncaje: molde.vigilarEncaje },
    // Búsqueda en toda la app.
    busqueda: { abrir: (texto) => abrirBusqueda(texto), barra: () => barraBusqueda() },
    inicio: {
      paneles: () => juntar('panelesPC'),
      // Todo lo del Inicio ya ordenado y filtrado según Ajustes › Inicio.
      armar: () => armarInicio(),
      // Avisa cuando cambia la configuración del Inicio o qué módulos se ven.
      alCambiar: (fn) => escuchar('preferencias', fn),
    },
  };
}

// Junta lo que cada módulo ofrece para Inicio. Si un módulo falla,
// se lo saltea y el resto se muestra igual.
export async function juntar(funcion, { incluirOcultos = false } = {}) {
  const salida = [];
  for (const def of await cargarTodos()) {
    if (typeof def[funcion] !== 'function') continue;
    if (!incluirOcultos && !visible(def.id)) continue;   // oculto en este dispositivo: no aparece en Inicio
    try {
      const items = (await def[funcion](contexto(def.id))) || [];
      for (const it of items) salida.push({ ...it, modulo: def.id, nombreModulo: def.nombre, oculto: !visible(def.id) });
    } catch (e) {
      console.error(`"${def.id}" falló al armar ${funcion}`, e);
    }
  }
  return salida;
}

// Búsqueda: le pregunta a cada módulo visible. Si uno falla, siguen los demás.
export async function buscarEnModulos(texto, ayuda) {
  const defs = (await cargarTodos()).filter(d => typeof d.buscar === 'function' && visible(d.id));
  const res = await Promise.all(defs.map(async (def) => {
    try { return ((await def.buscar(texto, contexto(def.id), ayuda)) || []).map(r => ({ ...r, modulo: def.id })); }
    catch (e) { console.error(`"${def.id}" falló al buscar`, e); return []; }
  }));
  return res.flat();
}

// Búsqueda vacía: cada módulo que quiera dibuja algo arriba de las búsquedas recientes.
export async function dibujarVacioBusqueda(contenedor, { cerrar } = {}) {
  const defs = (await cargarTodos()).filter(d => typeof d.vacioBusqueda === 'function');
  for (const def of defs) {
    const zona = h('div', { class: 'bq-mod' });
    contenedor.append(zona);
    try { await def.vacioBusqueda(zona, contexto(def.id), { cerrar }); } catch (e) { console.error(`"${def.id}" falló en la búsqueda vacía`, e); }
  }
}

// Cuando un adjunto que estaba en espera se sube, se avisa a su módulo.
escuchar('archivo-subido', async (info) => {
  try {
    const def = await cargar(info.modulo);
    await def?.archivoSubido?.(info, contexto(info.modulo));
  } catch (e) {
    console.error('No se pudo avisar del archivo subido', e);
  }
});

// Al abrir la app: cada módulo puede arrancar sus tareas de fondo.
export async function iniciarModulos() {
  for (const def of await cargarTodos()) {
    if (typeof def.alIniciar !== 'function') continue;
    try { await def.alIniciar(contexto(def.id)); } catch (e) { console.error(`"${def.id}" falló al iniciar`, e); }
  }
}

// Mensaje a otro módulo, sin conocer su código.
export async function pedir(accion, datos) {
  for (const def of await cargarTodos()) {
    const fn = def.acciones?.[accion];
    if (typeof fn === 'function') return fn(datos, contexto(def.id));
  }
  throw new Error(`Ningún módulo ofrece la acción "${accion}"`);
}

export async function existeAccion(accion) {
  return (await cargarTodos()).some(d => typeof d.acciones?.[accion] === 'function');
}

// Captura rápida: la recibe el primer módulo de la lista que sepa hacerlo.
export async function receptorCaptura() {
  return (await cargarTodos()).find(d => typeof d.capturar === 'function') || null;
}

export async function capturar(texto) {
  const r = await receptorCaptura();
  if (!r) throw new Error('Todavía no hay un módulo que reciba capturas.');
  await r.capturar(texto, contexto(r.id));
  return r.nombre;
}
