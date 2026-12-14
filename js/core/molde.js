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

import { h } from './ui.js';

// Un panel. ancho/alto: cuántas columnas/filas ocupa en la PC (ancho 'todo' = toda la fila).
export function panel({ titulo = '', enlace = null, cuerpo = null, ancho = 1, alto = 1, clase = '', extra = null } = {}) {
  const link = enlace
    ? h(enlace.href ? 'a' : 'button', {
      class: 'mo-enlace', type: enlace.href ? null : 'button', href: enlace.href || null,
      onclick: enlace.alTocar ? (e) => { e.preventDefault(); enlace.alTocar(); } : null,
    }, `${enlace.texto} ›`)
    : null;
  const col = ancho === 'todo' ? '1 / -1' : `span ${ancho}`;
  return h('section', { class: `mo-panel ${clase}`.trim(), style: `--mo-col:${col};--mo-fil:span ${alto}` },
    titulo || link || extra ? h('div', { class: 'mo-cab' }, titulo ? h('h2', {}, titulo) : h('span'), h('div', { class: 'mo-cab-der' }, extra, link)) : null,
    h('div', { class: 'mo-cuerpo' }, cuerpo));
}

// La pantalla entera: la cuadrícula con los paneles. columnas: cuántas como máximo en la PC.
// llenar: los paneles se estiran hasta ocupar toda la pantalla (como el Inicio). Con false,
// cada panel mide lo que su contenido y la cuadrícula arranca arriba (listas cortas, fichas).
export function pantalla(paneles, { clase = '', columnas = 3, llenar = true } = {}) {
  return h('div', { class: `mo ${llenar ? '' : 'mo-auto'} ${clase}`.replace(/\s+/g, ' ').trim(), style: `--mo-cols:${columnas}` },
    h('div', { class: 'mo-grilla' }, paneles.filter(Boolean)));
}

// Un texto tenue para cuando un panel no tiene nada.
export const vacio = (texto, ...extra) => h('p', { class: 'mo-vacio' }, texto, ...extra);
