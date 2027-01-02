// ─────────────────────────────────────────────────────────────
// Paso 4 del sistema — 0.51: la revisión del viernes.
//   1 Mirar la semana (lo arma la app) · 2 Las 3 preguntas · 3 Familia
//   (horarios de la pareja y comidas, con "Repetir") · 4 Armar la semana · 5 Listo.
// Se guarda en tareas/revisiones { lunes, hecha, tarde, sistema, sectores, funciono,
// noFunciono, cambio, noRevisada }. Si no se hace, se arrastra día a día; si llega
// el viernes siguiente, la anterior queda "no revisada".
// ─────────────────────────────────────────────────────────────

import { diasHechos, fueMinima, avanceMeta, diaDificil } from './identidad.js';
import { abrirEditor } from './editor.js';
import { base, baseGuardada, inicioSemana } from './base.js';
import { crearModelo } from './modelo.js';

const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const hoyISO = () => iso(new Date());
const sumar = (s, n) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() + n); return iso(f); };
// Desde 0.59 la semana va de sábado a viernes: "lunes" (nombre viejo) es el sábado que la empieza.
export const lunesDe = (s = hoyISO()) => inicioSemana(s);
const esDe = (r, l) => !!r.lunes && inicioSemana(r.lunes) === l;   // también lee las guardadas con el lunes viejo
const plata = (n) => `$ ${Math.round(n).toLocaleString('es-AR')}`;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaLarga = (s) => { const f = new Date(`${s}T12:00`); return `${DIAS[f.getDay()]} ${f.getDate()}`; };
const corta = (x) => String(x).replace(/^0(\d)/, '$1').replace(':00', '');

export function cargarEstilos() {
  if (document.getElementById('estilos-sistema')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-sistema', rel: 'stylesheet', href: new URL('./sistema.css', import.meta.url).href }));
}

// Cuánto seguiste el sistema en una semana: hábitos hechos (la mínima cuenta) + las 3 de la familia hechas.
// (0.72: las 3 personales de Armar la semana son de Tareas y no entran en la revisión.)
export function medirSemana(todas, areas, lunes) {
  const hasta = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(lunes, i)).filter(x => x <= hoyISO());
  const habs = todas.filter(t => t.habito && !t.enPapelera);
  const las3 = todas.filter(t => t.familia3 && esDe(t.familia3, lunes) && !t.enPapelera);
  const porArea = areas.map(a => {
    const hs = habs.filter(t => t.areaId === a.id), l3 = las3.filter(t => t.areaId === a.id);
    const esperados = hs.length * hasta.length + l3.length;
    const hechos = hs.reduce((s, t) => s + hasta.filter(x => diasHechos(t).has(x)).length, 0) + l3.filter(t => t.estado === 'hecha').length;
    return { a, esperados, hechos, pct: esperados ? Math.round(hechos / esperados * 100) : null, habs: hs, l3 };
  }).filter(x => x.esperados);
  const E = porArea.reduce((s, x) => s + x.esperados, 0), H = porArea.reduce((s, x) => s + x.hechos, 0);
  const minimas = habs.reduce((s, t) => s + hasta.filter(x => fueMinima(t, x) && diasHechos(t).has(x)).length, 0);
  const dificiles = hasta.map(x => [x, diaDificil(x)]).filter(([, v]) => v);
  return { pct: E ? Math.round(H / E * 100) : 0, porArea, las3, minimas, dificiles };
}

// ¿Qué revisión toca? La de esta semana desde el viernes; la anterior si quedó sin hacer.
export function revisionPendiente(revs, hoy = hoyISO()) {
  const lunes = lunesDe(hoy), viernes = sumar(lunes, 6);
  const hecha = (l) => revs.some(r => esDe(r, l) && (r.hecha || r.noRevisada));
  if (hoy >= viernes && !hecha(lunes)) return { lunes, desde: viernes, tarde: Math.round((new Date(`${hoy}T12:00`) - new Date(`${viernes}T12:00`)) / 864e5) };
  const ant = sumar(lunes, -7);
  if (revs.length && !hecha(ant)) return { lunes: ant, desde: sumar(ant, 6), tarde: Math.round((new Date(`${hoy}T12:00`) - new Date(`${sumar(ant, 6)}T12:00`)) / 864e5) };
  return null;
}

function ventana(h, titulo, { alCerrar } = {}) {
  cargarEstilos();
  const cuerpo = h('div', { class: 'rv-cuerpo' }), pie = h('div', { class: 'rv-pie' }), sub = h('small', {});
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); alCerrar?.(); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  const velo = h('div', { class: 'rv-velo', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'rv-caja' }, h('div', { class: 'rv-cab' }, h('div', {}, h('h2', {}, titulo), sub), h('button', { type: 'button', class: 'rv-x', 'aria-label': 'Cerrar', onclick: () => cerrar() }, '×')), cuerpo, pie));
  addEventListener('keydown', tecla);
  document.body.append(velo);
  return { cuerpo, pie, sub, cerrar };
}

// Si ya es viernes y la de la semana anterior nunca se hizo, queda "no revisada".
export async function ponerAlDia(ctx) {
  const col = ctx.datos('revisiones');
  const revs = await col.listar();
  const lunes = lunesDe(), ant = sumar(lunes, -7);
  if (hoyISO() >= sumar(lunes, 6) && !revs.some(r => esDe(r, ant)) && revs.length) await col.crear({ lunes: ant, noRevisada: true });
  return col.listar();
}

// Los pasos (0.72): lo de Familia va en 4 fases (cada una con "Repetir esta semana") y antes de guardar se ve todo junto.
// Mientras la completás se guarda sola como BORRADOR (en el servidor, como todo): si la cerrás, la seguís después.
// Queda firme recién al tocar "Guardar revisión" en el Resumen; ahí también se le pasa a Familia lo de la semana que viene.
export async function abrirRevision(E, datos, { areas, lunes: pedido } = {}) {
  const { h, ctx } = E;
  const d = () => datos();
  const col = ctx.datos('revisiones');
  const revs = await ponerAlDia(ctx);
  // Qué semana: la pedida (desde Familia › Resúmenes), la pendiente, o la última hecha (para verla o corregirla).
  const semanaDe = (l, r) => ({ lunes: l, desde: sumar(l, 6), tarde: r?.tarde || 0 });
  let pend;
  if (pedido) { const l = inicioSemana(pedido); pend = semanaDe(l, revs.find(r => esDe(r, l))); }
  else pend = revisionPendiente(revs);
  if (!pend) { const ult = revs.filter(r => r.hecha).sort((a, b) => b.lunes.localeCompare(a.lunes))[0]; pend = ult ? semanaDe(inicioSemana(ult.lunes), ult) : semanaDe(lunesDe()); }
  let reg = revs.find(r => esDe(r, pend.lunes)) || null;
  const yaHecha = !!reg?.hecha;
  const antes = sumar(pend.lunes, -7);
  const ant = revs.find(r => esDe(r, antes));
  const M = medirSemana(d().todas, areas, pend.lunes);
  const pedir = async (accion, datos, sino = null) => { try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; } };
  const lunesSig = sumar(pend.lunes, 7);
  const [famSig, famEsta, G, Sal] = await Promise.all([
    pedir('familia-semana', { lunes: lunesSig }), pedir('familia-semana', { lunes: pend.lunes }),
    pedir('gastos-por-persona', { desde: pend.lunes, hasta: sumar(pend.lunes, 6) }),
    pedir('salud-semana', { lunes: pend.lunes }),
  ]);
  const metas = (await ctx.datos('metas').listar()).filter(x => !x.archivada);
  const fam = !!famSig?.dias;
  const pareja = famSig?.pareja || 'tu pareja', Pareja = pareja.replace(/^./, c => c.toUpperCase()), bebe = famSig?.bebe || 'Axel';
  // Un día de Familia → lo que se edita acá.
  const editable = (x) => ({ turno: x.turno?.desde ? { desde: x.turno.desde, hasta: x.turno.hasta } : {}, yo: { ...x.yo }, sinClase: !!x.sinClase,
    asignado: { ...x.asignado }, manual: { ...x.manual }, comidas: structuredClone(x.comidas) });
  const B = reg?.borrador || null;
  const R = {
    funciono: B?.funciono ?? reg?.funciono ?? '', noFunciono: B?.noFunciono ?? reg?.noFunciono ?? '', cambio: B?.cambio ?? reg?.cambio ?? '',
    dias: B?.dias || (fam ? famSig.dias.map(editable) : []),
  };
  // Las 3 de la familia para la semana que viene (de cualquier área): en el borrador van solo los ids; quedan en las tareas al guardar.
  const ya3 = d().todas.filter(t => t.familia3 && esDe(t.familia3, sumar(pend.lunes, 7)) && !t.enPapelera);
  R.fam3 = B?.fam3 || ya3.map(t => t.id);
  R.principal3 = B?.principal3 ?? (ya3.find(t => t.familia3.principal)?.id || '');
  const nuevas = [];   // tareas creadas con el + mientras la revisión está abierta
  const tarea = (id) => d().tarea?.(id) || d().todas.find(t => t.id === id) || nuevas.find(t => t.id === id);
  let calc = fam ? famSig.dias : [];   // lo que calcula Familia con lo cargado (quién deja, retira, cuida, quién come afuera)
  let sucio = !!B?.dias;
  const PASOS = ['Mirar la semana', 'Las 3 preguntas', `Trabajo de ${Pareja}`, 'Tu trabajo', `Jardín de ${bebe}`, 'Comidas', 'Las 3 de la familia', 'Resumen'];
  let paso = B?.paso || (yaHecha ? 8 : 1);
  let hasta = yaHecha ? 8 : paso;    // hasta qué paso podés saltar tocando las pastillas
  let guardada = false;

  // ── Borrador ──
  let reloj = null, creando = null;
  const borrador = () => { clearTimeout(reloj); reloj = setTimeout(escribirBorrador, 500); };
  async function escribirBorrador() {
    reloj = null;
    if (guardada) return;
    const b = { funciono: R.funciono, noFunciono: R.noFunciono, cambio: R.cambio, dias: R.dias, fam3: R.fam3, principal3: R.principal3, paso: Math.min(paso, 8), cuando: Date.now() };
    if (creando) await creando;
    if (reg?.id) { await col.actualizar(reg.id, { borrador: b }); reg.borrador = b; }
    else { creando = col.crear({ lunes: pend.lunes, borrador: b }); reg = { id: await creando, lunes: pend.lunes, borrador: b }; creando = null; }
    ponerSub();
  }
  const v = ventana(h, 'Revisión de la semana', {
    alCerrar: () => {
      if (reloj) { clearTimeout(reloj); escribirBorrador(); }
      if (!guardada && reg?.borrador) ctx.aviso(yaHecha ? 'Los cambios quedaron como borrador: se guardan al tocar Guardar' : 'Quedó como borrador: la seguís cuando quieras');
    },
  });
  const ponerSub = () => {
    v.sub.textContent = `Semana del ${fechaLarga(pend.lunes)}${guardada ? '' : ` · paso ${paso} de 8`}`
      + (pend.tarde > 0 && !yaHecha ? ` · la hacés ${pend.tarde} día${pend.tarde > 1 ? 's' : ''} tarde` : '')
      + (guardada ? '' : reg?.borrador ? ' · borrador guardado' : yaHecha ? ' · ya la guardaste: podés corregirla' : '');
  };
  // Familia recalcula quién deja, retira, cuida y quién come en casa con lo que vas cargando.
  async function recalcular() {
    if (!fam || !sucio) return;
    sucio = false;
    calc = (await pedir('familia-simular-semana', { lunes: lunesSig, dias: R.dias })) || calc;
  }
  const cambiar = async (repintar = true) => { sucio = true; borrador(); if (repintar) { await recalcular(); pintar(); } };

  const faltanRespuestas = () => !R.funciono.trim() || !R.noFunciono.trim() || !R.cambio.trim();
  const ir = (n) => { paso = n; hasta = Math.max(hasta, n); if (!yaHecha || reg?.borrador) borrador(); pintar(); };
  async function pintar() {
    if (paso >= 5) await recalcular();
    ponerSub();
    const arriba = v.cuerpo.dataset.paso === String(paso) ? v.cuerpo.scrollTop : 0;
    const bloqueada = (i) => guardada || i + 1 > hasta || (i + 1 > 2 && faltanRespuestas());
    v.cuerpo.replaceChildren(guardada ? listo() : h('div', { class: 'rv-pasos' }, PASOS.map((p, i) => h('button', {
      type: 'button', class: `rv-pasto ${i + 1 === paso ? 'on' : i + 1 < hasta ? 'ok' : ''}`, disabled: bloqueada(i) && i + 1 !== paso,
      onclick: () => ir(i + 1) }, `${i + 1}. ${p}`))), ...(guardada ? [] : [[p1, p2, p3, p4, p5, p6, p7, p8][paso - 1]()]));   // replaceChildren(null) escribiría "null"
    v.cuerpo.dataset.paso = String(paso); v.cuerpo.scrollTop = arriba;
    const atras = paso > 1 && !guardada ? h('button', { type: 'button', class: 'boton', onclick: () => ir(paso - 1) }, '‹ Atrás') : h('span');
    const falta = paso === 2 && faltanRespuestas();
    const sinPrincipal = paso === 7 && R.fam3.length && !R.principal3;
    const sig = guardada ? h('button', { type: 'button', class: 'boton primario', onclick: () => v.cerrar() }, 'Cerrar')
      : paso < 8 ? h('button', { type: 'button', class: 'boton primario', disabled: falta || sinPrincipal, title: falta ? 'Contestá las 3' : '', onclick: () => ir(paso + 1) }, 'Seguir ›')
      : h('button', { type: 'button', class: 'boton primario', disabled: faltanRespuestas(), onclick: async (e) => { e.currentTarget.disabled = true; await guardar(); pintar(); } }, yaHecha ? '✓ Guardar cambios' : '✓ Guardar revisión');
    const motivo = guardada ? '' : falta || (paso === 8 && faltanRespuestas()) ? 'Contestá las 3 preguntas para seguir' : sinPrincipal ? 'Marcá cuál es la principal (★)' : paso === 8 ? 'Revisá todo: recién al guardar queda firme' : '';
    v.pie.replaceChildren(atras, h('small', { class: 'rv-motivo' }, motivo), sig);
  }

  function p1() {
    return h('div', { class: 'rv-uno' },
      ant && ant.noRevisada ? h('div', { class: 'rv-alerta' }, `La revisión de la semana del ${fechaLarga(ant.lunes)} quedó sin hacer.`) : null,
      h('div', { class: 'rv-grande' }, h('b', {}, `${M.pct} %`), h('span', {}, 'de la semana seguiste el sistema', h('small', {}, 'hábitos cumplidos (la mínima cuenta) y las 3 de la familia'))),
      h('div', { class: 'rv-sec' }, M.porArea.map(x => h('div', {}, h('small', {}, x.a.nombre), h('span', { class: 'rv-barra' }, h('i', { style: `width:${x.pct}%` })), h('b', {}, `${x.pct} %`)))),
      h('div', { class: 'rv-cols' },
        h('div', {}, h('h4', {}, 'Las 3 de la familia'), M.las3.length ? M.las3.map(t => h('div', { class: `rv-l ${t.estado === 'hecha' ? 'si' : 'no'}` }, t.estado === 'hecha' ? '✓ ' : '✕ ', t.titulo, t.familia3.principal ? h('em', {}, ' principal') : null)) : h('p', { class: 'rv-nota' }, 'No elegiste las 3 de la familia.')),
        h('div', {}, h('h4', {}, 'Hábitos'), ...d().todas.filter(t => t.habito && !t.enPapelera).map(t => {
          const dias = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(pend.lunes, i)).filter(x => x <= hoyISO());
          const n = dias.filter(x => diasHechos(t).has(x)).length, mi = dias.filter(x => fueMinima(t, x) && diasHechos(t).has(x)).length;
          return h('div', { class: 'rv-l' }, `${t.titulo}: ${n} de ${dias.length}`, mi ? h('em', {}, ` (${mi} en mínima)`) : null);
        })),
        h('div', {}, h('h4', {}, 'Días difíciles'), M.dificiles.length ? M.dificiles.map(([x, k]) => h('div', { class: 'rv-l' }, `${fechaLarga(x)}: ${k === 'caido' ? 'día caído' : 'poca energía'}`)) : h('p', { class: 'rv-nota' }, 'Ninguno esta semana.')),
        h('div', {}, h('h4', {}, 'Gastos de la semana'), G ? [['Matías', G.vos], [Pareja, G.pareja]].map(([n, x]) => h('div', { class: 'rv-l' }, `${n}: `, h('b', {}, plata(x || 0)))) : h('p', { class: 'rv-nota' }, 'Finanzas no está disponible.')),
        Sal ? h('div', {}, h('h4', {}, 'Salud'),
          h('div', { class: 'rv-l' }, 'Entrenamientos: ', h('b', {}, Sal.plan ? `${Sal.hechos} de ${Sal.plan}` : String(Sal.hechos)), Sal.minimas ? h('em', {}, ` (${Sal.minimas} en mínima)`) : null),
          Sal.peso ? h('div', { class: 'rv-l' }, 'Peso: ', h('b', {}, Sal.peso)) : null,
          ...Sal.records.map(r => h('div', { class: 'rv-l si' }, '★ ', r)),
          ...Sal.molestias.map(m => h('div', { class: 'rv-l no' }, 'Molestia: ', m))) : null,
        h('div', {}, h('h4', {}, 'Metas'), metas.length ? metas.map(x => h('div', { class: 'rv-l' }, `${x.nombre}: `, h('b', {}, `${avanceMeta(x, d().todas)}/${x.objetivo}`))) : h('p', { class: 'rv-nota' }, 'Sin metas.'))));
  }
  function p2() {
    const caja = (k, titulo, ph, color) => h('label', { class: `rv-preg ${color}` }, h('b', {}, titulo),
      h('textarea', { class: 'rv-in', rows: 3, placeholder: ph, oninput: (e) => {
        R[k] = e.target.value; borrador();
        const f = faltanRespuestas(); v.pie.lastChild.disabled = f; v.pie.children[1].textContent = f ? 'Contestá las 3 para seguir' : '';
      } }, R[k]));
    return h('div', {}, h('p', { class: 'rv-nota' }, 'Se mide el sistema, no el resultado: ¿lo pudiste seguir? Si no, ¿fuiste muy exigente?'),
      caja('funciono', '¿Qué funcionó?', 'Ej.: dejar la vianda lista la noche anterior', 'v'),
      caja('noFunciono', '¿Qué no funcionó?', 'Ej.: el martes y el jueves cenamos tarde y no entrené', 'r'),
      caja('cambio', '¿Qué cambiás para la semana que viene?', 'Ej.: cenar 20:30 los días que mi pareja trabaja a la tarde', 'a'),
      ant && !ant.noRevisada && ant.cambio ? h('p', { class: 'rv-nota' }, `La semana pasada dijiste que ibas a cambiar: "${ant.cambio}". ¿Lo hiciste?`) : null);
  }

  // ── Las 4 fases de Familia (la semana que viene) ──
  const sem = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(lunesSig, i));
  const sinFamilia = () => h('p', { class: 'rv-nota' }, 'El módulo Familia no está disponible: este paso se saltea.');
  const cabFase = (titulo, ayuda, repetir) => h('div', { class: 'rv-fila-tit' }, h('div', {}, h('h4', { class: 'rv-h4' }, titulo), ayuda ? h('p', { class: 'rv-nota' }, ayuda) : null),
    famEsta?.dias ? h('button', { type: 'button', class: 'boton', onclick: async () => { famEsta.dias.forEach((x, i) => repetir(R.dias[i], editable(x))); ctx.aviso('Igual que esta semana'); await cambiar(); } }, '↻ Repetir esta semana') : null);
  const seg = (opciones, actual, elegir) => h('span', { class: 'rv-seg' }, opciones.map(([k, t]) => h('button', { type: 'button', class: k === actual ? 'on' : '', onclick: () => elegir(k) }, t)));
  const diaTit = (x) => h('b', { class: 'rv-dia-t' }, fechaLarga(x));

  function p3() {
    if (!fam) return sinFamilia();
    return h('div', {}, cabFase(`Trabajo de ${Pareja}, semana que viene`, 'Tocá las horas para cambiarlas: hora y minutos van por separado.', (a, b) => { a.turno = b.turno; }),
      h('div', { class: 'rv-dias' }, sem.map((x, i) => {
        const t = R.dias[i].turno;
        return h('div', { class: 'rv-dia' }, diaTit(x),
          seg([['si', 'Trabaja'], ['no', 'No trabaja']], t.desde ? 'si' : 'no', (k) => { R.dias[i].turno = k === 'si' ? { desde: t.desde || '07:00', hasta: t.hasta || '15:00' } : {}; cambiar(); }),
          t.desde ? h('div', { class: 'rv-horas' }, horaDoble(h, 'Entra', t.desde, (hh) => { t.desde = hh; cambiar(false); }), horaDoble(h, 'Sale', t.hasta, (hh) => { t.hasta = hh; cambiar(false); })) : null);
      })));
  }
  function p4() {
    if (!fam) return sinFamilia();
    const base = famSig.trabajoBase;
    return h('div', {}, cabFase('Tu trabajo, semana que viene', 'Home office cuenta como estar en casa: podés dejar o retirar y comer acá.', (a, b) => { a.yo = b.yo; }),
      h('div', { class: 'rv-dias' }, sem.map((x, i) => {
        const y = R.dias[i].yo;
        return h('div', { class: 'rv-dia' }, diaTit(x),
          seg([['trabaja', 'Trabaja'], ['home', 'Home'], ['no', 'No trabaja']], y.modo, (k) => { R.dias[i].yo = k === 'no' ? { modo: 'no' } : { modo: k, desde: y.desde || base.desde, hasta: y.hasta || base.hasta }; cambiar(); }),
          y.modo !== 'no' ? h('div', { class: 'rv-horas' }, horaDoble(h, 'Entra', y.desde, (hh) => { y.desde = hh; cambiar(false); }), horaDoble(h, 'Sale', y.hasta, (hh) => { y.hasta = hh; cambiar(false); })) : null);
      })));
  }
  const nombreQ = (q) => q === 'vos' ? 'Matías' : q === 'pareja' ? Pareja : q === 'nadie' ? 'Nadie puede' : String(q || '').replace(/^esp:/, '');
  function quienSel(i, rol, titulo) {
    const c = calc[i], a = R.dias[i].asignado;
    const opciones = [['', `Automático (${c.auto?.[rol] ? nombreQ(c.auto[rol]) : 'no hace falta'})`], ['vos', 'Matías'], ['pareja', Pareja], ...(famSig.personas || []).map(p => [p.id, `${p.n}${p.parentesco ? ` (${p.parentesco})` : ''}`])];
    return h('label', { class: 'rv-quien' }, h('small', {}, titulo),
      h('select', { class: `rv-in rv-sel2${c[rol] === 'nadie' ? ' rojo' : ''}`, onchange: (e) => { if (e.target.value) a[rol] = e.target.value; else delete a[rol]; cambiar(); } },
        opciones.map(([k, t]) => h('option', { value: k, selected: (a[rol] || '') === k }, t))),
      c[rol] === 'nadie' ? h('em', { class: 'rv-rojo' }, 'Ninguno de los dos está libre: elegí quién') : null);
  }
  function p5() {
    if (!fam) return sinFamilia();
    return h('div', {}, cabFase(`Jardín de ${bebe}, semana que viene`, `Con los horarios de los pasos 3 y 4, la app propone quién deja, retira o cuida a ${bebe}. Cambialo si hace falta.`, (a, b) => { a.sinClase = b.sinClase; a.asignado = b.asignado; }),
      h('div', { class: 'rv-dias' }, sem.map((x, i) => {
        const c = calc[i], puedeSinClase = c.esDiaJardin && !c.feriado && !c.periodo;
        const estado = c.hayJardin ? 'Hay jardín' : c.feriado ? `Feriado: ${c.feriado}` : c.periodo ? `Sin jardín: ${c.periodo}` : c.sinClase ? 'No hay clase' : 'Fin de semana';
        return h('div', { class: `rv-dia${c.hayJardin ? '' : ' sin'}` }, diaTit(x),
          puedeSinClase ? seg([['si', 'Hay jardín'], ['no', 'No hay clase']], R.dias[i].sinClase ? 'no' : 'si', (k) => { R.dias[i].sinClase = k === 'no'; cambiar(); }) : h('span', { class: 'rv-estado' }, estado),
          c.hayJardin ? [quienSel(i, 'deja', 'Lo deja'), quienSel(i, 'retira', 'Lo retira')]
            : c.cuida ? quienSel(i, 'cuida', 'Lo cuida') : h('span', { class: 'rv-nota' }, 'Están los dos en casa.'));
      })));
  }
  function platoSel(i, k) {
    const c = R.dias[i].comidas[k];
    const recs = (famSig.recetario || []).filter(r => !r.momento || r.momento === 'a' || r.momento === (k === 'c' ? 'n' : 'm'));
    const cats = famSig.categorias || [];
    const grupo = (t, l) => l.length ? h('optgroup', { label: t }, l.map(r => h('option', { value: r.n, selected: r.n === c.p }, `${r.comodin ? '★ ' : ''}${r.n}`))) : null;
    const guarn = (famSig.guarniciones || []).filter(n => !c.g.includes(n));
    return [
      h('select', { class: 'rv-in rv-sel2', 'aria-label': `${k === 'a' ? 'Almuerzo' : 'Cena'} ${fechaLarga(sem[i])}`, onchange: (e) => { c.p = e.target.value; if (!c.p) c.g = []; cambiar(); } },
        h('option', { value: '' }, '— Sin elegir —'), grupo('★ Comodines', recs.filter(r => r.comodin)), ...cats.map(ct => grupo(ct, recs.filter(r => !r.comodin && r.cat === ct))),
        grupo('Sin categoría', recs.filter(r => !r.comodin && !cats.includes(r.cat))),
        c.p && !recs.some(r => r.n === c.p) ? h('option', { value: c.p, selected: true }, c.p) : null),
      c.p ? h('div', { class: 'rv-guarn' }, c.g.map(n => h('button', { type: 'button', class: 'rv-chip on', title: 'Sacar', onclick: () => { c.g = c.g.filter(x => x !== n); cambiar(); } }, `${n} ×`)),
        guarn.length ? h('select', { class: 'rv-chip rv-mas', onchange: (e) => { if (e.target.value) { c.g = [...c.g, e.target.value]; cambiar(); } } }, h('option', { value: '' }, '+ con…'), guarn.map(n => h('option', { value: n }, n))) : null) : null,
    ];
  }
  function enCasa(i, k) {
    const c = calc[i], man = R.dias[i].manual;
    return h('div', { class: 'rv-casa' }, h('small', {}, 'Comen en casa:'),
      [['vos', 'Matías'], ['pareja', Pareja]].map(([q, n]) => {
        const casa = !c.afuera[k].includes(q);
        return h('button', { type: 'button', class: `rv-chip${casa ? ' on' : ' no'}`, title: casa ? 'Come en casa (tocá si come afuera)' : 'Come afuera (tocá si come en casa)',
          onclick: () => { man[`${k}-${q}`] = casa ? 'afuera' : 'casa'; cambiar(); } }, casa ? `✓ ${n}` : `${n}: afuera`);
      }));
  }
  function p6() {
    if (!fam) return sinFamilia();
    if (!(famSig.recetario || []).length) return h('p', { class: 'rv-nota' }, 'Todavía no cargaste comidas: se cargan en Familia › Comidas.');
    return h('div', {}, cabFase('Comidas de la semana que viene', 'Quién come en casa sale de los horarios; tocá el nombre para cambiarlo.', (a, b) => { a.comidas = b.comidas; a.manual = b.manual; }),
      h('div', { class: 'rv-comidas' }, sem.map((x, i) => h('div', { class: 'rv-cdia' }, diaTit(x),
        [['a', 'Almuerzo'], ['c', 'Cena']].map(([k, n]) => h('div', { class: 'rv-comida' }, h('small', { class: 'rv-cn' }, n),
          calc[i].afuera[k].length >= 2 ? [h('span', { class: 'rv-estado' }, 'Comen los dos afuera'), enCasa(i, k)] : [...platoSel(i, k), enCasa(i, k)]))))));
  }
  // El resumen de toda la revisión, antes de guardarla.
  const txtTrabajo = (w) => (w?.desde ? `${corta(w.desde)} a ${corta(w.hasta)}` : 'No trabaja');
  const txtComida = (i, k) => {
    const c = R.dias[i].comidas[k], a = calc[i].afuera[k];
    if (a.length >= 2) return 'comen afuera';
    const p = c.p ? `${c.p}${c.g.length ? ` con ${c.g.join(' y ')}` : ''}` : 'a definir';
    return a.length ? `${p} · ${nombreQ(a[0])} come afuera` : p;
  };
  // Las 3 de la familia: lo más importante de la semana que viene para la casa, de cualquier área. Hasta 3, una con ★.
  async function nuevaTarea() {
    const antes = new Set(d().todas.map(t => t.id));
    const dd = await E.m.cargar();
    abrirEditor(ctx, E.m, dd, null, { areaId: areas.find(a => /familia/i.test(a.nombre))?.id || areas[0]?.id || '' }, { alCerrar: async () => {
      const ahora = (await E.m.cargar()).todas.filter(t => !antes.has(t.id) && !t.padreId && !nuevas.some(n => n.id === t.id));
      for (const t of ahora) nuevas.push({ ...t, nueva: true });
      if (ahora.length) ctx.aviso('Anotada: tocala si es de las 3');
      pintar();
    } });
  }
  function p7() {
    const elegir = (id) => {
      const i = R.fam3.indexOf(id);
      // La primera que elegís queda como principal (★) sola, así Seguir nunca queda trabado; se cambia tocando otra ☆.
      if (i >= 0) { R.fam3.splice(i, 1); if (R.principal3 === id) R.principal3 = R.fam3[0] || ''; }
      else if (R.fam3.length < 3) { R.fam3.push(id); if (!R.principal3) R.principal3 = id; }
      else ctx.aviso('Máximo 3: poco, pero todas las semanas');
      borrador(); pintar();
    };
    const lista = [...d().todas, ...nuevas.filter(n => !d().todas.some(t => t.id === n.id))]
      .filter(t => t.estado !== 'hecha' && !t.enPapelera && !t.padreId && !t.origen && !t.aviso && !t.habito && t.areaId);
    const porArea = areas.map(a => [a, lista.filter(t => t.areaId === a.id)]).filter(([, l]) => l.length);
    const nombreArea = (id) => areas.find(a => a.id === id)?.nombre || '';
    return h('div', { class: 'as-dos rv-fam3' },
      h('div', { class: 'as-preg' }, h('b', {}, '¿Qué es lo más importante para la familia la semana que viene?'),
        h('span', {}, 'Elegí hasta 3, de cualquier área, y marcá con ★ la principal. Tu orden personal se arma aparte, en Tareas › Armar la semana.')),
      h('div', { class: 'as-elegidas' }, [0, 1, 2].map(i => {
        const t = tarea(R.fam3[i]);
        return t ? h('div', { class: `as-el${R.principal3 === t.id ? ' prin' : ''}` },
          h('button', { type: 'button', class: 'as-estrella', title: 'Principal', onclick: () => { R.principal3 = t.id; borrador(); pintar(); } }, R.principal3 === t.id ? '★' : '☆'),
          h('span', { class: 'as-tx' }, t.titulo, h('small', {}, nombreArea(t.areaId))), h('button', { type: 'button', class: 'as-x chico', onclick: () => elegir(t.id) }, '×'))
          : h('div', { class: 'as-el vacia' }, `Lugar ${i + 1}`);
      })),
      h('button', { type: 'button', class: 'as-fab rv-fab', 'aria-label': 'Nueva tarea', title: 'Nueva tarea', onclick: nuevaTarea }, ctx.icono ? ctx.icono('mas') : '+'),
      h('div', { class: 'as-lista' }, porArea.map(([a, l]) => h('div', { class: 'as-grupo' }, h('h4', {}, a.nombre),
        l.map(t => h('button', { type: 'button', class: `as-op${R.fam3.includes(t.id) ? ' on' : ''}`, onclick: () => elegir(t.id) },
          t.titulo, t.nueva ? h('i', { class: 'as-tag' }, 'recién anotada') : null))))));
  }
  function p8() {
    const preg = (t, x, k) => h('div', { class: `rv-rq ${k}` }, h('small', {}, t), h('span', {}, x.trim() || '—'));
    return h('div', { class: 'rv-resumen' },
      h('div', { class: 'rv-res-cab' }, h('div', { class: 'rv-grande' }, h('b', {}, `${M.pct} %`), h('span', {}, 'de la semana seguiste el sistema')),
        h('div', { class: 'rv-rqs' }, preg('Funcionó', R.funciono, 'v'), preg('No funcionó', R.noFunciono, 'r'), preg('Cambiás', R.cambio, 'a'))),
      h('h4', { class: 'rv-h4' }, 'Las 3 de la familia'),
      R.fam3.length ? h('div', { class: 'rv-res3' }, R.fam3.map(id => tarea(id)).filter(Boolean).map(t => h('div', { class: `rv-res3-t${R.principal3 === t.id ? ' prin' : ''}` }, R.principal3 === t.id ? '★ ' : '', t.titulo)))
        : h('p', { class: 'rv-nota rv-rojo' }, 'Todavía no elegiste las 3 de la familia (paso 7).'),
      fam ? [h('h4', { class: 'rv-h4' }, `La semana que viene (${fechaLarga(sem[0])} al ${fechaLarga(sem[6])})`),
        h('div', { class: 'rv-res-dias' }, sem.map((x, i) => {
          const c = calc[i], y = R.dias[i].yo;
          const q = (x) => x === 'nadie' ? 'falta quién' : nombreQ(x);
          const axel = c.hayJardin ? `deja ${q(c.deja)} · retira ${q(c.retira)}` : c.cuida ? `sin jardín · ${c.cuida === 'nadie' ? 'falta quién lo cuide' : `lo cuida ${nombreQ(c.cuida)}`}` : 'sin jardín · están los dos';
          const fila = (t, val, rojo) => h('div', { class: 'rv-rf' }, h('small', {}, t), h('span', { class: rojo ? 'rv-rojo' : '' }, val));
          return h('div', { class: 'rv-rdia' }, diaTit(x),
            fila(Pareja, txtTrabajo(R.dias[i].turno)),
            fila('Vos', y.modo === 'no' ? 'No trabaja' : `${txtTrabajo(y)}${y.modo === 'home' ? ' · home' : ''}`),
            fila(bebe, axel, [c.deja, c.retira, c.cuida].includes('nadie')),
            fila('Almuerzo', txtComida(i, 'a')), fila('Cena', txtComida(i, 'c')));
        }))] : null,
      h('p', { class: 'rv-nota' }, 'Para cambiar algo, tocá el paso arriba. Nada queda firme hasta que toques Guardar.'));
  }
  function listo() {
    return h('div', { class: 'rv-cuatro' }, h('div', { class: 'rv-ok' }, yaHecha ? 'Cambios guardados.' : 'Revisión guardada.'),
      R.cambio.trim() ? h('p', {}, 'Lo que cambiás se ve toda la semana arriba de Hoy: ', h('b', {}, `"${R.cambio.trim()}"`)) : null,
      h('p', { class: 'rv-nota' }, 'La podés volver a ver completa en Familia › Resúmenes.'));
  }
  async function guardar() {
    clearTimeout(reloj); reloj = null;
    if (creando) await creando;
    const datosR = { lunes: pend.lunes, hecha: reg?.hecha || hoyISO(), tarde: reg?.hecha ? (reg.tarde || 0) : pend.tarde, sistema: M.pct, sectores: M.porArea.map(x => [x.a.nombre, x.pct]),
      funciono: R.funciono.trim(), noFunciono: R.noFunciono.trim(), cambio: R.cambio.trim(), noRevisada: false, borrador: null };
    if (reg?.id) await col.actualizar(reg.id, datosR); else reg = { id: await col.crear(datosR) };
    Object.assign(reg, datosR);
    guardada = true;
    if (fam) await pedir('familia-guardar-semana', { lunes: lunesSig, dias: R.dias });
    // Las 3 de la familia quedan marcadas en sus tareas (las que dejaste de elegir se desmarcan).
    const colT = ctx.datos('tareas');
    for (const t of d().todas.filter(t => t.familia3 && esDe(t.familia3, lunesSig) && !R.fam3.includes(t.id))) await colT.actualizar(t.id, { familia3: null });
    for (const id of R.fam3) await colT.actualizar(id, { familia3: { lunes: lunesSig, principal: id === R.principal3 } });
    if (E.m) await sincronizarTareaRevision(ctx, E.m);
  }
  pintar();
}

// Una hora en dos cuadritos (hora y minutos) en la misma fila: en el celular no se toca todo junto.
function horaDoble(h, etiqueta, valor, alCambiar) {
  const [h0, m0] = String(valor || '00:00').split(':');
  const num = (x, max) => { const n = Math.min(max, Math.max(0, parseInt(String(x).replace(/\D/g, ''), 10) || 0)); return String(n).padStart(2, '0'); };
  const campo = (v, aria) => h('input', { class: 'rv-hm', value: v, inputmode: 'numeric', maxlength: 2, 'aria-label': `${etiqueta}: ${aria}`, onfocus: (e) => e.target.select() });
  const hh = campo(h0, 'hora'), mm = campo(m0 || '00', 'minutos');
  const listo = () => { hh.value = num(hh.value, 23); mm.value = num(mm.value, 59); alCambiar(`${hh.value}:${mm.value}`); };
  hh.addEventListener('input', () => { if (hh.value.length >= 2) mm.focus(); });
  hh.addEventListener('change', listo); mm.addEventListener('change', listo);
  return h('label', { class: 'rv-hora2' }, h('small', {}, etiqueta), h('span', {}, hh, h('b', {}, ':'), mm));
}

// Lo que dijiste que ibas a cambiar esta semana (de la última revisión hecha).
export async function cambioDeLaSemana(ctx) {
  const revs = (await ctx.datos('revisiones').listar()).filter(r => r.hecha && r.cambio).sort((a, b) => b.lunes.localeCompare(a.lunes));
  return revs[0] && inicioSemana(revs[0].lunes) >= sumar(lunesDe(), -7) ? revs[0].cambio : '';
}

// Historial de revisiones.
export async function abrirHistorial(E) {
  const { h, ctx } = E;
  const v = ventana(h, 'Revisiones anteriores');
  v.sub.textContent = 'Lo que dijiste cada viernes';
  const revs = (await ctx.datos('revisiones').listar()).filter(r => r.hecha || r.noRevisada).sort((a, b) => b.lunes.localeCompare(a.lunes));
  v.cuerpo.replaceChildren(...(revs.length ? revs.map(r => h('div', { class: `rv-hist${r.noRevisada ? ' no' : ''}` },
    h('div', { class: 'rv-hist-cab' }, h('b', {}, `Semana del ${fechaLarga(r.lunes)}`),
      r.noRevisada ? h('span', { class: 'rv-tag r' }, 'no revisada') : h('span', { class: 'rv-tag' }, `${r.sistema} % del sistema${r.tarde ? ` · ${r.tarde} día${r.tarde > 1 ? 's' : ''} tarde` : ''}`)),
    r.noRevisada ? null : h('div', { class: 'rv-hist-q' },
      h('div', { class: 'v' }, h('small', {}, 'Funcionó'), r.funciono), h('div', { class: 'r' }, h('small', {}, 'No funcionó'), r.noFunciono), h('div', { class: 'a' }, h('small', {}, 'Cambio'), r.cambio))))
    : [h('p', { class: 'rv-nota' }, 'Todavía no hay revisiones.')]));
  v.pie.replaceChildren(h('span'), h('button', { type: 'button', class: 'boton primario', onclick: () => v.cerrar() }, 'Cerrar'));
}

// ── El globo del Inicio (aviso global, arriba): la revisión de la semana, desde el viernes
// y hasta que la hagas. "Más tarde" lo esconde por hoy en este equipo. ──
export function panelGlobo(ctx) {
  const { h } = ctx;
  return {
    lugar: 'aviso',
    async dibujar(cont, { mostrar } = {}) {
      cargarEstilos();
      const pintar = async () => {
        const revs = await ponerAlDia(ctx);
        const pend = revisionPendiente(revs);
        const aMedias = !!pend && !!revs.find(r => esDe(r, pend.lunes))?.borrador;
        let luego = false; try { luego = localStorage.getItem(`globo-luego:${hoyISO()}`) === '1'; } catch {}
        if (!pend || luego) { mostrar?.(false); cont.replaceChildren(); return; }
        mostrar?.(true);
        cont.replaceChildren(h('div', { class: 'id-globo' },
          h('i', { class: 'id-globo-pto' }),
          h('div', { class: 'id-globo-t' }, h('small', {}, aMedias ? 'Quedó como borrador' : pend.tarde > 0 ? `Pendiente desde el ${fechaLarga(pend.desde)}` : 'Hoy, antes de la cena'), h('b', {}, aMedias ? 'Tenés la revisión a medias' : 'Revisión de la semana')),
          h('span', { class: 'id-globo-n' }, aMedias ? 'Seguí donde la dejaste: se guarda sola hasta que toques Guardar' : 'Mirar cómo fue · 3 preguntas · horarios, jardín y comidas · armar la que viene'),
          h('div', { class: 'id-globo-b' },
            h('button', { type: 'button', class: 'ip-bt p', onclick: () => abrirRevisionSuelta(ctx) }, aMedias ? 'Seguir la revisión' : 'Hacer la revisión'),
            h('button', { type: 'button', class: 'ip-bt', onclick: () => { try { localStorage.setItem(`globo-luego:${hoyISO()}`, '1'); } catch {} pintar(); } }, 'Más tarde'))));
      };
      await pintar();
      return ctx.alCambiarDatos?.(() => pintar());
    },
  };
}

// La tarea "Revisión de la semana": el viernes una hora antes de la cena, con aviso.
// Si no se hace queda vencida (se arrastra); al guardar la revisión se completa sola.
export async function sincronizarTareaRevision(ctx, m) {
  if (!baseGuardada()) return;
  try {
    const revs = await ponerAlDia(ctx);
    const cena = base().comidas.find(c => c.id === 'cena')?.hora || '21:00';
    const [hh, mm] = cena.split(':').map(Number);
    const hora = `${String(Math.max(0, hh - 1)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const lunes = lunesDe(), semanas = [sumar(lunes, -7), lunes];
    // La semana anterior solo si ya venías haciendo revisiones (la primera vez, solo la de esta semana).
    const tareas = semanas.filter(l => l === lunes || (revs.length && !revs.some(r => esDe(r, l)))).map(l => {
      const viernes = sumar(l, 6), r = revs.find(x => esDe(x, l));
      return { clave: `revision:${l}`, titulo: 'Revisión de la semana', fecha: viernes, hora, duracion: 30, destino: 'nombre:Personal', enlace: 'tareas/proximos',
        notas: 'Se hace desde Tareas › Semana › Revisión (o desde el globo del Inicio).', recordatorio: `${viernes}T${hora}`, hecha: !!r?.hecha };
    });
    await m.sincronizarSistema({ modulo: 'tareas', prefijo: 'revision:', tareas, conservarAntesDe: sumar(lunes, -7) });
  } catch (e) { console.warn('tarea de la revisión', e); }
}

// La revisión abierta desde afuera de la pantalla de Tareas (el globo del Inicio, el botón de Familia, Resúmenes).
export async function abrirRevisionSuelta(ctx, { lunes } = {}) {
  const m = crearModelo(ctx);
  let d = await m.cargar();
  const apagar = ctx.alCambiarDatos?.(async () => { d = await m.cargar(); });
  const E = { ctx, h: ctx.h, m, redibujar: () => {}, alCerrar: () => apagar?.() };
  await abrirRevision(E, () => d, { areas: d.areas.filter(a => !a.archivada && !a.sistema), lunes });
}
