// ─────────────────────────────────────────────────────────────
// Salud: datos y cuentas (sin pantalla).
//
// Colecciones (ctx.datos):
//   actividades { nombre, campos: ['series','reps','kg'] | ['tiempo','distancia',…], orden }
//   rutinas     { nombre, partes: [{ actividadId, ejercicios: [{ n, series, reps, kg, descanso }], objetivo, minutos }], orden }
//               (0.58: una rutina junta partes de distintas actividades; actividadId/ejercicios/objetivo/minutos
//               quedan copiados de la primera parte y todos los ejercicios, para lo que lee la forma vieja)
//   sesiones    { fecha, inicio, rutinaId, nombre, actividadId, segundos, series: [{ ej, kg, reps }],
//                 medidas: { distancia, velocidad, … }, partes: [{ actividadId, medidas }], esfuerzo, molestia, minima }
//   numeros     { tipo, fecha, valor, origen: 'mano'|'analisis', notaId }
//   temas       { nombre, abierto, desde, historia: [{ fecha, texto }], indicaciones }
//   fotos       { fecha, adj }
//   ajustes     { clave: 'plan' | 'ficha' | 'config' | 'leidas', … }
// ─────────────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, '0');
export const aISO = (f) => `${f.getFullYear()}-${pad(f.getMonth() + 1)}-${pad(f.getDate())}`;
export const hoyISO = () => aISO(new Date());
export const deISO = (s) => { const [a, m, d] = String(s).split('-').map(Number); return new Date(a, m - 1, d); };
export const sumar = (iso, n) => { const f = deISO(iso); f.setDate(f.getDate() + n); return aISO(f); };
// Inicio de la semana: el sábado (0.59, la semana va de sábado a viernes). El nombre quedó del viejo.
export const lunesDe = (iso = hoyISO()) => sumar(iso, -((deISO(iso).getDay() + 1) % 7));
export const diaSemana = (iso = hoyISO()) => (deISO(iso).getDay() + 6) % 7;   // 0 = lunes
export const coma = (x) => String(Math.round(Number(x) * 10) / 10).replace('.', ',');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const fechaCorta = (iso) => { const f = deISO(iso); return `${f.getDate()}/${f.getMonth() + 1}`; };
export const mesAnio = (iso) => { const f = deISO(iso); return `${MESES[f.getMonth()]} ${f.getFullYear()}`; };

// Lo que se puede anotar en una actividad. 'series' trae ejercicios con kg y repeticiones.
export const CAMPOS = [
  ['series', 'Series, repeticiones y peso'], ['tiempo', 'Tiempo'], ['distancia', 'Distancia (km)'], ['velocidad', 'Velocidad (km/h)'],
  ['inclinacion', 'Inclinación (%)'], ['calorias', 'Calorías del aparato'], ['pulsaciones', 'Pulsaciones'], ['notas', 'Notas'],
];
export const nombreCampo = (c) => (CAMPOS.find(x => x[0] === c) || [c, c])[1];
export const TIPOS_NUM = [['Peso', 'kg'], ['Presión', 'mmHg'], ['Cintura', 'cm'], ['Brazo', 'cm'], ['Colesterol', 'mg/dl'], ['Glucemia', 'mg/dl']];

const CONFIG = { area: 'Salud', areaCarpeta: '', habitos: {}, descanso: 90, minimaId: '', carpetaId: '', records: [] };

export async function cargar(ctx) {
  const [actividades, rutinas, sesiones, numeros, temas, fotos, ajustes] = await Promise.all(
    ['actividades', 'rutinas', 'sesiones', 'numeros', 'temas', 'fotos', 'ajustes'].map(n => ctx.datos(n).listar()));
  // La primera vez: las dos actividades de siempre (se cambian en Configuración › Salud).
  if (!actividades.length && !ajustes.some(a => a.clave === 'config')) {
    for (const [nombre, campos, orden] of [['Gimnasio', ['series'], 1], ['Cinta', ['tiempo', 'distancia', 'velocidad', 'inclinacion'], 2]]) {
      const id = await ctx.datos('actividades').crear({ nombre, campos, orden });
      actividades.push({ id, nombre, campos, orden });
    }
    await ctx.datos('ajustes').crear({ clave: 'config', ...CONFIG });
    ajustes.push({ clave: 'config', ...CONFIG });
  }
  // 0.58: Calentamiento como actividad (para usarla como primera parte de una rutina). Una sola vez: si la borrás, no vuelve.
  if (!ajustes.some(a => a.clave === 'calentamiento')) {
    if (!actividades.some(a => /calentamiento/i.test(a.nombre))) {
      const x = { nombre: 'Calentamiento', campos: ['tiempo', 'notas'], orden: actividades.length + 1 };
      x.id = await ctx.datos('actividades').crear(x);
      actividades.push(x);
    }
    await ctx.datos('ajustes').crear({ clave: 'calentamiento', hecho: true });
    ajustes.push({ clave: 'calentamiento', hecho: true });
  }
  const aj = (clave) => ajustes.find(a => a.clave === clave);
  const D = {
    actividades: actividades.sort((a, b) => (a.orden || 0) - (b.orden || 0)),
    rutinas: rutinas.sort((a, b) => (a.orden || 0) - (b.orden || 0)),
    sesiones: sesiones.sort((a, b) => (b.fecha + (b.inicio || '')).localeCompare(a.fecha + (a.inicio || ''))),
    numeros: numeros.sort((a, b) => a.fecha.localeCompare(b.fecha)),
    temas: temas.sort((a, b) => (b.abierto ? 1 : 0) - (a.abierto ? 1 : 0) || String(b.desde || '').localeCompare(String(a.desde || ''))),
    fotos: fotos.sort((a, b) => b.fecha.localeCompare(a.fecha)),
    plan: aj('plan')?.dias || ['', '', '', '', '', '', ''],
    ficha: aj('ficha') || {},
    config: { ...CONFIG, ...(aj('config') || {}) },
    leidas: aj('leidas')?.ids || [],
  };
  D.actividad = (id) => D.actividades.find(a => a.id === id) || null;
  D.rutina = (id) => D.rutinas.find(r => r.id === id) || null;
  D.parteSeries = (p) => (D.actividad(p?.actividadId)?.campos || []).includes('series');
  D.esSeries = (r) => partesDe(r).some(D.parteSeries);
  return D;
}

// Las partes de una rutina (las viejas, sin partes, son una sola parte).
export const partesDe = (r) => (r?.partes?.length ? r.partes
  : [{ actividadId: r?.actividadId || '', ejercicios: r?.ejercicios || [], objetivo: r?.objetivo || '', minutos: r?.minutos || '' }]);
// Lo de cardio de un entrenamiento, por actividad (los viejos tienen una sola).
export const cardioDe = (s) => (s.partes?.length ? s.partes : [{ actividadId: s.actividadId, medidas: s.medidas || {} }]);

// Guarda un ajuste por clave (crea o actualiza).
export async function guardarAjuste(ctx, clave, datos) {
  const lista = await ctx.datos('ajustes').listar();
  const x = lista.find(a => a.clave === clave);
  if (x) await ctx.datos('ajustes').actualizar(x.id, { ...datos, clave });
  else await ctx.datos('ajustes').crear({ ...datos, clave });
}

// La rutina que toca hoy según el plan de la semana.
export const rutinaDeHoy = (D) => D.rutina(D.plan[diaSemana()]);

// Lo último que hiciste de un ejercicio: { fecha, series: [{kg, reps}] }.
export function ultimaVez(D, ej, antesDe = '9999') {
  for (const s of D.sesiones) {
    if (s.fecha >= antesDe) continue;
    const ss = (s.series || []).filter(x => x.ej === ej);
    if (ss.length) return { fecha: s.fecha, series: ss };
  }
  return null;
}
// Si la última vez hiciste todas las series con las repeticiones pedidas, se sugiere subir 2,5 kg.
export function sugerido(D, e) {
  const u = ultimaVez(D, e.n);
  if (!u || !e.kg) return null;
  const kg = Math.max(...u.series.map(x => Number(x.kg) || 0));
  const completas = u.series.length >= (Number(e.series) || 1) && u.series.every(x => Number(x.reps) >= (Number(e.reps) || 0));
  return completas && kg > 0 ? kg + 2.5 : null;
}
export const textoSeries = (ss) => {
  const kgs = [...new Set(ss.map(x => Number(x.kg) || 0))];
  return kgs.length === 1
    ? `${kgs[0] ? `${coma(kgs[0])} kg` : 'peso corporal'} × ${ss.map(x => x.reps).join(', ')}`
    : ss.map(x => `${coma(x.kg)}×${x.reps}`).join(', ');
};

// Mejor marca de un ejercicio por sesión (kg máx.; en cardio, la distancia).
export function progreso(D, ej) {
  const pts = [];
  for (const s of [...D.sesiones].reverse()) {
    if (ej.startsWith('@')) {
      const act = ej.slice(1);
      const v = cardioDe(s).filter(p => p.actividadId === act).reduce((t, p) => t + (Number(p.medidas?.distancia) || 0), 0);
      if (v) pts.push([s.fecha, v]);
    } else {
      const ss = (s.series || []).filter(x => x.ej === ej);
      if (ss.length) pts.push([s.fecha, Math.max(...ss.map(x => Number(x.kg) || 0))]);
    }
  }
  return pts.slice(-8);
}
// Qué se puede graficar: ejercicios con datos y actividades de cardio con distancia.
export function seriesGraficables(D) {
  const ej = new Map();
  for (const s of D.sesiones) {
    for (const x of s.series || []) ej.set(x.ej, (ej.get(x.ej) || 0) + 1);
    for (const p of cardioDe(s)) if (Number(p.medidas?.distancia)) ej.set(`@${p.actividadId}`, (ej.get(`@${p.actividadId}`) || 0) + 1);
  }
  return [...ej.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
export const nombreSerie = (D, k) => (k.startsWith('@') ? `${D.actividad(k.slice(1))?.nombre || 'Cardio'} (km)` : k);

// Récord de un ejercicio: el más pesado (a igual peso, más repeticiones). Cardio: la mayor distancia.
export function record(D, k) {
  let mejor = null;
  for (const s of D.sesiones) {
    if (k.startsWith('@')) {
      for (const p of cardioDe(s).filter(x => x.actividadId === k.slice(1))) {
        const v = Number(p.medidas?.distancia) || 0;
        if (v && (!mejor || v > mejor.v)) mejor = { v, texto: `${coma(v)} km${p.medidas?.tiempo ? ` en ${p.medidas.tiempo} min` : ''}`, fecha: s.fecha };
      }
    } else {
      for (const x of (s.series || []).filter(y => y.ej === k)) {
        const kg = Number(x.kg) || 0, r = Number(x.reps) || 0;
        if (!mejor || kg > mejor.kg || (kg === mejor.kg && r > mejor.r)) mejor = { kg, r, texto: kg ? `${coma(kg)} kg × ${r}` : `${r} seguidas`, fecha: s.fecha };
      }
    }
  }
  return mejor;
}

// Lo de la semana para la revisión del viernes (también el panel "Esta semana").
export function semana(D, lunes = lunesDe()) {
  const fin = sumar(lunes, 6);
  const ses = D.sesiones.filter(s => s.fecha >= lunes && s.fecha <= fin);
  const plan = D.plan.filter(Boolean).length;
  const pesos = D.numeros.filter(n => n.tipo === 'Peso');
  const pesoSem = pesos.filter(n => n.fecha <= fin).slice(-1)[0];
  const pesoAntes = pesos.filter(n => n.fecha < lunes).slice(-1)[0];
  const records = [];
  for (const k of seriesGraficables(D)) {
    const r = record(D, k);
    if (r && r.fecha >= lunes && r.fecha <= fin) records.push(`${nombreSerie(D, k)} ${r.texto}`);
  }
  return {
    hechos: ses.length, plan, minimas: ses.filter(s => s.minima).length,
    peso: pesoSem ? `${coma(pesoSem.valor)} kg${pesoAntes ? ` (${pesoSem.valor - pesoAntes.valor <= 0 ? '−' : '+'}${coma(Math.abs(pesoSem.valor - pesoAntes.valor))})` : ''}` : '',
    records, molestias: ses.filter(s => s.molestia).map(s => s.molestia),
  };
}

export const fmtReloj = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
