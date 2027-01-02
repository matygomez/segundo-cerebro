// ─────────────────────────────────────────────────────────────
// Módulo Salud (0.53).
//
// Salud es un sector (un área de Tareas). Dos vistas, armadas con el
// molde común:
//   Entrenamiento: hoy te toca (con la mínima), progreso, récords,
//                  rutinas, últimos entrenamientos y la semana.
//   Médico:        mis números, ficha rápida, temas y fotos de progreso.
// Lo que ya vive en otro lado no se repite: las comidas son de Familia;
// turnos, controles y remedios son tareas del área Salud; los estudios
// están en una carpeta de la Bitácora (Salud solo lee sus valores).
// Al empezar un entrenamiento (o anotar el peso) se completa sola la
// tarea-hábito que elijas en Configuración › Salud.
// Rutas: #/salud (entrenamiento) · #/salud/medico
// ─────────────────────────────────────────────────────────────

import * as S from './modelo.js';

const esPC = () => matchMedia('(min-width: 900px)').matches;
const CLAVE_SES = 'salud:sesion';   // el entrenamiento en curso (chiquito), por si se recarga la app

function cargarEstilos() {
  if (document.getElementById('estilos-salud')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-salud', rel: 'stylesheet', href: new URL('./salud.css', import.meta.url).href }));
}

// Estado de la pantalla (vive mientras la app está abierta).
const est = { prog: '', num: 'Peso', minima: false, compara: [] };
let D = null;          // datos cargados
let repintar = () => {};
let det = null;
let reloj = 0;
const refrescarColumna = () => dispatchEvent(new Event('pc-columna'));

// ── Entrenamiento en curso (guardado en el navegador mientras dura) ──
const leerSes = () => { try { return JSON.parse(localStorage.getItem(CLAVE_SES) || 'null'); } catch { return null; } };
const guardarSes = (x) => { try { if (x) localStorage.setItem(CLAVE_SES, JSON.stringify(x)); else localStorage.removeItem(CLAVE_SES); } catch { /* sin almacenamiento */ } };
const segundos = (X) => Math.max(0, Math.round(((X.pausaDesde || Date.now()) - X.inicioMs - (X.pausado || 0)) / 1000));
const descansoQueda = (X) => Math.max(0, Math.round(((X.descansoHasta || 0) - Date.now()) / 1000));

function sonar() {
  try { navigator.vibrate?.([300, 150, 300]); } catch { /* sin vibración */ }
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35].forEach(t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.2); });
  } catch { /* sin sonido */ }
}

// ── Piezas chicas ──
const fila = (h, { izq = null, tit, sub = '', der = null, alTocar = null, clase = '' }) =>
  h(alTocar ? 'button' : 'div', { class: `sa-fila ${clase}`.trim(), type: alTocar ? 'button' : null, onclick: alTocar },
    izq, h('span', { class: 'sa-tx' }, tit, sub ? h('small', {}, sub) : null), der);
const tag = (h, t, c = 'g') => h('span', { class: `sa-tag ${c}` }, t);
const vinculo = (h, ctx, texto, hecho) => h('div', { class: `sa-vinc${hecho ? ' on' : ''}` }, ctx.icono('habitos'), h('span', {}, texto));
const pedir = async (ctx, accion, datos, sino = null) => { try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; } };

// Gráfico de línea simple, dibujado al ancho real del panel.
function grafico(h, pts, meta = null) {
  const caja = h('div', { class: 'sa-graf' });
  if (pts.length < 2) { caja.append(h('p', { class: 'sa-nota' }, pts.length ? 'Con un dato más ya se ve la línea.' : 'Todavía no hay datos.')); return caja; }
  const v = pts.map(p => p[1]), l = pts.map(p => p[0]);
  const dibujar = () => {
    const W = caja.clientWidth || 300, H = caja.clientHeight || 120;
    if (W < 10 || H < 10) return;
    const todos = meta === null ? v : v.concat(meta);
    const mx = Math.max(...todos), mn = Math.min(...todos), r = (mx - mn) || 1;
    const x = (i) => 18 + i * (W - 36) / (v.length - 1), y = (a) => 18 + (1 - (a - mn) / r) * (H - 42);
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    if (meta !== null) s += `<line x1="0" x2="${W}" y1="${y(meta)}" y2="${y(meta)}" stroke="var(--verde)" stroke-dasharray="3 4"/><text x="${W - 2}" y="${y(meta) - 5}" text-anchor="end" font-size="11" fill="var(--verde)">meta ${S.coma(meta)}</text>`;
    s += `<polyline points="${v.map((a, i) => `${x(i)},${y(a)}`).join(' ')}" fill="none" stroke="var(--laton)" stroke-width="2.2" stroke-linejoin="round"/>`;
    v.forEach((a, i) => { s += `<circle cx="${x(i)}" cy="${y(a)}" r="3.5" fill="var(--laton)"/><text x="${x(i)}" y="${y(a) - 9}" text-anchor="middle" font-size="11" fill="var(--tinta-2)">${S.coma(a)}</text><text x="${x(i)}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="var(--tinta-2)" opacity=".7">${S.fechaCorta(l[i])}</text>`; });
    caja.innerHTML = `${s}</svg>`;
  };
  new ResizeObserver(dibujar).observe(caja);
  return caja;
}

// ── Hábitos: Salud completa sola la tarea-hábito que elegiste (en Tareas) ──
// evento: 'empezar' | 'terminar' | 'peso'. Sin elegir nada, "empezar" completa el hábito que se llame "Entren…".
async function completarHabitos(ctx, evento) {
  const lista = await pedir(ctx, 'habitos-de-area', { nombre: D.config.area || 'Salud', carpetaId: D.config.areaCarpeta || '' }, []);
  const elegidos = Object.keys(D.config.habitos || {}).length;
  const toca = lista.filter(x => (elegidos ? D.config.habitos[x.id] === evento : evento === 'empezar' && /entren/i.test(x.titulo)) && !x.dias?.[6]);
  for (const x of toca) {
    try {
      // 0.73: "habito-hecho-hoy" anota hoy aunque no fuera día de entrenar (sin correr la próxima vez que toca).
      let r;
      if (await ctx.existeAccion?.('habito-hecho-hoy')) {
        // Una vez atrasada (ej. el viernes sin tildar) no se da por hecha: se pregunta.
        r = await ctx.pedir('habito-hecho-hoy', { id: x.id });
        for (let n = 0; r?.modo === 'pregunta' && n < 7; n++) {
          const f = S.deISO(r.fecha), dia = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][f.getDay()];
          const si = await ctx.confirmar(`Tenés “${x.titulo}” del ${dia} ${S.fechaCorta(r.fecha)} sin marcar. ¿Lo hiciste?`, { si: 'Sí, lo hice', no: 'No lo hice' });
          r = await ctx.pedir('habito-hecho-hoy', { id: x.id, atrasada: si ? 'si' : 'no' });
        }
      } else r = await ctx.pedir('tarea-completar', { id: x.id });
      if (r?.modo !== 'ya') ctx.aviso(r?.modo === 'extra' ? `“${x.titulo}” quedó hecho hoy (día extra) ✓` : `“${x.titulo}” de hoy quedó completada en Tareas ✓`);
    } catch { /* la tarea ya no está */ }
  }
  return toca.length;
}

// ── Entrenamiento ──
// 0.73: qué días de la semana (0 = lunes) toca entrenar según la tarea-hábito que completa un entrenamiento.
function diasDelHabito(habs) {
  const elegidos = Object.keys(D.config.habitos || {}).length;
  const set = new Set();
  for (const x of habs || []) {
    if (!(elegidos ? ['empezar', 'terminar'].includes(D.config.habitos[x.id]) : /entren/i.test(x.titulo))) continue;
    const r = x.repeticion || {};
    if (r.tipo === 'dias') (r.dias || []).forEach(g => set.add((g + 6) % 7));
    else if (r.tipo === 'diaria' && (Number(r.cada) || 1) === 1) [0, 1, 2, 3, 4, 5, 6].forEach(i => set.add(i));
    else if (x.fecha) set.add(S.diaSemana(x.fecha));
  }
  return set;
}
// Lo que dice cada día de la semana: la rutina del plan, o "Entrenar" si la tarea toca ese día.
const planDia = (i) => D.rutina(D.plan[i]) || (D.diasHab?.has(i) ? { nombre: 'Entreno', sinRutina: true } : null);
const rutinaDeHoy = () => { const r = planDia(S.diaSemana()); return r && !r.sinRutina ? r : null; };
// Las series de un ejercicio, una por línea (las rutinas viejas tienen series × reps con un solo peso).
const filasDe = (e) => (e.filas?.length ? e.filas : Array.from({ length: Number(e.series) || 1 }, () => ({ kg: Number(e.kg) || 0, reps: Number(e.reps) || 0 })));
// "4×8 · 10 kg" si todas iguales; si no, "10 kg×8, 10 kg×8, 12,5 kg×6".
const textoFilas = (e) => { const f = filasDe(e); return f.every(x => x.kg === f[0].kg && x.reps === f[0].reps)
  ? `${f.length}×${f[0].reps}${f[0].kg ? ` · ${S.coma(f[0].kg)} kg` : ''}` : f.map(x => `${x.kg ? `${S.coma(x.kg)} kg` : ''}×${x.reps}`).join(', '); };
// Cada ejercicio como lo vas a hacer ("Sentadilla 4×8 · 10 kg"); cardio con sus minutos y objetivo.
function detalleRutina(r) {
  return S.partesDe(r).flatMap(p => (D.parteSeries(p)
    ? (p.ejercicios || []).map(e => `${e.n} ${textoFilas(e)}${e.descanso ? ` · desc. ${e.descanso} s` : ''}`)
    : [`${D.actividad(p.actividadId)?.nombre || ''}${p.minutos ? ` ${p.minutos} min` : ''}${p.objetivo ? ` · ${p.objetivo}` : ''}`])).join('\n');
}
// "Calentamiento · Gimnasio (5 ejercicios) · Cinta" (una parte sola: como antes).
function resumenRutina(r) {
  const partes = S.partesDe(r);
  const txt = (p) => D.parteSeries(p) ? `${partes.length > 1 ? `${D.actividad(p.actividadId)?.nombre || ''} ` : ''}(${(p.ejercicios || []).length} ejercicios)`.trim()
    : `${D.actividad(p.actividadId)?.nombre || ''}${p.minutos ? ` ${p.minutos} min` : ''}${partes.length === 1 && p.objetivo ? ` · ${p.objetivo}` : ''}`;
  const min = partes.reduce((t, p) => t + (Number(p.minutos) || 0), 0);
  return `${partes.map(txt).join(' · ')}${min && partes.length > 1 ? ` · unos ${min} min` : partes.length === 1 && D.parteSeries(partes[0]) && min ? ` · unos ${min} min` : ''}`;
}
// Enter en un casillero del entrenamiento pasa al siguiente (kg → reps → la serie de abajo → el próximo ejercicio).
function alSiguiente(ev) {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  ev.target.dispatchEvent(new Event('change'));
  const todos = [...document.querySelectorAll('.sa-paso')];
  const sig = todos[todos.indexOf(ev.target) + 1];
  if (sig) { sig.focus(); sig.select?.(); } else ev.target.blur();
}

function vistaEntreno(ctx) {
  const { h, molde: M } = ctx;
  const hoyR = rutinaDeHoy();
  const minR = D.rutina(D.config.minimaId);
  const usar = est.minima && minR ? minR : hoyR;
  const tocaHoy = !!planDia(S.diaSemana());
  const hechosHoy = D.sesiones.filter(s => s.fecha === S.hoyISO());
  const sabado = S.lunesDe();
  // La semana se muestra de sábado a viernes (0.59); el plan sigue guardado por día de la semana (0 = lunes).
  const plan = h('div', { class: 'sa-plan' }, [5, 6, 0, 1, 2, 3, 4].map(i => [['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'][i], i]).map(([d, i]) => {
    const r = planDia(i);
    const fecha = S.sumar(sabado, (i + 2) % 7);   // sábado = 0 … viernes = 6
    const hecho = D.sesiones.some(s => s.fecha === fecha);
    // Colores como en los hábitos: verde = hecho, rojo con ✕ = tocaba y no se hizo, amarillo = toca (hoy o más adelante).
    const falta = !hecho && r && fecha < S.hoyISO();
    return h('button', { type: 'button', class: `${i === S.diaSemana() ? 'hoy' : ''}${r ? ' toca' : ' desc'}${hecho ? ' ok' : ''}${falta ? ' falta' : ''}`, title: hecho ? 'Entrenaste' : falta ? 'No entrenaste' : 'Cambiar el plan', onclick: () => editarPlan(ctx) },
      h('b', {}, hecho ? '✓' : falta ? '✕' : r?.sinRutina ? ctx.icono('pesa') : r ? r.nombre.split('·')[0].trim().slice(0, 8) : '—'), d);
  }));
  const habTxt = Object.values(D.config.habitos || {}).includes('empezar') || !Object.keys(D.config.habitos || {}).length
    ? 'Al tocar Empezar se completa sola la tarea “Entrenar” de hoy en Tareas' : 'Elegí en Configuración › Salud qué hábito completa un entrenamiento';
  const nPlan = [0, 1, 2, 3, 4, 5, 6].filter(planDia).length;
  const hechoTxt = hechosHoy.length ? `Hecho hoy ✓ ${hechosHoy.map(s => s.nombre).join(' + ')}` : '';
  const p1 = M.panel({ titulo: 'Hoy te toca', sub: nPlan ? `Plan de la semana: ${nPlan} entrenamientos` : 'Todavía no armaste el plan', enlace: { texto: 'Plan', alTocar: () => editarPlan(ctx) }, ancho: 4, alto: 2,
    cuerpo: [h('div', { class: 'sa-hoy' }, h('small', {}, usar ? (est.minima ? 'Día difícil: la versión mínima' : `${D.esSeries(usar) ? `${(usar.ejercicios || []).length} ejercicios` : D.actividad(usar.actividadId)?.nombre || ''}${usar.minutos ? ` · unos ${usar.minutos} min` : ''}`)
        : hechosHoy.length ? (tocaHoy ? 'Hoy tocaba entrenar' : 'Hoy no tocaba: día extra') : tocaHoy ? 'Hoy toca entrenar (sin rutina elegida en el plan)' : 'Hoy no hay nada en el plan'),
      h('b', {}, usar ? usar.nombre : hechosHoy.length ? hechosHoy.map(s => s.nombre).join(' + ') : tocaHoy ? 'Entrenar' : 'Descanso'),
      hechoTxt ? h('span', { class: 'sa-hecho' }, usar ? hechoTxt : 'Hecho hoy ✓') : null),
      usar || D.rutinas.length ? h('button', { type: 'button', class: `sa-empezar${hechosHoy.length ? ' otra' : ''}`, onclick: () => (usar ? empezar(ctx, usar, est.minima) : elegirYEmpezar(ctx)) }, ctx.icono('reloj'),
        hechosHoy.length ? 'Entrenar otra vez' : usar ? 'Empezar entrenamiento' : tocaHoy ? 'Elegir rutina y empezar' : 'Entrenar igual') : null,
      minR && hoyR && minR.id !== hoyR.id ? h('button', { type: 'button', class: `sa-minima${est.minima ? ' on' : ''}`, onclick: () => { est.minima = !est.minima; repintar(); } },
        est.minima ? `↺ Volver a la completa (${hoyR.nombre})` : `¿Hoy te cuesta? Hacé la mínima: ${minR.nombre}`) : null,
      plan,
      vinculo(h, ctx, habTxt, false)] });

  const k = est.prog && S.seriesGraficables(D).includes(est.prog) ? est.prog : S.seriesGraficables(D)[0] || '';
  const pts = k ? S.progreso(D, k) : [];
  const p2 = M.panel({ titulo: k ? `Progreso · ${S.nombreSerie(D, k)}` : 'Progreso', sub: k ? (k.startsWith('@') ? 'Distancia por sesión (km)' : 'Peso máximo por sesión (kg)') : 'Aparece cuando entrenes', ancho: 5, alto: 2,
    arriba: h('div', { class: 'sa-chips' }, S.seriesGraficables(D).slice(0, 6).map(n => h('button', { type: 'button', class: `sa-chip${n === k ? ' on' : ''}`, onclick: () => { est.prog = n; repintar(); } }, S.nombreSerie(D, n)))),
    cuerpo: [grafico(h, pts), k && !k.startsWith('@') && pts.length >= 3 && pts.slice(-3).every(p => p[1] === pts[pts.length - 1][1])
      ? h('p', { class: 'sa-nota' }, `Hace 3 sesiones que hacés ${S.coma(pts[pts.length - 1][1])} kg: si completás las series, te sugiere subir.`) : null], claseCuerpo: 'sa-llena' });

  const seguidos = D.config.records?.length ? D.config.records : S.seriesGraficables(D).slice(0, 5);
  const semanaAtras = S.sumar(S.hoyISO(), -7);
  const p3 = M.panel({ titulo: 'Récords', sub: 'De los ejercicios que elegiste', enlace: { texto: 'Elegir', alTocar: () => elegirRecords(ctx) }, ancho: 3, alto: 2,
    cuerpo: seguidos.length ? seguidos.map(n => { const r = S.record(D, n); return r ? fila(h, { izq: h('span', { class: 'sa-ic' }, ctx.icono('meta')), tit: S.nombreSerie(D, n).replace(' (km)', ''), sub: `${r.texto} · ${S.mesAnio(r.fecha)}`, der: r.fecha >= semanaAtras ? tag(h, 'nuevo', 'v') : null }) : null; }) : M.vacio('Aparecen cuando entrenes.') });

  const p4 = M.panel({ titulo: 'Rutinas', sub: 'Con las actividades de Configuración › Salud', ancho: 4, alto: 2,
    cuerpo: [...D.rutinas.map(r => fila(h, { izq: h('span', { class: 'sa-ic' }, ctx.icono(D.esSeries(r) ? 'habitos' : 'reloj')), tit: r.nombre,
      sub: detalleRutina(r) || resumenRutina(r), clase: 'sa-rut',
      der: h('span', { class: 'sa-der' }, '›'), alTocar: () => editarRutina(ctx, r) })),
    h('button', { type: 'button', class: 'sa-mas', onclick: () => editarRutina(ctx, null) }, '+ Nueva rutina')] });

  const p5 = M.panel({ titulo: 'Últimos entrenamientos', sub: 'Con el esfuerzo que anotaste (1 a 10)', ancho: 5, alto: 2,
    cuerpo: D.sesiones.length ? D.sesiones.slice(0, 12).map(s => fila(h, {
      izq: h('span', { class: `sa-esf ${s.esfuerzo >= 8 ? 'r' : s.esfuerzo >= 6 ? 'a' : 'v'}` }, s.esfuerzo ? String(s.esfuerzo) : '–'),
      tit: s.nombre, sub: `${S.fechaCorta(s.fecha)} · ${Math.round((s.segundos || 0) / 60)} min${(s.series || []).length ? ` · ${(s.series || []).length} series` : ''}${s.medidas?.distancia ? ` · ${S.coma(s.medidas.distancia)} km` : ''}${s.molestia ? ` · ${s.molestia}` : ''}`,
      der: s.minima ? tag(h, 'mínima', 'g') : s.temaId ? tag(h, 'pasó a Médico', 'a') : null, alTocar: () => verSesion(ctx, s) })) : M.vacio('Cuando termines uno, aparece acá.') });

  const W = S.semana(D);
  W.plan = nPlan;
  const pct = W.plan ? Math.min(100, Math.round(W.hechos / W.plan * 100)) : 0;
  const p6 = M.panel({ titulo: 'Esta semana', sub: 'Va sola a la revisión del viernes', ancho: 3, alto: 2,
    cuerpo: [h('div', { class: 'sa-ficha' }, h('span', {}, h('b', {}, W.plan ? `${W.hechos} de ${W.plan}` : String(W.hechos)), 'entrenamientos'), h('span', {}, h('b', {}, String(W.minimas)), 'en mínima')),
      W.plan ? h('div', { class: 'sa-nut' }, h('span', {}, 'Plan'), h('span', { class: 'sa-barra' }, h('i', { style: `width:${pct}%` })), h('span', { class: 'sa-der' }, `${pct} %`)) : null,
      fila(h, { tit: 'Peso', sub: W.peso || 'Sin anotar esta semana' }),
      fila(h, { tit: 'Récords nuevos', sub: W.records.length ? W.records.join(' · ') : 'Ninguno todavía' })] });
  return { paneles: [p1, p2, p3, p4, p5, p6], filas: 4 };
}

// ── Médico ──
function vistaMedico(ctx) {
  const { h, molde: M } = ctx;
  const tipos = [...new Set([...S.TIPOS_NUM.map(t => t[0]), ...D.numeros.map(n => n.tipo)])];
  const N = D.numeros.filter(n => n.tipo === est.num);
  const ult = N[N.length - 1];
  const p1 = M.panel({ titulo: 'Mis números', sub: ult ? `Último: ${S.coma(ult.valor)} ${unidad(est.num)} · ${S.fechaCorta(ult.fecha)}${ult.origen === 'analisis' ? ' · leído de un análisis' : ''}` : 'Anotalos a mano o leelos de tus análisis', ancho: 8, alto: 2,
    arriba: h('div', { class: 'sa-chips' }, tipos.map(t => h('button', { type: 'button', class: `sa-chip${t === est.num ? ' on' : ''}`, onclick: () => { est.num = t; repintar(); } }, t))),
    cuerpo: [grafico(h, N.slice(-10).map(n => [n.fecha, Number(n.valor)])),
      h('div', { class: 'sa-botones' }, h('button', { type: 'button', class: 'boton', onclick: () => anotarNumero(ctx, est.num) }, `+ Anotar ${est.num.toLowerCase()}`),
        h('button', { type: 'button', class: 'boton', onclick: () => leerAnalisis(ctx) }, 'Leer análisis de la Bitácora'))], claseCuerpo: 'sa-llena' });
  const F = D.ficha;
  const p2 = M.panel({ titulo: 'Ficha rápida', sub: 'Para mostrar en una guardia', enlace: { texto: 'Editar', alTocar: () => editarFicha(ctx) }, ancho: 4, alto: 2,
    cuerpo: [h('div', { class: 'sa-ficha' }, [[F.sangre || '—', 'Grupo sanguíneo'], [F.alergias || 'Ninguna', 'Alergias', F.alergias ? 'r' : ''], [F.obra || '—', `Obra social${F.numero ? ` · n.º ${F.numero}` : ''}`], [F.contacto || '—', `Emergencia${F.telefono ? ` · ${F.telefono}` : ''}`]].map(([b, s, c]) => h('span', { class: c || '' }, h('b', {}, b), s))),
      ...[['Medicación habitual', F.medicacion], ['Vacunas', F.vacunas], ['Cirugías', F.cirugias]].map(([a, b]) => fila(h, { tit: a, sub: b || '—', clase: 'chica' }))] });
  const p3 = M.panel({ titulo: 'Temas', sub: 'Cada problema con sus consultas, estudios e indicaciones', enlace: { texto: 'Tema', alTocar: () => editarTema(ctx, null) }, ancho: 8, alto: 2,
    cuerpo: D.temas.length ? h('div', { class: 'sa-temas' }, D.temas.map(t => h('button', { type: 'button', class: 'sa-tema', onclick: () => editarTema(ctx, t) },
      h('b', {}, t.nombre, t.abierto ? tag(h, 'abierto', 'a') : null), h('small', {}, `${t.abierto ? 'Desde' : 'Cerrado ·'} ${t.desde ? S.fechaCorta(t.desde) : ''}`), h('small', {}, (t.historia || []).slice(-1)[0]?.texto || 'Sin anotaciones')))) : M.vacio('Por ejemplo “Rodilla” o “Dientes”. Una molestia del entrenamiento puede venir acá.') });
  const p4 = M.panel({ titulo: 'Fotos de progreso', sub: 'Una por mes, en tu Drive', enlace: { texto: 'Sumar la de hoy', alTocar: () => sumarFoto(ctx) }, ancho: 4, alto: 2,
    cuerpo: [D.fotos.length ? h('div', { class: 'sa-fotos' }, D.fotos.slice(0, 8).map(f => { const b = h('button', { type: 'button', class: `sa-foto${est.compara.includes(f.id) ? ' on' : ''}`, onclick: () => tocarFoto(ctx, f) }, h('span', {}, ctx.icono('persona')), h('b', {}, S.mesAnio(f.fecha)));
      ctx.archivos.urlMiniatura?.(f.adj).then(u => { if (u) b.firstChild.replaceChildren(h('img', { src: u, alt: '' })); }).catch(() => {}); return b; })) : M.vacio('Sacá una por mes, siempre igual (misma luz, mismo lugar).'),
      D.fotos.length > 1 ? h('p', { class: 'sa-nota' }, 'Tocá dos para verlas lado a lado.') : null] });
  return { paneles: [p1, p2, p3, p4], filas: 4 };
}
const unidad = (t) => (S.TIPOS_NUM.find(x => x[0] === t) || [t, D.numeros.find(n => n.tipo === t)?.unidad || ''])[1];

// ── Entrenamiento en curso ──
function empezar(ctx, r, minima = false) {
  const X = { rutinaId: r.id, nombre: r.nombre, actividadId: r.actividadId, inicioMs: Date.now(), pausado: 0, pausaDesde: 0, descansoHasta: 0, ok: {}, valores: {}, medidas: {}, extras: [], minima, fin: false, esfuerzo: 0 };
  guardarSes(X);
  arrancarReloj(ctx);
  completarHabitos(ctx, 'empezar');
  refrescarColumna(); repintar();
}
async function elegirYEmpezar(ctx) {
  const v = await ctx.formulario({ titulo: 'Entrenar', textoGuardar: 'Empezar', campos: [{ id: 'r', etiqueta: 'Rutina', tipo: 'seleccion', requerido: true, opciones: D.rutinas.map(r => ({ valor: r.id, texto: r.nombre })), valor: D.rutinas[0]?.id }] });
  if (v?.r) empezar(ctx, D.rutina(v.r));
}
function arrancarReloj(ctx) {
  clearInterval(reloj);
  reloj = setInterval(() => {
    const X = leerSes(); if (!X || X.fin) { clearInterval(reloj); return; }
    document.querySelectorAll('.sa-reloj').forEach(n => { n.textContent = S.fmtReloj(segundos(X)); });
    const q = descansoQueda(X), b = document.querySelector('.sa-desc');
    if (b) { b.hidden = !q; b.querySelector('b').textContent = S.fmtReloj(q); b.querySelector('i').style.width = `${q / (X.descansoTotal || D?.config.descanso || 90) * 100}%`; }
    if (X.descansoHasta && !q && !X.avisado) { X.avisado = true; guardarSes(X); sonar(); ctx.aviso('¡Fin del descanso!'); }
  }, 1000);
}
// Los ejercicios de un entrenamiento: los de cada parte con series (clave "parte-ejercicio") y los que sumaste en el momento.
function listaEjercicios(partes, X) {
  return [...partes.flatMap((p, pi) => (D.parteSeries(p) ? (p.ejercicios || []).map((e, i) => ({ e, k: partes.length > 1 ? `${pi}.${i}` : String(i), parte: pi })) : [])),
    ...X.extras.map((e, i) => ({ e, k: `x${i}`, parte: 99 }))];
}
function vistaSesion(ctx) {
  const { h, molde: M } = ctx;
  const X = leerSes();
  const r = D.rutina(X.rutinaId) || { nombre: X.nombre, ejercicios: [], actividadId: X.actividadId };
  const act = D.actividad(X.actividadId);
  const guardar = () => guardarSes(X);
  const hechas = Object.values(X.ok).filter(Boolean).length;
  if (X.fin) {
    const temas = D.temas.filter(t => t.abierto);
    return { auto: true, paneles: [M.panel({ titulo: `¡Terminado! ${S.fmtReloj(segundos(X))}`, sub: `${X.nombre}${hechas ? ` · ${hechas} series` : ''}`, ancho: 'todo', cuerpo: [
      h('b', {}, '¿Cómo te sentiste? (1 a 10)'),
      h('div', { class: 'sa-esfs' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => h('button', { type: 'button', class: X.esfuerzo === n ? 'on' : '', onclick: () => { X.esfuerzo = n; guardar(); repintar(); } }, String(n)))),
      h('b', {}, '¿Te dolió algo?'),
      h('textarea', { rows: 2, class: 'sa-in', placeholder: 'Ej.: molestia en el hombro derecho en el press', oninput: (e) => { X.molestia = e.target.value; guardar(); } }, X.molestia || ''),
      h('label', { class: 'sa-chk' }, 'Pasarlo a Médico: ', h('select', { class: 'sa-in', onchange: (e) => { X.temaId = e.target.value; guardar(); } },
        h('option', { value: '' }, 'No'), h('option', { value: '@nuevo', selected: X.temaId === '@nuevo' }, 'Tema nuevo'), temas.map(t => h('option', { value: t.id, selected: X.temaId === t.id }, t.nombre)))),
      h('div', { class: 'sa-botones' }, h('button', { type: 'button', class: 'boton', onclick: () => { X.fin = false; X.pausaDesde = 0; guardar(); arrancarReloj(ctx); repintar(); } }, '‹ Seguir entrenando'),
        h('button', { type: 'button', class: 'boton', onclick: async () => { if (await ctx.confirmar('¿Descartar este entrenamiento? No se guarda.', { si: 'Descartar', peligro: true })) { guardarSes(null); refrescarColumna(); repintar(); } } }, 'Descartar'),
        h('button', { type: 'button', class: 'boton principal', onclick: () => guardarSesion(ctx, X) }, 'Guardar entrenamiento')),
    ] })] };
  }
  const desc = D.config.descanso || 90;
  const top = M.panel({ ancho: 'todo', clase: 'sa-top', cuerpo: h('div', { class: 'sa-top-in' },
    h('span', { class: 'sa-reloj' }, S.fmtReloj(segundos(X))), h('div', { class: 'sa-tx' }, h('b', {}, X.nombre), h('small', {}, X.minima ? 'Versión mínima' : `${hechas} series hechas`)),
    h('div', { class: 'sa-desc', hidden: !descansoQueda(X) }, 'Descanso ', h('b', {}, S.fmtReloj(descansoQueda(X))), h('span', { class: 'sa-barra' }, h('i', { style: `width:${descansoQueda(X) / (X.descansoTotal || desc) * 100}%` })),
      h('button', { type: 'button', class: 'boton', onclick: () => { X.descansoHasta = 0; guardar(); repintar(); } }, 'Saltar')),
    h('div', { class: 'sa-botones' },
      h('button', { type: 'button', class: 'boton', onclick: () => { if (X.pausaDesde) { X.pausado += Date.now() - X.pausaDesde; X.pausaDesde = 0; } else X.pausaDesde = Date.now(); guardar(); repintar(); } }, X.pausaDesde ? 'Seguir' : 'Pausa'),
      h('button', { type: 'button', class: 'boton principal', onclick: () => { X.fin = true; X.pausaDesde = X.pausaDesde || Date.now(); guardar(); refrescarColumna(); repintar(); } }, 'Terminar'))) });
  // Una rutina puede tener partes de distintas actividades: los ejercicios de las partes con series, y un cuadro por cada parte de cardio.
  const partes = S.partesDe(r);
  const ejercicios = listaEjercicios(partes, X);
  const paneles = ejercicios.map(({ e, k: i }) => {
    const dsc = Number(e.descanso) || desc;
    const u = S.ultimaVez(D, e.n), sug = S.sugerido(D, e);
    return M.panel({ titulo: e.n, sub: `${textoFilas(e)}${e.descanso ? ` · descanso ${S.fmtReloj(Number(e.descanso))}` : ''}`, ancho: 4, alto: 1,
      cuerpo: [h('p', { class: 'sa-ant' }, u ? `La vez anterior: ${S.textoSeries(u.series)}` : 'Primera vez', sug ? h('b', {}, ` · probá ${S.coma(sug)} kg`) : null),
        h('div', { class: 'sa-serie cab' }, h('span', {}, '#'), h('span', {}, 'kg'), h('span', {}, 'reps'), h('span', {})),
        ...Array.from({ length: Number(e.series) || 1 }, (_, k) => {
          const id = `${i}-${k}`, on = X.ok[id], f = e.filas?.[k];
          const val = X.valores[id] || (f ? { kg: (sug && filasDe(e).every(x => x.kg === f.kg) ? sug : f.kg) || '', reps: f.reps || '' } : { kg: sug || e.kg || '', reps: e.reps || '' });
          return h('div', { class: `sa-serie${on ? ' hecha' : ''}` }, h('span', { class: 'n' }, String(k + 1)),
            h('input', { class: 'sa-in sa-paso', inputmode: 'decimal', enterkeyhint: 'next', onkeydown: alSiguiente, value: String(val.kg).replace('.', ','), 'aria-label': 'kg', onchange: (ev) => { X.valores[id] = { ...val, kg: Number(String(ev.target.value).replace(',', '.')) || 0 }; guardar(); } }),
            h('input', { class: 'sa-in sa-paso', inputmode: 'numeric', enterkeyhint: 'next', onkeydown: alSiguiente, value: String(val.reps), 'aria-label': 'repeticiones', onchange: (ev) => { X.valores[id] = { ...(X.valores[id] || val), reps: Number(ev.target.value) || 0 }; guardar(); } }),
            h('button', { type: 'button', class: 'sa-ck', 'aria-label': 'Serie hecha', onclick: () => { X.valores[id] = X.valores[id] || val; X.ok[id] = !on; if (!on) { X.descansoHasta = Date.now() + dsc * 1000; X.descansoTotal = dsc; X.avisado = false; } guardar(); repintar(); } }));
        })] });
  });
  // Partes sin series (calentamiento, cinta, natación…): los campos que elegiste para esa actividad.
  // Con una sola parte el tiempo lo toma el cronómetro; con varias se anotan los minutos de cada una.
  partes.forEach((p, pi) => {
    if (D.parteSeries(p)) return;
    const act = D.actividad(p.actividadId), campos = act?.campos || [];
    const conMin = campos.includes('tiempo') && partes.length > 1;
    const otros = [...(conMin ? ['tiempo'] : []), ...campos.filter(c => c !== 'series' && c !== 'tiempo')];
    const clave = (c) => (partes.length > 1 ? `${pi}:${c}` : c);
    const panel = M.panel({ titulo: act?.nombre || 'Actividad', sub: p.objetivo || (p.minutos ? `Unos ${p.minutos} min` : 'Anotá cómo te fue'), ancho: 4, alto: 1,
      cuerpo: [campos.includes('tiempo') && !conMin ? h('p', { class: 'sa-ant' }, 'El tiempo lo toma el cronómetro.') : null,
        ...otros.map(c => h('label', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, c === 'tiempo' ? 'Minutos' : S.nombreCampo(c)),
          h(c === 'notas' ? 'textarea' : 'input', { class: `sa-in sa-paso${c === 'notas' ? '' : ' corto'}`, inputmode: c === 'notas' ? null : 'decimal', enterkeyhint: 'next', onkeydown: c === 'notas' ? null : alSiguiente,
            value: X.medidas[clave(c)] ?? (c === 'tiempo' ? p.minutos || '' : ''), oninput: (ev) => { X.medidas[clave(c)] = ev.target.value; guardar(); } }, c === 'notas' ? X.medidas[clave(c)] || '' : null)))] });
    // En el orden de la rutina: el calentamiento antes de los ejercicios, la cinta del final después.
    const antes = ejercicios.filter(x => x.parte < pi).length + paneles.filter(x => x.dataset?.parte !== undefined && Number(x.dataset.parte) < pi).length;
    panel.dataset.parte = String(pi);
    paneles.splice(antes, 0, panel);
  });
  const mas = M.panel({ ancho: 4, alto: 1, clase: 'mo-agregar', cuerpo: h('button', { type: 'button', class: 'mo-agregar-b', onclick: async () => {
    const v = await ctx.formulario({ titulo: 'Sumar un ejercicio', campos: [{ id: 'n', etiqueta: 'Ejercicio', requerido: true }, { id: 'series', etiqueta: 'Series', tipo: 'numero', valor: 3 }, { id: 'reps', etiqueta: 'Repeticiones', tipo: 'numero', valor: 10 }, { id: 'kg', etiqueta: 'Peso (kg)', tipo: 'numero', valor: '' }] });
    if (v?.n) { X.extras.push({ n: v.n.trim(), series: Number(v.series) || 3, reps: Number(v.reps) || 10, kg: Number(v.kg) || 0 }); guardar(); repintar(); }
  } }, ctx.icono('mas'), 'Sumar un ejercicio') });
  return { paneles: [top, ...paneles, mas], filas: `auto repeat(${Math.max(2, Math.ceil((paneles.length + 1) / 3))}, minmax(0, 1fr))` };
}
async function guardarSesion(ctx, X) {
  const r = D.rutina(X.rutinaId);
  const partes = S.partesDe(r || { actividadId: X.actividadId });
  const series = [];
  listaEjercicios(partes, X).forEach(({ e, k: i }) => { for (let k = 0; k < (Number(e.series) || 1); k++) { const id = `${i}-${k}`; if (X.ok[id]) series.push({ ej: e.n, kg: Number(X.valores[id]?.kg) || 0, reps: Number(X.valores[id]?.reps) || 0 }); } });
  // Lo de cada parte sin series (con varias partes, las claves vienen como "parte:campo").
  const num = (m) => { for (const c of ['tiempo', 'distancia', 'velocidad', 'inclinacion', 'calorias', 'pulsaciones']) if (m[c] !== undefined && m[c] !== '') m[c] = Number(String(m[c]).replace(',', '.')) || 0; return m; };
  const cardio = partes.map((p, pi) => ({ p, pi })).filter(({ p }) => !D.parteSeries(p)).map(({ p, pi }) => {
    const m = {};
    if (partes.length > 1) { for (const [k, v] of Object.entries(X.medidas)) if (k.startsWith(`${pi}:`)) m[k.slice(k.indexOf(':') + 1)] = v; if (m.tiempo === undefined && p.minutos && (D.actividad(p.actividadId)?.campos || []).includes('tiempo')) m.tiempo = p.minutos; }
    else { Object.assign(m, X.medidas); if ((D.actividad(p.actividadId)?.campos || []).includes('tiempo')) m.tiempo = Math.round(segundos(X) / 60); }
    return { actividadId: p.actividadId, medidas: num(m) };
  });
  const medidas = cardio[0]?.medidas || {};
  let temaId = X.temaId || '';
  const molestia = (X.molestia || '').trim();
  if (molestia && temaId) {
    const nota = { fecha: S.hoyISO(), texto: `Molestia al entrenar (${X.nombre}${X.esfuerzo ? `, esfuerzo ${X.esfuerzo}` : ''}): ${molestia}` };
    if (temaId === '@nuevo') temaId = await ctx.datos('temas').crear({ nombre: molestia.slice(0, 40), abierto: true, desde: S.hoyISO(), historia: [nota], indicaciones: '' });
    else { const t = D.temas.find(x => x.id === temaId); if (t) await ctx.datos('temas').actualizar(t.id, { historia: [...(t.historia || []), nota] }); }
  }
  const d = new Date(X.inicioMs);
  await ctx.datos('sesiones').crear({ fecha: S.aISO(d), inicio: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, rutinaId: X.rutinaId, nombre: X.nombre, actividadId: X.actividadId,
    segundos: segundos(X), series, medidas, partes: cardio, esfuerzo: X.esfuerzo || 0, molestia, temaId: molestia && temaId ? temaId : '', minima: !!X.minima });
  guardarSes(null); clearInterval(reloj);
  est.minima = false;
  await completarHabitos(ctx, 'terminar');
  ctx.aviso('Entrenamiento guardado');
  refrescarColumna();
}

// ── Detalle al costado ──
function abrirDetalle(ctx, titulo, contenido, pie = null) {
  const { h } = ctx;
  if (!det) det = ctx.molde.detalle({ clave: 'salud', titulo: '', etiqueta: 'Detalle', alCerrar: () => repintar() });
  det.ponerTitulo(titulo);
  det.cuerpo.replaceChildren(h('div', { class: 'sa-det' }, contenido));
  det.ponerPie(pie);
  det.abrir(document.querySelector('#pantalla > .mo') || document.getElementById('pantalla'));
}
const boton = (h, texto, alTocar, clase = '') => h('button', { type: 'button', class: `boton ${clase}`.trim(), onclick: alTocar }, texto);

function editarPlan(ctx) {
  const { h } = ctx;
  const dias = [...D.plan];
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  abrirDetalle(ctx, 'Plan de la semana', [h('small', { class: 'sa-sub' }, 'Qué rutina toca cada día. Se repite todas las semanas.'),
    ...[5, 6, 0, 1, 2, 3, 4].map(i => [DIAS[i], i]).map(([d, i]) => h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, d),
      h('select', { class: 'sa-in', onchange: (e) => { dias[i] = e.target.value; } }, h('option', { value: '' }, 'Descanso'), D.rutinas.map(r => h('option', { value: r.id, selected: dias[i] === r.id }, r.nombre))))),
    D.rutinas.length ? null : h('p', { class: 'sa-nota' }, 'Primero armá una rutina.')],
  [boton(h, 'Guardar', async () => { await S.guardarAjuste(ctx, 'plan', { dias }); det.cerrar(); }, 'principal')]);
}

function editarRutina(ctx, r) {
  const { h } = ctx;
  // Una rutina tiene partes, cada una de una actividad (ej. Calentamiento 10 min → Gimnasio con ejercicios → Cinta 20 min).
  const nuevaParte = (actividadId = D.actividades.find(a => (a.campos || []).includes('series'))?.id || D.actividades[0]?.id || '') => ({ actividadId, ejercicios: [], objetivo: '', minutos: '' });
  const x = r ? { nombre: r.nombre, partes: JSON.parse(JSON.stringify(S.partesDe(r))) } : { nombre: '', partes: [nuevaParte()] };
  let foco = null;   // dónde poner el cursor después de redibujar (al tocar Enter en un ejercicio)
  const pintar = () => {
    const bloque = (p, pi) => {
      const series = D.parteSeries(p);
      // Enter en un ejercicio: pasa al de abajo; en el último, suma uno nuevo.
      // Enter pasa al cuadro siguiente; en el último, suma un ejercicio nuevo.
      const enter = (ev) => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        const todos = [...document.querySelectorAll('.sa-ed-paso')], sig = todos[todos.indexOf(ev.target) + 1];
        if (sig) { sig.focus(); sig.select?.(); return; }
        p.ejercicios.push({ n: '', filas: [{ kg: 0, reps: 10 }, { kg: 0, reps: 10 }, { kg: 0, reps: 10 }], descanso: '' });
        foco = `${pi}-${p.ejercicios.length - 1}`; pintar();
      };
      return h('div', { class: 'sa-parte' },
        h('div', { class: 'sa-parte-cab' },
          h('select', { class: 'sa-in', 'aria-label': 'Actividad', onchange: (e) => { p.actividadId = e.target.value; pintar(); } }, D.actividades.map(a => h('option', { value: a.id, selected: a.id === p.actividadId }, a.nombre))),
          h('input', { class: 'sa-in corto', inputmode: 'numeric', value: p.minutos || '', placeholder: 'min', title: 'Minutos (más o menos)', oninput: (e) => { p.minutos = Number(e.target.value) || ''; } }),
          x.partes.length > 1 ? h('button', { type: 'button', class: 'sa-x', title: 'Subir la parte', onclick: () => { if (pi) { [x.partes[pi - 1], x.partes[pi]] = [x.partes[pi], x.partes[pi - 1]]; pintar(); } } }, '↑') : null,
          x.partes.length > 1 ? h('button', { type: 'button', class: 'sa-x', title: 'Sacar la parte', onclick: () => { x.partes.splice(pi, 1); pintar(); } }, '✕') : null),
        series ? null : h('input', { class: 'sa-in', value: p.objetivo || '', placeholder: 'Objetivo, ej.: 30 min a 8,5 km/h con 2 % de inclinación', oninput: (e) => { p.objetivo = e.target.value; } }),
        // 0.73: títulos de cada cuadro (en el celular el nombre va en su propia fila y los números abajo).
        // 0.73: cada ejercicio como se ve al entrenar: una línea por serie con su kg y sus repeticiones
        // (se pueden hacer 2 series con un peso y 2 con otro). Cambiar "Series" agrega o saca líneas.
        ...(series ? p.ejercicios.map((e, i) => {
          const filas = filasDe(e);
          const cambiarSeries = (n) => { n = Math.max(1, Math.min(12, Number(n) || 1)); const ult = filas[filas.length - 1] || { kg: 0, reps: 10 };
            e.filas = Array.from({ length: n }, (_, k) => ({ ...(filas[k] || ult) })); pintar(); };
          return h('div', { class: 'sa-ejcard' },
            h('div', { class: 'sa-ejcard-cab' },
              h('input', { class: 'sa-in sa-ed-paso', value: e.n, placeholder: 'Ejercicio', 'data-foco': `${pi}-${i}`, enterkeyhint: 'next', onkeydown: enter, oninput: (ev) => { e.n = ev.target.value; } }),
              h('button', { type: 'button', class: 'sa-x', title: 'Subir', onclick: () => { if (i) { [p.ejercicios[i - 1], p.ejercicios[i]] = [p.ejercicios[i], p.ejercicios[i - 1]]; pintar(); } } }, '↑'),
              h('button', { type: 'button', class: 'sa-x', title: 'Sacar', onclick: () => { p.ejercicios.splice(i, 1); pintar(); } }, '✕')),
            h('div', { class: 'sa-ejcard-op' },
              h('label', {}, 'Series', h('input', { class: 'sa-in', inputmode: 'numeric', value: filas.length, onchange: (ev) => cambiarSeries(ev.target.value) })),
              h('label', {}, 'Descanso', h('input', { class: 'sa-in', inputmode: 'numeric', value: e.descanso || '', placeholder: String(D.config.descanso || 90), title: 'Segundos (vacío = el general)', oninput: (ev) => { e.descanso = Number(ev.target.value) || ''; } }), 's')),
            h('div', { class: 'sa-serie cab' }, h('span', {}, '#'), h('span', {}, 'kg'), h('span', {}, 'reps'), h('span', {})),
            ...filas.map((f, k) => h('div', { class: 'sa-serie' }, h('span', { class: 'n' }, String(k + 1)),
              h('input', { class: 'sa-in sa-ed-paso', inputmode: 'decimal', enterkeyhint: 'next', onkeydown: enter, value: f.kg ? String(f.kg).replace('.', ',') : '', placeholder: '0', 'aria-label': 'kg',
                oninput: (ev) => { f.kg = Number(String(ev.target.value).replace(',', '.')) || 0; e.filas = filas; } }),
              h('input', { class: 'sa-in sa-ed-paso', inputmode: 'numeric', enterkeyhint: 'next', onkeydown: enter, value: f.reps || '', 'aria-label': 'repeticiones',
                oninput: (ev) => { f.reps = Number(ev.target.value) || 0; e.filas = filas; } }),
              filas.length > 1 ? h('button', { type: 'button', class: 'sa-x', title: 'Sacar esta serie', onclick: () => { filas.splice(k, 1); e.filas = filas; pintar(); } }, '✕') : h('span', {}))));
        }) : []),
        series ? h('button', { type: 'button', class: 'sa-mas', onclick: () => { p.ejercicios.push({ n: '', filas: [{ kg: 0, reps: 10 }, { kg: 0, reps: 10 }, { kg: 0, reps: 10 }], descanso: '' }); foco = `${pi}-${p.ejercicios.length - 1}`; pintar(); } }, '+ Ejercicio') : null);
    };
    abrirDetalle(ctx, r ? 'Rutina' : 'Nueva rutina', [
      h('label', { class: 'sa-campo' }, 'Nombre', h('input', { class: 'sa-in', value: x.nombre, placeholder: 'Ej.: Día A · Empuje', oninput: (e) => { x.nombre = e.target.value; } })),
      h('h4', {}, 'Partes'),
      ...x.partes.map(bloque),
      h('button', { type: 'button', class: 'sa-mas', onclick: () => { x.partes.push(nuevaParte(D.actividades.find(a => !(a.campos || []).includes('series'))?.id)); pintar(); } }, '+ Parte (calentamiento, cinta…)'),
      h('p', { class: 'sa-nota' }, 'Cada serie con su peso y sus repeticiones, igual que al entrenar. Descanso en segundos (vacío = el general). Enter pasa al cuadro siguiente. Después la app recuerda lo de la vez anterior.'),
    ], [r ? boton(h, 'Borrar', async () => { if (await ctx.confirmar(`¿Borrar la rutina “${r.nombre}”? Los entrenamientos hechos quedan.`, { si: 'Borrar', peligro: true })) { await ctx.datos('rutinas').borrar(r.id); det.cerrar(); } }, 'peligro') : null,
      boton(h, 'Guardar', async () => {
        if (!x.nombre.trim()) { ctx.aviso('Ponele un nombre'); return; }
        const partes = x.partes.map(p => ({ actividadId: p.actividadId, ejercicios: D.parteSeries(p) ? p.ejercicios.filter(e => e.n.trim()).map(e => { const filas = filasDe(e); return { ...e, n: e.n.trim(), filas, series: filas.length, reps: filas[0].reps, kg: filas[0].kg }; }) : [], objetivo: D.parteSeries(p) ? '' : p.objetivo || '', minutos: p.minutos || '' }));
        // Se copian también en la forma vieja (primera parte + todos los ejercicios) para lo que todavía la lee.
        const datos = { nombre: x.nombre.trim(), partes, actividadId: partes[0]?.actividadId || '', ejercicios: partes.flatMap(p => p.ejercicios), objetivo: partes.find(p => p.objetivo)?.objetivo || '',
          minutos: partes.reduce((t, p) => t + (Number(p.minutos) || 0), 0) || '' };
        if (r) await ctx.datos('rutinas').actualizar(r.id, datos); else await ctx.datos('rutinas').crear({ ...datos, orden: D.rutinas.length + 1 });
        det.cerrar();
      }, 'principal')]);
    if (foco) { const el = document.querySelector(`[data-foco="${foco}"]`); foco = null; el?.focus(); }
  };
  pintar();
}

// 0.73: un entrenamiento guardado se puede corregir (fecha, kg y repeticiones de cada serie, medidas, esfuerzo, molestia).
function verSesion(ctx, s) {
  const { h } = ctx;
  const x = { fecha: s.fecha, esfuerzo: s.esfuerzo || 0, molestia: s.molestia || '', series: (s.series || []).map(y => ({ ...y })), medidas: { ...(s.medidas || {}) } };
  const num = (v) => Number(String(v).replace(',', '.')) || 0;
  const pintar = () => {
    const por = new Map();
    x.series.forEach((y, k) => por.set(y.ej, [...(por.get(y.ej) || []), k]));
    abrirDetalle(ctx, s.nombre, [
      h('small', { class: 'sa-sub' }, `${s.inicio ? `Empezó ${s.inicio} · ` : ''}${Math.round((s.segundos || 0) / 60)} min${s.minima ? ' · versión mínima' : ''}`),
      h('label', { class: 'sa-campo' }, 'Fecha', h('input', { class: 'sa-in', type: 'date', value: x.fecha, onchange: (e) => { if (e.target.value) x.fecha = e.target.value; } })),
      ...[...por.entries()].map(([ej, ks]) => h('div', { class: 'sa-parte' }, h('b', {}, ej),
        h('div', { class: 'sa-serfila sa-ejcab' }, h('span', {}, 'Serie'), h('span', {}, 'Kg'), h('span', {}, 'Reps'), h('span', {})),
        ...ks.map((k, n) => h('div', { class: 'sa-serfila' }, h('span', {}, String(n + 1)),
          h('input', { class: 'sa-in', inputmode: 'decimal', value: x.series[k].kg ? S.coma(x.series[k].kg) : '', placeholder: '0', oninput: (e) => { x.series[k].kg = num(e.target.value); } }),
          h('input', { class: 'sa-in', inputmode: 'numeric', value: x.series[k].reps || '', oninput: (e) => { x.series[k].reps = num(e.target.value); } }),
          h('button', { type: 'button', class: 'sa-x', title: 'Sacar esta serie', onclick: () => { x.series.splice(k, 1); pintar(); } }, '✕'))))),
      ...Object.keys(x.medidas).filter(c => c !== 'notas').map(c => h('label', { class: 'sa-campo' }, S.nombreCampo(c),
        h('input', { class: 'sa-in', inputmode: 'decimal', value: x.medidas[c] === '' ? '' : String(x.medidas[c]).replace('.', ','), oninput: (e) => { x.medidas[c] = num(e.target.value); } }))),
      h('b', {}, 'Esfuerzo (1 a 10)'),
      h('div', { class: 'sa-esfs' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => h('button', { type: 'button', class: x.esfuerzo === n ? 'on' : '', onclick: () => { x.esfuerzo = x.esfuerzo === n ? 0 : n; pintar(); } }, String(n)))),
      h('label', { class: 'sa-campo' }, 'Molestia', h('textarea', { rows: 2, class: 'sa-in', placeholder: 'Nada', oninput: (e) => { x.molestia = e.target.value; } }, x.molestia)),
    ], [boton(h, 'Borrar', async () => { if (await ctx.confirmar('¿Borrar este entrenamiento?', { si: 'Borrar', peligro: true })) { await ctx.datos('sesiones').borrar(s.id); det.cerrar(); } }, 'peligro'),
      boton(h, 'Guardar', async () => {
        const medidas = { ...x.medidas };
        // Con una sola parte de cardio, lo corregido también va a `partes` (de ahí leen el progreso y los récords).
        const partes = (s.partes || []).length === 1 ? [{ ...s.partes[0], medidas: { ...s.partes[0].medidas, ...medidas } }] : s.partes;
        await ctx.datos('sesiones').actualizar(s.id, { fecha: x.fecha, esfuerzo: x.esfuerzo, molestia: x.molestia.trim(), series: x.series, medidas, ...(partes ? { partes } : {}) });
        ctx.aviso('Entrenamiento corregido'); det.cerrar();
      }, 'principal')]);
  };
  pintar();
}

function elegirRecords(ctx) {
  const { h } = ctx;
  const todos = S.seriesGraficables(D);
  const sel = new Set(D.config.records?.length ? D.config.records : todos.slice(0, 5));
  abrirDetalle(ctx, 'Récords', [h('small', { class: 'sa-sub' }, 'Elegí qué ejercicios seguir.'),
    todos.length ? todos.map(k => h('label', { class: 'sa-chk' }, h('input', { type: 'checkbox', checked: sel.has(k), onchange: (e) => { if (e.target.checked) sel.add(k); else sel.delete(k); } }), S.nombreSerie(D, k))) : h('p', { class: 'sa-nota' }, 'Aparecen cuando entrenes.')],
  [boton(h, 'Guardar', async () => { await S.guardarAjuste(ctx, 'config', { ...D.config, records: [...sel] }); det.cerrar(); }, 'principal')]);
}

async function anotarNumero(ctx, tipo) {
  const tipos = [...new Set([...S.TIPOS_NUM.map(t => t[0]), ...D.numeros.map(n => n.tipo)])];
  const v = await ctx.formulario({ titulo: 'Anotar', textoGuardar: 'Anotar', campos: [
    { id: 'tipo', etiqueta: 'Qué', tipo: 'seleccion', requerido: true, opciones: [...tipos, 'Otro…'], valor: tipo },
    { id: 'otro', etiqueta: 'Si es otro: nombre y unidad (ej. “Triglicéridos mg/dl”)' },
    { id: 'valor', etiqueta: tipo === 'Presión' ? 'Valor (la máxima)' : 'Valor', tipo: 'numero', requerido: true },
    { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', valor: 'hoy' }] });
  if (!v) return;
  let t = v.tipo, u = '';
  if (t === 'Otro…') { const m = String(v.otro || '').trim().match(/^(.*?)(?:\s+(\S+))?$/); t = (m?.[1] || '').trim(); u = m?.[2] || ''; if (!t) return; }
  await ctx.datos('numeros').crear({ tipo: t, unidad: u, fecha: v.fecha || S.hoyISO(), valor: Number(String(v.valor).replace(',', '.')), origen: 'mano' });
  est.num = t;
  if (t === 'Peso') completarHabitos(ctx, 'peso');
}

// Lee con Gemini los análisis nuevos de la carpeta de estudios (Bitácora) y guarda sus valores.
async function leerAnalisis(ctx) {
  if (!D.config.carpetaId) { ctx.aviso('Elegí la carpeta de estudios en Configuración › Salud', { accion: 'Ir', alTocar: () => ctx.navegar('ajustes/salud') }); return; }
  if (!(await pedir(ctx, 'gemini-hay-clave', {}, false))) { ctx.aviso('Falta la clave de Gemini (Configuración › Claves)'); return; }
  const notas = await pedir(ctx, 'notas-de-carpeta', { carpetaId: D.config.carpetaId }, []);
  const nuevas = notas.filter(n => !D.leidas.includes(n.id) && (n.contenido || n.texto));
  if (!nuevas.length) { ctx.aviso(notas.length ? 'No hay análisis nuevos para leer.' : 'La carpeta de estudios está vacía.'); return; }
  ctx.aviso(`Leyendo ${nuevas.length} ${nuevas.length === 1 ? 'archivo' : 'archivos'}…`);
  let total = 0;
  const leidas = [...D.leidas];
  for (const n of nuevas) {
    const pregunta = `Del siguiente estudio médico, sacá los valores numéricos de laboratorio o mediciones (colesterol, glucemia, triglicéridos, vitamina D, hemoglobina, presión, peso, etc.). Respondé SOLO con JSON: {"fecha":"AAAA-MM-DD","valores":[{"nombre":"Colesterol","valor":190,"unidad":"mg/dl"}]}. Si no es un análisis, devolvé {"valores":[]}. Nombres cortos en español, con mayúscula inicial.\nTítulo: ${n.titulo}\nFecha del archivo: ${n.fecha || ''}\nTexto:\n${String(n.contenido || n.texto).slice(0, 6000)}`;
    try {
      const r = await ctx.pedir('gemini-preguntar', { texto: pregunta });
      const txt = typeof r === 'string' ? r : r?.texto || '';
      const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(j.fecha || '') ? j.fecha : (n.fecha || S.hoyISO());
      for (const x of j.valores || []) {
        const valor = Number(String(x.valor).replace(',', '.'));
        if (!x.nombre || !Number.isFinite(valor)) continue;
        await ctx.datos('numeros').crear({ tipo: String(x.nombre).trim(), unidad: x.unidad || '', fecha, valor, origen: 'analisis', notaId: n.id });
        total++;
      }
      leidas.push(n.id);
    } catch (e) { console.warn('Salud: no se pudo leer', n.titulo, e); }
  }
  await S.guardarAjuste(ctx, 'leidas', { ids: leidas });
  ctx.aviso(total ? `Listo: ${total} valores nuevos en Mis números.` : 'No encontré valores en esos archivos.');
}

function editarFicha(ctx) {
  const { h } = ctx;
  const F = { ...D.ficha };
  const campo = (k, t, ph = '', largo = false) => h('label', { class: 'sa-campo' }, t, h(largo ? 'textarea' : 'input', { class: 'sa-in', rows: largo ? 2 : null, value: largo ? null : F[k] || '', placeholder: ph, oninput: (e) => { F[k] = e.target.value; } }, largo ? F[k] || '' : null));
  abrirDetalle(ctx, 'Ficha rápida', [campo('sangre', 'Grupo sanguíneo', 'Ej.: 0+'), campo('alergias', 'Alergias', 'Ej.: Penicilina'), campo('obra', 'Obra social y plan'), campo('numero', 'N.º de afiliado'),
    campo('contacto', 'Contacto de emergencia', 'Nombre'), campo('telefono', 'Teléfono de emergencia'), campo('medicacion', 'Medicación habitual', 'Ninguna', true), campo('vacunas', 'Vacunas', 'Ej.: Antitetánica 2022 · Gripe 2026', true), campo('cirugias', 'Cirugías', '', true)],
  [boton(h, 'Guardar', async () => { await S.guardarAjuste(ctx, 'ficha', F); det.cerrar(); }, 'principal')]);
}

function editarTema(ctx, t) {
  const { h } = ctx;
  const x = t ? JSON.parse(JSON.stringify(t)) : { nombre: '', abierto: true, desde: S.hoyISO(), historia: [], indicaciones: '' };
  let nueva = '';
  const pintar = () => abrirDetalle(ctx, t ? x.nombre : 'Nuevo tema', [
    t ? null : h('label', { class: 'sa-campo' }, 'Nombre', h('input', { class: 'sa-in', placeholder: 'Ej.: Rodilla izquierda', oninput: (e) => { x.nombre = e.target.value; } })),
    h('label', { class: 'sa-chk' }, h('input', { type: 'checkbox', checked: x.abierto, onchange: (e) => { x.abierto = e.target.checked; } }), 'Abierto (todavía lo estás tratando)'),
    h('h4', {}, 'Historia'),
    ...(x.historia || []).map((n, i) => fila(h, { tit: n.texto, sub: S.fechaCorta(n.fecha), der: h('button', { type: 'button', class: 'sa-x', title: 'Sacar', onclick: () => { x.historia.splice(i, 1); pintar(); } }, '✕') })),
    h('div', { class: 'sa-ejfila dos' }, h('input', { class: 'sa-in', placeholder: 'Consulta, estudio, qué te dijeron…', oninput: (e) => { nueva = e.target.value; } }),
      h('button', { type: 'button', class: 'boton', onclick: () => { if (nueva.trim()) { x.historia.push({ fecha: S.hoyISO(), texto: nueva.trim() }); nueva = ''; pintar(); } } }, 'Sumar')),
    h('h4', {}, 'Indicaciones'),
    h('textarea', { class: 'sa-in', rows: 3, placeholder: 'Ej.: nada de sentadilla profunda por 2 semanas', oninput: (e) => { x.indicaciones = e.target.value; } }, x.indicaciones || ''),
    h('p', { class: 'sa-nota' }, 'Los turnos, controles y remedios de este tema van como tareas del área Salud; los estudios, en tu carpeta de la Bitácora.')],
  [t ? boton(h, 'Borrar', async () => { if (await ctx.confirmar(`¿Borrar el tema “${t.nombre}”?`, { si: 'Borrar', peligro: true })) { await ctx.datos('temas').borrar(t.id); det.cerrar(); } }, 'peligro') : null,
    boton(h, 'Guardar', async () => {
      if (!x.nombre.trim()) { ctx.aviso('Ponele un nombre'); return; }
      const datos = { nombre: x.nombre.trim(), abierto: x.abierto, desde: x.desde, historia: x.historia, indicaciones: x.indicaciones };
      if (t) await ctx.datos('temas').actualizar(t.id, datos); else await ctx.datos('temas').crear(datos);
      det.cerrar();
    }, 'principal')]);
  pintar();
}

function sumarFoto(ctx) {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  i.onchange = async () => {
    const f = i.files?.[0]; if (!f) return;
    try {
      ctx.aviso('Subiendo la foto a Drive…');
      const adj = await ctx.archivos.subir(f);
      await ctx.datos('fotos').crear({ fecha: S.hoyISO(), adj });
      ctx.aviso(adj.pendiente ? 'Guardada: se sube a Drive cuando haya conexión.' : 'Foto guardada en Drive.');
    } catch (e) { ctx.aviso(`No se pudo subir: ${e.message}`); }
  };
  i.click();
}
async function tocarFoto(ctx, f) {
  const { h } = ctx;
  est.compara = est.compara.includes(f.id) ? est.compara.filter(x => x !== f.id) : [...est.compara, f.id].slice(-2);
  repintar();
  if (est.compara.length < 1) return;
  const fotos = est.compara.map(id => D.fotos.find(x => x.id === id)).filter(Boolean).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const imgs = fotos.map(x => { const caja = h('figure', { class: 'sa-ver' }, h('div', {}, 'Cargando…'), h('figcaption', {}, S.mesAnio(x.fecha)));
    ctx.archivos.urlImagen(x.adj).then(u => { caja.firstChild.replaceChildren(u ? h('img', { src: u, alt: S.mesAnio(x.fecha) }) : 'No se pudo traer de Drive'); }).catch(() => {}); return caja; });
  abrirDetalle(ctx, fotos.length > 1 ? 'Comparar' : 'Foto de progreso', [h('div', { class: `sa-vers${fotos.length > 1 ? ' dos' : ''}` }, imgs),
    fotos.length < 2 ? h('p', { class: 'sa-nota' }, 'Tocá otra foto para verlas lado a lado.') : null],
  [fotos.length === 1 ? boton(h, 'Borrar', async () => { if (await ctx.confirmar('¿Borrar esta foto? También se borra de Drive.', { si: 'Borrar', peligro: true })) { try { await ctx.archivos.borrar(fotos[0].adj); } catch { /* ya no estaba */ } await ctx.datos('fotos').borrar(fotos[0].id); est.compara = []; det.cerrar(); } }, 'peligro') : null]);
}

// "el área Salud" o "Personal › Salud" (para los textos de Configuración).
function lugarTexto(C, areas) {
  const a = areas.find(x => x.nombre.toLowerCase() === String(C.area || 'Salud').toLowerCase());
  const camino = [];
  for (let c = a?.carpetas.find(x => x.id === C.areaCarpeta); c; c = a.carpetas.find(x => x.id === c.padreId)) camino.unshift(c.nombre);
  return camino.length ? `${a.nombre} › ${camino.join(' › ')}` : `“${C.area || 'Salud'}”`;
}
// ── Configuración › Salud ──
async function configuracionSalud(contenedor, ctx) {
  cargarEstilos();
  const { h, molde: M } = ctx;
  const pintar = async () => {
    D = await S.cargar(ctx);
    const C = D.config;
    const habitos = await pedir(ctx, 'habitos-de-area', { nombre: C.area || 'Salud', carpetaId: C.areaCarpeta || '' }, []);
    const areas = await pedir(ctx, 'areas-y-carpetas', {}, []);
    const lugar = lugarTexto(C, areas);
    const carpetas = await pedir(ctx, 'metas-carpetas', {}, []);
    const guardar = async (cambios) => { await S.guardarAjuste(ctx, 'config', { ...C, ...cambios }); pintar(); };
    const EV = [['', 'Nada (la tildo en Tareas)'], ['empezar', 'Empezar un entrenamiento'], ['terminar', 'Terminar un entrenamiento'], ['peso', 'Anotar el peso']];
    contenedor.replaceChildren(M.pantalla([
      M.panel({ titulo: 'Qué completa cada hábito', sub: `Los hábitos de ${lugar} (tareas que se repiten con “Es un hábito”)`, cuerpo: [
        ...(habitos.length ? habitos.map(x => h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, x.titulo, h('small', {}, `racha ${x.racha || 0}`)),
          h('select', { class: 'sa-in', onchange: (e) => { const hb = { ...(C.habitos || {}) }; if (e.target.value) hb[x.id] = e.target.value; else delete hb[x.id]; guardar({ habitos: hb }); } },
            EV.map(([v, t]) => h('option', { value: v, selected: (C.habitos?.[x.id] || (!Object.keys(C.habitos || {}).length && /entren/i.test(x.titulo) ? 'empezar' : '')) === v }, t)))))
          : [h('p', { class: 'sa-nota' }, `Todavía no hay hábitos en ${lugar}. Creá ahí en Tareas una tarea que se repita (ej. “Entrenar”) con “Es un hábito”.`)]),
        // Dónde vive Salud en Tareas: un área y, si querés, una carpeta o subcarpeta (ej. Personal › Salud).
        h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, 'Área de Tareas', h('small', {}, 'Dónde están tus tareas y hábitos de salud')),
          h('select', { class: 'sa-in', onchange: (e) => guardar({ area: e.target.value, areaCarpeta: '' }) },
            areas.some(a => a.nombre.toLowerCase() === String(C.area || 'Salud').toLowerCase()) ? null : h('option', { value: C.area || 'Salud', selected: true }, `${C.area || 'Salud'} (no existe)`),
            areas.map(a => h('option', { value: a.nombre, selected: a.nombre.toLowerCase() === String(C.area || 'Salud').toLowerCase() }, a.nombre)))),
        (() => {
          const a = areas.find(x => x.nombre.toLowerCase() === String(C.area || 'Salud').toLowerCase());
          if (!a?.carpetas.length) return null;
          const arbol = (padre, nivel) => a.carpetas.filter(c => c.padreId === padre).flatMap(c => [h('option', { value: c.id, selected: C.areaCarpeta === c.id }, `${'— '.repeat(nivel)}${c.nombre}`), ...arbol(c.id, nivel + 1)]);
          return h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, 'Carpeta', h('small', {}, 'Opcional: carpeta o subcarpeta dentro del área')),
            h('select', { class: 'sa-in', onchange: (e) => guardar({ areaCarpeta: e.target.value }) }, h('option', { value: '' }, 'Toda el área'), arbol('', 0)));
        })(),
        h('p', { class: 'sa-nota' }, 'Cuando pasa, la tarea de hoy queda completada en Tareas y suma a la racha y a la revisión del viernes.')] }),
      M.panel({ titulo: 'Actividades', sub: 'Cada una anota lo que elijas', cuerpo: [
        ...D.actividades.map(a => h('button', { type: 'button', class: 'sa-act', onclick: () => editarActividad(ctx, a, pintar) }, h('b', {}, a.nombre), h('div', { class: 'sa-campos' }, (a.campos || []).map(c => h('i', {}, S.nombreCampo(c)))))),
        h('button', { type: 'button', class: 'sa-mas', onclick: () => editarActividad(ctx, null, pintar) }, '+ Nueva actividad (natación, bici, yoga…)')] }),
      M.panel({ titulo: 'Entrenamiento', cuerpo: [
        h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, 'Descanso entre series', h('small', {}, 'Suena y vibra al terminar')),
          h('select', { class: 'sa-in', onchange: (e) => guardar({ descanso: Number(e.target.value) }) }, [45, 60, 90, 120, 150, 180].map(s => h('option', { value: s, selected: Number(C.descanso) === s }, `${s} s`)))),
        h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, 'Versión mínima', h('small', {}, 'La rutina para un día difícil')),
          h('select', { class: 'sa-in', onchange: (e) => guardar({ minimaId: e.target.value }) }, h('option', { value: '' }, 'Ninguna'), D.rutinas.map(r => h('option', { value: r.id, selected: C.minimaId === r.id }, r.nombre))))] }),
      M.panel({ titulo: 'Estudios', cuerpo: [h('div', { class: 'sa-hl' }, h('span', { class: 'sa-tx' }, 'Carpeta de la Bitácora', h('small', {}, 'De acá se leen los análisis (con Gemini)')),
        h('select', { class: 'sa-in', onchange: (e) => guardar({ carpetaId: e.target.value }) }, h('option', { value: '' }, 'Elegir…'), carpetas.filter(c => !String(c.id).startsWith('@')).map(c => h('option', { value: c.id, selected: C.carpetaId === c.id }, c.nombre))))] }),
    ], { columnas: 2, llenar: false }));
  };
  await pintar();
}
async function editarActividad(ctx, a, alGuardar) {
  const v = await ctx.formulario({ titulo: a ? a.nombre : 'Nueva actividad', campos: [
    { id: 'nombre', etiqueta: 'Nombre', requerido: true, valor: a?.nombre || '' },
    ...S.CAMPOS.map(([c, t]) => ({ id: `c_${c}`, etiqueta: t, tipo: 'casilla', valor: (a?.campos || (c === 'tiempo' ? ['tiempo'] : [])).includes(c) })),
    ...(a ? [{ id: 'borrar', etiqueta: 'Borrar esta actividad', tipo: 'casilla' }] : [])] });
  if (!v) return;
  if (v.borrar && a) { await ctx.datos('actividades').borrar(a.id); alGuardar(); return; }
  const datos = { nombre: v.nombre.trim(), campos: S.CAMPOS.map(c => c[0]).filter(c => v[`c_${c}`]) };
  if (a) await ctx.datos('actividades').actualizar(a.id, datos); else await ctx.datos('actividades').crear({ ...datos, orden: D.actividades.length + 1 });
  alGuardar();
}

export default {
  id: 'salud',
  nombre: 'Salud',
  pestañasCel: true,
  configuracion: configuracionSalud,

  columna(ctx) {
    const ruta = location.hash.replace(/^#\/salud\/?/, '').split('/')[0] || 'entreno';
    const pest = (id, nombre, icono, href) => ({ id, nombre, icono, href, activa: ruta === id, modo: 'ambos' });
    const X = leerSes();
    const hoyR = D ? S.rutinaDeHoy(D) : null;
    return {
      contexto: X ? (X.fin ? 'Entrenamiento terminado' : 'Entrenando ahora') : hoyR ? `Hoy: ${hoyR.nombre}` : 'Hoy: descanso',
      sinFiltros: true,
      configurar: '#/ajustes/salud',
      botones: [{ texto: X ? 'Entrenando' : 'Empezar', icono: 'reloj', alTocar: () => {
        if (X || !hoyR) { location.hash = '#/salud'; if (!X && window.__ctxSalud && D?.rutinas.length) elegirYEmpezar(window.__ctxSalud); return; }
        if (window.__ctxSalud) { location.hash = '#/salud'; empezar(window.__ctxSalud, hoyR); }
      } },
      // Turnos, controles y remedios: se guardan en Tareas, ya con el área Salud puesta.
      { texto: 'Tarea de Salud', signo: '+', icono: 'mas', alTocar: () => ctx.pedir('nueva-tarea', { area: D?.config.area || 'Salud', carpetaId: D?.config.areaCarpeta || '' }).catch(e => ctx.aviso(e.message)) }],
      grupos: [{ titulo: 'Vistas', pestañas: [
        pest('entreno', 'Entrenamiento', 'reloj', '#/salud'),
        pest('medico', 'Médico', 'salud', '#/salud/medico'),
      ] }],
    };
  },

  async pantalla(contenedor, ctx, sub = []) {
    cargarEstilos();
    window.__ctxSalud = ctx;
    const vista = sub[0] || 'entreno';
    let turno = 0;
    repintar = async () => {
      const mio = ++turno;
      D = await S.cargar(ctx);
      D.diasHab = diasDelHabito(await pedir(ctx, 'habitos-de-area', { nombre: D.config.area || 'Salud', carpetaId: D.config.areaCarpeta || '' }, []));
      if (mio !== turno || !contenedor.isConnected) return;
      const X = leerSes();
      const V = vista === 'medico' ? vistaMedico(ctx) : X ? vistaSesion(ctx) : vistaEntreno(ctx);
      const filas = typeof V.filas === 'number' ? `repeat(${V.filas}, minmax(0, 1fr))` : V.filas;
      contenedor.replaceChildren(V.auto ? ctx.molde.pantalla(V.paneles, { columnas: 1, llenar: false, animar: false, clase: 'sa sa-fin' })
        : ctx.molde.pantalla(V.paneles, { cuadricula: { columnas: 12, filas }, animar: false, clase: 'sa' }));
      dispatchEvent(new Event('mo-encajar'));
      refrescarColumna();
    };
    const X = leerSes();
    if (X && !X.fin) arrancarReloj(ctx);
    await repintar();
    contenedor.querySelectorAll('.mo').forEach(m => m.classList.remove('mo-quieto'));
    // Lo que cambia mientras mirás (otro equipo, un guardado) se vuelve a dibujar.
    const quitar = ctx.alCambiarDatos(() => { if (!det?.abierto()) repintar(); });
    return () => { quitar?.(); det?.cerrar(); };
  },

  // Una foto que se sacó sin conexión ya llegó a Drive: se actualiza su referencia.
  async archivoSubido({ pendiente, archivo }, ctx) {
    for (const f of await ctx.datos('fotos').listar()) if (f.adj?.pendiente === pendiente) await ctx.datos('fotos').actualizar(f.id, { adj: archivo });
  },

  acciones: {
    // salud-datos-objetivo (0.63, para los Objetivos de Tareas): sin id → los datos que ofrece; con { id } → su valor hoy.
    async 'salud-datos-objetivo'({ id } = {}, ctx) {
      const lista = [{ id: 'peso', nombre: 'Peso (el último anotado)', unidad: 'kg' }, { id: 'entrenamientos-mes', nombre: 'Entrenamientos del mes', unidad: '' }, { id: 'km-mes', nombre: 'Km de cardio del mes', unidad: 'km' }];
      if (!id) return lista;
      const D2 = await S.cargar(ctx);
      const mes = S.hoyISO().slice(0, 7);
      if (id === 'peso') return Number(D2.numeros.filter(n => n.tipo === 'Peso').sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1)?.valor) || null;
      const ses = D2.sesiones.filter(x => String(x.fecha).startsWith(mes));
      if (id === 'entrenamientos-mes') return ses.length;
      if (id === 'km-mes') return Math.round(ses.reduce((t, x) => t + S.cardioDe(x).reduce((u, p) => u + (Number(p.medidas?.distancia) || 0), 0), 0) * 10) / 10;
      return null;
    },
    // salud-semana { lunes } → lo de esa semana para la revisión del viernes.
    async 'salud-semana'({ lunes } = {}, ctx) {
      const d = await S.cargar(ctx);
      return S.semana(d, lunes || S.lunesDe());
    },
  },
};
