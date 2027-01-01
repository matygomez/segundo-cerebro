// ─────────────────────────────────────────────────────────────
// Tareas › Tu base (0.51): las preguntas base que arman los BLOQUEOS FIJOS
// del día (dormir, comidas, trabajo con el viaje). Son tareas automáticas
// (prefijo base:) con hora y duración, de las que no hay que tildar nada
// (aviso), con su recordatorio X minutos antes. Se crean para 14 días.
// Se guarda en ajustes (clave 'base'). Configuración › Tareas › Tu base.
// Familia pide el horario de trabajo con la acción 'base-horario'.
// ─────────────────────────────────────────────────────────────

import { cargarEstilos } from './identidad.js';

// La semana va de sábado a viernes (0.59, pedido de Matias: el viernes se cierra y se planifica la que viene).
// Se sigue guardando como `lunes` (nombre viejo) pero vale el sábado; con inicioSemana() también se leen los viejos (lunes → el sábado anterior).
export const inicioSemana = (s) => { const f = new Date(`${s}T12:00`); f.setDate(f.getDate() - ((f.getDay() + 1) % 7)); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
// Colores para las carpetas (proyectos): se ven en su ícono, en la línea de las subcarpetas y en el puntito de Hoy/Semana.
export const COLORES_CARPETA = { amarillo: '#D3AB5C', verde: '#6FBF8E', azul: '#6EA8E0', rojo: '#E07A6E', violeta: '#A98BE0', celeste: '#5CC3C9', naranja: '#E09A55', rosa: '#D97FB0' };
export const colorCarpeta = (p) => COLORES_CARPETA[p?.color] || '';
const DIAS_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const aMin = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); };
const aHora = (m) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`);

const INICIAL = {
  levantarse: '06:30', horas: 8, avisoDormir: 30,
  comidas: [
    { id: 'desayuno', n: 'Desayuno', hora: '07:00', min: 20, bloquea: false, aviso: 0 },
    { id: 'almuerzo', n: 'Almuerzo', hora: '13:00', min: 45, bloquea: false, aviso: 0 },
    { id: 'merienda', n: 'Merienda', hora: '17:00', min: 20, bloquea: false, aviso: 0 },
    { id: 'cena', n: 'Cena', hora: '21:00', min: 45, bloquea: true, aviso: 15 },
  ],
  trabajo: { n: 'Muchtek', area: 'Muchtek', dias: [0, 1, 2, 3, 4], desde: '09:00', hasta: '18:00', traslado: 30, aviso: 15 },
  cierre: '',     // id de la tarea "Cierre del día" (la crea Tu base si la prendés)
  madrugar: '',   // id del hábito "Madrugar" (0.68): se repite todos los días a la hora de levantarte
  pasosCierre: ['Cerrar el día: lo que quedó, a mañana o a la semana que viene', 'Vaciar la cabeza en la Bandeja', 'Mirar mañana: quién lleva a Axel y qué se come', 'Dejar listo lo de mañana'],
  vinculos: {},   // { dormir|desayuno|…|trabajo: id de la tarea-hábito que se completa al tildar ese bloque }
};

// Lo último leído: así lo pueden usar al dibujar (Semana, Armar la semana) sin esperar.
let B = structuredClone(INICIAL);
let guardada = false;   // hasta que guardes Tu base no se crea ningún bloqueo (ni la tarea de la revisión)
export const base = () => B;
export const baseGuardada = () => guardada;
// El hábito que completa un bloque fijo al tildarlo (clave de la tarea: base:<bloque>:<fecha>).
export const habitoDeBloque = (clave) => B.vinculos?.[String(clave || '').split(':')[1]] || '';

// Ajustes de Tareas por clave (un registro por clave).
export async function leerAjuste(ctx, clave) {
  return (await ctx.datos('ajustes').listar()).find(a => a.clave === clave) || null;
}
export async function guardarAjuste(ctx, clave, datos) {
  const r = await leerAjuste(ctx, clave);
  if (r) await ctx.datos('ajustes').actualizar(r.id, datos);
  else await ctx.datos('ajustes').crear({ clave, ...datos });
}

export async function leerBase(ctx) {
  await guardando;   // si se está guardando un cambio, se espera: si no, se leería el valor de antes
  const r = await leerAjuste(ctx, 'base');
  const nuevo = r?.base ? { ...structuredClone(INICIAL), ...structuredClone(r.base), trabajo: { ...INICIAL.trabajo, ...structuredClone(r.base.trabajo || {}) } } : structuredClone(INICIAL);
  // Se copia DENTRO de los objetos que ya están (B, B.trabajo y cada comida), sin reemplazarlos:
  // la pantalla de Tu base los tiene agarrados, y si se cambiaban por otros (pasaba cuando Familia
  // pedía el horario al arrancar) lo que escribías se perdía y volvía la hora anterior.
  const { trabajo, comidas, ...resto } = nuevo;
  // 0.62: la merienda se suma a lo guardado antes (después del almuerzo).
  if (!comidas.some(c => c.id === 'merienda')) comidas.splice(Math.max(0, comidas.findIndex(c => c.id === 'almuerzo') + 1), 0, structuredClone(INICIAL.comidas.find(c => c.id === 'merienda')));
  Object.assign(B, resto);
  Object.assign(B.trabajo, trabajo);
  comidas.forEach((c, i) => { if (B.comidas[i]) Object.assign(B.comidas[i], c); else B.comidas[i] = c; });
  B.comidas.length = comidas.length;
  guardada = !!r?.base;
  return B;
}
let guardando = Promise.resolve();
const guardarBase = (ctx) => (guardando = guardarAjuste(ctx, 'base', { base: B }).then(() => { guardada = true; }));

const acostarse = () => aHora(aMin(B.levantarse) - B.horas * 60);
export const horarioBase = () => ({ levantarse: B.levantarse, acostarse: acostarse() });
const horaCierre = () => aHora(aMin(acostarse()) - 30);   // media hora antes de dormir

// Los bloqueos de un día (0 = lunes): [{ id, n, desde, min, aviso, area, nota }]
export function bloqueosDelDia(i) {
  const out = [{ id: 'dormir', n: 'Dormir', desde: acostarse(), min: B.horas * 60, aviso: B.avisoDormir, area: 'Personal' }];
  for (const c of B.comidas) if (c.bloquea) out.push({ id: c.id, n: c.n, desde: c.hora, min: c.min, aviso: c.aviso, area: 'Personal' });
  const w = B.trabajo;
  if (w.dias.includes(i)) out.push({ id: 'trabajo', n: `Trabajo · ${w.n}`, desde: aHora(aMin(w.desde) - w.traslado), min: aMin(w.hasta) - aMin(w.desde) + 2 * w.traslado, aviso: w.aviso, area: w.area || w.n, nota: `incluye ${w.traslado} min de viaje de ida y de vuelta` });
  return out.sort((a, b) => aMin(a.desde) - aMin(b.desde));
}

// Lo que se le manda a Tareas: los próximos N días.
// En un feriado no se trabaja: no va el bloqueo de trabajo (los feriados llegan del calendario de Google).
function bloqueosBase(n = 14, fer = new Set()) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const f = new Date(); f.setDate(f.getDate() + k);
    const i = (f.getDay() + 6) % 7, fecha = iso(f);
    for (const b of bloqueosDelDia(i)) {
      if (b.id === 'trabajo' && fer.has(fecha)) continue;
      out.push({ clave: `base:${b.id}:${fecha}`, titulo: b.n, fecha, hora: b.desde, duracion: b.min, aviso: true, destino: `nombre:${b.area}`,
        notas: `Bloqueo fijo (Tu base) · ${dur(b.min)}${b.nota ? ` · ${b.nota}` : ''}`, recordatorio: b.aviso ? `${fecha}T${aHora(aMin(b.desde) - b.aviso)}` : '' });
    }
  }
  return out;
}
// Las fechas de los feriados que ya están en Tareas (proyecto de sistema "Feriados").
async function feriados(m) {
  const d = await m.cargar();
  return new Set((d.todas || d.tareas).filter(t => t.fecha && d.proyecto(t.proyectoId)?.sistema === 'feriados').map(t => t.fecha));
}
let espera = 0;
export function sincronizarBase(ctx, m) {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    try {
      await leerBase(ctx); if (!guardada) return;
      await m.sincronizarSistema({ modulo: 'tareas', prefijo: 'base:', tareas: bloqueosBase(14, await feriados(m)) });
      // El Cierre del día sigue a la hora de dormir.
      const c = B.cierre ? await ctx.datos('tareas').obtener?.(B.cierre) || (await ctx.datos('tareas').listar()).find(t => t.id === B.cierre) : null;
      if (c && !c.enPapelera && c.hora !== horaCierre()) await ctx.datos('tareas').actualizar(c.id, { hora: horaCierre() });
      // Madrugar sigue a la hora de levantarte.
      const md = B.madrugar ? (await ctx.datos('tareas').listar()).find(t => t.id === B.madrugar) : null;
      if (md && !md.enPapelera && md.hora !== B.levantarse) await ctx.datos('tareas').actualizar(md.id, { hora: B.levantarse });
    } catch (e) { console.warn('Tu base', e); }
  }, 400);
}

// Horas libres de un día (entre levantarse y acostarse, sin bloqueos).
function libres(i) {
  const ini = aMin(B.levantarse), fin = aMin(acostarse()) + (aMin(acostarse()) < ini ? 1440 : 0);
  const ocup = bloqueosDelDia(i).filter(b => b.id !== 'dormir').map(b => [aMin(b.desde), aMin(b.desde) + b.min]);
  let libre = 0;
  for (let m = ini; m < fin; m += 5) if (!ocup.some(([a, z]) => m >= a && m < z)) libre += 5;
  return libre;
}

// Configuración › Tareas › Tu base.
export async function configuracionBase(contenedor, ctx, m) {
  cargarEstilos();   // si entrás directo a Configuración, Tareas todavía no cargó sus estilos
  await leerBase(ctx);
  const { h, molde: M } = ctx;
  const num = (v, alCambiar, paso = 1, sufijo = '') => h('span', { class: 'tb-num' },
    h('button', { type: 'button', 'aria-label': 'Menos', onclick: () => alCambiar(-paso) }, '−'), h('b', {}, `${String(v).replace('.', ',')}${sufijo}`), h('button', { type: 'button', 'aria-label': 'Más', onclick: () => alCambiar(paso) }, '+'));
  const hora = (v, alCambiar) => h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, class: 'tb-in tb-hora', value: v,
    onchange: (e) => { const x = e.target.value.trim(); if (/^\d{1,2}:\d{2}$/.test(x)) alCambiar(x.padStart(5, '0')); else { e.target.value = v; ctx.aviso('Escribí la hora así: 07:30'); } } });
  const aviso = (v, alCambiar) => h('label', { class: 'tb-aviso' }, h('small', {}, 'Avisar'), h('select', { class: 'tb-in', onchange: (e) => alCambiar(Number(e.target.value)) },
    [0, 5, 10, 15, 20, 30, 45, 60].map(x => h('option', { value: x, selected: x === v }, x ? `${x} min antes` : 'sin aviso'))));
  const sw = (on, alCambiar) => h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), class: `tb-switch${on ? ' on' : ''}`, onclick: () => alCambiar(!on) });
  const cambio = (fn) => async (...a) => { fn(...a); pintar(); await guardarBase(ctx); sincronizarBase(ctx, m); };
  const fila = (...hijos) => h('div', { class: 'tb-fila' }, ...hijos);
  // Tildar un bloque puede completar un hábito (ej. Desayuno → "Desayunar"): así suma a la racha.
  const habitos = (await m.cargar()).todas.filter(t => t.habito && !t.padreId).sort((a, b) => a.titulo.localeCompare(b.titulo));
  const vinc = (id) => habitos.length ? h('div', { class: 'tb-fila chica' }, tx('', 'Al tildarlo completa'),
    h('select', { class: 'tb-in', onchange: cambio(e => { B.vinculos = { ...(B.vinculos || {}) }; if (e.target.value) B.vinculos[id] = e.target.value; else delete B.vinculos[id]; }) },
      h('option', { value: '' }, 'Ningún hábito'), habitos.map(t => h('option', { value: t.id, selected: B.vinculos?.[id] === t.id }, t.titulo)))) : null;
  const tx = (t, sub) => h('span', { class: 'tb-tx' }, t, sub ? h('small', {}, sub) : null);

  // Cierre del día: una tarea de Personal que se repite todos los días, con sus pasos (subtareas) y "Es un hábito".
  async function cambiarCierre(on) {
    const d = await m.cargar();
    if (on) {
      const area = d.areas.find(a => /^personal$/i.test(a.nombre)) || d.areas.find(a => !a.sistema);
      const id = await m.crearTarea({ titulo: 'Cierre del día', fecha: iso(new Date()), hora: horaCierre(), duracion: 15, areaId: area?.id || '',
        repeticion: { tipo: 'diaria', cada: 1 }, habito: { minima: 'Cerrar el día', minMin: 5 } });
      B.cierre = id;
      await sincronizarPasos();
      ctx.aviso('Listo: "Cierre del día" está en Tareas › Personal');
    } else {
      if (B.cierre && d.tarea(B.cierre)) await m.eliminar('tareas', B.cierre);
      B.cierre = '';
    }
    pintar(); await guardarBase(ctx);
  }
  // Madrugar (0.68): un hábito de Personal todos los días a la hora de levantarte. Si tenés una frase
  // que habla de madrugar (ej. "Soy una persona que MADRUGA"), queda colgado de esa frase.
  async function cambiarMadrugar(on) {
    const d = await m.cargar();
    if (on) {
      const area = d.areas.find(a => /^personal$/i.test(a.nombre)) || d.areas.find(a => !a.sistema);
      const id = await m.crearTarea({ titulo: 'Madrugar', fecha: iso(new Date()), hora: B.levantarse, duracion: 5, areaId: area?.id || '',
        repeticion: { tipo: 'diaria', cada: 1 }, habito: { minima: 'Levantarme apenas suena', minMin: 1 } });
      B.madrugar = id;
      const areas = await ctx.datos('areas').listar();
      for (const a of areas) {
        const fr = a.identidades || (a.frases?.length ? a.frases : a.frase ? [a.frase] : []).map((texto, i) => ({ id: `${a.id}-${i}`, texto, items: [] }));
        const i = fr.findIndex(x => /madrug/i.test(x.texto || ''));
        if (i < 0) continue;
        fr[i] = { ...fr[i], items: [...(fr[i].items || []), `h:${id}`] };
        const frases = fr.map(x => x.texto).filter(Boolean);
        await ctx.datos('areas').actualizar(a.id, { identidades: fr, frases, frase: frases[0] || '' });
        break;
      }
      ctx.aviso('Listo: "Madrugar" está en Tareas › Personal');
    } else {
      if (B.madrugar && d.tarea(B.madrugar)) await m.eliminar('tareas', B.madrugar);
      B.madrugar = '';
    }
    pintar(); await guardarBase(ctx);
  }
  // Los pasos del Cierre se eligen acá (o ninguno) y se copian como subtareas de la tarea, en el mismo orden.
  async function sincronizarPasos() {
    const d = await m.cargar();
    const madre = d.tarea(B.cierre);
    if (!madre) return;
    const pasos = (B.pasosCierre || []).map(x => x.trim()).filter(Boolean);
    const hijas = d.hijas(madre.id);
    for (let i = 0; i < pasos.length; i++) {
      if (!hijas[i]) await m.crearSubtarea(madre, pasos[i]);
      else if (hijas[i].titulo !== pasos[i]) await ctx.datos('tareas').actualizar(hijas[i].id, { titulo: pasos[i] });
    }
    for (const x of hijas.slice(pasos.length)) await m.eliminar('tareas', x.id);
  }
  const cambioPasos = (fn) => async (...a) => { fn(...a); pintar(); await guardarBase(ctx); await sincronizarPasos(); };
  function pintar() {
    const w = B.trabajo;
    const pDormir = M.panel({ titulo: 'Dormir', sub: 'La primera pregunta: cuánto querés dormir',
      cuerpo: [
        fila(tx('¿A qué hora te levantás?'), hora(B.levantarse, cambio(v => { B.levantarse = v; }))),
        fila(tx('¿Cuántas horas querés dormir?'), num(B.horas, cambio(d => { B.horas = Math.min(10, Math.max(5, B.horas + d)); }), 0.5, ' h')),
        h('div', { class: 'tb-res' }, 'Te acostás a las ', h('b', {}, acostarse()), '. Bloqueo de ', acostarse(), ' a ', B.levantarse, '.'),
        fila(tx('Aviso para ir a dormir'), aviso(B.avisoDormir, cambio(v => { B.avisoDormir = v; }))),
        vinc('dormir'),
        fila(sw(!!B.madrugar, (on) => cambiarMadrugar(on)), tx('Madrugar es un hábito', `${B.levantarse} · lo tildás al levantarte y suma a la racha; si cambiás la hora, se mueve solo`)),
        fila(sw(!!B.cierre, (on) => cambiarCierre(on)), tx('Cierre del día', `${horaCierre()} · una tarea de Personal todos los días, con estos pasos`)),
        B.cierre ? h('div', { class: 'tb-pasos' },
          ...(B.pasosCierre || []).map((x, i) => h('div', { class: 'tb-paso' },
            h('input', { class: 'tb-in', value: x, placeholder: 'Paso', onchange: cambioPasos(e => { B.pasosCierre[i] = e.target.value; }) }),
            h('button', { type: 'button', class: 'tb-x', 'aria-label': 'Sacar el paso', onclick: cambioPasos(() => { B.pasosCierre.splice(i, 1); }) }, '×'))),
          h('button', { type: 'button', class: 'tb-mas', onclick: () => { B.pasosCierre = [...(B.pasosCierre || []), '']; pintar(); contenedor.querySelector('.tb-paso:last-of-type input')?.focus(); } }, '+ Paso')) : null,
      ] });
    const pComidas = M.panel({ titulo: 'Comidas', sub: 'Las que tienen el interruptor prendido bloquean ese rato',
      cuerpo: B.comidas.map(c => h('div', { class: `tb-comida${c.bloquea ? '' : ' apagada'}` },
        fila(sw(c.bloquea, cambio(v => { c.bloquea = v; })), tx(c.n), hora(c.hora, cambio(v => { c.hora = v; }))),
        c.bloquea ? h('div', { class: 'tb-fila chica' }, tx('', 'Dura'), num(c.min, cambio(d => { c.min = Math.max(10, c.min + d); }), 5, ' min'), aviso(c.aviso, cambio(v => { c.aviso = v; }))) : null, c.bloquea ? vinc(c.id) : null)) });
    const pTrabajo = M.panel({ titulo: 'Trabajo',
      cuerpo: [
        fila(tx('Nombre'), h('input', { class: 'tb-in', value: w.n, onchange: cambio(e => { w.n = e.target.value.trim() || 'Trabajo'; }) })),
        fila(tx('Va al área'), h('input', { class: 'tb-in', value: w.area, onchange: cambio(e => { w.area = e.target.value.trim(); }) })),
        h('div', { class: 'tb-chips' }, DIAS.map((x, i) => h('button', { type: 'button', class: `tb-chip${w.dias.includes(i) ? ' on' : ''}`, 'aria-pressed': String(w.dias.includes(i)), onclick: cambio(() => { w.dias = w.dias.includes(i) ? w.dias.filter(z => z !== i) : [...w.dias, i].sort(); }) }, x))),
        fila(tx('Entrás'), hora(w.desde, cambio(v => { w.desde = v; }))),
        fila(tx('Salís'), hora(w.hasta, cambio(v => { w.hasta = v; }))),
        fila(tx('Viaje (cada tramo)'), num(w.traslado, cambio(d => { w.traslado = Math.max(0, w.traslado + d); }), 5, ' min')),
        h('div', { class: 'tb-res' }, 'Bloqueo de ', h('b', {}, aHora(aMin(w.desde) - w.traslado)), ' a ', h('b', {}, aHora(aMin(w.hasta) + w.traslado)), ', con el viaje.'),
        fila(tx('Aviso para salir'), aviso(w.aviso, cambio(v => { w.aviso = v; }))),
        vinc('trabajo'),
      ] });
    // Cómo queda un día de semana y uno de fin de semana, con las horas libres.
    const linea = (i) => {
      const bl = bloqueosDelDia(i);
      const barra = h('div', { class: 'tb-linea' }, bl.flatMap(b => {
        const a = aMin(b.desde), z = a + b.min;
        const tramos = z > 1440 ? [[a, 1440], [0, z - 1440]] : [[a, z]];
        return tramos.map(([x, y]) => h('span', { class: `tb-bl ${b.id}`, style: `left:${x / 14.4}%;width:${(y - x) / 14.4}%`, title: `${b.n} ${b.desde} · ${dur(b.min)}` }, (y - x) >= 120 ? b.n.split(' ·')[0] : ''));
      }));
      return h('div', { class: 'tb-dial' }, h('div', { class: 'tb-dial-cab' }, h('b', {}, DIAS_LARGO[i]), h('span', {}, `${dur(libres(i))} libres`)), barra,
        h('div', { class: 'tb-horas' }, [0, 6, 12, 18, 24].map(x => h('span', {}, `${x}`))));
    };
    // Hasta que guardes Tu base, el aviso con "Usar así" va arriba de todo, dentro de "Así queda tu día"
    // (antes era un panel propio que ocupaba una fila entera y achicaba los demás).
    const aviso1 = guardada ? null : h('div', { class: 'tb-res tb-primera' }, h('span', {}, 'Todavía no guardaste tu base: revisá los valores y tocá "Usar así". Desde ahí se crean los bloqueos en Tareas.'),
      h('button', { type: 'button', class: 'boton primario', onclick: async () => { await guardarBase(ctx); sincronizarBase(ctx, m); pintar(); ctx.aviso('Listo: tus bloqueos fijos ya están en Tareas'); } }, 'Usar así'));
    const pDia = M.panel({ titulo: 'Así queda tu día', sub: 'Lo gris es libre: ahí van las tareas que elijas para la semana', ancho: 3,
      cuerpo: [aviso1, linea(0), linea(5), h('p', { class: 'nota' }, 'En Tareas los bloqueos se ven con su hora y te llega el aviso antes de cada uno; si los tildás, desaparecen de Hoy (y completan el hábito que elijas). Lo que se repite (inglés, fútbol) o es puntual (una reunión) se carga como tarea con hora.')] });
    const paneles = guardada ? [pDormir, pComidas, pTrabajo, pDia] : [pDia, pDormir, pComidas, pTrabajo];
    contenedor.replaceChildren(M.pantalla(paneles, { columnas: 3, clase: 'tb', animar: false }));
  }
  pintar();
}
