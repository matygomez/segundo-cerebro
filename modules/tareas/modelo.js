// ─────────────────────────────────────────────────────────────
// Tareas: modelo de datos.
//
// Colecciones (cada una es un archivo en Drive, dentro de /tareas):
//   areas      { nombre, icono, orden, archivada }
//   proyectos  { nombre, icono, areaId, orden, archivado, padreId, color, nota }  (en pantalla: "carpetas"; padreId = carpeta madre)
//   secciones  { nombre, proyectoId, orden, archivada }
//   tareas     { titulo, notas, fecha, hora, inicio, estado ('pendiente' | 'hecha'),
//                repeticion: { tipo, cada }, etiquetas: [], subtareas: [],
//                adjuntos: [], duracion, recordatorio, areaId, proyectoId,
//                seccionId, completada, ultimaCompletada, padreId }
//                padreId: si es una subtarea, la tarea madre. Las subtareas son
//                tareas completas (fecha, notas, adjuntos, comentarios…).
//                (subtareas: lista simple de la versión anterior; al cargar se
//                 convierten en subtareas de verdad y la lista queda vacía.)
//   comentarios { tareaId, texto, editado }   (uno por registro: no se pisan)
//   filtros     { nombre, texto, areaId, proyectoId, fecha, incluirHechas }
//   ajustes     { clave: 'hojas-pc' | 'hojas-cel', lista: [{ id, vis, modo }], compacto, limite }
//
// Papelera: lo eliminado no se borra enseguida. Queda marcado con
// enPapelera (cuándo) y papeleraGrupo (todo lo que se eliminó junto),
// se puede recuperar, y a los 30 días se borra de verdad.
//
// Fechas como texto 'AAAA-MM-DD' (sin zona horaria, como en un calendario).
// ─────────────────────────────────────────────────────────────

export const REPETICIONES = [
  { valor: '', nombre: 'No se repite' },
  { valor: 'diaria', nombre: 'Cada día', unidad: 'días' },
  { valor: 'dias-habiles', nombre: 'Días hábiles (lunes a viernes)' },
  { valor: 'semanal', nombre: 'Cada semana', unidad: 'semanas' },
  { valor: 'mensual', nombre: 'Cada mes', unidad: 'meses' },
  { valor: 'anual', nombre: 'Cada año', unidad: 'años' },
  { valor: 'dias', nombre: 'Días fijos' },
  { valor: 'personal', nombre: 'Personalizado…' },
];
// 0.69: 'dias' = { tipo, dias: [0..6] (getDay: 0 domingo) }.
// 'personal' = { tipo, cada, unidad: 'dia'|'semana'|'mes'|'anio', dias (semanas), modoMes: 'dia'|'semana'|'ultimo' (meses),
//   desdeCompletada (cuenta desde el día que la completás), fin: { tipo: 'nunca'|'fecha'|'veces', fecha, veces } }.
export const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];   // se muestran de lunes a domingo
const UNIDADES = { dia: ['día', 'días'], semana: ['semana', 'semanas'], mes: ['mes', 'meses'], anio: ['año', 'años'] };
const ORDINAL = ['', '1er', '2do', '3er', '4to'];

// ── Fechas ──────────────────────────────────────────────────

const aFecha = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const aISO = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

export const hoy = () => aISO(new Date());
export const sumarDias = (iso, n) => { const f = aFecha(iso); f.setDate(f.getDate() + n); return aISO(f); };
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86_400_000);

function sumarMeses(iso, n, diaOriginal) {
  const f = aFecha(iso);
  const dia = diaOriginal || f.getDate();
  const destino = new Date(f.getFullYear(), f.getMonth() + n, 1);
  const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  destino.setDate(Math.min(dia, ultimo));
  return aISO(destino);
}

// Próxima fecha de una tarea que se repite.
export function siguienteFecha(iso, rep) {
  const cada = Math.max(1, Number(rep?.cada) || 1);
  switch (rep?.tipo) {
    case 'diaria': return sumarDias(iso, cada);
    case 'semanal': return sumarDias(iso, 7 * cada);
    case 'mensual': return sumarMeses(iso, cada, rep.dia);
    case 'anual': return sumarMeses(iso, 12 * cada, rep.dia);
    case 'dias': return proximoDiaDeSemana(iso, rep.dias, 1);
    case 'personal': return siguientePersonal(iso, rep, cada);
    case 'dias-habiles': {
      let f = sumarDias(iso, 1);
      while ([0, 6].includes(aFecha(f).getDay())) f = sumarDias(f, 1);
      return f;
    }
    default: return null;
  }
}

// Próximo día (después de iso) que cae en uno de esos días de la semana; cada N semanas desde el ancla.
function proximoDiaDeSemana(iso, dias, cada, ancla = iso) {
  const lista = (dias || []).map(Number);
  if (!lista.length) return sumarDias(iso, 7 * cada);
  // Las semanas se cuentan de sábado a viernes, como en toda la app.
  const semana = (x) => { const f = aFecha(x); return Math.floor(diasEntre('2000-01-01', sumarDias(x, -((f.getDay() + 1) % 7))) / 7); };
  const s0 = semana(ancla);
  for (let i = 1, f = sumarDias(iso, 1); i <= 7 * cada * 2 + 7; i++, f = sumarDias(f, 1)) {
    if (lista.includes(aFecha(f).getDay()) && (semana(f) - s0) % cada === 0) return f;
  }
  return sumarDias(iso, 7 * cada);
}
// El n-ésimo (1-4) o último (-1) día de la semana `dow` de un mes.
function diaNdelMes(anio, mes, dow, n) {
  if (n < 0) { const u = new Date(anio, mes + 1, 0); u.setDate(u.getDate() - ((u.getDay() - dow + 7) % 7)); return aISO(u); }
  const p = new Date(anio, mes, 1); p.setDate(1 + ((dow - p.getDay() + 7) % 7) + 7 * (n - 1)); return aISO(p);
}
// Cómo describir "el mismo lugar del mes" de una fecha: 3er miércoles, o último miércoles si es la última semana.
export function lugarEnMes(iso) {
  const f = aFecha(iso), n = Math.ceil(f.getDate() / 7);
  const ultimo = f.getDate() + 7 > new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
  return { dow: f.getDay(), n: n > 4 ? -1 : n, ultimo };
}
function siguientePersonal(iso, rep, cada) {
  const u = rep.unidad || 'dia';
  if (u === 'dia') return sumarDias(iso, cada);
  if (u === 'semana') return proximoDiaDeSemana(iso, rep.dias?.length ? rep.dias : [aFecha(iso).getDay()], cada, rep.ancla || iso);
  if (u === 'anio') return sumarMeses(iso, 12 * cada, rep.dia);
  // Meses: el mismo día, el mismo "3er miércoles" o el último día.
  const f = aFecha(iso), destino = new Date(f.getFullYear(), f.getMonth() + cada, 1);
  if (rep.modoMes === 'ultimo') return aISO(new Date(destino.getFullYear(), destino.getMonth() + 1, 0));
  if (rep.modoMes === 'semana') { const l = lugarEnMes(rep.ancla || iso); return diaNdelMes(destino.getFullYear(), destino.getMonth(), l.dow, l.n); }
  return sumarMeses(iso, cada, rep.dia);
}
// ¿Se termina la repetición? (fecha límite o cantidad de veces). n = veces hechas contando esta.
export function repeticionTermina(rep, prox, n) {
  const fin = rep?.tipo === 'personal' ? rep.fin : null;
  if (!fin || fin.tipo === 'nunca') return false;
  if (fin.tipo === 'fecha') return !!fin.fecha && prox > fin.fecha;
  if (fin.tipo === 'veces') return n >= (Number(fin.veces) || 1);
  return false;
}
// Cuántas veces por semana toca (para la racha por semanas de los hábitos que no son diarios). 0 = diario.
export function vecesPorSemana(rep) {
  if (!rep?.tipo) return 0;
  const cada = Math.max(1, Number(rep.cada) || 1);
  if (rep.tipo === 'diaria') return cada === 1 ? 0 : Math.max(1, Math.floor(7 / cada));
  if (rep.tipo === 'dias-habiles') return 5;
  if (rep.tipo === 'semanal') return 1;
  if (rep.tipo === 'dias') return (rep.dias || []).length || 1;
  if (rep.tipo === 'personal') {
    if ((rep.unidad || 'dia') === 'dia') return cada === 1 ? 0 : Math.max(1, Math.floor(7 / cada));
    if (rep.unidad === 'semana') return cada === 1 ? (rep.dias?.length || 1) : 1;
  }
  return 1;
}

export function textoFecha(iso) {
  if (!iso) return '';
  const d = diasEntre(hoy(), iso);
  if (d === 0) return 'Hoy';
  if (d === 1) return 'Mañana';
  if (d === -1) return 'Ayer';
  const f = aFecha(iso);
  const opciones = { weekday: 'short', day: 'numeric', month: 'short' };
  if (f.getFullYear() !== new Date().getFullYear()) opciones.year = 'numeric';
  return f.toLocaleDateString('es-AR', opciones).replace(/[.,]/g, '');
}

export function textoRepeticion(rep) {
  if (!rep?.tipo) return '';
  const r = REPETICIONES.find(x => x.valor === rep.tipo);
  const cada = Number(rep.cada) || 1;
  const listaDias = (d) => { const n = ORDEN_DIAS.filter(x => (d || []).map(Number).includes(x)).map(x => DIAS_SEMANA[x]); return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0] || ''; };
  if (rep.tipo === 'dias') return listaDias(rep.dias) || 'Días fijos';
  if (rep.tipo === 'personal') {
    const u = UNIDADES[rep.unidad || 'dia'];
    let t = cada > 1 ? `Cada ${cada} ${u[1]}` : `Cada ${u[0]}`;
    if (rep.unidad === 'semana' && rep.dias?.length) t += `: ${listaDias(rep.dias)}`;
    if (rep.unidad === 'mes' && rep.modoMes === 'ultimo') t += ', el último día';
    if (rep.unidad === 'mes' && rep.modoMes === 'semana' && rep.ancla) { const l = lugarEnMes(rep.ancla); t += `, el ${l.n < 0 ? 'último' : ORDINAL[l.n]} ${DIAS_SEMANA[l.dow].toLowerCase()}`; }
    if (rep.desdeCompletada) t += ' (desde que la completás)';
    if (rep.fin?.tipo === 'fecha' && rep.fin.fecha) t += ` hasta el ${rep.fin.fecha.split('-').reverse().join('/')}`;
    if (rep.fin?.tipo === 'veces') t += ` · ${Number(rep.fin.veces) || 1} veces`;
    return t;
  }
  if (cada > 1 && r?.unidad) return `Cada ${cada} ${r.unidad}`;
  return r?.nombre || '';
}

export function textoDuracion(min) {
  const m = Number(min);
  if (!m) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), resto = m % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

// ── Consultas ───────────────────────────────────────────────

export const hecha = (t) => t.estado === 'hecha';
export const vencida = (t) => !hecha(t) && !t.aviso && t.fecha && t.fecha < hoy();
// Programada: marcada "ocultar hasta ese día" (o con fecha de inicio de otro módulo) y todavía no llegó.
export const programada = (t) => !hecha(t) && !!t.inicio && t.inicio > hoy();
// Oculta en las listas: programadas y avisos que ya pasaron.
// Las de tu pareja (`para: 'pareja'`, 0.59) no se ven en Tareas: viven en Familia › Tareas y en su mensaje.
export const oculta = (t) => t.para === 'pareja' || programada(t) || (!!t.aviso && !hecha(t) && !!t.fecha && t.fecha < hoy());
export const deHoy = (t) => !hecha(t) && t.fecha === hoy();

// Orden por defecto: fecha y hora, luego creación.
export function ordenar(lista) {
  return [...lista].sort((a, b) =>
    (a.fecha || '9999').localeCompare(b.fecha || '9999')
    || (a.hora || '99').localeCompare(b.hora || '99')
    || a.creado - b.creado);
}

// Orden a mano (dentro de áreas, proyectos, secciones y bandeja).
// Las tareas sin orden propio usan su fecha de creación.
export const ordenEfectivo = (t) => (typeof t.orden === 'number' ? t.orden : t.creado);
export const ordenarManual = (lista) => [...lista].sort((a, b) => ordenEfectivo(a) - ordenEfectivo(b));

const porOrden = (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.creado - b.creado;

// ── Filtros ─────────────────────────────────────────────────

export const FECHAS_FILTRO = [
  { valor: '', texto: 'Cualquier fecha' },
  { valor: 'vencidas', texto: 'Vencidas' },
  { valor: 'hoy', texto: 'Hoy' },
  { valor: 'semana', texto: 'Próximos 7 días' },
  { valor: 'sin-fecha', texto: 'Sin fecha' },
];

export function aplicarFiltro(tareas, f) {
  const palabras = String(f.texto || '').toLowerCase().split(/\s+/).filter(Boolean);
  return tareas.filter(t => {
    if (!f.incluirHechas && hecha(t)) return false;
    if (f.areaId && t.areaId !== f.areaId) return false;
    if (f.proyectoId && t.proyectoId !== f.proyectoId) return false;
    if (f.fecha === 'vencidas' && !vencida(t)) return false;
    if (f.fecha === 'hoy' && t.fecha !== hoy()) return false;
    if (f.fecha === 'semana' && !(t.fecha && t.fecha >= hoy() && t.fecha <= sumarDias(hoy(), 7))) return false;
    if (f.fecha === 'sin-fecha' && t.fecha) return false;
    return palabras.every(p => p.startsWith('#')
      ? (t.etiquetas || []).some(e => e.toLowerCase().startsWith(p.slice(1)))
      : `${t.titulo} ${t.notas || ''} ${(t.etiquetas || []).join(' ')}`.toLowerCase().includes(p));
  });
}

// ── Operaciones ─────────────────────────────────────────────

const migrandoAhora = new Set();   // evita convertir dos veces si se carga en paralelo

export function crearModelo(ctx) {
  const col = {
    areas: ctx.datos('areas'),
    proyectos: ctx.datos('proyectos'),
    secciones: ctx.datos('secciones'),
    tareas: ctx.datos('tareas'),
    comentarios: ctx.datos('comentarios'),
    filtros: ctx.datos('filtros'),
    ajustes: ctx.datos('ajustes'),
  };
  const DIAS_PAPELERA = 30;
  const enPapelera = (x) => !!x.enPapelera;

  async function cargar() {
    const [todasAreas, todosProyectos, todasSecciones, todasTareas, comentarios, filtros, ajustes] = await Promise.all(
      [col.areas.listar(), col.proyectos.listar(), col.secciones.listar(), col.tareas.listar(),
        col.comentarios.listar(), col.filtros.listar(), col.ajustes.listar()]);
    // Lo que está en la papelera no se ve en ningún lado; lo que pasó los 30 días se borra.
    const vence = Date.now() - DIAS_PAPELERA * 86_400_000;
    const papelera = [];
    for (const [tipo, lista] of [['areas', todasAreas], ['proyectos', todosProyectos], ['secciones', todasSecciones], ['tareas', todasTareas]]) {
      for (const x of lista.filter(enPapelera)) {
        if (x.enPapelera < vence) col[tipo].borrar(x.id).catch(() => {});
        else papelera.push({ tipo, item: x });
      }
    }
    let areas = todasAreas.filter(x => !enPapelera(x));
    let proyectos = todosProyectos.filter(x => !enPapelera(x));
    // Sistemas y sus proyectos: si la PC y el celular los crearon a la vez,
    // quedan dos. Se deja el más viejo y se le pasan las tareas del otro.
    const juntarDuplicados = (lista, clave, coleccion, campoTarea) => {
      const grupos = new Map();
      for (const x of [...lista].sort((a, b) => a.creado - b.creado)) {
        const k = clave(x);
        if (!k) continue;
        if (!grupos.has(k)) { grupos.set(k, x); continue; }
        const queda = grupos.get(k);
        for (const t of todasTareas.filter(t => t[campoTarea] === x.id)) { t[campoTarea] = queda.id; col.tareas.actualizar(t.id, { [campoTarea]: queda.id }).catch(() => {}); }
        if (coleccion === 'areas') for (const p of todosProyectos.filter(p => p.areaId === x.id)) { p.areaId = queda.id; col.proyectos.actualizar(p.id, { areaId: queda.id }).catch(() => {}); }
        col[coleccion].borrar(x.id).catch(() => {});
        lista = lista.filter(y => y !== x);
      }
      return lista;
    };
    areas = juntarDuplicados(areas, a => (a.sistema ? 'sistema' : ''), 'areas', 'areaId');
    proyectos = juntarDuplicados(proyectos, p => (p.sistema ? `sistema:${p.sistema}` : ''), 'proyectos', 'proyectoId');
    const secciones = todasSecciones.filter(x => !enPapelera(x));
    let tareas = todasTareas.filter(x => !enPapelera(x));
    // Subtareas viejas (lista simple) → tareas hijas. Si dos dispositivos las
    // convirtieron a la vez, quedan duplicadas: se deja una sola.
    const migradas = new Map();
    for (const t of [...tareas].sort((a, b) => a.creado - b.creado)) {
      if (!t.migradaDe) continue;
      if (migradas.has(t.migradaDe)) { col.tareas.borrar(t.id).catch(() => {}); tareas = tareas.filter(x => x !== t); }
      else migradas.set(t.migradaDe, t);
    }
    for (const t of tareas.filter(t => (t.subtareas || []).length)) {
      let orden = Date.now();
      for (const sub of t.subtareas) {
        const clave = `${t.id}:${sub.id}`;
        if (!migradas.has(clave) && !migrandoAhora.has(clave) && String(sub.texto || '').trim()) {
          migrandoAhora.add(clave);
          const nueva = {
            titulo: String(sub.texto).trim(), estado: sub.hecha ? 'hecha' : 'pendiente', padreId: t.id, migradaDe: clave,
            areaId: t.areaId || '', proyectoId: t.proyectoId || '', seccionId: t.seccionId || '',
            fecha: '', hora: '', notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: orden++,
            completada: null,
          };
          const id = await col.tareas.crear(nueva);
          migradas.set(clave, true);
          tareas.push({ ...nueva, id, creado: Date.now(), modificado: Date.now() });
        }
      }
      await col.tareas.actualizar(t.id, { subtareas: [] });
      t.subtareas = [];
    }
    // Ahora hay una sola fecha: las que solo tenían fecha de inicio pasan a tener esa fecha.
    for (const t of tareas.filter(t => t.inicio && !t.fecha)) {
      t.fecha = t.inicio;
      col.tareas.actualizar(t.id, { fecha: t.fecha }).catch(() => {});
    }
    areas.sort(porOrden); proyectos.sort(porOrden); secciones.sort(porOrden);
    comentarios.sort((a, b) => a.creado - b.creado);
    filtros.sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Las programadas (fecha de inicio futura) y los avisos pasados no se ven en las listas.
    const todas = tareas;
    tareas = todas.filter(t => !oculta(t));
    const programadas = todas.filter(programada);
    const d = { areas, proyectos, secciones, tareas, todas, programadas, comentarios, filtros, ajustes, papelera };
    // Proyectos ocultos de Hoy e Inicio (por un tiempo o hasta mostrarlos).
    const ahora = Date.now();
    d.proyectoOculto = (p) => !!p && (p.ocultoHasta === -1 || (Number(p.ocultoHasta) || 0) > ahora);
    d.enOculto = (t) => !!t.proyectoId && d.proyectoOculto(proyectos.find(p => p.id === t.proyectoId));
    d.ajuste = (clave) => ajustes.find(a => a.clave === clave);
    d.comentariosDe = (tareaId) => comentarios.filter(c => c.tareaId === tareaId);
    d.filtro = (id) => filtros.find(f => f.id === id);
    d.area = (id) => areas.find(a => a.id === id);
    d.proyecto = (id) => proyectos.find(p => p.id === id);
    d.seccion = (id) => secciones.find(s => s.id === id);
    d.tarea = (id) => todas.find(t => t.id === id);
    d.hijas = (id) => ordenarManual(tareas.filter(t => t.padreId === id));
    d.padre = (t) => (t?.padreId ? tareas.find(x => x.id === t.padreId) || null : null);
    return d;
  }

  // Subtareas, subtareas de subtareas, etc.
  async function descendientes(id) {
    const todas = (await col.tareas.listar()).filter(t => !enPapelera(t));
    const salida = [];
    const juntar = (pid) => { for (const t of todas.filter(t => t.padreId === pid)) { salida.push(t); juntar(t.id); } };
    juntar(id);
    return salida;
  }

  const siguienteOrden = async (coleccion, filtro = () => true) =>
    Math.max(0, ...(await coleccion.listar()).filter(filtro).map(x => x.orden ?? 0)) + 1;

  // Normaliza lo que viene del editor o de otros módulos.
  function normalizar(datos) {
    const t = { ...datos };
    t.titulo = String(t.titulo || '').trim();
    t.estado = t.estado === 'hecha' ? 'hecha' : 'pendiente';
    delete t.prioridad;                       // ya no se usa
    t.etiquetas = Array.isArray(t.etiquetas) ? t.etiquetas.filter(Boolean) : [];
    t.subtareas = Array.isArray(t.subtareas) ? t.subtareas.filter(s => s?.texto) : [];
    t.adjuntos = Array.isArray(t.adjuntos) ? t.adjuntos.filter(a => a?.driveId || a?.pendiente) : [];
    if (!t.fecha) { t.fecha = ''; t.hora = ''; }
    if (t.repeticion?.tipo && t.repeticion.tipo !== 'dias-habiles' && t.fecha) {
      t.repeticion = { ...t.repeticion, dia: Number(t.fecha.slice(8, 10)) };
    }
    if (t.repeticion?.tipo === 'personal' && t.fecha) t.repeticion = { ...t.repeticion, ancla: t.fecha };
    if (!t.repeticion?.tipo) t.repeticion = null;
    if (t.inicio && !t.fecha) t.fecha = t.inicio;
    if (t.inicio && t.fecha && t.inicio > t.fecha) t.inicio = t.fecha;
    if (!t.areaId) t.proyectoId = '';
    if (!t.proyectoId) t.seccionId = '';
    t.padreId = t.padreId || '';
    return t;
  }

  // ── Área "Sistemas": ahí caen las tareas que crean otros módulos ──
  async function areaSistemas() {
    const areas = (await col.areas.listar()).filter(a => !enPapelera(a));
    const marcadas = areas.filter(a => a.sistema).sort((a, b) => a.creado - b.creado);
    if (marcadas.length) {
      // Si dos dispositivos la crearon a la vez, queda una sola.
      for (const extra of marcadas.slice(1)) {
        for (const t of (await col.tareas.listar()).filter(t => t.areaId === extra.id)) await col.tareas.actualizar(t.id, { areaId: marcadas[0].id });
        await col.areas.borrar(extra.id);
      }
      if (marcadas[0].archivada) await col.areas.actualizar(marcadas[0].id, { archivada: false });
      return marcadas[0].id;
    }
    return col.areas.crear({ nombre: 'Sistemas', icono: 'engranaje', sistema: true, archivada: false, orden: await siguienteOrden(col.areas) });
  }

  // Claves (origen.clave) de las tareas pendientes de un módulo.
  async function pendientesDeSistema(prefijo) {
    return (await col.tareas.listar())
      .filter(t => !enPapelera(t) && !hecha(t) && String(t.origen?.clave || '').startsWith(prefijo))
      .map(t => t.origen.clave);
  }

  // Proyectos fijos de Sistemas: Finanzas, Feriados y Eventos.
  const PROYECTOS_SISTEMA = {
    finanzas: { nombre: 'Finanzas', icono: 'plata' },
    feriados: { nombre: 'Feriados', icono: 'estrella' },
    eventos: { nombre: 'Eventos', icono: 'calendario' },
    bitacora: { nombre: 'Bitácora', icono: 'libro' },
    filmoteca: { nombre: 'Filmoteca', icono: 'estrella' },
  };
  async function proyectoSistema(clave) {
    const areaId = await areaSistemas();
    const proys = (await col.proyectos.listar()).filter(p => !enPapelera(p) && p.sistema === clave).sort((a, b) => a.creado - b.creado);
    if (proys.length) {
      for (const extra of proys.slice(1)) {
        for (const t of (await col.tareas.listar()).filter(t => t.proyectoId === extra.id)) await col.tareas.actualizar(t.id, { proyectoId: proys[0].id });
        await col.proyectos.borrar(extra.id);
      }
      const p = proys[0];
      if (p.areaId !== areaId || p.archivado) await col.proyectos.actualizar(p.id, { areaId, archivado: false });
      return { areaId, proyectoId: p.id };
    }
    const def = PROYECTOS_SISTEMA[clave] || { nombre: clave, icono: 'proyecto' };
    const id = await col.proyectos.crear({ nombre: def.nombre, icono: def.icono, areaId, sistema: clave, archivado: false, orden: await siguienteOrden(col.proyectos, p => p.areaId === areaId) });
    return { areaId, proyectoId: id };
  }

  // Dónde va una tarea automática: 'sistema:finanzas' | 'sistema:feriados' |
  // 'sistema:eventos' | 'area:<id>'.
  const lugares = new Map();
  async function lugarDe(destino) {
    if (lugares.has(destino)) return lugares.get(destino);
    let lugar;
    if (String(destino).startsWith('nombre:')) {
      const n = destino.slice(7).toLowerCase();
      const a = (await col.areas.listar()).find(x => !enPapelera(x) && !x.archivada && String(x.nombre).toLowerCase() === n);
      lugar = a ? { areaId: a.id, proyectoId: '' } : await proyectoSistema('eventos');
    } else if (String(destino).startsWith('area:')) {
      const id = destino.slice(5);
      const a = (await col.areas.listar()).find(x => x.id === id && !enPapelera(x));
      lugar = a ? { areaId: id, proyectoId: '' } : await proyectoSistema('eventos');
    } else {
      lugar = await proyectoSistema(String(destino || 'sistema:eventos').replace('sistema:', '') || 'eventos');
    }
    lugares.set(destino, lugar);
    return lugar;
  }

  // Las notas de una tarea automática: arriba lo que trae el otro módulo,
  // abajo (después de la raya) lo que escribas vos, que nunca se pisa.
  const RAYA = '\n———\n';
  const notasTuyas = (notas) => { const n = String(notas || ''); const k = n.indexOf(RAYA); return k >= 0 ? n.slice(k + RAYA.length) : (n.startsWith('———') ? '' : n); };
  const armarNotas = (bloque, tuyas) => (bloque ? `${bloque}${RAYA}${tuyas || ''}` : (tuyas || ''));

  // Pone al día las tareas automáticas de un módulo:
  //  - crea las que faltan; actualiza título, fecha, hora y lugar; completa las que ya se hicieron;
  //  - las pendientes con ese prefijo que ya no vienen se borran (si no tienen nada tuyo:
  //    notas, comentarios o adjuntos); si tienen algo tuyo quedan con "(cancelada)";
  //  - "conservarAntesDe": las pendientes con fecha anterior no se tocan (reuniones pasadas).
  async function sincronizarSistema({ modulo, prefijo, tareas: deseadas = [], conservarAntesDe = '' }) {
    if (!prefijo) return;
    lugares.clear();
    const todas = (await col.tareas.listar()).filter(t => !enPapelera(t) && String(t.origen?.clave || '').startsWith(prefijo));
    const porClave = new Map();
    for (const t of todas.sort((a, b) => a.creado - b.creado)) {
      if (porClave.has(t.origen.clave)) { await col.tareas.borrar(t.id); continue; }   // duplicada
      porClave.set(t.origen.clave, t);
    }
    const quedan = new Set();
    for (const x of deseadas) {
      quedan.add(x.clave);
      const t = porClave.get(x.clave);
      const lugar = await lugarDe(x.destino || 'sistema:eventos');
      const base = {
        titulo: x.titulo, fecha: x.fecha || '', hora: x.hora || '', inicio: x.inicio || '',
        duracion: x.duracion || '', aviso: !!x.aviso, recordatorio: x.recordatorio || '',
      };
      if (!t) {
        if (x.hecha) continue;
        await col.tareas.crear({
          ...base, notas: armarNotas(x.notas, ''), estado: 'pendiente', ...lugar, seccionId: '', padreId: '',
          etiquetas: [], subtareas: [], adjuntos: [], orden: Date.now(), origen: { modulo, clave: x.clave, ...(x.enlace ? { enlace: x.enlace } : {}) },
        });
        continue;
      }
      if (hecha(t)) continue;                       // ya completada: se deja así
      const cambios = { ...base, notas: armarNotas(x.notas, notasTuyas(t.notas)) };
      if ((x.enlace || '') !== (t.origen?.enlace || '')) cambios.origen = { ...t.origen, enlace: x.enlace || '' };
      if (t.areaId !== lugar.areaId || (t.proyectoId || '') !== lugar.proyectoId) Object.assign(cambios, lugar, { seccionId: '' });
      if (x.hecha) { await col.tareas.actualizar(t.id, { ...cambios, estado: 'hecha', completada: Date.now() }); continue; }
      const distinto = Object.keys(cambios).some(k => String(t[k] ?? '') !== String(cambios[k] ?? ''));
      if (distinto) await col.tareas.actualizar(t.id, cambios);
    }
    const comentarios = await col.comentarios.listar();
    for (const [clave, t] of porClave) {
      if (quedan.has(clave) || hecha(t)) continue;
      if (conservarAntesDe && t.fecha && t.fecha < conservarAntesDe) continue;
      const tuyo = notasTuyas(t.notas).trim() || (t.adjuntos || []).length || comentarios.some(c => c.tareaId === t.id);
      if (tuyo) {
        if (!/\(cancelada\)$/.test(t.titulo)) await col.tareas.actualizar(t.id, { titulo: `${t.titulo} (cancelada)`, origen: { ...t.origen, clave: `${t.origen.clave}#cancelada` } });
      } else await col.tareas.borrar(t.id);
    }
  }

  // Ocultar un proyecto de Hoy, Inicio y contadores por un tiempo (o hasta mostrarlo).
  // hasta: milisegundos, o -1 = hasta que lo vuelvas a mostrar; 0 = visible.
  const ocultarProyecto = (id, hasta) => col.proyectos.actualizar(id, { ocultoHasta: hasta });

  // Orden de proyectos y secciones (arrastrando).
  async function moverEn(coleccion, id, antesId, despuesId) {
    const lista = await coleccion.listar();
    const ord = (x) => lista.find(y => y.id === x)?.orden ?? 0;
    let orden;
    if (antesId && despuesId) orden = (ord(antesId) + ord(despuesId)) / 2;
    else if (antesId) orden = ord(antesId) + 1;
    else if (despuesId) orden = ord(despuesId) - 1;
    else return;
    return coleccion.actualizar(id, { orden });
  }

  return {
    cargar,
    areaSistemas,
    pendientesDeSistema,
    sincronizarSistema,
    ocultarProyecto,
    moverProyecto: (id, a, b) => moverEn(col.proyectos, id, a, b),
    moverSeccion: (id, a, b) => moverEn(col.secciones, id, a, b),

    async crearTarea(datos) {
      const t = normalizar(datos);
      if (!t.titulo) throw new Error('La tarea necesita un título');
      t.estado = 'pendiente';
      if (typeof t.orden !== 'number') t.orden = Date.now();   // las nuevas van al final
      return col.tareas.crear(t);
    },

    async guardarTarea(id, datos) {
      const t = normalizar(datos);
      if (!t.titulo) throw new Error('La tarea necesita un título');
      const antes = await col.tareas.obtener(id);
      t.estado = antes?.estado === 'hecha' ? 'hecha' : 'pendiente';
      if (antes?.padreId && !datos.padreId) t.padreId = antes.padreId;
      await col.tareas.actualizar(id, t);
      // Si la tarea cambió de lugar, sus subtareas la siguen.
      if (antes && (antes.areaId !== t.areaId || antes.proyectoId !== t.proyectoId || antes.seccionId !== t.seccionId)) {
        for (const h of await descendientes(id)) await col.tareas.actualizar(h.id, { areaId: t.areaId, proyectoId: t.proyectoId, seccionId: t.seccionId });
      }
    },

    async borrarTarea(id) {
      for (const x of [...await descendientes(id), { id }]) {
        for (const c of (await col.comentarios.listar()).filter(c => c.tareaId === x.id)) await col.comentarios.borrar(c.id);
        await col.tareas.borrar(x.id);
      }
    },

    // Subtarea nueva: hereda el lugar de la madre.
    async crearSubtarea(madre, titulo) {
      return this.crearTarea({ titulo, padreId: madre.id, areaId: madre.areaId || '', proyectoId: madre.proyectoId || '', seccionId: madre.seccionId || '' });
    },
    descendientes: (id) => descendientes(id),

    // Comentarios
    comentar(tareaId, texto, adjuntos = []) {
      const limpios = (adjuntos || []).filter(a => a?.driveId || a?.pendiente);
      return col.comentarios.crear({ tareaId, texto: String(texto || '').trim(), adjuntos: limpios, editado: false });
    },
    editarComentario: (id, texto) => col.comentarios.actualizar(id, { texto: texto.trim(), editado: true }),
    borrarComentario: (id) => col.comentarios.borrar(id),

    // Filtros guardados
    crearFiltro: (f) => col.filtros.crear(f),
    actualizarFiltro: (id, f) => col.filtros.actualizar(id, f),
    borrarFiltro: (id) => col.filtros.borrar(id),

    // Reemplaza adjuntos que estaban en espera por su versión ya subida.
    async actualizarAdjunto(t, pendiente, archivo) {
      if (!(t.adjuntos || []).some(a => a.pendiente === pendiente)) return false;
      await col.tareas.actualizar(t.id, { adjuntos: t.adjuntos.map(a => a.pendiente === pendiente ? archivo : a) });
      return true;
    },
    async actualizarAdjuntoComentarios(pendiente, archivo) {
      for (const c of await col.comentarios.listar()) {
        if (!(c.adjuntos || []).some(a => a.pendiente === pendiente)) continue;
        await col.comentarios.actualizar(c.id, { adjuntos: c.adjuntos.map(a => a.pendiente === pendiente ? archivo : a) });
      }
    },

    // Completar. Si se repite, la tarea no se cierra: pasa a la próxima fecha.
    // Devuelve la próxima fecha, o null si quedó hecha.
    async completar(t) {
      if (t.repeticion?.tipo) {
        // "Desde que la completás" (personalizado): la próxima se cuenta desde hoy.
        // Si estaba pospuesta, la serie sigue desde donde le tocaba (fechaSerie), no desde el día al que la moviste.
        const base = t.repeticion.desdeCompletada ? hoy() : (t.fechaSerie || t.fecha || hoy());
        // Avanza una sola vez desde su propia fecha (como Asana): si la
        // próxima sigue en el pasado, queda vencida hasta completarla de nuevo.
        const prox = siguienteFecha(base, t.repeticion);
        // Personalizado con fin (fecha o cantidad de veces): la última vez queda hecha.
        const vecesHechas = (Number(t.repHechas) || 0) + 1;
        if (repeticionTermina(t.repeticion, prox, vecesHechas)) {
          const ahora = Date.now();
          await col.tareas.actualizar(t.id, { ...t, estado: 'hecha', completada: ahora, repHechas: vecesHechas, ultimaCompletada: ahora, completadas: [...(t.completadas || []), ahora].slice(-400) });
          return null;
        }
        const corrimiento = diasEntre(t.fecha || base, prox);
        const ahora = Date.now();
        await col.tareas.actualizar(t.id, {
          ...t,
          fecha: prox,
          fechaSerie: '',
          inicio: t.inicio ? sumarDias(t.inicio, corrimiento) : '',
          recordatorio: t.recordatorio ? `${sumarDias(t.recordatorio.slice(0, 10), corrimiento)}${t.recordatorio.slice(10)}` : '',
          estado: 'pendiente',
          subtareas: (t.subtareas || []).map(s => ({ ...s, hecha: false })),
          ultimaCompletada: ahora,
          repHechas: vecesHechas,
          // Registro de cada vez que se completó (para el Resumen).
          completadas: [...(t.completadas || []), ahora].slice(-400),
          // Dónde estaba antes de avanzar, para poder deshacer la última vez.
          anteriores: [...(t.anteriores || []), { fecha: t.fecha || '', inicio: t.inicio || '', recordatorio: t.recordatorio || '', ultimaCompletada: t.ultimaCompletada || null, fechaSerie: t.fechaSerie || '' }].slice(-5),
          completada: null,
        });
        // Rutinas: una tarea que se repite con pasos (subtareas) vuelve a empezar con los pasos sin tildar.
        for (const hija of (await col.tareas.listar()).filter(x => x.padreId === t.id && x.estado === 'hecha' && !enPapelera(x))) {
          await col.tareas.actualizar(hija.id, { estado: 'pendiente', completada: null });
        }
        return prox;
      }
      await col.tareas.actualizar(t.id, { ...t, estado: 'hecha', completada: Date.now() });
      return null;
    },

    // Completa las subtareas pendientes (las que se repiten pasan a su próxima fecha).
    async completarSubtareas(t) {
      for (const x of await descendientes(t.id)) if (!hecha(x)) await this.completar(x);
    },

    // Guarda el nuevo lugar de una tarea: queda entre "antes" y "despues".
    // Solo cambia esa tarea, así la sincronización no choca con nada.
    async moverTarea(id, antes, despues) {
      let orden;
      if (antes && despues) orden = (ordenEfectivo(antes) + ordenEfectivo(despues)) / 2;
      else if (antes) orden = ordenEfectivo(antes) + 1000;
      else if (despues) orden = ordenEfectivo(despues) - 1000;
      else return;
      return col.tareas.actualizar(id, { orden });
    },

    async reabrir(t) {
      // Copia tildada de una repetida: se deshace la última vez (si se puede).
      if (t.copiaRepe) return t.repeHoy ? this.deshacerRepeticion(t.id) : undefined;
      return col.tareas.actualizar(t.id, { ...t, estado: 'pendiente', completada: null });
    },

    // Deshace la última vez que se completó una tarea que se repite:
    // vuelve a su fecha anterior y se borra esa marca del registro.
    async deshacerRepeticion(id) {
      const t = await col.tareas.obtener(id);
      if (!t?.repeticion?.tipo || !t.anteriores?.length) return;
      const anteriores = [...t.anteriores];
      const prev = anteriores.pop();
      // Un "No lo hice" se deshace sacando ese día de noHechas (no hay completada que sacar).
      await col.tareas.actualizar(t.id, {
        ...t, fecha: prev.fecha, inicio: prev.inicio, recordatorio: prev.recordatorio, fechaSerie: prev.fechaSerie || '',
        ultimaCompletada: prev.ultimaCompletada || null,
        ...(prev.noHecha ? { noHechas: (t.noHechas || []).slice(0, -1) } : {
          completadas: (t.completadas || []).slice(0, -1),
          repHechas: Math.max(0, (Number(t.repHechas) || 0) - 1) }),
        anteriores,
      });
    },

    // Cambiar solo la fecha (Planificador). Sin fecha, tampoco queda la hora.
    cambiarFecha: (t, fecha) => col.tareas.actualizar(t.id, fecha ? { fecha } : { fecha: '', hora: '' }),

    async alternarSubtarea(t, subId) {
      const subtareas = (t.subtareas || []).map(s => s.id === subId ? { ...s, hecha: !s.hecha } : s);
      return col.tareas.actualizar(t.id, { ...t, subtareas });
    },

    // Áreas
    async crearArea(nombre) {
      return col.areas.crear({ nombre: nombre.trim(), orden: await siguienteOrden(col.areas), archivada: false });
    },
    renombrarArea: (id, nombre) => col.areas.actualizar(id, { nombre: nombre.trim() }),
    archivarArea: (id, archivada = true) => col.areas.actualizar(id, { archivada }),

    // Proyectos
    async crearProyecto(areaId, nombre, padreId = '') {
      return col.proyectos.crear({
        nombre: nombre.trim(), areaId, archivado: false, padreId,
        orden: await siguienteOrden(col.proyectos, p => p.areaId === areaId && (p.padreId || '') === padreId),
      });
    },
    // Meter una carpeta dentro de otra ('' = arriba de todo). No deja meterla en sí misma ni en una hija suya.
    async moverCarpeta(id, padreId = '') {
      const todos = await col.proyectos.listar();
      for (let x = todos.find(p => p.id === padreId); x; x = todos.find(p => p.id === x.padreId)) if (x.id === id) return false;
      const destino = todos.find(p => p.id === padreId);
      const cambios = { padreId, orden: await siguienteOrden(col.proyectos, p => p.areaId === (destino?.areaId || todos.find(q => q.id === id)?.areaId) && (p.padreId || '') === padreId) };
      await col.proyectos.actualizar(id, cambios);
      return true;
    },
    // Color y nota de una carpeta (lo demás tiene su propia función).
    cambiarCarpeta: (id, cambios) => col.proyectos.actualizar(id, cambios),
    renombrarProyecto: (id, nombre) => col.proyectos.actualizar(id, { nombre: nombre.trim() }),
    archivarProyecto: (id, archivado = true) => col.proyectos.actualizar(id, { archivado }),

    // Secciones
    async crearSeccion(proyectoId, nombre) {
      return col.secciones.crear({
        nombre: nombre.trim(), proyectoId,
        orden: await siguienteOrden(col.secciones, s => s.proyectoId === proyectoId),
      });
    },
    renombrarSeccion: (id, nombre) => col.secciones.actualizar(id, { nombre: nombre.trim() }),

    // Al borrar una sección, sus tareas quedan en el proyecto, sin sección.
    async borrarSeccion(id) {
      for (const t of (await col.tareas.listar()).filter(t => t.seccionId === id)) {
        await col.tareas.actualizar(t.id, { seccionId: '' });
      }
      return col.secciones.borrar(id);
    },

    // Ícono de un área o proyecto.
    ponerIcono: (tipo, id, icono) => col[tipo].actualizar(id, { icono }),
    archivarSeccion: (id, archivada = true) => col.secciones.actualizar(id, { archivada }),

    // Hojas de arriba, modo compacto y límite: se guardan por dispositivo (PC o celular).
    async guardarHojas(clave, cambios) {
      const existente = (await col.ajustes.listar()).find(a => a.clave === clave);
      if (existente) return col.ajustes.actualizar(existente.id, cambios);
      return col.ajustes.crear({ clave, ...cambios });
    },

    // ── Eliminar con papelera ──
    // tipo: 'areas' | 'proyectos' | 'secciones'.
    // modo: 'todo' (se elimina con todo lo que tiene) o 'reubicar'.
    // destino (si reubica): { areaId, proyectoId, seccionId } donde van las tareas.
    //   Si es un área sin proyecto, los proyectos del área eliminada pasan enteros a esa área.
    // completadas (si reubica): 'mover' o 'eliminar'.
    // Devuelve una función para deshacer.
    async eliminar(tipo, id, { modo = 'todo', destino = null, completadas = 'mover' } = {}) {
      const grupo = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const marca = { enPapelera: Date.now(), papeleraGrupo: grupo };
      const [areas, proyectos, secciones, tareas] = await Promise.all([col.areas.listar(), col.proyectos.listar(), col.secciones.listar(), col.tareas.listar()]);
      const vivos = (l) => l.filter(x => !enPapelera(x));
      // Lo que cuelga del elemento.
      let proys = [], secs = [], ts = [];
      if (tipo === 'areas') {
        proys = vivos(proyectos).filter(p => p.areaId === id);
        secs = vivos(secciones).filter(x => proys.some(p => p.id === x.proyectoId));
        ts = vivos(tareas).filter(t => t.areaId === id);
      } else if (tipo === 'proyectos') {
        secs = vivos(secciones).filter(x => x.proyectoId === id);
        ts = vivos(tareas).filter(t => t.proyectoId === id);
      } else {
        ts = vivos(tareas).filter(t => t.seccionId === id);
      }
      const deshacer = [];
      const papeleraDe = async (coleccion, x) => { await col[coleccion].actualizar(x.id, marca); deshacer.push(() => col[coleccion].actualizar(x.id, { enPapelera: null, papeleraGrupo: null })); };
      const mover = async (t, cambios) => {
        const antes = { areaId: t.areaId || '', proyectoId: t.proyectoId || '', seccionId: t.seccionId || '' };
        await col.tareas.actualizar(t.id, cambios);
        deshacer.push(() => col.tareas.actualizar(t.id, antes));
      };

      await papeleraDe(tipo, { id });
      if (modo === 'todo' || !destino) {
        for (const p of proys) await papeleraDe('proyectos', p);
        for (const x of secs) await papeleraDe('secciones', x);
        for (const t of ts) await papeleraDe('tareas', t);
      } else {
        const d = { areaId: destino.areaId || '', proyectoId: destino.proyectoId || '', seccionId: destino.seccionId || '' };
        // Un área entera a otra área: los proyectos pasan con sus secciones y sus tareas.
        const proyectosPasan = tipo === 'areas' && d.areaId && !d.proyectoId;
        for (const p of proys) {
          if (proyectosPasan) {
            await col.proyectos.actualizar(p.id, { areaId: d.areaId });
            deshacer.push(() => col.proyectos.actualizar(p.id, { areaId: id }));
          } else {
            await papeleraDe('proyectos', p);
            for (const x of secs.filter(x => x.proyectoId === p.id)) await papeleraDe('secciones', x);
          }
        }
        if (!proyectosPasan) for (const x of secs.filter(x => !proys.length || !proys.some(p => p.id === x.proyectoId))) await papeleraDe('secciones', x);
        for (const t of ts) {
          if (hecha(t) && completadas === 'eliminar') { await papeleraDe('tareas', t); continue; }
          if (proyectosPasan && t.proyectoId && proys.some(p => p.id === t.proyectoId)) await mover(t, { areaId: d.areaId });
          else await mover(t, d);
        }
      }
      return async () => { for (const f of deshacer.reverse()) await f(); };
    },

    // Recupera todo lo que se eliminó junto.
    async recuperar(grupo) {
      for (const tipo of ['areas', 'proyectos', 'secciones', 'tareas']) {
        const lista = await col[tipo].listar();
        for (const x of lista.filter(x => x.papeleraGrupo === grupo)) {
          await col[tipo].actualizar(x.id, { enPapelera: null, papeleraGrupo: null });
          // Si su área o proyecto también está en la papelera, vuelve con él.
          const padre = tipo === 'proyectos' ? ['areas', x.areaId] : tipo === 'secciones' ? ['proyectos', x.proyectoId] : null;
          if (padre) {
            const p = (await col[padre[0]].listar()).find(y => y.id === padre[1]);
            if (p?.enPapelera) await col[padre[0]].actualizar(p.id, { enPapelera: null, papeleraGrupo: null });
          }
        }
      }
    },

    // Borra de verdad lo que está en la papelera (todo, o un grupo).
    async vaciarPapelera(grupo = null) {
      for (const tipo of ['tareas', 'secciones', 'proyectos', 'areas']) {
        for (const x of (await col[tipo].listar()).filter(x => x.enPapelera && (!grupo || x.papeleraGrupo === grupo))) await col[tipo].borrar(x.id);
      }
    },

    // Pasa una tarea a otra fecha (deslizar a la izquierda = mañana).
    // Si se pasa para más adelante una que ya era de hoy o vencida, se cuenta (filtro "Pasadas a mañana 3+ veces").
    // 0.71: en una que se repite, mover la fecha es POSPONER esa vez: se guarda en `fechaSerie` dónde le tocaba,
    // y al completarla (o "No lo hice") la siguiente se calcula desde ahí, así la serie no se corre.
    async cambiarFecha(t, fecha) {
      const act = (await col.tareas.obtener(t.id)) || t;
      const extra = act.fecha && fecha > act.fecha && act.fecha <= hoy() ? { postergada: (act.postergada || 0) + 1 } : {};
      if (act.repeticion?.tipo && fecha) {
        const serie = act.fechaSerie || act.fecha || '';
        extra.fechaSerie = serie && serie !== fecha ? serie : '';
      }
      return col.tareas.actualizar(t.id, { fecha, ...extra });
    },

    // "No lo hice" (0.71): una que se repite salta a la próxima vez que le toca, sin contar como hecha;
    // ese día queda anotado en `noHechas` (punto rojo en el Inicio, corta la racha).
    async noLoHice(t) {
      const act = (await col.tareas.obtener(t.id)) || t;
      if (!act.repeticion?.tipo) return null;
      const base = act.fechaSerie || act.fecha || hoy();
      const prox = siguienteFecha(base, act.repeticion);
      const corr = diasEntre(act.fecha || base, prox);
      await col.tareas.actualizar(act.id, {
        fecha: prox, fechaSerie: '',
        inicio: act.inicio ? sumarDias(act.inicio, corr) : '',
        recordatorio: act.recordatorio ? `${sumarDias(act.recordatorio.slice(0, 10), corr)}${act.recordatorio.slice(10)}` : '',
        noHechas: [...(act.noHechas || []), base].slice(-200),
        anteriores: [...(act.anteriores || []), { fecha: act.fecha || '', inicio: act.inicio || '', recordatorio: act.recordatorio || '', ultimaCompletada: act.ultimaCompletada || null, noHecha: true, fechaSerie: act.fechaSerie || '' }].slice(-5),
        subtareas: (act.subtareas || []).map(s => ({ ...s, hecha: false })),
      });
      return prox;
    },

    // Mueve un elemento un lugar arriba (-1) o abajo (+1) entre sus hermanos.
    async mover(tipo, id, direccion, hermanos) {
      const lista = [...hermanos].sort(porOrden);
      const i = lista.findIndex(x => x.id === id);
      const j = i + direccion;
      if (i < 0 || j < 0 || j >= lista.length) return;
      [lista[i], lista[j]] = [lista[j], lista[i]];
      for (const [n, x] of lista.entries()) {
        if (x.orden !== n + 1) await col[tipo].actualizar(x.id, { orden: n + 1 });
      }
    },
  };
}
