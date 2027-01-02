// ─────────────────────────────────────────────────────────────
// Molde común de las pantallas de los módulos (desde 0.49).
//
// Cada módulo dice QUÉ paneles tiene; el molde se encarga de CÓMO
// se ven, igual en todos:
//   PC:      una cuadrícula que entra justo en la pantalla. Las columnas
//            se acomodan solas al ancho (sin huecos) y cada panel tiene
//            su propio desplazamiento si no le entra el contenido.
//   Celular: los mismos paneles, uno abajo del otro.
// Las pestañas, los botones y el título van en la columna (barra-pc.js)
// y, en el celular, en la barra de arriba (pestañasCel en el módulo).
//
// Uso desde un módulo:
//   ctx.molde.pantalla([
//     ctx.molde.panel({ titulo: 'Hoy', cuerpo: lista, alto: 2 }),
//     ctx.molde.panel({ titulo: 'Metas', enlace: { texto: 'Ver todas', href: '#/habitos/metas' }, cuerpo: [...] }),
//   ])
// ─────────────────────────────────────────────────────────────

import { h, icono } from './ui.js';

// Un panel. ancho/alto: cuántas columnas/filas ocupa en la PC (ancho 'todo' = toda la fila).
//   titulo (texto o nodo) y sub (texto chico debajo) van en la cabecera; enlace ({ texto, href | alTocar })
//   o extra (un nodo cualquiera) a la derecha. arriba: algo fijo entre la cabecera y el cuerpo
//   (chips, filtros) que no se desplaza. clase/claseCab/claseCuerpo: para retoques del módulo.
import { alAbrir } from './atras.js';

export function panel({ titulo = '', sub = '', enlace = null, extra = null, arriba = null, cuerpo = null, ancho = 1, alto = 1,
  clase = '', claseCab = '', claseCuerpo = '', id = null } = {}) {
  const link = enlace
    ? h(enlace.href ? 'a' : 'button', {
      class: 'mo-enlace', type: enlace.href ? null : 'button', href: enlace.href || null,
      onclick: enlace.alTocar ? (e) => { e.preventDefault(); enlace.alTocar(); } : null,
    }, `${enlace.texto} ›`)
    : null;
  const col = ancho === 'todo' ? '1 / -1' : `span ${ancho}`;
  const cab = titulo || sub || link || extra
    ? h('div', { class: `mo-cab ${claseCab}`.trim() },
      h('div', { class: 'mo-tit' }, titulo ? h('h2', {}, titulo) : null, sub ? h('small', {}, sub) : null),
      link || extra ? h('div', { class: 'mo-cab-der' }, extra, link) : null)
    : null;
  return h('section', { class: `mo-panel ${clase}`.trim(), id, style: `--mo-col:${col};--mo-fil:span ${alto}` },
    cab, arriba, h('div', { class: `mo-cuerpo ${claseCuerpo}`.trim() }, cuerpo));
}

// ── Regla base: en la PC todo entra en UNA pantalla, sin desplazar ──
// Si el contenido no entra en lo que queda de la ventana, se achica todo junto (zoom), nunca
// menos del 60 %. Se mide sin zoom y con el ancho real (getBoundingClientRect), así no salta.
// En el celular no se achica: se baja con el dedo, como siempre.
export function encajar(el, { min = 0.6 } = {}) {
  if (!el?.isConnected) return;
  const pc = matchMedia('(min-width: 900px)').matches;
  const antes = el.style.zoom;
  el.style.zoom = '';
  if (!pc) return;
  const arriba = Math.max(0, el.getBoundingClientRect().top + window.scrollY);
  const lugar = window.innerHeight - arriba;
  const alto = el.scrollHeight;
  // 2 px de tolerancia: las pantallas que ya miden justo la ventana no se tocan.
  const z = alto > lugar + 2 ? String(Math.max(min, Math.floor((lugar / alto) * 1000) / 1000)) : '';
  el.style.zoom = z;
  if (z !== antes) el.dispatchEvent(new Event('mo-encajado'));
}
// Vuelve a encajar cuando cambia lo de adentro (paneles que se dibujan después) o el tamaño de la ventana.
export function vigilarEncaje(el, hijo = el.firstElementChild) {
  let espera = 0;
  const otra = () => { cancelAnimationFrame(espera); espera = requestAnimationFrame(() => encajar(el)); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(otra) : null;
  if (hijo) ro?.observe(hijo);
  addEventListener('resize', otra);
  addEventListener('mo-encajar', otra);   // un módulo avisa que cambió lo de adentro
  // Cuando la pantalla deja de estar en la página, se deja de mirar.
  const mo = new MutationObserver(() => { if (!el.isConnected) { ro?.disconnect(); removeEventListener('resize', otra); mo.disconnect(); } });
  requestAnimationFrame(() => { otra(); if (el.parentNode) mo.observe(document.body, { childList: true, subtree: true }); });
}

// La pantalla entera: la cuadrícula con los paneles.
//   columnas: cuántas como máximo en la PC (las columnas se acomodan solas al ancho).
//   cuadricula: { columnas: 12, filas: 'repeat(6, minmax(0, 1fr))' } para un tablero de lugares fijos
//     (Tareas, Bitácora, Inicio): cada panel dice cuántas columnas y filas ocupa.
//   llenar: los paneles se estiran hasta ocupar toda la pantalla. Con false, cada panel mide lo
//     que su contenido y la cuadrícula arranca arriba (listas cortas, fichas).
//   animar: false para redibujar sin la animación de entrada (al tildar, filtrar…).
export function pantalla(paneles, { clase = '', columnas = 3, llenar = true, cuadricula = null, animar = true } = {}) {
  const estilo = cuadricula
    ? `--mo-cols:${cuadricula.columnas};--mo-plantilla:repeat(${cuadricula.columnas}, minmax(0, 1fr));--mo-filas:${cuadricula.filas || 'none'}`
    : `--mo-cols:${columnas}`;
  const clases = ['mo', llenar ? '' : 'mo-auto', cuadricula ? 'mo-fija' : '', animar ? '' : 'mo-quieto', clase].filter(Boolean).join(' ');
  const el = h('div', { class: clases, style: estilo },
    h('div', { class: 'mo-grilla' }, paneles.filter(Boolean)));
  // Con llenar, los paneles miden la pantalla y lo largo se baja adentro de cada uno.
  // Sin llenar (listas, configuración), si no entra se achica todo: lo hace app.js con
  // encajar() sobre la pantalla entera (regla base, vale para todos los módulos).
  return el;
}

// ── Detalle al costado (PC) ─────────────────────────────────
// Un panel de arriba a abajo pegado a la derecha (la tarea de Tareas, la nota de Bitácora…).
// La pantalla de atrás se corre para dejarle lugar y se puede cambiar el ancho con la manija
// (se recuerda por módulo). titulo: con texto, lleva cabecera con ✕; con null, el contenido
// trae la suya. pie: botones fijos abajo.
//   const det = ctx.molde.detalle({ clave: 'tareas', etiqueta: 'Detalle de la tarea' });
//   det.cuerpo.append(...); det.abrir(zona); … det.cerrar();
export function detalle({ clave, titulo = null, pie = null, etiqueta = 'Detalle', alCerrar = null, inicial = 420, min = 320, max = 680 } = {}) {
  const guardado = `mo-det:${clave}`;
  const cuerpo = h('div', { class: 'mo-det-cuerpo' });
  const tit = h('h2', {}, titulo || '');
  const cab = titulo !== null ? h('div', { class: 'mo-det-cab' }, tit,
    h('button', { type: 'button', class: 'mo-det-x', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar', onclick: () => cerrar() }, icono('cerrar'))) : null;
  const zonaPie = h('div', { class: 'mo-det-pie', hidden: !pie }, pie);
  const asa = h('div', { class: 'mo-det-asa', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Cambiar el ancho', title: 'Arrastrá para cambiar el ancho' });
  const nodo = h('aside', { class: 'mo-det', hidden: true, 'aria-label': etiqueta }, asa, h('div', { class: 'mo-det-caja' }, cab, cuerpo, zonaPie));
  let anfitrion = null;
  let ancho = inicial;
  try { ancho = Number(localStorage.getItem(guardado)) || inicial; } catch { /* sin almacenamiento */ }
  const ponerAncho = (px) => {
    ancho = Math.round(Math.min(max, Math.max(min, px)));
    nodo.style.setProperty('--mo-det-ancho', `${ancho}px`);
    anfitrion?.style.setProperty('--mo-det-ancho', `${ancho}px`);
    return ancho;
  };
  asa.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    nodo.classList.add('ajustando');
    const borde = nodo.getBoundingClientRect().right;
    const mover = (ev) => ponerAncho(borde - ev.clientX);
    const soltar = (ev) => {
      removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar);
      nodo.classList.remove('ajustando');
      try { localStorage.setItem(guardado, String(ponerAncho(borde - ev.clientX))); } catch { /* sin almacenamiento */ }
    };
    addEventListener('pointermove', mover); addEventListener('pointerup', soltar);
  });
  let quitarAtras = null, porAtras = false;   // volver atrás (celular) cierra el detalle (0.73, atras.js)
  function abrir(donde) {
    if (!quitarAtras) quitarAtras = alAbrir(() => { porAtras = true; cerrar(); });
    anfitrion = donde || anfitrion;
    if (anfitrion && !nodo.isConnected) anfitrion.append(nodo);
    nodo.hidden = false;
    anfitrion?.classList.add('mo-con-det');
    ponerAncho(ancho);
  }
  function cerrar() {
    if (nodo.hidden) return;
    nodo.hidden = true;
    if (quitarAtras && !porAtras) quitarAtras();
    quitarAtras = null; porAtras = false;
    anfitrion?.classList.remove('mo-con-det');
    cuerpo.replaceChildren();
    alCerrar?.();
  }
  return {
    nodo, cuerpo, abrir, cerrar,
    abierto: () => !nodo.hidden,
    ponerTitulo: (t) => { tit.textContent = t; },
    ponerPie: (...nodos) => { zonaPie.replaceChildren(...nodos.flat().filter(Boolean)); zonaPie.hidden = !zonaPie.childElementCount; },
    reajustar: () => ponerAncho(ancho),
  };
}

// Un texto tenue para cuando un panel no tiene nada.
export const vacio = (texto, ...extra) => h('p', { class: 'mo-vacio' }, texto, ...extra);
