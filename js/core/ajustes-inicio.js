// ─────────────────────────────────────────────────────────────
// Configuración › Inicio: el memento mori (estilo, fecha de nacimiento,
// frase y años) y el link a la configuración del aviso del día.
// Los paneles del Inicio tienen un orden fijo (desde 0.41 en la PC y
// 0.42 en el celular), así que no hay lista para ordenarlos.
// Vale para todos los dispositivos.
// ─────────────────────────────────────────────────────────────

import { h, aviso } from './ui.js';
import { escuchar } from './eventos.js';
import { guardarConfigInicio } from './preferencias.js';
import { armarInicio, aGuardar } from './inicio.js';

const ESTILOS = [
  ['mezcla', 'Barras + Contador'],
  ['barras', 'Barras'],
  ['contador', 'Contador'],
  ['anios', 'Años'],
];
const barrita = (pct, alto = 3) => h('span', { class: 'ai-prog', style: `height:${alto}px` }, h('i', { style: `width:${pct}%` }));
const MINI = {
  mezcla: () => h('span', { class: 'ai-mini' }, h('b', {}, '23.252'), h('span', { class: 'ai-mini-5' }, [80, 70, 50, 78, 36].map(p => barrita(p)))),
  barras: () => h('span', { class: 'ai-mini ai-mini-col' }, barrita(80, 4), barrita(52, 4), barrita(36, 4)),
  contador: () => h('span', { class: 'ai-mini ai-mini-col' }, h('b', {}, '23.252'), barrita(36)),
  anios: () => h('span', { class: 'ai-mini ai-mini-anios' }, Array.from({ length: 20 }, (_, i) => h('i', { class: i < 7 ? 'v' : i === 7 ? 'a' : '' }))),
};

export function seccionInicio(seccion) {
  let estado = null;   // { cfg }
  let ocupado = false;

  async function cargar() {
    estado = await armarInicio({ incluirOcultos: true });
    dibujar();
  }
  async function guardar() {
    ocupado = true;
    try { await guardarConfigInicio(aGuardar(estado.cfg)); }
    catch (e) { aviso(`No se pudo guardar: ${e.message}`); }
    finally { ocupado = false; }
    dibujar();
  }
  const sw = (on, etiqueta, alTocar, extra = {}) => h('button', { type: 'button', role: 'switch', class: `aj-switch${on ? ' on' : ''}`, 'aria-checked': String(on), 'aria-label': etiqueta, onclick: alTocar, ...extra });

  function dibujar() {
    if (!estado) return;
    const { cfg } = estado;

    // ── Memento mori ──
    const fecha = h('input', { type: 'date', value: cfg.nacimiento || '', 'aria-label': 'Fecha de nacimiento', class: 'ai-fecha' });
    fecha.addEventListener('change', () => { cfg.nacimiento = fecha.value; guardar(); });
    const textoFrase = h('textarea', { rows: 2, placeholder: 'Tu frase (mejor corta: menos de 60 letras)', 'aria-label': 'Frase' }, cfg.fraseTexto || '');
    const autorFrase = h('input', { type: 'text', value: cfg.fraseAutor || '', placeholder: 'Autor (opcional)', 'aria-label': 'Autor de la frase' });
    const vida = h('input', { type: 'number', min: 50, max: 120, step: 1, inputmode: 'numeric', value: cfg.vida || 100, 'aria-label': 'Años de vida', class: 'ai-vida' });
    vida.addEventListener('change', () => {
      const n = Math.round(Number(vida.value));
      // Fuera de rango o vacío: se ajusta al límite más cercano en vez de ignorarlo.
      cfg.vida = Math.min(120, Math.max(50, Number.isFinite(n) && vida.value !== '' ? n : 100));
      guardar();
    });
    textoFrase.addEventListener('change', () => { cfg.fraseTexto = textoFrase.value.trim(); guardar(); });
    autorFrase.addEventListener('change', () => { cfg.fraseAutor = autorFrase.value.trim(); guardar(); });

    const memento = [
      h('h3', { class: 'ai-sub' }, 'Memento mori'),
      h('div', { class: 'ai-estilos' }, ESTILOS.map(([v, n]) => h('button', {
        type: 'button', class: `ai-estilo${cfg.estilo === v ? ' sel' : ''}`, 'aria-pressed': String(cfg.estilo === v),
        onclick: () => { cfg.estilo = v; guardar(); },
      }, MINI[v](), h('b', {}, n)))),
      h('div', { class: 'aj-fila' }, h('span', { class: 'aj-nombre' }, 'Fecha de nacimiento'), fecha),
      h('div', { class: 'aj-fila ai-envuelve' }, h('span', { class: 'aj-nombre' }, 'Frase'),
        h('span', { class: 'seg-vis ai-seg' }, [['auto', 'Automática'], ['fija', 'Fija'], ['no', 'Sin frase']].map(([v, t]) => h('button', {
          type: 'button', class: cfg.frase === v ? 'activo' : '', 'aria-pressed': String(cfg.frase === v), onclick: () => { cfg.frase = v; guardar(); },
        }, t))),
        cfg.frase === 'fija' ? h('div', { class: 'ai-frase' }, textoFrase, autorFrase) : null,
        cfg.frase === 'auto' ? h('p', { class: 'nota ai-ancho' }, 'Una frase estoica distinta cada día (Séneca, Marco Aurelio, Epicteto). El autor va en la línea de abajo.') : null),
      cfg.frase !== 'no' ? h('div', { class: 'aj-fila' }, h('span', { class: 'aj-nombre' }, 'Frase en una sola línea', h('small', { class: 'nota' }, ' (se achica para entrar)')),
        sw(cfg.unaLinea !== false, 'Frase en una sola línea', () => { cfg.unaLinea = cfg.unaLinea === false; guardar(); })) : null,
      h('div', { class: 'aj-fila' }, h('span', { class: 'aj-nombre' }, 'Vida contada hasta', h('small', { class: 'nota' }, ' (entre 50 y 120 años)')),
        h('span', {}, vida, h('span', { class: 'nota' }, ' años'))),
    ];

    seccion.replaceChildren(
      ...memento,
      // El Resumen vive dentro del Inicio (en la PC no tiene lugar en la barra): su configuración se abre desde acá.
      h('h3', { class: 'ai-sub' }, 'Aviso del día y tiempo'),
      h('p', { class: 'nota' }, 'Tu nombre para el saludo, desde qué hora aparece el aviso del día y de qué lugar es el tiempo. ',
        h('a', { href: '#/resumen/config' }, 'Configurarlo ›')));
  }

  // Si cambia desde otro dispositivo, se vuelve a leer (salvo que estés escribiendo acá).
  const quitar = escuchar('preferencias', () => {
    if (ocupado || seccion.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    cargar();
  });
  cargar();
  return quitar;
}
