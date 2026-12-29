// ─────────────────────────────────────────────────────────────
// Paso 4 del sistema — 0.51: la revisión del viernes.
//   1 Mirar la semana (lo arma la app) · 2 Las 3 preguntas · 3 Familia
//   (horarios de la pareja y comidas, con "Repetir") · 4 Armar la semana · 5 Listo.
// Se guarda en tareas/revisiones { lunes, hecha, tarde, sistema, sectores, funciono,
// noFunciono, cambio, noRevisada }. Si no se hace, se arrastra día a día; si llega
// el viernes siguiente, la anterior queda "no revisada".
// ─────────────────────────────────────────────────────────────

import { diasHechos, fueMinima, avanceMeta, diaDificil } from './identidad.js';
import { abrirArmarSemana } from './armar-semana.js';
import { base, baseGuardada, inicioSemana } from './base.js';

const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const hoyISO = () => iso(new Date());
const sumar = (s, n) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() + n); return iso(f); };
// Desde 0.59 la semana va de sábado a viernes: "lunes" (nombre viejo) es el sábado que la empieza.
export const lunesDe = (s = hoyISO()) => inicioSemana(s);
const esDe = (r, l) => !!r.lunes && inicioSemana(r.lunes) === l;   // también lee las guardadas con el lunes viejo
const plata = (n) => `$ ${Math.round(n).toLocaleString('es-AR')}`;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaLarga = (s) => { const f = new Date(`${s}T12:00`); return `${DIAS[f.getDay()]} ${f.getDate()}`; };

export function cargarEstilos() {
  if (document.getElementById('estilos-sistema')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-sistema', rel: 'stylesheet', href: new URL('./sistema.css', import.meta.url).href }));
}

// Cuánto seguiste el sistema en una semana: hábitos hechos (la mínima cuenta) + las 3 hechas.
export function medirSemana(todas, areas, lunes) {
  const hasta = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(lunes, i)).filter(x => x <= hoyISO());
  const habs = todas.filter(t => t.habito && !t.enPapelera);
  const las3 = todas.filter(t => t.semana && esDe(t.semana, lunes) && !t.enPapelera);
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

function ventana(h, titulo) {
  cargarEstilos();
  const cuerpo = h('div', { class: 'rv-cuerpo' }), pie = h('div', { class: 'rv-pie' }), sub = h('small', {});
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); };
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

export async function abrirRevision(E, datos, { areas }) {
  const { h, ctx } = E;
  const d = () => datos();
  const col = ctx.datos('revisiones');
  const revs = await ponerAlDia(ctx);
  const pend = revisionPendiente(revs) || { lunes: lunesDe(), desde: sumar(lunesDe(), 6), tarde: 0 };
  // Si la de la semana anterior quedó sin hacer y ya es viernes otra vez, queda "no revisada".
  const antes = sumar(pend.lunes, -7);
  const v = ventana(h, 'Revisión de la semana');
  const M = medirSemana(d().todas, areas, pend.lunes);
  // De Familia: turnos y comidas de la semana que viene (y las de esta, para "Repetir"). De Finanzas: gastos por persona.
  const pedir = async (accion, datos, sino = null) => { try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; } };
  const lunesSig = sumar(pend.lunes, 7);
  const [famSig, famEsta, G, Sal] = await Promise.all([
    pedir('familia-semana', { lunes: lunesSig }), pedir('familia-semana', { lunes: pend.lunes }),
    pedir('gastos-por-persona', { desde: pend.lunes, hasta: sumar(pend.lunes, 6) }),
    pedir('salud-semana', { lunes: pend.lunes }),
  ]);
  const R = { funciono: '', noFunciono: '', cambio: '', turnos: (famSig?.turnos || Array.from({ length: 7 }, () => ({}))).map(x => ({ ...x })), menu: (famSig?.menu || Array.from({ length: 7 }, () => ['', ''])).map(x => [...x]) };
  const pareja = famSig?.pareja || 'tu pareja';
  const PASOS = ['Mirar la semana', 'Las 3 preguntas', 'Familia', 'Armar la semana', 'Listo'];
  let paso = 1;
  const ant = revs.find(r => esDe(r, antes));
  const metas = (await ctx.datos('metas').listar()).filter(x => !x.archivada);

  const pintar = () => {
    v.sub.textContent = `Semana del ${fechaLarga(pend.lunes)} · paso ${paso} de 5${pend.tarde > 0 ? ` · la hacés ${pend.tarde} día${pend.tarde > 1 ? 's' : ''} tarde` : ''}`;
    v.cuerpo.replaceChildren(h('div', { class: 'rv-pasos' }, PASOS.map((p, i) => h('span', { class: i + 1 === paso ? 'on' : i + 1 < paso ? 'ok' : '' }, `${i + 1}. ${p}`))), [p1, p2, p3, p4, p5][paso - 1]());
    const atras = paso > 1 && paso < 5 ? h('button', { type: 'button', class: 'boton', onclick: () => { paso--; pintar(); } }, '‹ Atrás') : h('span');
    const falta = paso === 2 && (!R.funciono.trim() || !R.noFunciono.trim() || !R.cambio.trim());
    const sig = paso < 5 ? h('button', { type: 'button', class: 'boton primario', disabled: falta, title: falta ? 'Contestá las 3' : '', onclick: async () => { if (paso === 3) await guardar(); paso++; pintar(); } }, paso === 3 ? 'Guardar y seguir ›' : 'Seguir ›')
      : h('button', { type: 'button', class: 'boton primario', onclick: () => v.cerrar() }, 'Cerrar');
    v.pie.replaceChildren(atras, h('small', { class: 'rv-motivo' }, falta ? 'Contestá las 3 para seguir' : ''), sig);
  };

  function p1() {
    return h('div', { class: 'rv-uno' },
      ant && ant.noRevisada ? h('div', { class: 'rv-alerta' }, `La revisión de la semana del ${fechaLarga(ant.lunes)} quedó sin hacer.`) : null,
      h('div', { class: 'rv-grande' }, h('b', {}, `${M.pct} %`), h('span', {}, 'de la semana seguiste el sistema', h('small', {}, 'hábitos cumplidos (la mínima cuenta) y las 3 de la semana'))),
      h('div', { class: 'rv-sec' }, M.porArea.map(x => h('div', {}, h('small', {}, x.a.nombre), h('span', { class: 'rv-barra' }, h('i', { style: `width:${x.pct}%` })), h('b', {}, `${x.pct} %`)))),
      h('div', { class: 'rv-cols' },
        h('div', {}, h('h4', {}, 'Las 3 de la semana'), M.las3.length ? M.las3.map(t => h('div', { class: `rv-l ${t.estado === 'hecha' ? 'si' : 'no'}` }, t.estado === 'hecha' ? '✓ ' : '✕ ', t.titulo, t.semana.principal ? h('em', {}, ' principal') : null)) : h('p', { class: 'rv-nota' }, 'No armaste la semana.')),
        h('div', {}, h('h4', {}, 'Hábitos'), ...d().todas.filter(t => t.habito && !t.enPapelera).map(t => {
          const dias = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(pend.lunes, i)).filter(x => x <= hoyISO());
          const n = dias.filter(x => diasHechos(t).has(x)).length, mi = dias.filter(x => fueMinima(t, x) && diasHechos(t).has(x)).length;
          return h('div', { class: 'rv-l' }, `${t.titulo}: ${n} de ${dias.length}`, mi ? h('em', {}, ` (${mi} en mínima)`) : null);
        })),
        h('div', {}, h('h4', {}, 'Días difíciles'), M.dificiles.length ? M.dificiles.map(([x, k]) => h('div', { class: 'rv-l' }, `${fechaLarga(x)}: ${k === 'caido' ? 'día caído' : 'poca energía'}`)) : h('p', { class: 'rv-nota' }, 'Ninguno esta semana.')),
        h('div', {}, h('h4', {}, 'Gastos de la semana'), G ? [['Vos', G.vos], [pareja.replace(/^./, c => c.toUpperCase()), G.pareja], ['Familia', G.familia]].map(([n, x]) => h('div', { class: 'rv-l' }, `${n}: `, h('b', {}, plata(x || 0)))) : h('p', { class: 'rv-nota' }, 'Finanzas no está disponible.')),
        Sal ? h('div', {}, h('h4', {}, 'Salud'),
          h('div', { class: 'rv-l' }, 'Entrenamientos: ', h('b', {}, Sal.plan ? `${Sal.hechos} de ${Sal.plan}` : String(Sal.hechos)), Sal.minimas ? h('em', {}, ` (${Sal.minimas} en mínima)`) : null),
          Sal.peso ? h('div', { class: 'rv-l' }, 'Peso: ', h('b', {}, Sal.peso)) : null,
          ...Sal.records.map(r => h('div', { class: 'rv-l si' }, '★ ', r)),
          ...Sal.molestias.map(m => h('div', { class: 'rv-l no' }, 'Molestia: ', m))) : null,
        h('div', {}, h('h4', {}, 'Metas'), metas.length ? metas.map(x => h('div', { class: 'rv-l' }, `${x.nombre}: `, h('b', {}, `${avanceMeta(x, d().todas)}/${x.objetivo}`))) : h('p', { class: 'rv-nota' }, 'Sin metas.'))));
  }
  function p2() {
    const caja = (k, titulo, ph, color) => h('label', { class: `rv-preg ${color}` }, h('b', {}, titulo),
      h('textarea', { class: 'rv-in', rows: 3, placeholder: ph, oninput: (e) => { R[k] = e.target.value; const b = v.pie.lastChild; const f = !R.funciono.trim() || !R.noFunciono.trim() || !R.cambio.trim(); b.disabled = f; v.pie.children[1].textContent = f ? 'Contestá las 3 para seguir' : ''; } }, R[k]));
    return h('div', {}, h('p', { class: 'rv-nota' }, 'Se mide el sistema, no el resultado: ¿lo pudiste seguir? Si no, ¿fuiste muy exigente?'),
      caja('funciono', '¿Qué funcionó?', 'Ej.: dejar la vianda lista la noche anterior', 'v'),
      caja('noFunciono', '¿Qué no funcionó?', 'Ej.: el martes y el jueves cenamos tarde y no entrené', 'r'),
      caja('cambio', '¿Qué cambiás para la semana que viene?', 'Ej.: cenar 20:30 los días que mi pareja trabaja a la tarde', 'a'),
      ant && !ant.noRevisada ? h('p', { class: 'rv-nota' }, `La semana pasada dijiste que ibas a cambiar: "${ant.cambio}". ¿Lo hiciste?`) : null);
  }
  function p3() {
    if (!famSig) return h('p', { class: 'rv-nota' }, 'El módulo Familia no está disponible: este paso se saltea.');
    const sem = [0, 1, 2, 3, 4, 5, 6].map(i => sumar(lunesSig, i));
    const recetario = famSig.recetario || [];
    return h('div', {},
      h('h4', { class: 'rv-h4' }, `Trabajo de ${pareja}, semana que viene`),
      h('div', { class: 'rv-turnos' }, sem.map((x, i) => {
        const t = R.turnos[i];
        return h('div', { class: 'rv-turno' }, h('small', {}, fechaLarga(x)),
          t.desde ? [h('input', { class: 'rv-hora', value: t.desde, 'aria-label': 'Entra', onchange: (e) => { t.desde = e.target.value; } }), h('input', { class: 'rv-hora', value: t.hasta, 'aria-label': 'Sale', onchange: (e) => { t.hasta = e.target.value; } })] : h('span', { class: 'rv-nota' }, 'No trabaja'),
          h('button', { type: 'button', class: 'rv-mini', onclick: () => { R.turnos[i] = t.desde ? {} : { desde: '07:00', hasta: '15:00' }; pintar(); } }, t.desde ? 'No trabaja' : 'Trabaja'));
      })),
      h('div', { class: 'rv-fila-tit' }, h('h4', { class: 'rv-h4' }, 'Comidas de la semana que viene'),
        h('button', { type: 'button', class: 'boton primario', onclick: () => { R.menu = (famEsta?.menu || R.menu).map(x => [...x]); ctx.aviso('Mismas comidas que esta semana'); pintar(); } }, '↻ Repetir esta semana')),
      recetario.length ? h('table', { class: 'rv-menu' }, h('tr', {}, h('th', {}), sem.map(x => h('th', {}, fechaLarga(x).slice(0, 3) + ' ' + x.slice(8).replace(/^0/, '')))),
        ['Almuerzo', 'Cena'].map((m, k) => h('tr', {}, h('td', { class: 'rl' }, m), R.menu.map((x, i) => h('td', {},
          h('select', { class: 'rv-sel', 'aria-label': `${m} ${fechaLarga(sem[i])}`, onchange: (e) => { R.menu[i][k] = e.target.value; } }, h('option', { value: '' }, '—'), recetario.map(r => h('option', { value: r.n, selected: r.n === x[k] }, `${r.comodin ? '★ ' : ''}${r.n}`))))))))
        : h('p', { class: 'rv-nota' }, 'Todavía no cargaste comidas: se cargan en Familia › Comidas.'),
      h('p', { class: 'rv-nota' }, `Con los horarios, Familia arma solo quién deja y retira, y quién come afuera.`));
  }
  function p4() {
    const lunesSig = sumar(pend.lunes, 7);
    const ya = d().todas.filter(t => t.semana?.lunes && inicioSemana(t.semana.lunes) === lunesSig && !t.enPapelera);
    return h('div', { class: 'rv-cuatro' },
      ya.length ? h('div', { class: 'rv-ok' }, `Ya armaste la semana que viene: ${ya.map(t => `${t.semana.principal ? '★ ' : ''}${t.titulo}`).join(' · ')}`) : h('p', {}, 'Falta elegir las 3 de la semana que viene y ubicarlas.'),
      h('button', { type: 'button', class: 'boton primario rv-grande-b', onclick: () => { v.cerrar(); abrirArmarSemana(E, datos, { areas, alTerminar: () => { E.redibujar?.(); } }); } }, ya.length ? 'Cambiar la semana' : '★ Armar la semana'),
      h('p', { class: 'rv-nota' }, 'La revisión ya quedó guardada: podés armar la semana ahora o después.'));
  }
  function p5() {
    return h('div', { class: 'rv-cuatro' }, h('div', { class: 'rv-ok' }, 'Revisión guardada.'),
      h('p', {}, 'Lo que cambiás se ve toda la semana arriba de Hoy: ', h('b', {}, `"${R.cambio}"`)),
      h('p', { class: 'rv-nota' }, 'El resumen queda en el Inicio y en Familia (Resumen del viernes). Las anteriores, en Tareas › Hoy › Revisión › Anteriores.'));
  }
  async function guardar() {
    const existente = revs.find(r => esDe(r, pend.lunes));
    const datosR = { lunes: pend.lunes, hecha: hoyISO(), tarde: pend.tarde, sistema: M.pct, sectores: M.porArea.map(x => [x.a.nombre, x.pct]),
      funciono: R.funciono.trim(), noFunciono: R.noFunciono.trim(), cambio: R.cambio.trim(), noRevisada: false };
    if (existente) await col.actualizar(existente.id, datosR); else await col.crear(datosR);
    if (famSig) await pedir('familia-guardar-semana', { lunes: lunesSig, turnos: R.turnos, menu: R.menu });
    if (E.m) await sincronizarTareaRevision(ctx, E.m);
  }
  pintar();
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
  const revs = (await ctx.datos('revisiones').listar()).sort((a, b) => b.lunes.localeCompare(a.lunes));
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
        const pend = revisionPendiente(await ponerAlDia(ctx));
        let luego = false; try { luego = localStorage.getItem(`globo-luego:${hoyISO()}`) === '1'; } catch {}
        if (!pend || luego) { mostrar?.(false); cont.replaceChildren(); return; }
        mostrar?.(true);
        cont.replaceChildren(h('div', { class: 'id-globo' },
          h('i', { class: 'id-globo-pto' }),
          h('div', { class: 'id-globo-t' }, h('small', {}, pend.tarde > 0 ? `Pendiente desde el ${fechaLarga(pend.desde)}` : 'Hoy, antes de la cena'), h('b', {}, 'Revisión de la semana')),
          h('span', { class: 'id-globo-n' }, 'Mirar cómo fue · 3 preguntas · horarios y comidas · armar la que viene'),
          h('div', { class: 'id-globo-b' },
            h('button', { type: 'button', class: 'ip-bt p', onclick: () => { try { sessionStorage.setItem('abrir-revision', '1'); } catch {} ctx.navegar('tareas/proximos'); } }, 'Hacer la revisión'),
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
