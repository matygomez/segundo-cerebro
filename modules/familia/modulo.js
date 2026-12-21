// ─────────────────────────────────────────────────────────────
// Módulo Familia (0.51).
//
// Acá se carga lo de la familia: horarios de trabajo de la pareja, el jardín
// (horario, días sin clase), las comidas de la semana y las personas de
// confianza. Con eso decide quién deja y quién retira al bebé, quién come
// afuera, y le manda a Tareas lo que te toca (sistema-sincronizar, prefijo
// familia:) junto con la tarea diaria del mensaje de WhatsApp. Vos mirás Tareas.
//
// Datos: config (uno), semanas { lunes, turnos[7], yo[7], menu[7][2], manual, especiales },
//        sinclase { fecha, motivo }, semanas.asignado { día: { deja|retira|cuida: 'vos'|'pareja'|'esp:Nombre' } } (elegido a mano),
//        semanas.sale { día: { deja|retira: 'HH:MM' } } (el que lo lleva/busca entra más tarde / sale antes del trabajo), comidas { n, momento: m|n|a, comodin, antes: [{ t, dia, hora }] }.
// Pide: base-horario (Tareas: tu trabajo y comidas), calendario-items (feriados),
//       revision-ultima y habitos-de-area (Tareas), gastos-por-persona (Finanzas).
// Da:   familia-semana { lunes } y familia-guardar-semana (la revisión del viernes).
// Rutas: #/familia (semana, con las comidas adentro; #/familia/comidas lleva a lo mismo)
// ─────────────────────────────────────────────────────────────

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DIAS_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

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
const lunesDe = (s = hoyISO()) => { const f = new Date(`${s}T12:00`); return sumar(s, -((f.getDay() + 6) % 7)); };
const plata = (n) => `$ ${Math.round(n || 0).toLocaleString('es-AR')}`;
const horaOk = (x) => /^\d{1,2}:\d{2}$/.test(String(x).trim());
const normHora = (x) => String(x).trim().padStart(5, '0');

const CONFIG_INICIAL = {
  pareja: 'Paula', bebe: 'Axel', tel: '',
  jardin: { dias: [0, 1, 2, 3, 4], entrada: '08:00', salida: '17:00', viaje: 15 },
  siLosDos: 'pareja', personas: [],
  mensaje: { hora: '07:00', jardin: true, comida: true, trabajo: true, gastos: true },
  avisos: { dejar: 20, cuidar: 30 },
};
const COMODINES = ['Fideos con manteca y queso', 'Huevos revueltos con tostadas', 'Tarta comprada'];

// ── Estado de la pantalla (lo cargado y la semana que se mira) ──
const S = { lunes: lunesDe(), cfg: structuredClone(CONFIG_INICIAL), cfgId: null, semanas: [], sinclase: [], comidas: [], base: null, feriados: {} };
let repintar = () => {};
let det = null;

async function pedir(ctx, accion, datos, sino = null) {
  try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; }
}

async function cargar(ctx) {
  const [cfgs, semanas, sinclase, comidas] = await Promise.all(['config', 'semanas', 'sinclase', 'comidas'].map(n => ctx.datos(n).listar()));
  const c = cfgs[0];
  S.cfg = { ...structuredClone(CONFIG_INICIAL), ...(c || {}), jardin: { ...CONFIG_INICIAL.jardin, ...(c?.jardin || {}) }, mensaje: { ...CONFIG_INICIAL.mensaje, ...(c?.mensaje || {}) }, avisos: { ...CONFIG_INICIAL.avisos, ...(c?.avisos || {}) } };
  S.cfgId = c?.id || null;
  S.semanas = semanas; S.sinclase = sinclase.filter(x => !x.borrado); S.comidas = comidas.filter(x => !x.borrado);
  S.base = await pedir(ctx, 'base-horario', {}, null);
  // Feriados de las semanas que se miran (vienen de Google Calendar, por Tareas).
  const desde = sumar(lunesDe(), -7), hasta = sumar(lunesDe(), 27);
  const items = (await pedir(ctx, 'calendario-items', { desde, hasta, repetidas: false }, [])) || [];
  S.feriados = {};
  for (const x of items) if (x.tipo === 'fer') S.feriados[x.fecha] = x.titulo;
}
async function guardarConfig(ctx, cambios) {
  Object.assign(S.cfg, cambios);
  if (S.cfgId) await ctx.datos('config').actualizar(S.cfgId, cambios);
  else S.cfgId = await ctx.datos('config').crear({ ...S.cfg, ...cambios });
}
const semanaDe = (lunes) => S.semanas.find(x => x.lunes === lunes) || null;
async function guardarSemana(ctx, lunes, cambios) {
  const s = semanaDe(lunes);
  if (s) { Object.assign(s, cambios); await ctx.datos('semanas').actualizar(s.id, cambios); return; }
  const nueva = { lunes, turnos: Array.from({ length: 7 }, () => ({})), yo: Array.from({ length: 7 }, () => null), menu: Array.from({ length: 7 }, () => ['', '']), manual: {}, especiales: {}, ...cambios };
  nueva.id = await ctx.datos('semanas').crear(nueva);
  S.semanas.push(nueva);
}

// ── La lógica: quién puede a qué hora ──
const pareja = () => S.cfg.pareja || 'Tu pareja';
const bebe = () => S.cfg.bebe || 'el bebé';
const traslado = () => Number(S.base?.trabajo?.traslado) || 30;
function trabajoYo(lunes, i) {
  const w = S.base?.trabajo;
  const o = semanaDe(lunes)?.yo?.[i] || null;
  if (o?.no) return {};
  const base = w && w.dias.includes(i) ? { desde: w.desde, hasta: w.hasta } : {};
  const r = { ...base, ...(o?.desde ? { desde: o.desde, hasta: o.hasta } : {}) };
  return r.desde ? { ...r, home: !!o?.home } : {};
}
const turnoPareja = (lunes, i) => semanaDe(lunes)?.turnos?.[i] || {};
const ocupadaPareja = (lunes, i, min) => { const t = turnoPareja(lunes, i); return !!t.desde && min >= aMin(t.desde) - 30 && min <= aMin(t.hasta) + 30; };
const ocupadoVos = (lunes, i, min) => { const w = trabajoYo(lunes, i); return !!w.desde && !w.home && min >= aMin(w.desde) - traslado() && min <= aMin(w.hasta) + traslado(); };
function quien(lunes, i, min) {
  const p = !ocupadaPareja(lunes, i, min), v = !ocupadoVos(lunes, i, min);
  const esp = semanaDe(lunes)?.especiales?.[i];
  if (p && v) return S.cfg.siLosDos === 'vos' ? 'vos' : S.cfg.siLosDos === 'alternar' ? (i % 2 ? 'vos' : 'pareja') : 'pareja';
  if (p) return 'pareja';
  if (v) return 'vos';
  return esp ? `esp:${esp}` : 'nadie';
}
const horaComida = (k) => (S.base?.comidas?.find(c => c.id === (k ? 'cena' : 'almuerzo'))?.hora) || (k ? '21:00' : '13:00');
function comeAfuera(lunes, i, k, q) {
  const m = semanaDe(lunes)?.manual?.[`${i}-${k}-${q}`];
  if (m) return m === 'afuera';
  const w = q === 'vos' ? trabajoYo(lunes, i) : turnoPareja(lunes, i);
  if (!w.desde || w.home) return false;
  const x = aMin(horaComida(k));
  return x >= aMin(w.desde) && x < aMin(w.hasta);
}
// La semana armada: un objeto por día con todo lo que se ve.
function semana(lunes = S.lunes) {
  const J = S.cfg.jardin;
  return DIAS.map((nombre, i) => {
    const fecha = sumar(lunes, i);
    const feriado = S.feriados[fecha] || '';
    const sinClase = S.sinclase.find(x => x.fecha === fecha)?.motivo || '';
    const hayJardin = J.dias.includes(i) && !feriado && !sinClase;
    const sem = semanaDe(lunes);
    const d = { i, nombre, num: Number(fecha.slice(8)), fecha, lunes, feriado, sinClase, hayJardin, turno: turnoPareja(lunes, i), yo: trabajoYo(lunes, i),
      menu: sem?.menu?.[i] || ['', ''], afuera: [0, 1].map(k => ['vos', 'pareja'].filter(q => comeAfuera(lunes, i, k, q))), cargada: !!sem };
    if (hayJardin) {
      d.deja = quien(lunes, i, aMin(J.entrada) - J.viaje);
      d.retira = quien(lunes, i, aMin(J.salida) - J.viaje);
    } else if (J.dias.includes(i)) {
      const libreP = !ocupadaPareja(lunes, i, aMin(J.entrada)) && !ocupadaPareja(lunes, i, aMin(J.salida));
      const libreV = !ocupadoVos(lunes, i, aMin(J.entrada)) && !ocupadoVos(lunes, i, aMin(J.salida));
      const esp = sem?.especiales?.[i];
      d.cuida = libreP ? 'pareja' : libreV ? 'vos' : (esp ? `esp:${esp}` : 'nadie');
    }
    // Lo elegido a mano en el detalle del día manda sobre lo calculado.
    d.auto = { deja: d.deja, retira: d.retira, cuida: d.cuida };
    const asg = sem?.asignado?.[i] || {};
    for (const r of ['deja', 'retira', 'cuida']) if (d[r] && asg[r]) d[r] = asg[r];
    d.sale = sem?.sale?.[i] || {};
    return d;
  });
}
// A qué hora sale de casa para dejarlo o retirarlo.
const momentoDe = (rol) => rol === 'deja' ? aMin(S.cfg.jardin.entrada) - S.cfg.jardin.viaje : aMin(S.cfg.jardin.salida) - S.cfg.jardin.viaje;
const ocupadoEn = (q, lunes, i, min) => q === 'vos' ? ocupadoVos(lunes, i, min) : q === 'pareja' ? ocupadaPareja(lunes, i, min) : false;
// Si el que lo deja/retira trabaja a esa hora: deja → entra más tarde; retira → sale antes. Hora sugerida.
function horaSugerida(rol, q) {
  const margen = q === 'vos' ? traslado() : 30;
  return rol === 'deja' ? aHora(aMin(S.cfg.jardin.entrada) + margen) : aHora(momentoDe('retira') - margen);
}
const textoSale = (d, rol) => d.sale?.[rol] && (d[rol] === 'vos' || d[rol] === 'pareja') ? `${rol === 'deja' ? 'entra' : 'sale'} ${corta(d.sale[rol])}` : '';
const nombreDe = (x) => x === 'vos' ? 'Vos' : x === 'pareja' ? pareja() : x === 'nadie' ? 'Nadie puede' : String(x).slice(4);
const claseDe = (x) => x === 'vos' ? 'a' : x === 'nadie' ? 'r' : String(x).startsWith('esp:') ? 'v' : 'g';

// Lo que este módulo manda a Tareas: de hoy en adelante, esta semana y la que viene (si está cargada).
function tareasDeFamilia() {
  const out = [];
  const hoy = hoyISO();
  const A = S.cfg.avisos, J = S.cfg.jardin;
  const conAviso = (fecha, hora, min) => (hora && min ? `${fecha}T${aHora(aMin(hora) - min)}` : '');
  for (const lunes of [lunesDe(), sumar(lunesDe(), 7)]) {
    if (lunes !== lunesDe() && !semanaDe(lunes)) continue;
    const sem = semana(lunes);
    for (const d of sem) {
      if (d.fecha < hoy) continue;
      if (S.cfg.mensaje.hora) out.push({ clave: `familia:msj:${d.fecha}`, titulo: `Mandarle el resumen del día a ${pareja()}`, fecha: d.fecha, hora: S.cfg.mensaje.hora, duracion: 5, notas: mensaje(d), enlace: 'familia' });
      if (d.deja === 'vos') { const h = aHora(aMin(J.entrada) - J.viaje); out.push({ clave: `familia:deja:${d.fecha}`, titulo: `Dejar a ${bebe()} en el jardín`, fecha: d.fecha, hora: h, duracion: 30, recordatorio: conAviso(d.fecha, h, A.dejar) }); }
      if (d.retira === 'vos') { const h = aHora(aMin(J.salida) - J.viaje); out.push({ clave: `familia:retira:${d.fecha}`, titulo: `Retirar a ${bebe()} del jardín`, fecha: d.fecha, hora: h, duracion: 30, recordatorio: conAviso(d.fecha, h, A.dejar) }); }
      if (d.deja === 'vos' && d.sale.deja) out.push({ clave: `familia:entra:${d.fecha}`, titulo: `Entrar más tarde al trabajo (${corta(d.sale.deja)}): dejás a ${bebe()}`, fecha: d.fecha, hora: '', duracion: 5 });
      if (d.retira === 'vos' && d.sale.retira) out.push({ clave: `familia:sale:${d.fecha}`, titulo: `Salir antes del trabajo para retirar a ${bebe()}`, fecha: d.fecha, hora: d.sale.retira, duracion: 5, aviso: true, recordatorio: conAviso(d.fecha, d.sale.retira, 15) });
      if (d.cuida === 'vos') out.push({ clave: `familia:cuida:${d.fecha}`, titulo: `Cuidar a ${bebe()} (no hay jardín)`, fecha: d.fecha, hora: J.entrada, duracion: aMin(J.salida) - aMin(J.entrada), aviso: true, recordatorio: conAviso(d.fecha, J.entrada, A.cuidar) });
      const esp = [d.deja, d.retira, d.cuida].find(x => String(x).startsWith('esp:'));
      if (esp) out.push({ clave: `familia:confirmar:${d.fecha}`, titulo: `Confirmar con ${esp.slice(4)}: ${d.cuida ? 'cuida' : 'retira'} a ${bebe()} el ${DIAS_LARGO[d.i]}`, fecha: d.fecha > hoy ? sumar(d.fecha, -1) < hoy ? hoy : sumar(d.fecha, -1) : hoy, hora: '', duracion: 5 });
      // Comidas: lo que hay que hacer antes (si alguien come en casa).
      d.menu.forEach((plato, k) => {
        if (!plato || d.afuera[k].length >= 2) return;
        const r = S.comidas.find(x => x.n === plato);
        for (const a of r?.antes || []) {
          const f = sumar(d.fecha, Number(a.dia) || 0);
          if (f < hoy) continue;
          out.push({ clave: `familia:comida:${d.fecha}:${k}:${a.t}`, titulo: `${a.t} (${k ? 'cena' : 'almuerzo'} del ${DIAS_LARGO[d.i]})`, fecha: f, hora: a.hora || '', duracion: 15 });
        }
      });
    }
  }
  // Cada tarea queda oculta hasta su día (como "Ocultar hasta ese día"): así no tenés
  // toda la semana a la vista; antes se ven solo en "programadas".
  return out.map(t => ({ ...t, inicio: t.fecha }));
}

// El mensaje del día para la pareja (se manda a mano por WhatsApp).
function mensaje(d) {
  const M = S.cfg.mensaje, J = S.cfg.jardin;
  const yo = (x) => (x === 'vos' ? 'yo' : x === 'pareja' ? 'vos' : nombreDe(x));
  const L = [`¡Hola! Resumen de hoy (${DIAS_LARGO[d.i]} ${d.num}):`];
  if (M.jardin) {
    const ext = (rol) => { if (!textoSale(d, rol)) return ''; const yoMismo = d[rol] === 'vos'; return rol === 'deja' ? ` (${yoMismo ? 'entro' : 'entrás'} ${corta(d.sale.deja)} al trabajo)` : ` (${yoMismo ? 'salgo' : 'salís'} ${corta(d.sale.retira)} del trabajo)`; };
    if (d.hayJardin) L.push(`• Jardín ${corta(J.entrada)} a ${corta(J.salida)}. Lo deja: ${yo(d.deja)}${ext('deja')}. Lo retira: ${yo(d.retira)}${ext('retira')}.`);
    else if (d.cuida) L.push(`• Hoy no hay jardín (${d.feriado || d.sinClase}). Lo cuida: ${yo(d.cuida)}.`);
  }
  if (M.comida && (d.menu[0] || d.menu[1])) {
    const plato = (k) => { const a = d.afuera[k]; if (a.length >= 2) return 'comemos afuera'; const p = (d.menu[k] || 'a definir').toLowerCase(); return a.length ? `${p} (${a[0] === 'vos' ? 'yo como afuera' : 'vos comés afuera'})` : p; };
    L.push(`• Almuerzo: ${plato(0)}. Cena: ${plato(1)}.`);
  }
  if (M.trabajo && d.yo.desde) L.push(d.yo.home ? `• Hoy hago home office (${corta(d.yo.desde)} a ${corta(d.yo.hasta)}): estoy en casa.` : `• Yo trabajo de ${corta(d.yo.desde)} a ${corta(d.yo.hasta)}.`);
  if (M.gastos) L.push('• Si gastás algo, pasame cuánto y en qué así lo anoto.');
  return L.join('\n');
}
const linkWhatsApp = (texto) => `https://wa.me/${String(S.cfg.tel || '').replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;

// ── Piezas chicas ──
const fila = (h, { izq = null, tit, sub = '', der = null, alTocar = null, clase = '' }) =>
  h(alTocar ? 'button' : 'div', { class: `fa-fila ${clase}`.trim(), type: alTocar ? 'button' : null, onclick: alTocar },
    izq, h('span', { class: 'fa-tx' }, tit, sub ? h('small', {}, sub) : null), der);
const tag = (h, t, c = 'g') => h('span', { class: `fa-tag ${c}` }, t);
const quienTag = (h, x) => tag(h, nombreDe(x), claseDe(x));
const fechaLarga = (s) => new Date(`${s}T12:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

function abrirDetalle(ctx, titulo, contenido) {
  const { h } = ctx;
  if (!det) det = ctx.molde.detalle({ clave: 'familia', titulo: '', etiqueta: 'Detalle' });
  det.ponerTitulo(titulo);
  det.cuerpo.replaceChildren(h('div', { class: 'fa-det' }, contenido));
  det.abrir(document.querySelector('#pantalla > .mo'));
}

// ── Semana ──
function textoPlato(h, d, k) {
  const a = d.afuera[k];
  if (a.length >= 2) return h('span', {}, h('i', { class: 'fa-afuera' }, 'Los dos comen afuera'));
  if (!d.menu[k]) return h('span', { class: 'suave' }, '—');
  const r = S.comidas.find(x => x.n === d.menu[k]);
  return h('span', {}, r?.comodin ? h('b', { class: 'fa-comodin' }, '★ ') : null, d.menu[k], a.length ? h('em', { class: 'fa-afuera' }, ` · ${a[0] === 'vos' ? 'Matías' : pareja()} afuera`) : null);
}
function tarjetaDia(ctx, d) {
  const { h } = ctx;
  const hoy = d.fecha === hoyISO();
  const t = d.turno;
  const sinJ = !d.hayJardin && S.cfg.jardin.dias.includes(d.i);
  const falta = [d.deja, d.retira, d.cuida].some(x => x === 'nadie');
  const par = (et, cont) => h('div', { class: 'fa-par' }, h('small', {}, et), cont);
  return h('div', { class: `fa-dia${hoy ? ' fa-hoy' : ''}${sinJ ? ' fa-sinj' : ''}${falta ? ' fa-falta' : ''}`, role: 'button', tabindex: '0', title: 'Horarios y mensaje del día', onclick: () => verDia(ctx, d) },
    h('div', { class: 'fa-dia-cab' }, h('b', {}, d.nombre), h('span', {}, String(d.num)), hoy ? tag(h, 'hoy', 'a') : null),
    par(`Trabajo ${pareja()}`, h('span', { class: t.desde ? '' : 'suave' }, t.desde ? `${corta(t.desde)} a ${corta(t.hasta)}` : (d.cargada ? 'No trabaja' : 'Sin cargar'))),
    par('Trabajo Matías', h('span', { class: d.yo.desde ? '' : 'suave' }, d.yo.desde ? `${corta(d.yo.desde)} a ${corta(d.yo.hasta)}` : 'No trabaja', d.yo.home ? h('em', { class: 'fa-home' }, ' · home office') : null)),
    sinJ ? par('Jardín', h('span', { class: 'fa-sinj-tx' }, d.feriado ? `Feriado · ${d.feriado}` : `Sin clase · ${d.sinClase}`)) : null,
    d.hayJardin ? par(`Deja ${bebe()}`, h('span', { class: 'fa-quien' }, quienTag(h, d.deja), textoSale(d, 'deja') ? h('small', {}, textoSale(d, 'deja')) : null)) : null,
    d.hayJardin ? par(`Retira ${bebe()}`, h('span', { class: 'fa-quien' }, quienTag(h, d.retira), textoSale(d, 'retira') ? h('small', {}, textoSale(d, 'retira')) : null)) : null,
    d.cuida ? par(`Cuida a ${bebe()}`, quienTag(h, d.cuida)) : null,
    // Almuerzo y cena abajo de todo, alineados entre los 7 días; se eligen tocándolos.
    h('div', { class: 'fa-dia-comidas' }, [0, 1].map(k => h('button', { type: 'button', class: 'fa-par fa-plato-dia', title: `Elegir ${k ? 'la cena' : 'el almuerzo'}`,
      onclick: (e) => { e.stopPropagation(); elegirPlato(ctx, d, k, opcionesComida(k)); } }, h('small', {}, k ? 'Cena' : 'Almuerzo'), textoPlato(h, d, k)))));
}

// Horario de trabajo de un día: solo las horas (o "no trabaja"); el tuyo también con home office.
function horasDe(ctx, d, quienEs) {
  const { h } = ctx;
  const esYo = quienEs === 'yo';
  const w = esYo ? d.yo : d.turno;
  const guardar = async (nuevo) => {
    const sem = semanaDe(d.lunes);
    if (esYo) { const yo = [...(sem?.yo || Array.from({ length: 7 }, () => null))]; yo[d.i] = nuevo; await guardarSemana(ctx, d.lunes, { yo }); }
    else { const turnos = [...(sem?.turnos || Array.from({ length: 7 }, () => ({})))]; turnos[d.i] = nuevo; await guardarSemana(ctx, d.lunes, { turnos }); }
    await cambioDia(ctx, d);
  };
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
async function cambioDia(ctx, d) { sincronizar(ctx); await repintar(); verDia(ctx, semana(d.lunes)[d.i]); }

// Quién deja / retira / cuida ese día: Automático, Matías, Paula o una persona de confianza.
// Si el elegido trabaja a esa hora, entra más tarde (deja) o sale antes (retira), con hora editable.
function quienDe(ctx, d, rol) {
  const { h } = ctx;
  const sem = semanaDe(d.lunes);
  const manual = sem?.asignado?.[d.i]?.[rol] || '';
  const titulo = { deja: `Deja a ${bebe()}`, retira: `Retira a ${bebe()}`, cuida: `Cuida a ${bebe()} (no hay jardín)` }[rol];
  const guardar = async (q, hora) => {
    const asignado = { ...(sem?.asignado || {}) }; asignado[d.i] = { ...(asignado[d.i] || {}) };
    const sale = { ...(sem?.sale || {}) }; sale[d.i] = { ...(sale[d.i] || {}) };
    if (q) asignado[d.i][rol] = q; else delete asignado[d.i][rol];
    if (hora) sale[d.i][rol] = hora; else delete sale[d.i][rol];
    await guardarSemana(ctx, d.lunes, { asignado, sale });
    await cambioDia(ctx, d);
  };
  const elegir = (q) => {
    if (rol === 'cuida' || !(q === 'vos' || q === 'pareja')) return guardar(q, '');
    // Trabaja a esa hora → propone la hora de salida (o de entrada) y se puede cambiar.
    return guardar(q, ocupadoEn(q, d.lunes, d.i, momentoDe(rol)) ? horaSugerida(rol, q) : '');
  };
  const opciones = [['', `Automático (${nombreDe(d.auto[rol])})`], ['vos', 'Matías'], ['pareja', pareja()], ...S.cfg.personas.map(p => [`esp:${p.n}`, p.n])];
  const q = d[rol];
  const choca = !!d.sale?.[rol];
  const hora = (v) => h('input', { class: 'fa-in fa-in-hora', value: v, inputmode: 'numeric', maxlength: 5,
    onchange: (e) => { if (horaOk(e.target.value)) guardar(manual || q, normHora(e.target.value)); else { e.target.value = v; ctx.aviso('Escribí la hora así: 16:30'); } } });
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, titulo),
    h('div', { class: 'fa-chips' }, opciones.map(([v, t]) => h('button', { type: 'button', class: `fa-chip${manual === v ? ' on' : ''}`, onclick: () => elegir(v) }, t))),
    q === 'nadie' ? h('p', { class: 'fa-nota fa-rojo' }, `Ninguno de los dos está libre a esa hora. Elegí quién: si es Matías o ${pareja()}, ${rol === 'deja' ? 'entra más tarde al trabajo' : 'sale antes del trabajo'}.`) : null,
    choca && (q === 'vos' || q === 'pareja') ? h('div', { class: 'fa-turno-ed' }, h('span', {}, `${q === 'vos' ? 'Matías' : pareja()} ${rol === 'deja' ? 'entra al trabajo a las' : 'sale del trabajo a las'}`), hora(d.sale[rol]),
      h('button', { type: 'button', class: 'fa-quitar', title: 'No hace falta', onclick: () => guardar(manual || q, '') }, '×')) : null,
    q && String(q).startsWith('esp:') ? h('p', { class: 'fa-nota' }, `Se te crea la tarea "Confirmar con ${String(q).slice(4)}".`) : null);
}

// Almuerzo o cena del día: qué se come y quién come en casa.
function comidaDe(ctx, d, k) {
  const { h } = ctx;
  const lista = opcionesComida(k);
  const elegir = async (n) => {
    const menu = (semanaDe(d.lunes)?.menu || Array.from({ length: 7 }, () => ['', ''])).map(x => [...x]);
    menu[d.i][k] = n;
    await guardarSemana(ctx, d.lunes, { menu });
    await cambioDia(ctx, d);
  };
  const sel = h('select', { class: 'fa-in', onchange: (e) => elegir(e.target.value) },
    h('option', { value: '' }, '— Sin elegir —'),
    lista.filter(r => r.comodin).map(r => h('option', { value: r.n, selected: r.n === d.menu[k] }, `★ ${r.n}`)),
    lista.filter(r => !r.comodin).map(r => h('option', { value: r.n, selected: r.n === d.menu[k] }, r.n)));
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, k ? 'Cena' : 'Almuerzo'), sel,
    ...[['vos', 'Matías'], ['pareja', pareja()]].map(([q, n]) => {
      const afuera = comeAfuera(d.lunes, d.i, k, q), clave = `${d.i}-${k}-${q}`;
      return h('div', { class: 'fa-fila chica' }, h('span', { class: 'fa-tx' }, n),
        h('span', { class: 'seg-vis fa-seg' }, [['casa', 'Casa'], ['afuera', 'Afuera']].map(([v, t]) => h('button', { type: 'button', class: (v === 'afuera') === afuera ? 'activo' : '',
          onclick: async () => { await guardarSemana(ctx, d.lunes, { manual: { ...(semanaDe(d.lunes)?.manual || {}), [clave]: v } }); await cambioDia(ctx, d); } }, t))));
    }),
    d.afuera[k].length >= 2 ? h('p', { class: 'fa-nota' }, 'Nadie come en casa: no se prepara nada.') : null);
}

// ¿Hay jardín ese día? (los feriados vienen solos; un día sin clase se marca acá o en "Días sin jardín").
function jardinDe(ctx, d) {
  const { h } = ctx;
  if (!S.cfg.jardin.dias.includes(d.i)) return null;
  if (d.feriado) return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, 'Jardín'), h('p', { class: 'fa-nota' }, `Feriado: ${d.feriado}. No hay jardín.`));
  const sc = S.sinclase.find(x => x.fecha === d.fecha);
  const cambiar = async () => {
    if (sc) await ctx.datos('sinclase').actualizar(sc.id, { borrado: true });
    else await ctx.datos('sinclase').crear({ fecha: d.fecha, motivo: 'Sin clase' });
    await recargar(ctx); sincronizar(ctx); verDia(ctx, semana(d.lunes)[d.i]);
  };
  return h('div', { class: 'fa-trab' }, h('h4', { class: 'fa-h4' }, 'Jardín'),
    h('label', { class: 'fa-sw' }, h('button', { type: 'button', role: 'switch', 'aria-checked': String(!!sc), class: `fa-switch${sc ? ' on' : ''}`, onclick: cambiar }), sc && sc.motivo !== 'Sin clase' ? `No hay clase (${sc.motivo})` : 'No hay clase ese día'));
}

// Ventana de un día: todo lo que se ve en la tarjeta se cambia acá, más el mensaje para la pareja.
function verDia(ctx, d) {
  const { h } = ctx;
  const msj = mensaje(d);
  abrirDetalle(ctx, `${DIAS_LARGO[d.i][0].toUpperCase()}${DIAS_LARGO[d.i].slice(1)} ${d.num}`, [
    horasDe(ctx, d, 'pareja'),
    horasDe(ctx, d, 'yo'),
    jardinDe(ctx, d),
    d.hayJardin ? quienDe(ctx, d, 'deja') : null,
    d.hayJardin ? quienDe(ctx, d, 'retira') : null,
    d.cuida ? quienDe(ctx, d, 'cuida') : null,
    comidaDe(ctx, d, 0),
    comidaDe(ctx, d, 1),
    h('h4', { class: 'fa-h4' }, `Mensaje para ${pareja()}`),
    h('div', { class: 'fa-wa' }, msj),
    h('a', { class: 'fa-boton-wa', href: linkWhatsApp(msj), target: '_blank', rel: 'noopener' }, ctx.icono('mensaje'), 'Abrir WhatsApp con el mensaje'),
    h('p', { class: 'fa-nota' }, S.cfg.tel ? `Se abre el chat con ${pareja()}: lo mandás vos.` : `Cargá el WhatsApp de ${pareja()} en Configuración › Familia para que se abra su chat directo.`),
  ].filter(Boolean));
}

async function vistaSemana(ctx) {
  const { h, molde: M } = ctx;
  const sem = semana();
  const J = S.cfg.jardin;
  const esta = S.lunes === lunesDe();
  const p1 = M.panel({ titulo: esta ? 'Esta semana' : `Semana del ${sem[0].num}`, sub: `${sem[0].num} al ${sem[6].num} · jardín ${corta(J.entrada)} a ${corta(J.salida)} · tocá un día para sus horarios y su mensaje`, ancho: 8, alto: 3,
    enlace: { texto: 'Horario del jardín', href: '#/ajustes/familia' },
    extra: h('span', { class: 'fa-ley' }, tag(h, 'Vos', 'a'), tag(h, pareja(), 'g'), tag(h, 'Caso especial', 'v'), tag(h, 'Falta alguien', 'r')),
    cuerpo: h('div', { class: 'fa-semana' }, sem.map(x => tarjetaDia(ctx, x))), claseCuerpo: 'fa-llena' });

  // Lo que se pide a otros módulos va llegando: cada panel se completa cuando lo tiene.
  const cRev = h('div', {}, h('p', { class: 'fa-nota' }, 'Cargando…'));
  const cGas = h('div', {}, h('p', { class: 'fa-nota' }, 'Cargando…'));
  const cHab = h('div', {}, h('p', { class: 'fa-nota' }, 'Cargando…'));
  pedir(ctx, 'revision-ultima', {}).then(R => {
    if (!R) { cRev.replaceChildren(h('p', { class: 'fa-nota' }, 'Todavía no hiciste ninguna revisión. Se hace el viernes desde Tareas › Semana › Revisión.')); return; }
    cRev.replaceChildren(h('div', { class: 'fa-rev-top' }, h('b', {}, `${R.sistema} %`), h('span', {}, `seguiste el sistema (semana del ${Number(R.lunes.slice(8))})`)),
      h('div', { class: 'fa-rev-sec' }, (R.sectores || []).map(([n, v]) => h('div', {}, h('small', {}, n), h('span', { class: 'fa-mini' }, h('i', { style: `width:${v || 0}%` })), h('b', {}, `${v ?? '—'} %`)))),
      ...[['Funcionó', R.funciono, 'v'], ['No funcionó', R.noFunciono, 'r'], ['Esta semana cambiás', R.cambio, 'a']].map(([t, x, c]) => h('div', { class: `fa-rev-q ${c}` }, h('small', {}, t), h('span', {}, x || '—'))));
  });
  pedir(ctx, 'gastos-por-persona', { desde: S.lunes, hasta: sumar(S.lunes, 6) }).then(G => {
    if (!G) { cGas.replaceChildren(h('p', { class: 'fa-nota' }, 'Finanzas no está disponible.')); return; }
    const tot = (G.vos || 0) + (G.pareja || 0) + (G.familia || 0);
    cGas.replaceChildren(h('div', { class: 'fa-totales chico' }, [['vos', 'Vos', 'a'], ['pareja', pareja(), 'g'], ['familia', 'Familia', 'v']].map(([k, n, c]) => h('div', { class: `fa-total ${c}` }, h('small', {}, n), h('b', {}, plata(G[k]))))),
      tot ? h('div', { class: 'fa-barra' }, [['vos', 'a'], ['pareja', 'g'], ['familia', 'v']].map(([k, c]) => h('span', { class: c, style: `flex:${G[k] || 0}` }))) : h('p', { class: 'fa-nota' }, 'Sin gastos esta semana.'));
  });
  pedir(ctx, 'habitos-de-area', { nombre: 'Familia' }, []).then(L => {
    cHab.replaceChildren(...(L?.length ? L.map(x => h('div', { class: 'fa-hab' }, h('span', { class: 'fa-tx' }, x.titulo, h('small', {}, x.racha ? `racha de ${x.racha} día${x.racha > 1 ? 's' : ''}` : 'sin racha')),
      h('span', { class: 'fa-puntos' }, x.dias.map(v => h('i', { class: v ? 'si' : 'no' })))))
      : [h('p', { class: 'fa-nota' }, 'Los hábitos de la familia son tareas del área Familia que se repiten, con "Es un hábito" marcado.')]));
  });
  const p2 = M.panel({ titulo: 'Resumen del viernes', ancho: 4, alto: 1, cuerpo: cRev });
  const pCom = panelComidas(ctx, 4, 1);
  const p3 = M.panel({ titulo: 'Gastos de la semana', sub: 'Se cargan en Finanzas', enlace: { texto: 'Finanzas', href: '#/finanzas' }, ancho: 4, alto: 1, cuerpo: cGas });
  const p4 = M.panel({ titulo: 'Hábitos de la familia', sub: 'Se marcan solos al completar su tarea', ancho: 4, alto: 1, cuerpo: cHab });

  const hoy = hoyISO();
  const sinJardin = [...Object.entries(S.feriados).map(([f, n]) => ({ f, n, auto: true })), ...S.sinclase.map(x => ({ f: x.fecha, n: x.motivo, auto: false, id: x.id }))]
    .filter(x => x.f >= hoy).sort((a, b) => a.f.localeCompare(b.f)).slice(0, 6);
  const p5 = M.panel({ titulo: 'Días sin jardín', sub: 'Los feriados llegan solos; los días sin clase los cargás vos', enlace: { texto: 'Agregar', alTocar: () => agregarSinClase(ctx) }, ancho: 4, alto: 1,
    cuerpo: sinJardin.length ? sinJardin.map(x => fila(h, { tit: x.n, sub: fechaLarga(x.f), der: x.auto ? tag(h, 'feriado') : h('button', { type: 'button', class: 'fa-quitar', title: 'Quitar', 'aria-label': `Quitar ${x.n}`, onclick: async (e) => { e.stopPropagation(); await ctx.datos('sinclase').actualizar(x.id, { borrado: true }); await recargar(ctx); } }, '×'), clase: 'chica' }))
      : [h('p', { class: 'fa-nota' }, 'Ninguno a la vista.')] });
  const tareas = tareasDeFamilia().filter(x => !x.clave.includes(':msj:') && x.fecha <= sumar(S.lunes, 6) && x.fecha >= S.lunes);
  const p6 = M.panel({ titulo: 'Ya está en Tareas', sub: `${tareas.length} cosa${tareas.length === 1 ? '' : 's'} te toca${tareas.length === 1 ? '' : 'n'} esta semana, con lo que hay que preparar antes de comer`, enlace: { texto: 'Ver', href: '#/tareas/proximos' }, ancho: 4, alto: 1,
    cuerpo: tareas.length ? tareas.map(x => fila(h, { tit: x.titulo, sub: `${DIAS[(new Date(`${x.fecha}T12:00`).getDay() + 6) % 7]} ${Number(x.fecha.slice(8))}${x.hora ? ` · ${x.hora}` : ''}`, clase: 'chica' }))
      : [h('p', { class: 'fa-nota' }, 'Esta semana no te toca nada de la familia.')] });
  return { paneles: [p1, p2, pCom, p3, p4, p5, p6], filas: 4 };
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

const opcionesComida = (k) => S.comidas.filter(r => r.momento === 'a' || r.momento === (k ? 'n' : 'm'));
// ── Comidas: elegir las de la semana, lo que hay que hacer antes y el listado de todas ──
function panelComidas(ctx, ancho, alto) {
  const { h, molde: M } = ctx;
  const MOM = { m: 'almuerzo', n: 'cena', a: 'cualquiera' };
  const repetir = async () => { const ant = semanaDe(sumar(S.lunes, -7)); if (!ant?.menu) { ctx.aviso('La semana pasada no tiene comidas cargadas'); return; } await guardarSemana(ctx, S.lunes, { menu: ant.menu.map(x => [...x]) }); sincronizar(ctx); repintar(); ctx.aviso('Mismas comidas que la semana pasada'); };
  return M.panel({ titulo: 'Todas las comidas', sub: `${S.comidas.length} en el listado · tocá una para editarla`, enlace: { texto: 'Nueva', alTocar: () => editarComida(ctx, null) }, ancho, alto,
    arriba: h('div', { class: 'fa-chips' },
      h('button', { type: 'button', class: 'fa-chip', onclick: repetir }, '↻ Repetir las comidas de la semana pasada'),
      S.comidas.some(r => r.comodin) ? null : h('button', { type: 'button', class: 'fa-chip', onclick: async () => { for (const n of COMODINES) await ctx.datos('comidas').crear({ n, momento: 'a', comodin: true, antes: [] }); await recargar(ctx); } }, '+ Comodines sugeridos')),
    cuerpo: S.comidas.length ? [...S.comidas].sort((a, b) => Number(!!a.comodin) - Number(!!b.comodin) || a.n.localeCompare(b.n)).map(r => fila(h, { tit: r.n, sub: r.antes?.length ? r.antes.map(a => `${a.t} (${Number(a.dia) ? 'el día anterior' : 'el mismo día'}${a.hora ? `, ${a.hora}` : ''})`).join(' · ') : 'No hay que hacer nada antes',
      der: r.comodin ? tag(h, '★ comodín', 'a') : tag(h, MOM[r.momento] || 'cualquiera'), alTocar: () => editarComida(ctx, r), clase: 'chica' }))
      : [h('p', { class: 'fa-nota' }, 'Cargá las comidas que suelen hacer con "Nueva".')] });
}

function elegirPlato(ctx, d, k, lista) {
  const { h } = ctx;
  const elegir = async (n) => {
    const menu = (semanaDe(d.lunes)?.menu || Array.from({ length: 7 }, () => ['', ''])).map(x => [...x]);
    menu[d.i][k] = n;
    await guardarSemana(ctx, d.lunes, { menu });
    sincronizar(ctx); det?.cerrar(); repintar();
  };
  abrirDetalle(ctx, `${k ? 'Cena' : 'Almuerzo'} del ${DIAS_LARGO[d.i]} ${d.num}`, [
    h('h4', { class: 'fa-h4' }, '¿Quién come en casa?'),
    ...[['vos', 'Matías'], ['pareja', pareja()]].map(([q, n]) => {
      const afuera = comeAfuera(d.lunes, d.i, k, q), clave = `${d.i}-${k}-${q}`;
      const manual = semanaDe(d.lunes)?.manual?.[clave];
      return h('div', { class: 'fa-fila' }, h('span', { class: 'fa-tx' }, n, h('small', {}, manual ? 'lo cambiaste a mano' : 'según su horario de trabajo')),
        h('span', { class: 'seg-vis fa-seg' }, [['casa', 'Casa'], ['afuera', 'Afuera']].map(([v, t]) => h('button', { type: 'button', class: (v === 'afuera') === afuera ? 'activo' : '',
          onclick: async () => { await guardarSemana(ctx, d.lunes, { manual: { ...(semanaDe(d.lunes)?.manual || {}), [clave]: v } }); sincronizar(ctx); await repintar(); elegirPlato(ctx, semana(d.lunes)[d.i], k, lista); } }, t))));
    }),
    h('p', { class: 'fa-nota' }, d.afuera[k].length >= 2 ? 'Nadie come en casa: no se prepara nada ni se crean tareas.' : 'Lo que haya que hacer antes se agrega solo a Tareas.'),
    S.comidas.some(r => r.comodin) ? h('h4', { class: 'fa-h4' }, '¿Día complicado?') : null,
    h('div', { class: 'fa-comodines' }, S.comidas.filter(r => r.comodin).map(r => h('button', { type: 'button', class: `fa-chip${r.n === d.menu[k] ? ' on' : ''}`, onclick: () => elegir(r.n) }, `★ ${r.n}`))),
    h('h4', { class: 'fa-h4' }, 'Qué se come'),
    ...lista.filter(r => !r.comodin).map(r => fila(h, { tit: r.n, sub: r.antes?.length ? r.antes.map(a => a.t).join(' · ') : 'Nada antes', der: r.n === d.menu[k] ? tag(h, 'elegida', 'a') : null, alTocar: () => elegir(r.n) })),
    d.menu[k] ? h('button', { type: 'button', class: 'fa-mas', onclick: () => elegir('') }, 'Sacar la comida de este día') : null,
    lista.some(r => !r.comodin) ? null : h('p', { class: 'fa-nota' }, 'Todavía no hay comidas para este momento: cargalas en "Todas las comidas".'),
  ]);
}

function editarComida(ctx, r) {
  const { h } = ctx;
  const x = r ? structuredClone(r) : { n: '', momento: 'a', comodin: false, antes: [] };
  const pintar = () => {
    const n = h('input', { class: 'fa-in', value: x.n, placeholder: 'Ej.: milanesas con puré', oninput: (e) => { x.n = e.target.value; } });
    abrirDetalle(ctx, r ? 'Editar comida' : 'Nueva comida', [
      h('label', { class: 'fa-campo' }, h('small', {}, 'Nombre'), n),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Para'), h('span', { class: 'seg-vis fa-seg' }, [['m', 'Almuerzo'], ['n', 'Cena'], ['a', 'Cualquiera']].map(([v, t]) => h('button', { type: 'button', class: x.momento === v ? 'activo' : '', onclick: () => { x.momento = v; pintar(); } }, t)))),
      h('label', { class: 'fa-check' }, h('input', { type: 'checkbox', checked: !!x.comodin, onchange: (e) => { x.comodin = e.target.checked; } }), 'Comodín: comida fácil y rápida para días complicados'),
      h('h4', { class: 'fa-h4' }, 'Lo que hay que hacer antes'),
      ...x.antes.map((a, i) => h('div', { class: 'fa-antes' },
        h('input', { class: 'fa-in', value: a.t, placeholder: 'Ej.: descongelar el pollo', oninput: (e) => { a.t = e.target.value; } }),
        h('select', { class: 'fa-in', onchange: (e) => { a.dia = Number(e.target.value); } }, h('option', { value: -1, selected: Number(a.dia) === -1 }, 'el día anterior'), h('option', { value: 0, selected: !Number(a.dia) }, 'el mismo día')),
        h('input', { class: 'fa-in fa-in-hora', value: a.hora || '', placeholder: 'hora', onchange: (e) => { a.hora = horaOk(e.target.value) ? normHora(e.target.value) : ''; } }),
        h('button', { type: 'button', class: 'fa-quitar', 'aria-label': 'Quitar', onclick: () => { x.antes.splice(i, 1); pintar(); } }, '×'))),
      h('button', { type: 'button', class: 'fa-mas', onclick: () => { x.antes.push({ t: '', dia: -1, hora: '21:30' }); pintar(); } }, '+ Algo para hacer antes'),
      h('div', { class: 'fa-botones' },
        r ? h('button', { type: 'button', class: 'boton peligro', onclick: async () => { if (!await ctx.confirmar(`¿Borrar "${r.n}" del listado?`, { si: 'Borrar', peligro: true })) return; await ctx.datos('comidas').actualizar(r.id, { borrado: true }); det?.cerrar(); await recargar(ctx); } }, 'Borrar') : h('span'),
        h('button', { type: 'button', class: 'boton primario', onclick: async () => {
          if (!x.n.trim()) { ctx.aviso('Poné el nombre de la comida'); return; }
          const datos = { n: x.n.trim(), momento: x.momento, comodin: !!x.comodin, antes: x.antes.filter(a => a.t.trim()).map(a => ({ t: a.t.trim(), dia: Number(a.dia) || 0, hora: a.hora || '' })) };
          if (r) {
            await ctx.datos('comidas').actualizar(r.id, datos);
            // Si cambió el nombre, las semanas que la tenían siguen apuntando a la misma comida.
            if (r.n !== datos.n) for (const s of S.semanas) if ((s.menu || []).some(p => p.includes(r.n))) await guardarSemana(ctx, s.lunes, { menu: s.menu.map(p => p.map(c => (c === r.n ? datos.n : c))) });
          } else await ctx.datos('comidas').crear(datos);
          det?.cerrar(); await recargar(ctx); sincronizar(ctx);
        } }, 'Guardar')),
    ]);
  };
  pintar();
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
      campo('WhatsApp de tu pareja (con código de país)', C.tel, (v) => guardar({ tel: v }), '+54 9 11 …')] }),
    M.panel({ titulo: 'Jardín', cuerpo: [
      h('div', { class: 'fa-chips' }, DIAS.map((x, i) => h('button', { type: 'button', class: `fa-chip${J.dias.includes(i) ? ' on' : ''}`, 'aria-pressed': String(J.dias.includes(i)),
        onclick: async () => { const dias = J.dias.includes(i) ? J.dias.filter(z => z !== i) : [...J.dias, i].sort(); await guardar({ jardin: { ...J, dias } }); J.dias = dias; pintar(); } }, x))),
      campoHora('Entrada', J.entrada, (v) => guardar({ jardin: { ...C.jardin, entrada: v } })),
      campoHora('Salida', J.salida, (v) => guardar({ jardin: { ...C.jardin, salida: v } })),
      campo('Viaje de casa al jardín (min)', String(J.viaje), (v) => guardar({ jardin: { ...C.jardin, viaje: Math.max(0, Number(v) || 0) } })),
      h('label', { class: 'fa-campo' }, h('small', {}, 'Si los dos pueden, lo hace…'), h('span', { class: 'seg-vis fa-seg' }, [['pareja', C.pareja], ['vos', 'Vos'], ['alternar', 'Alternamos']].map(([v, t]) =>
        h('button', { type: 'button', class: C.siLosDos === v ? 'activo' : '', onclick: async () => { await guardar({ siLosDos: v }); pintar(); } }, t))))] }),
    M.panel({ titulo: 'Personas de confianza', sub: 'Para elegir cuando ninguno de los dos puede', cuerpo: [
      ...C.personas.map((p, i) => h('div', { class: 'fa-fila' }, h('span', { class: 'fa-ic' }, ctx.icono('persona')), h('span', { class: 'fa-tx' }, p.n, p.tel ? h('small', {}, p.tel) : null),
        h('button', { type: 'button', class: 'fa-quitar', 'aria-label': `Quitar ${p.n}`, onclick: async () => { await guardar({ personas: C.personas.filter((_, j) => j !== i) }); pintar(); } }, '×'))),
      (() => {
        const n = h('input', { class: 'fa-in', placeholder: 'Nombre (ej.: Abuela)' }), t = h('input', { class: 'fa-in', placeholder: 'Teléfono (opcional)' });
        return h('div', { class: 'fa-nueva' }, n, t, h('button', { type: 'button', class: 'boton', onclick: async () => { if (!n.value.trim()) return; await guardar({ personas: [...C.personas, { n: n.value.trim(), tel: t.value.trim() }] }); pintar(); } }, '+ Agregar'));
      })()] }),
    M.panel({ titulo: 'Mensaje diario', sub: 'La tarea con el mensaje para mandar por WhatsApp', cuerpo: [
      campo('Hora de la tarea (vacío = sin tarea)', C.mensaje.hora, (v) => guardar({ mensaje: { ...C.mensaje, hora: horaOk(v) ? normHora(v) : '' } })),
      ...[['jardin', 'Jardín: quién deja y retira'], ['comida', 'Comidas del día'], ['trabajo', 'Tu horario de trabajo'], ['gastos', 'Recordatorio de pasarte los gastos']].map(([k, t]) =>
        h('label', { class: 'fa-check' }, h('input', { type: 'checkbox', checked: !!C.mensaje[k], onchange: (e) => guardar({ mensaje: { ...C.mensaje, [k]: e.target.checked } }) }), t))] }),
    M.panel({ titulo: 'Avisos', cuerpo: [
      campo('Dejar y retirar: avisar antes (min)', String(C.avisos.dejar), (v) => guardar({ avisos: { ...C.avisos, dejar: Math.max(0, Number(v) || 0) } })),
      campo('Cuidarlo sin jardín: avisar antes (min)', String(C.avisos.cuidar), (v) => guardar({ avisos: { ...C.avisos, cuidar: Math.max(0, Number(v) || 0) } })),
      h('p', { class: 'fa-nota' }, 'Tu horario de trabajo se carga en Configuración › Tareas › Tu base.')] }),
  ], { columnas: 3, clase: 'fa', animar: false }));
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

export default {
  id: 'familia',
  nombre: 'Familia',
  pestañasCel: true,
  configuracion: configuracionFamilia,

  async alIniciar(ctx) {
    // Solo si ya cargaste algo de la familia (si no, no se crea nada).
    setTimeout(async () => { try { await cargar(ctx); if (S.cfgId || S.semanas.length) sincronizar(ctx); } catch (e) { console.warn('Familia', e); } }, 2500);
  },

  columna() {
    const ruta = location.hash.replace(/^#\/familia\/?/, '').split('/')[0] || 'semana';
    const pest = (id, nombre, icono, href) => ({ id, nombre, icono, href, activa: ruta === id, modo: 'ambos' });
    const d = S.base ? semana(lunesDe()).find(x => x.fecha === hoyISO()) : null;
    const hoyTxt = !d ? '' : d.hayJardin ? `Hoy: deja ${nombreDe(d.deja)}, retira ${nombreDe(d.retira)}` : d.cuida ? `Hoy sin jardín: lo cuida ${nombreDe(d.cuida)}` : 'Hoy no hay jardín';
    const esta = S.lunes === lunesDe();
    return {
      contexto: hoyTxt,
      sinFiltros: true,
      configurar: '#/ajustes/familia',
      botones: [{ texto: 'Mensaje de hoy', icono: 'mensaje', alTocar: () => { S.lunes = lunesDe(); location.hash = '#/familia'; setTimeout(() => { const x = semana().find(y => y.fecha === hoyISO()); if (x && window.__ctxFamilia) verDia(window.__ctxFamilia, x); }, 120); } }],
      mes: { texto: `${Number(S.lunes.slice(8))}–${Number(sumar(S.lunes, 6).slice(8))}`, otro: !esta, puedeAntes: true, puedeDespues: true,
        mover: (n) => { S.lunes = n === 0 ? lunesDe() : sumar(S.lunes, 7 * n); repintar(); dispatchEvent(new Event('pc-columna')); } },
      grupos: [{ titulo: 'Vistas', pestañas: [
        pest('semana', 'Semana', 'calendario', '#/familia'),
      ] }],
    };
  },

  async pantalla(contenedor, ctx, sub = []) {
    cargarEstilos();
    window.__ctxFamilia = ctx;
        await cargar(ctx);
    let turno = 0;
    repintar = async () => {
      const mio = ++turno;
      const V = await vistaSemana(ctx);
      if (mio !== turno) return;
      contenedor.replaceChildren(ctx.molde.pantalla(V.paneles, { cuadricula: { columnas: 12, filas: `repeat(${V.filas}, minmax(0, 1fr))` }, animar: false, clase: 'fa' }));
      dispatchEvent(new Event('mo-encajar'));
      dispatchEvent(new Event('pc-columna'));
    };
    await repintar();
    contenedor.querySelectorAll('.mo').forEach(m => m.classList.remove('mo-quieto'));
    return () => { det?.cerrar(); };
  },

  acciones: {
    // familia-semana { lunes } → horarios de la pareja, comidas y el listado (para la revisión del viernes).
    async 'familia-semana'({ lunes } = {}, ctx) {
      await cargar(ctx);
      const s = semanaDe(lunes);
      return { pareja: pareja(), turnos: s?.turnos || Array.from({ length: 7 }, () => ({})), menu: s?.menu || Array.from({ length: 7 }, () => ['', '']),
        recetario: S.comidas.map(r => ({ n: r.n, comodin: !!r.comodin, momento: r.momento })) };
    },
    // familia-guardar-semana { lunes, turnos, menu } → lo que se cargó en la revisión.
    async 'familia-guardar-semana'({ lunes, turnos, menu } = {}, ctx) {
      if (!lunes) return;
      await cargar(ctx);
      await guardarSemana(ctx, lunes, { ...(turnos ? { turnos } : {}), ...(menu ? { menu } : {}) });
      sincronizar(ctx);
    },
  },
};
