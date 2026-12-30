// ─────────────────────────────────────────────────────────────
// Finanzas: Configurar Finanzas.
// Crear, editar y eliminar cuentas, grupos, crédito, categorías e
// inversiones. Lo que ya tiene movimientos se archiva en vez de
// borrarse, así no se pierde el historial.
// ─────────────────────────────────────────────────────────────

import { plata, mesActual, redondear, CUADROS_PANEL, COLUMNAS_INICIALES } from './modelo.js';
import { poner, hoja, campo, inputImporte, hacerOrdenable, ic } from './comun.js';
import { recordatorioFijo, recordatorioTarjeta } from './recordatorios.js';

// Secciones de Configuración › Finanzas (cada una entra en una pantalla, con letra normal).
export const SECCIONES_CONFIG = [['cuentas', 'Cuentas', 'banco'], ['credito', 'Crédito', 'tarjeta'], ['gastos', 'Gastos', 'bolsa'], ['ingresos', 'Ingresos', 'subida'], ['panel', 'Orden del panel', 'grilla']];

export function vistaConfig(cuerpo, ctx, m, d, parte = 'cuentas') {
  const { h } = ctx;
  const leer = (input) => redondear(Number(String(input.value || 0).replace(',', '.')));
  const nombreInput = (valor = '', placeholder = '') => h('input', { type: 'text', value: valor, placeholder, autocomplete: 'off' });

  async function eliminar(coleccion, item, nombre) {
    const usado = d.usadoEnMovimientos(coleccion, item.id);
    const texto = usado
      ? `"${nombre}" tiene movimientos, así que se va a archivar: deja de aparecer en los formularios y en el panel, pero su historial se conserva y la podés restaurar.`
      : `¿Eliminar "${nombre}"?`;
    if (!await ctx.confirmar(texto, { si: usado ? 'Archivar' : 'Eliminar', peligro: !usado })) return;
    const r = await m.eliminarOArchivar(d, coleccion, item);
    ctx.aviso(r === 'archivado' ? `"${nombre}" archivado` : `"${nombre}" eliminado`);
  }

  const asa = (nombre) => h('button', { type: 'button', class: 'fz-asa-ord', 'aria-label': `Mover ${nombre} (arrastrá, o usá las flechas)`, title: 'Arrastrá para cambiar el orden' }, ic('asa'));
  const fila = (titulo, detalle, alEditar, alEliminar, clase = '', id = null, extra = null) => h('div', { class: `fz-conf-fila ${clase}${extra ? ' con-extra' : ''}`, 'data-id': id },
    id ? asa(titulo) : null,
    h('span', { class: 'fz-conf-nombre' }, h('b', {}, titulo), detalle ? [h('br'), h('span', { class: 'nota' }, detalle)] : null),
    h('span', { class: 'fz-conf-acc' },
      h('button', { type: 'button', class: 'boton chico', onclick: alEditar }, 'Editar'),
      h('button', { type: 'button', class: 'boton chico peligro', onclick: alEliminar }, 'Eliminar')),
    extra);

  // Recordatorio en Tareas (área Sistemas): prender/apagar y días de anticipación.
  const OPCIONES_DIAS = [0, 1, 2, 3, 5, 7, 10, 15];
  const textoDias = (n) => (n === 0 ? 'el mismo día' : n === 1 ? '1 día antes' : `${n} días antes`);
  function controlRecordatorio(coleccion, item, r, { bloqueado = '', automatico = false } = {}) {
    const guardarRec = async (cambios, texto) => { await m.actualizar(coleccion, item.id, { recordatorio: { ...r, ...cambios } }); ctx.aviso(texto); };
    const on = r.on && !bloqueado;
    return h('div', { class: 'fz-conf-rec' },
      h('button', {
        type: 'button', role: 'switch', class: `fz-sw${on ? ' on' : ''}`, 'aria-checked': String(on), disabled: !!bloqueado,
        'aria-label': `Recordatorio de ${item.nombre}`,
        onclick: () => guardarRec({ on: !r.on }, r.on ? `Recordatorio apagado: ${item.nombre}` : `Recordatorio prendido: ${item.nombre} (va a Tareas › Sistemas)`),
      }),
      h('span', { class: 'fz-conf-rec-lbl' }, ic('campana'), 'Recordatorio'),
      bloqueado ? h('span', { class: 'nota' }, `· ${bloqueado}`)
        : on ? h('select', { 'aria-label': 'Cuándo aparece la tarea', onchange: (e) => guardarRec({ dias: Number(e.target.value) }, `La tarea aparece ${textoDias(Number(e.target.value))}`) },
          OPCIONES_DIAS.map(n => h('option', { value: String(n), selected: n === r.dias }, textoDias(n))))
          : h('span', { class: 'nota' }, `apagado${automatico ? ' · débito automático' : ''}`));
  }

  const listaOrd = (coleccion, items) => h('div', { class: 'fz-lista-ord', 'data-coleccion': coleccion }, items);
  // Cada sección es un panel del molde común (Configuración › Finanzas).
  const seccion = (titulo, boton, ...contenido) => ctx.molde.panel({ titulo, extra: boton, cuerpo: contenido, clase: 'fz-conf' });

  // ── Formularios ──

  function formGrupo(g = null) {
    const nombre = nombreInput(g?.nombre, 'Ej. Banco');
    return hoja(ctx, {
      titulo: g ? 'Editar grupo' : 'Nuevo grupo', cuerpo: [campo(ctx, 'Nombre', nombre)],
      alGuardar: async () => {
        if (!nombre.value.trim()) return 'Escribí un nombre.';
        if (g) await m.actualizar('grupos', g.id, { nombre: nombre.value.trim() });
        else await m.crear('grupos', { nombre: nombre.value.trim() });
      },
    });
  }

  function formCuenta(c = null, tipoInicial = 'cuenta') {
    const tipo = c?.tipo || tipoInicial;
    const nombre = nombreInput(c?.nombre, tipo === 'inversion' ? 'Ej. Fondo de emergencia' : 'Ej. Mercado Pago');
    const grupo = h('select', {}, h('option', { value: '' }, 'Sin grupo'), d.grupos.map(g => h('option', { value: g.id, selected: g.id === c?.grupoId }, g.nombre)));
    // Grupo nuevo sin salir del formulario.
    ctx.conNuevo(grupo, { texto: '+ Nuevo grupo…', titulo: 'Nombre del grupo nuevo', placeholder: 'Ej. Banco', crear: (n) => m.crear('grupos', { nombre: n }) });
    const clase = h('select', {}, h('option', { value: 'cuenta', selected: tipo === 'cuenta' }, 'Cuenta (suma al Disponible)'), h('option', { value: 'reserva', selected: tipo === 'reserva' }, 'Reserva (no suma al Disponible)'));
    const saldo = inputImporte(ctx, c ? c.saldoInicial : '');
    saldo.removeAttribute('min');
    const fondo = h('input', { type: 'checkbox', checked: !!c?.fondoCredito });
    const filaFondo = h('label', { class: 'fila-campo casilla' }, fondo, h('span', { class: 'etiqueta-campo' }, 'Es el fondo para pagar el crédito'));
    const ajustarFondo = () => { filaFondo.hidden = clase.value !== 'reserva'; };
    clase.addEventListener('change', ajustarFondo); ajustarFondo();
    const esInv = tipo === 'inversion';
    return hoja(ctx, {
      titulo: c ? `Editar ${c.nombre}` : esInv ? 'Nueva inversión' : 'Nueva cuenta',
      cuerpo: [campo(ctx, 'Nombre', nombre),
        esInv ? null : campo(ctx, 'Grupo', grupo),
        esInv ? null : campo(ctx, 'Tipo', clase),
        campo(ctx, esInv ? 'Saldo inicial' : 'Saldo inicial', saldo, c ? 'Es el saldo con el que arrancó. Para corregir el saldo de hoy usá "Ajustar".' : 'Lo que tiene hoy.'),
        esInv ? null : filaFondo],
      alGuardar: async () => {
        if (!nombre.value.trim()) return 'Escribí un nombre.';
        const datos = { nombre: nombre.value.trim(), saldoInicial: leer(saldo) };
        if (!esInv) Object.assign(datos, { grupoId: grupo.value, tipo: clase.value, fondoCredito: clase.value === 'reserva' && fondo.checked });
        else datos.tipo = 'inversion';
        if (datos.fondoCredito) {
          for (const otra of d.cuentas.filter(x => x.fondoCredito && x.id !== c?.id)) await m.actualizar('cuentas', otra.id, { fondoCredito: false });
        }
        if (c) await m.actualizar('cuentas', c.id, datos);
        else await m.crear('cuentas', { ...datos, archivada: false });
      },
    });
  }

  function formCredito(c = null) {
    const nombre = nombreInput(c?.nombre, 'Ej. Naranja');
    const cierre = h('input', { type: 'number', min: 1, max: 31, inputmode: 'numeric', value: c?.diaCierre || '', placeholder: '27' });
    const vence = h('input', { type: 'number', min: 1, max: 31, inputmode: 'numeric', value: c?.diaVencimiento || '', placeholder: '10' });
    return hoja(ctx, {
      titulo: c ? `Editar ${d.nombreCredito(c)}` : 'Nueva tarjeta de crédito',
      cuerpo: [campo(ctx, 'Nombre', nombre), h('div', { class: 'fz-dos' }, campo(ctx, 'Día de cierre', cierre), campo(ctx, 'Día de vencimiento', vence)),
        h('p', { class: 'nota' }, 'Son aproximados: cada mes la app los sugiere y los podés corregir desde el resumen. Aunque se llame igual que una cuenta (por ejemplo Mercado Pago), la tarjeta siempre aparece como "(crédito)".')],
      alGuardar: async () => {
        if (!nombre.value.trim()) return 'Escribí un nombre.';
        const dc = Number(cierre.value), dv = Number(vence.value);
        if (!(dc >= 1 && dc <= 31) || !(dv >= 1 && dv <= 31)) return 'Completá los días de cierre y vencimiento (del 1 al 31).';
        const datos = { nombre: nombre.value.trim(), diaCierre: dc, diaVencimiento: dv };
        if (c) await m.actualizar('creditos', c.id, datos);
        else await m.crear('creditos', { ...datos, fechas: {}, archivado: false });
      },
    });
  }

  function formCategoria(tipo, cat = null, padre = null) {
    const nombre = nombreInput(cat?.nombre, padre ? 'Ej. Remedios' : tipo === 'fijo' ? 'Ej. Alquiler' : tipo === 'ingreso' ? 'Ej. Sueldo' : 'Ej. Bebé');
    const filas = [campo(ctx, 'Nombre', nombre)];
    let presupuesto, dia, automatico, grupoFijo;
    if (tipo === 'fijo') {
      const actual = cat ? d.grupoFijoDe(cat) : d.gruposFijos()[0].id;
      grupoFijo = h('select', {}, d.gruposFijos().map(g => h('option', { value: g.id, selected: g.id === actual }, g.nombre)));
      ctx.conNuevo(grupoFijo, { texto: '+ Nuevo grupo…', titulo: 'Nombre del grupo nuevo', placeholder: 'Ej. Paula', crear: (n) => m.agregarGrupoFijo(n) });
      filas.push(campo(ctx, 'Grupo', grupoFijo));
      presupuesto = inputImporte(ctx, cat ? d.presupuesto(cat, mesActual()) : '');
      dia = h('input', { type: 'number', min: 1, max: 31, inputmode: 'numeric', value: cat?.dia || '', placeholder: '10' });
      automatico = h('input', { type: 'checkbox', checked: !!cat?.automatico });
      filas.push(h('div', { class: 'fz-dos' }, campo(ctx, cat ? 'Presupuesto desde este mes' : 'Presupuesto mensual', presupuesto), campo(ctx, 'Día de vencimiento', dia)),
        h('label', { class: 'fila-campo casilla' }, automatico, h('span', { class: 'etiqueta-campo' }, 'Se paga automático')),
        cat ? h('p', { class: 'nota' }, 'Si cambiás el presupuesto, el anterior queda en el historial y los meses pasados conservan el suyo.') : null);
    }
    const titulos = { fijo: 'gasto fijo', variable: padre ? 'subcategoría' : 'categoría de gasto', ingreso: 'categoría de ingreso' };
    return hoja(ctx, {
      titulo: `${cat ? 'Editar' : tipo === 'fijo' ? 'Nuevo' : 'Nueva'} ${titulos[tipo]}${padre ? ` en ${padre.nombre}` : ''}`,
      cuerpo: filas,
      alGuardar: async () => {
        if (!nombre.value.trim()) return 'Escribí un nombre.';
        const datos = { nombre: nombre.value.trim() };
        if (tipo === 'fijo') Object.assign(datos, { dia: Number(dia.value) || '', automatico: automatico.checked, grupoFijo: grupoFijo.value });
        if (cat) {
          if (tipo === 'fijo' && presupuesto.value !== '' && leer(presupuesto) !== d.presupuesto(cat, mesActual())) await m.cambiarPresupuesto(cat, leer(presupuesto), mesActual());
          return void await m.actualizar('categorias', cat.id, datos);
        }
        Object.assign(datos, { tipo, padreId: padre?.id || '', archivada: false });
        if (tipo === 'fijo') datos.presupuestos = presupuesto.value === '' ? [] : [{ desde: mesActual(), monto: leer(presupuesto) }];
        await m.crear('categorias', datos);
      },
    });
  }

  // ── Secciones ──

  const nuevoBoton = (texto, accion) => h('button', { type: 'button', class: 'boton chico', onclick: accion }, texto);

  function seccionCuentas() {
    const cuentas = d.cuentas.filter(c => !c.archivada && c.tipo !== 'inversion');
    const filaCuenta = (c) => fila(c.nombre,
      [c.tipo === 'reserva' ? 'Reserva' : 'Cuenta', `saldo inicial ${plata(c.saldoInicial || 0)}`, c.fondoCredito ? 'fondo para crédito' : null].filter(Boolean).join(' · '),
      () => formCuenta(c), () => eliminar('cuentas', c, c.nombre), 'fz-conf-sub', c.id);
    const bloques = d.grupos.map(g => h('div', { class: 'fz-conf-bloque', 'data-id': g.id },
      h('div', { class: 'fz-conf-grupo' }, asa(g.nombre), h('span', { class: 'fz-conf-nombre' }, g.nombre),
        h('span', { class: 'fz-conf-acc' }, nuevoBoton('Editar', () => formGrupo(g)),
          h('button', { type: 'button', class: 'boton chico peligro', onclick: () => eliminar('grupos', g, g.nombre) }, 'Eliminar'))),
      listaOrd('cuentas', cuentas.filter(c => c.grupoId === g.id).map(filaCuenta))));
    const sueltas = cuentas.filter(c => !d.grupo(c.grupoId));
    return seccion('Cuentas y grupos', h('span', { class: 'botonera' }, nuevoBoton('+ Cuenta', () => formCuenta()), nuevoBoton('+ Grupo', () => formGrupo())),
      listaOrd('grupos', bloques),
      sueltas.length ? [d.grupos.length ? h('div', { class: 'fz-conf-grupo' }, h('span', {}, 'Sin grupo')) : null, listaOrd('cuentas', sueltas.map(filaCuenta))] : null,
      !cuentas.length ? h('p', { class: 'nota' }, 'Creá tus cuentas (bancos, billeteras, efectivo) y, si querés, agrupalas. Para el fondo con el que pagás las tarjetas, creá una cuenta tipo Reserva y marcala como fondo para crédito.') : null);
  }

  function seccionCredito() {
    const lista = d.creditosActivos();
    return seccion('Crédito', nuevoBoton('+ Tarjeta', () => formCredito()),
      listaOrd('creditos', lista.map(c => fila(d.nombreCredito(c), `Cierre cerca del ${c.diaCierre} · vence cerca del ${c.diaVencimiento}`, () => formCredito(c), () => eliminar('creditos', c, d.nombreCredito(c)), '', c.id,
        controlRecordatorio('creditos', c, recordatorioTarjeta(c))))),
      lista.length ? null : h('p', { class: 'nota' }, 'Sin tarjetas todavía.'),
      d.fondo() ? h('p', { class: 'nota' }, `El crédito se paga con el fondo "${d.fondo().nombre}". Se cambia editando las cuentas.`) : h('p', { class: 'nota' }, 'Todavía no elegiste un fondo para pagar el crédito.'));
  }

  function seccionFijos() {
    const lista = d.categoriasDe('fijo');
    const filaFijo = (c) => fila(c.nombre, `Presupuesto ${plata(d.presupuesto(c, mesActual()))}${c.dia ? ` · día ${c.dia}` : ''} · ${c.automatico ? '✓ automático' : '✗ manual'}`,
      () => formCategoria('fijo', c), () => eliminar('categorias', c, c.nombre), 'fz-conf-sub', c.id,
      controlRecordatorio('categorias', c, recordatorioFijo(c), { bloqueado: c.dia ? '' : 'necesita día de vencimiento', automatico: !!c.automatico }));
    // Todos los grupos (también los vacíos, para poder editarlos o borrarlos).
    const grupos = d.gruposFijos();
    const cabecera = (g) => h('div', { class: 'fz-conf-grupo' }, h('span', { class: 'fz-conf-nombre' }, g.nombre),
      h('span', { class: 'fz-conf-acc' }, nuevoBoton('Editar', () => renombrarGrupoFijo(g)),
        grupos.length > 1 ? h('button', { type: 'button', class: 'boton chico peligro', onclick: () => borrarGrupoFijo(g) }, 'Eliminar') : null));
    return seccion('Gastos fijos', h('span', { class: 'botonera' }, nuevoBoton('+ Gasto fijo', () => formCategoria('fijo')), nuevoBoton('+ Grupo', nuevoGrupoFijo)),
      grupos.map(g => [cabecera(g), listaOrd('categorias', lista.filter(c => d.grupoFijoDe(c) === g.id).map(filaFijo))]),
      lista.length ? null : h('p', { class: 'nota' }, 'Sin gastos fijos todavía.'),
      lista.length ? h('p', { class: 'nota' }, 'Con el recordatorio prendido se crea una tarea "Pagar …" en Tareas › Sistemas, que aparece los días antes que elijas y se completa sola al registrar el pago. Los de débito automático arrancan apagados.') : null);
  }

  // Grupos de gastos fijos (Familia, Personal, Paula…): se guardan como lista en ajustes.
  async function nuevoGrupoFijo() {
    const n = await ctx.pedirNombre('Nombre del grupo nuevo', { placeholder: 'Ej. Paula' });
    if (n) { await m.agregarGrupoFijo(n); ctx.aviso(`Grupo "${n}" creado`); }
  }
  async function renombrarGrupoFijo(g) {
    const n = await ctx.pedirNombre('Nombre del grupo', { valor: g.nombre, si: 'Guardar' });
    if (n && n !== g.nombre) await m.guardarGruposFijos(d.gruposFijos().map(x => (x.id === g.id ? { ...x, nombre: n } : x)));
  }
  async function borrarGrupoFijo(g) {
    const resto = d.gruposFijos().filter(x => x.id !== g.id);
    const cuantos = d.categoriasDe('fijo').filter(c => d.grupoFijoDe(c) === g.id).length;
    const texto = cuantos ? `¿Eliminar el grupo "${g.nombre}"? Sus ${cuantos} gasto${cuantos === 1 ? '' : 's'} fijo${cuantos === 1 ? '' : 's'} pasan a "${resto[0].nombre}".` : `¿Eliminar el grupo "${g.nombre}"?`;
    if (!await ctx.confirmar(texto, { si: 'Eliminar', peligro: true })) return;
    // Los fijos de ese grupo se mueven de verdad al primero que queda, así no se mezclan si después se reordena.
    for (const c of d.categoriasDe('fijo').filter(c => d.grupoFijoDe(c) === g.id)) await m.actualizar('categorias', c.id, { grupoFijo: resto[0].id });
    await m.guardarGruposFijos(resto);
  }

  function seccionVariables() {
    const lista = d.categoriasDe('variable');
    return seccion('Gastos variables', nuevoBoton('+ Categoría', () => formCategoria('variable')),
      listaOrd('categorias', lista.map(c => {
        const subs = d.subcategorias(c.id);
        return h('div', { class: 'fz-conf-cat', 'data-id': c.id },
          fila(c.nombre, subs.length ? `${subs.length} subcategoría${subs.length === 1 ? '' : 's'}` : 'Sin subcategorías', () => formCategoria('variable', c), () => eliminar('categorias', c, c.nombre), '', c.id),
          listaOrd('categorias', subs.map(sb => fila(sb.nombre, null, () => formCategoria('variable', sb, c), () => eliminar('categorias', sb, sb.nombre), 'fz-conf-sub', sb.id))),
          h('div', { class: 'fz-conf-sub fz-conf-nueva' }, nuevoBoton(`+ Subcategoría en ${c.nombre}`, () => formCategoria('variable', null, c))));
      })),
      lista.length ? null : h('p', { class: 'nota' }, 'Sin categorías todavía. Por ejemplo: Bebé, con subcategorías Remedios, Ropa y Pañales.'));
  }

  function seccionIngresos() {
    const lista = d.categoriasDe('ingreso');
    return seccion('Categorías de ingreso', nuevoBoton('+ Categoría', () => formCategoria('ingreso')),
      listaOrd('categorias', lista.map(c => fila(c.nombre, null, () => formCategoria('ingreso', c), () => eliminar('categorias', c, c.nombre), '', c.id))),
      lista.length ? null : h('p', { class: 'nota' }, 'Sin categorías todavía. Por ejemplo: Sueldo, Extra.'));
  }

  function seccionInversiones() {
    const lista = d.cuentasActivas('inversion');
    return seccion('Inversiones', nuevoBoton('+ Inversión', () => formCuenta(null, 'inversion')),
      listaOrd('cuentas', lista.map(c => fila(c.nombre, `Saldo actual ${plata(d.saldo(c.id))}`, () => formCuenta(c), () => eliminar('cuentas', c, c.nombre), '', c.id))),
      lista.length ? null : h('p', { class: 'nota' }, 'Sin inversiones todavía.'));
  }

  function seccionArchivados() {
    const items = [
      ...d.cuentas.filter(c => c.archivada).map(c => [c.nombre, 'cuentas', c, { archivada: false }]),
      ...d.creditos.filter(c => c.archivado).map(c => [d.nombreCredito(c), 'creditos', c, { archivado: false }]),
      ...d.categorias.filter(c => c.archivada).map(c => [d.nombreCategoria(c.id), 'categorias', c, { archivada: false }]),
    ];
    if (!items.length) return null;
    return seccion(`Archivados · ${items.length}`, null,
      items.map(([n, col, item, cambios]) => h('div', { class: 'fz-conf-fila' }, h('span', {}, n),
        h('button', { type: 'button', class: 'boton chico', onclick: () => m.actualizar(col, item.id, cambios) }, 'Restaurar'))));
  }

  // ── Orden del panel: uno para la PC (3 columnas) y otro para el celular (1 columna) ──
  function seccionPanel() {
    const pc = d.panelPC();
    const cel = d.panelCelular();
    const boton = (texto, titulo, accion, deshabilitado) => h('button', { type: 'button', title: titulo, 'aria-label': titulo, disabled: deshabilitado, onclick: accion }, texto);
    const guardarPC = (cols) => m.guardarPanel({ columnas: cols });
    const moverPC = (ci, i, dc, di) => {
      const cols = pc.map(c => [...c]);
      const [k] = cols[ci].splice(i, 1);
      if (dc === 0) cols[ci].splice(i + di, 0, k);
      else cols[ci + dc].push(k);
      return guardarPC(cols);
    };
    const moverCel = (i, di) => {
      const l = [...cel];
      const [k] = l.splice(i, 1);
      l.splice(i + di, 0, k);
      return m.guardarPanel({ celular: l });
    };
    const sec = seccion('Orden del panel',
      h('span', { class: 'botonera' },
        h('button', { type: 'button', class: 'boton chico', onclick: () => m.guardarPanel({ celular: pc.flat() }) }, 'Copiar PC → celular'),
        h('button', { type: 'button', class: 'boton chico', onclick: () => guardarPC(COLUMNAS_INICIALES.map(c => [...c])) }, 'Restablecer PC')),
      h('div', { class: 'fz-panel-conf' },
        h('h3', { class: 'fz-h3' }, 'En la PC (3 columnas)'),
        h('div', { class: 'fz-panel-cols' }, pc.map((col, ci) => h('div', { class: 'fz-panel-col', 'data-col': String(ci) },
          h('h3', {}, `Columna ${ci + 1}${ci === 0 ? ' (debajo del Disponible)' : ''}`),
          col.map((k, i) => h('div', { class: 'fz-panel-item', 'data-cuadro': k }, h('span', {}, CUADROS_PANEL[k]),
            boton('↑', 'Subir', () => moverPC(ci, i, 0, -1), i === 0),
            boton('↓', 'Bajar', () => moverPC(ci, i, 0, 1), i === col.length - 1),
            boton('←', 'A la columna de la izquierda', () => moverPC(ci, i, -1, 0), ci === 0),
            boton('→', 'A la columna de la derecha', () => moverPC(ci, i, 1, 0), ci === 2)))))),
        h('h3', { class: 'fz-h3' }, 'En el celular (1 columna)'),
        h('div', { class: 'fz-panel-col fz-panel-cel' }, cel.map((k, i) => h('div', { class: 'fz-panel-item', 'data-cuadro': k }, h('span', {}, CUADROS_PANEL[k]),
          boton('↑', 'Subir', () => moverCel(i, -1), i === 0),
          boton('↓', 'Bajar', () => moverCel(i, 1), i === cel.length - 1)))),
        h('p', { class: 'nota' }, 'También podés arrastrar los cuadros desde ⋮⋮ en el panel: lo que muevas en la PC cambia el orden de la PC y lo que muevas en el celular, el del celular.')));
    sec.classList.add('fz-seccion-panel');
    return sec;
  }

  // Desde 0.49 en Configuración › Finanzas, con el molde común: un panel por sección.
  const PANELES = {
    cuentas: () => [seccionCuentas(), seccionInversiones()],
    credito: () => [seccionCredito()],
    gastos: () => [seccionFijos(), seccionVariables()],
    ingresos: () => [seccionIngresos()],
    panel: () => [seccionPanel(), seccionArchivados()],
  };
  const paneles = (PANELES[parte] || PANELES.cuentas)().filter(Boolean);
  // Los paneles llenan la pantalla y lo largo se baja adentro de cada uno (nada se achica).
  const grilla = ctx.molde.pantalla(paneles, { columnas: Math.max(2, paneles.length), clase: 'fz-conf-mo' });
  hacerOrdenable(grilla, (lista, ids) => m.reordenar(lista.dataset.coleccion, ids));
  poner(cuerpo, grilla);
}
