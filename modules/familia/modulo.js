// ─────────────────────────────────────────────────────────────
// Módulo Familia (0.51; rehecho en 0.59 en partes).
//
// Lo de la familia: horarios de trabajo (Paula y vos), el cuidado de Axel (jardín, feriados,
// días sin clase, períodos como vacaciones, personas de confianza), su salud, las comidas de
// la semana (desayuno, almuerzo y cena: plato principal + guarniciones), las tareas para Paula,
// los gastos y las revisiones. Con eso decide quién deja, retira o cuida a Axel, quién come
// afuera, y le manda a Tareas lo que te toca (sistema-sincronizar, prefijo familia:) junto con
// la tarea diaria del mensaje de WhatsApp. Vos mirás Tareas.
//
// La semana va de SÁBADO a VIERNES (el viernes se cierra y se planifica la que viene).
// Los días de la semana de la configuración (jardín, tu trabajo) siguen siendo 0 = lunes.
//
// Datos (0.59, todo por fecha):
//   config   { pareja, bebe, tel, jardin { dias, entrada, salida, viaje }, siLosDos, personas [{ n, parentesco, tel }],
//              mensaje { hora, jardin, comida, trabajo, tareas, gastos }, avisos { dejar, cuidar },
//              salud { pediatra, telPediatra, obra, afiliado, sangre, alergias, notas }, migrado59 }
//   dias     { fecha, turno { desde, hasta } ({} = no trabaja; sin turno = sin cargar), yo { desde, hasta, home } | { no },
//              comidas { d|a|c: { p, g: [] } }, manual { 'a-vos': 'casa'|'afuera' }, asignado { deja|retira|cuida }, sale { deja|retira }, especial }
//   periodos { desde, hasta, motivo, cuida }        (vacaciones del jardín, etc.)
//   sinclase { fecha, motivo, borrado }
//   comidas  { n, tipo: principal|guarnicion|desayuno, momento: m|n|a (los principales), comodin, antes [{ t, dia, hora }], borrado }
//   salud    { tipo: control|vacuna|nota, fecha, titulo, nota, borrado }  (salud de Axel; los que vienen van a Tareas)
//   semanas  (lo viejo, por lunes: se pasa a `dias` una vez y queda como respaldo)
// Pide: base-horario, calendario-items (feriados), revisiones / revision-ultima, habitos-de-area, tareas-para,
//       tareas-de-area, tarea-completar, nueva-tarea, abrir-tarea (Tareas); gastos-por-persona, gastos-lista (Finanzas).
// Da:   familia-semana { lunes }, familia-guardar-semana, familia-pareja.
// Rutas: #/familia (Resumen), #/familia/comidas, #/familia/axel, #/familia/tareas, #/familia/gastos, #/familia/resumenes
// ─────────────────────────────────────────────────────────────

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];                     // por día de la semana (0 = lunes)
const DIAS_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MOMENTOS = [['d', 'Desayuno'], ['a', 'Almuerzo'], ['r', 'Merienda'], ['c', 'Cena']];
const liviana = (k) => k === 'd' || k === 'r';   // desayuno y merienda: platos de "Desayunos y meriendas", sin guarniciones, en casa
const ID_MOMENTO = { d: 'desayuno', a: 'almuerzo', r: 'merienda', c: 'cena' };

function cargarEstilos() {
  if (document.getElementById('estilos-familia')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-familia', rel: 'stylesheet', href: new URL('./familia.css', import.meta.url).href }));
}

// ── Horas y fechas ──
const aMin = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); };
const aHora = (m) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const corta = (h) => String(h).replace(/^0/, '').replace(':00', '');
const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const sumar = (s, n) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() + n); return iso(f); };
const hoyISO = () => iso(new Date());
const diaSem = (s) => (new Date(`${s}T12:00`).getDay() + 6) % 7;                // 0 = lunes
const inicioSemana = (s = hoyISO()) => sumar(s, -((new Date(`${s}T12:00`).getDay() + 1) % 7));   // el sábado
const plata = (n) => `$ ${Math.round(n || 0).toLocaleString('es-AR')}`;
const horaOk = (x) => /^\d{1,2}:\d{2}$/.test(String(x).trim());
const normHora = (x) => String(x).trim().padStart(5, '0');
const fechaLarga = (s) => new Date(`${s}T12:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const fechaCorta = (s) => `${DIAS[diaSem(s)]} ${Number(s.slice(8))}`;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaMes = (s) => `${Number(s.slice(8))} ${MESES[Number(s.slice(5, 7)) - 1]}`;
const rango = (a, b) => (a === b ? fechaMes(a) : `${fechaMes(a)} al ${fechaMes(b)}`);
const horaTxt = (x) => (corta(x).includes(':') ? corta(x) : `${corta(x)} h`);

const CONFIG_INICIAL = {
  pareja: 'Paula', bebe: 'Axel', tel: '',
  jardin: { dias: [0, 1, 2, 3, 4], entrada: '08:00', salida: '17:00', viaje: 15 },
  siLosDos: 'pareja', personas: [],
  mensaje: { hora: '07:00', jardin: true, comida: true, trabajo: true, tareas: true, gastos: true },
  avisos: { dejar: 20, cuidar: 30 },
  salud: {},
  // Categorías de los platos (0.61, editables en Configuración › Familia): una por plato.
  categorias: {
    principal: ['Carne', 'Pollo', 'Cerdo', 'Pescado', 'Pastas', 'Masas', 'Arroz y legumbres', 'Huevo', 'Verduras', 'Sopas y guisos'],
    guarnicion: ['Papas', 'Verduras', 'Ensaladas', 'Arroz y granos'],
    desayuno: ['Dulce', 'Salado'],
    bebida: ['Sin alcohol', 'Con alcohol', 'Infusiones'],
  },
};
const COMODINES = ['Fideos con manteca y queso', 'Huevos revueltos con tostadas', 'Tarta comprada'];

// ── Estado (lo cargado y la semana que se mira) ──
const S = { inicio: inicioSemana(), cfg: structuredClone(CONFIG_INICIAL), cfgId: null, dias: [], periodos: [], sinclase: [], comidas: [], salud: [], base: null, feriados: {}, paraPaula: [] };
let repintar = () => {};
let det = null;

async function pedir(ctx, accion, datos, sino = null) {
  try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; }
}

async function cargar(ctx) {
  const [cfgs, semanas, dias, periodos, sinclase, comidas, salud] = await Promise.all(['config', 'semanas', 'dias', 'periodos', 'sinclase', 'comidas', 'salud'].map(n => ctx.datos(n).listar()));
  const c = cfgs[0];
  S.cfg = { ...structuredClone(CONFIG_INICIAL), ...(c || {}), jardin: { ...CONFIG_INICIAL.jardin, ...(c?.jardin || {}) }, mensaje: { ...CONFIG_INICIAL.mensaje, ...(c?.mensaje || {}) },
    avisos: { ...CONFIG_INICIAL.avisos, ...(c?.avisos || {}) }, salud: { ...(c?.salud || {}) }, categorias: { ...structuredClone(CONFIG_INICIAL.categorias), ...(c?.categorias || {}) }, personas: (c?.personas || []).map(p => ({ parentesco: '', tel: '', ...p })) };
  S.cfgId = c?.id || null;
  S.dias = dias; S.periodos = periodos.filter(x => !x.borrado); S.sinclase = sinclase.filter(x => !x.borrado);
  S.comidas = comidas.filter(x => !x.borrado).map(x => ({ tipo: 'principal', ...x })); S.salud = salud.filter(x => !x.borrado);
  // 0.62: las bebidas son platos de tipo "bebida" (con su categoría); la primera vez se cargan las de siempre.
  if (c && !c.bebidasCreadas) {
    for (const [n, cat] of [['Agua', 'Sin alcohol'], ['Soda', 'Sin alcohol'], ['Gaseosa', 'Sin alcohol'], ['Jugo', 'Sin alcohol'], ['Vino', 'Con alcohol'], ['Cerveza', 'Con alcohol'], ['Mate', 'Infusiones'], ['Café', 'Infusiones']]) {
      if (S.comidas.some(x => x.tipo === 'bebida' && x.n === n)) continue;
      const x = { n, tipo: 'bebida', cat, momento: 'a', comodin: false, antes: [] }; x.id = await ctx.datos('comidas').crear(x); S.comidas.push(x);
    }
    await ctx.datos('config').actualizar(c.id, { bebidasCreadas: true }); S.cfg.bebidasCreadas = true;
  }
  // 0.63.1: un desayuno o merienda que se llama igual que una bebida (ej. "Café") pasa a ser solo la bebida. Una sola vez.
  if (c && !c.limpiezaBebidas) {
    const bebidas = new Map(S.comidas.filter(x => x.tipo === 'bebida').map(x => [x.n.toLowerCase(), x.n]));
    const repetidas = S.comidas.filter(x => x.tipo === 'desayuno' && bebidas.has(x.n.toLowerCase()));
    for (const r of repetidas) { await ctx.datos('comidas').actualizar(r.id, { borrado: true }); S.comidas = S.comidas.filter(x => x !== r); }
    for (const f of S.dias) {
      let cambio = false; const cs = structuredClone(f.comidas || {});
      for (const k of ['d', 'r']) {
        const x = cs[k];
        if (x?.p && bebidas.has(x.p.toLowerCase())) { x.p = ''; x.g = []; cambio = true; }
        if (x?.real?.p && bebidas.has(x.real.p.toLowerCase())) { if (!x.real.bebida) x.real.bebida = bebidas.get(x.real.p.toLowerCase()); x.real.p = ''; cambio = true; }
      }
      if (cambio) { await ctx.datos('dias').actualizar(f.id, { comidas: cs }); f.comidas = cs; }
    }
    await ctx.datos('config').actualizar(c.id, { limpiezaBebidas: true }); S.cfg.limpiezaBebidas = true;
  }
  if (!S.cfg.migrado59 && semanas.length) await migrar(ctx, semanas);
  S.base = await pedir(ctx, 'base-horario', {}, null);
  // Feriados de las semanas que se miran (vienen de Google Calendar, por Tareas).
  const desde = sumar(inicioSemana(), -14), hasta = sumar(inicioSemana(), 41);
  const items = (await pedir(ctx, 'calendario-items', { desde, hasta, repetidas: false }, [])) || [];
  S.feriados = {};
  for (const x of items) if (x.tipo === 'fer') S.feriados[x.fecha] = x.titulo;
  S.paraPaula = (await pedir(ctx, 'tareas-para', { quien: 'pareja' }, [])) || [];
}

// Lo viejo (una ficha por semana de lunes a domingo, con listas por posición) pasa a una ficha por día. Una sola vez.
async function migrar(ctx, semanas) {
  const porFecha = new Map(S.dias.map(d => [d.fecha, d]));
  for (const s of semanas) {
    for (let i = 0; i < 7; i++) {
      const fecha = sumar(s.lunes, i);
      if (porFecha.has(fecha)) continue;
      const manual = {};
      for (const [k, v] of Object.entries(s.manual || {})) { const [di, kk, q] = k.split('-'); if (Number(di) === i) manual[`${Number(kk) ? 'c' : 'a'}-${q}`] = v; }
      const m = s.menu?.[i] || ['', ''];
      const d = {
        fecha, ...(s.turnos && s.turnos[i] ? { turno: s.turnos[i] } : {}), yo: s.yo?.[i] || null,
        comidas: { d: { p: '', g: [] }, a: { p: m[0] || '', g: [] }, c: { p: m[1] || '', g: [] } },
        manual, asignado: s.asignado?.[i] || {}, sale: s.sale?.[i] || {}, especial: s.especiales?.[i] || '',
      };
      const algo = d.turno?.desde || d.yo || m[0] || m[1] || Object.keys(manual).length || Object.keys(d.asignado).length || Object.keys(d.sale).length || d.especial;
      if (!algo) continue;
      d.id = await ctx.datos('dias').crear(d);
      S.dias.push(d); porFecha.set(fecha, d);
    }
  }
  await guardarConfig(ctx, { migrado59: true });
}

async function guardarConfig(ctx, cambios) {
  Object.assign(S.cfg, cambios);
  if (S.cfgId) await ctx.datos('config').actualizar(S.cfgId, cambios);
  else S.cfgId = await ctx.datos('config').crear({ ...S.cfg, ...cambios });
}
// Salud de Axel: tipos propios (0.66, Configuración › Familia o "+ Otro tipo…").
// Se comportan como un turno mientras no llegó la fecha y como una visita después.
const TIPOS_SALUD = [['control', 'Control'], ['turno', 'Turno'], ['vacuna', 'Vacuna'], ['visita', 'Visita médica'], ['medida', 'Peso y altura']];
const tiposPropios = () => S.cfg.tiposSalud || [];
const esPropio = (t) => tiposPropios().some(x => x.id === t);
const nombreTipo = (t) => tiposPropios().find(x => x.id === t)?.nombre || t;
const como = (t, lista) => lista.includes(t) || (esPropio(t) && (lista.includes('turno') || lista.includes('visita')));
async function nuevoTipoSalud(ctx) {
  const n = await ctx.pedirNombre('Nombre del tipo nuevo', { placeholder: 'Ej.: dentista, estudio' });
  if (!n) return null;
  const ya = tiposPropios().find(x => x.nombre.toLowerCase() === n.toLowerCase());
  if (ya) return ya.id;
  const id = 'p' + Date.now().toString(36);
  await guardarConfig(ctx, { tiposSalud: [...tiposPropios(), { id, nombre: n }] });
  return id;
}
// Ficha: datos propios además de los fijos (se guardan en salud['x:<nombre>']).
const FICHA = [['pediatra', 'Pediatra'], ['telPediatra', 'Teléfono del pediatra'], ['obra', 'Obra social'], ['afiliado', 'N.º de afiliado'], ['sangre', 'Grupo sanguíneo'], ['alergias', 'Alergias'], ['notas', 'Notas']];
const camposFicha = () => [...FICHA, ...(S.cfg.camposFicha || []).map(n => [`x:${n}`, n, true])];
const fichaDe = (fecha) => S.dias.find(x => x.fecha === fecha) || null;
async function guardarDia(ctx, fecha, cambios) {
  const s = fichaDe(fecha);
  if (s) { Object.assign(s, cambios); await ctx.datos('dias').actualizar(s.id, cambios); return; }
  const nueva = { fecha, yo: null, comidas: { d: { p: '', g: [] }, a: { p: '', g: [] }, c: { p: '', g: [] } }, manual: {}, asignado: {}, sale: {}, especial: '', ...cambios };
  nueva.id = await ctx.datos('dias').crear(nueva);
  S.dias.push(nueva);
}

// ── La lógica: quién puede a qué hora ──
const pareja = () => S.cfg.pareja || 'Tu pareja';
const bebe = () => S.cfg.bebe || 'el bebé';
const traslado = () => Number(S.base?.trabajo?.traslado) || 30;
function trabajoYo(fecha) {
  const w = S.base?.trabajo;
  const o = fichaDe(fecha)?.yo || null;
  if (o?.no) return {};
  const base = w && w.dias.includes(diaSem(fecha)) && !S.feriados[fecha] ? { desde: w.desde, hasta: w.hasta } : {};
  const r = { ...base, ...(o?.desde ? { desde: o.desde, hasta: o.hasta } : {}) };
  return r.desde ? { ...r, home: !!o?.home } : {};
}
const turnoPareja = (fecha) => fichaDe(fecha)?.turno || {};
const ocupadaPareja = (fecha, min) => { const t = turnoPareja(fecha); return !!t.desde && min >= aMin(t.desde) - 30 && min <= aMin(t.hasta) + 30; };
const ocupadoVos = (fecha, min) => { const w = trabajoYo(fecha); return !!w.desde && !w.home && min >= aMin(w.desde) - traslado() && min <= aMin(w.hasta) + traslado(); };
const ocupadoEn = (q, fecha, min) => (q === 'vos' ? ocupadoVos(fecha, min) : q === 'pareja' ? ocupadaPareja(fecha, min) : false);
function quien(fecha, min) {
  const p = !ocupadaPareja(fecha, min), v = !ocupadoVos(fecha, min);
  const esp = fichaDe(fecha)?.especial;
  if (p && v) return S.cfg.siLosDos === 'vos' ? 'vos' : S.cfg.siLosDos === 'alternar' ? (diaSem(fecha) % 2 ? 'vos' : 'pareja') : 'pareja';
  if (p) return 'pareja';
  if (v) return 'vos';
  return esp ? `esp:${esp}` : 'nadie';
}
const horaComida = (k) => (S.base?.comidas?.find(c => c.id === ID_MOMENTO[k])?.hora) || ({ d: '07:00', a: '13:00', r: '17:00', c: '21:00' }[k]);
function comeAfuera(fecha, k, q) {
  if (liviana(k)) return false;   // el desayuno y la merienda son en casa
  const m = fichaDe(fecha)?.manual?.[`${k}-${q}`];
  if (m) return m === 'afuera';
  const w = q === 'vos' ? trabajoYo(fecha) : turnoPareja(fecha);
  if (!w.desde || w.home) return false;
  const x = aMin(horaComida(k));
  return x >= aMin(w.desde) && x < aMin(w.hasta);
}
const periodoDe = (fecha) => S.periodos.find(p => p.desde <= fecha && fecha <= (p.hasta || p.desde)) || null;

// Un día con todo lo que se ve. `cuida` aparece cualquier día sin jardín (feriado, sin clase, vacaciones, fin de semana)
// si alguien tiene que quedarse con Axel; en los días de jardín, `deja` y `retira`.
function diaDe(fecha) {
  const J = S.cfg.jardin, wd = diaSem(fecha);
  const feriado = S.feriados[fecha] || '';
  const sinClase = S.sinclase.find(x => x.fecha === fecha)?.motivo || '';
  const periodo = periodoDe(fecha);
  const esDiaJardin = J.dias.includes(wd);
  const hayJardin = esDiaJardin && !feriado && !sinClase && !periodo;
  const f = fichaDe(fecha);
  const d = {
    fecha, wd, nombre: DIAS[wd], num: Number(fecha.slice(8)), feriado, sinClase, periodo, esDiaJardin, hayJardin,
    turno: turnoPareja(fecha), yo: trabajoYo(fecha), cargada: !!f && 'turno' in f,
    comidas: Object.fromEntries(MOMENTOS.map(([k]) => [k, { p: f?.comidas?.[k]?.p || '', g: [...(f?.comidas?.[k]?.g || [])], real: f?.comidas?.[k]?.real || null }])),
    afuera: Object.fromEntries(MOMENTOS.map(([k]) => [k, ['vos', 'pareja'].filter(q => comeAfuera(fecha, k, q))])),
    paula: S.paraPaula.filter(t => !t.hecha && (t.fecha === fecha || (!t.fecha && fecha === hoyISO()))),
  };
  if (hayJardin) {
    d.deja = quien(fecha, aMin(J.entrada) - J.viaje);
    d.retira = quien(fecha, aMin(J.salida) - J.viaje);
  } else {
    const libreP = !ocupadaPareja(fecha, aMin(J.entrada)) && !ocupadaPareja(fecha, aMin(J.salida));
    const libreV = !ocupadoVos(fecha, aMin(J.entrada)) && !ocupadoVos(fecha, aMin(J.salida));
    const esp = f?.especial;
    if (periodo?.cuida) d.cuida = periodo.cuida;
    else if (esDiaJardin) d.cuida = libreP ? 'pareja' : libreV ? 'vos' : (esp ? `esp:${esp}` : 'nadie');
    else if (!(libreP && libreV)) d.cuida = libreP ? 'pareja' : libreV ? 'vos' : (esp ? `esp:${esp}` : 'nadie');   // fin de semana: solo si alguno trabaja
  }
  // Lo elegido a mano en el detalle del día manda sobre lo calculado.
  d.auto = { deja: d.deja, retira: d.retira, cuida: d.cuida };
  const asg = f?.asignado || {};
  for (const r of ['deja', 'retira']) if (d[r] && asg[r]) d[r] = asg[r];
  if (!hayJardin && asg.cuida) d.cuida = asg.cuida;
  d.sale = f?.sale || {};
  return d;
}
// ── Para la revisión del viernes (Tareas la arma; Familia calcula y guarda) ──
// Un día como lo ve la revisión: solo datos, sin funciones.
function salidaDia(d) {
  const f = fichaDe(d.fecha);
  const yo = f?.yo?.no ? { modo: 'no' } : d.yo.desde ? { modo: d.yo.home ? 'home' : 'trabaja', desde: d.yo.desde, hasta: d.yo.hasta } : { modo: 'no' };
  return {
    fecha: d.fecha, turno: f && 'turno' in f ? { ...(f.turno || {}) } : null, yo,
    esDiaJardin: d.esDiaJardin, hayJardin: d.hayJardin, feriado: d.feriado, sinClase: d.sinClase, periodo: d.periodo ? (d.periodo.motivo || 'vacaciones') : '',
    porQue: d.hayJardin ? '' : porQue(d), deja: d.deja || '', retira: d.retira || '', cuida: d.cuida || '', auto: { ...d.auto }, asignado: { ...(f?.asignado || {}) },
    comidas: { a: { p: d.comidas.a.p, g: [...d.comidas.a.g] }, c: { p: d.comidas.c.p, g: [...d.comidas.c.g] } },
    afuera: { a: [...d.afuera.a], c: [...d.afuera.c] }, manual: { ...(f?.manual || {}) },
  };
}
// Pasa lo cargado en la revisión para un día a cambios de la ficha (`poner`) y a "sin clase" (`sinClase`).
// x = { turno, yo { modo: trabaja|home|no, desde, hasta }, sinClase, asignado, manual, comidas { a|c: { p, g } } }; lo que no viene no se toca.
function aplicarCambiosDia(fecha, x, poner, sinClase) {
  if (!x) return;
  const f = fichaDe(fecha), cambios = {};
  if (x.turno) cambios.turno = x.turno.desde ? { desde: x.turno.desde, hasta: x.turno.hasta } : {};
  if (x.yo) {
    const w = S.base?.trabajo;
    const deBase = w && w.dias.includes(diaSem(fecha)) && !S.feriados[fecha];
    if (x.yo.modo === 'no') cambios.yo = deBase ? { no: true } : null;
    else {
      const igual = deBase && x.yo.desde === w.desde && x.yo.hasta === w.hasta && x.yo.modo === 'trabaja';
      cambios.yo = igual ? null : { desde: x.yo.desde, hasta: x.yo.hasta, home: x.yo.modo === 'home' };
    }
  }
  if (x.asignado) cambios.asignado = { ...x.asignado };
  if (x.manual) cambios.manual = { ...x.manual };
  if (x.comidas) {
    const cs = structuredClone(f?.comidas || { d: { p: '', g: [] }, a: { p: '', g: [] }, c: { p: '', g: [] } });
    for (const k of ['a', 'c']) if (x.comidas[k]) cs[k] = { ...(cs[k] || {}), p: x.comidas[k].p || '', g: x.comidas[k].p ? [...(x.comidas[k].g || [])] : [] };
    cambios.comidas = cs;
  }
  if (Object.keys(cambios).length) poner(fecha, cambios);
  if (typeof x.sinClase === 'boolean' && x.sinClase !== S.sinclase.some(y => y.fecha === fecha)) sinClase(fecha, x.sinClase);
}
async function marcarSinClase(ctx, fecha, sin) {
  if (sin) { const x = { fecha, motivo: 'Sin clase' }; x.id = await ctx.datos('sinclase').crear(x); S.sinclase.push(x); return; }
  for (const y of S.sinclase.filter(y => y.fecha === fecha)) await ctx.datos('sinclase').actualizar(y.id, { borrado: true });
  S.sinclase = S.sinclase.filter(y => y.fecha !== fecha);
}
const semana = (inicio = S.inicio) => Array.from({ length: 7 }, (_, i) => diaDe(sumar(inicio, i)));

const momentoDe = (rol) => rol === 'deja' ? aMin(S.cfg.jardin.entrada) - S.cfg.jardin.viaje : aMin(S.cfg.jardin.salida) - S.cfg.jardin.viaje;
function horaSugerida(rol, q) {
  const margen = q === 'vos' ? traslado() : 30;
  return rol === 'deja' ? aHora(aMin(S.cfg.jardin.entrada) + margen) : aHora(momentoDe('retira') - margen);
}
const textoSale = (d, rol) => d.sale?.[rol] && (d[rol] === 'vos' || d[rol] === 'pareja') ? `${rol === 'deja' ? 'entra' : 'sale'} ${corta(d.sale[rol])}` : '';
const nombreDe = (x) => x === 'vos' ? 'Vos' : x === 'pareja' ? pareja() : x === 'nadie' ? 'Nadie puede' : String(x || '').slice(4);
const claseDe = (x) => x === 'vos' ? 'a' : x === 'nadie' ? 'r' : String(x).startsWith('esp:') ? 'v' : 'g';
const porQue = (d) => d.feriado ? `feriado: ${d.feriado}` : d.periodo ? (d.periodo.motivo || 'vacaciones') : d.sinClase ? `sin clase: ${d.sinClase}` : d.esDiaJardin ? 'sin jardín' : 'fin de semana';
const textoComida = (c) => c.p ? `${c.p}${c.g.length ? ` con ${c.g.join(' y ')}` : ''}` : '';

// ── Lo que este módulo manda a Tareas: de hoy al viernes; la semana que viene si ya cargaste algo de ella ──
function tareasDeFamilia() {
  const out = [];
  const hoy = hoyISO();
  const A = S.cfg.avisos, J = S.cfg.jardin;
  const conAviso = (fecha, hora, min) => (hora && min ? `${fecha}T${aHora(aMin(hora) - min)}` : '');
  const ini = inicioSemana(), sig = sumar(ini, 7);
  const haySig = S.dias.some(x => x.fecha >= sig && x.fecha <= sumar(sig, 6));
  const dias = [...semana(ini), ...(haySig ? semana(sig) : [])].filter(d => d.fecha >= hoy);
  for (const d of dias) {
    if (S.cfg.mensaje.hora) out.push({ clave: `familia:msj:${d.fecha}`, titulo: `Mandarle el resumen del día a ${pareja()}`, fecha: d.fecha, hora: S.cfg.mensaje.hora, duracion: 5, notas: mensaje(d), enlace: 'familia' });
    if (d.deja === 'vos') { const h = aHora(aMin(J.entrada) - J.viaje); out.push({ clave: `familia:deja:${d.fecha}`, titulo: `Dejar a ${bebe()} en el jardín`, fecha: d.fecha, hora: h, duracion: 30, recordatorio: conAviso(d.fecha, h, A.dejar) }); }
    if (d.retira === 'vos') { const h = aHora(aMin(J.salida) - J.viaje); out.push({ clave: `familia:retira:${d.fecha}`, titulo: `Retirar a ${bebe()} del jardín`, fecha: d.fecha, hora: h, duracion: 30, recordatorio: conAviso(d.fecha, h, A.dejar) }); }
    if (d.deja === 'vos' && d.sale.deja) out.push({ clave: `familia:entra:${d.fecha}`, titulo: `Entrar más tarde al trabajo (${corta(d.sale.deja)}): dejás a ${bebe()}`, fecha: d.fecha, hora: '', duracion: 5 });
    if (d.retira === 'vos' && d.sale.retira) out.push({ clave: `familia:sale:${d.fecha}`, titulo: `Salir antes del trabajo para retirar a ${bebe()}`, fecha: d.fecha, hora: d.sale.retira, duracion: 5, aviso: true, recordatorio: conAviso(d.fecha, d.sale.retira, 15) });
    if (d.cuida === 'vos') out.push({ clave: `familia:cuida:${d.fecha}`, titulo: `Cuidar a ${bebe()} (${porQue(d)})`, fecha: d.fecha, hora: J.entrada, duracion: aMin(J.salida) - aMin(J.entrada), aviso: true, recordatorio: conAviso(d.fecha, J.entrada, A.cuidar) });
    const esp = [d.deja, d.retira, d.cuida].find(x => String(x).startsWith('esp:'));
    if (esp) out.push({ clave: `familia:confirmar:${d.fecha}`, titulo: `Confirmar con ${esp.slice(4)}: ${d.cuida ? 'cuida' : 'retira'} a ${bebe()} el ${DIAS_LARGO[d.wd]}`, fecha: d.fecha > hoy ? (sumar(d.fecha, -1) < hoy ? hoy : sumar(d.fecha, -1)) : hoy, hora: '', duracion: 5 });
    // Comidas: lo que hay que hacer antes del principal y de cada guarnición (si alguien come en casa).
    for (const [k, nombre] of MOMENTOS) {
      const c = d.comidas[k];
      if (!c.p || d.afuera[k].length >= 2) continue;
      for (const n of [c.p, ...c.g]) {
        const r = S.comidas.find(x => x.n === n);
        for (const a of r?.antes || []) {
          const f = sumar(d.fecha, Number(a.dia) || 0);
          if (f < hoy) continue;
          out.push({ clave: `familia:comida:${d.fecha}:${k}:${n}:${a.t}`, titulo: `${a.t} (${nombre.toLowerCase()} del ${DIAS_LARGO[d.wd]})`, fecha: f, hora: a.hora || '', duracion: 15 });
        }
      }
    }
  }
  // Salud de Axel: los controles y vacunas que vienen, el día que tocan.
  for (const x of S.salud.filter(x => como(x.tipo, ['control', 'vacuna', 'turno']) && x.fecha && x.fecha >= hoy)) {
    out.push({ clave: `familia:salud:${x.id}`, titulo: `${bebe()}: ${x.titulo || nombreTipo(x.tipo)}${x.medico ? ` (${x.medico})` : ''}`, fecha: x.fecha, hora: x.hora || '', duracion: 60, notas: x.nota || '' });
  }
  // Cada tarea queda oculta hasta su día (como "Ocultar hasta ese día").
  return out.map(t => ({ ...t, inicio: t.fecha }));
}

// El mensaje del día para Paula (se manda a mano por WhatsApp).
function mensaje(d) {
  const M = S.cfg.mensaje, J = S.cfg.jardin;
  const yo = (x) => (x === 'vos' ? 'yo' : x === 'pareja' ? 'vos' : nombreDe(x));
  const L = [`¡Hola! Resumen de hoy (${DIAS_LARGO[d.wd]} ${d.num}):`];
  if (M.jardin) {
    const ext = (rol) => { if (!textoSale(d, rol)) return ''; const yoMismo = d[rol] === 'vos'; return rol === 'deja' ? ` (${yoMismo ? 'entro' : 'entrás'} ${corta(d.sale.deja)} al trabajo)` : ` (${yoMismo ? 'salgo' : 'salís'} ${corta(d.sale.retira)} del trabajo)`; };
    if (d.hayJardin) L.push(`• Jardín ${corta(J.entrada)} a ${corta(J.salida)}. Lo deja: ${yo(d.deja)}${ext('deja')}. Lo retira: ${yo(d.retira)}${ext('retira')}.`);
    else if (d.cuida) L.push(`• Hoy no hay jardín (${porQue(d)}). A ${bebe()} lo cuida: ${yo(d.cuida)}.`);
  }
  if (M.comida) {
    const plato = (k) => { const a = d.afuera[k], c = d.comidas[k]; if (a.length >= 2) return 'comemos afuera'; const p = (textoComida(c) || 'a definir').toLowerCase(); return a.length ? `${p} (${a[0] === 'vos' ? 'yo como afuera' : 'vos comés afuera'})` : p; };
    const hay = MOMENTOS.filter(([k]) => d.comidas[k].p);
    if (hay.length) L.push(`• ${hay.map(([k, n]) => `${n}: ${plato(k)}`).join('. ')}.`);
  }
  if (M.trabajo && d.yo.desde) L.push(d.yo.home ? `• Hoy hago home office (${corta(d.yo.desde)} a ${corta(d.yo.hasta)}): estoy en casa.` : `• Yo trabajo de ${corta(d.yo.desde)} a ${corta(d.yo.hasta)}.`);
  if (M.tareas !== false) {
    // Sus tareas: las sin fecha siempre, las que tienen fecha u hora solo el día que tocan.
    const suyas = S.paraPaula.filter(t => !t.hecha && (!t.fecha || t.fecha === d.fecha));
    if (suyas.length) L.push(`• Tus tareas: ${suyas.map(t => `${t.titulo}${t.hora && t.fecha === d.fecha ? ` (${horaTxt(t.hora)})` : ''}`).join('; ')}.`);
  }
  if (M.gastos) L.push('• Si gastás algo, pasame cuánto y en qué así lo anoto.');
  return L.join('\n');
}
const linkWhatsApp = (texto, tel = S.cfg.tel) => `https://wa.me/${String(tel || '').replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;

// ── Piezas chicas ──
const fila = (h, { izq = null, tit, sub = '', der = null, alTocar = null, clase = '' }) =>
  h(alTocar ? 'button' : 'div', { class: `fa-fila ${clase}`.trim(), type: alTocar ? 'button' : null, onclick: alTocar },
    izq, h('span', { class: 'fa-tx' }, tit, sub ? h('small', {}, sub) : null), der);
const tag = (h, t, c = 'g') => h('span', { class: `fa-tag ${c}` }, t);
const quienTag = (h, x) => tag(h, nombreDe(x), claseDe(x));
const nota = (h, t) => h('p', { class: 'fa-nota' }, t);
const cargando = (h) => h('div', {}, nota(h, 'Cargando…'));

// El detalle de al costado. `quieto`: se está redibujando lo mismo (no se cierra ni salta el desplazamiento).
function abrirDetalle(ctx, titulo, contenido, { quieto = false } = {}) {
  const { h } = ctx;
  if (!det) det = ctx.molde.detalle({ clave: 'familia', titulo: '', etiqueta: 'Detalle' });
  const y = quieto ? det.cuerpo.scrollTop : 0;
  det.ponerTitulo(titulo);
  det.cuerpo.replaceChildren(h('div', { class: 'fa-det' }, contenido));
  det.abrir(document.querySelector('#pantalla > .mo'));
  det.cuerpo.scrollTop = y;
}

// ─────────────────────────────────────────────────────────────
// Resumen: la semana (sábado a viernes) para mirar; tocar un día abre su detalle.
// ─────────────────────────────────────────────────────────────
function tarjetaDia(ctx, d) {
  const { h } = ctx;
  const hoy = d.fecha === hoyISO();
  const t = d.turno;
  const falta = [d.deja, d.retira, d.cuida].some(x => x === 'nadie');
  const par = (et, cont) => h('div', { class: 'fa-par' }, h('small', {}, et), cont);
  return h('div', { class: `fa-dia${hoy ? ' fa-hoy' : ''}${!d.hayJardin && d.esDiaJardin ? ' fa-sinj' : ''}${falta ? ' fa-falta' : ''}`, role: 'button', tabindex: '0', title: 'Abrir el día', onclick: () => verDia(ctx, d) },
    h('div', { class: 'fa-dia-cab' }, h('b', {}, d.nombre), h('span', {}, String(d.num)), hoy ? tag(h, 'hoy', 'a') : null),
    par(`Trabajo ${pareja()}`, h('span', { class: t.desde ? '' : 'suave' }, t.desde ? `${corta(t.desde)} a ${corta(t.hasta)}` : (d.cargada ? 'No trabaja' : 'Sin cargar'))),
    par('Trabajo Matías', h('span', { class: d.yo.desde ? '' : 'suave' }, d.yo.desde ? `${corta(d.yo.desde)} a ${corta(d.yo.hasta)}` : 'No trabaja', d.yo.home ? h('em', { class: 'fa-home' }, ' · home office') : null)),
    d.hayJardin ? par(`Deja ${bebe()}`, h('span', { class: 'fa-quien' }, quienTag(h, d.deja), textoSale(d, 'deja') ? h('small', {}, textoSale(d, 'deja')) : null)) : null,
    d.hayJardin ? par(`Retira ${bebe()}`, h('span', { class: 'fa-quien' }, quienTag(h, d.retira), textoSale(d, 'retira') ? h('small', {}, textoSale(d, 'retira')) : null)) : null,
    !d.hayJardin && d.cuida ? par(`Cuida a ${bebe()}`, h('span', { class: 'fa-quien' }, quienTag(h, d.cuida), h('small', {}, porQue(d)))) : null,
    !d.hayJardin && !d.cuida && d.esDiaJardin ? par(bebe(), h('span', { class: 'fa-sinj-tx' }, porQue(d))) : null,
    d.paula.length ? h('div', { class: 'fa-dia-paula' }, `${d.paula.length} tarea${d.paula.length > 1 ? 's' : ''} de ${pareja()}`) : null,
    h('div', { class: 'fa-dia-comidas' }, MOMENTOS.map(([k, n]) => par(n, d.afuera[k].length >= 2 ? h('i', { class: 'fa-afuera' }, 'Afuera') : h('span', { class: d.comidas[k].p ? '' : 'suave' }, textoComida(d.comidas[k]) || '—')))));
}

function vistaResumen(ctx) {
  const { h, molde: M } = ctx;
  const sem = semana();
  const esta = S.inicio === inicioSemana();
  const p1 = M.panel({ titulo: esta ? 'Esta semana' : `Semana del ${fechaCorta(S.inicio)}`, sub: `Sábado ${sem[0].num} a viernes ${sem[6].num} · tocá un día para cambiar sus horarios, comidas y quién cuida a ${bebe()}`, ancho: 8, alto: 4,
    extra: h('span', { class: 'fa-ley' }, tag(h, 'Vos', 'a'), tag(h, pareja(), 'g'), tag(h, 'Otra persona', 'v'), tag(h, 'Falta alguien', 'r')),
    cuerpo: h('div', { class: 'fa-semana' }, sem.map(x => tarjetaDia(ctx, x))), claseCuerpo: 'fa-llena' });
  const hoy = diaDe(hoyISO());
  const pHoy = M.panel({ titulo: 'Hoy', ancho: 4, alto: 1, enlace: { texto: 'Mensaje', alTocar: () => verDia(ctx, hoy) },
    cuerpo: [hoy.hayJardin ? fila(h, { tit: `Deja ${nombreDe(hoy.deja)} · retira ${nombreDe(hoy.retira)}`, sub: `Jardín ${corta(S.cfg.jardin.entrada)} a ${corta(S.cfg.jardin.salida)}`, clase: 'chica' })
      : fila(h, { tit: hoy.cuida ? `A ${bebe()} lo cuida ${nombreDe(hoy.cuida)}` : 'Hoy no hay jardín', sub: porQue(hoy), clase: 'chica' }),
    ...MOMENTOS.filter(([k]) => hoy.comidas[k].p).map(([k, n]) => fila(h, { tit: textoComida(hoy.comidas[k]), sub: n, clase: 'chica' }))] });
  const pend = S.paraPaula.filter(t => !t.hecha);
  const pPaula = M.panel({ titulo: `Tareas de ${pareja()}`, sub: `${pend.length} pendiente${pend.length === 1 ? '' : 's'}`, enlace: { texto: 'Ver', href: '#/familia/tareas' }, ancho: 4, alto: 1,
    cuerpo: pend.length ? pend.slice(0, 4).map(t => fila(h, { tit: t.titulo, sub: t.fecha ? fechaCorta(t.fecha) : 'sin fecha', clase: 'chica' })) : [nota(h, 'Ninguna. Se cargan en Tareas con Destinatario o en Familia › Tareas.')] });
  const cGas = cargando(h);
  pedir(ctx, 'gastos-por-persona', { desde: S.inicio, hasta: sumar(S.inicio, 6) }).then(G => cGas.replaceChildren(...totalesGastos(h, G)));
  const pGas = M.panel({ titulo: 'Gastos de la semana', enlace: { texto: 'Ver', href: '#/familia/gastos' }, ancho: 4, alto: 1, cuerpo: cGas });
  const prox = S.salud.filter(x => ['control', 'vacuna', 'turno'].includes(x.tipo) && x.fecha >= hoyISO()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  const per = S.periodos.filter(p => (p.hasta || p.desde) >= hoyISO()).sort((a, b) => a.desde.localeCompare(b.desde))[0];
  const pAxel = M.panel({ titulo: bebe(), enlace: { texto: 'Ver', href: '#/familia/cuidado' }, ancho: 4, alto: 1,
    cuerpo: [prox ? fila(h, { tit: prox.titulo || prox.tipo, sub: `${fechaLarga(prox.fecha)}${prox.hora ? ` · ${corta(prox.hora)}` : ''}`, der: tag(h, prox.tipo), clase: 'chica' }) : null,
      per ? fila(h, { tit: per.motivo || 'Vacaciones', sub: `${rango(per.desde, per.hasta || per.desde)}${per.cuida ? ` · lo cuida ${nombreDe(per.cuida)}` : ''}`, clase: 'chica' }) : null,
      !prox && !per ? nota(h, 'Sin controles ni vacaciones a la vista.') : null].filter(Boolean) });
  return { paneles: [p1, pHoy, pPaula, pGas, pAxel], filas: 4 };
}

// ── El detalle de un día: todo lo de la tarjeta se cambia acá (y no se cierra al cambiar) ──
async function cambioDia(ctx, fecha) { sincronizar(ctx); await repintar(); verDelDetalle(ctx, diaDe(fecha), true); }

function horasDe(ctx, d, quienEs) {
  const { h } = ctx;
  const esYo = quienEs === 'yo';
  const w = esYo ? d.yo : d.turno;
  const guardar = async (nuevo) => { await guardarDia(ctx, d.fecha, esYo ? { yo: nuevo } : { turno: nuevo }); await cambioDia(ctx, d.fecha); };
  const hora = (v, alCambiar) => h('input', { class: 'fa-in fa-in-hora', value: v, inputmode: 'numeric', maxlength: 5,
    onchange: (e) => { if (horaOk(e.target.value)) alCambiar(normHora(e.target.value)); else { e.target.value = v; ctx.aviso('Escribí la hora así: 07:30'); } } });
  const sw = (on, alCambiar, texto) => h('label', { class: 'fa-sw' }, h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), class: `fa-switch${on ? ' on' : ''}`, onclick: alCambiar }), texto);
  const porDefecto = esYo ? { desde: S.base?.trabajo?.desde || '09:00', hasta: S.base?.trabajo?.hasta || '18:00' } : { desde: '07:00', hasta: '15:00' };
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, esYo ? 'Trabajo Matías' : `Trabajo ${pareja()}`),
    h('div', { class: 'fa-turno-ed' },
      w.desde ? h('span', { class: 'fa-horas-ed' }, hora(w.desde, (x) => guardar(esYo ? { desde: x, hasta: w.hasta, home: !!w.home } : { desde: x, hasta: w.hasta })), ' a ',
        hora(w.hasta, (x) => guardar(esYo ? { desde: w.desde, hasta: x, home: !!w.home } : { desde: w.desde, hasta: x }))) : h('span', { class: 'fa-nota' }, 'Ese día no trabaja'),
      sw(!w.desde, () => guardar(w.desde ? (esYo ? { no: true } : {}) : (esYo ? null : { ...porDefecto })), 'No trabaja'),
      esYo && w.desde ? sw(!!w.home, () => guardar({ desde: w.desde, hasta: w.hasta, home: !w.home }), 'Home office') : null));
}

// Quién deja / retira / cuida: Automático, Matías, Paula o una persona de confianza.
// Si el elegido trabaja a esa hora, entra más tarde (deja) o sale antes (retira), con hora editable.
function quienDe(ctx, d, rol) {
  const { h } = ctx;
  const f = fichaDe(d.fecha);
  const manual = f?.asignado?.[rol] || '';
  const titulo = { deja: `Deja a ${bebe()}`, retira: `Retira a ${bebe()}`, cuida: `Quién cuida a ${bebe()} (${porQue(d)})` }[rol];
  const guardar = async (q, hora) => {
    const asignado = { ...(f?.asignado || {}) }, sale = { ...(f?.sale || {}) };
    if (q) asignado[rol] = q; else delete asignado[rol];
    if (hora) sale[rol] = hora; else delete sale[rol];
    await guardarDia(ctx, d.fecha, { asignado, sale });
    await cambioDia(ctx, d.fecha);
  };
  const elegir = (q) => {
    if (rol === 'cuida' || !(q === 'vos' || q === 'pareja')) return guardar(q, '');
    return guardar(q, ocupadoEn(q, d.fecha, momentoDe(rol)) ? horaSugerida(rol, q) : '');
  };
  const auto = d.auto[rol] ? nombreDe(d.auto[rol]) : 'no hace falta';
  const opciones = [['', `Automático (${auto})`], ['vos', 'Matías'], ['pareja', pareja()], ...S.cfg.personas.map(p => [`esp:${p.n}`, `${p.n}${p.parentesco ? ` (${p.parentesco})` : ''}`])];
  const q = d[rol];
  const hora = (v) => h('input', { class: 'fa-in fa-in-hora', value: v, inputmode: 'numeric', maxlength: 5,
    onchange: (e) => { if (horaOk(e.target.value)) guardar(manual || q, normHora(e.target.value)); else { e.target.value = v; ctx.aviso('Escribí la hora así: 16:30'); } } });
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, titulo),
    h('div', { class: 'fa-chips' }, opciones.map(([v, t]) => h('button', { type: 'button', class: `fa-chip${manual === v ? ' on' : ''}`, onclick: () => elegir(v) }, t))),
    q === 'nadie' ? h('p', { class: 'fa-nota fa-rojo' }, `Ninguno de los dos está libre. Elegí quién: un familiar, o si es Matías o ${pareja()}, ${rol === 'deja' ? 'entra más tarde al trabajo' : rol === 'retira' ? 'sale antes del trabajo' : 'se organiza ese día'}.`) : null,
    rol !== 'cuida' && d.sale?.[rol] && (q === 'vos' || q === 'pareja') ? h('div', { class: 'fa-turno-ed' }, h('span', {}, `${q === 'vos' ? 'Matías' : pareja()} ${rol === 'deja' ? 'entra al trabajo a las' : 'sale del trabajo a las'}`), hora(d.sale[rol]),
      h('button', { type: 'button', class: 'fa-quitar', title: 'No hace falta', onclick: () => guardar(manual || q, '') }, '×')) : null,
    q && String(q).startsWith('esp:') ? nota(h, `Se te crea la tarea "Confirmar con ${String(q).slice(4)}".`) : null);
}

// Una comida del día: plato principal + guarniciones, y quién come en casa.
function comidaDe(ctx, d, k, n) {
  const { h } = ctx;
  const c = d.comidas[k];
  // Lo que registraste que comiste (`real`) se conserva al cambiar lo planeado.
  const guardar = async (nuevo) => { const cs = fichaDe(d.fecha)?.comidas || {}; await guardarDia(ctx, d.fecha, { comidas: { ...cs, [k]: { ...(cs[k] || {}), ...nuevo } } }); await cambioDia(ctx, d.fecha); };
  const principales = platos(liviana(k) ? 'desayuno' : 'principal', k);
  const guarn = platos('guarnicion');
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, n),
    h('select', { class: 'fa-in', 'aria-label': `${n}: plato`, onchange: (e) => guardar({ p: e.target.value, g: e.target.value ? c.g : [] }) },
      h('option', { value: '' }, '— Sin elegir —'),
      ...opcionesPorCategoria(h, principales, liviana(k) ? 'desayuno' : 'principal', c.p)),
    !liviana(k) && c.p && guarn.length ? h('div', { class: 'fa-chips fa-guarn' }, h('small', {}, 'Con:'), guarn.map(r => h('button', { type: 'button', class: `fa-chip${c.g.includes(r.n) ? ' on' : ''}`,
      onclick: () => guardar({ p: c.p, g: c.g.includes(r.n) ? c.g.filter(x => x !== r.n) : [...c.g, r.n] }) }, r.n))) : null,
    liviana(k) ? null : h('div', { class: 'fa-casa' }, [['vos', 'Matías'], ['pareja', pareja()]].map(([q, nm]) => {
      const afuera = comeAfuera(d.fecha, k, q);
      return h('div', { class: 'fa-fila chica' }, h('span', { class: 'fa-tx' }, nm),
        h('span', { class: 'seg-vis fa-seg' }, [['casa', 'Casa'], ['afuera', 'Afuera']].map(([v, t]) => h('button', { type: 'button', class: (v === 'afuera') === afuera ? 'activo' : '',
          onclick: async () => { await guardarDia(ctx, d.fecha, { manual: { ...(fichaDe(d.fecha)?.manual || {}), [`${k}-${q}`]: v } }); await cambioDia(ctx, d.fecha); } }, t))));
    })),
    d.afuera[k].length >= 2 ? nota(h, 'Nadie come en casa: no se prepara nada.') : null);
}

// ¿Hay jardín ese día? (los feriados vienen solos; un día sin clase se marca acá; las vacaciones, en Axel › Períodos).
function jardinDe(ctx, d) {
  const { h } = ctx;
  if (!d.esDiaJardin) return null;
  if (d.feriado) return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, 'Jardín'), nota(h, `Feriado: ${d.feriado}. No hay jardín.`));
  if (d.periodo) return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, 'Jardín'), nota(h, `${d.periodo.motivo || 'Vacaciones'} (${rango(d.periodo.desde, d.periodo.hasta || d.periodo.desde)}). Se cambia en Cuidado › Períodos.`));
  const sc = S.sinclase.find(x => x.fecha === d.fecha);
  const cambiar = async () => {
    if (sc) await ctx.datos('sinclase').actualizar(sc.id, { borrado: true });
    else await ctx.datos('sinclase').crear({ fecha: d.fecha, motivo: 'Sin clase' });
    await cargar(ctx); await cambioDia(ctx, d.fecha);
  };
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, 'Jardín'),
    h('label', { class: 'fa-sw' }, h('button', { type: 'button', role: 'switch', 'aria-checked': String(!!sc), class: `fa-switch${sc ? ' on' : ''}`, onclick: cambiar }), sc && sc.motivo !== 'Sin clase' ? `No hay clase (${sc.motivo})` : 'No hay clase ese día'));
}

function verDia(ctx, d, quieto = false) {
  verDelDetalle = verDia;
  const { h } = ctx;
  const msj = mensaje(d);
  const suyas = S.paraPaula.filter(t => !t.hecha && t.fecha === d.fecha);
  abrirDetalle(ctx, `${DIAS_LARGO[d.wd][0].toUpperCase()}${DIAS_LARGO[d.wd].slice(1)} ${d.num}`, [
    horasDe(ctx, d, 'pareja'),
    horasDe(ctx, d, 'yo'),
    jardinDe(ctx, d),
    d.hayJardin ? quienDe(ctx, d, 'deja') : null,
    d.hayJardin ? quienDe(ctx, d, 'retira') : null,
    d.hayJardin ? null : quienDe(ctx, d, 'cuida'),
    ...MOMENTOS.map(([k, n]) => comidaDe(ctx, d, k, n)),
    suyas.length ? h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, `Tareas de ${pareja()} este día`), ...suyas.map(t => fila(h, { tit: t.titulo, sub: t.hora ? corta(t.hora) : '', clase: 'chica' }))) : null,
    h('h4', { class: 'fa-h4' }, `Mensaje para ${pareja()}`),
    h('div', { class: 'fa-wa' }, msj),
    h('a', { class: 'fa-boton-wa', href: linkWhatsApp(msj), target: '_blank', rel: 'noopener' }, ctx.icono('mensaje'), 'Abrir WhatsApp con el mensaje'),
    nota(h, S.cfg.tel ? `Se abre el chat con ${pareja()}: lo mandás vos.` : `Cargá el WhatsApp de ${pareja()} en Configuración › Familia para que se abra su chat directo.`),
  ].filter(Boolean), { quieto });
}

// Una celda de comida: lo planeado y, si ya lo registraste, lo que comiste (✓ si fue lo mismo; si no, lo planeado tachado).
function celdaPlato(h, c) {
  const r = c.real;
  const igual = r && r.p === c.p;   // mismo plato principal: no se tacha (las guarniciones pueden cambiar)
  const plato = (x, clase = '') => [h('b', { class: clase }, `${S.comidas.find(y => y.n === x.p)?.comodin ? '★ ' : ''}${x.p || '—'}`), x.g?.length ? h('small', { class: clase }, `con ${x.g.join(', ')}`) : null];
  if (!r) return plato(c);
  if (!r.p) return [h('b', {}, `☕ ${r.bebida || '—'}`), h('small', { class: 'fa-real' }, `✓ ${[c.p ? `en vez de ${c.p}` : '', { bien: 'cayó bien', medio: 'más o menos', mal: 'cayó mal' }[r.cayo]].filter(Boolean).join(' · ') || 'registrado'}`)];
  return [...(igual || !c.p ? [] : plato(c, 'fa-tachado')), ...plato(r), h('small', { class: 'fa-real' }, `✓ ${[c.p ? '' : 'sin planificar', r.bebida, { bien: 'cayó bien', medio: 'más o menos', mal: 'cayó mal' }[r.cayo]].filter(Boolean).join(' · ') || 'registrado'}`)];
}

// ─────────────────────────────────────────────────────────────
// Registro de una comida (0.62): se abre al tildar en Tareas el bloque de Desayuno, Almuerzo, Merienda o Cena.
// Muestra lo planeado (se guarda así o se toca para cambiarlo), la bebida, cómo te cayó y un comentario. Solo lo tuyo.
// ─────────────────────────────────────────────────────────────
// Las bebidas del listado, las que más usás primero.
function bebidasOrdenadas() {
  const usos = {};
  for (const f of S.dias) for (const c of Object.values(f.comidas || {})) if (c?.real?.bebida) usos[c.real.bebida] = (usos[c.real.bebida] || 0) + 1;
  return platos('bebida').map(r => r.n).sort((a, b) => (usos[b] || 0) - (usos[a] || 0));
}
// Un campo que autocompleta con los platos de un tipo (se puede escribir cualquier cosa).
let nDatalist = 0;
function campoPlato(h, tipo, valor, alCambiar, ph, k = '') {
  const id = `fa-dl-${++nDatalist}`;
  return h('span', { class: 'fa-autoc' },
    h('input', { class: 'fa-in', list: id, value: valor || '', placeholder: ph, autocomplete: 'off', oninput: (e) => alCambiar(e.target.value.trim()) }),
    h('datalist', { id }, platos(tipo, k).map(r => h('option', { value: r.n }, r.cat || ''))));
}
function registrarComida(ctx, fecha, k) {
  const { h } = ctx;
  const d = diaDe(fecha), c = d.comidas[k], nombre = MOMENTOS.find(x => x[0] === k)[1];
  const tipo = liviana(k) ? 'desayuno' : 'principal';
  const v = { p: c.real?.p ?? c.p, g: [...(c.real?.g ?? c.g)], bebida: c.real?.bebida || '', cayo: c.real?.cayo || '', nota: c.real?.nota || '' };
  let editando = !v.p && !liviana(k);   // sin nada planeado arranca escribiendo (en desayuno y merienda el plato es opcional)
  const velo = h('div', { class: 'fa-velo', role: 'dialog', 'aria-modal': 'true' });
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  const pintar = () => {
    const lista = editando
      ? [h('label', { class: 'fa-campo' }, h('small', {}, liviana(k) ? nombre : 'Plato principal'), campoPlato(h, tipo, v.p, (x) => { v.p = x; }, 'Escribí y elegí, o uno nuevo', k)),
        ...(liviana(k) ? [] : [h('small', { class: 'fa-et' }, 'Guarniciones'),
          ...v.g.map((g, i) => h('div', { class: 'fa-catfila' }, campoPlato(h, 'guarnicion', g, (x) => { v.g[i] = x; }, 'Guarnición'),
            h('button', { type: 'button', class: 'fa-quitar', 'aria-label': 'Sacar', onclick: () => { v.g.splice(i, 1); pintar(); } }, '×'))),
          h('button', { type: 'button', class: 'fa-mas', onclick: () => { v.g.push(''); pintar(); velo.querySelectorAll('.fa-catfila input').forEach((x, i, l) => { if (i === l.length - 1) x.focus(); }); } }, '+ Guarnición')]),
        h('button', { type: 'button', class: 'fa-mas', onclick: () => { v.g = v.g.filter(Boolean); editando = false; pintar(); } }, 'Listo')]
      : [h('button', { type: 'button', class: 'fa-reg-plato', title: 'Tocá para cambiarlo', onclick: () => { editando = true; pintar(); } },
          h('b', {}, v.p || 'Solo la bebida'), ...v.g.filter(Boolean).map(x => h('span', {}, `+ ${x}`)),
          h('small', {}, !v.p ? 'Tocá si además comiste algo' : !c.p ? 'No estaba planificado · tocá para modificar' : v.p === c.p && v.g.join() === c.g.join() ? 'Lo planeado · tocá si comiste otra cosa' : 'Cambiado · tocá para modificar'))];
    const top = bebidasOrdenadas().slice(0, 8);
    velo.replaceChildren(h('div', { class: 'fa-reg' },
      h('div', { class: 'fa-reg-cab' }, h('div', {}, h('h2', {}, '¿Qué comiste?'), h('small', {}, `${nombre} del ${DIAS_LARGO[d.wd]} ${d.num}${c.p ? '' : ' · no estaba planificado'}`)), h('button', { type: 'button', class: 'fa-reg-x', 'aria-label': 'Cerrar', onclick: cerrar }, '×')),
      h('div', { class: 'fa-reg-cuerpo' },
        ...lista,
        h('h4', { class: 'fa-h4' }, 'Bebida'),
        h('div', { class: 'fa-chips' }, top.map(b => h('button', { type: 'button', class: `fa-chip${v.bebida === b ? ' on' : ''}`, onclick: () => { v.bebida = v.bebida === b ? '' : b; pintar(); } }, b))),
        campoPlato(h, 'bebida', top.includes(v.bebida) ? '' : v.bebida, (x) => { v.bebida = x; }, 'Otra: escribí y elegí, o una nueva'),
        h('h4', { class: 'fa-h4' }, '¿Cómo te cayó?'),
        h('span', { class: 'seg-vis fa-seg fa-cayo' }, [['bien', 'Bien'], ['medio', 'Más o menos'], ['mal', 'Mal']].map(([x, t]) => h('button', { type: 'button', class: v.cayo === x ? 'activo' : '', onclick: () => { v.cayo = v.cayo === x ? '' : x; pintar(); } }, t))),
        h('textarea', { class: 'fa-in', rows: 2, placeholder: 'Comentario (opcional): me cayó pesado, acidez…', oninput: (e) => { v.nota = e.target.value; } }, v.nota)),
      h('div', { class: 'fa-reg-pie' },
        h('button', { type: 'button', class: 'boton', onclick: cerrar }, 'Ahora no'),
        h('button', { type: 'button', class: 'boton primario', onclick: async () => {
          v.g = v.g.map(x => x.trim()).filter(Boolean);
          // Si escribiste una bebida como plato (ej. "Café" en el desayuno), va como bebida.
          if (v.p && !v.bebida && platos('bebida').some(r => r.n.toLowerCase() === v.p.toLowerCase())) { v.bebida = platos('bebida').find(r => r.n.toLowerCase() === v.p.toLowerCase()).n; v.p = ''; }
          if (!v.p && !(liviana(k) && v.bebida)) { ctx.aviso(liviana(k) ? 'Elegí la bebida o escribí qué comiste' : 'Escribí qué comiste'); editando = !liviana(k); pintar(); return; }
          // Lo que no está en el listado: se pregunta si se suma (plato, cada guarnición y la bebida).
          for (const [n, t, et] of [...(v.p ? [[v.p, tipo, liviana(k) ? 'desayunos y meriendas' : 'platos principales']] : []), ...v.g.map(g => [g, 'guarnicion', 'guarniciones']), ...(v.bebida ? [[v.bebida, 'bebida', 'bebidas']] : [])]) {
            if (S.comidas.some(r => r.tipo === t && r.n.toLowerCase() === n.toLowerCase())) continue;
            if (await ctx.confirmar(`"${n}" no está en tus ${et}. ¿Lo sumo al listado?`, { si: 'Sumar', no: 'No, solo esta vez' })) {
              const x = { n, tipo: t, cat: '', momento: 'a', comodin: false, antes: [] }; x.id = await ctx.datos('comidas').crear(x); S.comidas.push(x);
            }
          }
          const cs = fichaDe(fecha)?.comidas || {};
          await guardarDia(ctx, fecha, { comidas: { ...cs, [k]: { ...(cs[k] || { p: '', g: [] }), real: { p: v.p, g: v.g, bebida: v.bebida, cayo: v.cayo, nota: v.nota.trim(), sinPlan: !c.p, cuando: Date.now() } } } });
          cerrar(); ctx.aviso(`${nombre} registrado`); repintar();
        } }, 'Guardar'))));
  };
  addEventListener('keydown', tecla);
  document.body.append(velo);
  pintar();
}

// ─────────────────────────────────────────────────────────────
// Comidas: la semana (desayuno, almuerzo y cena) y los platos (principales, guarniciones, desayunos).
// ─────────────────────────────────────────────────────────────
// Las opciones de un selector de platos, agrupadas por categoría (los comodines primero).
function opcionesPorCategoria(h, lista, tipo, elegido) {
  const cats = S.cfg.categorias[tipo] || [];
  const grupo = (titulo, l) => (l.length ? h('optgroup', { label: titulo }, l.map(r => h('option', { value: r.n, selected: r.n === elegido }, `${r.comodin ? '★ ' : ''}${r.n}`))) : null);
  return [grupo('★ Comodines', lista.filter(r => r.comodin)), ...cats.map(c => grupo(c, lista.filter(r => !r.comodin && r.cat === c))),
    grupo('Sin categoría', lista.filter(r => !r.comodin && !cats.includes(r.cat)))].filter(Boolean);
}
let catPlatos = '';   // categoría elegida para filtrar el listado de Platos
const platos = (tipo, k = '') => S.comidas.filter(r => r.tipo === tipo && (tipo !== 'principal' || !k || r.momento === 'a' || r.momento === (k === 'c' ? 'n' : 'm')))
  .sort((a, b) => a.n.localeCompare(b.n));
let tipoPlatos = 'principal';
function vistaComidas(ctx) {
  const { h, molde: M } = ctx;
  const sem = semana();
  const repetir = async () => {
    const ant = semana(sumar(S.inicio, -7));
    if (!ant.some(d => MOMENTOS.some(([k]) => d.comidas[k].p))) { ctx.aviso('La semana pasada no tiene comidas cargadas'); return; }
    for (let i = 0; i < 7; i++) await guardarDia(ctx, sumar(S.inicio, i), { comidas: structuredClone(ant[i].comidas) });
    sincronizar(ctx); repintar(); ctx.aviso('Mismas comidas que la semana pasada');
  };
  const celda = (d, k, n) => h('button', { type: 'button', class: `fa-celda${d.fecha === hoyISO() ? ' hoy' : ''}`, title: `${n} del ${DIAS_LARGO[d.wd]}`, onclick: () => verDia(ctx, d) },
    d.afuera[k].length >= 2 && !d.comidas[k].real ? h('i', { class: 'fa-afuera' }, 'Afuera') : d.comidas[k].p || d.comidas[k].real ? celdaPlato(h, d.comidas[k]) : h('span', { class: 'suave' }, '+'));
  const grilla = h('div', { class: 'fa-grilla' },
    h('span'), ...sem.map(d => h('span', { class: `fa-gcab${d.fecha === hoyISO() ? ' hoy' : ''}` }, d.nombre, h('b', {}, String(d.num)))),
    ...MOMENTOS.flatMap(([k, n]) => [h('span', { class: 'fa-gfila' }, n), ...sem.map(d => celda(d, k, n))]));
  const p1 = M.panel({ titulo: 'Comidas de la semana', sub: 'Tocá una para elegir el plato, las guarniciones y quién come en casa', ancho: 8, alto: 4,
    arriba: h('div', { class: 'fa-chips' }, h('button', { type: 'button', class: 'fa-chip', onclick: repetir }, '↻ Repetir las de la semana pasada')), cuerpo: grilla, claseCuerpo: 'fa-llena' });
  const TIPOS = [['principal', 'Principales'], ['guarnicion', 'Guarniciones'], ['desayuno', 'Desayunos y meriendas'], ['bebida', 'Bebidas']];
  const cats = S.cfg.categorias[tipoPlatos] || [];
  if (catPlatos && !cats.includes(catPlatos) && catPlatos !== '_sin') catPlatos = '';
  const lista = platos(tipoPlatos).filter(r => !catPlatos || (catPlatos === '_sin' ? !cats.includes(r.cat) : r.cat === catPlatos));
  const agrupar = (l) => (catPlatos ? [[null, l]] : [['★ Comodines', l.filter(r => r.comodin)], ...cats.map(c => [c, l.filter(r => !r.comodin && r.cat === c)]),
    ['Sin categoría', l.filter(r => !r.comodin && !cats.includes(r.cat))]].filter(([, x]) => x.length));
  const conCat = (c) => platos(tipoPlatos).filter(r => (c === '_sin' ? !cats.includes(r.cat) : r.cat === c)).length;
  const filtroCat = h('div', { class: 'fa-chips fa-cats' }, [['', 'Todas'], ...cats.filter(c => conCat(c) || catPlatos === c).map(c => [c, c]), ...(conCat('_sin') ? [['_sin', 'Sin categoría']] : [])]
    .map(([v, t]) => h('button', { type: 'button', class: `fa-chip${catPlatos === v ? ' on' : ''}`, onclick: () => { catPlatos = v; repintar(); } }, v ? `${t} ${conCat(v)}` : t)));
  const MOM = { m: 'almuerzo', n: 'cena', a: 'almuerzo o cena' };
  const p2 = M.panel({ titulo: 'Platos', sub: 'Tocá uno para editarlo', enlace: { texto: 'Nuevo', alTocar: () => editarComida(ctx, null) }, ancho: 4, alto: 4,
    arriba: h('div', { class: 'fa-chips' }, h('span', { class: 'seg-vis fa-seg' }, TIPOS.map(([v, t]) => h('button', { type: 'button', class: tipoPlatos === v ? 'activo' : '', onclick: () => { tipoPlatos = v; catPlatos = ''; repintar(); } }, t))), filtroCat,
      tipoPlatos === 'principal' && !S.comidas.some(r => r.comodin) ? h('button', { type: 'button', class: 'fa-chip', onclick: async () => { for (const n of COMODINES) await ctx.datos('comidas').crear({ n, tipo: 'principal', momento: 'a', comodin: true, antes: [] }); await recargar(ctx); } }, '+ Comodines sugeridos') : null),
    // Con "Todas": agrupado por categoría (con su título); con una elegida: solo esa.
    cuerpo: lista.length ? agrupar(lista).flatMap(([cat, l]) => [cat !== null ? h('h4', { class: 'fa-h4' }, cat) : null, ...l.map(r => fila(h, { tit: r.n, sub: r.antes?.length ? r.antes.map(a => `${a.t} (${Number(a.dia) ? 'el día anterior' : 'el mismo día'}${a.hora ? `, ${a.hora}` : ''})`).join(' · ') : 'Nada para hacer antes',
      der: r.comodin ? tag(h, '★ comodín', 'a') : r.cat ? tag(h, r.cat) : r.tipo === 'principal' ? tag(h, MOM[r.momento] || '') : null, alTocar: () => editarComida(ctx, r), clase: 'chica' }))]).filter(Boolean)
      : [nota(h, `Cargá tus ${TIPOS.find(x => x[0] === tipoPlatos)[1].toLowerCase()} con "Nuevo".`)] });
  return { paneles: [p1, p2], filas: 4 };
}

function editarComida(ctx, r) {
  const { h } = ctx;
  const x = r ? structuredClone(r) : { n: '', tipo: tipoPlatos, cat: catPlatos && catPlatos !== '_sin' ? catPlatos : '', momento: 'a', comodin: false, antes: [] };
  const pintar = () => {
    abrirDetalle(ctx, r ? 'Editar plato' : 'Nuevo plato', [
      h('label', { class: 'fa-campo' }, h('small', {}, 'Nombre'), h('input', { class: 'fa-in', value: x.n, placeholder: x.tipo === 'guarnicion' ? 'Ej.: puré' : x.tipo === 'desayuno' ? 'Ej.: tostadas con queso' : 'Ej.: milanesas', oninput: (e) => { x.n = e.target.value; } })),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Tipo'), h('span', { class: 'seg-vis fa-seg' }, [['principal', 'Principal'], ['guarnicion', 'Guarnición'], ['desayuno', 'Desayuno o merienda'], ['bebida', 'Bebida']].map(([v, t]) => h('button', { type: 'button', class: x.tipo === v ? 'activo' : '', onclick: () => { x.tipo = v; pintar(); } }, t)))),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Categoría'), ctx.conNuevo(h('select', { class: 'fa-in', onchange: (e) => { x.cat = e.target.value; } },
        h('option', { value: '' }, 'Sin categoría'), (S.cfg.categorias[x.tipo] || []).map(c => h('option', { value: c, selected: x.cat === c }, c))),
      // Categoría nueva sin salir del plato: se suma a la lista de Configuración › Familia.
      { texto: '+ Nueva categoría…', titulo: 'Nombre de la categoría nueva', placeholder: 'Ej.: pastas', crear: async (n) => {
        const lista = S.cfg.categorias[x.tipo] || [];
        if (!lista.includes(n)) await guardarConfig(ctx, { categorias: { ...S.cfg.categorias, [x.tipo]: [...lista, n] } });
        return n;
      } })),
      x.tipo === 'principal' ? h('label', { class: 'fa-campo' }, h('small', {}, 'Para'), h('span', { class: 'seg-vis fa-seg' }, [['m', 'Almuerzo'], ['n', 'Cena'], ['a', 'Cualquiera']].map(([v, t]) => h('button', { type: 'button', class: x.momento === v ? 'activo' : '', onclick: () => { x.momento = v; pintar(); } }, t)))) : null,
      x.tipo === 'principal' ? h('label', { class: 'fa-check' }, h('input', { type: 'checkbox', checked: !!x.comodin, onchange: (e) => { x.comodin = e.target.checked; } }), 'Comodín: fácil y rápido para días complicados') : null,
      x.tipo === 'bebida' ? null : h('h4', { class: 'fa-h4' }, 'Lo que hay que hacer antes'),
      ...x.antes.map((a, i) => h('div', { class: 'fa-antes' },
        h('input', { class: 'fa-in', value: a.t, placeholder: 'Ej.: descongelar', oninput: (e) => { a.t = e.target.value; } }),
        h('select', { class: 'fa-in', onchange: (e) => { a.dia = Number(e.target.value); } }, h('option', { value: -1, selected: Number(a.dia) === -1 }, 'el día anterior'), h('option', { value: 0, selected: !Number(a.dia) }, 'el mismo día')),
        h('input', { class: 'fa-in fa-in-hora', value: a.hora || '', placeholder: 'hora', onchange: (e) => { a.hora = horaOk(e.target.value) ? normHora(e.target.value) : ''; } }),
        h('button', { type: 'button', class: 'fa-quitar', 'aria-label': 'Quitar', onclick: () => { x.antes.splice(i, 1); pintar(); } }, '×'))),
      x.tipo === 'bebida' ? null : h('button', { type: 'button', class: 'fa-mas', onclick: () => { x.antes.push({ t: '', dia: -1, hora: '21:30' }); pintar(); } }, '+ Algo para hacer antes'),
      h('div', { class: 'fa-botones' },
        r ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { if (!await ctx.confirmar(`¿Borrar "${r.n}"?`, { si: 'Borrar', peligro: true })) return; await ctx.datos('comidas').actualizar(r.id, { borrado: true }); det?.cerrar(); await recargar(ctx); } }, 'Borrar') : h('span'),
        h('button', { type: 'button', class: 'boton primario', onclick: async () => {
          if (!x.n.trim()) { ctx.aviso('Poné el nombre'); return; }
          const datos = { n: x.n.trim(), tipo: x.tipo, cat: (S.cfg.categorias[x.tipo] || []).includes(x.cat) ? x.cat : '', momento: x.tipo === 'principal' ? x.momento : 'a', comodin: x.tipo === 'principal' && !!x.comodin,
            antes: x.antes.filter(a => a.t.trim()).map(a => ({ t: a.t.trim(), dia: Number(a.dia) || 0, hora: a.hora || '' })) };
          if (r) {
            await ctx.datos('comidas').actualizar(r.id, datos);
            // Si cambió el nombre, los días que lo tenían siguen apuntando al mismo plato.
            if (r.n !== datos.n) for (const f of S.dias) {
              const cs = f.comidas || {}; let cambio = false; const nuevo = {};
              for (const [k, c] of Object.entries(cs)) { nuevo[k] = { p: c.p === r.n ? (cambio = true, datos.n) : c.p, g: (c.g || []).map(g => (g === r.n ? (cambio = true, datos.n) : g)) }; }
              if (cambio) await guardarDia(ctx, f.fecha, { comidas: nuevo });
            }
          } else await ctx.datos('comidas').crear(datos);
          det?.cerrar(); await recargar(ctx); sincronizar(ctx);
        } }, 'Guardar')),
    ].filter(Boolean));
  };
  pintar();
}

// ─────────────────────────────────────────────────────────────
// Cuidado (Axel): la semana con cómo es cada día (se cambia ahí), el jardín, los períodos,
// los días sin jardín y las personas de confianza.
// ─────────────────────────────────────────────────────────────
function tarjetaCuidado(ctx, d) {
  const { h } = ctx;
  const J = S.cfg.jardin;
  const hoy = d.fecha === hoyISO();
  const linea = (et, q, hora, extra = '') => h('div', { class: 'fa-par' }, h('small', {}, `${et}${hora ? ` · ${corta(hora)}` : ''}`), h('span', { class: 'fa-quien' }, quienTag(h, q), extra ? h('small', {}, extra) : null));
  const falta = [d.deja, d.retira, d.cuida].some(x => x === 'nadie');
  return h('div', { class: `fa-dia${hoy ? ' fa-hoy' : ''}${falta ? ' fa-falta' : ''}${!d.hayJardin && d.esDiaJardin ? ' fa-sinj' : ''}`, role: 'button', tabindex: '0', title: 'Cambiar el cuidado de este día', onclick: () => verCuidado(ctx, d) },
    h('div', { class: 'fa-dia-cab' }, h('b', {}, d.nombre), h('span', {}, String(d.num)), hoy ? tag(h, 'hoy', 'a') : null),
    d.hayJardin ? h('div', { class: 'fa-par' }, h('small', {}, 'Jardín'), h('span', {}, `${corta(J.entrada)} a ${corta(J.salida)}`)) : h('div', { class: 'fa-par' }, h('small', {}, 'Sin jardín'), h('span', { class: 'fa-sinj-tx' }, porQue(d))),
    d.hayJardin ? linea('Lo deja', d.deja, aHora(aMin(J.entrada) - J.viaje), textoSale(d, 'deja')) : null,
    d.hayJardin ? linea('Lo retira', d.retira, aHora(aMin(J.salida) - J.viaje), textoSale(d, 'retira')) : null,
    !d.hayJardin && d.cuida ? linea('Lo cuida', d.cuida, d.esDiaJardin || d.periodo ? J.entrada : '') : null,
    !d.hayJardin && !d.cuida ? h('div', { class: 'fa-par' }, h('small', {}, 'Lo cuidan'), h('span', { class: 'suave' }, 'Están los dos')) : null,
    h('div', { class: 'fa-dia-comidas' },
      h('div', { class: 'fa-par' }, h('small', {}, `Trabajo ${pareja()}`), h('span', { class: d.turno.desde ? '' : 'suave' }, d.turno.desde ? `${corta(d.turno.desde)} a ${corta(d.turno.hasta)}` : (d.cargada ? 'No trabaja' : 'Sin cargar'))),
      h('div', { class: 'fa-par' }, h('small', {}, 'Trabajo Matías'), h('span', { class: d.yo.desde ? '' : 'suave' }, d.yo.desde ? `${corta(d.yo.desde)} a ${corta(d.yo.hasta)}${d.yo.home ? ' · casa' : ''}` : 'No trabaja'))));
}
// El detalle de cuidado de un día: solo lo que define quién está con Axel.
function verCuidado(ctx, d, quieto = false) {
  verDelDetalle = verCuidado;
  abrirDetalle(ctx, `Cuidado · ${DIAS_LARGO[d.wd]} ${d.num}`, [
    jardinDe(ctx, d),
    d.hayJardin ? quienDe(ctx, d, 'deja') : null,
    d.hayJardin ? quienDe(ctx, d, 'retira') : null,
    d.hayJardin ? null : quienDe(ctx, d, 'cuida'),
    horasDe(ctx, d, 'pareja'),
    horasDe(ctx, d, 'yo'),
    nota(ctx.h, 'Quién lo deja o retira sale de los horarios de trabajo; si elegís a alguien a mano, manda eso.'),
  ].filter(Boolean), { quieto });
}
let verDelDetalle = verDia;   // qué detalle se redibuja al cambiar algo (el del día o el de cuidado)

function vistaCuidado(ctx) {
  const { h, molde: M } = ctx;
  const J = S.cfg.jardin, C = S.cfg;
  const hoy = hoyISO();
  const sem = semana();
  const pSem = M.panel({ titulo: S.inicio === inicioSemana() ? 'Esta semana' : `Semana del ${fechaCorta(S.inicio)}`, sub: `Cómo es cada día con ${bebe()} · tocá uno para cambiarlo`, ancho: 12, alto: 2,
    extra: h('span', { class: 'fa-ley' }, tag(h, 'Vos', 'a'), tag(h, pareja(), 'g'), tag(h, 'Otra persona', 'v'), tag(h, 'Falta alguien', 'r')),
    cuerpo: h('div', { class: 'fa-semana' }, sem.map(x => tarjetaCuidado(ctx, x))), claseCuerpo: 'fa-llena' });
  const guardar = async (cambios) => { await guardarConfig(ctx, cambios); sincronizar(ctx); repintar(); };
  const hora = (v, alCambiar) => h('input', { class: 'fa-in fa-in-hora', value: v, inputmode: 'numeric', maxlength: 5, onchange: (e) => { if (horaOk(e.target.value)) alCambiar(normHora(e.target.value)); else { e.target.value = v; ctx.aviso('Escribí la hora así: 07:30'); } } });
  const pJardin = M.panel({ titulo: 'Jardín', ancho: 3, alto: 2, cuerpo: [
    h('div', { class: 'fa-chips' }, DIAS.map((x, i) => h('button', { type: 'button', class: `fa-chip${J.dias.includes(i) ? ' on' : ''}`, onclick: () => guardar({ jardin: { ...J, dias: J.dias.includes(i) ? J.dias.filter(z => z !== i) : [...J.dias, i].sort() } }) }, x))),
    h('div', { class: 'fa-fila chica' }, h('span', { class: 'fa-tx' }, 'Entrada'), hora(J.entrada, (v) => guardar({ jardin: { ...J, entrada: v } }))),
    h('div', { class: 'fa-fila chica' }, h('span', { class: 'fa-tx' }, 'Salida'), hora(J.salida, (v) => guardar({ jardin: { ...J, salida: v } }))),
    h('div', { class: 'fa-fila chica' }, h('span', { class: 'fa-tx' }, 'Viaje (min)'), h('input', { class: 'fa-in fa-in-hora', value: String(J.viaje), inputmode: 'numeric', onchange: (e) => guardar({ jardin: { ...J, viaje: Math.max(0, Number(e.target.value) || 0) } }) })),
    h('label', { class: 'fa-campo' }, h('small', {}, 'Si los dos pueden, lo hace…'), h('span', { class: 'seg-vis fa-seg' }, [['pareja', pareja()], ['vos', 'Vos'], ['alternar', 'Alternan']].map(([v, t]) =>
      h('button', { type: 'button', class: C.siLosDos === v ? 'activo' : '', onclick: () => guardar({ siLosDos: v }) }, t))))] });
  const pPer = M.panel({ titulo: 'Períodos', sub: 'Vacaciones, licencias…', enlace: { texto: '+ Período', alTocar: () => editarPeriodo(ctx, null) }, ancho: 3, alto: 2,
    cuerpo: (() => { const l = S.periodos.filter(p => (p.hasta || p.desde) >= sumar(hoy, -30)).sort((a, b) => a.desde.localeCompare(b.desde));
      return l.length ? l.map(p => fila(h, { tit: p.motivo || 'Vacaciones', sub: `${rango(p.desde, p.hasta || p.desde)} · ${p.cuida ? `lo cuida ${nombreDe(p.cuida)}` : 'según cada día'}`, alTocar: () => editarPeriodo(ctx, p), clase: 'chica' })) : [nota(h, 'Ninguno cargado.')]; })() });
  const sinJ = [...Object.entries(S.feriados).map(([f, n]) => ({ f, n, auto: true })), ...S.sinclase.map(x => ({ f: x.fecha, n: x.motivo, auto: false, id: x.id }))]
    .filter(x => x.f >= hoy).sort((a, b) => a.f.localeCompare(b.f)).slice(0, 8);
  const pSinJ = M.panel({ titulo: 'Días sin jardín', sub: 'Feriados solos; días sin clase a mano', enlace: { texto: '+ Día', alTocar: () => agregarSinClase(ctx) }, ancho: 3, alto: 2,
    cuerpo: sinJ.length ? sinJ.map(x => fila(h, { tit: x.n, sub: fechaLarga(x.f), der: x.auto ? tag(h, 'feriado') : h('button', { type: 'button', class: 'fa-quitar', title: 'Quitar', 'aria-label': `Quitar ${x.n}`, onclick: async (e) => { e.stopPropagation(); await ctx.datos('sinclase').actualizar(x.id, { borrado: true }); await recargar(ctx); sincronizar(ctx); } }, '×'), clase: 'chica' }))
      : [nota(h, 'Ninguno a la vista.')] });
  const pPersonas = M.panel({ titulo: 'Personas de confianza', sub: 'Para cuando ninguno de los dos puede', enlace: { texto: '+ Persona', alTocar: () => editarPersona(ctx, -1) }, ancho: 3, alto: 2,
    cuerpo: C.personas.length ? C.personas.map((p, i) => fila(h, { izq: h('span', { class: 'fa-ic' }, ctx.icono('persona')), tit: p.n, sub: [p.parentesco, p.tel].filter(Boolean).join(' · '), alTocar: () => editarPersona(ctx, i), clase: 'chica' }))
      : [nota(h, 'Abuelos, tíos, la niñera… con nombre, parentesco y teléfono.')] });
  return { paneles: [pSem, pJardin, pPer, pSinJ, pPersonas], filas: 4 };
}

// ─────────────────────────────────────────────────────────────
// Salud (Axel): ficha, lo que viene (controles, vacunas, turnos), visitas médicas, vacunas y crecimiento.
// salud { tipo: control|vacuna|visita|medida, fecha, hora, titulo, medico, motivo, dijo, indicaciones, remedios, peso, altura, nota }
// ─────────────────────────────────────────────────────────────
function graficoCrecimiento(h, pts, unidad) {
  if (pts.length < 2) return nota(h, pts.length ? `Último: ${String(pts[0][1]).replace('.', ',')} ${unidad}. Con otro dato ya se ve la línea.` : 'Todavía sin datos.');
  const W = 300, H = 90, xs = pts.map((_, i) => 8 + i * ((W - 16) / (pts.length - 1)));
  const vs = pts.map(p => p[1]), mn = Math.min(...vs), mx = Math.max(...vs), y = (v) => H - 14 - (mx === mn ? 0.5 : (v - mn) / (mx - mn)) * (H - 28);
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'fa-graf');
  const linea = document.createElementNS(ns, 'polyline'); linea.setAttribute('points', pts.map((p, i) => `${xs[i]},${y(p[1])}`).join(' ')); svg.append(linea);
  pts.forEach((p, i) => { const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', xs[i]); c.setAttribute('cy', y(p[1])); c.setAttribute('r', 3); svg.append(c);
    if (i === pts.length - 1 || i === 0) { const t = document.createElementNS(ns, 'text'); t.setAttribute('x', xs[i]); t.setAttribute('y', y(p[1]) - 7); t.setAttribute('text-anchor', i ? 'end' : 'start'); t.textContent = `${String(p[1]).replace('.', ',')} ${unidad}`; svg.append(t); } });
  return h('div', {}, svg, h('small', { class: 'fa-graf-pie' }, `${fechaMes(pts[0][0])} → ${fechaMes(pts.at(-1)[0])}`));
}
function vistaSalud(ctx) {
  const { h, molde: M } = ctx;
  const hoy = hoyISO();
  const Sd = S.cfg.salud || {};
  const pFicha = M.panel({ titulo: 'Ficha', sub: 'Lo que hay que tener a mano', enlace: { texto: 'Editar', alTocar: () => editarFicha(ctx) }, ancho: 3, alto: 2,
    cuerpo: [['Pediatra', [Sd.pediatra, Sd.telPediatra].filter(Boolean).join(' · ')], ['Obra social', [Sd.obra, Sd.afiliado].filter(Boolean).join(' · ')], ['Grupo sanguíneo', Sd.sangre], ['Alergias', Sd.alergias], ['Notas', Sd.notas],
      ...(S.cfg.camposFicha || []).map(n => [n, Sd[`x:${n}`]])]
      .map(([t, v]) => fila(h, { tit: v || '—', sub: t, clase: 'chica' })) });
  const futuros = S.salud.filter(x => como(x.tipo, ['control', 'vacuna', 'turno']) && x.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pProx = M.panel({ titulo: 'Lo que viene', sub: 'Controles, vacunas y turnos: te llegan a Tareas el día que tocan', enlace: { texto: '+ Agendar', alTocar: () => editarSalud(ctx, null, 'control') }, ancho: 3, alto: 2,
    cuerpo: futuros.length ? futuros.map(x => fila(h, { tit: x.titulo || nombreTipo(x.tipo), sub: `${fechaLarga(x.fecha)}${x.hora ? ` · ${corta(x.hora)}` : ''}`, der: tag(h, nombreTipo(x.tipo), x.tipo === 'vacuna' ? 'v' : 'a'), alTocar: () => editarSalud(ctx, x), clase: 'chica' })) : [nota(h, 'Nada agendado.')] });
  const visitas = S.salud.filter(x => x.tipo === 'visita' || x.tipo === 'nota' || ((x.tipo === 'control' || esPropio(x.tipo)) && x.fecha < hoy)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const pVis = M.panel({ titulo: 'Visitas médicas', sub: 'Qué pasó, qué dijo el médico y qué indicó', enlace: { texto: '+ Visita', alTocar: () => editarSalud(ctx, null, 'visita') }, ancho: 6, alto: 2,
    cuerpo: visitas.length ? visitas.map(x => fila(h, { tit: `${x.motivo || x.titulo || (esPropio(x.tipo) ? nombreTipo(x.tipo) : 'Consulta')}${x.medico ? ` · ${x.medico}` : ''}`, sub: [fechaLarga(x.fecha), x.dijo || x.nota, x.indicaciones, x.remedios ? `Remedios: ${x.remedios}` : ''].filter(Boolean).join(' · '), alTocar: () => editarSalud(ctx, x), clase: 'chica' }))
      : [nota(h, 'Anotá cada consulta: guardia, pediatra, especialista.')] });
  const vacunas = S.salud.filter(x => x.tipo === 'vacuna' && x.fecha < hoy).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const pVac = M.panel({ titulo: 'Vacunas aplicadas', enlace: { texto: '+ Vacuna', alTocar: () => editarSalud(ctx, null, 'vacuna') }, ancho: 3, alto: 2,
    cuerpo: vacunas.length ? vacunas.map(x => fila(h, { tit: x.titulo || 'Vacuna', sub: `${fechaLarga(x.fecha)}${x.nota ? ` · ${x.nota}` : ''}`, alTocar: () => editarSalud(ctx, x), clase: 'chica' })) : [nota(h, 'Ninguna anotada todavía.')] });
  const medidas = S.salud.filter(x => x.tipo === 'medida' || x.peso || x.altura).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pes = medidas.filter(x => Number(x.peso)).map(x => [x.fecha, Number(x.peso)]), alt = medidas.filter(x => Number(x.altura)).map(x => [x.fecha, Number(x.altura)]);
  const pCre = M.panel({ titulo: 'Crecimiento', sub: 'Peso y altura en cada control', enlace: { texto: '+ Medida', alTocar: () => editarSalud(ctx, null, 'medida') }, ancho: 6, alto: 2,
    cuerpo: h('div', { class: 'fa-crec' }, h('div', {}, h('h4', { class: 'fa-h4' }, 'Peso'), graficoCrecimiento(h, pes, 'kg')), h('div', {}, h('h4', { class: 'fa-h4' }, 'Altura'), graficoCrecimiento(h, alt, 'cm'))) });
  return { paneles: [pFicha, pProx, pVis, pVac, pCre], filas: 4 };
}

function editarPeriodo(ctx, p) {
  const { h } = ctx;
  const x = p ? { ...p } : { desde: hoyISO(), hasta: sumar(hoyISO(), 14), motivo: 'Vacaciones del jardín', cuida: '' };
  const opciones = [['', 'Según cada día'], ['vos', 'Matías'], ['pareja', pareja()], ...S.cfg.personas.map(q => [`esp:${q.n}`, q.n])];
  const sel = h('select', { class: 'fa-in' }, opciones.map(([v, t]) => h('option', { value: v, selected: x.cuida === v }, t)));
  const de = h('input', { type: 'date', class: 'fa-in', value: x.desde }), a = h('input', { type: 'date', class: 'fa-in', value: x.hasta }), m = h('input', { class: 'fa-in', value: x.motivo, placeholder: 'Ej.: vacaciones de verano' });
  abrirDetalle(ctx, p ? 'Período' : 'Nuevo período', [
    nota(h, `En esos días no hay jardín. Si elegís quién cuida a ${bebe()}, vale para todo el período (cada día se puede cambiar igual).`),
    h('label', { class: 'fa-campo' }, h('small', {}, 'Motivo'), m), h('label', { class: 'fa-campo' }, h('small', {}, 'Desde'), de), h('label', { class: 'fa-campo' }, h('small', {}, 'Hasta'), a),
    h('label', { class: 'fa-campo' }, h('small', {}, 'Quién lo cuida'), sel),
    h('div', { class: 'fa-botones' },
      p ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { await ctx.datos('periodos').actualizar(p.id, { borrado: true }); det?.cerrar(); await recargar(ctx); sincronizar(ctx); } }, 'Borrar') : h('span'),
      h('button', { type: 'button', class: 'boton primario', onclick: async () => {
        if (!de.value) return;
        const datos = { desde: de.value, hasta: a.value && a.value >= de.value ? a.value : de.value, motivo: m.value.trim() || 'Vacaciones', cuida: sel.value };
        if (p) await ctx.datos('periodos').actualizar(p.id, datos); else await ctx.datos('periodos').crear(datos);
        det?.cerrar(); await recargar(ctx); sincronizar(ctx);
      } }, 'Guardar')),
  ]);
}

function editarPersona(ctx, i) {
  const { h } = ctx;
  const p = i >= 0 ? S.cfg.personas[i] : { n: '', parentesco: '', tel: '' };
  const n = h('input', { class: 'fa-in', value: p.n, placeholder: 'Ej.: Marta' }), pa = h('input', { class: 'fa-in', value: p.parentesco || '', placeholder: 'Ej.: abuela' }), t = h('input', { class: 'fa-in', value: p.tel || '', inputmode: 'tel', placeholder: '+54 9 11 …' });
  abrirDetalle(ctx, i >= 0 ? p.n : 'Nueva persona de confianza', [
    h('label', { class: 'fa-campo' }, h('small', {}, 'Nombre'), n), h('label', { class: 'fa-campo' }, h('small', {}, 'Parentesco'), pa), h('label', { class: 'fa-campo' }, h('small', {}, 'Teléfono'), t),
    p.tel ? h('a', { class: 'fa-boton-wa', href: linkWhatsApp('', p.tel), target: '_blank', rel: 'noopener' }, ctx.icono('mensaje'), `Escribirle a ${p.n}`) : null,
    h('div', { class: 'fa-botones' },
      i >= 0 ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { await guardarConfig(ctx, { personas: S.cfg.personas.filter((_, j) => j !== i) }); det?.cerrar(); repintar(); } }, 'Borrar') : h('span'),
      h('button', { type: 'button', class: 'boton primario', onclick: async () => {
        if (!n.value.trim()) { ctx.aviso('Poné el nombre'); return; }
        const nueva = { n: n.value.trim(), parentesco: pa.value.trim(), tel: t.value.trim() };
        const personas = [...S.cfg.personas]; if (i >= 0) personas[i] = nueva; else personas.push(nueva);
        await guardarConfig(ctx, { personas }); det?.cerrar(); repintar();
      } }, 'Guardar')),
  ].filter(Boolean));
}

function editarFicha(ctx) {
  const { h } = ctx;
  const Sd = { ...(S.cfg.salud || {}) };
  let propios = [...(S.cfg.camposFicha || [])];
  const pintar = () => {
    const campos = [...FICHA, ...propios.map(n => [`x:${n}`, n, true])];
    const fila = ([k, t, propio]) => h('label', { class: 'fa-campo' }, h('small', {}, t,
      propio ? h('button', { type: 'button', class: 'fa-quitar fa-quitar-chico', 'aria-label': `Sacar ${t}`, onclick: (e) => { e.preventDefault(); propios = propios.filter(n => n !== t); delete Sd[k]; pintar(); } }, '×') : null),
      h('input', { class: 'fa-in', value: Sd[k] || '', oninput: (e) => { Sd[k] = e.target.value; } }));
    abrirDetalle(ctx, `Salud de ${bebe()}`, [...campos.map(fila),
      // Dato nuevo sin salir de la ficha (ej. dentista, oculista).
      h('button', { type: 'button', class: 'fa-mas', onclick: async () => {
        const n = await ctx.pedirNombre('Nombre del dato nuevo', { placeholder: 'Ej.: dentista' });
        if (n && !propios.includes(n) && !FICHA.some(([, t]) => t === n)) { propios.push(n); pintar(); }
      } }, '+ Otro dato'),
      h('div', { class: 'fa-botones' }, h('span'), h('button', { type: 'button', class: 'boton primario', onclick: async () => {
        await guardarConfig(ctx, { camposFicha: propios, salud: Object.fromEntries(campos.map(([k]) => [k, String(Sd[k] || '').trim()])) }); det?.cerrar(); repintar();
      } }, 'Guardar'))]);
  };
  pintar();
}

function editarSalud(ctx, x, tipoNuevo = 'control') {
  const { h } = ctx;
  const v = x ? { ...x, tipo: x.tipo === 'nota' ? 'visita' : x.tipo } : { tipo: tipoNuevo, fecha: hoyISO(), hora: '', titulo: '', medico: '', motivo: '', dijo: '', indicaciones: '', remedios: '', peso: '', altura: '', nota: '' };
  const campo = (et, k, ph = '', tipo = 'input') => h('label', { class: 'fa-campo' }, h('small', {}, et), h(tipo, { class: 'fa-in', value: tipo === 'input' ? v[k] || '' : null, rows: tipo === 'textarea' ? 2 : null, placeholder: ph, oninput: (e) => { v[k] = e.target.value; } }, tipo === 'textarea' ? v[k] || '' : null));
  const pintar = () => {
    abrirDetalle(ctx, x ? 'Salud de ' + bebe() : 'Agregar', [
      h('label', { class: 'fa-campo' }, h('small', {}, 'Qué es'), h('div', { class: 'fa-chips' }, [...TIPOS_SALUD, ...tiposPropios().map(x => [x.id, x.nombre])].map(([k, t]) => h('button', { type: 'button', class: `fa-chip${v.tipo === k ? ' on' : ''}`, onclick: () => { v.tipo = k; pintar(); } }, t)),
        // Tipo nuevo sin salir del formulario.
        h('button', { type: 'button', class: 'fa-chip fa-chip-mas', onclick: async () => { const id = await nuevoTipoSalud(ctx); if (id) { v.tipo = id; pintar(); } } }, '+ Otro tipo'))),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Fecha'), h('input', { type: 'date', class: 'fa-in', value: v.fecha, onchange: (e) => { v.fecha = e.target.value; } })),
      como(v.tipo, ['control', 'turno', 'vacuna']) ? h('label', { class: 'fa-campo' }, h('small', {}, 'Hora (opcional)'), h('input', { class: 'fa-in fa-in-hora', value: v.hora || '', placeholder: '10:30', onchange: (e) => { v.hora = horaOk(e.target.value) ? normHora(e.target.value) : ''; } })) : null,
      como(v.tipo, ['control', 'turno', 'vacuna']) ? campo('Qué', 'titulo', v.tipo === 'vacuna' ? 'Ej.: triple viral' : v.tipo === 'turno' ? 'Ej.: oftalmólogo' : 'Ej.: control de los 18 meses') : null,
      como(v.tipo, ['control', 'turno', 'visita']) ? campo('Médico o especialidad', 'medico', 'Ej.: Dra. Gómez (pediatra)') : null,
      como(v.tipo, ['visita']) ? campo('Motivo', 'motivo', 'Ej.: fiebre, guardia') : null,
      como(v.tipo, ['control', 'visita']) ? campo('Qué dijo', 'dijo', 'Diagnóstico o lo que comentó', 'textarea') : null,
      como(v.tipo, ['control', 'visita']) ? campo('Indicaciones', 'indicaciones', 'Qué hay que hacer', 'textarea') : null,
      como(v.tipo, ['visita']) ? campo('Remedios', 'remedios', 'Ej.: ibuprofeno cada 8 h por 3 días') : null,
      ['control', 'medida'].includes(v.tipo) ? h('div', { class: 'fa-dos' }, campo('Peso (kg)', 'peso', '11,2'), campo('Altura (cm)', 'altura', '82')) : null,
      v.tipo === 'vacuna' ? campo('Nota', 'nota', 'Ej.: sin fiebre después') : null,
      h('div', { class: 'fa-botones' },
        x ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { await ctx.datos('salud').actualizar(x.id, { borrado: true }); det?.cerrar(); await recargar(ctx); sincronizar(ctx); } }, 'Borrar') : h('span'),
        h('button', { type: 'button', class: 'boton primario', onclick: async () => {
          if (!v.fecha) return;
          const num = (n) => Number(String(n || '').replace(',', '.')) || '';
          const datos = { tipo: v.tipo, fecha: v.fecha, hora: como(v.tipo, ['control', 'turno', 'vacuna']) ? v.hora || '' : '', titulo: (v.titulo || '').trim(), medico: (v.medico || '').trim(), motivo: (v.motivo || '').trim(),
            dijo: (v.dijo || '').trim(), indicaciones: (v.indicaciones || '').trim(), remedios: (v.remedios || '').trim(), peso: num(v.peso), altura: num(v.altura), nota: (v.nota || '').trim() };
          if (x) await ctx.datos('salud').actualizar(x.id, datos); else await ctx.datos('salud').crear(datos);
          det?.cerrar(); await recargar(ctx); sincronizar(ctx);
        } }, 'Guardar')),
    ].filter(Boolean));
  };
  pintar();
}

function agregarSinClase(ctx) {
  const { h } = ctx;
  const f = h('input', { type: 'date', class: 'fa-in', value: hoyISO() });
  const m = h('input', { class: 'fa-in', placeholder: 'Ej.: jornada docente, paro' });
  abrirDetalle(ctx, 'Día sin clase', [h('label', { class: 'fa-campo' }, h('small', {}, 'Día'), f), h('label', { class: 'fa-campo' }, h('small', {}, 'Motivo'), m),
    h('button', { type: 'button', class: 'boton primario', onclick: async () => {
      if (!f.value) return;
      await ctx.datos('sinclase').crear({ fecha: f.value, motivo: m.value.trim() || 'Sin clase' });
      det?.cerrar(); await recargar(ctx); sincronizar(ctx);
    } }, 'Guardar')]);
}

// ─────────────────────────────────────────────────────────────
// Tareas y hábitos: las de Paula (se tildan acá), las tuyas de Familia y los hábitos familiares.
// ─────────────────────────────────────────────────────────────
function vistaTareas(ctx) {
  const { h, molde: M } = ctx;
  const nueva = () => pedir(ctx, 'nueva-tarea', { area: 'Familia', para: 'pareja' });
  const tildar = async (t) => { await pedir(ctx, 'tarea-completar', { id: t.id }); await recargar(ctx); sincronizar(ctx); };
  const filaP = (t) => h('div', { class: `fa-fila fa-tarea${t.hecha ? ' hecha' : ''}` },
    h('button', { type: 'button', class: 'fa-ck', 'aria-label': t.hecha ? `Reabrir "${t.titulo}"` : `Completar "${t.titulo}"`, onclick: () => tildar(t) }),
    h('button', { type: 'button', class: 'fa-tx fa-link', onclick: () => pedir(ctx, 'abrir-tarea', { id: t.id }) }, t.titulo, h('small', {}, t.fecha ? `${fechaLarga(t.fecha)}${t.hora ? ` · ${horaTxt(t.hora)}` : ''}` : 'Sin fecha: sale en todos sus mensajes')));
  const pend = S.paraPaula.filter(t => !t.hecha), hechas = S.paraPaula.filter(t => t.hecha);
  const pPaula = M.panel({ titulo: `Tareas de ${pareja()}`, sub: 'No salen en tus listas: van en su mensaje del día (las sin fecha siempre, las con fecha ese día)', enlace: { texto: `+ Tarea para ${pareja()}`, alTocar: nueva }, ancho: 6, alto: 4,
    cuerpo: [...(pend.length ? pend.map(filaP) : [nota(h, `Nada pendiente. También podés cargarlas en Tareas, eligiendo Destinatario: ${pareja()}.`)]),
      hechas.length ? h('h4', { class: 'fa-h4' }, 'Hechas hoy') : null, ...hechas.map(filaP)].filter(Boolean) });
  const cMias = cargando(h), cHab = cargando(h);
  pedir(ctx, 'tareas-de-area', { nombre: 'Familia' }, []).then(L => cMias.replaceChildren(...(L?.length ? L.slice(0, 12).map(t => fila(h, { tit: t.titulo, sub: [t.carpeta, t.fecha ? fechaCorta(t.fecha) : ''].filter(Boolean).join(' · '), alTocar: () => pedir(ctx, 'abrir-tarea', { id: t.id }), clase: 'chica' })) : [nota(h, 'No tenés tareas de Familia pendientes.')])));
  pedir(ctx, 'habitos-de-area', { nombre: 'Familia' }, []).then(L => cHab.replaceChildren(...(L?.length ? L.map(x => h('div', { class: 'fa-hab' }, h('span', { class: 'fa-tx' }, x.titulo, h('small', {}, x.racha ? `racha de ${x.racha} día${x.racha > 1 ? 's' : ''}` : 'sin racha')),
    h('span', { class: 'fa-puntos' }, x.dias.map(v => h('i', { class: v ? 'si' : 'no' })))))
    : [nota(h, 'Los hábitos de la familia son tareas del área Familia que se repiten, con "Es un hábito" marcado.')])));
  const pMias = M.panel({ titulo: 'Tus tareas de Familia', enlace: { texto: 'Tareas', href: '#/tareas' }, ancho: 6, alto: 2, cuerpo: cMias });
  const pHab = M.panel({ titulo: 'Hábitos de la familia', sub: 'Se marcan solos al completar su tarea', ancho: 6, alto: 2, cuerpo: cHab });
  return { paneles: [pPaula, pMias, pHab], filas: 4 };
}

// ─────────────────────────────────────────────────────────────
// Gastos: cuánto gastó cada uno (Matías y Paula) en la semana y en el mes. Se cargan en Finanzas.
// ─────────────────────────────────────────────────────────────
function totalesGastos(h, G) {
  if (!G) return [nota(h, 'Finanzas no está disponible.')];
  const tot = (G.vos || 0) + (G.pareja || 0);
  return [h('div', { class: 'fa-totales chico' }, [['vos', 'Matías', 'a'], ['pareja', pareja(), 'g']].map(([k, n, c]) => h('div', { class: `fa-total ${c}` }, h('small', {}, n), h('b', {}, plata(G[k]))))),
    tot ? h('div', { class: 'fa-barra' }, [['vos', 'a'], ['pareja', 'g']].map(([k, c]) => h('span', { class: c, style: `flex:${G[k] || 0}` }))) : nota(h, 'Sin gastos.')];
}
// El análisis sale de la lista de gastos de Finanzas de los últimos 6 meses (Matías y Paula).
function vistaGastos(ctx) {
  const { h, molde: M } = ctx;
  const hoy = hoyISO(), mes = `${hoy.slice(0, 7)}-01`;
  const mesAnt = (() => { const f = new Date(`${mes}T12:00`); f.setMonth(f.getMonth() - 1); return iso(f); })();
  const hace6 = (() => { const f = new Date(`${mes}T12:00`); f.setMonth(f.getMonth() - 5); return iso(f); })();
  const cSem = cargando(h), cMes = cargando(h), c6 = cargando(h), cCat = cargando(h), cTop = cargando(h);
  pedir(ctx, 'gastos-por-persona', { desde: S.inicio, hasta: sumar(S.inicio, 6) }).then(G => cSem.replaceChildren(...totalesGastos(h, G)));
  pedir(ctx, 'gastos-por-persona', { desde: mes, hasta: hoy }).then(G => cMes.replaceChildren(...totalesGastos(h, G)));
  const COL = { vos: 'a', pareja: 'g' };
  pedir(ctx, 'gastos-lista', { desde: hace6, hasta: hoy, de: ['vos', 'pareja'] }, null).then(L => {
    if (L === null) { for (const c of [c6, cCat, cTop]) c.replaceChildren(nota(h, 'Finanzas no está disponible.')); return; }
    // Seis meses: una barra por mes, partida en Matías / Paula.
    const meses = Array.from({ length: 6 }, (_, i) => { const f = new Date(`${hace6}T12:00`); f.setMonth(f.getMonth() + i); return iso(f).slice(0, 7); });
    const porMes = meses.map(m => { const r = { m, vos: 0, pareja: 0 }; for (const x of L.filter(y => y.fecha.startsWith(m))) r[x.de === 'pareja' ? 'pareja' : 'vos'] += x.importe; r.tot = r.vos + r.pareja; return r; });
    const max = Math.max(1, ...porMes.map(r => r.tot));
    const prom = porMes.slice(0, 5).filter(r => r.tot).reduce((t, r, _, a) => t + r.tot / a.length, 0);
    c6.replaceChildren(h('div', { class: 'fa-meses' }, porMes.map(r => h('div', { class: 'fa-mes' },
      h('small', {}, MESES[Number(r.m.slice(5)) - 1]),
      h('div', { class: 'fa-mes-barra' }, ['pareja', 'vos'].map(k => h('span', { class: COL[k], style: `width:${r[k] / max * 100}%` }))),
      h('b', {}, plata(r.tot))))),
      h('p', { class: 'fa-nota' }, prom ? `Promedio de los 5 meses anteriores: ${plata(prom)}. Este mes vas ${plata(porMes[5].tot)}${porMes[5].tot > prom ? ' (más que el promedio)' : ''}.` : 'Todavía no hay meses anteriores para comparar.'),
      h('span', { class: 'fa-ley' }, tag(h, 'Matías', 'a'), tag(h, pareja(), 'g')));
    // Categorías de los dos: este mes contra el anterior.
    const casa = L;   // los dos (0.65: sin "familia")
    const cat = (desde, hasta) => { const r = {}; for (const x of casa.filter(y => y.fecha >= desde && y.fecha <= hasta)) r[x.categoria || 'Sin categoría'] = (r[x.categoria || 'Sin categoría'] || 0) + x.importe; return r; };
    const este = cat(mes, hoy), ant = cat(mesAnt, sumar(mes, -1));
    const nombres = [...new Set([...Object.keys(este), ...Object.keys(ant)])].sort((a, b) => (este[b] || 0) - (este[a] || 0)).slice(0, 8);
    const maxC = Math.max(1, ...nombres.map(n => Math.max(este[n] || 0, ant[n] || 0)));
    cCat.replaceChildren(...(nombres.length ? nombres.map(n => {
      const dif = (este[n] || 0) - (ant[n] || 0);
      return h('div', { class: 'fa-cat' }, h('span', { class: 'fa-tx' }, n, h('small', {}, `mes pasado ${plata(ant[n] || 0)}`)),
        h('div', { class: 'fa-cat-barras' }, h('span', { class: 'ant', style: `width:${(ant[n] || 0) / maxC * 100}%` }), h('span', { class: 'v', style: `width:${(este[n] || 0) / maxC * 100}%` })),
        h('b', {}, plata(este[n] || 0), dif ? h('small', { class: dif > 0 ? 'fa-sube' : 'fa-baja' }, ` ${dif > 0 ? '+' : '−'}${plata(Math.abs(dif)).replace('$ ', '$')}`) : null));
    }) : [nota(h, `Sin gastos tuyos ni de ${pareja()} en estos dos meses.`)]));
    // Los más grandes del mes (los dos).
    const top = casa.filter(x => x.fecha >= mes).sort((a, b) => b.importe - a.importe).slice(0, 8);
    cTop.replaceChildren(...(top.length ? top.map(x => fila(h, { tit: x.descripcion || x.categoria || 'Gasto', sub: `${fechaCorta(x.fecha)}${x.categoria && x.descripcion ? ` · ${x.categoria}` : ''}`, der: h('span', { class: 'fa-der' }, tag(h, x.de === 'pareja' ? pareja() : 'Matías', COL[x.de === 'pareja' ? 'pareja' : 'vos']), h('b', {}, plata(x.importe))), clase: 'chica' }))
      : [nota(h, `Este mes no hay gastos tuyos ni de ${pareja()}. En Finanzas, al cargar un gasto elegís "¿De quién es?".`)]));
  });
  return { paneles: [
    M.panel({ titulo: 'Últimos 6 meses', sub: 'Todo lo gastado, de quién es', enlace: { texto: 'Finanzas', href: '#/finanzas' }, ancho: 6, alto: 2, cuerpo: c6 }),
    M.panel({ titulo: 'Esta semana', sub: `Sábado ${Number(S.inicio.slice(8))} a viernes ${Number(sumar(S.inicio, 6).slice(8))}`, ancho: 3, alto: 2, cuerpo: cSem }),
    M.panel({ titulo: 'Este mes', ancho: 3, alto: 2, cuerpo: cMes }),
    M.panel({ titulo: 'En qué se va la plata de la casa', sub: `Matías y ${pareja()}: este mes (verde) contra el anterior (gris)`, ancho: 6, alto: 2, cuerpo: cCat }),
    M.panel({ titulo: 'Los gastos más grandes del mes', sub: `Matías y ${pareja()}`, ancho: 6, alto: 2, cuerpo: cTop }),
  ], filas: 4 };
}

// ─────────────────────────────────────────────────────────────
// Resúmenes: las revisiones de los viernes.
// ─────────────────────────────────────────────────────────────
function vistaResumenes(ctx) {
  const { h, molde: M } = ctx;
  const c = cargando(h);
  pedir(ctx, 'revisiones', {}, null).then(L => c.replaceChildren(...(L === null ? [nota(h, 'Tareas no está disponible.')] : L.length ? L.map(R => h('div', { class: 'fa-resumen' },
    h('div', { class: 'fa-rev-top' }, h('b', {}, `${R.sistema ?? '—'} %`), h('span', {}, `seguiste el sistema · semana del ${fechaLarga(R.lunes)}${R.tarde ? ` · hecha ${R.tarde} día${R.tarde > 1 ? 's' : ''} tarde` : ''}`)),
    h('div', { class: 'fa-rev-sec' }, (R.sectores || []).map(([n, v]) => h('div', {}, h('small', {}, n), h('span', { class: 'fa-mini' }, h('i', { style: `width:${v || 0}%` })), h('b', {}, `${v ?? '—'} %`)))),
    ...[['Funcionó', R.funciono, 'v'], ['No funcionó', R.noFunciono, 'r'], ['Cambio', R.cambio, 'a']].map(([t, x, k]) => h('div', { class: `fa-rev-q ${k}` }, h('small', {}, t), h('span', {}, x || '—'))),
    h('button', { type: 'button', class: 'boton fa-rev-ver', onclick: () => pedir(ctx, 'abrir-revision', { lunes: R.lunes }) }, 'Ver completa: horarios, Axel y comidas ›')))
    : [nota(h, 'Todavía no hiciste ninguna revisión. Se hace el viernes con el botón Revisión de Familia.')])));
  return { paneles: [M.panel({ titulo: 'Revisiones de los viernes', sub: 'La más nueva arriba', ancho: 12, alto: 4, cuerpo: c })], filas: 4 };
}

// ── Configuración › Familia ──
async function configuracionFamilia(contenedor, ctx) {
  cargarEstilos();
  await cargar(ctx);
  const { h, molde: M } = ctx;
  const C = S.cfg, J = C.jardin;
  const guardar = async (cambios) => { await guardarConfig(ctx, cambios); sincronizar(ctx); };
  const campo = (t, v, alCambiar, ph = '') => h('label', { class: 'fa-campo' }, h('small', {}, t), h('input', { class: 'fa-in', value: v ?? '', placeholder: ph, onchange: (e) => alCambiar(e.target.value.trim()) }));
  const campoHora = (t, v, alCambiar) => campo(t, v, (x) => { if (horaOk(x)) alCambiar(normHora(x)); else ctx.aviso('Escribí la hora así: 07:30'); });
  const pintar = () => contenedor.replaceChildren(M.pantalla([
    M.panel({ titulo: 'Quiénes son', cuerpo: [
      campo('Nombre de tu pareja', C.pareja, (v) => guardar({ pareja: v || 'Tu pareja' })),
      campo('Nombre del bebé', C.bebe, (v) => guardar({ bebe: v || 'el bebé' })),
      campo('WhatsApp de tu pareja (con código de país)', C.tel, (v) => guardar({ tel: v }), '+54 9 11 …'),
      nota(h, `Las personas de confianza y los períodos están en Familia › Cuidado; su salud, en Familia › Salud.`)] }),
    M.panel({ titulo: 'Jardín', cuerpo: [
      h('div', { class: 'fa-chips' }, DIAS.map((x, i) => h('button', { type: 'button', class: `fa-chip${J.dias.includes(i) ? ' on' : ''}`, 'aria-pressed': String(J.dias.includes(i)),
        onclick: async () => { const dias = J.dias.includes(i) ? J.dias.filter(z => z !== i) : [...J.dias, i].sort(); await guardar({ jardin: { ...J, dias } }); J.dias = dias; pintar(); } }, x))),
      campoHora('Entrada', J.entrada, (v) => guardar({ jardin: { ...C.jardin, entrada: v } })),
      campoHora('Salida', J.salida, (v) => guardar({ jardin: { ...C.jardin, salida: v } })),
      campo('Viaje de casa al jardín (min)', String(J.viaje), (v) => guardar({ jardin: { ...C.jardin, viaje: Math.max(0, Number(v) || 0) } })),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Si los dos pueden, lo hace…'), h('span', { class: 'seg-vis fa-seg' }, [['pareja', C.pareja], ['vos', 'Vos'], ['alternar', 'Alternamos']].map(([v, t]) =>
        h('button', { type: 'button', class: C.siLosDos === v ? 'activo' : '', onclick: async () => { await guardar({ siLosDos: v }); pintar(); } }, t))))] }),
    M.panel({ titulo: 'Mensaje diario', sub: 'La tarea con el mensaje para mandar por WhatsApp', cuerpo: [
      campo('Hora de la tarea (vacío = sin tarea)', C.mensaje.hora, (v) => guardar({ mensaje: { ...C.mensaje, hora: horaOk(v) ? normHora(v) : '' } })),
      ...[['jardin', 'Quién deja, retira o cuida'], ['comida', 'Comidas del día'], ['trabajo', 'Tu horario de trabajo'], ['tareas', `Las tareas de ${C.pareja || 'tu pareja'}`], ['gastos', 'Recordatorio de pasarte los gastos']].map(([k, t]) =>
        h('label', { class: 'fa-check' }, h('input', { type: 'checkbox', checked: C.mensaje[k] !== false, onchange: (e) => guardar({ mensaje: { ...C.mensaje, [k]: e.target.checked } }) }), t))] }),
    M.panel({ titulo: 'Categorías de comidas', sub: 'Una por plato; sirven para buscar más rápido', cuerpo: [['principal', 'Principales'], ['guarnicion', 'Guarniciones'], ['desayuno', 'Desayunos y meriendas'], ['bebida', 'Bebidas']].map(([tipo, t]) => {
      const lista = C.categorias[tipo] || [];
      const cambiar = async (nueva, viejo = '', nuevoNombre = '') => {
        await guardar({ categorias: { ...C.categorias, [tipo]: nueva } });
        // Si se renombró o se sacó una categoría, los platos que la tenían se actualizan (o quedan sin categoría).
        if (viejo) for (const r of S.comidas.filter(x => x.tipo === tipo && x.cat === viejo)) await ctx.datos('comidas').actualizar(r.id, { cat: nuevoNombre });
        await cargar(ctx); pintar();
      };
      return h('div', { class: 'fa-catconf' }, h('h4', { class: 'fa-h4' }, t),
        ...lista.map((c, i) => h('div', { class: 'fa-catfila' },
          h('input', { class: 'fa-in', value: c, onchange: (e) => { const v = e.target.value.trim(); if (!v || lista.includes(v)) { e.target.value = c; return; } cambiar(lista.map((y, j) => (j === i ? v : y)), c, v); } }),
          h('button', { type: 'button', class: 'fa-quitar', 'aria-label': `Sacar ${c}`, onclick: () => cambiar(lista.filter((_, j) => j !== i), c, '') }, '×'))),
        h('div', { class: 'fa-catfila' }, h('input', { class: 'fa-in', placeholder: '+ Nueva categoría', onchange: (e) => { const v = e.target.value.trim(); if (v && !lista.includes(v)) cambiar([...lista, v]); } }), h('span')));
    }) }),
    M.panel({ titulo: `Salud de ${bebe()}: tipos propios`, sub: 'Además de control, turno, vacuna, visita y peso', cuerpo: (() => {
      const lista = S.cfg.tiposSalud || [];
      const cambiar = async (nueva) => { await guardar({ tiposSalud: nueva }); pintar(); };
      return h('div', { class: 'fa-catconf' },
        ...lista.map((x, i) => h('div', { class: 'fa-catfila' },
          h('input', { class: 'fa-in', value: x.nombre, onchange: (e) => { const v = e.target.value.trim(); if (!v) { e.target.value = x.nombre; return; } cambiar(lista.map((y, j) => (j === i ? { ...y, nombre: v } : y))); } }),
          // Lo ya cargado con ese tipo queda guardado (se sigue viendo con su nombre técnico).
          h('button', { type: 'button', class: 'fa-quitar', 'aria-label': `Sacar ${x.nombre}`, onclick: async () => { if (await ctx.confirmar(`¿Sacar el tipo "${x.nombre}"? Lo que ya cargaste no se borra.`, { si: 'Sacar' })) cambiar(lista.filter((_, j) => j !== i)); } }, '×'))),
        h('div', { class: 'fa-catfila' }, h('input', { class: 'fa-in', placeholder: '+ Nuevo tipo (ej.: dentista)', onchange: (e) => { const v = e.target.value.trim(); if (v) cambiar([...lista, { id: 'p' + Date.now().toString(36), nombre: v }]); } }), h('span')));
    })() }),
    M.panel({ titulo: 'Avisos', cuerpo: [
      campo('Dejar y retirar: avisar antes (min)', String(C.avisos.dejar), (v) => guardar({ avisos: { ...C.avisos, dejar: Math.max(0, Number(v) || 0) } })),
      campo('Cuidarlo sin jardín: avisar antes (min)', String(C.avisos.cuidar), (v) => guardar({ avisos: { ...C.avisos, cuidar: Math.max(0, Number(v) || 0) } })),
      nota(h, 'Tu horario de trabajo se carga en Configuración › Tareas › Tu base.')] }),
  ], { columnas: 2, clase: 'fa', animar: false }));
  pintar();
}

// Manda a Tareas lo de Familia, para que vos mires solo Tareas.
let espera = 0;
function sincronizar(ctx) {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    try {
      if (!await ctx.existeAccion?.('sistema-sincronizar')) return;
      const tareas = tareasDeFamilia().map(x => ({ ...x, aviso: !!x.aviso, enlace: 'familia', destino: 'nombre:Familia' }));
      await ctx.pedir('sistema-sincronizar', { modulo: 'familia', prefijo: 'familia:', tareas, conservarAntesDe: hoyISO() });
    } catch (e) { console.warn('Familia', e); }
  }, 400);
}
async function recargar(ctx) { await cargar(ctx); repintar(); }

const VISTAS = { semana: vistaResumen, comidas: vistaComidas, cuidado: vistaCuidado, salud: vistaSalud, tareas: vistaTareas, gastos: vistaGastos, resumenes: vistaResumenes, axel: vistaCuidado };
const rutaActual = () => { const r = location.hash.replace(/^#\/familia\/?/, '').split('/')[0] || 'semana'; return VISTAS[r] ? r : 'semana'; };

export default {
  id: 'familia',
  nombre: 'Familia',
  pestañasCel: true,
  configuracion: configuracionFamilia,

  async alIniciar(ctx) {
    // Solo si ya cargaste algo de la familia (si no, no se crea nada).
    setTimeout(async () => { try { await cargar(ctx); if (S.cfgId || S.dias.length) sincronizar(ctx); } catch (e) { console.warn('Familia', e); } }, 2500);
  },

  columna() {
    const ruta = rutaActual();
    const pest = (id, nombre, icono, href) => ({ id, nombre, icono, href, activa: ruta === id, modo: 'ambos' });
    const d = S.base ? diaDe(hoyISO()) : null;
    const hoyTxt = !d ? '' : d.hayJardin ? `Hoy: deja ${nombreDe(d.deja)}, retira ${nombreDe(d.retira)}` : d.cuida ? `Hoy sin jardín: lo cuida ${nombreDe(d.cuida)}` : 'Hoy no hay jardín';
    const esta = S.inicio === inicioSemana();
    const conSemana = ruta === 'semana' || ruta === 'comidas' || ruta === 'cuidado';
    return {
      contexto: hoyTxt,
      sinFiltros: true,
      configurar: '#/ajustes/familia',
      botones: [{ texto: 'Mensaje de hoy', icono: 'mensaje', alTocar: () => { S.inicio = inicioSemana(); if (window.__ctxFamilia) verDia(window.__ctxFamilia, diaDe(hoyISO())); } },
        // La revisión del viernes la arma Tareas (0.72: el botón vive acá; las anteriores, en Resúmenes).
        { texto: 'Revisión', icono: 'habitos', alTocar: () => { if (window.__ctxFamilia) pedir(window.__ctxFamilia, 'abrir-revision', {}); } }],
      ...(conSemana ? { mes: { texto: `${Number(S.inicio.slice(8))}–${Number(sumar(S.inicio, 6).slice(8))}`, otro: !esta, puedeAntes: true, puedeDespues: true,
        mover: (n) => { S.inicio = n === 0 ? inicioSemana() : sumar(S.inicio, 7 * n); repintar(); dispatchEvent(new Event('pc-columna')); } } } : {}),
      grupos: [{ titulo: 'Vistas', pestañas: [
        pest('semana', 'Resumen', 'calendario', '#/familia'),
        pest('comidas', 'Comidas', 'plato', '#/familia/comidas'),
        pest('cuidado', `Cuidado (${S.cfg.bebe || 'Axel'})`, 'persona', '#/familia/cuidado'),
        pest('salud', `Salud (${S.cfg.bebe || 'Axel'})`, 'salud', '#/familia/salud'),
        pest('tareas', 'Tareas y hábitos', 'tareas', '#/familia/tareas'),
        pest('gastos', 'Gastos', 'finanzas', '#/familia/gastos'),
        pest('resumenes', 'Resúmenes', 'habitos', '#/familia/resumenes'),
      ] }],
    };
  },

  async pantalla(contenedor, ctx) {
    cargarEstilos();
    window.__ctxFamilia = ctx;
    await cargar(ctx);
    let turno = 0;
    repintar = async () => {
      const mio = ++turno;
      const V = await VISTAS[rutaActual()](ctx);
      if (mio !== turno) return;
      const abierto = det?.abierto();
      contenedor.replaceChildren(ctx.molde.pantalla(V.paneles, { cuadricula: { columnas: 12, filas: `repeat(${V.filas}, minmax(0, 1fr))` }, animar: false, clase: 'fa' }));
      // Si el detalle estaba abierto, vuelve al mismo lugar en la pantalla nueva sin cerrarse.
      if (abierto) det.abrir(contenedor.querySelector('.mo') || contenedor);
      dispatchEvent(new Event('mo-encajar'));
      dispatchEvent(new Event('pc-columna'));
    };
    await repintar();
    contenedor.querySelectorAll('.mo').forEach(m => m.classList.remove('mo-quieto'));
    return () => { det?.cerrar(); };
  },

  acciones: {
    // familia-semana { lunes } → la semana que empieza ese día (sábado) para la revisión del viernes: por día, el trabajo
    // de la pareja y el tuyo, el jardín y quién deja/retira/cuida, las comidas y quién come en casa. También el recetario.
    // (turnos y menu: lo de antes de 0.72, por compatibilidad.)
    async 'familia-semana'({ lunes } = {}, ctx) {
      await cargar(ctx);
      const ini = inicioSemana(lunes || hoyISO());
      const sem = semana(ini);
      return { pareja: pareja(), bebe: bebe(), trabajoBase: S.base?.trabajo ? { desde: S.base.trabajo.desde, hasta: S.base.trabajo.hasta } : { desde: '09:00', hasta: '18:00' },
        personas: S.cfg.personas.map(p => ({ id: `esp:${p.n}`, n: p.n, parentesco: p.parentesco || '' })),
        dias: sem.map(salidaDia),
        turnos: sem.map(d => (fichaDe(d.fecha)?.turno ? { ...fichaDe(d.fecha).turno } : {})), menu: sem.map(d => [d.comidas.a.p, d.comidas.c.p]),
        recetario: S.comidas.filter(r => r.tipo === 'principal').map(r => ({ n: r.n, cat: r.cat || '', comodin: !!r.comodin, momento: r.momento })),
        guarniciones: S.comidas.filter(r => r.tipo === 'guarnicion').map(r => r.n).sort((a, b) => a.localeCompare(b)),
        categorias: S.cfg.categorias.principal || [] };
    },
    // familia-simular-semana { lunes, dias } → lo mismo que familia-semana › dias, pero con lo que estás cargando en la
    // revisión (sin guardar nada): así se ve al toque quién deja, retira, cuida y quién come en casa.
    async 'familia-simular-semana'({ lunes, dias } = {}, ctx) {
      await cargar(ctx);
      const ini = inicioSemana(lunes || hoyISO());
      const antes = { dias: S.dias, sinclase: S.sinclase };
      try {
        S.dias = S.dias.map(x => ({ ...x }));
        S.sinclase = [...S.sinclase];
        (dias || []).forEach((x, i) => aplicarCambiosDia(sumar(ini, i), x, (fecha, cambios) => {
          const f = fichaDe(fecha);
          if (f) Object.assign(f, cambios); else S.dias.push({ fecha, yo: null, comidas: {}, manual: {}, asignado: {}, sale: {}, especial: '', ...cambios });
        }, (fecha, sin) => { S.sinclase = S.sinclase.filter(y => y.fecha !== fecha); if (sin) S.sinclase.push({ fecha, motivo: 'Sin clase' }); }));
        return semana(ini).map(salidaDia);
      } finally { S.dias = antes.dias; S.sinclase = antes.sinclase; }
    },
    // familia-guardar-semana { lunes, dias } → lo que se cargó en la revisión (ver familia-simular-semana).
    // { lunes, turnos, menu } sigue andando (las guarniciones que ya estaban se conservan si no cambió el plato).
    async 'familia-guardar-semana'({ lunes, turnos, menu, dias } = {}, ctx) {
      if (!lunes) return;
      await cargar(ctx);
      const ini = inicioSemana(lunes);
      if (dias) {
        for (let i = 0; i < 7; i++) {
          const pend = [];
          aplicarCambiosDia(sumar(ini, i), dias[i], (fecha, cambios) => pend.push(guardarDia(ctx, fecha, cambios)), (fecha, sin) => pend.push(marcarSinClase(ctx, fecha, sin)));
          for (const p of pend) await p;
        }
        sincronizar(ctx);
        return;
      }
      for (let i = 0; i < 7; i++) {
        const fecha = sumar(ini, i), f = fichaDe(fecha), cambios = {};
        if (turnos) cambios.turno = turnos[i] || {};
        if (menu) {
          const cs = structuredClone(f?.comidas || { d: { p: '', g: [] }, a: { p: '', g: [] }, c: { p: '', g: [] } });
          for (const [j, k] of [[0, 'a'], [1, 'c']]) { const p = menu[i]?.[j] || ''; if ((cs[k]?.p || '') !== p) cs[k] = { p, g: [] }; }
          cambios.comidas = cs;
        }
        await guardarDia(ctx, fecha, cambios);
      }
      sincronizar(ctx);
    },
    // familia-registrar-comida { fecha, comida: desayuno|almuerzo|merienda|cena } → abre el cuadro "¿Qué comiste?" (lo pide Tareas al tildar el bloque).
    async 'familia-registrar-comida'({ fecha, comida } = {}, ctx) {
      cargarEstilos();
      const k = Object.keys(ID_MOMENTO).find(x => ID_MOMENTO[x] === comida);
      if (!k || !fecha) return false;
      await cargar(ctx);
      registrarComida(ctx, fecha, k);
      return true;
    },
    // familia-salud-agregar { tipo: medida|visita|vacuna|control, fecha, titulo, peso, altura, nota } → un registro en Salud del bebé
    // (lo usa la Bandeja única: "Axel pesa 11,2 kg", "tiene fiebre"…).
    async 'familia-salud-agregar'(x = {}, ctx) {
      const num = (n) => Number(String(n || '').replace(',', '.')) || '';
      const tipo = ['medida', 'visita', 'vacuna', 'control'].includes(x.tipo) ? x.tipo : 'visita';
      const id = await ctx.datos('salud').crear({ tipo, fecha: x.fecha || hoyISO(), hora: '', titulo: (x.titulo || '').trim(), medico: '', motivo: tipo === 'visita' ? (x.titulo || '').trim() : '',
        dijo: '', indicaciones: '', remedios: (x.remedios || '').trim(), peso: num(x.peso), altura: num(x.altura), nota: (x.nota || '').trim() });
      await cargar(ctx); sincronizar(ctx);
      return id;
    },
    // familia-bebe → el nombre del bebé (para que otros módulos lo reconozcan en lo que anotás).
    async 'familia-bebe'(_, ctx) { await cargar(ctx); return S.cfg.bebe || 'Axel'; },
    // familia-pareja → el nombre de tu pareja (para el Destinatario de una tarea).
    async 'familia-pareja'(_, ctx) { await cargar(ctx); return pareja(); },
  },
};
