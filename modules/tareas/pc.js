// ─────────────────────────────────────────────────────────────
// Tareas en la PC: pantallas con tarjetas que llenan la pantalla.
//
//   Resumen (#/tareas)        tablero: números, estado del mes, lo próximo,
//                             tu día (reloj), avance por área, cuándo
//                             terminás (mapa de calor) y registro.
//   Hoy                       por momento del día + cómo vas, por área y lo que viene.
//   Próximos                  por día + programadas.
//   Bandeja                   cuánto hace que está cada cosa y "Ordenar de a una".
//   Cada área                 General, proyectos plegables, Programadas y Completadas (hoy);
//                             al costado: cómo vas, proyectos y hechas (4 formas).
//   Mis filtros               un filtro guardado junta tareas de todas las áreas.
//
// Filtros: el botón de abajo de la columna abre un panel (fecha, hora, área,
// proyecto, etiquetas, estado, cómo es, duración, antigüedad, texto) que se
// aplica a la lista que estás viendo; se puede guardar con nombre.
//
// El celular sigue con las pantallas de vistas.js (no cambia nada ahí).
// Todo se copió de la maqueta aprobada (vistas-previas/tareas-tablero.html):
// filas compactas (círculo, título, área abajo y un tag a la derecha),
// mismas tarjetas, textos y separaciones. Tocar una fila abre el detalle al costado.
// ─────────────────────────────────────────────────────────────

import { hoy, sumarDias, diasEntre, hecha, vencida, deHoy, programada, ordenar, ordenarManual, textoFecha, textoRepeticion } from './modelo.js';
import { pedirNombre } from './editor.js';
import { colorCarpeta, habitoDeBloque, inicioSemana } from './base.js';
import { abrirRevision, cambioDeLaSemana } from './revision.js';
import { diaDificil, ponerPocaEnergia, subHabito, abrirDiaDificil, tituloHoy, duracionHoy, enMinima } from './identidad.js';
// El área de un hábito y su racha/plan B, separados por " · " (lo que esté).
// Un bloqueo fijo de Tu base (lo crea Tareas con clave base:…).
const esFijo = (t) => String(t.origen?.clave || '').startsWith('base:');
// Indispensables (0.72.1): lo que arma el sistema (hábitos, bloques de Tu base, lo de Familia, la revisión)
// va en una línea aparte arriba de Hoy, para que las tareas de verdad queden solas. Las 3 (tuyas o de la familia) no.
const esIndispensable = (t) => !t.semana && !t.familia3 && (!!t.habito || /^(base|familia|revision):/.test(String(t.origen?.clave || '')));
const conPunto = (...partes) => partes.filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]));
import { abrirArmarSemana, abrirCierreDia, lineaDia, fijosDelDia, ejeHoras } from './armar-semana.js';

// ── Estado de pantalla (dura mientras la app está abierta) ──
let FILT = {};                          // filtro que se está aplicando ahora
const VER = { hoyArea: '', proy: {}, ordenFecha: false, hechas: 'semana', registro: 'todas', semana: 0 };

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const horaAhora = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };
const isoDe = (ms) => { const f = new Date(ms); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
// Cada vez que se completó (las que se repiten guardan todas sus veces).
const vecesHecha = (t) => [...(t.completadas || []), ...(t.completada ? [Number(t.completada) || Date.parse(t.completada)] : [])].filter(Boolean);
const hechaHace = (t, dias) => { const desde = sumarDias(hoy(), -dias); return vecesHecha(t).some(ms => isoDe(ms) >= desde); };
const textoHace = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);

// ─────────────────────────────────────────────────────────────
// Filtros
// ─────────────────────────────────────────────────────────────

const FN = {
  fecha: { venc: 'Vencidas', hoy: 'Hoy', man: 'Mañana', semana: 'Esta semana', '7d': 'Próximos 7 días', mes: 'Este mes', sin: 'Sin fecha', rango: 'Entre fechas' },
  hora: { con: 'Con hora', sin: 'Sin hora', maniana: 'A la mañana', tarde: 'A la tarde', noche: 'A la noche' },
  estado: { pend: 'Solo pendientes', todas: 'Pendientes y hechas', hhoy: 'Hechas hoy', hsem: 'Hechas esta semana', hmes: 'Hechas este mes' },
  como: { repite: 'Se repite', una: 'Una vez', sub: 'Con subtareas', rec: 'Con recordatorio', nota: 'Con nota o archivo', orig: 'De Finanzas o Bitácora' },
  dur: { corta: 'Cortas (menos de 15 min)', media: 'Medias (15 a 60 min)', larga: 'Largas (más de 1 h)' },
  antig: { 7: 'Creadas hace +7 días', 30: 'Creadas hace +30 días', post: 'Pasadas a mañana 3+ veces' },
};
const momento = (hora) => (!hora ? '' : hora < '13:00' ? 'maniana' : hora < '19:00' ? 'tarde' : 'noche');

export function filtroActivo(F = FILT) {
  return Object.entries(F).some(([k, v]) => !['etiqModo', 'desde', 'hasta'].includes(k) && (Array.isArray(v) ? v.length : v));
}

// Los filtros guardados antes (texto, área, proyecto, fecha) se leen con el mismo motor.
export function filtroDe(f) {
  if (f.nuevo) return f.nuevo;
  const F = {};
  if (f.fecha) F.fecha = { vencidas: 'venc', hoy: 'hoy', semana: '7d', 'sin-fecha': 'sin' }[f.fecha] || '';
  if (f.areaId) F.area = [f.areaId];
  if (f.proyectoId) F.proy = [f.proyectoId];
  if (f.texto) F.texto = f.texto;
  if (f.incluirHechas) F.estado = 'todas';
  return F;
}

// ¿La tarea pasa el filtro? (las hechas solo si el estado lo pide)
function pasa(t, d, F = FILT) {
  const e = F.estado || '';
  if (hecha(t)) {
    if (!e || e === 'pend') return false;
    if (e === 'hhoy' && !hechaHace(t, 0)) return false;
    if (e === 'hsem' && !hechaHace(t, 6)) return false;
    if (e === 'hmes' && !hechaHace(t, 30)) return false;
  } else if (e.startsWith('h')) return false;
  const f = t.fecha || '';
  switch (F.fecha) {
    case 'venc': if (!vencida(t)) return false; break;
    case 'hoy': if (f !== hoy()) return false; break;
    case 'man': if (f !== sumarDias(hoy(), 1)) return false; break;
    case 'semana': { const dom = sumarDias(hoy(), (7 - new Date().getDay()) % 7); if (!f || f < hoy() || f > dom) return false; break; }
    case '7d': if (!f || f <= hoy() || f > sumarDias(hoy(), 7)) return false; break;
    case 'mes': if (!f || f.slice(0, 7) !== hoy().slice(0, 7)) return false; break;
    case 'sin': if (f) return false; break;
    case 'rango': if (!f || (F.desde && f < F.desde) || (F.hasta && f > F.hasta)) return false; break;
    default: break;
  }
  if (F.hora === 'con' && !t.hora) return false;
  if (F.hora === 'sin' && t.hora) return false;
  if (['maniana', 'tarde', 'noche'].includes(F.hora) && momento(t.hora) !== F.hora) return false;
  if (F.area?.length && !F.area.includes(t.areaId || '_bandeja')) return false;
  if (F.proy?.length) {
    const clave = programada(t) ? '_prog' : t.proyectoId || '_general';
    if (!F.proy.includes(clave)) return false;
  }
  if (F.etiq?.length) {
    const tiene = F.etiq.filter(x => (t.etiquetas || []).includes(x)).length;
    if (F.etiqModo === 'todas' ? tiene < F.etiq.length : !tiene) return false;
  }
  const C = F.como || [];
  if (C.includes('repite') && !t.repeticion?.tipo) return false;
  if (C.includes('una') && t.repeticion?.tipo) return false;
  if (C.includes('sub') && !(d.hijas?.(t.id) || []).length) return false;
  if (C.includes('rec') && !t.recordatorio) return false;
  if (C.includes('nota') && !t.notas && !(t.adjuntos || []).length) return false;
  if (C.includes('orig') && !['finanzas', 'bitacora'].includes(t.origen?.modulo)) return false;
  const dur = Number(t.duracion) || 0;
  if (F.dur === 'corta' && !(dur && dur < 15)) return false;
  if (F.dur === 'media' && !(dur >= 15 && dur <= 60)) return false;
  if (F.dur === 'larga' && !(dur > 60)) return false;
  const edad = t.creado ? Math.floor((Date.now() - t.creado) / 86_400_000) : 0;
  if (F.antig === '7' && edad <= 7) return false;
  if (F.antig === '30' && edad <= 30) return false;
  if (F.antig === 'post' && (t.postergada || 0) < 3) return false;
  if (F.texto) {
    const txt = `${t.titulo} ${t.notas || ''} ${(t.etiquetas || []).map(x => `#${x}`).join(' ')}`.toLowerCase();
    if (!String(F.texto).toLowerCase().split(/\s+/).filter(Boolean).every(p => txt.includes(p))) return false;
  }
  return true;
}

// Las tareas que cumplen un filtro (lo usa también el celular para los filtros nuevos).
export const filtrarTareas = (d, tareas, F) => tareas.filter(t => pasa(t, d, F));

// Cuántas tareas pendientes cumple un filtro guardado (el número de la columna).
export function cuantasCumplen(d, F) {
  return d.tareas.filter(t => !d.enOculto?.(t) && (!t.padreId || !d.tarea(t.padreId)) && pasa(t, d, F)).length;
}

// Texto de cada filtro puesto (para los chips con ×).
function chipsDe(F, d) {
  const r = [];
  for (const k of ['fecha', 'hora', 'estado', 'dur', 'antig']) {
    if (!F[k]) continue;
    r.push([k, k === 'fecha' && F[k] === 'rango' ? `Del ${F.desde || '…'} al ${F.hasta || '…'}` : FN[k][F[k]]]);
  }
  for (const v of F.area || []) r.push([`area:${v}`, v === '_bandeja' ? 'Bandeja' : d.area(v)?.nombre || 'Área']);
  for (const v of F.proy || []) r.push([`proy:${v}`, v === '_general' ? 'Sin carpeta' : v === '_prog' ? 'Programadas' : d.proyecto(v)?.nombre || 'Carpeta']);
  for (const v of F.etiq || []) r.push([`etiq:${v}`, `#${v}${F.etiqModo === 'todas' && F.etiq.length > 1 ? ' (todas)' : ''}`]);
  for (const v of F.como || []) r.push([`como:${v}`, FN.como[v]]);
  if (F.texto) r.push(['texto', `“${F.texto}”`]);
  return r;
}

function sacarFiltro(clave) {
  if (clave === 'todo') { FILT = {}; return; }
  const [k, ...resto] = clave.split(':');
  if (resto.length) { const v = resto.join(':'); FILT[k] = (FILT[k] || []).filter(x => x !== v); return; }
  delete FILT[k];
  if (k === 'fecha') { delete FILT.desde; delete FILT.hasta; }
}

// ─────────────────────────────────────────────────────────────
// Pantallas (copiadas de la maqueta aprobada, tareas-tablero.html)
// ─────────────────────────────────────────────────────────────

const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaDe = (iso) => new Date(`${iso}T12:00`);
// Color de cada área, en el orden de la columna (como la maqueta: Personal verde, Muchtek azul, Familia amarillo, U762 rojo).
const COLORES = ['v', 'z', 'a', 'r'];
// "3 h 15", "1 h", "45 min"
const duracionCorta = (min) => { min = Math.round(Number(min) || 0); if (!min) return ''; const hh = Math.floor(min / 60), mm = min % 60; return hh ? (mm ? `${hh} h ${String(mm).padStart(2, '0')}` : `${hh} h`) : `${mm} min`; };
const normal = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ¿Es una de las 3 de la familia de esta semana? (revisión del viernes, 0.72)
const esFam3 = (t) => !!t.familia3?.lunes && inicioSemana(t.familia3.lunes) === inicioSemana(hoy());

export function crearPC(E) {
  const { ctx, h, m, ic } = E;
  let d = E.d;
  let ultimaVista = '';          // para animar la entrada solo al cambiar de pantalla

  // ── Piezas: los paneles y la cuadrícula del molde común (js/core/molde.js) ──
  // c/r: columnas y filas que ocupa en el tablero de 12 columnas. Las clases tp- quedan para los retoques de Tareas.
  const card = ({ c, r, titulo, sub = '', link = null, cuerpo, extra = null, clase = '' }) =>
    ctx.molde.panel({ titulo, sub, extra: link, arriba: extra, cuerpo, ancho: c, alto: r, clase: `tp-card ${clase}`.trim(), claseCab: 'tp-kcab', claseCuerpo: 'tp-cuerpo' });
  // La primera fila (Cómo vas, Números) nunca baja de 86 px para que no se corte; el resto se reparte.
  const FILAS = 'minmax(86px, 1fr) repeat(7, minmax(0, 1fr))';
  const grid = (cards) => {
    const clave = `${E.vista()}:${E.id()}`;
    // Solo se anima al cambiar de pantalla: al redibujar la misma (tildar, filtrar) no salta.
    const g = ctx.molde.pantalla(cards, { cuadricula: { columnas: 12, filas: FILAS }, animar: clave !== ultimaVista, clase: `tp-bento${clave !== ultimaVista ? ' entra' : ''}` });
    ultimaVista = clave;
    return g;
  };
  const tag = (texto, color = 'g') => (texto ? h('span', { class: `tp-tag ${color}` }, texto) : null);
  const enlace = (texto, href) => h('a', { class: 'tp-a', href }, texto);
  const boton = (texto, alTocar, titulo = '') => h('button', { type: 'button', class: 'tp-a', title: titulo || null, onclick: alTocar }, texto);
  const vacio = (titulo, texto) => h('div', { class: 'tp-vacio' }, h('div', {}, h('b', {}, titulo), texto || ''));
  const mini = (texto) => h('div', { class: 'tp-mini' }, texto);
  const anillo = (hechas, total) => {
    const R = 20, C = 2 * Math.PI * R, p = total ? hechas / total : 0;
    const s = h('span', { class: 'tp-anillo' });
    s.innerHTML = `<svg width="54" height="54" viewBox="0 0 52 52"><circle cx="26" cy="26" r="${R}" fill="none" stroke="var(--tp-sup2)" stroke-width="6"/><circle cx="26" cy="26" r="${R}" fill="none" stroke="var(--tp-verde)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 26 26)"/><text x="26" y="30" text-anchor="middle" font-family="Barlow Condensed" font-size="13" font-weight="600" fill="var(--tp-texto)">${hechas}/${total}</text></svg>`;
    return s;
  };
  // Fila de datos de "Cómo vas": título chico, número, aclaración.
  const cv = (antes, items) => h('div', { class: 'tp-cv' }, antes, items.map(([lab, val, pie]) => h('div', {}, h('small', {}, lab), h('b', {}, val), h('i', {}, pie || ''))));
  // Título de grupo como "A LA MAÑANA". Con clave se pliega (y se recuerda).
  const grupo = (clave, titulo, n, contenido, color = '') => {
    const pleg = E.plegado(clave);
    const cuerpo = h('div', { class: `tp-pcuerpo tp-gcuerpo${pleg ? ' plegado' : ''}` }, contenido);
    const cab = h('button', {
      type: 'button', class: `tp-gsec${pleg ? ' plegado' : ''}${color ? ` ${color}` : ''}`, 'aria-expanded': String(!pleg),
      onclick: () => { const p = !cab.classList.contains('plegado'); cab.classList.toggle('plegado', p); cuerpo.classList.toggle('plegado', p); cab.setAttribute('aria-expanded', String(!p)); E.plegar(clave); },
    }, h('span', {}, n == null ? titulo.toUpperCase() : `${titulo.toUpperCase()} · ${n}`), ic('flecha'));
    return [cab, cuerpo];
  };

  // Lugar donde se suelta una tarea arrastrada para pasarla a un proyecto ('' = General). Se marca en amarillo.
  function soltarEnProyecto(el, proyectoId) {
    el.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-tarea')) { e.preventDefault(); el.classList.add('destino'); } });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('destino'); });
    el.addEventListener('drop', async (e) => {
      e.preventDefault(); e.stopPropagation();
      document.querySelectorAll('.destino').forEach(x => x.classList.remove('destino'));
      const t = d.tarea(e.dataTransfer.getData('text/x-tarea'));
      if (!t || (t.proyectoId || '') === proyectoId) return;
      const antes = { proyectoId: t.proyectoId || '', seccionId: t.seccionId || '' };
      await m.guardarTarea(t.id, { ...t, proyectoId, seccionId: '' });
      const nombre = proyectoId ? d.proyecto(proyectoId)?.nombre : 'sin carpeta';
      ctx.aviso(proyectoId ? `"${t.titulo}" pasó a ${nombre}` : `"${t.titulo}" quedó sin carpeta`, { accion: 'Deshacer', alTocar: () => m.guardarTarea(t.id, { ...t, ...antes }), duracion: 6000 });
    });
  }

  // ── Datos comunes ──
  const sueltaPorFecha = (t) => { if (t.copiaRepe) return true; const madre = d.padre(t); return !madre || hecha(madre) || !madre.fecha || madre.fecha !== t.fecha; };
  const porFecha = (ts) => ts.filter(sueltaPorFecha);
  const principales = (ts) => ts.filter(t => !t.padreId || !d.tarea(t.padreId));
  const pendientes = () => d.tareas.filter(t => !hecha(t) && !d.enOculto?.(t));
  const areasActivas = () => d.areas.filter(a => !a.archivada && !a.sistema);
  const proyectosDe = (areaId) => d.proyectos.filter(p => p.areaId === areaId && !p.archivado);
  const msHecha = (t) => Number(t.completada) || Date.parse(t.completada) || 0;
  // Las que se repiten no se cierran (pasan a la próxima fecha): si la última vez
  // fue hoy, se muestra una copia tildada en su fecha de antes, para ver lo hecho.
  const repeHoy = (t) => {
    const ult = (t.completadas || []).at(-1);
    if (hecha(t) || !t.repeticion?.tipo || !ult || isoDe(ult) !== hoy()) return null;
    const prev = (t.anteriores || []).at(-1);
    return { ...t, fecha: prev ? prev.fecha : hoy(), estado: 'hecha', completada: ult, copiaRepe: true, repeHoy: !!prev };
  };
  const hechasHoy = () => [
    ...d.tareas.filter(t => hecha(t) && t.completada && isoDe(msHecha(t)) === hoy()),
    // De todas: si tiene fecha de inicio, al avanzar queda programada y sale de d.tareas.
    ...(d.todas || d.tareas).filter(t => !d.enOculto?.(t)).map(repeHoy).filter(Boolean),
  ];
  const nombreArea = (t) => d.area(t.areaId)?.nombre || 'Bandeja';
  const nombreLugar = (t) => d.proyecto(t.proyectoId)?.nombre || nombreArea(t);
  const colorDe = (areaId) => { const i = areasActivas().findIndex(a => a.id === areaId); return i < 0 ? 'g' : COLORES[i % COLORES.length]; };
  const conFiltro = (ts) => (filtroActivo() ? ts.filter(t => pasa(t, d)) : ts);

  // Cuándo es la tarea, como en la maqueta: "hace 3 días", "ayer", "hoy 14:00", "lun 09:00", "2 dic".
  function cuando(t, { enHoy = false } = {}) {
    if (hecha(t)) { const n = diasEntre(isoDe(msHecha(t)), hoy()); return n <= 0 ? ['hoy', 'v'] : [textoHace(n), 'g']; }
    if (!t.fecha) return null;
    const n = diasEntre(hoy(), t.fecha);
    if (n < 0) return [textoHace(-n), 'r'];
    if (n === 0) return enHoy ? (t.hora ? [t.hora, 'a'] : null) : [t.hora ? `hoy ${t.hora}` : 'hoy', 'a'];
    const f = fechaDe(t.fecha);
    const dia = n < 7 ? DIAS_C[f.getDay()] : `${f.getDate()} ${MES_C[f.getMonth()]}`;
    return [t.hora ? `${dia} ${t.hora}` : dia, n === 1 ? 'z' : 'g'];
  }
  // Aclaración de la fila: área, cuántos ítems tiene y si se repite.
  function aclaracion(t, conArea = true) {
    const p = d.proyecto(t.proyectoId);
    const partes = conArea ? [p ? `${nombreArea(t)} › ${p.nombre}` : nombreArea(t)] : [];
    const subs = d.hijas?.(t.id) || [];
    // Si las subtareas se ven debajo, la cuenta la muestra su botón; si no, va acá.
    if (subs.length && !muestraHijas(t)) partes.push(`${subs.length} ítem${subs.length === 1 ? '' : 's'} · ${subs.filter(hecha).length} hecho${subs.filter(hecha).length === 1 ? '' : 's'}`);
    if (t.repeticion?.tipo) partes.push(`se repite ${textoRepeticion(t.repeticion).toLowerCase()}`);
    // Con carpeta de color: un puntito de ese color adelante, para reconocerla entre las demás.
    // Sin color propio, toma el de su carpeta madre.
    let c = ''; for (let x = p, i = 0; conArea && x && !c && i < 10; x = d.proyecto(x.padreId), i++) c = colorCarpeta(x);
    return c ? [h('i', { class: 'tp-pdot', style: `background:${c}` }), partes.join(' · ')] : partes.join(' · ');
  }

  // ── Fila de tarea: círculo, título con aclaración abajo y un tag a la derecha ──
  const recienHechas = new Set();   // brillo de la que acaba de llegar a otro grupo
  const yaVistas = new Set();       // las que ya se dibujaron (el brillo de "nueva" va una sola vez)
  // Las subtareas se ven debajo de su tarea (pedido de Matias). No en la copia de una repetida ni en una ya hecha.
  const muestraHijas = (t) => !t.copiaRepe && !hecha(t) && (d.hijas?.(t.id) || []).length > 0;
  // Debajo de la fila: sus subtareas (pendientes primero, las hechas tachadas al final), y un botón "2/4 ⌄" para plegarlas.
  // Lo plegado se recuerda por dispositivo, como los proyectos.
  function conHijas(t, el) {
    const hijas = d.hijas(t.id);
    const hc = hijas.filter(hecha).length, clave = `sub:${t.id}`;
    const pleg = E.plegado(clave);
    const cuerpo = h('div', { class: `tp-hijas${pleg ? ' plegado' : ''}` },
      // Las subtareas hechas no se ven: el botón "2/4" ya dice cuántas hiciste.
      hijas.filter(x => !hecha(x)).map(x => fila(x, { sub: null, etiqueta: x.fecha ? undefined : null })));
    const btn = h('button', {
      type: 'button', class: `tp-subbtn${pleg ? ' plegado' : ''}`, 'aria-expanded': String(!pleg),
      'aria-label': `${pleg ? 'Mostrar' : 'Ocultar'} subtareas de "${t.titulo}"`, title: pleg ? 'Mostrar subtareas' : 'Ocultar subtareas',
      onclick: (e) => {
        e.stopPropagation();
        const x = !btn.classList.contains('plegado');
        btn.classList.toggle('plegado', x); cuerpo.classList.toggle('plegado', x); btn.setAttribute('aria-expanded', String(!x));
        btn.setAttribute('aria-label', `${x ? 'Mostrar' : 'Ocultar'} subtareas de "${t.titulo}"`); btn.title = x ? 'Mostrar subtareas' : 'Ocultar subtareas';
        E.plegar(clave);
      },
    }, h('span', {}, `${hc}/${hijas.length}`), ic('flecha'));
    el.insertBefore(btn, el.querySelector('.tp-tx').nextSibling);
    return h('div', { class: 'tp-fam' }, el, cuerpo);
  }
  function fila(t, { sub = null, etiqueta = undefined, enHoy = false, arrastrable = false } = {}) {
    const esHecha = hecha(t);
    const real = t.copiaRepe ? (d.tarea(t.id) || t) : t;
    const tg = etiqueta !== undefined ? etiqueta : cuando(t, { enHoy });
    const ck = t.aviso && !esFijo(t) ? h('span', { class: 'tp-ck aviso', title: 'Aviso: no hay que completarlo' }) : h('button', {
      type: 'button', class: 'tp-ck', 'aria-label': esHecha ? `Reabrir "${t.titulo}"` : `Completar "${t.titulo}"`,
      onclick: (e) => { e.stopPropagation(); tildar(t, el); },
    });
    const el = h('div', {
      class: `tp-f tp-t${esHecha ? ' hecha' : ''}`, 'data-id': t.id, tabindex: '0', role: 'button', draggable: arrastrable ? 'true' : null,
      // La copia tildada de una repetida abre la tarea de verdad.
      onclick: () => E.abrir(real), onkeydown: (e) => { if (e.key === 'Enter' && e.target === el) E.abrir(real); },
    }, ck, h('span', { class: 'tp-tx' }, t.semana ? h('b', { class: 'tp-star' }, '★ ') : null, esFam3(t) ? h('span', { class: 'tp-fam3-tag' }, `${t.familia3.principal ? '★ ' : ''}FAMILIA`) : null, t.habito ? h('span', { class: 'tp-hab-tag' }, 'HÁBITO') : null, t.habito ? tituloHoy(t) : t.titulo, t.habito ? h('small', {}, ...conPunto(sub, subHabito(t, h, ctx))) : sub ? h('small', {}, sub) : null), Array.isArray(tg) ? tag(tg[0], tg[1]) : tg);
    if (arrastrable) {
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-tarea', t.id); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => el.classList.add('arrastrando')); });
      el.addEventListener('dragend', () => { el.classList.remove('arrastrando'); document.querySelectorAll('.destino').forEach(x => x.classList.remove('destino')); });
    }
    if (recienHechas.has(t.id)) { el.classList.add('llega'); setTimeout(() => recienHechas.delete(t.id), 1500); }
    // Recién creada (por cualquier camino: Agregar, Nueva tarea, captura): un "pop" con brillo, una sola vez.
    else if (yaVistas.size && !yaVistas.has(t.id) && Number(t.creado) > Date.now() - 4000) { el.classList.add('nueva'); requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }
    yaVistas.add(t.id);
    return muestraHijas(t) ? conHijas(t, el) : el;
  }
  // Al tildar: se marca, se va con animación y recién ahí se guarda (así se ve el movimiento).
  async function tildar(t, el) {
    const vuelve = hecha(t);
    el.classList.toggle('hecha', !vuelve);
    el.querySelector('.tp-ck')?.setAttribute('disabled', '');
    recienHechas.add(t.id);
    await new Promise(r => setTimeout(r, 260));
    // Se va con animación (también una subtarea: las hechas no se ven); una tarea con subtareas se va junto con ellas.
    // Al reabrir una subtarea (desde Completadas no se ve, pero por las dudas) queda en su lugar.
    const esHija = el.parentElement?.classList.contains('tp-hijas');
    const caja = el.parentElement?.classList.contains('tp-fam') ? el.parentElement : el;
    if (!esHija || !vuelve) { caja.style.maxHeight = `${caja.offsetHeight}px`; caja.classList.add('saliendo'); }
    await new Promise(r => setTimeout(r, 300));
    // Si lo hiciste en versión mínima, queda anotado (después podés decir que hiciste la completa).
    if (!vuelve && t.habito && enMinima(t)) await ctx.datos('tareas').actualizar(t.id, { minimaHechas: [...(t.minimaHechas || []), hoy()].slice(-400) });
    const r = await E.completar(t);
    // Un bloque fijo (Desayuno, Cena…) puede completar un hábito: se elige en Tu base.
    if (r !== false && !vuelve && esFijo(t)) {
      const hab = d.tarea(habitoDeBloque(t.origen.clave));
      if (hab && !hecha(hab) && hab.fecha && hab.fecha <= hoy()) await E.completar(hab);
      // Una comida (0.62): Familia abre el cuadro "¿Qué comiste?" para registrarla.
      const [, bloque, fechaB] = String(t.origen.clave).split(':');
      if (['desayuno', 'almuerzo', 'merienda', 'cena'].includes(bloque) && await ctx.existeAccion?.('familia-registrar-comida')) ctx.pedir('familia-registrar-comida', { fecha: fechaB, comida: bloque }).catch(() => {});
    }
    if (r === false) { caja.classList.remove('saliendo'); caja.style.maxHeight = ''; el.classList.toggle('hecha', vuelve); el.style.maxHeight = ''; el.querySelector('.tp-ck')?.removeAttribute('disabled'); recienHechas.delete(t.id); }
  }

  // ── Agregar tarea: caja con "#área · 18:00" a la derecha. Entiende #área, #proyecto, #etiqueta y una hora. ──
  function interpretar(texto, base) {
    const datos = { ...base };
    let titulo = ` ${texto} `;
    const mh = titulo.match(/\s(\d{1,2})(?::(\d{2})|\s?h(?:s)?)(?=\s)/i);
    if (mh && Number(mh[1]) < 24 && Number(mh[2] || 0) < 60) {
      datos.hora = `${mh[1].padStart(2, '0')}:${mh[2] || '00'}`;
      if (!datos.fecha) datos.fecha = hoy();
      titulo = titulo.replace(mh[0], ' ');
    }
    const etiquetas = [];
    titulo = titulo.replace(/\s#([\p{L}\p{N}_-]+)/gu, (_, palabra) => {
      const p = normal(palabra);
      const area = areasActivas().find(a => normal(a.nombre).replace(/\s+/g, '') === p);
      const proy = !area && d.proyectos.find(x => !x.archivado && normal(x.nombre).replace(/\s+/g, '') === p);
      if (area) { datos.areaId = area.id; if (datos.proyectoId && d.proyecto(datos.proyectoId)?.areaId !== area.id) datos.proyectoId = ''; }
      else if (proy) { datos.proyectoId = proy.id; datos.areaId = proy.areaId; }
      else etiquetas.push(palabra.toLowerCase());
      return ' ';
    });
    if (etiquetas.length) datos.etiquetas = [...new Set([...(datos.etiquetas || []), ...etiquetas])];
    datos.titulo = titulo.replace(/\s+/g, ' ').trim();
    return datos;
  }
  function agregar(base, ayuda) {
    const campo = h('input', { type: 'text', placeholder: ayuda, 'aria-label': 'Agregar tarea', autocomplete: 'off', enterkeyhint: 'done' });
    campo.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !campo.value.trim()) return;
      e.preventDefault();
      const datos = interpretar(campo.value.trim(), base);
      if (!datos.titulo) return;
      campo.value = '';
      await m.crearTarea(datos);
      ctx.aviso(`Tarea creada: "${datos.titulo}"`);
      setTimeout(() => document.querySelector('.tp-qadd input')?.focus(), 150);
    });
    return h('label', { class: 'tp-campo tp-qadd' }, ic('mas'), campo, h('span', { class: 'tp-mini' }, '#área · 18:00'));
  }
  const herr = (...cosas) => h('div', { class: 'tp-aherr' }, cosas);
  const btn = (texto, alTocar, { icono = '', clase = '', titulo = '' } = {}) => h('button', { type: 'button', class: `tp-btn ${clase}`.trim(), title: titulo || null, onclick: alTocar }, icono ? ic(icono) : null, texto);

  // Chips del filtro puesto, arriba de la lista.
  function chipsFiltro() {
    const c = chipsDe(FILT, d);
    if (!c.length) return null;
    return h('div', { class: 'tp-chips tp-fchips' },
      c.map(([k, t]) => h('button', { type: 'button', class: 'tp-chip on', onclick: () => { sacarFiltro(k); E.redibujar(); pintarFiltros(); } }, `${t} `, h('b', {}, '×'))),
      h('button', { type: 'button', class: 'tp-chip', onclick: () => { FILT = {}; E.redibujar(); pintarFiltros(); } }, 'Sacar filtros'));
  }

  // ─────────────────────────────────────────────────────────────
  // Hoy
  // ─────────────────────────────────────────────────────────────
  // Una sola línea finita: un punto por indispensable con su hora (el próximo, en amarillo, con nombre),
  // la rayita roja es "ahora". Tocar un punto lo tilda; la flechita abre la lista completa.
  function bandaIndispensables(items, ahora) {
    if (!items.length) return null;
    const soloAviso = (t) => t.aviso && !esFijo(t);   // "Karina viene…": se ve, no se completa
    const nombre = (t) => (t.habito ? tituloHoy(t) : t.titulo);
    const prox = items.find(t => !hecha(t) && !(soloAviso(t) && t.hora && t.hora < ahora));
    const puntos = [];
    let ahoraPuesto = false;
    for (const t of items) {
      if (!ahoraPuesto && t.hora && t.hora > ahora) { puntos.push(h('span', { class: 'tp-ip-ahora', title: `Ahora, ${ahora}` })); ahoraPuesto = true; }
      const palabra = nombre(t).split(' ')[0];
      const el = h('button', {
        type: 'button', class: `tp-ip${hecha(t) ? ' hecha' : ''}${t === prox ? ' prox' : ''}${soloAviso(t) ? ' aviso' : ''}${t.hora ? '' : ' sinhora'}`,
        title: `${t.hora ? `${t.hora} · ` : ''}${nombre(t)}${soloAviso(t) ? ' (aviso)' : hecha(t) ? ' · tocá para reabrir' : ' · tocá para tildar'}`,
        'aria-label': `${hecha(t) ? 'Reabrir' : 'Completar'} "${nombre(t)}"`,
        onclick: (e) => { e.stopPropagation(); if (soloAviso(t)) E.abrir(t); else tildar(t, el); },
      }, h('i'), h('span', {}, t === prox ? `${t.hora ? `${t.hora} ` : ''}${palabra}` : (t.hora || palabra)));
      puntos.push(el);
    }
    if (!ahoraPuesto) puntos.push(h('span', { class: 'tp-ip-ahora', title: `Ahora, ${ahora}` }));
    // Arranca plegada: se guarda al revés ("abierta") porque lo recordado por defecto es desplegado.
    const clave = 'hoy:indispensables-abierta';
    const pleg = !E.plegado(clave);
    const cuerpo = h('div', { class: `tp-pcuerpo tp-gcuerpo${pleg ? ' plegado' : ''}` },
      items.map(t => fila(t, { sub: aclaracion(t), enHoy: true })));
    const flecha = h('button', { type: 'button', class: `tp-ind-fl${pleg ? ' plegado' : ''}`, 'aria-label': 'Ver todos los indispensables', 'aria-expanded': String(!pleg),
      onclick: () => { const p = !flecha.classList.contains('plegado'); flecha.classList.toggle('plegado', p); cuerpo.classList.toggle('plegado', p); flecha.setAttribute('aria-expanded', String(!p)); E.plegar(clave); } }, ic('flecha'));
    return [h('div', { class: 'tp-indis' },
      h('b', {}, 'INDISPENSABLES ', h('span', {}, `${items.filter(hecha).length}/${items.length}`)),
      h('div', { class: 'tp-ilinea' }, puntos), flecha), cuerpo];
  }

  function vistaHoy() {
    const ahora = horaAhora();
    const delArea = (t) => !VER.hoyArea || (t.areaId || '_bandeja') === VER.hoyArea;
    const pend = conFiltro(pendientes()).filter(delArea).filter(t => !(t.semana?.lunes && inicioSemana(t.semana.lunes) === inicioSemana(hoy())) && !(VER.hoyArea ? false : esFam3(t)));   // las 3 de la semana y las 3 de la familia van arriba, juntas
    // Las que tienen hora y ya se pasó, bajan solas a Vencidas.
    const pasadas = porFecha(pend.filter(t => deHoy(t) && t.hora && t.hora < ahora));
    const venc = [...porFecha(ordenar(pend.filter(vencida))), ...ordenar(pasadas)];
    const deHoyL = porFecha(ordenar(pend.filter(t => deHoy(t) && !(t.hora && t.hora < ahora))));
    const hechas = porFecha(hechasHoy().filter(delArea));
    // Sin hora: grupo "HOY" (cuando quieras en el día). Con hora: por momento del día.
    // Indispensables aparte (solo en el Hoy general): salen de Vencidas, de los momentos y de Completadas.
    const indis = VER.hoyArea ? [] : [...venc, ...deHoyL, ...hechas].filter(esIndispensable)
      .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
    const noIndis = (l) => (VER.hoyArea ? l : l.filter(t => !esIndispensable(t)));
    const vencT = noIndis(venc), deHoyT = noIndis(deHoyL), hechasT = noIndis(hechas);
    const en = (mom) => deHoyT.filter(t => momento(t.hora) === mom);
    const total = venc.length + deHoyL.length + hechas.length;
    const f = new Date();
    const nArea = VER.hoyArea === '_bandeja' ? 'Bandeja' : d.area(VER.hoyArea)?.nombre;
    const titulo = VER.hoyArea ? `Hoy en ${nArea}` : `Hoy, ${DIAS[f.getDay()]} ${f.getDate()}`;
    const filaV = (t) => fila(t, { sub: aclaracion(t), etiqueta: [t.fecha < hoy() ? textoHace(diasEntre(t.fecha, hoy())) : t.hora, 'r'] });
    const filaH = (t) => fila(t, { sub: aclaracion(t), enHoy: true });
    const momentos = [['', 'HOY'], ['maniana', 'A LA MAÑANA'], ['tarde', 'A LA TARDE'], ['noche', 'A LA NOCHE']];
    const lunesHoy = inicioSemana(hoy());
    const las3 = !VER.hoyArea ? d.todas.filter(t => t.semana?.lunes && inicioSemana(t.semana.lunes) === lunesHoy && !hecha(t) && !t.enPapelera).sort((a, b) => Number(!!b.semana.principal) - Number(!!a.semana.principal)) : [];
    // Las 3 de la familia (0.72: se eligen en la revisión del viernes), aparte de tus 3 personales.
    const fam3 = !VER.hoyArea ? d.todas.filter(t => esFam3(t) && !hecha(t) && !t.enPapelera).sort((a, b) => Number(!!b.familia3.principal) - Number(!!a.familia3.principal)) : [];
    const dd = !VER.hoyArea ? diaDificil() : '';
    const reubicar = !VER.hoyArea ? d.todas.filter(t => t.paraReubicar && !t.fecha && !hecha(t) && !t.enPapelera) : [];
    const cambioEl = h('div', { class: 'tp-cambio', hidden: true });
    // Modo "Axel en casa": si hoy Familia te dejó cuidándolo (no hay jardín), se ofrece poca energía.
    // No se pone solo: elegís vos; "No" no lo vuelve a preguntar hoy.
    const cuida = !VER.hoyArea && !dd && !localStorage.getItem(`cuida-ofrecido:${hoy()}`)
      ? d.todas.find(t => t.origen?.clave === `familia:cuida:${hoy()}` && !hecha(t) && !t.enPapelera) : null;
    const ofrecerEnergia = cuida ? h('div', { class: 'tp-dd' }, h('span', {}, `Hoy: ${cuida.titulo.replace(/^Cuidar/, 'cuidás').replace(/ \(no hay jardín\)$/, '')} todo el día. ¿Pasás el día a poca energía? Tus hábitos van en su versión mínima.`),
      boton('Sí, poca energía', async () => { await ponerPocaEnergia(ctx); ctx.aviso('Poca energía: hábitos en versión mínima'); E.redibujar(); }), ' ',
      boton('No', () => { localStorage.setItem(`cuida-ofrecido:${hoy()}`, '1'); E.redibujar(); })) : null;
    if (!VER.hoyArea) cambioDeLaSemana(ctx).then(c => { if (c) { cambioEl.hidden = false; cambioEl.replaceChildren(h('span', {}, 'Esta semana cambiás: ', h('b', {}, c))); } });
    const lista = [
      cambioEl,
      ofrecerEnergia,
      dd ? h('div', { class: 'tp-dd' }, h('span', {}, dd === 'caido' ? 'Día caído: hoy solo lo obligatorio y los hábitos en mínima' : 'Poca energía: los hábitos van en su versión mínima'), boton('Cambiar', () => abrirDiaDificil(E, () => d))) : null,
      reubicar.length ? grupo('hoy:reubicar', 'PARA REUBICAR', reubicar.length, reubicar.map(t => fila(t, { sub: t.paraReubicar < hoy() ? 'Quedó de un día difícil: abrila y elegí cuándo' : 'Hoy no va: abrila o arrastrala en Próximos' }))) : null,
      fam3.length ? grupo('hoy:familia3', 'LAS 3 DE LA FAMILIA', null, fam3.map(t => fila(t, { sub: `${t.familia3.principal ? 'La principal de la familia · ' : ''}Elegida en la revisión del viernes` })), 'fam3') : null,
      las3.length ? grupo('hoy:semana', '★ TUS 3 DE LA SEMANA', null, las3.map(t => fila(t, { sub: `${t.semana.principal ? 'La principal · ' : ''}Terminada cuando: ${t.semana.terminada}` }))) : null,
      // Cada grupo se pliega tocando su título (pedido de Matias) y se recuerda.
      bandaIndispensables(indis, ahora),
      vencT.length ? grupo('hoy:vencidas', 'Vencidas', vencT.length, vencT.map(filaV), 'r') : null,
      momentos.map(([k, t]) => (en(k).length ? grupo(`hoy:${k || 'hoy'}`, t, null, en(k).map(filaH)) : null)),
      hechasT.length && !filtroActivo() ? grupo('hoy:hechas', 'Completadas', hechasT.length, hechasT.map(t => fila(t, { sub: nombreArea(t), etiqueta: null })), 'v') : null,
      !vencT.length && !deHoyT.length && !indis.length ? vacio(`Nada para hoy${VER.hoyArea ? ` en ${nArea}` : ''}`, filtroActivo() ? 'Probá sacando algún filtro' : 'Disfrutá el día 🎉') : null,
    ];

    // Cómo vas hoy
    const queda = deHoyL.reduce((s, t) => s + (Number(t.duracion) || 0), 0);
    const prox = deHoyL.find(t => t.hora && t.hora >= ahora);
    const vieja = ordenar(pend.filter(vencida))[0];
    const pend2 = total - hechas.length;
    const como = cv(anillo(hechas.length, Math.max(total, 1)), [
      ['Hecho', `${total ? Math.round(hechas.length / total * 100) : 0} %`, `te queda${pend2 === 1 ? '' : 'n'} ${pend2} tarea${pend2 === 1 ? '' : 's'}`],
      ['Te queda', queda ? duracionCorta(queda) : '—', queda ? 'tiempo estimado' : 'sin duración cargada'],
      ['Próxima con hora', prox ? prox.hora : '—', prox ? prox.titulo : 'nada con hora'],
      ['Vencida más vieja', vieja ? `${diasEntre(vieja.fecha, hoy())} día${diasEntre(vieja.fecha, hoy()) === 1 ? '' : 's'}` : '—', vieja ? vieja.titulo : 'al día'],
    ]);

    // Por área: tocar una filtra todo; "Ver todas ×" lo saca.
    const todasP = pendientes();
    const filaArea = (id, nombre, icono, siempre = true) => {
      const v = todasP.filter(t => (t.areaId || '_bandeja') === id && vencida(t)).length;
      const hy = todasP.filter(t => (t.areaId || '_bandeja') === id && deHoy(t)).length;
      if (!siempre && !v && !hy) return null;
      return h('div', { class: `tp-f tp-area-f${VER.hoyArea === id ? ' sel' : ''}`, role: 'button', tabindex: '0', onclick: () => { VER.hoyArea = VER.hoyArea === id ? '' : id; E.redibujar(); pintarFiltros(); } },
        ic(icono), h('span', { class: 'tp-tx' }, nombre), tag(v ? `${v} vencida${v > 1 ? 's' : ''}` : '', 'r'), tag(hy ? `${hy} hoy` : '', 'a'), !v && !hy ? tag('al día', 'v') : null);
    };
    const porArea = [...areasActivas().map(a => filaArea(a.id, a.nombre, a.icono || 'carpeta')), filaArea('_bandeja', 'Bandeja', 'bandeja', false)];

    // Lo que viene
    // Sin los bloqueos fijos de Tu base (dormir, comidas, trabajo): se repiten todos los días y tapaban lo importante.
    const vienen = porFecha(ordenar(pend.filter(t => t.fecha > hoy() && !esFijo(t)))).slice(0, 10);

    return grid([
      card({ c: 8, r: 8, titulo, sub: VER.hoyArea ? `Solo las tareas de ${nArea}` : 'Por momento del día', clase: 'tp-lista', link: h('span', { class: 'tp-a-g' }, boton('Día difícil', () => abrirDiaDificil(E, () => d), 'Poca energía o día caído'), ' · ', boton('Cerrar el día', () => abrirCierreDia(E, () => d), 'Lo que quedó: ¿mañana o la semana que viene?')),
        extra: [agregar({ fecha: hoy(), ...(VER.hoyArea && VER.hoyArea !== '_bandeja' ? { areaId: VER.hoyArea } : {}) }, 'Agregar una tarea para hoy… (Enter)'), chipsFiltro()], cuerpo: lista }),
      card({ c: 4, r: 1, titulo: VER.hoyArea ? `Cómo vas en ${nArea}` : 'Cómo vas hoy', cuerpo: como, clase: 'tp-cvc tp-comp' }),
      card({ c: 4, r: 2, titulo: 'Por área', sub: VER.hoyArea ? `Mostrando solo ${nArea}` : 'Tocá una para ver solo esas', clase: 'tp-comp',
        link: VER.hoyArea ? boton('Ver todas ×', () => { VER.hoyArea = ''; E.redibujar(); pintarFiltros(); }) : null, cuerpo: porArea }),
      card({ c: 4, r: 5, titulo: 'Lo que viene', sub: VER.hoyArea ? `En ${nArea}` : 'Para que no te agarre de sorpresa', link: enlace('Semana →', '#/tareas/proximos'),
        cuerpo: vienen.length ? vienen.map(t => fila(t, { sub: aclaracion(t) })) : mini('Nada en los próximos días.') }),
    ]);
  }

  // ─────────────────────────────────────────────────────────────
  // Próximos: la semana en columnas (se arrastra de un día a otro) + sin fecha y atrasadas
  // ─────────────────────────────────────────────────────────────
  function vistaProximos() {
    const lunes = sumarDias(inicioSemana(hoy()), VER.semana * 7);   // sábado a viernes
    const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
    const pend = conFiltro(pendientes());
    // Lo hecho no se ve en el día (pedido de Matias): solo se cuenta abajo, "✓ 3 hechas".
    const delDia = (df) => porFecha(ordenar(pend.filter(t => t.fecha === df && !(df < hoy()))));
    const hechasDia = (df) => (df === hoy() ? hechasHoy() : d.tareas.filter(t => hecha(t) && t.completada && isoDe(msHecha(t)) === df)).filter(t => !t.padreId).length;
    const soltar = (df) => ({
      ondragover: (e) => { if (e.dataTransfer.types.includes('text/x-tarea')) { e.preventDefault(); e.currentTarget.classList.add('destino'); } },
      ondragleave: (e) => e.currentTarget.classList.remove('destino'),
      ondrop: async (e) => {
        e.preventDefault(); e.currentTarget.classList.remove('destino');
        const t = d.tarea(e.dataTransfer.getData('text/x-tarea'));
        if (!t || t.fecha === df) return;
        const antes = t.fecha || '';
        await m.cambiarFecha(t, df);
        ctx.aviso(`"${t.titulo}" pasó al ${DIAS[fechaDe(df).getDay()]} ${fechaDe(df).getDate()}`, { accion: 'Deshacer', alTocar: () => m.cambiarFecha({ ...t, fecha: df }, antes), duracion: 6000 });
      },
    });
    try { if (sessionStorage.getItem('abrir-revision')) { sessionStorage.removeItem('abrir-revision'); setTimeout(() => abrirRevision(E, () => d, { areas: areasActivas() }), 400); } } catch {}
    // Cada día hora por hora (como Mi día): lo que tiene hora en su bloque y lo libre en verde.
    const aMinT = (x) => { const [a1, b1] = String(x).split(':').map(Number); return a1 * 60 + (b1 || 0); };
    const semana = h('div', { class: 'tp-semana as-tl-semana' }, h('div', { class: 'tp-dia as-tl-col as-eje' }, h('span', {}, '\u00a0'), ejeHoras(h), h('div', { class: 'as-tl-sin' })), dias.map(df => {
      const f = fechaDe(df);
      const items = delDia(df);
      const sinH = items.filter(t => !t.hora && !String(t.origen?.clave || '').startsWith('base:')), conH = items.filter(t => t.hora);
      return h('div', { class: `tp-dia as-tl-col${df === hoy() ? ' hoy' : ''}${df < hoy() ? ' pas' : ''}`, ...soltar(df) },
        h('span', {}, DIAS_C[f.getDay()], h('b', {}, String(f.getDate()))),
        // Los fijos de Tu base salen de ahí (también en días pasados); el resto, de las tareas con hora.
        lineaDia(h, { esHoy: df === hoy(), items: [...fijosDelDia(df), ...conH.filter(t => !String(t.origen?.clave || '').startsWith('base:')).map(t => ({ ini: aMinT(t.hora), dur: t.habito && t.fecha === hoy() ? duracionHoy(t) : Number(t.duracion) || 30, titulo: t.habito && t.fecha === hoy() ? tituloHoy(t) : t.titulo, hecha: hecha(t),
          tipo: t.aviso ? 'bloqueo' : t.semana ? 'estrella' : esFam3(t) || t.origen?.modulo === 'familia' ? 'familia' : 'tarea', alTocar: () => E.abrir(t) }))] }),
        // Lo que no tiene hora va abajo del día.
        h('div', { class: 'as-tl-sin' }, sinH.map(t => h('div', {
          class: `tp-ev ${colorDe(t.areaId)}${hecha(t) ? ' hecha' : ''}`, draggable: hecha(t) ? null : 'true', 'data-id': t.id, title: t.titulo,
          onclick: () => E.abrir(t), ondragstart: (e) => { e.dataTransfer.setData('text/x-tarea', t.id); e.dataTransfer.effectAllowed = 'move'; },
        }, t.semana ? '★ ' : '', esFam3(t) ? h('b', { class: 'tp-fam3-ev' }, '★ ') : null, t.titulo)),
        hechasDia(df) ? h('div', { class: 'tp-dia-hechas' }, `✓ ${hechasDia(df)} hecha${hechasDia(df) === 1 ? '' : 's'}`) : null));
    }));
    const f1 = fechaDe(dias[0]), f7 = fechaDe(dias[6]);
    const rango = VER.semana === 0 ? 'Esta semana' : `${f1.getDate()} ${MES_C[f1.getMonth()]} al ${f7.getDate()} ${MES_C[f7.getMonth()]}`;
    const nav = h('span', { class: 'tp-a-g' }, btn('★ Armar la semana', () => abrirArmarSemana(E, () => d, { areas: areasActivas(), alTerminar: () => { VER.semana = 1; E.redibujar(); } }), { clase: 'p', titulo: 'El viernes: elegir las 3 de la semana y ubicarlas' }), ' ',
      boton('‹ Semana anterior', () => { VER.semana--; E.redibujar(); }), ' · ',
      VER.semana ? [boton('Hoy', () => { VER.semana = 0; E.redibujar(); }), ' · '] : null,
      boton('Siguiente ›', () => { VER.semana++; E.redibujar(); }));
    // Sin fecha y atrasadas: vencidas + las sueltas de cada área que no tienen fecha.
    const atrasadas = porFecha(ordenar(pend.filter(vencida)));
    const sinFecha = principales(pend.filter(t => !t.fecha && t.areaId && !t.proyectoId));
    return grid([
      card({ c: 9, r: 8, titulo: VER.semana === 0 ? 'Semana' : `Semana · ${rango}`, sub: 'Arrastrá una tarea a otro día para moverla', link: nav, cuerpo: [chipsFiltro(), semana], clase: 'tp-lista' }),
      card({ c: 3, r: 8, titulo: 'Sin fecha y atrasadas', sub: 'Para ubicar en la semana',
        cuerpo: atrasadas.length || sinFecha.length ? [...atrasadas.map(t => fila(t, { sub: nombreArea(t), arrastrable: true })), ...sinFecha.map(t => fila(t, { sub: nombreArea(t), arrastrable: true }))] : mini('Nada sin ubicar. Vas bien.') }),
    ]);
  }

  // ─────────────────────────────────────────────────────────────
  // Área
  // ─────────────────────────────────────────────────────────────
  function bloqueHechas(ts, proys) {
    const veces = ts.flatMap(t => vecesHecha(t).map(ms => ({ t, ms, dia: isoDe(ms) })));
    const modos = [['semana', 'Semana'], ['lista', 'Lista'], ['calendario', 'Calendario'], ['proyecto', 'Por carpeta']];
    const chips = h('div', { class: 'tp-chips tp-hchips' }, modos.map(([k, n]) => h('button', { type: 'button', class: `tp-chip${VER.hechas === k ? ' on' : ''}`, onclick: () => { VER.hechas = k; E.redibujar(); } }, n)));
    let cuerpo;
    if (VER.hechas === 'lista') {
      const ult = [...veces].sort((a, b) => b.ms - a.ms).slice(0, 25);
      cuerpo = ult.length ? ult.map(x => fila(x.t, { sub: d.proyecto(x.t.proyectoId)?.nombre || '', etiqueta: [textoHace(diasEntre(x.dia, hoy())), 'g'] })) : mini('Todavía no cerraste nada acá.');
      // Las que se repiten siguen pendientes: igual se ven tachadas (es una vez hecha).
      if (ult.length) for (const el of cuerpo) el.classList.add('hecha');
    } else if (VER.hechas === 'calendario') {
      // Últimas 8 semanas, un cuadrito por día (más claro = más hechas).
      const inicio = sumarDias(hoy(), -55 - ((new Date().getDay() + 6) % 7) + 6);
      const celdas = [];
      for (let i = 0; i < 56; i++) {
        const dia = sumarDias(inicio, i), n = veces.filter(x => x.dia === dia).length;
        celdas.push(h('i', { class: `h${Math.min(n, 4)}${dia > hoy() ? ' fut' : ''}`, title: `${textoFecha(dia)}: ${n} hecha${n === 1 ? '' : 's'}` }));
      }
      cuerpo = [h('div', { class: 'tp-hcal' }, celdas),
        h('div', { class: 'tp-leyenda' }, h('span', {}, 'Menos'), ['var(--tp-sup2)', '#2f4a3c', '#3f6e55', '#5a9a74', '#7fc79a'].map(c => h('i', { style: `background:${c}` })), h('span', {}, 'Más'))];
    } else if (VER.hechas === 'proyecto') {
      const filas = proys.map(p => {
        const del = ts.filter(t => t.proyectoId === p.id), hc = del.filter(hecha).length, tot = del.length;
        return h('div', { class: 'tp-f' }, h('span', { class: 'tp-tx' }, p.nombre), h('span', { class: 'tp-der' }, `${hc} hecha${hc === 1 ? '' : 's'}`));
      });
      cuerpo = filas.length ? filas : mini('Sin carpetas.');
    } else {
      const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy(), i - 6));
      const ns = dias.map(df => veces.filter(x => x.dia === df).length), max = Math.max(1, ...ns);
      cuerpo = h('div', { class: 'tp-cols' }, dias.map((df, i) => h('div', { class: 'tp-co', title: `${textoFecha(df)}: ${ns[i]} hecha${ns[i] === 1 ? '' : 's'}` },
        h('i', { class: df === hoy() ? 'on' : '', style: `height:${Math.round(ns[i] / max * 85)}%;animation-delay:${i * 50}ms` }),
        h('small', {}, DIAS_C[fechaDe(df).getDay()].slice(0, 1).toUpperCase()))));
    }
    const sub = { semana: 'Cuántas cerraste cada día', lista: 'Las últimas, con su fecha', calendario: 'Últimas 8 semanas, un cuadrito por día', proyecto: 'Cuántas cerraste en cada carpeta' }[VER.hechas];
    return { sub, chips, cuerpo };
  }

  // ── Área: las carpetas (proyectos) funcionan como separadores que agrupan tareas (pedido de Matias). ──
  // Arriba las sueltas, después cada carpeta con sus tareas y sus subcarpetas (corridas, con una línea
  // del color de la madre). Lo completado no queda en la carpeta: va a Completadas, al final.
  // Una carpeta nunca se va sola: vacía queda como una línea fina.
  function vistaArea(id) {
    const a = d.area(id);
    if (!a) return null;
    const proys = proyectosDe(id);
    const enArea = new Set(proys.map(p => p.id));
    const madreDe = (p) => (p.padreId && enArea.has(p.padreId) ? p.padreId : '');   // madre borrada o archivada = arriba de todo
    const hijasDe = (pid) => proys.filter(p => madreDe(p) === pid);
    const raices = hijasDe('');
    const pf = enArea.has(VER.proy[id]) ? VER.proy[id] : '';
    const carpetaAbierta = d.proyecto(pf);
    const ord = (ts) => (VER.ordenFecha ? ordenar(ts) : ordenarManual(ts));
    // Sin los bloqueos fijos de Tu base (dormir, cena, trabajo de 14 días): llenaban la lista del área.
    // Se siguen viendo donde importan: Hoy, Semana y Mi día.
    const todas = principales(d.tareas.filter(t => t.areaId === id && !esFijo(t)));
    const pend = todas.filter(t => !hecha(t));
    const pendDe = (pid) => conFiltro(pend.filter(t => (t.proyectoId || '') === pid));
    // Pendientes de una carpeta contando sus subcarpetas (para el número y para saber si está vacía).
    const totalDe = (pid) => pendDe(pid).length + hijasDe(pid).reduce((n, x) => n + totalDe(x.id), 0);
    const vencDe = (pid) => pend.some(t => t.proyectoId === pid && vencida(t)) || hijasDe(pid).some(x => vencDe(x.id));
    const general = pendDe('');
    const prog = ordenar((d.programadas || []).filter(t => t.areaId === id && !t.padreId && (!filtroActivo() || pasa(t, d))));
    const hechasHoyA = hechasHoy().filter(t => t.areaId === id && !t.padreId);
    // En la PC (mouse) las pendientes se arrastran a otra carpeta o arriba de todo, y las carpetas
    // se arrastran adentro de otra. En el celular no: arrastrar con el dedo choca con deslizar la pantalla.
    const conMouse = matchMedia('(pointer: fine)').matches;
    const filaA = (t) => fila(t, { arrastrable: conMouse && !hecha(t) && !t.copiaRepe });
    const destino = (els, proyectoId) => { if (conMouse) for (const el of els) soltarEnProyecto(el, proyectoId); return els; };
    const claveP = (p) => `area:${id}:p:${p.id}`;
    const icCarpeta = (p, abierta = true) => { const i = ic(p.icono && p.icono !== 'proyecto' ? p.icono : 'carpeta'); const c = colorCarpeta(p); if (c) i.style.color = c; i.classList.add('tp-pic'); if (!abierta) i.classList.add('vacia'); return i; };

    // Una carpeta: su línea (separador) y debajo sus tareas y subcarpetas.
    function carpeta(p, nivel = 0, colorMadre = '') {
      const tareas = pendDe(p.id), subs = hijasDe(p.id), n = totalDe(p.id);
      if (filtroActivo() && !n) return [];
      const vacia = !n;
      const clave = claveP(p), pleg = !vacia && E.plegado(clave);
      const cuerpo = vacia ? null : h('div', { class: `tp-pcuerpo${pleg ? ' plegado' : ''}${nivel ? ' tp-psub' : ''}`, style: `--pc:${colorCarpeta(p) || 'var(--tp-linea2)'};--pm:${colorMadre || 'var(--tp-linea2)'}` },
        ord(tareas).map(filaA), subs.flatMap(x => carpeta(x, nivel + 1, colorCarpeta(p))));
      const acc = (texto, titulo, alTocar) => h('button', { type: 'button', class: 'tp-pacc', title: titulo, 'aria-label': titulo, onclick: (e) => { e.stopPropagation(); alTocar(); } }, texto);
      // La flechita pliega y despliega; el resto de la línea abre la carpeta sola.
      const flecha = vacia ? h('span', { class: 'tp-pflecha-vacia' }) : h('button', {
        type: 'button', class: 'tp-pflecha', 'aria-expanded': String(!pleg), 'aria-label': `Plegar o desplegar ${p.nombre}`, title: 'Plegar / desplegar',
        onclick: (e) => { e.stopPropagation(); const x = !cab.classList.contains('plegado'); cab.classList.toggle('plegado', x); cuerpo.classList.toggle('plegado', x); flecha.setAttribute('aria-expanded', String(!x)); E.plegar(clave); },
      }, ic('flecha'));
      const cab = h('div', {
        class: `tp-pcab${pleg ? ' plegado' : ''}${vacia ? ' vacia' : ''}${nivel ? ' sub' : ''}`, role: 'button', tabindex: '0', title: `Abrir ${p.nombre}`, 'data-carpeta': p.id, style: nivel ? `--pm:${colorMadre || 'var(--tp-linea2)'}` : null,
        onclick: () => abrirSola(p),
        onkeydown: (e) => { if (e.key === 'Enter' && e.target === cab) abrirSola(p); },
      }, flecha, icCarpeta(p, !vacia), h('b', {}, p.nombre),
      h('span', { class: `tp-mini${vencDe(p.id) ? ' tp-rojo' : ''}` }, vacia ? 'vacía' : String(n)),
      h('span', { class: 'tp-pacciones' }, acc('···', 'Opciones de la carpeta', () => E.opcionesCarpeta(p))));
      if (conMouse) arrastrarCarpeta(cab, p);
      return [...destino([cab], p.id), ...(cuerpo ? destino([cuerpo], p.id) : [])];
    }
    const abrirSola = (p) => { VER.proy[id] = p.id; E.redibujar(); };
    // Arrastrar una carpeta y soltarla sobre otra la mete adentro (con Deshacer).
    function arrastrarCarpeta(cab, p) {
      cab.draggable = true;
      cab.addEventListener('dragstart', (e) => { e.stopPropagation(); e.dataTransfer.setData('text/x-carpeta', p.id); e.dataTransfer.effectAllowed = 'move'; });
      cab.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-carpeta')) { e.preventDefault(); cab.classList.add('destino'); } });
      cab.addEventListener('dragleave', () => cab.classList.remove('destino'));
      cab.addEventListener('drop', async (e) => {
        const otra = e.dataTransfer.getData('text/x-carpeta');
        if (!otra) return;
        e.preventDefault(); e.stopPropagation(); cab.classList.remove('destino');
        const x = d.proyecto(otra); if (!x || x.id === p.id) return;
        const antes = x.padreId || '';
        if (await m.moverCarpeta(x.id, p.id) === false) { ctx.aviso('No se puede meter una carpeta dentro de una suya.'); return; }
        ctx.aviso(`"${x.nombre}" quedó dentro de ${p.nombre}`, { accion: 'Deshacer', alTocar: () => m.moverCarpeta(x.id, antes), duracion: 6000 });
      });
    }

    const lista = [];
    if (carpetaAbierta) {
      // La carpeta sola: su nota arriba, sus tareas, sus subcarpetas y lo que completaste en ella.
      const nota = h('div', { class: `tp-pnota${carpetaAbierta.nota ? '' : ' vacia'}`, role: 'button', tabindex: '0', title: 'Editar la nota', onclick: () => E.notaCarpeta(carpetaAbierta) },
        carpetaAbierta.nota || 'Agregar una nota (objetivo, links, datos)…');
      lista.push(nota, ...destino([h('div', { class: 'tp-psueltas' }, ord(pendDe(pf)).map(filaA))], pf), ...hijasDe(pf).flatMap(x => carpeta(x, 1, colorCarpeta(carpetaAbierta))));
      if (!totalDe(pf)) lista.push(mini('Sin pendientes en esta carpeta.'));
      const deEsta = new Set([pf]); const sumar = (pid) => hijasDe(pid).forEach(x => { deEsta.add(x.id); sumar(x.id); }); sumar(pf);
      const hechasC = todas.filter(t => hecha(t) && deEsta.has(t.proyectoId)).sort((x, y) => msHecha(y) - msHecha(x)).slice(0, 30);
      if (hechasC.length) lista.push(grupo(`area:${id}:p:${pf}:hechas`, 'Completadas', hechasC.length, hechasC.map(filaA), 'v'));
    } else {
      // Las sueltas, sin título: son la primera parte de la lista.
      if (general.length) lista.push(...destino([h('div', { class: 'tp-psueltas' }, ord(general).map(filaA))], ''));
      else if (conMouse && proys.length) lista.push(destino([h('div', { class: 'tp-soltar-general' }, 'Soltá acá para dejarla sin carpeta')], '')[0]);
      for (const p of raices) lista.push(...carpeta(p));
      if (prog.length) lista.push(grupo(`area:${id}:prog`, 'Programadas', prog.length, prog.map(filaA)));
      if (hechasHoyA.length && !filtroActivo()) lista.push(grupo(`area:${id}:hechas`, 'Completadas', hechasHoyA.length, hechasHoyA.map(filaA), 'v'));
    }
    if (!lista.length) lista.push(vacio(filtroActivo() ? 'Nada con este filtro' : 'Nada pendiente', filtroActivo() ? 'Probá sacando algún filtro' : `Todo al día en ${a.nombre}`));

    // Plegar / desplegar todas las carpetas con contenido.
    const plegables = proys.filter(p => totalDe(p.id));
    const algunaAbierta = plegables.some(p => !E.plegado(claveP(p)));
    const plegarTodo = plegables.length && !carpetaAbierta ? btn(algunaAbierta ? 'Plegar todo' : 'Desplegar todo', () => {
      for (const p of plegables) if (E.plegado(claveP(p)) === algunaAbierta) E.plegar(claveP(p));
      E.redibujar();
    }, { icono: 'flecha', titulo: 'Pliega o despliega todas las carpetas' }) : null;

    const venc = ordenar(pend.filter(vencida));
    const delMes = todas.filter(t => hechaHace(t, 30));
    const prox = ordenar(pend.filter(t => t.fecha >= hoy()))[0];
    const como = cv(anillo(delMes.length, delMes.length + pend.length), [
      ['Pendientes', String(pend.length), `${proys.length} carpeta${proys.length === 1 ? '' : 's'}`],
      ['Vencidas', String(venc.length), venc[0] ? venc[0].titulo : 'al día'],
      ['Lo próximo', prox ? (cuando(prox)?.[0] || '—') : '—', prox ? prox.titulo : 'sin fechas'],
      ['Hechas', String(delMes.length), 'este mes'],
    ]);
    // Índice en árbol: tocar una carpeta la abre sola; la flechita muestra u oculta sus subcarpetas (se recuerda).
    const filaIndice = (p, nivel) => {
      const subs = hijasDe(p.id), clave = `area:${id}:i:${p.id}`, pleg = subs.length && E.plegado(clave);
      const flecha = subs.length ? h('button', { type: 'button', class: `tp-pflecha${pleg ? ' plegado' : ''}`, 'aria-expanded': String(!pleg), 'aria-label': `Mostrar u ocultar las carpetas de ${p.nombre}`,
        onclick: (e) => { e.stopPropagation(); E.plegar(clave); E.redibujar(); } }, ic('flecha')) : h('span', { class: 'tp-pflecha-vacia' });
      return [destino([h('div', { class: `tp-f tp-area-f tp-indice${pf === p.id ? ' sel' : ''}`, style: `padding-left:${nivel * 16}px`, role: 'button', tabindex: '0', title: `Abrir ${p.nombre}`,
        onclick: () => abrirSola(p), onkeydown: (e) => { if (e.key === 'Enter' && e.target.classList.contains('tp-indice')) abrirSola(p); } },
      flecha, icCarpeta(p, totalDe(p.id) > 0), h('span', { class: 'tp-tx' }, p.nombre), vencDe(p.id) ? tag('vencidas', 'r') : null, h('span', { class: 'tp-der' }, String(totalDe(p.id) || '')))], p.id)[0],
      ...(pleg ? [] : subs.flatMap(x => filaIndice(x, nivel + 1)))];
    };
    const indice = proys.length ? raices.flatMap(p => filaIndice(p, 0)) : mini('Todavía no hay carpetas. Tocá + para crear una.');
    const nuevaC = boton('+ Nueva', () => E.nuevaCarpeta(id, pf), pf ? 'Nueva carpeta adentro' : 'Nueva carpeta');
    const hb = bloqueHechas(todas, proys);
    const ruta = []; for (let x = carpetaAbierta, i = 0; x && i < 10; x = d.proyecto(madreDe(x)), i++) ruta.unshift(x.nombre);
    const base = { areaId: id, ...(pf ? { proyectoId: pf } : {}) };
    return grid([
      card({ c: 8, r: 8, titulo: pf ? `${a.nombre} › ${ruta.join(' › ')}` : a.nombre, clase: 'tp-lista',
        sub: pf ? `${totalDe(pf)} pendiente${totalDe(pf) === 1 ? '' : 's'}` : `${pend.length} pendiente${pend.length === 1 ? '' : 's'}${venc.length ? ` · ${venc.length} vencida${venc.length > 1 ? 's' : ''}` : ''}`,
        link: pf ? h('span', { class: 'tp-cab-acc' }, boton('···', () => E.opcionesCarpeta(carpetaAbierta), 'Opciones de la carpeta'), boton('Ver todo ×', () => { VER.proy[id] = ''; E.redibujar(); }))
          : boton('···', () => E.opcionesArea(a), 'Opciones del área'),
        extra: [herr(agregar(base, `Agregar una tarea en ${carpetaAbierta?.nombre || a.nombre}… (Enter)`),
          btn(VER.ordenFecha ? 'Por fecha ✓' : 'Ordenar por fecha', () => { VER.ordenFecha = !VER.ordenFecha; E.redibujar(); }, { icono: 'semana', clase: VER.ordenFecha ? 'on' : '', titulo: 'Ordena por fecha dentro de cada carpeta; las carpetas se mantienen' }), plegarTodo), chipsFiltro()],
        cuerpo: lista }),
      card({ c: 4, r: 1, titulo: `Cómo vas en ${a.nombre}`, cuerpo: como, clase: 'tp-cvc tp-comp' }),
      card({ c: 4, r: 3, titulo: 'Carpetas', sub: 'Tocá una para abrirla sola', clase: 'tp-comp', link: nuevaC, cuerpo: indice }),
      card({ c: 4, r: 4, titulo: 'Hechas', sub: hb.sub, extra: hb.chips, cuerpo: hb.cuerpo }),
    ]);
  }

  // ─────────────────────────────────────────────────────────────
  // Bandeja
  // ─────────────────────────────────────────────────────────────
  const edad = (t) => (t.creado ? Math.max(0, Math.floor((Date.now() - t.creado) / 86_400_000)) : 0);
  const DESDE = { finanzas: 'Finanzas', bitacora: 'Bitácora', widget: 'Widget', celular: 'Celular', pc: 'PC' };
  const desde = (t) => DESDE[t.origen?.modulo] || DESDE[t.desde] || '';
  // Sugerencia de área: la que tiene más tareas con palabras en común.
  function sugerirArea(t) {
    const palabras = (s) => normal(s).split(/[^a-z0-9ñ]+/).filter(p => p.length > 3);
    const mias = new Set(palabras(t.titulo));
    if (!mias.size) return null;
    let mejor = null, puntos = 0;
    for (const a of areasActivas()) {
      const p = d.tareas.filter(x => x.areaId === a.id).reduce((s, x) => s + palabras(x.titulo).filter(w => mias.has(w)).length, 0);
      if (p > puntos) { puntos = p; mejor = a; }
    }
    return mejor;
  }

  function vistaBandeja() {
    const items = principales(pendientes().filter(t => !t.areaId)).sort((a, b) => edad(b) - edad(a));
    const ver = conFiltro(items);
    const viejas = items.filter(t => edad(t) > 7);
    const ordenadas = d.tareas.filter(t => t.ordenadaBandeja && Date.now() - t.ordenadaBandeja < 7 * 86_400_000).sort((a, b) => b.ordenadaBandeja - a.ordenadaBandeja);
    const filaB = (t) => {
      const e = edad(t), sug = sugerirArea(t);
      const sub = [desde(t) ? `Desde: ${desde(t)}` : '', sug ? `¿Va en ${sug.nombre}?` : ''].filter(Boolean).join(' · ');
      return fila(t, { sub, etiqueta: [textoHace(e), e > 7 ? 'r' : 'g'] });
    };
    return grid([
      card({ c: 8, r: 8, titulo: 'Bandeja', sub: `${items.length} para ordenar${viejas.length ? ` · ${viejas.length} con más de 7 días` : ''}`, clase: 'tp-lista',
        extra: [herr(agregar({}, 'Agregar una tarea en Bandeja… (Enter)'), btn('Ordenar de a una', () => ordenarDeAUna(items), { icono: 'bandeja', clase: 'p', titulo: 'Te muestra una por vez para decidir qué hacer' })), chipsFiltro()],
        cuerpo: ver.length ? grupo('bandeja:para', 'Para ordenar', ver.length, ver.map(filaB)) : vacio(filtroActivo() ? 'Nada con este filtro' : 'Bandeja en cero', filtroActivo() ? 'Probá sacando algún filtro' : 'Todo ordenado') }),
      card({ c: 4, r: 1, titulo: 'Cómo va la Bandeja', clase: 'tp-cvc tp-comp', cuerpo: cv(null, [
        ['Para ordenar', String(items.length), 'en total'],
        ['Más de 7 días', String(viejas.length), viejas[0]?.titulo || 'ninguna'],
        ['La más vieja', items.length ? `hace ${edad(items[0])} d` : '—', ''],
        ['Ordenadas', String(ordenadas.length), 'esta semana'],
      ]) }),
      card({ c: 4, r: 3, titulo: 'Hace más de 7 días', sub: 'Conviene decidir qué hacer con estas', clase: 'tp-comp',
        cuerpo: viejas.length ? viejas.map(t => h('div', { class: 'tp-f tp-t', role: 'button', tabindex: '0', onclick: () => E.abrir(t) }, h('span', { class: 'tp-tx' }, t.titulo, h('small', {}, `Anotada hace ${edad(t)} días${desde(t) ? ` · ${desde(t)}` : ''}`)), tag(`${edad(t)} d`, 'r'))) : mini('Ninguna. Vas bien.') }),
      card({ c: 4, r: 4, titulo: 'Ordenadas', sub: 'A dónde fue lo que sacaste de la Bandeja',
        cuerpo: ordenadas.length ? ordenadas.map(t => h('div', { class: 'tp-f tp-t', role: 'button', tabindex: '0', onclick: () => E.abrir(t) }, h('span', { class: 'tp-tx' }, t.titulo, h('small', {}, textoHace(Math.floor((Date.now() - t.ordenadaBandeja) / 86_400_000)))), tag(nombreLugar(t), 'a'))) : mini('Todavía nada. Usá "Ordenar de a una".') }),
    ]);
  }

  // Una tarea por vez: área (con la sugerida marcada), cuándo, y seguir.
  function ordenarDeAUna(items) {
    if (!items.length) { ctx.aviso('La Bandeja ya está en cero'); return; }
    const total = items.length;
    let i = 0, hechas = 0;
    const caja = h('div', { class: 'tp-uno-c' });
    const velo = h('div', { class: 'tp-uno', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ordenar la Bandeja de a una' }, caja);
    const cerrar = () => { velo.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', tecla);
    velo.addEventListener('click', (e) => { if (e.target === velo) cerrar(); });
    document.body.append(velo);

    function pintar() {
      if (i >= items.length) {
        const quedan = principales(d.tareas.filter(t => !t.areaId && !hecha(t))).length;
        caja.replaceChildren(h('div', { class: 'tp-uno-fin' }, h('b', {}, quedan ? 'Listo por ahora' : 'Bandeja en cero'), h('span', { class: 'tp-mini' }, quedan ? `Ordenaste ${hechas}. Te quedan ${quedan} que salteaste.` : `Ordenaste ${hechas}. Todo tiene su lugar.`)),
          h('div', { class: 'tp-uno-pie' }, h('button', { type: 'button', class: 'tp-btn p', onclick: cerrar }, 'Volver a la Bandeja')));
        return;
      }
      const t = items[i], e = edad(t), sug = sugerirArea(t);
      const sel = { area: sug?.id || '', fecha: '' };
      const opcion = (g, valor, texto, on, clase = '') => h('button', { type: 'button', class: `tp-btn${on ? ' on' : ''}${clase ? ` ${clase}` : ''}`, 'data-g': g, onclick: (ev) => {
        sel[g] = valor;
        for (const b of caja.querySelectorAll(`[data-g="${g}"]`)) b.classList.toggle('on', b === ev.currentTarget);
      } }, texto);
      const finde = sumarDias(hoy(), (5 - new Date().getDay() + 7) % 7 || 7);
      const seguir = async (accion) => {
        try {
          if (accion === 'hecha') { await m.completar(t); ctx.aviso('Hecha'); }
          else if (accion === 'borrar') { await m.eliminar('tareas', t.id); ctx.aviso('Borrada (está en la papelera)'); }
          else if (accion === 'mover') {
            if (!sel.area) { ctx.aviso('Elegí a qué área va'); return; }
            await m.guardarTarea(t.id, { ...t, areaId: sel.area, proyectoId: '', seccionId: '', ...(sel.fecha ? { fecha: sel.fecha } : {}), ordenadaBandeja: Date.now() });
            ctx.aviso(`Movida a ${d.area(sel.area)?.nombre || 'su área'}`);
          }
          if (accion !== 'saltar') hechas++;
        } catch (err) { ctx.aviso(err.message); return; }
        caja.querySelector('.tp-uno-card')?.classList.add('va');
        setTimeout(() => { i++; pintar(); }, 280);
      };
      caja.replaceChildren(
        h('div', { class: 'tp-uno-top' }, h('span', {}, `${i + 1} de ${total}`), h('span', { class: 'tp-barra' }, h('i', { class: 'v', style: `width:${Math.round(i / total * 100)}%` })), h('button', { type: 'button', class: 'tp-x', 'aria-label': 'Cerrar', onclick: cerrar }, '×')),
        h('div', { class: 'tp-uno-card' },
          h('div', { class: 'tp-uno-t' }, t.titulo),
          h('div', { class: 'tp-uno-s' }, `Anotada ${textoHace(e)}${desde(t) ? ` · desde ${desde(t)}` : ''}`, e > 7 ? [' ', tag('más de 7 días', 'r')] : null),
          h('div', { class: 'tp-fs' }, '¿A QUÉ ÁREA VA?'),
          h('div', { class: 'tp-op' }, areasActivas().map(a => opcion('area', a.id, sug?.id === a.id ? `${a.nombre} · sugerida` : a.nombre, sel.area === a.id, sug?.id === a.id ? 'sug' : ''))),
          h('div', { class: 'tp-fs' }, '¿CUÁNDO?'),
          h('div', { class: 'tp-op' }, opcion('fecha', hoy(), 'Hoy'), opcion('fecha', sumarDias(hoy(), 1), 'Mañana'), opcion('fecha', finde, 'Esta semana (viernes)'), opcion('fecha', '', 'Sin fecha', true))),
        h('div', { class: 'tp-uno-pie' },
          btn('Ya la hice', () => seguir('hecha')),
          btn('Borrar', () => seguir('borrar')),
          btn('Saltar', () => seguir('saltar')),
          btn('Mover y seguir →', () => seguir('mover'), { clase: 'p' })));
    }
    pintar();
  }

  // ─────────────────────────────────────────────────────────────
  // Filtro guardado: junta tareas de todas las áreas.
  // ─────────────────────────────────────────────────────────────
  function vistaFiltro(id) {
    const f = d.filtro(id);
    if (!f) return grid([card({ c: 12, r: 8, titulo: 'Filtro', cuerpo: vacio('Este filtro ya no existe') })]);
    const F = filtroDe(f);
    const ts = porFecha([...d.tareas, ...(F.proy?.includes('_prog') ? d.programadas || [] : [])].filter(t => !d.enOculto?.(t) && pasa(t, d, F)));
    const orden = f.orden || 'fecha';
    const ordenadas = orden === 'dur' ? [...ts].sort((a, b) => (Number(a.duracion) || 999) - (Number(b.duracion) || 999))
      : orden === 'creacion' ? [...ts].sort((a, b) => b.creado - a.creado)
        : orden === 'nombre' ? [...ts].sort((a, b) => a.titulo.localeCompare(b.titulo)) : ordenar(ts);
    const grupos = [...areasActivas(), ...d.areas.filter(a => a.sistema && !a.archivada), { id: '', nombre: 'Bandeja' }];
    const lista = grupos.map(a => { const del = ordenadas.filter(t => (t.areaId || '') === a.id); return del.length ? grupo(`filtro:${id}:${a.id}`, a.nombre, del.length, del.map(t => fila(t))) : null; });
    const desc = chipsDe(F, d).map(x => x[1]).join(' · ');
    const base = { ...(F.area?.length === 1 && F.area[0] !== '_bandeja' ? { areaId: F.area[0] } : {}), ...(F.etiq?.length ? { etiquetas: [...F.etiq] } : {}), ...(F.fecha === 'hoy' ? { fecha: hoy() } : {}) };
    return grid([
      card({ c: 12, r: 8, titulo: f.nombre, sub: `${ts.length} tarea${ts.length === 1 ? '' : 's'} de todas las áreas${desc ? ` · ${desc}` : ''}`, clase: 'tp-lista',
        extra: herr(agregar(base, 'Agregar una tarea… (Enter)'), btn('Borrar este filtro', async () => { if (await ctx.confirmar(`¿Borrar el filtro "${f.nombre}"?`, { si: 'Borrar', peligro: true })) { await m.borrarFiltro(f.id); ctx.aviso('Filtro borrado'); location.hash = '#/tareas/hoy'; } })),
        cuerpo: ts.length ? lista : vacio('Nada con este filtro', 'Todo al día') }),
    ]);
  }

  // ─────────────────────────────────────────────────────────────
  // Resumen (distribución "Tuya")
  // ─────────────────────────────────────────────────────────────
  function vistaResumen() {
    const todas = d.tareas.filter(t => !t.padreId || !d.tarea(t.padreId));
    const pend = pendientes();
    const venc = porFecha(ordenar(pend.filter(vencida)));
    const deHoyL = porFecha(ordenar(pend.filter(deHoy)));
    const veces = d.tareas.flatMap(t => vecesHecha(t).map(ms => ({ t, ms, dia: isoDe(ms) })));
    const semana = veces.filter(x => x.dia >= sumarDias(hoy(), -6)).length;
    const semanaAntes = veces.filter(x => x.dia >= sumarDias(hoy(), -13) && x.dia < sumarDias(hoy(), -6)).length;
    // Vencidas ayer: las de hoy que ya estaban atrasadas ayer (las pendientes y las que cerraste hoy).
    const ayer = sumarDias(hoy(), -1);
    const vencAyer = pend.filter(t => t.fecha && t.fecha < ayer).length + hechasHoy().filter(t => t.fecha && t.fecha < ayer).length;
    // Días para cerrar: de que se creó a que se hizo (últimos 30 días contra los 30 anteriores).
    const cierre = (desde, hasta) => {
      const L = d.tareas.filter(t => hecha(t) && t.creado && msHecha(t) && isoDe(msHecha(t)) >= sumarDias(hoy(), -desde) && isoDe(msHecha(t)) < sumarDias(hoy(), -hasta));
      return L.length ? L.reduce((s, t) => s + Math.max(0, (msHecha(t) - t.creado) / 86_400_000), 0) / L.length : null;
    };
    const c30 = cierre(30, -1), c60 = cierre(60, 30);
    const nm = (lab, val, del = '', col = '') => h('div', { class: 'tp-nm' }, h('span', { class: 'lab' }, lab), h('span', { class: 'big' }, val), h('span', { class: `tp-del ${col}`, style: del ? null : 'visibility:hidden' }, del || '0'));
    const signo = (n, dec = false) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${dec ? Math.abs(n).toFixed(1).replace('.', ',') : Math.abs(n)}`;
    const dV = venc.length - vencAyer, dH = semana - semanaAntes, dC = c30 != null && c60 != null ? c30 - c60 : 0;
    const nums = ctx.molde.panel({ clase: 'tp-card tp-nums', claseCuerpo: 'tp-cuerpo', ancho: 2, cuerpo: [
      nm('Vencidas', String(venc.length), dV ? signo(dV) : '', dV > 0 ? 'r' : 'v'),
      nm('Hoy', String(deHoyL.length)),
      nm('Hechas', String(semana), dH ? signo(dH) : '', dH >= 0 ? 'v' : 'r'),
      nm('Días cierre', c30 == null ? '—' : String(Math.round(c30)), Math.abs(dC) >= 0.1 ? signo(dC, true) : '', dC <= 0 ? 'v' : 'r')] });

    // Estado del mes
    const mes = hoy().slice(0, 7);
    const delMes = todas.filter(t => (t.fecha || '').slice(0, 7) === mes || (hecha(t) && isoDe(msHecha(t)).slice(0, 7) === mes));
    const aTiempo = delMes.filter(t => hecha(t) && (!t.fecha || isoDe(msHecha(t)) <= t.fecha)).length;
    const tarde = delMes.filter(hecha).length - aTiempo;
    const partes = [['A tiempo', aTiempo, 'var(--tp-verde)'], ['Tarde', tarde, 'var(--tp-laton)'], ['Pendientes', delMes.length - aTiempo - tarde, '#3a3d41']];
    const estado = card({ c: 3, r: 1, titulo: `Estado del mes · ${delMes.length} tarea${delMes.length === 1 ? '' : 's'}`, clase: 'tp-comp', cuerpo: [
      h('div', { class: 'tp-apil' }, partes.map(p => (p[1] ? h('i', { style: `flex:${p[1]};background:${p[2]}` }) : null))),
      h('div', { class: 'tp-ley' }, partes.map(p => h('span', { class: 'tp-mini' }, h('i', { style: `background:${p[2]}` }), p[0], ' ', h('b', {}, String(p[1]))))),
    ] });

    // Lo próximo
    const ahora = horaAhora();
    const proximas = porFecha(ordenar(pend.filter(t => !esFijo(t) && (t.fecha > hoy() || (deHoy(t) && !(t.hora && t.hora < ahora)))))).slice(0, 12);
    const filaProx = (t) => {
      const subs = d.hijas?.(t.id) || [];
      const c = cuando(t), a = d.area(t.areaId);
      return h('div', { class: 'tp-f tp-t', role: 'button', tabindex: '0', onclick: () => E.abrir(t) },
        h('span', { class: `tp-icoc ${colorDe(t.areaId)}` }, ic(a?.icono || 'bandeja')),
        h('span', { class: 'tp-tx' }, t.titulo, h('small', {}, `${nombreArea(t)} · ${c ? c[0] : ''}`)),
        h('span', { class: 'tp-der' }, subs.length ? `${subs.length} subtarea${subs.length === 1 ? '' : 's'}` : duracionCorta(t.duracion)));
    };
    const loProximo = card({ c: 4, r: 5, titulo: 'Lo próximo', sub: 'Los próximos días', link: enlace('Ver todo →', '#/tareas/proximos'), cuerpo: proximas.length ? proximas.map(filaProx) : mini('Nada en camino.') });

    // Tu día: reloj de 24 h + lista
    const conHora = deHoyL.filter(t => t.hora);
    const listaDia = [...deHoyL.filter(t => t.hora), ...deHoyL.filter(t => !t.hora), ...venc].map(t => {
      const esV = vencida(t);
      return fila(t, { sub: `${t.hora || 'sin hora'} · ${esV ? 'vencida' : nombreArea(t)}`, etiqueta: [duracionCorta(t.duracion), esV ? 'r' : colorDe(t.areaId)] });
    });
    const tuDia = card({ c: 5, r: 4, titulo: 'Tu día', sub: 'Cada arco es una tarea con hora · adentro, las vencidas', link: enlace('Mes →', '#/tareas/mes'),
      cuerpo: h('div', { class: 'tp-dia-g' }, relojDia(conHora, venc.length), h('div', {}, listaDia.length ? listaDia : mini('Nada para hoy.'))) });

    // Avance y desvío por área
    const avance = areasActivas().map(a => {
      const del = todas.filter(t => t.areaId === a.id && ((t.fecha || '').slice(0, 7) === mes || hechaHace(t, 30)));
      const hc = del.filter(hecha), tot = del.length, p = tot ? Math.round(hc.length / tot * 100) : 0;
      const atrasos = [...hc.filter(t => t.fecha).map(t => Math.max(0, diasEntre(t.fecha, isoDe(msHecha(t))))), ...del.filter(vencida).map(t => diasEntre(t.fecha, hoy()))];
      const atraso = atrasos.length ? atrasos.reduce((s, x) => s + x, 0) / atrasos.length : 0;
      return h('div', { class: 'tp-f tp-col' }, ic(a.icono || 'carpeta'), h('span', { class: 'tp-tx' }, a.nombre), h('span', { class: 'tp-der' }, h('b', {}, `${p} %`), ` · ${hc.length}/${tot}`),
        h('div', { class: 'tp-barra' }, h('i', { class: p < 50 ? 'r' : p < 70 ? '' : 'v', style: `width:${p}%` })),
        h('span', { class: 'tp-mini tp-entre' }, h('span', {}, 'Atraso promedio'), h('span', { class: atraso > 2 ? 'mal' : atraso > 1 ? 'am' : 'ok' }, `${atraso.toFixed(1).replace('.', ',')} días`)));
    });
    const avanceC = card({ c: 3, r: 3, titulo: 'Avance y desvío por área', sub: 'Hechas del mes y cuánto se atrasan', clase: 'tp-comp', cuerpo: avance.length ? avance : mini('Sin áreas.') });

    // Cuándo terminás: día de la semana × hora, últimos 30 días.
    const mapa = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const x of veces.filter(v => v.dia >= sumarDias(hoy(), -30))) { const f = new Date(x.ms); mapa[(f.getDay() + 6) % 7][f.getHours()]++; }
    const max = Math.max(1, ...mapa.flat());
    const calor = h('div', { class: 'tp-heat' }, ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((dn, i) => [h('span', { class: 'hd' }, dn), mapa[i].map((n, hh) => h('i', { class: `h${n ? Math.ceil(n / max * 4) : 0}`, title: `${dn} ${hh} h: ${n} hecha${n === 1 ? '' : 's'}` }))]),
      h('span', {}), Array.from({ length: 24 }, (_, k) => h('span', { class: 'hx' }, k % 6 === 0 ? `${k} h` : '')));
    const calorC = card({ c: 3, r: 2, titulo: 'Cuándo terminás tus tareas', sub: 'Por hora del día, últimos 30 días', cuerpo: calor });

    // Registro: vencidas, de hoy, las que vienen, sin fecha y las hechas (las más nuevas primero).
    const estadoDe = (t) => (hecha(t) ? ['Hecha', 'v'] : vencida(t) ? ['Vencida', 'r'] : deHoy(t) ? ['Hoy', 'a'] : t.fecha ? ['Programada', 'z'] : ['Sin fecha', 'g']);
    const filtrosReg = [['todas', 'Todas', () => true], ['venc', 'Vencidas', vencida], ['hoy', 'Hoy', deHoy], ['prog', 'Programadas', t => !hecha(t) && t.fecha > hoy()], ['hechas', 'Hechas', hecha]];
    const peso = (t) => (hecha(t) ? 4 : vencida(t) ? 0 : deHoy(t) ? 1 : t.fecha ? 2 : 3);
    const regTodas = [...todas, ...(d.programadas || []).filter(t => !t.padreId)].sort((a, b) => peso(a) - peso(b) || (peso(a) === 4 ? msHecha(b) - msHecha(a) : (a.fecha || '9').localeCompare(b.fecha || '9')));
    const fr = filtrosReg.find(x => x[0] === VER.registro) || filtrosReg[0];
    const reg = regTodas.filter(fr[2]).slice(0, 80);
    const fechaReg = (t) => { if (hecha(t)) { const f = new Date(msHecha(t)); return diasEntre(isoDe(msHecha(t)), hoy()) < 2 ? textoHace(diasEntre(isoDe(msHecha(t)), hoy())) : `${f.getDate()} ${MES_C[f.getMonth()]}`; } if (!t.fecha) return '—'; const n = diasEntre(hoy(), t.fecha); if (n <= 0) return textoHace(-n); const f = fechaDe(t.fecha); return n < 7 ? `${DIAS_C[f.getDay()]} ${f.getDate()}` : `${f.getDate()} ${MES_C[f.getMonth()]}`; };
    const exportar = () => {
      const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const csv = ['Tarea;Área;Carpeta;Fecha;Hora;Estado', ...regTodas.filter(fr[2]).map(t => [t.titulo, nombreArea(t), d.proyecto(t.proyectoId)?.nombre || '', t.fecha || '', t.hora || '', estadoDe(t)[0]].map(q).join(';'))].join('\n');
      const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })), download: `tareas-${hoy()}.csv` });
      document.body.append(a); a.click(); a.remove();
    };
    const registro = card({ c: 12, r: 3, titulo: 'Registro', sub: 'Vencidas, de hoy, las que vienen y las hechas', link: boton('Exportar', exportar, 'Bajar la lista como planilla (CSV)'),
      extra: h('div', { class: 'tp-chips' }, filtrosReg.map(([k, n, f]) => h('button', { type: 'button', class: `tp-chip${VER.registro === k ? ' on' : ''}`, onclick: () => { VER.registro = k; E.redibujar(); } }, `${n} ${regTodas.filter(f).length}`))),
      cuerpo: h('table', { class: 'tp-tabla' }, h('thead', {}, h('tr', {}, h('th', {}, 'Tarea'), h('th', {}, 'Área'), h('th', {}, 'Fecha'), h('th', {}, 'Estado'))),
        h('tbody', {}, reg.map(t => { const [e, c] = estadoDe(t); return h('tr', { onclick: () => E.abrir(t) }, h('td', {}, t.titulo), h('td', {}, nombreArea(t)), h('td', {}, fechaReg(t)), h('td', {}, tag(e, c))); }))) });

    return grid([nums, estado, loProximo, tuDia, avanceC, calorC, registro]);
  }

  function relojDia(conHora, nVenc) {
    const cx = 110, cy = 110, R = 86;
    const pt = (a, r) => { const t = (a / 24) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
    const arco = (a1, a2, r, c, w) => { const p1 = pt(a1, r), p2 = pt(Math.max(a2, a1 + 0.2), r), lg = (a2 - a1) > 12 ? 1 : 0; return `<path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} A${r} ${r} 0 ${lg} 1 ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`; };
    let s = `<svg viewBox="-22 -22 264 264" width="100%" height="100%"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--tp-sup2)" stroke-width="12"/><circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="var(--tp-linea)" stroke-width="1" stroke-dasharray="2 4"/>`;
    for (let k = 0; k < 24; k++) { const a = pt(k, R + 12), b = pt(k, R + (k % 6 === 0 ? 17 : 14)); s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--tp-tenue)" stroke-width="${k % 6 === 0 ? 1.6 : 0.8}"/>`; }
    for (const k of [0, 6, 12, 18]) { const p = pt(k, R + 27); s += `<text x="${p[0]}" y="${p[1] + 3}" text-anchor="middle" font-size="9" fill="var(--tp-suave)" font-family="Barlow">${k}</text>`; }
    // La noche (de 23 a 7) más oscura, como la maqueta.
    s += arco(0, 7, R, '#2a2b2e', 12) + arco(23, 24, R, '#2a2b2e', 12);
    const color = { v: 'var(--tp-verde)', z: 'var(--tp-azul)', a: 'var(--tp-laton)', r: 'var(--tp-rojo)', g: 'var(--tp-lila)' };
    for (const t of conHora) { const [hh, mm] = t.hora.split(':').map(Number), ini = hh + mm / 60, dur = (Number(t.duracion) || 60) / 60; s += arco(ini, Math.min(24, ini + dur), R, color[colorDe(t.areaId)], 12); }
    for (let i = 0; i < Math.min(nVenc, 6); i++) s += arco(10 + i * 3, 10.8 + i * 3, 62, 'var(--tp-rojo)', 6);
    const n = new Date(), ahora = n.getHours() + n.getMinutes() / 60, pa = pt(ahora, R + 2);
    s += `<line x1="${cx}" y1="${cy}" x2="${pa[0]}" y2="${pa[1]}" stroke="var(--tp-texto)" stroke-width="2" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="4" fill="var(--tp-texto)"/>`;
    s += `<text x="${cx}" y="${cy + 28}" text-anchor="middle" font-size="15" font-weight="600" fill="var(--tp-texto)" font-family="Barlow Condensed">${horaAhora()}</text><text x="${cx}" y="${cy + 41}" text-anchor="middle" font-size="8.5" fill="var(--tp-suave)" font-family="Barlow">ahora</text></svg>`;
    const div = h('div', { class: 'tp-reloj' });
    div.innerHTML = s;
    return div;
  }

  // ─────────────────────────────────────────────────────────────
  // Panel de filtros (botón de abajo de la columna)
  // ─────────────────────────────────────────────────────────────
  let panel = null, editando = null;
  const guardar = { nombre: '', icono: 'filtro', orden: 'fecha', numero: true };

  function cerrarFiltros() { panel?.remove(); panel = null; editando = null; document.removeEventListener('pointerdown', afuera, true); document.removeEventListener('keydown', escFiltros); marcarBotonFiltros(); }
  function escFiltros(e) { if (e.key === 'Escape' && panel) { e.stopPropagation(); cerrarFiltros(); } }
  function afuera(e) { if (panel && !panel.contains(e.target) && !e.target.closest('.pc-cpie, .pc-tpie, .tp-chips, .tp-aherr, .tp-area-f')) cerrarFiltros(); }
  function abrirFiltros(boton) {
    if (panel) { cerrarFiltros(); return; }
    // En un filtro guardado, el panel arranca con ese filtro para poder cambiarlo.
    if (E.vista() === 'filtro' && d.filtro(E.id()) && !filtroActivo()) {
      editando = d.filtro(E.id());
      FILT = JSON.parse(JSON.stringify(filtroDe(editando)));
      Object.assign(guardar, { nombre: editando.nombre, icono: editando.icono || 'filtro', orden: editando.orden || 'fecha', numero: editando.numero !== false });
    }
    panel = h('div', { class: 'tp-fpanel', role: 'dialog', 'aria-label': 'Filtros' });
    document.body.append(panel);
    const r = boton?.getBoundingClientRect?.();
    if (r) { panel.style.left = `${Math.max(8, r.left)}px`; panel.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`; }
    pintarFiltros();
    document.addEventListener('pointerdown', afuera, true);
    document.addEventListener('keydown', escFiltros);
  }

  function pintarFiltros() {
    marcarBotonFiltros();
    if (!panel) return;
    const sc = panel.querySelector('.tp-fp-cuerpo')?.scrollTop || 0;
    const aplicar = () => { E.redibujar(); pintarFiltros(); };
    const op = (k, v, t) => h('button', { type: 'button', class: `tp-chip${FILT[k] === v ? ' on' : ''}`, onclick: () => { if (FILT[k] === v) delete FILT[k]; else FILT[k] = v; aplicar(); } }, t);
    const om = (k, v, t) => h('button', { type: 'button', class: `tp-chip${(FILT[k] || []).includes(v) ? ' on' : ''}`, onclick: () => { const L = FILT[k] = FILT[k] || []; const i = L.indexOf(v); i >= 0 ? L.splice(i, 1) : L.push(v); aplicar(); } }, t);
    const sec2 = (t, nota, ...chips) => [h('div', { class: 'tp-fs' }, t, nota ? h('i', {}, nota) : null), h('div', { class: 'tp-chips' }, chips)];
    const vista = E.vista(), idV = E.id();
    const enArea = vista === 'area', enHoy = vista === 'hoy';
    const proys = enArea ? proyectosDe(idV) : d.proyectos.filter(p => !p.archivado && areasActivas().some(a => a.id === p.areaId));
    const etiquetas = [...new Set(d.tareas.flatMap(t => t.etiquetas || []))].sort();
    const fecha = h('input', { type: 'date', value: FILT.desde || '', onchange: (e) => { FILT.desde = e.target.value; aplicar(); } });
    const fecha2 = h('input', { type: 'date', value: FILT.hasta || '', onchange: (e) => { FILT.hasta = e.target.value; aplicar(); } });
    let espera = null;
    const texto = h('input', { type: 'text', class: 'tp-fp-tx', placeholder: 'Que contenga… (ej: turno)', value: FILT.texto || '', oninput: (e) => {
      clearTimeout(espera);
      espera = setTimeout(() => { FILT.texto = e.target.value.trim(); if (!FILT.texto) delete FILT.texto; E.redibujar(); marcarBotonFiltros(); }, 350);
    } });
    const iconos = ['filtro', 'calendario', 'reloj', 'persona', 'casa', 'diana', 'sol', 'estrella', 'maletin', 'carrito'];
    const cuerpo = h('div', { class: 'tp-fp-cuerpo' },
      sec2('FECHA', '', Object.entries(FN.fecha).map(([k, t]) => op('fecha', k, t)), FILT.fecha === 'rango' ? h('div', { class: 'tp-fp-rango' }, fecha, h('span', {}, 'a'), fecha2) : null),
      sec2('HORA', '', Object.entries(FN.hora).map(([k, t]) => op('hora', k, t))),
      enHoy ? sec2('ÁREA', 'una por vez en Hoy', [...areasActivas().map(a => [a.id, a.nombre]), ['_bandeja', 'Bandeja']].map(([k, n]) => h('button', { type: 'button', class: `tp-chip${VER.hoyArea === k ? ' on' : ''}`, onclick: () => { VER.hoyArea = VER.hoyArea === k ? '' : k; aplicar(); } }, n)))
        : enArea ? null : sec2('ÁREA', 'podés elegir varias', [...areasActivas().map(a => om('area', a.id, a.nombre)), om('area', '_bandeja', 'Bandeja')]),
      sec2('CARPETA', 'podés elegir varias', om('proy', '_general', 'Sin carpeta'), om('proy', '_prog', 'Programadas'), proys.map(p => om('proy', p.id, p.nombre))),
      etiquetas.length ? sec2('ETIQUETAS', '', etiquetas.map(e => om('etiq', e, `#${e}`)), h('span', { class: 'tp-fp-modo' }, [['cualq', 'Cualquiera'], ['todas', 'Todas']].map(([k, t]) => h('button', { type: 'button', class: (FILT.etiqModo || 'cualq') === k ? 'on' : '', onclick: () => { FILT.etiqModo = k; aplicar(); } }, t)))) : null,
      sec2('ESTADO', '', Object.entries(FN.estado).map(([k, t]) => op('estado', k, t))),
      sec2('CÓMO ES LA TAREA', '', Object.entries(FN.como).map(([k, t]) => om('como', k, t))),
      sec2('DURACIÓN', '', Object.entries(FN.dur).map(([k, t]) => op('dur', k, t))),
      sec2('ANTIGÜEDAD', '', Object.entries(FN.antig).map(([k, t]) => op('antig', k, t))),
      h('div', { class: 'tp-fs' }, 'TEXTO'), texto,
      h('div', { class: 'tp-fs' }, editando ? `CAMBIAR "${editando.nombre.toUpperCase()}"` : 'GUARDAR CON NOMBRE', h('i', {}, 'queda en la columna, en Mis filtros')),
      h('div', { class: 'tp-fg' }, h('input', { type: 'text', placeholder: 'Nombre (ej: Llamadas)', value: guardar.nombre, oninput: (e) => { guardar.nombre = e.target.value; } }),
        h('button', { type: 'button', class: 'tp-btn p', onclick: guardarFiltro }, editando ? 'Guardar cambios' : 'Guardar')),
      h('div', { class: 'tp-fp-fila' }, h('span', {}, 'Ícono'), h('span', { class: 'tp-fp-ics' }, iconos.map(n => h('button', { type: 'button', class: guardar.icono === n ? 'on' : '', 'aria-label': n, onclick: () => { guardar.icono = n; pintarFiltros(); } }, ic(n))))),
      h('div', { class: 'tp-fp-fila' }, h('span', {}, 'Ordenar'), h('select', { onchange: (e) => { guardar.orden = e.target.value; } },
        [['fecha', 'Por fecha'], ['area', 'Por área'], ['dur', 'Por duración'], ['creacion', 'Por creación'], ['nombre', 'Por nombre']].map(([v, t]) => h('option', { value: v, selected: guardar.orden === v }, t)))),
      h('label', { class: 'tp-fp-fila' }, h('span', {}, 'Mostrar el número en la columna'), h('input', { type: 'checkbox', checked: guardar.numero, onchange: (e) => { guardar.numero = e.target.checked; } })));
    const n = chipsDe(FILT, d).length;
    panel.replaceChildren(
      h('div', { class: 'tp-fp-cab' }, h('h4', {}, 'Filtrar'), h('span', { class: 'tp-fp-cab-d' }, n ? h('button', { type: 'button', class: 'tp-chip', onclick: () => { FILT = {}; aplicar(); } }, `Sacar todo (${n})`) : null,
        h('button', { type: 'button', class: 'tp-x', 'aria-label': 'Cerrar', onclick: cerrarFiltros }, '×'))),
      h('span', { class: 'tp-mini' }, 'Se aplica a la lista que estás viendo. Tocá de nuevo para sacar.'),
      cuerpo);
    cuerpo.scrollTop = sc;
  }

  async function guardarFiltro() {
    if (!filtroActivo()) { ctx.aviso('Primero elegí algún filtro'); return; }
    const nombre = guardar.nombre.trim();
    if (!nombre) { ctx.aviso('Ponele un nombre'); return; }
    const datos = { nombre, nuevo: JSON.parse(JSON.stringify(FILT)), icono: guardar.icono, orden: guardar.orden, numero: guardar.numero,
      // Campos de antes, para que el celular lo siga entendiendo.
      texto: FILT.texto || '', areaId: FILT.area?.length === 1 && FILT.area[0] !== '_bandeja' ? FILT.area[0] : '', proyectoId: '', fecha: { venc: 'vencidas', hoy: 'hoy', '7d': 'semana', sin: 'sin-fecha' }[FILT.fecha] || '', incluirHechas: !!FILT.estado && FILT.estado !== 'pend' };
    // Guardar con el mismo nombre que uno que ya existe lo cambia (no crea otro).
    const existente = editando || d.filtros.find(f => normal(f.nombre) === normal(nombre));
    let id;
    if (existente) { await m.actualizarFiltro(existente.id, datos); id = existente.id; } else id = await m.crearFiltro(datos);
    FILT = {};
    Object.assign(guardar, { nombre: '', icono: 'filtro', orden: 'fecha', numero: true });
    cerrarFiltros();
    ctx.aviso(existente ? 'Filtro actualizado' : 'Filtro guardado en la columna');
    location.hash = `#/tareas/filtro/${id}`;
  }

  // El botón de la columna se pone amarillo con el número de filtros puestos.
  function marcarBotonFiltros() {
    const n = chipsDe(FILT, d).length + (VER.hoyArea && E.vista() === 'hoy' ? 1 : 0);
    for (const b of document.querySelectorAll('.pc-cpie [aria-label="Filtros"], .pc-tpie [data-filtros]')) {
      b.classList.toggle('on', !!n || !!panel);
      b.dataset.n = n ? String(n) : '';
    }
  }

  return {
    vista(nombre, id) {
      switch (nombre) {
        case 'inicio': return vistaResumen();
        case 'hoy': return vistaHoy();
        case 'proximos': return vistaProximos();
        case 'bandeja': return vistaBandeja();
        case 'area': return vistaArea(id);
        // Links viejos a un proyecto (#/tareas/proyecto/<id>): se ve su área con esa carpeta abierta sola.
        case 'proyecto': { const p = d.proyecto(id); if (!p || p.archivado) return null; VER.proy[p.areaId] = p.id; setTimeout(() => ctx.navegar(`tareas/area/${p.areaId}`)); return vistaArea(p.areaId); }
        case 'filtro': return vistaFiltro(id);
        default: return null;
      }
    },
    actualizar(nuevo) { d = nuevo; marcarBotonFiltros(); },
    abrirFiltros: (boton) => abrirFiltros(boton),
    cerrarFiltros,
  };
}
