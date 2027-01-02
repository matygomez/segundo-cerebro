// ─────────────────────────────────────────────────────────────
// Módulo Tareas.
//
// Ofrece al resto de la app:
//   - Inicio: bloque "Hoy" y botón "Nueva tarea"
//   - Captura rápida: lo que escribís llega a la Bandeja de entrada
//   - Acción "crear-tarea" para que otros módulos creen tareas
//   - Resumen para el widget (a futuro)
// ─────────────────────────────────────────────────────────────

import { crearModelo, hecha, vencida, deHoy, siguienteFecha, repeticionTermina, textoRepeticion, hoy, sumarDias, textoFecha } from './modelo.js';
const aISOms = (ms) => { const f = new Date(ms); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
import { pantallaTareas, cargarEstilos, alternarHecha, abrirFiltrosPC, ic, hojasDe, configuracionTareas } from './vistas.js';
import { filtroDe, cuantasCumplen } from './pc.js';
import { abrirEditor, pedirNombre } from './editor.js';
import { sincronizarCalendario } from './calendario.js';
import { pantallaMes, panelesMes, configuracionMes, columnaMes } from './mes.js';
import { configuracionBase, sincronizarBase, leerBase, base, baseGuardada } from './base.js';
import { panelIdentidad, configuracionIdentidad, cargarDiasDificiles, racha, diasHechos } from './identidad.js';
import { panelGlobo, sincronizarTareaRevision, abrirRevisionSuelta } from './revision.js';

// En el celular, el teclado solo se abre si el foco se pide en el mismo toque.
// Como la ventana de la tarea se abre un instante después, se enfoca antes un
// campo invisible y la ventana le pasa el foco al título.
function abrirTecladoYa() {
  const i = document.createElement('input');
  i.setAttribute('aria-hidden', 'true');
  i.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
  document.body.append(i);
  i.focus();
  setTimeout(() => i.remove(), 2500);
}

export default {
  id: 'tareas',
  nombre: 'Tareas',

  // #/tareas/mes es el Mes (antes el módulo Calendario); el resto, las vistas de siempre.
  pantalla: (contenedor, ctx, sub = []) => (sub[0] === 'mes' ? pantallaMes(contenedor, ctx, sub.slice(1)) : pantallaTareas(contenedor, ctx, sub)),
  // Configuración › Tareas (core/ajustes.js le presta el lugar): las vistas y el Mes.
  configuracion: (contenedor, ctx, seccion) => (seccion === 'mes' ? configuracionMes(contenedor, ctx)
    : seccion === 'base' ? configuracionBase(contenedor, ctx, crearModelo(ctx))
    : seccion === 'identidad' ? configuracionIdentidad(contenedor, ctx)
    : configuracionTareas(contenedor, ctx)),
  seccionesConfiguracion: [['vistas', 'Vistas y pestañas'], ['base', 'Tu base'], ['identidad', 'Quién quiero ser / Objetivos'], ['mes', 'Mes']],
  // Inicio: el globo de arriba (la revisión), Quién quiero ser, Mi día y Esta semana.
  panelesPC: (ctx) => [panelGlobo(ctx), panelIdentidad(ctx), ...panelesMes(ctx)],
  pestañasCel: true,   // en el celular, las pestañas de la columna van debajo de la barra de arriba

  // Columna de la PC: vistas, áreas y filtros guardados, con su número.
  async columna(ctx) {
    const m = crearModelo(ctx);
    const d = await m.cargar();
    const ruta = location.hash.replace(/^#\/tareas\/?/, '').split('/');
    const vista = ruta[0] || 'inicio', id = ruta[1] || '';
    const pend = d.tareas.filter(t => !hecha(t) && !d.enOculto?.(t));
    const venc = pend.filter(vencida).length, paraHoy = pend.filter(deHoy).length;
    const bandeja = pend.filter(t => !t.areaId && !t.padreId).length;
    // Los íconos son los del módulo (áreas con su ícono elegido).
    const pest = (pid, nombre, icono, href, n, activa) => ({ id: pid, nombre, icono: ic(icono), href, n, activa });
    const contar = (f) => cuantasCumplen(d, filtroDe(f));
    // Celular: las pestañas de arriba salen de Configurar › Hojas (cuáles, en qué orden y con ícono, nombre o ambos).
    const enCel = !matchMedia('(min-width: 900px)').matches;
    const hojasCel = () => {
      const cfg = hojasDe(d, 'hojas-cel');
      const hoyISO = hoy();
      const activa = (x) => x.id === (vista === 'area' ? `a:${id}` : vista === 'proyecto' ? `p:${id}` : vista);
      const cuantas = (x) => {
        if (!cfg.contador || !x.filtro) return 0;
        const ts = pend.filter(x.filtro);
        return x.id === 'hoy' || x.id === 'bandeja' ? ts.length : ts.filter(t => t.fecha && t.fecha <= hoyISO).length;
      };
      return cfg.lista.filter(x => x.vis && (!x.vacia || activa(x) || pend.some(x.filtro)))
        .map(x => ({ ...pest(x.id, x.nombre, x.icono, x.href, cuantas(x), activa(x)), modo: x.modo }));
    };
    return {
      contexto: `${paraHoy} para hoy · ${venc} vencida${venc === 1 ? '' : 's'}`,
      textoBoton: 'Nueva tarea',
      ...(vista === 'mes' ? { mes: columnaMes() } : {}),
      grupos: enCel ? [{ titulo: 'Hojas', pestañas: hojasCel() },
        ...(d.filtros.length ? [{ titulo: 'Mis filtros', pestañas: d.filtros
          .map(f => pest(f.id, f.nombre, f.icono || 'filtro', `#/tareas/filtro/${f.id}`, f.numero ? contar(f) : 0, vista === 'filtro' && id === f.id)) }] : [])] : [
        { titulo: 'Vistas', pestañas: [
          pest('inicio', 'Resumen', 'grilla', '#/tareas', 0, vista === 'inicio'),
          pest('hoy', 'Hoy', 'sol', '#/tareas/hoy', paraHoy, vista === 'hoy'),
          pest('proximos', 'Semana', 'semana', '#/tareas/proximos', 0, vista === 'proximos'),
          pest('mes', 'Mes', 'calendario', '#/tareas/mes', 0, vista === 'mes'),
          pest('bandeja', 'Bandeja', 'bandeja', '#/tareas/bandeja', bandeja, vista === 'bandeja'),
        ] },
        // El + del título crea un área nueva.
        { titulo: 'Áreas', boton: { titulo: 'Nueva área', icono: 'mas', alTocar: async () => { const n = await pedirNombre(ctx, 'Nueva área', '', 'Crear área'); if (n) { await m.crearArea(n); ctx.aviso(`Área "${n}" creada`); } } },
          pestañas: d.areas.filter(a => !a.archivada && !a.sistema)
          .map(a => pest(a.id, a.nombre, a.icono || 'carpeta', `#/tareas/area/${a.id}`, 0, vista === 'area' && id === a.id)) },
        ...(d.filtros.length ? [{ titulo: 'Mis filtros', pestañas: d.filtros
          .map(f => pest(f.id, f.nombre, f.icono || 'filtro', `#/tareas/filtro/${f.id}`, f.numero ? contar(f) : 0, vista === 'filtro' && id === f.id)) }] : []),
      ],
      // Abajo de la columna, al lado de Filtros (0.49: antes eran ventanas de la configuración).
      pie: [
        pest('archivados', 'Archivados', 'archivo', '#/tareas/archivados', d.areas.filter(a => a.archivada).length + d.proyectos.filter(p => p.archivado).length + d.secciones.filter(s => s.archivada).length, vista === 'archivados'),
        pest('papelera', 'Papelera', 'papelera', '#/tareas/papelera', new Set(d.papelera.map(x => x.item.papeleraGrupo || x.item.id)).size, vista === 'papelera'),
      ],
      filtros: (boton) => abrirFiltrosPC(boton),
      configurar: '#/ajustes/tareas',
    };
  },

  botonesInicio(ctx) {
    return [{
      id: 'nueva-tarea', texto: 'Tarea', icono: 'mas',
      alTocar: async () => {
        abrirTecladoYa();
        cargarEstilos();
        const m = crearModelo(ctx);
        abrirEditor(ctx, m, await m.cargar());
      },
    }];
  },

  // Google Calendar: al abrir la app, al conectar Google, al volver a la
  // app y cada 15 minutos mientras está abierta.
  alIniciar(ctx) {
    // Sistema integrado (0.51): bloqueos de Tu base, días difíciles y la tarea de la revisión.
    const m = crearModelo(ctx);
    // Todo arranca cuando guardás Tu base (antes no se crea nada automático).
    setTimeout(async () => { await leerBase(ctx); await cargarDiasDificiles(ctx); if (baseGuardada()) { sincronizarBase(ctx, m); sincronizarTareaRevision(ctx, m); } }, 1000);
    ctx.alCambiarDatos?.(() => { cargarDiasDificiles(ctx); });
    setTimeout(() => sincronizarCalendario(ctx, { forzar: true }), 1500);
    ctx.alConectarGoogle?.(() => setTimeout(() => sincronizarCalendario(ctx, { forzar: true }), 800));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizarCalendario(ctx); });
    setInterval(() => sincronizarCalendario(ctx, { forzar: true }), 15 * 60_000);
  },

  async capturar(texto, ctx) {
    await crearModelo(ctx).crearTarea({ titulo: texto });
  },

  // Búsqueda general: títulos y notas de las tareas.
  async buscar(texto, ctx, { coincide, fragmento }) {
    const d = await crearModelo(ctx).cargar();
    const DS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const fechaTxt = (iso) => { const [a, m, dd] = iso.split('-').map(Number); const f = new Date(a, m - 1, dd); return `${DS[f.getDay()]} ${dd} ${MS[m - 1]}`; };
    const lugar = (t) => [d.area(t.areaId)?.nombre || 'Bandeja', d.proyecto(t.proyectoId)?.nombre].filter(Boolean).join(' › ');
    return d.todas.filter(t => coincide(t.titulo, t.notas, (t.etiquetas || []).join(' ')))
      .sort((a, b) => (hecha(a) ? 1 : 0) - (hecha(b) ? 1 : 0))
      .slice(0, 60)
      .map(t => {
        const frag = !coincide(t.titulo) ? fragmento(t.notas) : '';
        return {
          grupo: 'Tareas', icono: 'tareas', titulo: t.titulo,
          sub: [lugar(t), frag ? `"${frag}"` : hecha(t) ? 'hecha' : t.fecha ? fechaTxt(t.fecha) : 'sin fecha'].join(' · '),
          der: vencida(t) ? 'vencida' : '', fecha: hecha(t) ? 0 : (t.modificado || 0),
          abrir: async () => { cargarEstilos(); const m = crearModelo(ctx); const dd = await m.cargar(); const x = dd.tarea(t.id); if (x) abrirEditor(ctx, m, dd, x); },
        };
      });
  },

  acciones: {
    // Otros módulos pueden pedir: ctx.pedir('crear-tarea', { titulo, fecha, hora, notas })
    // Tareas automáticas de otros módulos (área Sistemas).
    // sistema-pendientes { prefijo } → claves de las tareas pendientes.
    // sistema-sincronizar { modulo, prefijo, tareas: [{ clave, titulo, fecha, inicio, hecha, aviso, notas }] }
    // Para el Calendario (solo lectura): todo lo que tiene fecha entre dos días.
    async 'calendario-items'({ desde, hasta, repetidas = true } = {}, ctx) {
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const salida = [];
      const lugar = (t) => {
        const a = d.area(t.areaId), p = d.proyecto(t.proyectoId);
        return [a?.nombre || 'Bandeja', p?.nombre].filter(Boolean).join(' › ');
      };
      const tipoDe = (t) => {
        if (t.origen?.modulo === 'finanzas') return 'fin';
        if (t.origen?.modulo === 'calendario') return d.proyecto(t.proyectoId)?.sistema === 'feriados' ? 'fer' : t.aviso ? 'ev' : 'reu';
        if (t.aviso) return 'ev';
        return vencida(t) ? 'venc' : 'tarea';
      };
      for (const t of d.todas) {
        if (!t.fecha || t.para === 'pareja') continue;   // las de tu pareja no van a tu calendario
        const base = {
          id: t.id, titulo: t.titulo, hora: t.hora || '', duracion: t.duracion || '', hecha: hecha(t), tipo: tipoDe(t), areaId: t.areaId || '',
          lugar: lugar(t), repeticion: textoRepeticion(t.repeticion), clave: t.origen?.clave || '', aviso: !!t.aviso,
        };
        if (t.fecha >= desde && t.fecha <= hasta) salida.push({ ...base, fecha: t.fecha });
        // Próximas veces de las que se repiten (más suaves en el calendario).
        if (repetidas && t.repeticion?.tipo && !hecha(t)) {
          let f = t.fecha;
          for (let i = 0; i < 400; i++) {
            f = siguienteFecha(f, t.repeticion);
            if (!f || f > hasta || repeticionTermina(t.repeticion, f, (Number(t.repHechas) || 0) + i + 1)) break;
            if (f >= desde) salida.push({ ...base, fecha: f, tipo: 'tarea', repite: true });
          }
        }
      }
      return salida.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || '99').localeCompare(b.hora || '99'));
    },
    // Abrir el detalle de una tarea (o crear una nueva con fecha) desde otro módulo.
    async 'abrir-tarea'({ id } = {}, ctx) {
      cargarEstilos();
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const t = d.tarea(id);
      if (!t) throw new Error('Esa tarea ya no existe.');
      abrirEditor(ctx, m, d, t);
    },
    // Datos opcionales: titulo, notas, origen { modulo, clave, enlace } (enlace = ruta para volver, ej. a una nota).
    // area: nombre de un área (ej. 'Salud') para que la tarea nueva ya venga en ese sector.
    async 'nueva-tarea'({ fecha = '', titulo = '', notas = '', origen = null, area = '', carpetaId = '', para = '' } = {}, ctx) {
      cargarEstilos();
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const a = area ? d.areas.find(x => String(x.nombre).toLowerCase() === String(area).toLowerCase()) : null;
      const c = carpetaId && a ? d.proyectos.find(p => p.id === carpetaId && p.areaId === a.id) : null;
      abrirEditor(ctx, m, d, null, { fecha, titulo, notas, ...(a ? { areaId: a.id } : {}), ...(c ? { proyectoId: c.id } : {}), ...(origen ? { origen } : {}), ...(para ? { para } : {}) });
    },
    // Para Familia (0.59): las tareas de tu pareja ({ quien: 'pareja' }), pendientes y las hechas hoy.
    async 'tareas-para'({ quien = 'pareja' } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const hoyD = hoy();
      return d.todas.filter(t => t.para === quien && !t.enPapelera && !t.padreId && (!hecha(t) || (t.completada && aISOms(t.completada) === hoyD)))
        .map(t => ({ id: t.id, titulo: t.titulo, fecha: t.fecha || '', hora: t.hora || '', notas: t.notas || '', hecha: hecha(t) }))
        .sort((a, b) => (a.fecha || '9999').localeCompare(b.fecha || '9999') || (a.hora || '99').localeCompare(b.hora || '99'));
    },
    // tareas-de-area { nombre } → tus pendientes de un área (sin las de tu pareja), para mostrarlas en otro módulo.
    async 'tareas-de-area'({ nombre } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const a = d.areas.find(x => String(x.nombre).toLowerCase() === String(nombre || '').toLowerCase());
      if (!a) return [];
      return d.tareas.filter(t => t.areaId === a.id && !hecha(t) && !t.padreId && !t.aviso && !t.habito && t.origen?.modulo !== 'familia')
        .map(t => ({ id: t.id, titulo: t.titulo, fecha: t.fecha || '', hora: t.hora || '', carpeta: d.proyecto(t.proyectoId)?.nombre || '' }))
        .sort((x, y) => (x.fecha || '9999').localeCompare(y.fecha || '9999'));
    },
    // abrir-revision { lunes? } → abre la revisión del viernes (la pendiente, el borrador o la última hecha; con lunes, la de esa semana).
    async 'abrir-revision'({ lunes } = {}, ctx) { cargarEstilos(); await abrirRevisionSuelta(ctx, { lunes }); return true; },
    // revisiones → las revisiones del viernes hechas, la más nueva primero (Familia › Resúmenes).
    async 'revisiones'(_, ctx) {
      return (await ctx.datos('revisiones').listar()).filter(r => r.hecha).sort((a, b) => b.lunes.localeCompare(a.lunes))
        .map(r => ({ lunes: r.lunes, hecha: r.hecha, sistema: r.sistema, sectores: r.sectores || [], funciono: r.funciono, noFunciono: r.noFunciono, cambio: r.cambio, tarde: r.tarde || 0 }));
    },
    // areas-y-carpetas → [{ id, nombre, carpetas: [{ id, nombre, padreId }] }] (para elegir dónde vive un sector, ej. Salud).
    async 'areas-y-carpetas'(_, ctx) {
      const d = await crearModelo(ctx).cargar();
      return d.areas.filter(a => !a.archivada && !a.sistema).map(a => ({ id: a.id, nombre: a.nombre,
        carpetas: d.proyectos.filter(p => p.areaId === a.id && !p.sistema).map(p => ({ id: p.id, nombre: p.nombre, padreId: p.padreId || '' })) }));
    },

    // ── Planificador semanal (Calendario) ──
    // Completar o reabrir una tarea (con las mismas preguntas que en la lista).
    async 'tarea-completar'({ id } = {}, ctx) {
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const t = d.tarea(id);
      if (!t) throw new Error('Esa tarea ya no existe.');
      cargarEstilos();
      return alternarHecha(ctx, m, d, t);
    },
    // habito-hecho-hoy { id, atrasada } (Salud): el hábito quedó hecho HOY.
    // Si había una vez atrasada (ej. el viernes sin tildar) NO se da por hecha: sin `atrasada` devuelve
    // { modo: 'pregunta', fecha } para que Salud pregunte; con atrasada 'si' se completa ese día y con 'no'
    // queda como "No lo hice". Después, hoy: si le tocaba se completa como siempre; si no le tocaba
    // (entrenaste un sábado y es Lun-Mié-Vie) se anota como día extra, sin saltear la próxima vez.
    async 'habito-hecho-hoy'({ id, atrasada = '' } = {}, ctx) {
      const m = crearModelo(ctx);
      let t = (await m.cargar()).tarea(id);
      if (!t) throw new Error('Esa tarea ya no existe.');
      if (t.repeticion?.tipo && t.fecha && t.fecha < hoy()) {
        if (!atrasada) return { modo: 'pregunta', fecha: t.fecha };
        if (atrasada === 'no') await m.noLoHice(t);
        else {
          // Hecha el día que tocaba (no hoy), así hoy puede contar aparte.
          const dia = new Date(`${t.fecha}T12:00`).getTime();
          await m.completar(t);
          const x = await ctx.datos('tareas').obtener(t.id);
          await ctx.datos('tareas').actualizar(t.id, { completadas: [...(x.completadas || []).slice(0, -1), dia], ultimaCompletada: dia });
        }
        t = (await m.cargar()).tarea(id);
        if (t.fecha && t.fecha < hoy()) return { modo: 'pregunta', fecha: t.fecha };   // había más de una atrasada
      }
      if (diasHechos(t).has(hoy())) return { modo: 'ya' };
      if (!t.repeticion?.tipo || !t.fecha || t.fecha === hoy()) { cargarEstilos(); await alternarHecha(ctx, m, await m.cargar(), t); return { modo: 'completada' }; }
      await ctx.datos('tareas').actualizar(t.id, { completadas: [...(t.completadas || []), Date.now()].slice(-400), extras: [...(t.extras || []), hoy()].slice(-200) });
      return { modo: 'extra' };
    },
    // Ponerle otra fecha (o sacársela: fecha '').
    async 'tarea-fecha'({ id, fecha = '' } = {}, ctx) {
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const t = d.tarea(id);
      if (!t) throw new Error('Esa tarea ya no existe.');
      if (!fecha && t.repeticion?.tipo) throw new Error('Las tareas que se repiten necesitan una fecha.');
      await m.cambiarFecha(t, fecha);
    },
    // Lo que todavía no tiene día: Bandeja y tareas sin fecha (sin las de Sistemas).
    async 'tareas-sin-fecha'(_, ctx) {
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const lugar = (t) => { const a = d.area(t.areaId), p = d.proyecto(t.proyectoId); return [a?.nombre || 'Bandeja', p?.nombre].filter(Boolean).join(' › '); };
      return d.tareas
        .filter(t => !hecha(t) && !t.fecha && !t.padreId && !d.enOculto(t) && !d.area(t.areaId)?.sistema && !d.proyecto(t.proyectoId)?.sistema)
        .sort((a, b) => (a.areaId ? 1 : 0) - (b.areaId ? 1 : 0) || (a.orden || 0) - (b.orden || 0))
        .map(t => ({ id: t.id, titulo: t.titulo, lugar: lugar(t) }));
    },
    // ── Resumen ──
    // Tareas hechas en cada período: total, por área y por día de la semana.
    async 'resumen-tareas'({ periodos = [] } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const aDia = (ms) => { const f = new Date(ms); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };
      const veces = [];
      for (const t of d.todas) {
        if (d.area(t.areaId)?.sistema || d.proyecto(t.proyectoId)?.sistema) continue;
        const area = d.area(t.areaId)?.nombre || 'Bandeja';
        const marcas = [...(t.completadas || [])];
        if (t.ultimaCompletada && !marcas.includes(t.ultimaCompletada)) marcas.push(t.ultimaCompletada);
        if (hecha(t) && t.completada) marcas.push(t.completada);
        for (const ms of marcas) veces.push({ dia: aDia(ms), wd: new Date(ms).getDay(), area });
      }
      return periodos.map(({ desde, hasta }) => {
        const l = veces.filter(v => v.dia >= desde && v.dia <= hasta);
        const porArea = {};
        const porDia = [0, 0, 0, 0, 0, 0, 0];
        for (const v of l) { porArea[v.area] = (porArea[v.area] || 0) + 1; porDia[v.wd]++; }
        const porFecha = {};
        for (const v of l) porFecha[v.dia] = (porFecha[v.dia] || 0) + 1;
        return { hechas: l.length, porArea: Object.entries(porArea).sort((a, b) => b[1] - a[1]), porDia, porFecha };
      });
    },
    // Vencidas (sin las de sistemas, como pagos).
    async 'resumen-vencidas'(_, ctx) {
      const d = await crearModelo(ctx).cargar();
      const lugar = (t) => [d.area(t.areaId)?.nombre || 'Bandeja', d.proyecto(t.proyectoId)?.nombre].filter(Boolean).join(' › ');
      return d.tareas.filter(t => vencida(t) && !d.enOculto(t) && !d.area(t.areaId)?.sistema && !d.proyecto(t.proyectoId)?.sistema)
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map(t => ({ id: t.id, titulo: t.titulo, lugar: lugar(t), fecha: t.fecha, repite: !!t.repeticion?.tipo }));
    },
    // Manda una tarea a la papelera.
    async 'tarea-borrar'({ id } = {}, ctx) {
      await crearModelo(ctx).eliminar('tareas', id);
    },
    // ── Metas (Hábitos y metas) ──
    async 'metas-proyectos'(_, ctx) {
      const d = await crearModelo(ctx).cargar();
      return d.proyectos.filter(p => !p.archivado && !p.sistema).map(p => ({ id: p.id, nombre: `${d.area(p.areaId)?.nombre || 'Bandeja'} › ${p.nombre}` }));
    },
    async 'metas-proyecto'({ proyectoId } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const l = d.todas.filter(t => t.proyectoId === proyectoId && !t.padreId);
      return { hechas: l.filter(hecha).length, total: l.length };
    },

    'sistema-pendientes': (datos, ctx) => crearModelo(ctx).pendientesDeSistema(String(datos?.prefijo || '')),
    'sistema-sincronizar': (datos, ctx) => crearModelo(ctx).sincronizarSistema(datos || {}),
    // Sistema integrado (0.51), para Familia y el Inicio:
    // base-horario → tu trabajo, a qué hora te levantás y las comidas (Tu base).
    async 'base-horario'(_, ctx) { await leerBase(ctx); const b = base(); return { trabajo: { ...b.trabajo }, levantarse: b.levantarse, comidas: b.comidas.map(c => ({ ...c })) }; },
    // revision-ultima → la última revisión del viernes hecha (o null).
    async 'revision-ultima'(_, ctx) {
      const r = (await ctx.datos('revisiones').listar()).filter(x => x.hecha).sort((a, b) => b.lunes.localeCompare(a.lunes))[0];
      return r ? { lunes: r.lunes, hecha: r.hecha, sistema: r.sistema, sectores: r.sectores || [], funciono: r.funciono, noFunciono: r.noFunciono, cambio: r.cambio } : null;
    },
    // habitos-de-area { nombre } → los hábitos de ese sector con los últimos 7 días y la racha.
    // Con carpetaId (0.58): solo los de esa carpeta y sus subcarpetas (ej. Personal › Salud).
    async 'habitos-de-area'({ nombre, carpetaId = '' } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const a = d.areas.find(x => String(x.nombre).toLowerCase() === String(nombre || '').toLowerCase());
      if (!a) return [];
      const dentro = new Set(carpetaId ? [carpetaId] : []);
      for (let n = -1; carpetaId && n !== dentro.size;) { n = dentro.size; for (const p of d.proyectos) if (dentro.has(p.padreId)) dentro.add(p.id); }
      const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy(), i - 6));
      return d.todas.filter(t => t.habito && t.areaId === a.id && !t.enPapelera && (!carpetaId || dentro.has(t.proyectoId))).map(t => ({ id: t.id, titulo: t.titulo, dias: dias.map(x => diasHechos(t).has(x)), racha: racha(t), fecha: t.fecha || '', repeticion: t.repeticion || null }));
    },

    // App de Android: ventanita "Nueva tarea". Termina cuando se cierra.
    async 'nueva-tarea-ventana'(_, ctx) {
      cargarEstilos();
      const m = crearModelo(ctx);
      const d = await m.cargar();
      return new Promise((listo) => abrirEditor(ctx, m, d, null, {}, { alCerrar: () => listo(true) }));
    },
    // App de Android: tocar una tarea en el widget. Ventanita con su detalle y
    // Completar / Pasar a mañana / Abrir en la app. Devuelve qué se hizo:
    // 'completada', 'manana', 'abrir' o '' (cerrada sin cambios).
    async 'tarea-ventana'({ id } = {}, ctx) {
      cargarEstilos();
      const m = crearModelo(ctx);
      const d = await m.cargar();
      const t = d.tarea(id);
      if (!t) throw new Error('Esa tarea ya no existe.');
      const { h } = ctx;
      const lugar = [d.area(t.areaId)?.nombre, d.proyecto(t.proyectoId)?.nombre].filter(Boolean);
      const cuando = t.fecha ? textoFecha(t.fecha) + (t.hora ? ` · ${t.hora}` : '') : '';
      const elegido = await new Promise((listo) => {
        const boton = (clase, texto, valor, extra = {}) => h('button', { class: clase, onclick: () => dlg.close(valor), ...extra }, texto);
        const dlg = h('dialog', { class: 'hoja ventana-tarea' },
          h('div', { class: 'hoja-cabecera' },
            h('h2', {}, t.titulo),
            h('button', { class: 'boton-icono', 'aria-label': 'Cerrar', onclick: () => dlg.close('') }, ctx.icono('cerrar'))),
          h('div', { class: 'ventana-tarea-datos' },
            ...lugar.map(x => h('span', {}, x)),
            cuando ? h('span', { class: vencida(t) ? 'fecha vencida' : 'fecha' }, cuando) : null),
          t.notas ? h('p', { class: 'ventana-tarea-notas' }, t.notas) : null,
          h('div', { class: 'ventana-tarea-botones' },
            boton('boton principal completar', '✓ Completar', 'completar', { autofocus: true }),
            boton('boton', 'Pasar a mañana', 'manana'),
            boton('boton', 'Abrir en la app', 'abrir')),
        );
        // Tocar afuera de la hoja la cierra sin cambios.
        dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(''); });
        dlg.addEventListener('close', () => { listo(dlg.returnValue || ''); dlg.remove(); });
        document.body.append(dlg);
        dlg.showModal();
      });
      if (elegido === 'completar') return (await alternarHecha(ctx, m, d, t)) === false ? '' : 'completada';
      if (elegido === 'manana') {
        await m.cambiarFecha(t, sumarDias(hoy(), 1));
        ctx.aviso('Pasada a mañana');
        return 'manana';
      }
      return elegido;
    },
    // App de Android: tareas pendientes para el widget y los avisos (sin las ocultas ni los eventos).
    async 'tareas-android'(_, ctx) {
      const d = await crearModelo(ctx).cargar();
      const BANDEJA = 'Bandeja';
      const tareas = d.tareas.filter(t => !hecha(t) && !t.aviso && !d.enOculto?.(t)).slice(0, 400).map(t => ({
        id: t.id, titulo: t.titulo, area: d.area(t.areaId)?.nombre || BANDEJA, proyecto: d.proyecto(t.proyectoId)?.nombre || '',
        fecha: t.fecha || '', hora: t.hora || '', recordatorio: t.recordatorio || '',
      }));
      return { areas: [BANDEJA, ...d.areas.filter(a => !a.archivada).map(a => a.nombre)], tareas };
    },

    async 'crear-tarea'(datos, ctx) {
      const { titulo, fecha = '', hora = '', notas = '' } = datos || {};
      return crearModelo(ctx).crearTarea({ titulo, fecha, hora, notas });
    },
  },

  // Un adjunto que estaba en espera ya se subió: se actualiza en su tarea.
  async archivoSubido({ pendiente, archivo }, ctx) {
    const m = crearModelo(ctx);
    const d = await m.cargar();
    for (const t of d.tareas) await m.actualizarAdjunto(t, pendiente, archivo);
    await m.actualizarAdjuntoComentarios(pendiente, archivo);
  },
};
