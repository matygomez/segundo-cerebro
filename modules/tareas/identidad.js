// ─────────────────────────────────────────────────────────────
// Paso 3 del sistema — 0.51.
//   Quién quiero ser: una frase por sector (campo `frase` del área) y sus
//   hábitos clave. Panel en el Inicio, en el lugar del viejo "Hábitos y metas".
//   Hábito = tarea que se repite con `habito: { minima, frena, planB }`.
//   Día difícil (todo el día): poca energía (hábitos en mínima) o día caído
//   (solo lo obligatorio; lo demás a "Para reubicar"). Por tarea: "Hoy me cuesta".
// ─────────────────────────────────────────────────────────────

import { vecesPorSemana } from './modelo.js';

const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const hoyISO = () => iso(new Date());
const sumar = (s, n) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() + n); return iso(f); };

// Las frases de un sector (0.60: varias por área, ej. "Soy alguien que entrena" y "Soy alguien que corre").
// Se guardan en `frases`; `frase` queda con la primera para lo que lee la forma vieja.
export const frasesDe = (a) => (a?.frases?.length ? a.frases : a?.frase ? [a.frase] : []);

export function cargarEstilos() {
  if (document.getElementById('estilos-sistema')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-sistema', rel: 'stylesheet', href: new URL('./sistema.css', import.meta.url).href }));
}

// ── Día difícil: se guarda por día en este equipo (vista previa) ──
// Se guarda en ajustes (clave 'dias-dificiles', { mapa: { fecha: 'energia' | 'caido' } }) para verlo en todos los equipos.
let DD = {};
export async function cargarDiasDificiles(ctx) {
  const r = (await ctx.datos('ajustes').listar()).find(a => a.clave === 'dias-dificiles');
  DD = r?.mapa || {};
}
// Para el aviso de Hoy cuando cuidás a Axel (no hay jardín): pasar el día a poca energía con un toque.
export const ponerPocaEnergia = (ctx) => ponerDia(ctx, 'energia');
export const diaDificil = (fecha = hoyISO()) => DD[fecha] || '';
async function ponerDia(ctx, v) {
  const r = (await ctx.datos('ajustes').listar()).find(a => a.clave === 'dias-dificiles');
  const mapa = { ...(r?.mapa || {}) };
  if (v) mapa[hoyISO()] = v; else delete mapa[hoyISO()];
  // Solo los últimos 120 días (para la revisión alcanza con la semana).
  for (const k of Object.keys(mapa)) if (k < sumar(hoyISO(), -120)) delete mapa[k];
  DD = mapa;
  if (r) await ctx.datos('ajustes').actualizar(r.id, { mapa }); else await ctx.datos('ajustes').crear({ clave: 'dias-dificiles', mapa });
}
// ¿Esta tarea hoy va en versión mínima? (todo el día, o solo ella)
export const enMinima = (t) => !!t?.habito?.minima && (!t.fecha || t.fecha <= hoyISO()) && t.completaHoy !== hoyISO() && (!!diaDificil() || t.minimaHoy === hoyISO());
// ¿Ese día lo hizo en versión mínima?
export const fueMinima = (t, dia = hoyISO()) => (t.minimaHechas || []).includes(dia);

// Días hechos de un hábito (fechas) y racha: días seguidos hasta hoy o ayer.
export function diasHechos(t) { return new Set((t.completadas || []).map(ms => iso(new Date(ms)))); }
// 0.69: los hábitos que no son diarios (Lun-Mié-Vie, 3 veces por semana…) cuentan SEMANAS cumplidas
// seguidas, así no se corta la racha los días que no tocan. La semana va de sábado a viernes.
const inicioSemana = (s) => { const f = new Date(`${s}T12:00`); return sumar(s, -((f.getDay() + 1) % 7)); };
export const esSemanal = (t) => vecesPorSemana(t?.repeticion) > 0;
export const unidadRacha = (t) => (esSemanal(t) ? 'sem' : 'd');
// Veces hechas en la semana de hoy, y cuántas tocan.
export function semanaDeHabito(t) {
  const ini = inicioSemana(hoyISO()), hechos = diasHechos(t);
  return { hechas: [...hechos].filter(x => x >= ini && x <= hoyISO()).length, tocan: vecesPorSemana(t.repeticion) };
}
export function racha(t) {
  const v = vecesPorSemana(t?.repeticion);
  if (v > 0) {
    const hechos = [...diasHechos(t)];
    const cumplio = (ini) => hechos.filter(x => x >= ini && x <= sumar(ini, 6)).length >= v;
    let ini = inicioSemana(hoyISO()), n = 0;
    if (!cumplio(ini)) ini = sumar(ini, -7);   // la semana en curso todavía no corta
    while (cumplio(ini)) { n++; ini = sumar(ini, -7); }
    return n;
  }
  const hechos = diasHechos(t);
  let d = hechos.has(hoyISO()) ? hoyISO() : sumar(hoyISO(), -1), n = 0;
  while (hechos.has(d)) { n++; d = sumar(d, -1); }
  return n;
}

// Subtítulo de un hábito en las listas de Tareas.
export const tituloHoy = (t) => (enMinima(t) ? t.habito.minima.replace(/^./, c => c.toUpperCase()) : t.titulo);
export const duracionHoy = (t) => (enMinima(t) ? (Number(t.habito.minMin) || 5) : (Number(t.duracion) || 30));
export function subHabito(t, h = null, ctx = null) {
  cargarEstilos();
  if (h && ctx && t.copiaRepe && fueMinima(t) && diasHechos(t).has(hoyISO())) return h('span', {}, 'Hecho en versión mínima · ', h('button', { type: 'button', class: 'id-completa', onclick: (e) => { e.stopPropagation(); ctx.datos('tareas').actualizar(t.id, { minimaHechas: (t.minimaHechas || []).filter(x => x !== hoyISO()), completaHoy: hoyISO() }); ctx.aviso('Marcado como completo'); } }, 'Al final hice la completa'));
  if (enMinima(t)) return `Versión mínima de "${t.titulo}" · ${Number(t.habito.minMin) || 5} min · cuenta igual para la racha`;
  const r = racha(t);
  // Sin la palabra "Hábito": ya la dice la etiqueta HÁBITO de la fila; abajo va el área (en pc.js) y esto.
  const sem = esSemanal(t) ? semanaDeHabito(t) : null;
  return [sem ? `${sem.hechas}/${sem.tocan} esta semana` : '', r ? (sem ? `racha de ${r} semana${r > 1 ? 's' : ''}` : `racha de ${r} día${r > 1 ? 's' : ''}`) : '', t.habito.planB ? `plan B: ${t.habito.planB}` : ''].filter(Boolean).join(' · ');
}

// ── Metas del sector: { areaId, nombre, objetivo, unidad, hasta, fuente: 'manual' | 'habito', habitoId, valor } ──
// Solo suman las tareas que dicen "Suma a la meta": cada vez que se completan, +1.
export function avanceMeta(meta, tareas) {
  const desde = `${new Date().getFullYear()}-01-01`;
  return tareas.filter(t => t.meta === meta.id && !t.enPapelera).reduce((s, t) => {
    if (t.repeticion?.tipo) return s + [...diasHechos(t)].filter(x => x >= desde).length;
    return s + (t.estado === 'hecha' ? 1 : 0);
  }, 0);
}

// ── Objetivos (0.63, antes "metas"; se guardan igual en la colección metas) ──
// { areaId, nombre, objetivo, fuente: 'tareas' | 'dato' | 'mano', dato: 'finanzas:patrimonio' | 'salud:peso' | 'racha:<tareaId>',
//   direccion: 'subir' | 'bajar', inicio (de dónde partís), hasta (fecha límite), valor (a mano), unidad }
// Los viejos (sin fuente) son 'tareas'.
const MODULOS_DATOS = [['finanzas', 'finanzas-datos-objetivo', 'Finanzas'], ['salud', 'salud-datos-objetivo', 'Salud']];
async function pedirSiHay(ctx, accion, datos, sino = null) { try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; } }
// Los datos de la app que puede seguir un objetivo: [{ id, nombre, unidad, grupo }].
export async function datosDisponibles(ctx, habs) {
  const out = [];
  for (const [mod, accion, grupo] of MODULOS_DATOS) for (const x of (await pedirSiHay(ctx, accion, {}, [])) || []) out.push({ ...x, id: `${mod}:${x.id}`, grupo });
  for (const t of habs) out.push(esSemanal(t) ? { id: `racha:${t.id}`, nombre: `Racha de "${t.titulo}" (semanas cumplidas seguidas)`, unidad: 'semanas', grupo: 'Hábitos' } : { id: `racha:${t.id}`, nombre: `Racha de "${t.titulo}" (días seguidos)`, unidad: 'días', grupo: 'Hábitos' });
  return out;
}
export async function valorObjetivo(ctx, ob, todas) {
  const fuente = ob.fuente || 'tareas';
  if (fuente === 'mano') return Number(ob.valor) || 0;
  if (fuente === 'tareas') return avanceMeta(ob, todas);
  const [mod, ...resto] = String(ob.dato || '').split(':'), id = resto.join(':');
  if (mod === 'racha') { const t = todas.find(x => x.id === id); return t ? racha(t) : 0; }
  const accion = MODULOS_DATOS.find(x => x[0] === mod)?.[1];
  return accion ? Number(await pedirSiHay(ctx, accion, { id }, 0)) || 0 : 0;
}
// Avance de 0 a 100, contando desde donde partiste (si pesabas 90 y querés 80, a los 85 vas por la mitad).
export function avanceObjetivo(ob, v) {
  const meta = Number(ob.objetivo) || 0, ini = Number(ob.inicio) || 0;
  const bajar = ob.direccion === 'bajar';
  const total = bajar ? ini - meta : meta - ini;
  if (total <= 0) return (bajar ? v <= meta : v >= meta) ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((bajar ? ini - v : v - ini) / total) * 100)));
}
const fmtNum = (n, u = '') => (u === '$' ? `$ ${Math.round(n).toLocaleString('es-AR')}` : `${String(Math.round(n * 10) / 10).replace('.', ',')}${u ? ` ${u}` : ''}`);
// Con fecha límite: cuánto falta por mes (o por semana si queda poco) para llegar.
export function ritmoObjetivo(ob, v) {
  if (!ob.hasta) return '';
  const falta = ob.direccion === 'bajar' ? v - Number(ob.objetivo) : Number(ob.objetivo) - v;
  if (falta <= 0) return '¡Llegaste!';
  const dias = Math.round((new Date(`${ob.hasta}T12:00`) - new Date()) / 864e5);
  if (dias <= 0) return 'Se pasó la fecha';
  const porMes = dias > 60, cada = porMes ? falta / (dias / 30.4) : falta / Math.max(1, dias / 7);
  return `${ob.direccion === 'bajar' ? 'Bajar' : 'Sumar'} ${fmtNum(cada, ob.unidad)} por ${porMes ? 'mes' : 'semana'} para llegar`;
}

// ── Frases independientes (0.68): cada frase tiene sus hábitos y objetivos, en el orden que elijas ──
// En el área: `identidades: [{ id, texto, items: ['h:<tareaId>' | 'o:<metaId>'] }]` (el orden de items es el de la frase).
// `frases`/`frase` se siguen guardando con los textos, para lo que lee la forma vieja.
// El orden de las frases en el Inicio (de todas las áreas juntas) va en ajustes, clave 'identidad-orden' { lista: [fraseId] }.
const nuevoId = () => `fr${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const identidadesCrudas = (a) => (a?.identidades ? a.identidades : frasesDe(a).map((texto, i) => ({ id: `${a.id}-${i}`, texto, items: [] })));
export async function guardarIdentidades(ctx, areaId, lista) {
  const identidades = lista.map(x => ({ id: x.id, texto: (x.texto || '').trim(), items: [...new Set(x.items || [])] }));
  const frases = identidades.map(x => x.texto).filter(Boolean);
  await ctx.datos('areas').actualizar(areaId, { identidades, frases, frase: frases[0] || '' });
}
async function leerOrdenFrases(ctx) { return (await ctx.datos('ajustes').listar()).find(a => a.clave === 'identidad-orden') || null; }
async function guardarOrdenFrases(ctx, lista) {
  const r = await leerOrdenFrases(ctx);
  if (r) await ctx.datos('ajustes').actualizar(r.id, { lista }); else await ctx.datos('ajustes').crear({ clave: 'identidad-orden', lista });
}
// Todas las frases, en orden, con lo que les corresponde ya resuelto: [{ id, areaId, area, texto, items: [{ clave, tipo, x }] }].
// Lo del área que no está en ninguna frase (hábitos y objetivos de antes) cae en la primera frase del área.
export function armarFrases(areas, habs, metas, orden = []) {
  const porClave = new Map([...habs.map(t => [`h:${t.id}`, { tipo: 'h', x: t }]), ...metas.map(m => [`o:${m.id}`, { tipo: 'o', x: m }])]);
  const usadas = new Set(areas.flatMap(a => identidadesCrudas(a).flatMap(f => f.items || [])).filter(k => porClave.has(k)));
  const out = [];
  for (const a of areas) {
    const fr = identidadesCrudas(a).map(f => ({ id: f.id, areaId: a.id, area: a.nombre, texto: f.texto, items: (f.items || []).filter(k => porClave.has(k)) }));
    const sueltas = [...habs.filter(t => t.areaId === a.id).map(t => `h:${t.id}`), ...metas.filter(m => m.areaId === a.id).map(m => `o:${m.id}`)].filter(k => !usadas.has(k));
    if (sueltas.length) { if (fr.length) fr[0].items.push(...sueltas); else fr.push({ id: `${a.id}-0`, areaId: a.id, area: a.nombre, texto: '', items: sueltas }); }
    out.push(...fr);
  }
  const pos = (f) => { const i = orden.indexOf(f.id); return i < 0 ? 1e6 + out.indexOf(f) : i; };
  return out.sort((x, y) => pos(x) - pos(y)).map(f => ({ ...f, items: f.items.map(k => ({ clave: k, ...porClave.get(k) })) }));
}
async function leerTodo(ctx, filtroArea = () => true) {
  const areas = (await ctx.datos('areas').listar()).filter(a => !a.archivada && !a.sistema && !a.enPapelera && filtroArea(a)).sort((a, b) => (a.orden || 0) - (b.orden || 0));
  const todas = await ctx.datos('tareas').listar();
  const habs = todas.filter(t => t.habito && !t.enPapelera && !t.padreId);
  const metas = (await ctx.datos('metas').listar()).filter(x => !x.archivada);
  const orden = (await leerOrdenFrases(ctx))?.lista || [];
  return { areas, todas, habs, metas, orden, frases: armarFrases(areas, habs, metas, orden) };
}

// Guarda una frase dentro de su área (y la saca de otra si cambió de área).
async function guardarFraseEn(ctx, D, f, cambios) {
  const nueva = { id: f.id, texto: f.texto, items: f.items.map(it => it.clave ?? it), areaId: f.areaId, ...cambios };
  const antes = new Map();
  for (const x of D.frases) { if (!antes.has(x.areaId)) antes.set(x.areaId, []); antes.get(x.areaId).push({ id: x.id, texto: x.texto, items: x.items.map(it => it.clave) }); }
  if (!antes.has(nueva.areaId)) antes.set(nueva.areaId, []);
  for (const [areaId, l] of antes) {
    const i = l.findIndex(x => x.id === nueva.id);
    // Lo que se suma acá se saca de cualquier otra frase (una cosa, una sola frase).
    let lista = l.filter(x => x.id !== nueva.id).map(x => ({ ...x, items: x.items.filter(k => !nueva.items.includes(k)) }));
    if (areaId === nueva.areaId) lista.splice(i >= 0 ? i : lista.length, 0, { id: nueva.id, texto: nueva.texto, items: nueva.items });
    lista = lista.filter(x => x.texto || x.items.length);
    if (areaId === nueva.areaId || JSON.stringify(lista) !== JSON.stringify(l)) await guardarIdentidades(ctx, areaId, lista);
  }
}
// Pone un hábito en una frase (desde el detalle de la tarea, campo "¿Dónde va?").
export async function ponerHabitoEn(ctx, tareaId, fraseId) {
  const D = await leerTodo(ctx);
  const f = D.frases.find(x => x.id === fraseId);
  if (!f || f.items.some(it => it.clave === `h:${tareaId}`)) return;
  await guardarFraseEn(ctx, D, f, { items: [...f.items.map(it => it.clave), `h:${tareaId}`] });
}

// ── Panel del Inicio: Quién quiero ser ──
export function panelIdentidad(ctx) {
  const { h } = ctx;
  return {
    lugar: 'habitos', titulo: 'Quién quiero ser / Objetivos', enlace: { texto: 'Configurar', href: '#/ajustes/tareas/identidad' },
    async dibujar(cont) {
      cargarEstilos();
      const pintar = async () => {
        const D = await leerTodo(ctx, a => !a.ocultaInicio);
        const dias = Array.from({ length: 7 }, (_, i) => sumar(hoyISO(), i - 6));
        const valores = new Map(await Promise.all(D.metas.map(async mt => [mt.id, await valorObjetivo(ctx, mt, D.todas)])));
        const dd = diaDificil();
        const filaHab = (t) => {
          const hechos = diasHechos(t), n = dias.filter(x => hechos.has(x)).length, r = racha(t), sem = esSemanal(t) ? semanaDeHabito(t) : null;
          return h('div', { class: 'id-hab' },
            h('span', { class: 'id-hab-n' }, t.titulo),
            h('span', { class: 'id-puntos' }, dias.map(x => h('i', { class: hechos.has(x) ? (fueMinima(t, x) ? 'si min' : 'si') : (t.noHechas || []).includes(x) ? 'falta' : x === hoyISO() ? 'hoy' : 'no', title: (t.noHechas || []).includes(x) ? `${x}: no lo hice` : x }))),
            h('span', { class: 'id-num', title: sem ? 'Esta semana / las que tocan' : 'Últimos 7 días' }, sem ? `${sem.hechas}/${sem.tocan}` : `${n}/7`), r ? h('span', { class: 'id-racha' }, `${r} ${sem ? 'sem' : 'd'}`) : null);
        };
        const filaObj = (mt) => {
          // 0.70: sin la línea de ritmo ("Sumar 0,3 por mes para llegar"): a Matías no le aportaba.
          const v = valores.get(mt.id) ?? 0, pct = avanceObjetivo(mt, v);
          return h('div', { class: 'id-meta' },
            h('span', { class: 'id-meta-t' }, h('i', {}, 'OBJ'), mt.nombre),
            h('span', { class: 'id-barra' }, h('i', { style: `width:${pct}%` })),
            h('span', { class: 'id-num ancho' }, `${fmtNum(v, mt.unidad)} / ${fmtNum(Number(mt.objetivo), mt.unidad)}`));
        };
        // 0.70: agrupadas por área (opción B): el área una sola vez como título y sus frases adentro,
        // en el orden elegido en Configuración (el área sale donde aparece su primera frase).
        const frases = D.frases.filter(f => f.texto || f.items.length);
        const areas = [...new Set(frases.map(f => f.areaId))];
        cont.replaceChildren(...[
          dd ? h('span', { class: 'id-globo-p' }, dd === 'caido' ? 'Hoy: día caído' : 'Hoy: poca energía') : null,
          ...areas.map(areaId => h('div', { class: 'id-grupo' },
            h('div', { class: 'id-grupo-t' }, frases.find(f => f.areaId === areaId).area),
            ...frases.filter(f => f.areaId === areaId).map(f => h('div', { class: 'id-sector' },
              f.texto ? h('b', {}, f.texto) : h('b', { class: 'vacia' }, 'Tocá Configurar para escribir quién querés ser acá'),
              ...f.items.map(it => (it.tipo === 'h' ? filaHab(it.x) : filaObj(it.x)))))))].filter(Boolean));
        if (!cont.querySelector('.id-sector')) cont.append(h('p', { class: 'ip-nota' }, 'Escribí quién querés ser, tus hábitos y tus objetivos: tocá Configurar.'));
      };
      await pintar();
      return ctx.alCambiarDatos?.(() => pintar());
    },
  };
}

// ── Configuración › Tareas › Quién quiero ser: cada frase por separado, con lo suyo y su lugar ──
export async function configuracionIdentidad(contenedor, ctx) {
  cargarEstilos();
  const { h, molde: M } = ctx;
  let det = null, abierta = null;   // id de la frase que se está editando en el detalle ('nueva' para una nueva)
  const mover = (lista, i, d) => { const j = i + d; if (j < 0 || j >= lista.length) return lista; const l = [...lista]; [l[i], l[j]] = [l[j], l[i]]; return l; };
  const flechas = (i, total, alMover) => h('span', { class: 'id-flechas' },
    h('button', { type: 'button', class: 'id-fl', title: 'Subir', disabled: i === 0, onclick: (e) => { e.stopPropagation(); alMover(-1); } }, '↑'),
    h('button', { type: 'button', class: 'id-fl', title: 'Bajar', disabled: i === total - 1, onclick: (e) => { e.stopPropagation(); alMover(1); } }, '↓'));
  const pintar = async () => {
    const D = await leerTodo(ctx);
    const lista = D.frases.filter(f => f.texto || f.items.length);
    const cambiarOrden = async (i, d) => { await guardarOrdenFrases(ctx, mover(lista.map(f => f.id), i, d)); await pintar(); };
    contenedor.replaceChildren(M.pantalla([
      M.panel({ titulo: 'Quién quiero ser / Objetivos', sub: 'Cada frase con sus hábitos y objetivos. Con ↑ ↓ elegís el orden en el Inicio.', ancho: 2,
        enlace: { texto: '+ Frase', alTocar: () => editar('nueva') },
        cuerpo: lista.length ? lista.map((f, i) => h('div', { class: `id-conf-sector id-conf-fila${abierta === f.id ? ' on' : ''}` },
          h('button', { type: 'button', class: 'id-boton', onclick: () => editar(f.id) },
            h('small', {}, f.area), h('b', {}, f.texto || 'Sin frase todavía'),
            h('span', { class: 'id-cuenta' }, f.items.length ? f.items.map(it => (it.tipo === 'h' ? it.x.titulo : it.x.nombre)).join(' · ') : 'Nada todavía')),
          flechas(i, lista.length, (d) => cambiarOrden(i, d))))
          : h('p', { class: 'id-nota' }, 'Todavía no escribiste ninguna frase. Tocá "+ Frase".') }),
      M.panel({ titulo: 'Cómo se arma', cuerpo: h('ol', { class: 'id-pasos' },
        h('li', {}, 'Frase: quién querés ser. Ej.: "Soy una persona que entrena". Podés tener varias por área y cada una es independiente.'),
        h('li', {}, 'A cada frase le sumás lo que le corresponde, todo lo que quieras: hábitos (tareas que se repiten con "Es un hábito") y objetivos (un número a alcanzar).'),
        h('li', {}, 'Con ↑ ↓ elegís el orden: el de las frases en el Inicio y, dentro de cada frase, el de sus cosas.')) }),
    ], { columnas: 3, animar: false }));
    if (abierta !== null && det) det.abrir(contenedor.querySelector('.mo') || contenedor);
  };
  const textoFuente = (x) => ({ tareas: `suman las tareas marcadas (${x.objetivo})`, mano: `a mano: ${fmtNum(Number(x.valor) || 0, x.unidad)} de ${fmtNum(Number(x.objetivo), x.unidad)}`, dato: `dato de la app → ${fmtNum(Number(x.objetivo), x.unidad)}` })[x.fuente || 'tareas'];
  const guardarFrase = (D, f, cambios) => guardarFraseEn(ctx, D, f, cambios);
  // Crear o editar un objetivo (en el mismo detalle de al costado); uno nuevo queda al final de la frase.
  async function editarObjetivo(fraseId, ob) {
    const D = await leerTodo(ctx);
    const f = D.frases.find(x => x.id === fraseId);
    if (!f) return;
    const areaId = f.areaId;
    const datos = await datosDisponibles(ctx, D.habs);
    const x = ob ? { ...ob, fuente: ob.fuente || 'tareas' } : { areaId, nombre: '', fuente: 'dato', dato: datos[0]?.id || '', direccion: 'subir', objetivo: '', inicio: '', hasta: '', valor: '', unidad: datos[0]?.unidad || '' };
    const pintarO = async () => {
      const elegido = datos.find(d => d.id === x.dato);
      if (x.fuente === 'dato' && elegido) x.unidad = elegido.unidad;
      const actual = x.fuente === 'dato' && x.dato ? await valorObjetivo(ctx, x, D.todas) : null;
      const campo = (et, cont) => h('label', { class: 'id-campo' }, h('small', {}, et), cont);
      const num = (k, ph) => h('input', { class: 'id-in', inputmode: 'decimal', value: x[k] ?? '', placeholder: ph, oninput: (e) => { x[k] = e.target.value.replace(',', '.'); } });
      det.ponerTitulo(ob ? 'Objetivo' : 'Nuevo objetivo');
      det.cuerpo.replaceChildren(h('div', { class: 'id-det' },
        h('p', { class: 'id-nota' }, `De: ${f.texto || f.area}`),
        campo('Nombre', h('input', { class: 'id-in', value: x.nombre, placeholder: 'Ej.: Correr 4 carreras este año', oninput: (e) => { x.nombre = e.target.value; } })),
        campo('¿De dónde sale el número?', h('span', { class: 'seg-vis id-seg' }, [['dato', 'Un dato de la app'], ['tareas', 'Tareas que suman'], ['mano', 'A mano']].map(([v, t]) =>
          h('button', { type: 'button', class: x.fuente === v ? 'activo' : '', onclick: () => { x.fuente = v; if (v !== 'dato') x.unidad = ''; pintarO(); } }, t)))),
        x.fuente === 'dato' ? campo('Dato', h('select', { class: 'id-in', onchange: (e) => { x.dato = e.target.value; pintarO(); } },
          [...new Set(datos.map(d => d.grupo))].map(g => h('optgroup', { label: g }, datos.filter(d => d.grupo === g).map(d => h('option', { value: d.id, selected: d.id === x.dato }, d.nombre)))))) : null,
        x.fuente === 'dato' && actual !== null ? h('p', { class: 'id-nota' }, `Hoy: ${fmtNum(actual, x.unidad)}`) : null,
        x.fuente === 'tareas' ? h('p', { class: 'id-nota' }, 'Cada tarea con "Suma al objetivo" (en Más opciones de la tarea) cuenta 1 al completarla; las que se repiten, cada vez.') : null,
        x.fuente === 'mano' ? campo('Dónde estás hoy', num('valor', 'Ej.: 3')) : null,
        campo('Hacia dónde', h('span', { class: 'seg-vis id-seg' }, [['subir', 'Llegar a'], ['bajar', 'Bajar a']].map(([v, t]) => h('button', { type: 'button', class: x.direccion === v ? 'activo' : '', onclick: () => { x.direccion = v; pintarO(); } }, t)))),
        campo(`Objetivo${x.unidad ? ` (${x.unidad})` : ''}`, num('objetivo', x.unidad === '$' ? 'Ej.: 20000000' : 'Ej.: 4')),
        x.fuente === 'tareas' ? null : campo('Desde dónde partís (para medir el avance)', num('inicio', actual !== null ? String(actual) : 'Ej.: 90')),
        campo('Fecha límite (opcional)', h('input', { type: 'date', class: 'id-in', value: x.hasta || '', onchange: (e) => { x.hasta = e.target.value; } })),
        h('div', { class: 'id-botones' },
          ob ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { await ctx.datos('metas').actualizar(ob.id, { archivada: true }); await editar(fraseId); } }, 'Borrar') : h('button', { type: 'button', class: 'boton', onclick: () => editar(fraseId) }, 'Cancelar'),
          h('button', { type: 'button', class: 'boton primario', onclick: async () => {
            if (!x.nombre.trim() || !Number(x.objetivo)) { ctx.aviso('Poné el nombre y el número del objetivo'); return; }
            if (x.fuente === 'dato' && !x.dato) { ctx.aviso('Elegí qué dato sigue'); return; }
            const ini = x.inicio !== '' && x.inicio != null ? Number(x.inicio) : x.fuente === 'mano' ? Number(x.valor) || 0 : x.fuente === 'dato' ? actual ?? 0 : 0;
            const guardar = { areaId, nombre: x.nombre.trim(), fuente: x.fuente, dato: x.fuente === 'dato' ? x.dato : '', direccion: x.direccion, objetivo: Number(x.objetivo), inicio: ini, hasta: x.hasta || '', valor: x.fuente === 'mano' ? Number(x.valor) || 0 : '', unidad: x.unidad || '', archivada: false };
            if (ob) await ctx.datos('metas').actualizar(ob.id, guardar);
            else { const id = await ctx.datos('metas').crear(guardar); await guardarFrase(D, f, { items: [...f.items.map(it => it.clave), `o:${id}`] }); }
            await editar(fraseId);
          } }, 'Guardar'))));
    };
    await pintarO();
  }
  // El detalle de una frase: su texto, su área y lo que le corresponde, en orden.
  async function editar(fraseId) {
    const D = await leerTodo(ctx);
    if (!det) det = M.detalle({ clave: 'identidad', titulo: '', etiqueta: 'Frase', alCerrar: () => { abierta = null; pintar(); } });
    let f = D.frases.find(x => x.id === fraseId);
    if (!f) {   // nueva: todavía no se guarda hasta que escribas el texto
      const a = D.areas.find(x => /^personal$/i.test(x.nombre)) || D.areas[0];
      f = { id: nuevoId(), areaId: a?.id || '', area: a?.nombre || '', texto: '', items: [] };
    }
    abierta = f.id;
    const guardar = async (cambios) => { await guardarFrase(D, f, cambios); await editar(f.id); };
    const claves = f.items.map(it => it.clave);
    const libres = D.habs.filter(t => !claves.includes(`h:${t.id}`));
    const duenio = (t) => D.frases.find(x => x.items.some(it => it.clave === `h:${t.id}`));
    det.ponerTitulo(f.texto ? 'Frase' : 'Nueva frase');
    det.cuerpo.replaceChildren(h('div', { class: 'id-det' },
      h('label', { class: 'id-campo' }, h('small', {}, 'Quién querés ser'),
        h('input', { class: 'id-in', value: f.texto, placeholder: 'Ej.: Soy una persona que entrena', onchange: (e) => { if (e.target.value.trim()) guardar({ texto: e.target.value }); } })),
      h('label', { class: 'id-campo' }, h('small', {}, 'Área'),
        h('select', { class: 'id-in', onchange: (e) => { if (f.texto) guardar({ areaId: e.target.value }); else { f.areaId = e.target.value; } } }, D.areas.map(x => h('option', { value: x.id, selected: x.id === f.areaId }, x.nombre)))),
      h('h4', { class: 'id-h4' }, 'Lo que le corresponde'),
      f.items.length ? null : h('p', { class: 'id-nota' }, f.texto ? 'Sumale hábitos y objetivos, todos los que quieras.' : 'Escribí la frase y después sumale hábitos y objetivos.'),
      ...f.items.map((it, i) => h('div', { class: 'id-linea id-item' },
        it.tipo === 'h' ? h('i', { class: 'id-et' }, 'HÁBITO') : h('i', { class: 'id-et meta' }, 'OBJ'),
        it.tipo === 'h'
          ? h('span', { class: 'id-item-t' }, it.x.titulo, h('small', {}, ` · mínima: ${it.x.habito.minima || '—'}`))
          : h('button', { type: 'button', class: 'id-item-t id-obj', onclick: () => editarObjetivo(f.id, it.x) }, it.x.nombre, h('small', {}, ` · ${textoFuente(it.x)}`)),
        flechas(i, f.items.length, (d) => guardar({ items: mover(claves, i, d) })))),
      f.texto ? h('div', { class: 'id-sumar' },
        h('select', { class: 'id-in id-mas-sel', onchange: (e) => { if (e.target.value) guardar({ items: [...claves, e.target.value] }); } },
          h('option', { value: '' }, libres.length ? '+ Hábito' : '+ Hábito (no hay otros)'),
          libres.map(t => { const o = duenio(t); return h('option', { value: `h:${t.id}` }, `${t.titulo}${o?.texto ? ` (ahora en "${o.texto}")` : ''}`); })),
        h('button', { type: 'button', class: 'id-mas', onclick: () => editarObjetivo(f.id, null) }, '+ Objetivo')) : null,
      f.texto ? h('p', { class: 'id-nota' }, 'Un hábito nuevo se crea en Tareas: una tarea que se repite con "Es un hábito" marcado. Para pasar un hábito a otra frase, sumalo desde esa frase.') : null,
      f.texto && fraseId !== 'nueva' ? h('div', { class: 'id-botones' }, h('button', { type: 'button', class: 'boton peligro', onclick: async () => {
        if (!(await ctx.confirmar('¿Borrar esta frase? Sus hábitos y objetivos no se borran: pasan a otra frase del área.', { si: 'Borrar', peligro: true }))) return;
        await guardarIdentidades(ctx, f.areaId, D.frases.filter(x => x.areaId === f.areaId && x.id !== f.id).map(x => ({ id: x.id, texto: x.texto, items: x.items.map(it => it.clave) })));
        abierta = null; det.cerrar?.(); await pintar();
      } }, 'Borrar frase')) : null));
    det.ponerPie(null);
    await pintar();
  }
  await pintar();
}

// ── Ventana común ──
function ventana(h, titulo, sub) {
  const cuerpo = h('div', { class: 'id-v-cuerpo' });
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  const velo = h('div', { class: 'id-velo', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === velo) cerrar(); } },
    h('div', { class: 'id-caja' }, h('div', { class: 'id-cab' }, h('div', {}, h('h2', {}, titulo), h('small', {}, sub)), h('button', { type: 'button', class: 'id-x', onclick: () => cerrar() }, '×')), cuerpo));
  addEventListener('keydown', tecla);
  document.body.append(velo);
  return { cuerpo, cerrar };
}

// ── Día difícil (todo el día) ──
export function abrirDiaDificil(E, datos) {
  cargarEstilos();
  const { h, m, ctx } = E;
  const d = () => datos();
  const v = ventana(h, 'Día difícil', 'Sin culpa: el sistema está para los días malos también.');
  const obligatoria = (t) => t.aviso || t.habito || t.semana?.principal || ['familia', 'finanzas'].includes(t.origen?.modulo);
  const deHoy = () => d().todas.filter(t => t.estado !== 'hecha' && !t.enPapelera && !t.padreId && t.para !== 'pareja' && t.fecha === hoyISO());
  const pintar = () => {
    const actual = diaDificil();
    const caen = deHoy().filter(t => !obligatoria(t));
    const habs = d().todas.filter(t => t.habito && !t.enPapelera);
    const opcion = (id, titulo, texto, extra) => h('button', { type: 'button', class: `id-op${actual === id ? ' on' : ''}`, onclick: async () => {
      if (id === 'caido') for (const t of caen) await m.guardarTarea(t.id, { ...t, fecha: '', hora: '', paraReubicar: hoyISO() });
      await ponerDia(ctx, id); ctx.aviso(id === 'caido' ? `Día caído: ${caen.length} tarea${caen.length === 1 ? '' : 's'} a "Para reubicar"` : 'Poca energía: hábitos en versión mínima'); v.cerrar(); E.redibujar?.();
    } }, h('b', {}, titulo), h('span', {}, texto), extra);
    v.cuerpo.replaceChildren(...[
      opcion('energia', 'Poca energía', 'Hacés el día igual, pero cada hábito se cambia por su versión mínima (y su tiempo: de 40 a 5 min). Las tareas siguen como estaban.',
        habs.length ? h('ul', {}, habs.map(t => h('li', {}, `${t.titulo} (${t.duracion || 30} min) → `, h('em', {}, `${t.habito.minima || 'sin versión mínima'} (${t.habito.minMin || 5} min)`)))) : null),
      opcion('caido', 'Día caído', 'Queda solo lo obligatorio: bloqueos, Familia, pagos, la principal de la semana y los hábitos en mínima. Lo demás de hoy va a "Para reubicar" y mañana a la mañana te pregunta dónde ponerlo.',
        caen.length ? h('ul', {}, caen.map(t => h('li', {}, t.titulo))) : h('ul', {}, h('li', {}, 'Hoy no hay nada para mover.'))),
      actual ? h('button', { type: 'button', class: 'id-deshacer', onclick: async () => {
        for (const t of d().todas.filter(x => x.paraReubicar === hoyISO())) await m.guardarTarea(t.id, { ...t, fecha: hoyISO(), paraReubicar: '' });
        await ponerDia(ctx, ''); v.cerrar(); E.redibujar?.(); ctx.aviso('Volviste al día normal');
      } }, 'Volver al día normal') : null,
      h('p', { class: 'id-nota' }, 'Solo una tarea te cuesta: abrila y usá "Hoy me cuesta".')].filter(Boolean));
  };
  pintar();
}

// ── Por tarea: "Hoy me cuesta" (va en el detalle de la tarea) ──
export function bloqueHoyMeCuesta(h, t, ctx, m = null) {
  if (!t?.id || t.estado === 'hecha') return null;
  cargarEstilos();
  const col = ctx.datos('tareas');
  const listo = (texto) => { ctx.aviso(texto); setTimeout(() => document.querySelector('.mo-det-x, .tr-cerrar, [aria-label="Cerrar"]')?.click(), 50); };
  const repite = !!t.repeticion?.tipo;
  const fechaLinda = (s) => new Date(`${s}T12:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
  // 0.71: Posponer mueve solo esta vez (en las que se repiten la serie no se corre). Mañana o el día que elijas.
  const otroDia = h('input', { type: 'date', class: 'id-in id-posp-f', min: sumar(hoyISO(), 1), 'aria-label': 'Posponer al día', onchange: (e) => { if (e.target.value) posponer(e.target.value); } });
  async function posponer(fecha) {
    if (m?.cambiarFecha) await m.cambiarFecha(t, fecha); else await col.actualizar(t.id, { fecha });
    listo(`Pospuesta al ${fechaLinda(fecha)}${repite ? ': las próximas siguen en sus días' : ''}`);
  }
  return h('div', { class: 'id-cuesta' },
    h('small', {}, '¿Hoy te cuesta?'),
    t.fechaSerie ? h('p', { class: 'id-nota' }, `Pospuesta: en la serie le tocaba el ${fechaLinda(t.fechaSerie)}.`) : null,
    h('div', { class: 'id-cuesta-b' },
      t.habito?.minima && !enMinima(t) ? h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { minimaHoy: hoyISO(), completaHoy: '' }); listo('Hoy va la versión mínima: cuenta igual'); } }, `Hacer la mínima: ${t.habito.minima}`) : null,
      enMinima(t) ? h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { completaHoy: hoyISO(), minimaHoy: '' }); listo('Hoy va la versión completa'); } }, `Volver a la completa: ${t.titulo}`) : null,
      h('button', { type: 'button', class: 'boton', onclick: () => posponer(sumar(hoyISO(), 1)) }, 'Posponer a mañana'),
      h('span', { class: 'id-posp' }, h('button', { type: 'button', class: 'boton', onclick: () => { try { otroDia.showPicker(); } catch { otroDia.classList.add('ver'); otroDia.focus(); } } }, 'Posponer a…'), otroDia),
      repite && m?.noLoHice ? h('button', { type: 'button', class: 'boton id-nolohice', onclick: async () => {
        const prox = await m.noLoHice(t);
        listo(`Anotado como no hecho. Vuelve el ${fechaLinda(prox)}`);
      } }, 'No lo hice') : null,
      t.habito ? null : h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { fecha: '', hora: '', paraReubicar: hoyISO() }); listo('Quedó en "Para reubicar"'); } }, 'Para reubicar')),
    t.habito?.planB ? h('p', { class: 'id-nota' }, `Si te frena "${t.habito.frena}": ${t.habito.planB}`) : null);
}

// ── Campos de hábito en el detalle (Más opciones) ──
export function campoMeta(h, t, ctx) {
  const sel = h('select', {}, h('option', { value: '' }, 'No suma a ningún objetivo'));
  // Solo los objetivos que se cuentan con tareas (los de un dato de la app o a mano no suman).
  ctx.datos('metas').listar().then(ms => { for (const x of ms.filter(y => !y.archivada && (y.fuente || 'tareas') === 'tareas')) sel.append(h('option', { value: x.id, selected: t.meta === x.id }, x.nombre)); });
  return { nodo: h('label', { class: 'id-meta-ed' }, h('small', {}, 'Suma al objetivo (al completarla, +1)'), sel), valor: () => sel.value };
}
export function camposHabito(h, t, ctx = null) {
  cargarEstilos();
  const x = t.habito || {};
  const chk = h('input', { type: 'checkbox', checked: !!t.habito });
  const min = h('input', { type: 'text', value: x.minima || '', placeholder: 'Ej.: ponerme la ropa y caminar 5 min' });
  const minMin = h('input', { type: 'number', min: 1, value: x.minMin || 5, style: 'width:90px' });
  const fre = h('input', { type: 'text', value: x.frena || '', placeholder: 'Ej.: llego cansado del trabajo' });
  const plb = h('input', { type: 'text', value: x.planB || '', placeholder: 'Ej.: voy directo sin pasar por casa' });
  const resto = h('div', { class: 'id-hab-campos', hidden: !t.habito },
    h('label', {}, h('small', {}, 'Versión mínima (tan chica que no puedas decir que no)'), min),
    h('label', {}, h('small', {}, 'La mínima dura (minutos)'), minMin),
    h('label', {}, h('small', {}, '¿Qué te suele frenar?'), fre),
    h('label', {}, h('small', {}, '¿Qué hacés si pasa? (plan B)'), plb));
  chk.addEventListener('change', () => { resto.hidden = !chk.checked; });
  // 0.69: "¿Dónde va?" = en qué frase de Quién quiero ser aparece (sin elegir, va a la primera frase de su área).
  const donde = h('select', {}, h('option', { value: '' }, 'En la primera frase de su área'));
  let dondeInicial = '';
  if (ctx) leerTodo(ctx).then(D => {
    const actual = t.id ? D.frases.find(f => f.items.some(it => it.clave === `h:${t.id}`)) : null;
    for (const area of [...new Set(D.frases.filter(f => f.texto).map(f => f.area))]) {
      donde.append(h('optgroup', { label: area }, D.frases.filter(f => f.texto && f.area === area).map(f => h('option', { value: f.id, selected: actual?.id === f.id }, f.texto))));
    }
    dondeInicial = donde.value;
  });
  resto.prepend(h('label', {}, h('small', {}, '¿Dónde va? (en Quién quiero ser)'), donde));
  const nodo = h('div', { class: 'id-hab-ed' }, h('label', { class: 'id-chk' }, chk, 'Es un hábito (cuenta para la racha y se ve en el Inicio)'), resto);
  return { nodo, valor: () => (chk.checked ? { minima: min.value.trim(), minMin: Number(minMin.value) || 5, frena: fre.value.trim(), planB: plb.value.trim() } : null),
    donde: () => (chk.checked ? donde.value : ''), cambioDonde: () => chk.checked && donde.value !== dondeInicial };
}
