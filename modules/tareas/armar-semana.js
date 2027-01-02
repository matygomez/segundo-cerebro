// ─────────────────────────────────────────────────────────────
// Tareas › paso 2 del sistema — 0.51.
//   "Armar la semana"      (viernes) 1 ordenar la Bandeja · 2 elegir 3 (una principal)
//                          · 3 escribirlas bien · 4 ubicarlas en un hueco libre.
//   "Cerrar el día"        lo que quedó: ¿mañana o a la lista de la semana que viene?
// Las 3 quedan con `semana: { lunes, principal, terminada, estimado }` y se ven con ★.
// ─────────────────────────────────────────────────────────────

import { bloqueosDelDia, horarioBase, inicioSemana } from './base.js';

const aMin = (x) => { const [a, b] = String(x).split(':').map(Number); return a * 60 + (b || 0); };
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const sumar = (s, n) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() + n); return iso(f); };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`);
// El sábado que empieza la semana que viene (si hoy es sábado, el de la otra semana: se arma el viernes).
export const lunesQueViene = () => sumar(inicioSemana(iso(new Date())), 7);

export function cargarEstilos() {
  if (document.getElementById('estilos-sistema')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-sistema', rel: 'stylesheet', href: new URL('./sistema.css', import.meta.url).href }));
}

// Ventana común (velo + caja), se cierra con Esc o la ×.
function ventana(h, titulo, { ancho = 760 } = {}) {
  cargarEstilos();
  const cuerpo = h('div', { class: 'as-cuerpo' });
  const pie = h('div', { class: 'as-pie' });
  const tit = h('h2', {}, titulo);
  const sub = h('small', {});
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  const velo = h('div', { class: 'as-velo', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === velo) cerrar(); } },
    h('div', { class: 'as-caja', style: `max-width:${ancho}px` },
      h('div', { class: 'as-cab' }, h('div', {}, tit, sub), h('button', { type: 'button', class: 'as-x', 'aria-label': 'Cerrar', onclick: cerrar }, '×')),
      cuerpo, pie));
  addEventListener('keydown', tecla);
  document.body.append(velo);
  return { cuerpo, pie, tit, sub, cerrar };
}

// Los fijos de Tu base para una fecha, listos para lineaDia (el dormir también de la noche anterior).
export function fijosDelDia(df) {
  const i = (new Date(`${df}T12:00`).getDay() + 6) % 7;
  const out = [];
  for (const b of bloqueosDelDia(i)) {
    const ini = aMin(b.desde);
    out.push({ ini, dur: b.min, titulo: b.n, tipo: 'bloqueo' });
    if (b.id === 'dormir') out.push({ ini: ini - 1440, dur: b.min, titulo: b.n, tipo: 'bloqueo' });
  }
  return out;
}

// ── Un día hora por hora, con el formato de "Mi día" del Inicio ──
// items: [{ ini, dur, titulo, tipo: 'bloqueo'|'tarea'|'familia'|'estrella', hecha, alTocar }]
// huecos: [{ ini, fin, puede, sug, alTocar }] (paso 4) o libres: true (solo se muestran).
export function lineaDia(h, { items = [], huecos = null, libres = false, esHoy = false, horas = false }) {
  cargarEstilos();
  const base = horarioBase();
  const desde = Math.floor(aMin(base.levantarse) / 60) * 60, hasta = 24 * 60, rango = hasta - desde;
  const pos = (m) => `${Math.max(0, Math.min(100, ((m - desde) / rango) * 100))}%`;
  const alto = (a, z) => `${Math.max(1.6, ((Math.min(z, hasta) - Math.max(a, desde)) / rango) * 100)}%`;
  const caja = h('div', { class: 'as-tl' });
  for (let x = desde / 60; x < 24; x += 1) caja.append(h('div', { class: `as-tl-h${horas ? '' : ' sin'}${x % 2 ? ' impar' : ''}`, style: `top:${pos(x * 60)}` }, horas ? String(x).padStart(2, '0') : ''));
  if (horas) return caja;
  let gaps = huecos;
  if (!gaps && libres) {
    const ini = aMin(base.levantarse), fin = aMin(base.acostarse) < ini ? hasta : aMin(base.acostarse);
    const oc = items.filter(i => i.tipo !== 'tarea' || true).map(i => [i.ini, i.ini + i.dur]).sort((a, b) => a[0] - b[0]);
    gaps = []; let c = ini;
    for (const [a, z] of oc) { if (a - c >= 60) gaps.push({ ini: c, fin: a }); c = Math.max(c, z); }
    if (fin - c >= 60) gaps.push({ ini: c, fin });
  }
  for (const g of gaps || []) {
    const tx = `${dur(g.fin - g.ini)} libre${g.sug ? ' · sugerido' : ''}`;
    caja.append(g.alTocar
      ? h('button', { type: 'button', class: `as-tl-libre boton-libre${g.puede ? '' : ' chico'}${g.sug ? ' sug' : ''}`, disabled: !g.puede, style: `top:${pos(g.ini)};height:${alto(g.ini, g.fin)}`, onclick: g.alTocar, title: `${aHora(g.ini)}–${aHora(g.fin)}` }, g.fin - g.ini >= 45 ? tx : '')
      : h('div', { class: 'as-tl-libre', style: `top:${pos(g.ini)};height:${alto(g.ini, g.fin)}`, title: `${aHora(g.ini)}–${aHora(g.fin)} libre` }, g.fin - g.ini >= 90 ? tx : ''));
  }
  // Lo que se superpone va en dos carriles.
  const bl = items.map(i => ({ ...i, fin: i.ini + Math.max(i.dur, 30) })).sort((a, b) => a.ini - b.ini);
  const finC = [-1, -1];
  for (const b of bl) { b.c = b.ini >= finC[0] ? 0 : 1; finC[b.c] = Math.max(finC[b.c], b.fin); }
  for (const b of bl) {
    if (b.fin <= desde) continue;
    const junto = bl.some(o => o !== b && o.ini < b.fin && b.ini < o.fin);
    caja.append(h(b.alTocar ? 'button' : 'div', { type: b.alTocar ? 'button' : null, 'data-hora': b.ini < 0 ? '' : aHora(b.ini), class: `as-tl-b ${b.tipo}${b.hecha ? ' hecha' : ''}${junto ? (b.c ? ' c2' : ' c1') : ''}`,
      style: `top:${pos(b.ini)};height:${alto(b.ini, b.fin)}`, title: `${b.ini < 0 ? 'hasta ' + aHora(b.ini + b.dur) : aHora(b.ini)} ${b.titulo}`, onclick: b.alTocar },
      `${b.tipo === 'estrella' ? '★ ' : ''}${b.titulo}`));
  }
  if (esHoy) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); if (m > desde) caja.append(h('div', { class: 'as-tl-ahora', style: `top:${pos(m)}` })); }
  return caja;
}

// La columna de horas, una sola a la izquierda de la semana.
export const ejeHoras = (h) => { const c = lineaDia(h, { horas: true }); c.classList.add('as-eje-h'); return c; };

// ── Armar la semana ──
export function abrirArmarSemana(E, datos, { areas, alTerminar }) {
  const d = new Proxy({}, { get: (_, k) => datos()[k] });   // siempre los datos al día
  const { h, m, ctx } = E;
  const lunes = lunesQueViene();
  const dias = Array.from({ length: 7 }, (_, i) => sumar(lunes, i));
  const v = ventana(h, 'Armar la semana', { ancho: 980 });
  // Las tareas nuevas que creás en el paso 2 se ven al toque, aunque los datos todavía no se hayan recargado.
  const nuevas = [];
  const tarea = (id) => d.tarea(id) || nuevas.find(t => t.id === id);
  const pend = () => [...d.todas, ...nuevas.filter(n => !d.tarea(n.id))].filter(t => t.estado !== 'hecha' && !t.enPapelera && !t.padreId && !t.origen && !t.aviso);
  const est = { paso: 1, elegidas: [], principal: null, datos: {}, ubic: {}, actual: 0, area: {}, borradas: new Set(), bandeja: null };
  const nombreArea = (id) => areas.find(a => a.id === id)?.nombre || 'Bandeja';
  const PASOS = ['Ordenar la Bandeja', 'Elegir 3', 'Escribirlas bien', 'Ubicarlas'];
  // ¿Ya armaste esa semana? Se abre con lo que elegiste, para cambiarlo.
  const yaArmadas = d.todas.filter(t => t.semana?.lunes && inicioSemana(t.semana.lunes) === lunes && !t.enPapelera && t.estado !== 'hecha');
  for (const t of yaArmadas.slice(0, 3)) {
    est.elegidas.push(t.id);
    if (t.semana.principal) est.principal = t.id;
    est.datos[t.id] = { titulo: t.titulo, terminada: t.semana.terminada || '', min: Number(t.semana.estimado) || Math.max(15, (Number(t.duracion) || 60) - 30) };
    if (t.fecha && t.hora) est.ubic[t.id] = { fecha: t.fecha, hora: t.hora };
  }
  if (yaArmadas.length) { est.paso = 2; est.principal ||= est.elegidas[0]; }
  const f1 = new Date(`${dias[0]}T12:00`), f7 = new Date(`${dias[6]}T12:00`);

  function pintar() {
    v.sub.textContent = `Semana del ${f1.getDate()} al ${f7.getDate()} · paso ${est.paso} de 4${yaArmadas.length ? ' · ya la habías armado: cambiá lo que quieras' : ''}`;
    v.cuerpo.replaceChildren(h('div', { class: 'as-pasos' }, PASOS.map((p, i) => h('span', { class: i + 1 === est.paso ? 'on' : i + 1 < est.paso ? 'ok' : '' }, `${i + 1}. ${p}`))),
      [paso1, paso2, paso3, paso4][est.paso - 1]());
    const atras = est.paso > 1 ? h('button', { type: 'button', class: 'boton', onclick: () => { est.paso--; pintar(); } }, '‹ Atrás') : h('span');
    const [ok, motivo] = puedeSeguir();
    const seguir = h('button', { type: 'button', class: 'boton primario', disabled: !ok, title: motivo, onclick: () => (est.paso < 4 ? (est.paso++, pintar()) : terminar()) }, est.paso < 4 ? 'Seguir ›' : 'Listo, armar la semana');
    v.pie.replaceChildren(atras, h('small', { class: 'as-motivo' }, ok ? '' : motivo), seguir);
  }
  function puedeSeguir() {
    if (est.paso === 2 && !est.elegidas.length) return [false, 'Elegí al menos una'];
    if (est.paso === 2 && !est.principal) return [false, 'Marcá cuál es la principal (★)'];
    if (est.paso === 3) {
      const falta = est.elegidas.find(id => !String(est.datos[id]?.terminada || '').trim());
      if (falta) return [false, 'Falta "¿Cuándo está terminada?" en alguna'];
    }
    if (est.paso === 4 && est.elegidas.some(id => !est.ubic[id])) return [false, 'Ubicá las 3 en un hueco para terminar'];
    return [true, ''];
  }

  // 1. La Bandeja: a qué sector va cada cosa (o algún día / borrar).
  function paso1() {
    // La lista se fija al entrar: lo que ordenás queda a la vista, marcado.
    est.bandeja ||= pend().filter(t => !t.areaId).map(t => t.id);
    const bandeja = est.bandeja.map(id => tarea(id)).filter(Boolean);
    if (!bandeja.length) return h('div', { class: 'as-vacio' }, h('b', {}, 'Bandeja en cero'), 'Nada para ordenar. Seguí al paso 2.');
    const faltan = bandeja.filter(t => !est.area[t.id] && !est.borradas.has(t.id)).length;
    return h('div', {}, h('p', { class: 'as-nota' }, faltan ? `Lo que anotaste en la semana: te quedan ${faltan} por ordenar. Tocá el sector de cada una.` : 'Bandeja en cero. Seguí al paso 2.'),
      bandeja.map(t => h('div', { class: `as-orden${est.area[t.id] || est.borradas.has(t.id) ? ' lista' : ''}` }, h('span', { class: 'as-tx' }, t.titulo),
        est.borradas.has(t.id) ? h('i', { class: 'as-tag r' }, 'borrada') : h('span', { class: 'as-chips' }, areas.map(a => h('button', { type: 'button', class: `as-chip${est.area[t.id] === a.id ? ' on' : ''}`,
          onclick: async () => { est.area[t.id] = a.id; pintar(); await m.guardarTarea(t.id, { ...t, areaId: a.id, ordenadaBandeja: Date.now() }); } }, est.area[t.id] === a.id ? `✓ ${a.nombre}` : a.nombre)),
          h('button', { type: 'button', class: 'as-chip suave', title: 'Borrar', onclick: async () => { est.borradas.add(t.id); pintar(); await m.borrarTarea(t.id); } }, 'Borrar')))));
  }

  // 2. Elegir hasta 3 de todo lo pendiente, y cuál es la principal.
  function paso2() {
    const lista = pend().map(t => (est.area[t.id] ? { ...t, areaId: est.area[t.id] } : t)).filter(t => !est.borradas.has(t.id) && t.areaId && (!t.fecha || t.fecha >= dias[0] || t.fecha < iso(new Date())));
    const porArea = areas.map(a => [a, lista.filter(t => t.areaId === a.id)]).filter(([, l]) => l.length);
    const elegir = (t) => {
      const i = est.elegidas.indexOf(t.id);
      if (i >= 0) { est.elegidas.splice(i, 1); if (est.principal === t.id) est.principal = null; }
      else if (est.elegidas.length < 3) est.elegidas.push(t.id);   // la ★ la marcás vos (0.72)
      else ctx.aviso('Máximo 3: poco, pero todas las semanas');
      pintar();
    };
    return h('div', { class: 'as-dos' },
      h('div', { class: 'as-preg' }, h('b', {}, 'Si esta semana solo pudieras hacer una, ¿cuál sería?'),
        h('span', {}, 'Elegí hasta 3 en total y marcá con ★ la principal: la que, si la hacés, hace todo lo demás más fácil (o innecesario).')),
      h('div', { class: 'as-elegidas' }, [0, 1, 2].map(i => {
        const t = tarea(est.elegidas[i]);
        return t ? h('div', { class: `as-el${est.principal === t.id ? ' prin' : ''}` },
          h('button', { type: 'button', class: 'as-estrella', title: 'Principal', onclick: () => { est.principal = t.id; pintar(); } }, est.principal === t.id ? '★' : '☆'),
          h('span', { class: 'as-tx' }, t.titulo, h('small', {}, nombreArea(t.areaId))), h('button', { type: 'button', class: 'as-x chico', onclick: () => elegir(t) }, '×'))
          : h('div', { class: 'as-el vacia' }, `Lugar ${i + 1}`);
      })),
      nuevaTarea(),
      h('div', { class: 'as-lista' }, porArea.map(([a, l]) => h('div', { class: 'as-grupo' }, h('h4', {}, a.nombre),
        l.map(t => h('button', { type: 'button', class: `as-op${est.elegidas.includes(t.id) ? ' on' : ''}`, onclick: () => elegir(t) },
          t.titulo, t.nueva ? h('i', { class: 'as-tag' }, 'recién anotada') : null, t.paraSemana ? h('i', { class: 'as-tag' }, 'quedó de antes') : null, t.fecha && t.fecha < iso(new Date()) ? h('i', { class: 'as-tag r' }, 'atrasada') : null))))));
  }

  // "+ Nueva tarea": lo que sale al repasar la semana se anota acá mismo. Queda en la lista de su área, sin elegir:
  // la elegís (y le ponés la ★) solo si es de las 3.
  function nuevaTarea() {
    est.areaNueva ||= areas[0]?.id || '';
    const campo = h('input', { class: 'as-in', placeholder: '+ Nueva tarea', 'aria-label': 'Nueva tarea', onkeydown: (e) => { if (e.key === 'Enter') crear(); } });
    const area = h('select', { class: 'as-in as-area', 'aria-label': 'Área', onchange: (e) => { est.areaNueva = e.target.value; } },
      areas.map(a => h('option', { value: a.id, selected: a.id === est.areaNueva }, a.nombre)));
    async function crear() {
      const titulo = campo.value.trim();
      if (!titulo) return campo.focus();
      const datos = { titulo, areaId: est.areaNueva };
      const id = await m.crearTarea(datos);
      nuevas.push({ ...datos, id, estado: 'pendiente', nueva: true });
      ctx.aviso(`Anotada en ${nombreArea(est.areaNueva)}: tocala si es de las 3`);
      pintar();
      v.cuerpo.querySelector('.as-nueva .as-in')?.focus();
    }
    return h('div', { class: 'as-nueva' }, campo, area, h('button', { type: 'button', class: 'boton', onclick: crear }, 'Agregar'));
  }

  // 3. Escribirlas bien: verbo + qué cosa + cuándo está terminada. Tiempo +50 %.
  function paso3() {
    return h('div', {}, h('p', { class: 'as-nota' }, 'Una tarea bien escrita tiene un verbo, una cosa concreta y una condición de victoria. Ej.: no "trabajar en la presentación", sí "terminar las 10 primeras diapositivas con los datos del trimestre".'),
      est.elegidas.map(id => {
        const t = tarea(id);
        const x = est.datos[id] ||= { titulo: t.titulo, terminada: '', min: Number(t.duracion) || 60 };
        const total = x.min + 30;
        return h('div', { class: `as-bien${est.principal === id ? ' prin' : ''}` },
          h('div', { class: 'as-bien-cab' }, est.principal === id ? h('b', { class: 'as-star' }, '★ Principal') : null, h('small', {}, nombreArea(t.areaId))),
          h('label', {}, h('small', {}, 'Qué vas a hacer (verbo + qué cosa)'), h('input', { class: 'as-in', value: x.titulo, oninput: (e) => { x.titulo = e.target.value; } })),
          h('label', {}, h('small', {}, '¿Cuándo está terminada? *'), h('input', { class: `as-in${x.terminada ? '' : ' falta'}`, value: x.terminada, placeholder: 'Ej.: el mail enviado a proveedores con la planilla', oninput: (e) => { x.terminada = e.target.value; e.target.classList.toggle('falta', !e.target.value.trim()); const [ok, mo] = puedeSeguir(); v.pie.lastChild.disabled = !ok; v.pie.children[1].textContent = ok ? '' : mo; } })),
          h('div', { class: 'as-tiempo' }, h('small', {}, '¿Cuánto creés que tarda?'),
            h('span', { class: 'as-num' }, h('button', { type: 'button', onclick: () => { x.min = Math.max(15, x.min - 15); pintar(); } }, '−'), h('b', {}, dur(x.min)), h('button', { type: 'button', onclick: () => { x.min += 15; pintar(); } }, '+')),
            h('span', { class: 'as-mas50' }, '→ te reservo ', h('b', {}, dur(total)), ' (media hora más, por las dudas)')));
      }));
  }

  // 4. Ubicarlas: la semana con lo que ya está ocupado y los huecos libres.
  function huecos(df) {
    const i = (new Date(`${df}T12:00`).getDay() + 6) % 7;
    const base = horarioBase();
    const ini = aMin(base.levantarse), fin = aMin(base.acostarse) < ini ? 1440 : aMin(base.acostarse);
    const ocup = [...bloqueosDelDia(i).filter(b => b.id !== 'dormir').map(b => [aMin(b.desde), aMin(b.desde) + b.min, b.n]),
      ...d.todas.filter(t => t.fecha === df && t.hora && !t.enPapelera && !est.elegidas.includes(t.id) && !yaArmadas.some(y => y.id === t.id) && !String(t.origen?.clave || '').startsWith('base:')).map(t => [aMin(t.hora), aMin(t.hora) + (Number(t.duracion) || 30), t.titulo]),
      ...Object.entries(est.ubic).filter(([, u]) => u.fecha === df).map(([id, u]) => [aMin(u.hora), aMin(u.hora) + reserva(id), `★ ${est.datos[id].titulo}`])].sort((a, b) => a[0] - b[0]);
    const libres = [];
    let c = ini;
    for (const [a, z] of ocup) { if (a - c >= 30) libres.push([c, a]); c = Math.max(c, z); }
    if (fin - c >= 30) libres.push([c, fin]);
    return { ocup, libres };
  }
  const reserva = (id) => (est.datos[id]?.min || 60) + 30;
  function paso4() {
    const id = est.elegidas.find(x => !est.ubic[x]) || null;
    const nec = id ? reserva(id) : 0;
    const t = id ? est.datos[id] : null;
    let sugerido = null;
    if (id === est.principal) for (const df of dias.slice(0, 5)) { const l = huecos(df).libres.find(([a, z]) => z - a >= nec); if (l) { sugerido = `${df}@${l[0]}`; break; } }
    const cab = id ? h('div', { class: 'as-ahora' }, 'Ubicá ', h('b', {}, `${id === est.principal ? '★ ' : ''}${t.titulo}`), ` · necesita ${dur(nec)}. Tocá un hueco libre.`)
      : h('div', { class: 'as-ahora ok' }, 'Las 3 ubicadas. Tocá "Listo" para guardarlas.');
    return h('div', {}, cab, h('div', { class: 'as-semana as-tl-semana con-eje' }, h('div', { class: 'as-tl-col as-eje' }, h('div', { class: 'as-dia-cab' }, '\u00a0'), ejeHoras(h)), dias.map(df => {
      const f = new Date(`${df}T12:00`);
      const { ocup, libres } = huecos(df);
      const items = ocup.map(([a, z, n]) => ({ ini: a, dur: z - a, titulo: n.replace(/^★ /, ''), tipo: n.startsWith('★') ? 'estrella' : 'bloqueo',
        alTocar: n.startsWith('★') ? () => { const k = Object.keys(est.ubic).find(k2 => est.ubic[k2].fecha === df && aMin(est.ubic[k2].hora) === a); delete est.ubic[k]; pintar(); } : null }));
      const hs = libres.map(([a, z]) => ({ ini: a, fin: z, puede: !!id && z - a >= nec, sug: sugerido === `${df}@${a}`,
        alTocar: () => { est.ubic[id] = { fecha: df, hora: aHora(a) }; pintar(); } }));
      return h('div', { class: 'as-tl-col' }, h('div', { class: 'as-dia-cab' }, h('b', {}, DIAS[f.getDay()].slice(0, 3)), ` ${f.getDate()}`),
        lineaDia(h, { items, huecos: hs }));
    })), h('p', { class: 'as-nota' }, 'Gris: bloqueos de Tu base y lo que ya tiene hora. Verde: libre (tocalo para ubicar ahí). Para sacar una ★, tocala. Lo de Familia de esa semana se suma cuando cargás los horarios en la revisión.'));
  }

  async function terminar() {
    for (const id of est.elegidas) {
      const t = tarea(id), x = est.datos[id], u = est.ubic[id];
      const notas = String(t.notas || '').replace(/^Terminada cuando: .*(\n\n)?/, '');
      await m.guardarTarea(id, { ...t, titulo: x.titulo.trim() || t.titulo, fecha: u.fecha, hora: u.hora, inicio: '', duracion: reserva(id), paraSemana: false,
        notas: `Terminada cuando: ${x.terminada.trim()}${notas ? `\n\n${notas}` : ''}`,
        semana: { lunes, principal: id === est.principal, terminada: x.terminada.trim(), estimado: x.min } });
    }
    for (const t of yaArmadas) if (!est.elegidas.includes(t.id)) await m.guardarTarea(t.id, { ...tarea(t.id), semana: null });
    v.cerrar();
    ctx.aviso('Semana armada: las 3 quedaron con ★ en Tareas');
    alTerminar?.();
  }
  pintar();
}

// ── Cerrar el día: lo que quedó, ¿mañana o a la lista de la semana que viene? ──
export function abrirCierreDia(E, datos) {
  const d = new Proxy({}, { get: (_, k) => datos()[k] });
  const { h, m, ctx } = E;
  const hoyI = iso(new Date());
  const v = ventana(h, 'Cerrar el día', { ancho: 620 });
  v.sub.textContent = 'Sin compensar: nada se amontona. Decidí qué pasa con cada una.';
  const decididas = new Map();
  const pintar = () => {
    const lista = d.todas.filter(t => t.estado !== 'hecha' && !t.enPapelera && !t.padreId && !t.aviso && t.fecha && t.fecha <= hoyI && !String(t.origen?.clave || '').startsWith('familia:msj'));
    v.cuerpo.replaceChildren(...(lista.length ? lista.map(t => h('div', { class: 'as-orden' },
      h('span', { class: 'as-tx' }, t.semana ? '★ ' : '', t.titulo, h('small', {}, t.fecha < hoyI ? 'atrasada' : 'de hoy')),
      decididas.has(t.id) ? h('i', { class: 'as-tag' }, decididas.get(t.id))
        : h('span', { class: 'as-chips' },
          h('button', { type: 'button', class: 'as-chip', onclick: async () => { decididas.set(t.id, 'pasa a mañana'); await m.guardarTarea(t.id, { ...t, fecha: sumar(hoyI, 1) }); setTimeout(pintar, 150); } }, 'Mañana'),
          h('button', { type: 'button', class: 'as-chip', onclick: async () => { decididas.set(t.id, 'a la semana que viene'); await m.guardarTarea(t.id, { ...t, fecha: '', hora: '', paraSemana: true }); setTimeout(pintar, 150); } }, 'Semana que viene'),
          h('button', { type: 'button', class: 'as-chip suave', onclick: async () => { decididas.set(t.id, 'hecha'); await m.completar?.(t); setTimeout(pintar, 150); } }, 'Ya la hice'))))
      : [h('div', { class: 'as-vacio' }, h('b', {}, 'Día cerrado'), 'No quedó nada pendiente. Buen descanso.')]));
  };
  pintar();
  v.pie.append(h('small', { class: 'as-motivo' }, 'En la app real te lo pregunta con un aviso a la noche, antes de dormir.'), h('button', { type: 'button', class: 'boton primario', onclick: v.cerrar }, 'Listo'));
  ctx;
}
