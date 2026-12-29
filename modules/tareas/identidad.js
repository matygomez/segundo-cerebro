// ─────────────────────────────────────────────────────────────
// Paso 3 del sistema — 0.51.
//   Quién quiero ser: una frase por sector (campo `frase` del área) y sus
//   hábitos clave. Panel en el Inicio, en el lugar del viejo "Hábitos y metas".
//   Hábito = tarea que se repite con `habito: { minima, frena, planB }`.
//   Día difícil (todo el día): poca energía (hábitos en mínima) o día caído
//   (solo lo obligatorio; lo demás a "Para reubicar"). Por tarea: "Hoy me cuesta".
// ─────────────────────────────────────────────────────────────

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
export function racha(t) {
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
  return [r ? `racha de ${r} día${r > 1 ? 's' : ''}` : '', t.habito.planB ? `plan B: ${t.habito.planB}` : ''].filter(Boolean).join(' · ');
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
  for (const t of habs) out.push({ id: `racha:${t.id}`, nombre: `Racha de "${t.titulo}" (días seguidos)`, unidad: 'días', grupo: 'Hábitos' });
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

// ── Panel del Inicio: Quién quiero ser ──
export function panelIdentidad(ctx) {
  const { h } = ctx;
  return {
    lugar: 'habitos', titulo: 'Quién quiero ser / Objetivos', enlace: { texto: 'Configurar', href: '#/ajustes/tareas/identidad' },
    async dibujar(cont) {
      cargarEstilos();
      const pintar = async () => {
        const areas = (await ctx.datos('areas').listar()).filter(a => !a.archivada && !a.sistema && !a.enPapelera && !a.ocultaInicio).sort((a, b) => (a.orden || 0) - (b.orden || 0));
        const todas = await ctx.datos('tareas').listar();
        const tareas = todas.filter(t => t.habito && !t.enPapelera);
        const metas = (await ctx.datos('metas').listar()).filter(x => !x.archivada);
        const dias = Array.from({ length: 7 }, (_, i) => sumar(hoyISO(), i - 6));
        const valores = new Map(await Promise.all(metas.map(async mt => [mt.id, await valorObjetivo(ctx, mt, todas)])));
        const dd = diaDificil();
        cont.replaceChildren(...[
          dd ? h('span', { class: 'id-globo-p' }, dd === 'caido' ? 'Hoy: día caído' : 'Hoy: poca energía') : null,
          ...areas.map(a => {
            const habs = tareas.filter(t => t.areaId === a.id);
            const mts = metas.filter(x => x.areaId === a.id);
            const fr = frasesDe(a);
            if (!fr.length && !habs.length && !mts.length) return null;
            return h('div', { class: 'id-sector' },
              h('small', {}, a.nombre),
              ...(fr.length ? fr.map(x => h('b', {}, x)) : [h('b', { class: 'vacia' }, 'Tocá Configurar para escribir quién querés ser acá')]),
              ...habs.map(t => {
                const hechos = diasHechos(t), n = dias.filter(x => hechos.has(x)).length, r = racha(t);
                return h('div', { class: 'id-hab' },
                  h('span', { class: 'id-hab-n' }, t.titulo),
                  h('span', { class: 'id-puntos' }, dias.map(x => h('i', { class: hechos.has(x) ? (fueMinima(t, x) ? 'si min' : 'si') : x === hoyISO() ? 'hoy' : 'no', title: x }))),
                  h('span', { class: 'id-num' }, `${n}/7`), r ? h('span', { class: 'id-racha' }, `${r} d`) : null);
              }),
              ...mts.map(mt => {
                const v = valores.get(mt.id) ?? 0, pct = avanceObjetivo(mt, v), r = ritmoObjetivo(mt, v);
                return h('div', { class: 'id-meta', title: r },
                  h('span', { class: 'id-meta-t' }, h('i', {}, 'OBJ'), mt.nombre),
                  h('span', { class: 'id-barra' }, h('i', { style: `width:${pct}%` })),
                  h('span', { class: 'id-num ancho' }, `${fmtNum(v, mt.unidad)} / ${fmtNum(Number(mt.objetivo), mt.unidad)}`),
                  r ? h('small', { class: 'id-ritmo' }, r) : null);
              }));
          }).filter(Boolean)].filter(Boolean));
        if (!cont.querySelector('.id-sector')) cont.append(h('p', { class: 'ip-nota' }, 'Escribí quién querés ser en cada sector, tus hábitos y tus objetivos: tocá Configurar.'));
      };
      await pintar();
      return ctx.alCambiarDatos?.(() => pintar());
    },
  };
}

// ── Configuración › Tareas › Quién quiero ser: la frase de cada sector ──
export async function configuracionIdentidad(contenedor, ctx) {
  cargarEstilos();
  const { h, molde: M } = ctx;
  // 0.58: solo se listan los sectores que usás; cada uno (y uno nuevo) se edita en el detalle de al costado,
  // eligiendo el área (pedido de Matias: de un área puede tener varios hábitos y de otras nada).
  let det = null, abierta = null;   // área que se está editando en el detalle
  const leer = async () => {
    const areas = (await ctx.datos('areas').listar()).filter(a => !a.archivada && !a.sistema && !a.enPapelera).sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const metas = (await ctx.datos('metas').listar()).filter(x => !x.archivada);
    const todas = await ctx.datos('tareas').listar();
    return { areas, metas, todas, habs: todas.filter(t => t.habito && !t.enPapelera && !t.padreId) };
  };
  const usado = (D, a) => frasesDe(a).length > 0 || D.habs.some(t => t.areaId === a.id) || D.metas.some(x => x.areaId === a.id);
  const pintar = async () => {
    const D = await leer();
    const sectores = D.areas.filter(a => usado(D, a));
    contenedor.replaceChildren(M.pantalla([
      M.panel({ titulo: 'Quién quiero ser / Objetivos', sub: 'Por sector: quién querés ser, sus hábitos y sus objetivos. Se ve en el Inicio.', ancho: 2,
        enlace: { texto: '+ Sector', alTocar: () => editar(null) },
        cuerpo: sectores.length ? sectores.map(a => h('button', { type: 'button', class: `id-conf-sector id-boton${abierta === a.id ? ' on' : ''}`, onclick: () => editar(a.id) },
          h('small', {}, a.nombre), ...(frasesDe(a).length ? frasesDe(a).map(x => h('b', {}, x)) : [h('b', {}, 'Sin frase todavía')]),
          h('span', { class: 'id-cuenta' }, [`${D.habs.filter(t => t.areaId === a.id).length} hábitos`, `${D.metas.filter(x => x.areaId === a.id).length} objetivos`].join(' · '))))
          : h('p', { class: 'id-nota' }, 'Todavía no armaste ningún sector. Tocá "+ Sector", elegí el área y escribí quién querés ser ahí.') }),
      M.panel({ titulo: 'Cómo se arma', cuerpo: h('ol', { class: 'id-pasos' },
        h('li', {}, 'Frase: quién querés ser en ese sector.'),
        h('li', {}, 'Hábito: una tarea del sector que se repite, con "Es un hábito" marcado (en Más opciones). Esa tarea ES el hábito: tildarla lo cumple.'),
        h('li', {}, 'Objetivo: un número a alcanzar (o a bajar), con fecha límite si querés. El número sale de tareas que suman ("Suma al objetivo" en la tarea), de un dato de la app (patrimonio, peso, racha de un hábito…) o lo cargás a mano.')) }),
    ], { columnas: 3, animar: false }));
    if (abierta !== null && det) det.abrir(contenedor.querySelector('.mo') || contenedor);
  };
  // El detalle: elegir el área, su frase, ver sus hábitos y sus metas.
  const textoFuente = (x) => ({ tareas: `suman las tareas marcadas (${x.objetivo})`, mano: `a mano: ${fmtNum(Number(x.valor) || 0, x.unidad)} de ${fmtNum(Number(x.objetivo), x.unidad)}`, dato: `dato de la app → ${fmtNum(Number(x.objetivo), x.unidad)}` })[x.fuente || 'tareas'];
  // Crear o editar un objetivo (en el mismo detalle de al costado).
  async function editarObjetivo(areaId, ob) {
    const D = await leer();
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
        campo('Nombre', h('input', { class: 'id-in', value: x.nombre, placeholder: 'Ej.: Llegar a 20 millones de patrimonio', oninput: (e) => { x.nombre = e.target.value; } })),
        campo('¿De dónde sale el número?', h('span', { class: 'seg-vis id-seg' }, [['dato', 'Un dato de la app'], ['tareas', 'Tareas que suman'], ['mano', 'A mano']].map(([v, t]) =>
          h('button', { type: 'button', class: x.fuente === v ? 'activo' : '', onclick: () => { x.fuente = v; if (v !== 'dato') x.unidad = ''; pintarO(); } }, t)))),
        x.fuente === 'dato' ? campo('Dato', h('select', { class: 'id-in', onchange: (e) => { x.dato = e.target.value; pintarO(); } },
          [...new Set(datos.map(d => d.grupo))].map(g => h('optgroup', { label: g }, datos.filter(d => d.grupo === g).map(d => h('option', { value: d.id, selected: d.id === x.dato }, d.nombre)))))) : null,
        x.fuente === 'dato' && actual !== null ? h('p', { class: 'id-nota' }, `Hoy: ${fmtNum(actual, x.unidad)}`) : null,
        x.fuente === 'tareas' ? h('p', { class: 'id-nota' }, 'Cada tarea con "Suma al objetivo" (en Más opciones de la tarea) cuenta 1 al completarla; las que se repiten, cada vez.') : null,
        x.fuente === 'mano' ? campo('Dónde estás hoy', num('valor', 'Ej.: 3')) : null,
        campo('Hacia dónde', h('span', { class: 'seg-vis id-seg' }, [['subir', 'Llegar a'], ['bajar', 'Bajar a']].map(([v, t]) => h('button', { type: 'button', class: x.direccion === v ? 'activo' : '', onclick: () => { x.direccion = v; pintarO(); } }, t)))),
        campo(`Objetivo${x.unidad ? ` (${x.unidad})` : ''}`, num('objetivo', x.unidad === '$' ? 'Ej.: 20000000' : 'Ej.: 80')),
        x.fuente === 'tareas' ? null : campo('Desde dónde partís (para medir el avance)', num('inicio', actual !== null ? String(actual) : 'Ej.: 90')),
        campo('Fecha límite (opcional)', h('input', { type: 'date', class: 'id-in', value: x.hasta || '', onchange: (e) => { x.hasta = e.target.value; } })),
        h('div', { class: 'id-botones' },
          ob ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { await ctx.datos('metas').actualizar(ob.id, { archivada: true }); await editar(areaId); } }, 'Borrar') : h('button', { type: 'button', class: 'boton', onclick: () => editar(areaId) }, 'Cancelar'),
          h('button', { type: 'button', class: 'boton primario', onclick: async () => {
            if (!x.nombre.trim() || !Number(x.objetivo)) { ctx.aviso('Poné el nombre y el número del objetivo'); return; }
            if (x.fuente === 'dato' && !x.dato) { ctx.aviso('Elegí qué dato sigue'); return; }
            // Si no dijiste desde dónde partís, se toma el valor de hoy.
            const ini = x.inicio !== '' && x.inicio != null ? Number(x.inicio) : x.fuente === 'mano' ? Number(x.valor) || 0 : x.fuente === 'dato' ? actual ?? 0 : 0;
            const guardar = { areaId, nombre: x.nombre.trim(), fuente: x.fuente, dato: x.fuente === 'dato' ? x.dato : '', direccion: x.direccion, objetivo: Number(x.objetivo), inicio: ini, hasta: x.hasta || '', valor: x.fuente === 'mano' ? Number(x.valor) || 0 : '', unidad: x.unidad || '', archivada: false };
            if (ob) await ctx.datos('metas').actualizar(ob.id, guardar); else await ctx.datos('metas').crear(guardar);
            await editar(areaId);
          } }, 'Guardar'))));
    };
    await pintarO();
  }
  async function editar(areaId) {
    const D = await leer();
    const id = areaId || D.areas.find(a => !usado(D, a))?.id || D.areas[0]?.id || '';
    abierta = id;
    if (!det) det = M.detalle({ clave: 'identidad', titulo: '', etiqueta: 'Sector', alCerrar: () => { abierta = null; pintar(); } });
    const a = D.areas.find(x => x.id === id);
    det.ponerTitulo(areaId ? a?.nombre || 'Sector' : 'Nuevo sector');
    det.cuerpo.replaceChildren(h('div', { class: 'id-det' },
      h('label', { class: 'id-campo' }, h('small', {}, 'Área'),
        h('select', { class: 'id-in', onchange: (e) => editar(e.target.value) }, D.areas.map(x => h('option', { value: x.id, selected: x.id === id }, `${x.nombre}${usado(D, x) && x.id !== id ? ' (ya tiene)' : ''}`)))),
      h('h4', { class: 'id-h4' }, 'Quién querés ser acá'),
      ...(() => {
        // Varias frases por sector: cada una se cambia, se saca (×) o se suma otra.
        const fr = frasesDe(a);
        const guardar = async (lista) => { const frases = lista.map(x => x.trim()).filter(Boolean); await ctx.datos('areas').actualizar(id, { frases, frase: frases[0] || '' }); await editar(id); };
        return [...fr.map((x, i) => h('div', { class: 'id-frase' },
          h('input', { class: 'id-in', value: x, onchange: (e) => guardar(fr.map((y, j) => (j === i ? e.target.value : y))) }),
          h('button', { type: 'button', class: 'id-quitar', title: 'Sacar', onclick: () => guardar(fr.filter((_, j) => j !== i)) }, '×'))),
          h('div', { class: 'id-frase' }, h('input', { class: 'id-in', placeholder: fr.length ? 'Otra: ej. Soy alguien que corre' : 'Ej.: Soy alguien que entrena', onchange: (e) => { if (e.target.value.trim()) guardar([...fr, e.target.value]); } }), h('span'))];
      })(),
      h('h4', { class: 'id-h4' }, 'Hábitos'),
      ...(D.habs.filter(t => t.areaId === id).map(t => h('div', { class: 'id-linea' }, h('i', { class: 'id-et' }, 'HÁBITO'), t.titulo, h('small', {}, ` · mínima: ${t.habito.minima || '—'}`)))),
      h('p', { class: 'id-nota' }, D.habs.some(t => t.areaId === id) ? 'Se cambian en Tareas (son tareas que se repiten).' : `Todavía no hay. Creá en Tareas › ${a?.nombre || 'el área'} una tarea que se repita y marcá "Es un hábito".`),
      h('h4', { class: 'id-h4' }, 'Objetivos'),
      ...D.metas.filter(x => x.areaId === id).map(x => h('button', { type: 'button', class: 'id-linea id-obj', onclick: () => editarObjetivo(id, x) },
        h('i', { class: 'id-et meta' }, 'OBJ'), h('span', {}, x.nombre, h('small', {}, ` · ${textoFuente(x)}`)))),
      h('button', { type: 'button', class: 'id-mas', onclick: () => editarObjetivo(id, null) }, '+ Objetivo')));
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
export function bloqueHoyMeCuesta(h, t, ctx) {
  if (!t?.id || t.estado === 'hecha') return null;
  cargarEstilos();
  const col = ctx.datos('tareas');
  const listo = (texto) => { ctx.aviso(texto); setTimeout(() => document.querySelector('.mo-det-x, .tr-cerrar, [aria-label="Cerrar"]')?.click(), 50); };
  return h('div', { class: 'id-cuesta' },
    h('small', {}, '¿Hoy te cuesta?'),
    h('div', { class: 'id-cuesta-b' },
      t.habito?.minima && !enMinima(t) ? h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { minimaHoy: hoyISO(), completaHoy: '' }); listo('Hoy va la versión mínima: cuenta igual'); } }, `Hacer la mínima: ${t.habito.minima}`) : null,
      enMinima(t) ? h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { completaHoy: hoyISO(), minimaHoy: '' }); listo('Hoy va la versión completa'); } }, `Volver a la completa: ${t.titulo}`) : null,
      h('button', { type: 'button', class: 'boton', onclick: async () => { await col.actualizar(t.id, { fecha: sumar(hoyISO(), 1) }); listo('Pasó a mañana'); } }, 'Pasar a mañana'),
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
export function camposHabito(h, t) {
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
  const nodo = h('div', { class: 'id-hab-ed' }, h('label', { class: 'id-chk' }, chk, 'Es un hábito (cuenta para la racha y se ve en el Inicio)'), resto);
  return { nodo, valor: () => (chk.checked ? { minima: min.value.trim(), minMin: Number(minMin.value) || 5, frena: fre.value.trim(), planB: plb.value.trim() } : null) };
}
