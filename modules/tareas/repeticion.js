// ─────────────────────────────────────────────────────────────
// Repetición a medida (0.69), dentro de "Más opciones" del detalle de la tarea:
//   · Días fijos: tocás los días de la semana (ej. Lun, Mié y Vie).
//   · Personalizado: cada N días/semanas/meses/años, qué días (semanas),
//     qué día del mes, contar desde la fecha o desde que la completás, y
//     cuándo termina (nunca, una fecha o después de N veces).
// Devuelve el nodo y lo que se suma a `repeticion` al guardar.
// ─────────────────────────────────────────────────────────────

import { DIAS_SEMANA, lugarEnMes } from './modelo.js';

const ORDEN = [1, 2, 3, 4, 5, 6, 0];
const ORDINAL = ['', '1er', '2do', '3er', '4to'];
const diaDe = (iso) => (iso ? new Date(`${iso}T12:00`).getDay() : new Date().getDay());

export function camposRepeticion(h, t, repTipo, fecha) {
  const r = t.repeticion || {};
  // Estado editable (arranca con lo guardado o con el día de la fecha).
  const x = {
    dias: r.dias?.length ? [...r.dias].map(Number) : [diaDe(t.fecha)],
    cada: Number(r.cada) || 1,
    unidad: r.unidad || 'semana',
    modoMes: r.modoMes || 'dia',
    desdeCompletada: !!r.desdeCompletada,
    fin: { tipo: r.fin?.tipo || 'nunca', fecha: r.fin?.fecha || '', veces: Number(r.fin?.veces) || 10 },
  };
  const nodo = h('div', { class: 'rp' });
  const fila = (texto, ...c) => h('label', { class: 'fila-campo' }, h('span', { class: 'etiqueta-campo' }, texto), ...c);
  const sel = (valor, opciones, alCambiar) => h('select', { onchange: (e) => { alCambiar(e.target.value); pintar(); } },
    opciones.map(([v, tx]) => h('option', { value: v, selected: String(v) === String(valor) }, tx)));
  const chips = () => h('div', { class: 'rp-dias', role: 'group', 'aria-label': 'Días de la semana' }, ORDEN.map(d =>
    h('button', { type: 'button', class: x.dias.includes(d) ? 'on' : '', 'aria-pressed': String(x.dias.includes(d)), onclick: () => {
      x.dias = x.dias.includes(d) ? x.dias.filter(y => y !== d) : [...x.dias, d];
      pintar();
    } }, DIAS_SEMANA[d])));
  function pintar() {
    const tipo = repTipo.value;
    nodo.hidden = tipo !== 'dias' && tipo !== 'personal';
    if (nodo.hidden) return nodo.replaceChildren();
    if (tipo === 'dias') return nodo.replaceChildren(fila('¿Qué días?', chips()));
    const f = fecha.value || t.fecha || '';
    const l = f ? lugarEnMes(f) : null;
    const num = (valor, alCambiar, ancho = '') => h('input', { type: 'number', min: 1, step: 1, inputmode: 'numeric', value: valor, class: ancho, onchange: (e) => { alCambiar(Math.max(1, Number(e.target.value) || 1)); pintar(); } });
    nodo.replaceChildren(...[
      h('div', { class: 'rp-cada' }, fila('Cada', num(x.cada, v => { x.cada = v; })),
        fila('\u00a0', sel(x.unidad, [['dia', x.cada > 1 ? 'días' : 'día'], ['semana', x.cada > 1 ? 'semanas' : 'semana'], ['mes', x.cada > 1 ? 'meses' : 'mes'], ['anio', x.cada > 1 ? 'años' : 'año']], v => { x.unidad = v; }))),
      x.unidad === 'semana' ? fila('¿Qué días?', chips()) : null,
      x.unidad === 'mes' ? fila('¿Qué día del mes?', sel(x.modoMes, [
        ['dia', f ? `El día ${Number(f.slice(8, 10))}` : 'El mismo día de la fecha'],
        ['semana', l ? `El ${l.n < 0 ? 'último' : ORDINAL[l.n]} ${DIAS_SEMANA[l.dow].toLowerCase()}` : 'El mismo día de la semana'],
        ['ultimo', 'El último día del mes']], v => { x.modoMes = v; })) : null,
      fila('Contar desde', sel(x.desdeCompletada ? 'si' : 'no', [['no', 'La fecha que tenía'], ['si', 'El día que la completo']], v => { x.desdeCompletada = v === 'si'; })),
      h('div', { class: 'rp-cada' },
        fila('Termina', sel(x.fin.tipo, [['nunca', 'Nunca'], ['fecha', 'En una fecha'], ['veces', 'Después de…']], v => { x.fin.tipo = v; })),
        x.fin.tipo === 'fecha' ? fila('El', h('input', { type: 'date', value: x.fin.fecha, onchange: (e) => { x.fin.fecha = e.target.value; } })) : null,
        x.fin.tipo === 'veces' ? fila('Veces', num(x.fin.veces, v => { x.fin.veces = v; })) : null),
    ].filter(Boolean));
  }
  repTipo.addEventListener('change', pintar);
  fecha.addEventListener('change', pintar);
  pintar();
  return {
    nodo,
    // Lo que se suma a { tipo, cada } al guardar.
    valor() {
      const tipo = repTipo.value;
      if (tipo === 'dias') return { dias: [...x.dias].sort() };
      if (tipo === 'personal') return { cada: x.cada, unidad: x.unidad, dias: x.unidad === 'semana' ? [...x.dias].sort() : [], modoMes: x.unidad === 'mes' ? x.modoMes : '', desdeCompletada: x.desdeCompletada,
        fin: x.fin.tipo === 'fecha' ? { tipo: 'fecha', fecha: x.fin.fecha } : x.fin.tipo === 'veces' ? { tipo: 'veces', veces: x.fin.veces } : { tipo: 'nunca' } };
      return {};
    },
    error() {
      const tipo = repTipo.value;
      if ((tipo === 'dias' || (tipo === 'personal' && x.unidad === 'semana')) && !x.dias.length) return 'Elegí al menos un día de la semana.';
      if (tipo === 'personal' && x.fin.tipo === 'fecha' && !x.fin.fecha) return 'Elegí hasta qué fecha se repite.';
      return '';
    },
  };
}
