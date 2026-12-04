// ─────────────────────────────────────────────────────────────
// Finanzas: pantallas.
//
// Rutas:
//   #/finanzas                    panel
//   #/finanzas/movimientos        hoja de movimientos
//   #/finanzas/detalle/<cuadro>   vista completa de un cuadro
//   #/finanzas/config             configurar cuentas, crédito, categorías…
// ─────────────────────────────────────────────────────────────

import { crearModelo, plata, mesActual, sumarMeses, nombreMes, mesCorto, fechaCorta, fechaLarga, AJUSTE, mesDe, hoy, redondear } from './modelo.js';
import { poner, ic, cargarEstilos, hojaInfo, linea, barras, conSigno, hoja, campo, inputImporte } from './comun.js';
import { abrirMovimiento, abrirAjuste, abrirPresupuesto, abrirActualizarInversion, abrirPrestamo, abrirPagoPrestamo, abrirFechasResumen } from './formularios.js';
import { vistaMovimientos } from './movimientos.js';
import { vistaConfig } from './config.js';
import { vistaAnalisis } from './analisis.js';
import { abrirControlResumen } from './control.js';

let mesVista = mesActual();
// La columna de la PC (modulo.js) lee y cambia el mes; la pantalla abierta se redibuja.
let redibujarPantalla = null;
const avisarColumna = () => window.dispatchEvent(new Event('pc-columna'));
export const mesFinanzas = () => mesVista;
// Las flechas recorren solo desde el primer mes con algo cargado hasta el último
// (o el actual, si es más adelante): compras, cuotas y sus vencimientos.
export function limitesDe(d) {
  const meses = [mesActual(), ...d.movimientos.map(x => mesDe(x.fecha)), ...d.cuotas().flatMap(q => [q.mesGasto, sumarMeses(q.mes, 1)])].sort();
  return { min: meses[0], max: meses.at(-1) };
}
// n = -1 / 1 para moverse, 0 para volver al mes actual.
export function moverMesFinanzas(n, d) {
  const lim = limitesDe(d);
  const nuevo = n === 0 ? mesActual() : sumarMeses(mesVista, n);
  if (n !== 0 && (nuevo < lim.min || nuevo > lim.max)) return;
  mesVista = nuevo;
  redibujarPantalla?.();
  avisarColumna();
}

// Cuadros plegados: en el celular y en la PC se recuerdan por separado.
const esPC = () => window.matchMedia('(min-width: 900px)').matches;
function leerPlegados() {
  const porDefecto = esPC() ? [] : ['fijos', 'variables', 'inversiones', 'prestamos'];
  try { return new Set(JSON.parse(localStorage.getItem(esPC() ? 'fz-plegados-pc' : 'fz-plegados') || 'null') || porDefecto); }
  catch { return new Set(porDefecto); }
}
function guardarPlegados(s) { try { localStorage.setItem(esPC() ? 'fz-plegados-pc' : 'fz-plegados', JSON.stringify([...s])); } catch { /* sin almacenamiento */ } }

// Preferencias de vista guardadas en este dispositivo.
function leerPref(clave, porDefecto) {
  try { const v = JSON.parse(localStorage.getItem(clave) ?? 'null'); return v === null ? porDefecto : v; } catch { return porDefecto; }
}
function guardarPref(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ } }

// En la segunda línea de una cuenta los montos van completos. Si no entran,
// se acorta primero el más largo ("$ 1,8 M") y, si hace falta, el otro.
// Lo que queda a fin de mes siempre va completo.
const corto = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `$\u00A0${(a / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 2 })}\u00A0M`;
  if (a >= 1e3) return `$\u00A0${Math.round(a / 1e3).toLocaleString('es-AR')}\u00A0mil`;
  return plata(a);
};
function acortarSiNoEntra(linea) {
  if (!linea.isConnected) return;
  const montos = [...linea.querySelectorAll('[data-n]')];
  montos.forEach(x => { x.textContent = `${x.dataset.signo} ${plata(Number(x.dataset.n))}`; });
  const noEntra = () => linea.scrollWidth > linea.clientWidth + 1;
  for (const x of montos.sort((a, b) => b.textContent.length - a.textContent.length)) {
    if (!noEntra()) break;
    x.textContent = `${x.dataset.signo} ${corto(Number(x.dataset.n))}`;
  }
}
addEventListener('resize', () => document.querySelectorAll('.fz-cta-linea2').forEach(acortarSiNoEntra));

export async function pantallaFinanzas(contenedor, ctx, sub = []) {
  cargarEstilos();
  const { h } = ctx;
  const m = crearModelo(ctx);
  let d = await m.cargar();
  const cuentasAbiertas = new Set();   // cuentas con el detalle de lo que falta abierto
  const vista = sub[0] || 'panel';
  const clave = sub[1] || '';

  const cuerpo = h('div', { class: 'fz-cuerpo' });
  const cabecera = h('header', { class: 'fz-cabecera' });
  contenedor.replaceChildren(cabecera, cuerpo);

  // ── Encabezado: título, mes, botones y pestañas ──
  // En el panel, la cabecera va arriba de la primera columna; en las demás vistas, arriba de todo.
  function dibujarCabecera() {
    // El mes, los botones y las pestañas están en la columna del costado (PC) o en la barra de arriba (celular, 0.43).
    const sinCab = vista !== 'config';
    cabecera.hidden = sinCab;
    if (sinCab) cabecera.replaceChildren(); else poner(cabecera, piezasCabecera());
  }

  const limitesMes = () => limitesDe(d);

  function piezasCabecera() {
    const lim = limitesMes();
    const cambiarMes = (n) => { mesVista = sumarMeses(mesVista, n); dibujar(); avisarColumna(); };
    return [
      h('div', { class: 'fz-titulo' },
        h('h1', {}, 'Finanzas'),
        h('div', { class: 'fz-mes' },
          h('button', { type: 'button', 'aria-label': 'Mes anterior', disabled: mesVista <= lim.min, title: mesVista <= lim.min ? 'No hay nada cargado antes' : null, onclick: () => cambiarMes(-1) }, ic('izquierda')),
          // Tocando el nombre se vuelve al mes actual; en otro mes se ve en amarillo.
          h('button', { type: 'button', class: `fz-mes-centro${mesVista !== mesActual() ? ' otro' : ''}`, title: 'Volver al mes actual', onclick: () => { mesVista = mesActual(); dibujar(); avisarColumna(); } }, nombreMes(mesVista)),
          h('button', { type: 'button', 'aria-label': 'Mes siguiente', disabled: mesVista >= lim.max, title: mesVista >= lim.max ? 'No hay nada cargado después' : null, onclick: () => cambiarMes(1) }, ic('flecha')))),
      h('div', { class: 'fz-acciones' },
        h('button', { type: 'button', class: 'boton principal', onclick: () => abrirMovimiento(ctx, m, d, 'gasto') }, ic('menos'), 'Gasto'),
        h('button', { type: 'button', class: 'boton', onclick: () => abrirMovimiento(ctx, m, d, 'ingreso') }, ic('mas'), 'Ingreso'),
        h('button', { type: 'button', class: 'boton', onclick: () => abrirMovimiento(ctx, m, d, 'transferencia') }, ic('transferir'), 'Transferencia'),
        h('a', { href: '#/finanzas/config', class: 'boton fz-config', 'aria-label': 'Configurar Finanzas', title: 'Cuentas, crédito, categorías e inversiones' }, ic('engranaje'))),
      h('nav', { class: 'fz-pestanas' },
        h('a', { href: '#/finanzas', 'aria-current': vista === 'panel' || vista === 'detalle' ? 'page' : false }, 'Panel'),
        h('a', { href: '#/finanzas/movimientos', 'aria-current': vista === 'movimientos' ? 'page' : false }, 'Movimientos'),
        h('a', { href: '#/finanzas/analisis', 'aria-current': vista === 'analisis' ? 'page' : false }, 'Análisis'))];
  }

  // ── Panel ──

  const CUADROS = {
    cuentas: {
      titulo: 'Cuentas',
      vacio: () => !d.cuentasActivas('cuenta').length && !d.cuentasActivas('reserva').length,
      textoVacio: 'Sin cuentas',
      derecha: (r) => plata(r.enCuentas),
      cuerpo: () => listaCuentas(true),
    },
    fijos: {
      titulo: 'Gastos fijos',
      vacio: () => !d.categoriasDe('fijo').length,
      textoVacio: 'Sin gastos fijos',
      derecha: (r) => faltaFijos(r.fijos),
      // Botón chico al lado de plegar: muestra u oculta los pagados.
      extra: (r) => {
        // Se ocultan juntos los pagados (✓) y los excedidos (✕).
        const ocultos = leerPref('fz-fijos-panel-ocultos', true);
        const pagados = r.fijos.filter(estaPagado).length, excedidos = r.fijos.filter(f => f.excedido).length;
        if (!pagados && !excedidos) return null;
        const signo = ocultos ? '+' : '−';
        const texto = [pagados ? `${pagados} pagados` : '', excedidos ? `${excedidos} excedidos` : ''].filter(Boolean).join(' y ');
        return h('button', {
          type: 'button', class: `fz-chip-boton${ocultos ? '' : ' activo'}`, title: `${ocultos ? 'Mostrar' : 'Ocultar'} ${texto}`, 'aria-label': `${ocultos ? 'Mostrar' : 'Ocultar'} ${texto}`,
          onclick: () => { guardarPref('fz-fijos-panel-ocultos', !ocultos); dibujar(); },
        }, pagados ? h('span', { class: 'fz-chip-ok' }, `${signo}${pagados} ✓`) : null,
          pagados && excedidos ? h('span', { class: 'fz-chip-sep' }, ' | ') : null,
          excedidos ? h('span', { class: 'fz-chip-exc' }, `${signo}${excedidos} ✕`) : null);
      },
      cuerpo: (r) => {
        // En el panel los pagados arrancan ocultos.
        const ocultos = leerPref('fz-fijos-panel-ocultos', true);
        return [
          porGrupoFijo(r.fijos).map(([titulo, lista]) => {
            const visibles = ocultos ? lista.filter(f => !estaPagado(f) && !f.excedido) : lista;
            return [
              h('div', { class: 'fz-linea fz-grupo' }, h('span', {}, titulo),
                faltaFijos(lista)),
              visibles.length ? visibles.map(f => filaFijo(f)) : h('p', { class: 'nota' }, lista.some(f => f.excedido) ? 'Todos pagados (hay excedidos).' : 'Todos pagados.')];
          })];
      },
    },
    credito: {
      titulo: 'Crédito',
      vacio: () => !d.creditosActivos().length,
      textoVacio: 'Sin tarjetas',
      derecha: (r) => h('span', { class: 'neg' }, plata(r.credito.pendienteAnterior + (r.proximo?.total || 0))),
      cuerpo: (r) => [transferirFondo(r, true), bloqueCreditoMes(r.credito, true), ...d.creditosActivos().map(c => tarjetaCredito(c))],
    },
    variables: {
      titulo: 'Gastos variables',
      vacio: (r) => !d.categoriasDe('variable').length && !d.variablesDelMes(mesVista).length,
      textoVacio: 'Sin gastos variables',
      derecha: () => plata(d.variablesDelMes(mesVista).reduce((a, x) => a + x.total, 0)),
      cuerpo: () => {
        const v = d.variablesDelMes(mesVista);
        if (!v.length) return h('p', { class: 'nota' }, 'Sin gastos variables este mes.');
        // Subcategorías desplegadas; tocando la categoría se pliegan.
        const plegadas = new Set(leerPref('fz-variables-plegadas', []));
        return v.map(x => {
          const subs = [...x.subs.values()];
          const tiene = subs.length > 0;
          const plegada = plegadas.has(x.cat.id);
          return [
            h('button', {
              type: 'button', class: `fz-var-cat${plegada ? ' plegada' : ''}`, disabled: !tiene, 'aria-expanded': tiene ? String(!plegada) : false,
              onclick: () => { plegada ? plegadas.delete(x.cat.id) : plegadas.add(x.cat.id); guardarPref('fz-variables-plegadas', [...plegadas]); dibujar(); },
            }, h('span', {}, tiene ? ic('abajo') : h('span', { class: 'fz-var-hueco' }), x.cat.nombre), h('span', { class: 'num' }, plata(x.total))),
            tiene && !plegada ? h('div', { class: 'fz-var-subs' },
              subs.map(sb => linea(ctx, sb.cat.nombre, plata(sb.total))),
              x.general ? linea(ctx, 'General', plata(x.general)) : null) : null,
          ];
        });
      },
    },
    inversiones: {
      titulo: 'Inversiones',
      // En el panel solo las que tienen saldo; en el detalle están todas.
      vacio: () => !invConSaldo().length,
      textoVacio: 'Sin inversiones',
      derecha: () => plata(invConSaldo().reduce((a, c) => a + d.inversionDelMes(c, mesVista).actual, 0)),
      cuerpo: () => invConSaldo().map(c => {
        const x = d.inversionDelMes(c, mesVista);
        return h('div', { class: 'fz-fila-bloque' }, linea(ctx, h('b', {}, c.nombre), h('b', {}, plata(x.actual))),
          h('p', { class: 'nota' }, `Inicio ${plata(x.inicio)} · aportes ${plata(x.aportes)} · retiros ${plata(x.retiros)}${x.rendimiento ? ` · rindió ${conSigno(x.rendimiento)}` : ''}`));
      }),
    },
    prestamos: {
      titulo: 'Préstamos',
      vacio: () => !prestamosActivos().length,
      textoVacio: 'Sin préstamos',
      derecha: () => `${prestamosActivos().length} activo${prestamosActivos().length === 1 ? '' : 's'}`,
      cuerpo: () => prestamosActivos().map(p => {
        const e = d.estadoPrestamo(p);
        return linea(ctx, `${p.sentido === 'me-deben' ? 'Me debe' : 'Debo a'} ${p.persona}`, h('span', { class: p.sentido === 'debo' ? 'neg' : 'pos' }, plata(e.falta)));
      }),
    },
  };

  // Lo que falta pagar de una lista de gastos fijos.
  const faltaFijos = (lista) => {
    const falta = lista.reduce((a, f) => a + f.falta, 0);
    return falta ? h('span', { class: 'num neg' }, `Falta ${plata(falta)}`) : h('span', { class: 'num pos' }, 'Todo pagado');
  };

  // Gastos fijos separados en Familia y Personal (solo los grupos que tienen algo).
  const porGrupoFijo = (fijos) => [['Familia', fijos.filter(f => f.grupo === 'familia')], ['Personal', fijos.filter(f => f.grupo === 'personal')]].filter(([, l]) => l.length);

  const invConSaldo = () => d.cuentasActivas('inversion').filter(c => d.inversionDelMes(c, mesVista).actual !== 0);

  const prestamosActivos = () => d.prestamos.filter(p => !p.archivado && d.estadoPrestamo(p).falta > 0);

  function listaCuentas(conAjustar, seleccion = null) {
    const filas = [];
    const cuentas = [...d.cuentasActivas('cuenta'), ...d.cuentasActivas('reserva')];
    const sub = (c) => {
      const v = d.porVenir(c.id, mesVista);
      return h('div', { class: `fz-subcuenta${seleccion === c.id ? ' sel' : ''}`, 'data-id': c.id },
        h('b', {}, c.nombre, c.fondoCredito && !d.grupo(c.grupoId) ? h('span', { class: 'fz-nota-chica' }, ' no suma a Disponible') : null),
        h('span', { class: 'fz-subcuenta-der' }, h('b', { class: 'num' }, plata(v.base)),
          conAjustar ? h('button', { type: 'button', class: 'boton chico', onclick: (e) => { e.stopPropagation(); abrirAjuste(ctx, m, d, c); } }, 'Ajustar') : null),
        v.movs.length ? porVenirCuenta(c, v) : null);
    };
    for (const g of d.grupos) {
      const delGrupo = cuentas.filter(c => c.grupoId === g.id);
      if (!delGrupo.length) continue;
      const esFondo = delGrupo.some(c => c.fondoCredito);
      filas.push(h('div', { class: 'fz-linea fz-grupo' }, h('span', {}, g.nombre, esFondo ? h('span', { class: 'fz-nota-chica' }, ' no suma a Disponible') : null),
        h('span', { class: 'num' }, plata(delGrupo.reduce((a, c) => a + d.porVenir(c.id, mesVista).base, 0)))), ...delGrupo.map(sub));
    }
    const sueltas = cuentas.filter(c => !d.grupo(c.grupoId));
    if (sueltas.length) filas.push(...(d.grupos.length ? [h('div', { class: 'fz-linea fz-grupo' }, h('span', {}, 'Sin grupo'))] : []), ...sueltas.map(sub));
    return filas;
  }

  // Segunda línea de una cuenta: lo que falta cobrar, lo que falta pagar y lo
  // que queda a fin de mes. Tocándola se ve cada movimiento, por fecha.
  function porVenirCuenta(c, v) {
    const abierta = cuentasAbiertas.has(c.id);
    const monto = (clase, signo, n) => h('span', { class: `num ${clase}`, 'data-n': String(n), 'data-signo': signo }, `${signo} ${plata(n)}`);
    const linea2 = h('button', { type: 'button', class: 'fz-cta-linea2', 'aria-expanded': String(abierta), title: abierta ? 'Ocultar el detalle' : 'Ver qué falta cobrar y pagar',
      onclick: (e) => { e.stopPropagation(); abierta ? cuentasAbiertas.delete(c.id) : cuentasAbiertas.add(c.id); dibujar(); } },
      v.entra ? monto('pos', '+', v.entra) : h('span'),
      v.sale ? monto('neg', '−', v.sale) : h('span'),
      h('span', { class: 'fz-cta-queda num' }, plata(v.fin), h('span', { class: 'fz-cta-flecha', 'aria-hidden': 'true' }, abierta ? ' ▴' : ' ▾')));
    requestAnimationFrame(() => acortarSiNoEntra(linea2));
    return [linea2, abierta ? h('div', { class: 'fz-cta-detalle' }, v.movs.map(x => h('div', { class: 'fz-cta-mov' },
      h('span', {}, `${fechaCorta(x.mov.fecha)} · ${x.mov.descripcion || d.nombreCategoria(x.mov.categoriaId) || 'Transferencia'}`),
      h('span', { class: `num ${x.importe > 0 ? 'pos' : 'neg'}` }, x.importe > 0 ? `+ ${plata(x.importe)}` : plata(x.importe))))) : null];
  }

  function filaFijo(f) {
    const pct = f.presupuesto ? Math.min(100, Math.round(f.gastado / f.presupuesto * 100)) : (f.gastado ? 100 : 0);
    return h('div', { class: `fz-fila-bloque fz-tocable${f.excedido ? ' fz-excedido' : ''}`, role: 'button', tabindex: '0', title: 'Ver presupuesto e historial',
      onclick: () => abrirPresupuesto(ctx, m, d, f.cat, mesVista), onkeydown: (e) => { if (e.key === 'Enter') abrirPresupuesto(ctx, m, d, f.cat, mesVista); } },
      h('div', { class: 'fz-linea' },
        h('span', {}, h('span', { class: `fz-auto ${f.cat.automatico ? 'si' : 'no'}`, title: f.cat.automatico ? 'Se paga automático' : 'Se paga a mano' }, f.cat.automatico ? '✓' : '✗'),
          f.cat.nombre, f.cat.dia && !f.excedido ? h('span', { class: 'nota' }, ` día ${f.cat.dia}`) : null,
          f.excedido ? h('span', { class: 'fz-chip-excedido' }, `Excedido ${plata(f.excedido)}`) : null,
          f.cerrado && !f.excedido ? h('span', { class: 'fz-chip-cerrado' }, 'No lo uso este mes') : null),
        h('span', { class: `num${f.excedido ? ' neg' : ''}` }, `${plata(f.gastado)} / ${plata(f.presupuesto)}`)),
      h('div', { class: `fz-barra${f.excedido ? ' excedida' : f.cerrado || (f.gastado >= f.presupuesto && f.presupuesto) ? ' lleno' : ''}` }, h('div', { style: `width:${f.cerrado ? 100 : pct}%` })));
  }
  // Pagado = llegó justo al presupuesto. Los excedidos se cuentan aparte (✕).
  // Los marcados "No lo uso más este mes" cuentan como pagados.
  const estaPagado = (f) => (f.presupuesto || f.cerrado) && !f.falta && !f.excedido;

  // Lo pendiente del mes anterior y el próximo vencimiento con su reparto.
  function bloqueCreditoMes(cr, compacto = false) {
    const esActual = mesVista === mesActual();
    const partes = [];
    if (cr.pendienteAnterior > 0) {
      const atrasado = esActual && cr.venceAnterior && cr.venceAnterior < hoy();
      partes.push(h('div', { class: `fz-aviso-credito${atrasado ? ' atrasado' : ''}` },
        h('b', {}, `${atrasado ? 'Atrasado: ' : ''}Te falta pagar ${plata(cr.pendienteAnterior)} del mes anterior`),
        h('span', { class: 'nota' }, atrasado ? `Venció el ${fechaLarga(cr.venceAnterior)}`
          : `${cr.repartido ? `Lo dejaste para pagar con lo de ${nombreMes(mesVista, false).toLowerCase()} · ` : ''}vence el ${fechaLarga(cr.venceAnterior)}`)));
    } else if (cr.hayVencimientoEsteMes) {
      partes.push(h('div', { class: 'fz-aviso-credito ok' }, h('b', {}, `Pagaste lo que vencía en ${nombreMes(mesVista, false).toLowerCase()}`)));
    }
    if (cr.proximo) {
      const mesVence = nombreMes(cr.proximo.mes, false).toLowerCase();
      const venc = cr.proximo.resumenes.map(x => x.vencimiento).sort()[0];
      partes.push(
        linea(ctx, `Próximo: vence el ${fechaLarga(venc)}`, h('b', {}, plata(cr.proximo.total))),
        esActual && !compacto ? h('div', { class: 'fz-reparto' },
          cr.reparto
            ? [h('span', {}, `Con lo de ${mesVence}: `, h('b', { class: 'num' }, plata(cr.reparto))),
              h('button', { type: 'button', class: 'fz-link', onclick: () => abrirReparto(cr) }, 'Cambiar')]
            : [h('span', { class: 'nota' }, 'Todo se paga con la plata de este mes'),
              h('button', { type: 'button', class: 'fz-link', onclick: () => abrirReparto(cr) }, 'Repartir')]) : null);
    }
    return partes.length ? h('div', { class: `fz-credito-mes${compacto ? ' chico' : ''}` }, partes) : null;
  }

  function abrirReparto(cr) {
    const mesVence = nombreMes(cr.proximo.mes, false).toLowerCase();
    const monto = inputImporte(ctx, cr.reparto || '');
    return hoja(ctx, {
      titulo: 'Repartir el pago de la tarjeta',
      cuerpo: [
        h('p', {}, `El ${fechaLarga(cr.proximo.resumenes.map(x => x.vencimiento).sort()[0])} vencen `, h('b', { class: 'num' }, plata(cr.proximo.total)), '.'),
        // El tope: lo que vence menos lo que ya cubre el fondo para crédito.
        cr.proximo.falta > 0
          ? h('p', { class: 'nota' }, 'Máximo pendiente: ', h('b', { class: 'num' }, plata(cr.proximo.falta)))
          : h('p', { class: 'nota' }, 'El fondo ya cubre todo.'),
        campo(ctx, `¿Cuánto pagás con lo que cobrás en ${mesVence}?`, monto,
          `El Disponible de este mes solo reserva el resto. Cuando llegue ${mesVence}, lo que falte se resta como "pendiente del mes anterior".`),
      ],
      extraBotones: cr.reparto ? h('button', { type: 'button', class: 'boton peligro', onclick: async (e) => { await m.guardarReparto(cr.proximo.mes, 0); e.target.closest('dialog').close(); ctx.aviso('Reparto quitado'); } }, 'Quitar') : null,
      alGuardar: async () => {
        const v = redondear(Number(String(monto.value || 0).replace(',', '.')));
        if (v < 0 || v > cr.proximo.falta) return `Tiene que ser entre $ 0 y ${plata(cr.proximo.falta)}.`;
        await m.guardarReparto(cr.proximo.mes, v);
        ctx.aviso(v ? `Reparto guardado: ${plata(v)} con lo de ${mesVence}` : 'Reparto quitado');
      },
    });
  }

  // Cuánto pasar al fondo para crédito ahora y cuánto el mes del vencimiento (reparto).
  function transferirFondo(r, compacto = false) {
    const plan = r.plan, cr = r.credito;
    if (!plan.meses.length) return null;
    if (!plan.fondo) return h('p', { class: 'nota' }, 'Elegí una cuenta como fondo para crédito en Configurar Finanzas para saber cuánto transferir.');
    const cuando = mesVista === mesActual() ? 'este mes' : `en ${nombreMes(mesVista, false).toLowerCase()}`;
    const ahora = cr.total;
    const venc = cr.proximo ? cr.proximo.resumenes.map(x => x.vencimiento).sort()[0] : null;
    const mesProx = cr.proximo ? nombreMes(cr.proximo.mes, false).toLowerCase() : '';
    const filas = [];
    if (cr.totalAnteriores) filas.push(linea(ctx, `Pendiente del mes anterior${cr.venceAnterior ? ` (vence ${fechaCorta(cr.venceAnterior)})` : ''}`, h('span', { class: 'neg' }, plata(cr.totalAnteriores))));
    if (cr.proximoEsteMes) filas.push(linea(ctx, `Para el vencimiento del ${fechaCorta(venc)}`, plata(cr.proximoEsteMes)));
    if (cr.reparto) filas.push(linea(ctx, `En ${mesProx}, antes del ${fechaCorta(venc)}`, h('b', {}, plata(cr.reparto))));
    const nota = ahora > 0 ? null : cr.reparto ? `Lo que falta lo dejaste para ${mesProx}.` : plan.pagadoHasta ? `Pagado hasta ${nombreMes(plan.pagadoHasta, false).toLowerCase()}.` : null;
    // Si hay una sola fila y es el mismo número de arriba, no hace falta el desglose.
    const conDetalle = filas.length > 1 || (filas.length === 1 && (cr.reparto || ahora === 0));
    if (compacto) {
      // Panel: una línea con el monto y, abajo en chico, lo que va el mes que viene (con Cambiar / Repartir).
      const partes = [];
      if (cr.totalAnteriores && cr.proximoEsteMes) partes.push(`anterior ${plata(cr.totalAnteriores)} + vence ${fechaCorta(venc)} ${plata(cr.proximoEsteMes)}`);
      if (cr.reparto) partes.push(`${mesProx[0].toUpperCase()}${mesProx.slice(1)}, antes del ${fechaCorta(venc)}: ${plata(cr.reparto)}`);
      else if (!ahora && plan.pagadoHasta) partes.push(`Pagado hasta ${nombreMes(plan.pagadoHasta, false).toLowerCase()}`);
      const esActual = mesVista === mesActual();
      const enlace = esActual && cr.proximo && cr.proximo.falta > 0
        ? h('button', { type: 'button', class: 'fz-link', onclick: () => abrirReparto(cr) }, cr.reparto ? 'Cambiar' : `Pagar parte con lo de ${mesProx}`) : null;
      return h('div', { class: `fz-transferir chico${ahora > 0 ? '' : ' ok'}` },
        h('div', { class: 'fz-transferir-fila' }, h('span', {}, `Transferir al fondo ${cuando}`), h('b', { class: 'num' }, ahora > 0 ? plata(ahora) : 'Nada ✓')),
        partes.length || enlace ? h('div', { class: 'fz-transferir-sub' }, h('span', {}, partes.join(' · ')), enlace) : null);
    }
    return h('div', { class: `fz-transferir${ahora > 0 ? '' : ' ok'}` },
      h('span', { class: 'fz-transferir-t' }, `Transferir al fondo ${cuando}`),
      h('span', { class: 'fz-transferir-v num' }, ahora > 0 ? plata(ahora) : 'Nada ✓'),
      nota ? h('span', { class: 'nota' }, nota) : null,
      conDetalle ? h('div', { class: 'fz-transferir-det' }, filas) : null);
  }

  function avisoFondo(plan) {
    if (!plan.meses.length) return h('p', { class: 'nota' }, 'No hay nada pendiente de pagar.');
    if (!plan.fondo) return h('p', { class: 'nota' }, 'Elegí una cuenta como fondo para crédito en Configurar Finanzas para ver hasta qué mes tenés pagado.');
    return h('div', { class: plan.pagadoHasta ? 'fz-aviso-fondo ok' : 'fz-aviso-fondo' },
      h('b', {}, plan.pagadoHasta ? `Pagado hasta ${nombreMes(plan.pagadoHasta, false).toLowerCase()}` : 'El fondo no cubre el próximo vencimiento'),
      plan.siguiente ? h('span', { class: 'nota' }, `Para cubrir ${nombreMes(plan.siguiente.mes, false).toLowerCase()} faltan ${plata(plan.siguiente.falta)} en el fondo`) : h('span', { class: 'nota' }, plan.sobra > 0 ? `Todo lo comprometido está cubierto y sobran ${plata(plan.sobra)}` : 'Todo lo comprometido está cubierto'));
  }

  // El resumen de cada tarjeta que lleva el nombre del mes que se está viendo (ver mesNombreResumen)
  // (el que se paga con la plata de ese mes, salvo lo que se deje para el siguiente).
  function resumenActual(c) {
    return d.resumenes(c.id).find(r => r.mes === d.mesClaveResumen(c, mesVista)) || null;
  }

  // Cómo quedó ese resumen: pagado, lo que falta o lo que se dejó para el mes siguiente.
  // Lo que se dejó para el mes siguiente se guarda por mes, para todas las tarjetas juntas:
  // se reparte entre ellas en el orden en que aparecen.
  function estadoResumen(c, r) {
    if (r.pendiente <= 0) return { clase: 'ok', texto: 'Pagado', monto: r.total };
    const mesVence = mesDe(r.vencimiento);
    let resto = d.repartos()[mesVence] || 0;
    for (const otra of d.creditosActivos()) {
      if (otra.id === c.id) break;
      const ro = d.resumenes(otra.id).find(x => mesDe(x.vencimiento) === mesVence);
      if (ro) resto = Math.max(0, resto - ro.pendiente);
    }
    const dejado = redondear(Math.min(resto, r.pendiente));
    const falta = redondear(r.pendiente - dejado);
    const sig = nombreMes(mesVence, false).toLowerCase();
    if (!falta) return { clase: 'pasado', texto: `Dejaste para pagar con lo de ${sig}`, monto: dejado, dejado, sig };
    return { clase: 'falta', texto: 'Falta pagar', monto: falta, dejado, sig };
  }

  function lineaEstado(e) {
    return h('div', { class: `fz-estado-resumen ${e.clase}` }, h('span', {}, e.texto), h('b', { class: 'num' }, plata(e.monto)));
  }

  const sinResumen = () => h('div', { class: 'fz-estado-resumen nada' }, h('span', {}, `Sin resumen en ${nombreMes(mesVista, false).toLowerCase()}`));

  function tarjetaCredito(c) {
    const r = resumenActual(c);
    const e = r ? estadoResumen(c, r) : null;
    const det = h('details', { class: 'fz-tarjeta' },
      h('summary', { title: r ? `Cierre ${fechaLarga(r.cierre)} · vence ${fechaLarga(r.vencimiento)}` : 'Sin resumen este mes' },
        h('span', { class: 'fz-tarjeta-nombre' }, h('b', {}, c.nombre), h('span', { class: 'fz-etiqueta-credito' }, 'crédito'),
          h('span', { class: 'fz-nota-chica' }, r ? `vence ${fechaLarga(r.vencimiento)}` : 'sin resumen')),
        e ? h('b', { class: `num fz-estado-num ${e.clase}` }, e.clase === 'ok' ? 'Pagado' : plata(e.monto)) : h('span', { class: 'nota' }, '—')),
      h('div', { class: 'fz-tarjeta-cuerpo' },
        r ? [h('p', { class: 'nota' }, `Cierre ${fechaLarga(r.cierre)} · vence ${fechaLarga(r.vencimiento)}`), lineaEstado(e),
          r.items.map(q => linea(ctx, h('span', {}, q.mov.descripcion || d.nombreCategoria(q.mov.categoriaId), q.total > 1 ? h('span', { class: 'nota' }, ` cuota ${q.numero}/${q.total}`) : null), plata(q.importe))),
          linea(ctx, 'Total del resumen', plata(r.total), 'fz-total'),
          r.pagado ? linea(ctx, 'Pagado', `− ${plata(r.pagado)}`, 'nota') : null,
          e.dejado ? linea(ctx, `Pasado a ${e.sig}`, `− ${plata(e.dejado)}`, 'nota') : null,
          h('button', { type: 'button', class: 'tr-link fz-link', onclick: () => abrirFechasResumen(ctx, m, d, c, r.mes) }, 'Corregir fechas de este resumen')]
          : sinResumen()));
    return det;
  }

  function cuadro(claveCuadro, r, plegados, col = 0) {
    const def = CUADROS[claveCuadro];
    const vacio = def.vacio(r);
    const sec = h('section', { class: `fz-cuadro${vacio ? ' apagado' : ''}${plegados.has(claveCuadro) ? ' plegado' : ''}`, 'data-cuadro': claveCuadro, 'data-col': String(col) },
      h('div', { class: 'fz-cuadro-cab' },
        h('button', { type: 'button', class: 'fz-asa', 'aria-label': `Mover ${def.titulo}`, title: 'Arrastrá para mover' }, ic('asa')),
        h('a', { href: `#/finanzas/detalle/${claveCuadro}`, class: 'fz-cuadro-titulo' }, def.titulo, ' ›'),
        h('span', { class: 'fz-cuadro-der' }, vacio ? def.textoVacio : def.derecha(r)),
        !vacio && def.extra ? def.extra(r) : null,
        vacio ? null : h('button', {
          type: 'button', class: 'fz-plegar', 'aria-label': `Desplegar o plegar ${def.titulo}`,
          onclick: () => { sec.classList.toggle('plegado'); sec.classList.contains('plegado') ? plegados.add(claveCuadro) : plegados.delete(claveCuadro); guardarPlegados(plegados); },
        }, ic('abajo'))),
      vacio ? null : h('div', { class: 'fz-cuadro-cuerpo' }, def.cuerpo(r)));
    return sec;
  }

  // Arrastrar un cuadro desde ⋮⋮ a cualquier columna y posición.
  // Mientras se mueve, un hueco punteado marca dónde va a quedar.
  function hacerMovibles(grilla) {
    grilla.addEventListener('pointerdown', (e) => {
      const asa = e.target.closest('.fz-asa');
      if (!asa || e.button > 0) return;
      e.preventDefault();
      const sec = asa.closest('.fz-cuadro');
      const caja = sec.getBoundingClientRect();
      const hueco = h('div', { class: 'fz-hueco', style: `height:${caja.height}px` });
      sec.after(hueco);
      const dx = e.clientX - caja.left, dy = e.clientY - caja.top;
      Object.assign(sec.style, { width: `${caja.width}px`, left: `${caja.left}px`, top: `${caja.top}px` });
      sec.classList.add('volando');
      document.body.append(sec);
      grilla.classList.add('arrastrando');
      arrastrando = true;
      const columnas = [...grilla.querySelectorAll('.fz-col')];
      const mover = (ev) => {
        sec.style.left = `${ev.clientX - dx}px`;
        sec.style.top = `${ev.clientY - dy}px`;
        const col = columnas.find(c => { const b = c.getBoundingClientRect(); return ev.clientX >= b.left - 8 && ev.clientX <= b.right + 8; })
          || columnas.reduce((a, c) => (Math.abs(c.getBoundingClientRect().left - ev.clientX) < Math.abs(a.getBoundingClientRect().left - ev.clientX) ? c : a));
        const antes = [...col.querySelectorAll(':scope > .fz-cuadro')].find(x => { const b = x.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
        if (antes) antes.before(hueco); else col.append(hueco);
        if (ev.clientY < 70) window.scrollBy(0, -12);
        if (ev.clientY > window.innerHeight - 110) window.scrollBy(0, 12);
      };
      // Se escucha en la ventana: al mover el cuadro, el navegador suelta la
      // "captura" del puntero y la manija dejaría de recibir eventos.
      const soltar = async () => {
        window.removeEventListener('pointermove', mover);
        window.removeEventListener('pointerup', soltar);
        window.removeEventListener('pointercancel', soltar);
        sec.classList.remove('volando');
        sec.removeAttribute('style');
        hueco.replaceWith(sec);
        grilla.classList.remove('arrastrando');
        arrastrando = false;
        // Columna del cuadro: la del de arriba; si no hay, la del de abajo; si está sola, la de esa columna.
        const vecino = (el, dir) => { let x = el[dir]; while (x && !x.classList?.contains('fz-cuadro')) x = x[dir]; return x; };
        const arriba = vecino(sec, 'previousElementSibling'), abajo = vecino(sec, 'nextElementSibling');
        sec.dataset.col = (arriba || abajo)?.dataset.col ?? sec.parentElement.dataset.logica;
        if (grilla.dataset.n === '1') {
          // Celular: su propio orden, aparte del de la PC.
          const lista = [...grilla.querySelectorAll('.fz-cuadro')].map(x => x.dataset.cuadro);
          if (lista.join() !== d.panelCelular().join()) await m.guardarPanel({ celular: lista });
          return;
        }
        const nuevas = [[], [], []];
        for (const c of grilla.querySelectorAll('.fz-col')) for (const x of c.querySelectorAll(':scope > .fz-cuadro')) nuevas[Number(x.dataset.col)].push(x.dataset.cuadro);
        if (JSON.stringify(nuevas) !== JSON.stringify(d.panelPC())) await m.guardarPanel({ columnas: nuevas });
        if (grilla.dataset.n === '2') dibujar();
      };
      window.addEventListener('pointermove', mover);
      window.addEventListener('pointerup', soltar);
      window.addEventListener('pointercancel', soltar);
    });
  }

  // Cuántas columnas entran según el ancho: 3 en la PC, 2 en pantallas medianas, 1 en el celular.
  // Se mide el ancho real en pantalla (getBoundingClientRect), no clientWidth: con el zoom de
  // ajustarAlto clientWidth crece, y el panel saltaba sin parar entre 2 y 3 columnas.
  const columnasVisibles = () => { const w = cuerpo.getBoundingClientRect().width || window.innerWidth; return w >= 860 ? 3 : w >= 560 ? 2 : 1; };
  let arrastrando = false;
  let nDibujado = null;

  // Disponible de la PC: el número, ingresos/gastos/diferencia y cómo se llega.
  function disponiblePC(r) {
    const esActual = mesVista === mesActual();
    const fila = (t, v, cls = '') => h('div', { class: `fz-dp-l ${cls}`.trim() }, h('span', {}, t), h('b', { class: 'num' }, v));
    return h('section', { class: 'fz-cuadro fz-disp-pc' },
      h('div', { class: 'fz-cuadro-cab' },
        h('button', { type: 'button', class: 'fz-dp-tit', title: 'De dónde sale el Disponible', onclick: () => explicarDisponible(r) },
          esActual ? 'Disponible' : `Disponible al cierre de ${nombreMes(mesVista, false).toLowerCase()}`, ic('info')),
        h('span', { class: 'fz-cuadro-der nota' }, nombreMes(mesVista))),
      h('button', { type: 'button', class: 'fz-disponible-valor num fz-dp-num', onclick: () => explicarDisponible(r) }, plata(r.disponible)),
      h('div', { class: 'fz-dp-tri' },
        h('button', { type: 'button', onclick: () => explicarIngresos() }, h('span', {}, 'Ingresos'), h('b', { class: 'num pos' }, plata(r.totalIngresos))),
        h('button', { type: 'button', onclick: () => explicarGastos(r) }, h('span', {}, 'Gastos'), h('b', { class: 'num neg' }, plata(r.totalGastos))),
        h('div', {}, h('span', {}, 'Diferencia'), h('b', { class: `num ${r.diferencia < 0 ? 'neg' : 'pos'}` }, plata(r.diferencia)))),
      h('div', { class: 'fz-dp-desg' },
        fila('Plata en cuentas', plata(r.enCuentas)),
        r.aCobrar ? fila('+ A cobrar este mes', plata(r.aCobrar)) : null,
        r.aPagar ? fila('− A pagar este mes', plata(r.aPagar)) : null,
        fila('− Falta pagar de fijos', plata(r.fijosPendientes)),
        r.faltanteCredito ? fila('− Transferir al fondo de crédito', plata(r.faltanteCredito)) : null,
        fila('Disponible', plata(r.disponible), 't')));
  }

  function vistaPanel() {
    const r = d.resumenMes(mesVista);
    const sinNada = !d.cuentas.length && !d.categorias.length && !d.creditos.length;
    const esActual = mesVista === mesActual();
    const disponible = h('div', { class: 'fz-disponible' },
      h('button', { type: 'button', class: 'fz-disp-boton', onclick: () => explicarDisponible(r) },
        h('span', { class: 'nota' }, esActual ? 'Disponible' : `Disponible al cierre de ${nombreMes(mesVista, false).toLowerCase()}`, ic('info')),
        h('span', { class: 'fz-disponible-valor num' }, plata(r.disponible))),
      h('div', { class: 'fz-mini' },
        h('button', { type: 'button', onclick: () => explicarIngresos() }, 'Ingresos ', h('b', { class: 'num pos' }, plata(r.totalIngresos))),
        h('button', { type: 'button', onclick: () => explicarGastos(r) }, 'Gastos ', h('b', { class: 'num neg' }, plata(r.totalGastos))),
        h('span', {}, 'Diferencia ', h('b', { class: `num ${r.diferencia < 0 ? 'neg' : 'pos'}` }, plata(r.diferencia)))));
    // En la PC el Disponible es un cuadro más, con la cuenta de dónde sale (la cabecera está en la columna).
    const fija = !sinNada ? disponiblePC(r) : h('div', { class: 'fz-fija' }, piezasCabecera(), disponible,
      sinNada ? h('div', { class: 'vacio' }, h('h2', {}, 'Empecemos'),
        h('p', {}, 'Creá tus cuentas, tarjetas y categorías desde Configurar Finanzas. Después ya podés cargar gastos e ingresos.'),
        h('a', { href: '#/finanzas/config', class: 'boton principal' }, ic('engranaje'), 'Configurar Finanzas')) : null);
    const plegados = leerPlegados();
    const n = columnasVisibles();
    nDibujado = n;
    // En el celular, su lista propia; en la PC, las tres columnas.
    const cols = n === 1 ? [d.panelCelular(), [], []] : d.panelPC();
    // Columnas que se ven, y qué columnas guardadas muestra cada una.
    const reparto = n === 3 ? [[0], [1], [2]] : n === 2 ? [[0], [1, 2]] : [[0]];
    const grilla = h('div', { class: 'fz-columnas', style: `--n:${n}`, 'data-n': String(n) },
      reparto.map((logicas, i) => h('div', { class: 'fz-col', 'data-logica': String(logicas[0]) },
        i === 0 ? fija : null,
        logicas.map(l => cols[l].map(k => cuadro(k, r, plegados, l))))));
    hacerMovibles(grilla);
    return [grilla];
  }

  // ── Explicaciones de los números ──

  const bloque = (titulo, ...filas) => h('div', { class: 'fz-bloque' }, h('h3', {}, titulo), filas);
  const total = (a, b) => linea(ctx, a, b, 'fz-total');

  function explicarDisponible(r) {
    const fondo = d.fondo();
    hojaInfo(ctx, 'De dónde sale el Disponible', [
      bloque('Dinero en cuentas',
        r.cuentas.length ? r.cuentas.map(x => linea(ctx, x.c.nombre, plata(x.saldo))) : h('p', { class: 'nota' }, 'Sin cuentas.'),
        fondo ? linea(ctx, `${fondo.nombre} (no se cuenta: es reserva)`, plata(d.saldo(fondo.id)), 'fz-sub2') : null,
        total('Subtotal', plata(r.enCuentas))),
      r.aCobrar || r.aPagar ? bloque('Cargado para más adelante en el mes',
        r.aCobrar ? linea(ctx, 'A cobrar', `+ ${plata(r.aCobrar)}`) : null,
        r.aPagar ? linea(ctx, 'A pagar', `− ${plata(r.aPagar)}`) : null,
        h('p', { class: 'nota' }, 'Movimientos con fecha que todavía no llegó. Lo de meses siguientes se ve en ese mes.')) : null,
      bloque('Menos gastos fijos que faltan pagar',
        r.fijos.filter(f => f.falta > 0).map(f => linea(ctx, f.gastado ? `${f.cat.nombre}: presupuesto ${plata(f.presupuesto)}, gastado ${plata(f.gastado)}` : f.cat.nombre, `− ${plata(f.falta)}`)),
        r.fijos.filter(f => !f.falta).map(f => linea(ctx, `${f.cat.nombre} (ya pagado)`, plata(0), 'fz-sub2')),
        total('Subtotal', `− ${plata(r.fijosPendientes)}`)),
      bloque('Menos lo que falta para el crédito',
        r.credito.totalAnteriores ? linea(ctx, `${r.credito.venceAnterior && r.credito.venceAnterior < hoy() && mesVista === mesActual() ? 'Atrasado' : 'Pendiente'} del mes anterior${r.credito.venceAnterior ? ` (vence ${fechaLarga(r.credito.venceAnterior)})` : ''}`, h('span', { class: 'neg' }, `− ${plata(r.credito.totalAnteriores)}`)) : null,
        r.proximo ? [linea(ctx, `Próximo vencimiento (${fechaLarga(r.proximo.resumenes.map(x => x.vencimiento).sort()[0])})`, `− ${plata(r.proximo.total)}`),
          r.proximo.cubierto ? linea(ctx, 'Cubre el fondo', `+ ${plata(r.proximo.cubierto)}`) : null,
          r.credito.reparto ? linea(ctx, `Lo pagás con lo de ${nombreMes(r.proximo.mes, false).toLowerCase()}`, `+ ${plata(r.credito.reparto)}`) : null] : null,
        !r.credito.totalAnteriores && !r.proximo ? h('p', { class: 'nota' }, 'No hay vencimientos pendientes.') : null,
        total('Crédito de este mes', `− ${plata(r.faltanteCredito)}`)),
      h('div', { class: 'fz-final' }, h('span', {}, 'Disponible'), h('span', { class: 'num' }, plata(r.disponible))),
    ]);
  }

  function explicarIngresos() {
    const ingresos = d.ingresosDelMes(mesVista);
    const porCat = new Map();
    for (const i of ingresos) {
      const k = i.categoriaId;
      if (!porCat.has(k)) porCat.set(k, []);
      porCat.get(k).push(i);
    }
    hojaInfo(ctx, `Ingresos de ${nombreMes(mesVista, false).toLowerCase()}`, [
      ingresos.length ? bloque('Por categoría', [...porCat.entries()].map(([k, lista]) => [
        linea(ctx, d.nombreCategoria(k), plata(lista.reduce((a, x) => a + x.importe, 0))),
        lista.map(x => linea(ctx, `${fechaCorta(x.fecha)} · ${d.nombreCuenta(x.cuentaId)}${x.descripcion ? ' · ' + x.descripcion : ''}`, plata(x.importe), 'fz-sub2'))]),
      total('Total', plata(ingresos.reduce((a, x) => a + x.importe, 0)))) : h('p', { class: 'nota' }, 'Sin ingresos este mes.'),
      h('p', { class: 'nota' }, 'No se cuentan las transferencias, los cobros de préstamos ni el rendimiento de las inversiones.'),
    ]);
  }

  function explicarGastos(r) {
    const variables = d.variablesDelMes(mesVista);
    const fijos = r.fijos.filter(f => f.gastado);
    hojaInfo(ctx, `Gastos de ${nombreMes(mesVista, false).toLowerCase()}`, [
      bloque('Gastos fijos', fijos.length ? fijos.map(f => linea(ctx, f.cat.nombre, plata(f.gastado))) : h('p', { class: 'nota' }, 'Nada todavía.'),
        total('Subtotal', plata(fijos.reduce((a, f) => a + f.gastado, 0)))),
      bloque('Gastos variables', variables.length ? variables.map(x => [linea(ctx, x.cat.nombre, plata(x.total)),
        [...x.subs.values()].map(s => linea(ctx, s.cat.nombre, plata(s.total), 'fz-sub2')),
        x.subs.size && x.general ? linea(ctx, 'General', plata(x.general), 'fz-sub2') : null]) : h('p', { class: 'nota' }, 'Nada todavía.'),
        total('Subtotal', plata(variables.reduce((a, x) => a + x.total, 0)))),
      h('div', { class: 'fz-final' }, h('span', {}, 'Total gastos'), h('span', { class: 'num' }, plata(r.totalGastos))),
      h('p', { class: 'nota' }, 'Las compras en cuotas suman la cuota del resumen de este mes. No se cuentan transferencias, pagos de tarjeta ni préstamos.'),
    ]);
  }

  // ── Vistas de detalle ──

  const ultimosMeses = (n) => Array.from({ length: n }, (_, i) => sumarMeses(mesVista, i - n + 1));
  const metricas = (...items) => h('div', { class: 'fz-metricas' }, items.map(([t, v, clase = '', nota = null]) =>
    h('div', { class: 'fz-metrica fija' }, h('span', { class: 'nota' }, t), h('span', { class: `fz-valor num ${clase}` }, v), nota ? h('span', { class: 'nota' }, nota) : null)));
  const tarjeta = (titulo, ...contenido) => h('section', { class: 'fz-tarjeta-det' }, titulo ? h('div', { class: 'fz-det-cab' }, titulo) : null, contenido);
  const volver = () => h('a', { href: '#/finanzas', class: 'fz-volver' }, '← Panel');
  const sinDatos = (texto) => h('div', { class: 'vacio' }, h('p', {}, texto), h('a', { href: '#/finanzas/config', class: 'boton' }, ic('engranaje'), 'Configurar Finanzas'));

  let elegido = null;   // elemento elegido dentro de un detalle (cuenta, gasto fijo, categoría)

  const DETALLES = {
    cuentas() {
      const cuentas = [...d.cuentasActivas('cuenta'), ...d.cuentasActivas('reserva')];
      if (!cuentas.length) return [sinDatos('Todavía no hay cuentas.')];
      const actual = cuentas.find(c => c.id === elegido) || cuentas[0];
      const movs = d.movimientosTodos().filter(x => (x.tipo === 'inicial' ? x.cuentaId === actual.id : d.efecto(x, actual.id) !== 0)).slice(0, 12);
      const ajustes = d.movimientos.filter(x => x.ajuste && x.cuentaId === actual.id).slice(0, 8);
      const r = d.resumenMes(mesVista);
      const ajustesMes = d.movimientos.filter(x => x.ajuste && mesDe(x.fecha) === mesVista).reduce((a, x) => a + (x.tipo === 'gasto' ? -x.importe : x.importe), 0);
      const lista = listaCuentas(true, actual.id);
      return [
        metricas(['Total en cuentas', plata(r.enCuentas), '', 'Sin contar reservas'],
          ['Reservas', plata(d.cuentasActivas('reserva').reduce((a, c) => a + d.saldo(c.id), 0))],
          ['Ajustes del mes', conSigno(ajustesMes), ajustesMes < 0 ? 'neg' : 'pos', 'Gastos sin anotar']),
        h('div', { class: 'fz-det-grilla' },
          tarjeta(h('h2', {}, 'Todas las cuentas'),
            h('div', {
              class: 'fz-seleccionables', onclick: (e) => {
                if (e.target.closest('button')) return;
                const f = e.target.closest('[data-id]');
                if (f) { elegido = f.dataset.id; dibujar(); }
              },
            }, lista),
            h('p', { class: 'nota' }, 'Tocá una cuenta para ver su detalle. Se crean y editan en Configurar Finanzas.')),
          tarjeta(h('h2', {}, actual.nombre, ' ', h('span', { class: 'num' }, plata(d.saldo(actual.id)))),
            h('p', { class: 'nota' }, 'Saldo al final de cada mes'),
            barras(ctx, ultimosMeses(6).map(mes => [mesCorto(mes), d.saldo(actual.id, `${mes}-31`)])),
            h('h3', { class: 'fz-h3' }, 'Últimos movimientos'),
            movs.length ? movs.map(x => x.tipo === 'inicial' ? linea(ctx, `${fechaCorta(x.fecha)} · Saldo inicial`, plata(x.importe)) : linea(ctx, `${fechaCorta(x.fecha)} · ${x.tipo === 'transferencia' ? '⇄ ' + (x.cuentaId === actual.id ? 'a ' + d.destino(x) : 'desde ' + d.nombreCuenta(x.cuentaId)) : x.descripcion || d.nombreCategoria(x.categoriaId)}`,
              h('span', { class: x.tipo === 'transferencia' ? 'transf' : d.efecto(x, actual.id) < 0 ? 'neg' : 'pos' }, conSigno(d.efecto(x, actual.id))))) : h('p', { class: 'nota' }, 'Sin movimientos.'),
            h('h3', { class: 'fz-h3' }, 'Ajustes de saldo'),
            ajustes.length ? ajustes.map(x => linea(ctx, fechaCorta(x.fecha), h('span', { class: x.tipo === 'gasto' ? 'neg' : 'pos' }, conSigno(x.tipo === 'gasto' ? -x.importe : x.importe)))) : h('p', { class: 'nota' }, 'Sin ajustes.'))),
        tarjeta(h('h2', {}, 'Total en cuentas, mes a mes'),
          barras(ctx, ultimosMeses(6).map(mes => [mesCorto(mes), d.cuentasActivas('cuenta').reduce((a, c) => a + d.saldo(c.id, `${mes}-31`), 0)]))),
      ];
    },

    fijos() {
      const fijos = d.fijosDelMes(mesVista);
      if (!fijos.length) return [sinDatos('Todavía no hay gastos fijos.')];
      const actual = fijos.find(f => f.cat.id === elegido) || fijos[0];
      const pres = fijos.reduce((a, f) => a + f.presupuesto, 0), gast = fijos.reduce((a, f) => a + f.gastado, 0);
      const filaTabla = (f) => h('tr', { class: `${f === actual ? 'sel' : ''}${f.excedido ? ' fz-excedido' : ''}`, onclick: () => { elegido = f.cat.id; dibujar(); } },
        h('td', {}, h('span', { class: `fz-auto ${f.cat.automatico ? 'si' : 'no'}` }, f.cat.automatico ? '✓' : '✗'), f.cat.nombre),
        h('td', { class: 'nota' }, f.cat.dia ? `día ${f.cat.dia}` : '—'),
        h('td', { class: 'der num' }, plata(f.presupuesto)), h('td', { class: `der num${f.excedido ? ' neg' : ''}` }, plata(f.gastado)),
        h('td', { class: `der num ${f.excedido ? 'neg' : f.falta ? '' : 'pos'}` }, f.excedido ? `+ ${plata(f.excedido)}` : f.falta ? plata(f.falta) : 'Pagado'));
      const ocultosDet = leerPref('fz-fijos-detalle-ocultos', false);
      const pagadosDet = fijos.filter(estaPagado).length;
      const filas = porGrupoFijo(fijos).map(([titulo, lista]) => [
        h('tr', { class: 'fz-fila-grupo' }, h('td', {}, titulo), h('td', {}),
          h('td', { class: 'der num' }, plata(lista.reduce((a, f) => a + f.presupuesto, 0))),
          h('td', { class: 'der num' }, plata(lista.reduce((a, f) => a + f.gastado, 0))),
          h('td', { class: 'der num' }, plata(lista.reduce((a, f) => a + f.falta, 0)))),
        (ocultosDet ? lista.filter(f => !estaPagado(f)) : lista).map(filaTabla)]);
      return [
        metricas(['Presupuesto del mes', plata(pres)], ['Gastado', plata(gast), '', pres ? `${Math.round(gast / pres * 100)} % del presupuesto` : null],
          ['Falta pagar', plata(fijos.reduce((a, f) => a + f.falta, 0)), 'neg', 'Se resta del Disponible']),
        tarjeta(h('div', { class: 'fz-cab-flex' }, h('h2', {}, nombreMes(mesVista)),
            pagadosDet ? h('button', { type: 'button', class: 'fz-link', onclick: () => { guardarPref('fz-fijos-detalle-ocultos', !ocultosDet); dibujar(); } },
              ocultosDet ? `Mostrar pagados (${pagadosDet})` : 'Ocultar pagados') : null),
          h('div', { class: 'fz-tabla-caja' }, h('table', { class: 'fz-tabla' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Gasto'), h('th', {}, 'Vence'), h('th', { class: 'der' }, 'Presupuesto'), h('th', { class: 'der' }, 'Gastado'), h('th', { class: 'der' }, 'Falta'))),
            h('tbody', {}, filas))),
          h('p', { class: 'nota' }, '✓ se paga automático · ✗ hay que pagarlo a mano. Tocá una fila para ver su historial.')),
        h('div', { class: 'fz-det-grilla' },
          tarjeta(h('h2', {}, actual.cat.nombre),
            h('p', { class: 'nota' }, 'Gastado por mes'),
            barras(ctx, ultimosMeses(6).map(mes => [mesCorto(mes), d.fijosDelMes(mes).find(f => f.cat.id === actual.cat.id)?.gastado || 0])),
            h('button', { type: 'button', class: 'boton', onclick: () => abrirPresupuesto(ctx, m, d, actual.cat, mesVista) }, 'Ajustar presupuesto')),
          tarjeta(h('h2', {}, 'Historial del presupuesto'),
            [...(actual.cat.presupuestos || [])].sort((a, b) => b.desde.localeCompare(a.desde)).map(p => linea(ctx, `Desde ${nombreMes(p.desde).toLowerCase()}`, plata(p.monto))),
            (actual.cat.presupuestos || []).length ? null : h('p', { class: 'nota' }, 'Sin presupuesto cargado.'),
            h('p', { class: 'nota' }, 'Cada mes usa el presupuesto que tenía en ese momento.'))),
      ];
    },

    credito() {
      if (!d.creditosActivos().length) return [sinDatos('Todavía no hay tarjetas de crédito.')];
      const plan = d.planCredito();
      const filas = plan.meses.map(x => h('tr', {},
        h('td', {}, nombreMes(x.mes)), h('td', { class: 'der num' }, plata(x.total)), h('td', { class: 'der num' }, plata(x.cubierto)),
        h('td', { class: `der num ${x.falta ? 'neg' : ''}` }, x.falta ? plata(x.falta) : '—'),
        h('td', {}, h('span', { class: `fz-estado ${x.falta === 0 ? 'ok' : x.cubierto > 0 ? 'parcial' : 'falta'}` }, x.falta === 0 ? 'Pagado' : x.cubierto > 0 ? 'Parcial' : 'Falta'))));
      return [
        metricas(
          ['Fondo para crédito', plan.fondo ? plata(plan.saldoFondo) : 'Sin elegir', '', plan.fondo ? plan.fondo.nombre : 'Elegilo en Configurar Finanzas'],
          ['Total para pagar todo', plata(plan.totalTodo), '', plan.faltaTodo ? `Faltan ${plata(plan.faltaTodo)} en el fondo` : plan.sobra > 0 ? `Sobran ${plata(plan.sobra)} en el fondo` : 'El fondo cubre todo'],
          ['Pagado hasta', plan.pagadoHasta ? nombreMes(plan.pagadoHasta) : '—', plan.pagadoHasta ? 'pos' : ''],
          [plan.siguiente ? `Para cubrir ${nombreMes(plan.siguiente.mes, false).toLowerCase()} poné` : 'Para cubrir lo que viene', plata(plan.siguiente?.falta || 0), plan.siguiente ? 'neg' : '']),
        (() => { const rm = d.resumenMes(mesVista); const t = transferirFondo(rm); const b = bloqueCreditoMes(rm.credito); return t || b ? tarjeta(h('h2', {}, `Pago de ${nombreMes(mesVista, false).toLowerCase()}`), t, b) : null; })(),
        h('div', { class: 'fz-det-grilla' },
          tarjeta(h('h2', {}, 'Plan de pago por mes'),
            plan.meses.length ? h('div', { class: 'fz-tabla-caja' }, h('table', { class: 'fz-tabla' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Vence en'), h('th', { class: 'der' }, 'Total'), h('th', { class: 'der' }, 'Cubre el fondo'), h('th', { class: 'der' }, 'Falta poner'), h('th', {}, 'Estado'))),
              h('tbody', {}, filas))) : h('p', { class: 'nota' }, 'No hay nada pendiente de pagar.'),
            h('p', { class: 'nota' }, 'El fondo se aplica primero al vencimiento más cercano.')),
          tarjeta(h('h2', {}, 'Comprometido por mes'),
            plan.meses.length ? barras(ctx, plan.meses.slice(0, 8).map(x => [mesCorto(x.mes), x.total]), { resaltarUltima: false, verdes: plan.meses.slice(0, 8).map(x => x.falta === 0) }) : h('p', { class: 'nota' }, 'Nada comprometido.'),
            h('p', { class: 'nota' }, 'En verde, los meses que el fondo ya cubre.'))),
        h('div', { class: 'fz-det-grilla' }, d.creditosActivos().map(c => {
          const r = resumenActual(c);
          const e = r ? estadoResumen(c, r) : null;
          const cab = h('div', { class: 'fz-cab-flex' },
            h('h2', {}, `${d.nombreCredito(c)}`, h('span', { class: 'nota' }, ` · resumen de ${nombreMes(mesVista, false).toLowerCase()}`)),
            h('button', { type: 'button', class: 'boton fz-ctrl-abrir', onclick: () => abrirControlResumen(ctx, m, d, c, r?.mes || d.mesClaveResumen(c, mesVista)) }, 'Controlar resumen'));
          return tarjeta(cab,
            r ? [h('p', { class: 'nota' }, `Cierre ${fechaLarga(r.cierre)} · vence ${fechaLarga(r.vencimiento)}${r.sugeridas ? ' (sugeridas)' : ''}`),
              lineaEstado(e),
              r.items.map(q => linea(ctx, h('span', {}, q.mov.descripcion || d.nombreCategoria(q.mov.categoriaId),
                q.total > 1 ? h('span', { class: 'nota' }, ` cuota ${q.numero}/${q.total}${q.total - q.numero ? ` · quedan ${q.total - q.numero} por ${plata(q.importe * (q.total - q.numero))}` : ''}`) : null), plata(q.importe))),
              linea(ctx, h('b', {}, 'Total del resumen'), h('b', {}, plata(r.total)), 'fz-total'),
              r.pagado ? linea(ctx, 'Pagado', `− ${plata(r.pagado)}`) : null,
              e.dejado ? linea(ctx, `Pasado a ${e.sig}`, `− ${plata(e.dejado)}`) : null,
              h('button', { type: 'button', class: 'tr-link fz-link', onclick: () => abrirFechasResumen(ctx, m, d, c, r.mes) }, 'Corregir fechas de este resumen')]
              : sinResumen());
        })),
      ];
    },

    variables() {
      const v = d.variablesDelMes(mesVista);
      const promedio = ultimosMeses(4).slice(0, 3).map(mes => d.variablesDelMes(mes).reduce((a, x) => a + x.total, 0));
      const prom = promedio.reduce((a, x) => a + x, 0) / 3;
      const totalMes = v.reduce((a, x) => a + x.total, 0);
      const actual = v.find(x => x.cat.id === elegido) || v[0];
      const promCat = (id) => ultimosMeses(4).slice(0, 3).reduce((a, mes) => a + (d.variablesDelMes(mes).find(x => x.cat.id === id)?.total || 0), 0) / 3;
      return [
        metricas(['Total del mes', plata(totalMes)], ['Promedio de los últimos 3 meses', plata(prom), '', totalMes > prom ? `Este mes vas ${plata(totalMes - prom)} por encima` : `Este mes vas ${plata(prom - totalMes)} por debajo`]),
        v.length ? h('div', { class: 'fz-det-grilla' },
          tarjeta(h('h2', {}, 'Por categoría'), v.map(x => h('button', { type: 'button', class: `fz-elegible${x === actual ? ' sel' : ''}`, onclick: () => { elegido = x.cat.id; dibujar(); } },
            linea(ctx, x.cat.nombre, h('b', {}, plata(x.total))),
            [...x.subs.values()].map(s => linea(ctx, s.cat.nombre, plata(s.total), 'fz-sub2')),
            x.subs.size && x.general ? linea(ctx, 'General', plata(x.general), 'fz-sub2') : null,
            h('span', { class: 'nota' }, `Promedio ${plata(promCat(x.cat.id))}`)))),
          tarjeta(h('h2', {}, actual.cat.nombre, ' ', h('span', { class: 'num' }, plata(actual.total))),
            barras(ctx, ultimosMeses(6).map(mes => [mesCorto(mes), d.variablesDelMes(mes).find(x => x.cat.id === actual.cat.id)?.total || 0])),
            h('h3', { class: 'fz-h3' }, 'Movimientos del mes'),
            actual.gastos.map(g => linea(ctx, `${fechaCorta(g.mov.fecha)} · ${d.origen(g.mov)}${g.mov.descripcion ? ' · ' + g.mov.descripcion : ''}${g.cuota && g.cuota.total > 1 ? ` · cuota ${g.cuota.numero}/${g.cuota.total}` : ''}${g.cuota && d.mesNombreResumen(d.credito(g.cuota.creditoId), g.cuota.mes) !== mesVista ? ` · va en el resumen de ${nombreMes(d.mesNombreResumen(d.credito(g.cuota.creditoId), g.cuota.mes), false).toLowerCase()}` : ''}`, h('span', { class: 'neg' }, `− ${plata(g.importe)}`)))))
          : h('p', { class: 'nota' }, 'Sin gastos variables este mes.'),
      ];
    },

    inversiones() {
      const inv = d.cuentasActivas('inversion');
      if (!inv.length) return [sinDatos('Todavía no hay inversiones.')];
      const datos = inv.map(c => ({ c, x: d.inversionDelMes(c, mesVista) }));
      return [
        metricas(['Total invertido', plata(datos.reduce((a, y) => a + y.x.actual, 0))], ['Aportes del mes', plata(datos.reduce((a, y) => a + y.x.aportes, 0))],
          ['Rendimiento del mes', conSigno(datos.reduce((a, y) => a + y.x.rendimiento, 0)), 'pos']),
        h('div', { class: 'fz-det-grilla' }, datos.map(({ c, x }) => tarjeta(h('h2', {}, c.nombre, ' ', h('span', { class: 'num' }, plata(x.actual))),
          linea(ctx, 'Saldo al inicio del mes', plata(x.inicio)), linea(ctx, 'Aportes', `+ ${plata(x.aportes)}`), linea(ctx, 'Retiros', x.retiros ? `− ${plata(x.retiros)}` : plata(0)),
          linea(ctx, 'Rendimiento', h('span', { class: x.rendimiento < 0 ? 'neg' : x.rendimiento > 0 ? 'pos' : '' }, x.rendimiento ? conSigno(x.rendimiento) : plata(0))),
          h('div', { class: 'botonera' },
            h('button', { type: 'button', class: 'boton chico', onclick: () => abrirActualizarInversion(ctx, m, d, c) }, 'Actualizar saldo'),
            h('button', { type: 'button', class: 'boton chico', onclick: () => abrirMovimiento(ctx, m, d, 'transferencia', null, { destinoId: c.id }) }, 'Aportar o retirar')),
          barras(ctx, ultimosMeses(6).map(mes => [mesCorto(mes), d.saldo(c.id, `${mes}-31`)]))))),
      ];
    },

    prestamos() {
      const activos = d.prestamos.filter(p => !p.archivado);
      const lado = (sentido) => {
        const lista = activos.filter(p => p.sentido === sentido);
        return tarjeta(h('div', { class: 'fz-cab-flex' }, h('h2', {}, sentido === 'me-deben' ? 'Me deben' : 'Debo'),
          h('button', { type: 'button', class: 'boton chico', onclick: () => abrirPrestamo(ctx, m, d) }, '+ Préstamo')),
          lista.length ? lista.map(p => {
            const e = d.estadoPrestamo(p);
            const pct = p.monto ? Math.round(e.pagado / p.monto * 100) : 0;
            return h('div', { class: 'fz-fila-bloque' },
              linea(ctx, h('b', {}, p.persona), h('b', { class: sentido === 'debo' ? 'neg' : '' }, e.falta ? `falta ${plata(e.falta)}` : 'Saldado')),
              h('p', { class: 'nota' }, `${sentido === 'me-deben' ? 'Le prestaste' : 'Te prestaron'} ${plata(p.monto)} el ${fechaCorta(p.fecha)} ${sentido === 'me-deben' ? 'desde' : 'en'} ${d.nombreCuenta(p.cuentaId)}${p.notas ? ' · ' + p.notas : ''}`),
              h('div', { class: 'fz-barra lleno' }, h('div', { style: `width:${pct}%` })),
              e.pagos.map(x => linea(ctx, `${fechaCorta(x.fecha)} · ${x.sentido === 'entra' ? 'entró a' : 'salió de'} ${d.nombreCuenta(x.cuentaId)}`, h('span', { class: x.sentido === 'entra' ? 'pos' : 'neg' }, `${x.sentido === 'entra' ? '+' : '−'} ${plata(x.importe)}`), 'fz-sub2')),
              h('div', { class: 'botonera' },
                e.falta ? h('button', { type: 'button', class: 'boton chico', onclick: () => abrirPagoPrestamo(ctx, m, d, p) }, sentido === 'me-deben' ? 'Registrar cobro' : 'Registrar pago') : null,
                !e.falta ? h('button', { type: 'button', class: 'boton chico', onclick: () => m.actualizar('prestamos', p.id, { archivado: true }) }, 'Archivar') : null));
          }) : h('p', { class: 'nota' }, 'Nada por acá.'));
      };
      const meDeben = activos.filter(p => p.sentido === 'me-deben').reduce((a, p) => a + d.estadoPrestamo(p).falta, 0);
      const debo = activos.filter(p => p.sentido === 'debo').reduce((a, p) => a + d.estadoPrestamo(p).falta, 0);
      return [
        metricas(['Me deben', plata(meDeben), 'pos'], ['Debo', plata(debo), 'neg']),
        h('div', { class: 'fz-det-grilla' }, lado('me-deben'), lado('debo')),
        h('p', { class: 'nota' }, 'Los préstamos mueven plata entre tus cuentas, pero no cuentan como gasto ni como ingreso del mes.'),
      ];
    },
  };

  function vistaDetalle() {
    const def = CUADROS[clave];
    if (!def) return [volver(), h('p', {}, 'Esta vista no existe.')];
    return [volver(), h('h2', { class: 'fz-det-titulo' }, def.titulo), ...DETALLES[clave]()];
  }

  // ── Dibujo ──

  function dibujar() {
    dibujarCabecera();
    cuerpo.onpointermove = cuerpo.onpointerdown = cuerpo.onpointerleave = null;
    cuerpo.dataset.vista = vista;
    entrada();
    if (vista === 'movimientos') return vistaMovimientos(cuerpo, ctx, m, d, { mes: mesVista, alCambiarMes: (mes) => { mesVista = mes; dibujar(); avisarColumna(); } });
    if (vista === 'config') return vistaConfig(cuerpo, ctx, m, d);
    if (vista === 'analisis') { vistaAnalisis(cuerpo, ctx, m, d, { mes: mesVista }); return ajustarAlto(); }
    cuerpo.classList.toggle('fz-det-pc', esPC() && vista === 'detalle');
    cuerpo.dataset.det = vista === 'detalle' ? clave : '';
    poner(cuerpo, vista === 'detalle' ? vistaDetalle() : vistaPanel());
    ajustarAlto();
  }

  // Como en Tareas: al entrar a una vista los cuadros aparecen uno detrás de otro
  // y las barras crecen. Solo al llegar, no cada vez que cambian los datos.
  let primera = true;
  function entrada() {
    if (!primera) return;
    primera = false;
    cuerpo.classList.add('entra');
    setTimeout(() => cuerpo.classList.remove('entra'), 900);
  }

  // En la PC el panel y cada detalle se ven enteros en la ventana, sin barra:
  // si el contenido no entra, se achica un poco todo (nunca menos del 60 %).
  function ajustarAlto() {
    cuerpo.style.zoom = '';
    if (!esPC() || !['panel', 'detalle', 'analisis'].includes(vista)) return;
    const arriba = cuerpo.getBoundingClientRect().top + window.scrollY;
    const lugar = window.innerHeight - arriba - 12;
    const alto = cuerpo.scrollHeight;
    if (alto > lugar + 1) cuerpo.style.zoom = String(Math.max(0.6, Math.floor(lugar / alto * 1000) / 1000));
  }

  let espera = null;
  const quitar = ctx.alCambiarDatos(() => {
    clearTimeout(espera);
    espera = setTimeout(async () => { d = await m.cargar(); dibujar(); }, 60);
  });

  // Si cambia el ancho y entran más o menos columnas, se vuelve a armar el panel.
  const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (vista !== 'panel' || arrastrando) return;
    if (nDibujado !== null && columnasVisibles() !== nDibujado) dibujar();
  }) : null;
  observador?.observe(cuerpo);

  // Si cambia de celular a PC (o al revés), cambia la cabecera y el Disponible.
  let eraPC = esPC();
  const alRedimensionar = () => { if (esPC() !== eraPC) { eraPC = esPC(); dibujar(); } else ajustarAlto(); };
  addEventListener('resize', alRedimensionar);
  redibujarPantalla = dibujar;
  dibujar();
  return () => { quitar(); clearTimeout(espera); observador?.disconnect(); removeEventListener('resize', alRedimensionar); if (redibujarPantalla === dibujar) redibujarPantalla = null; };
}

// Para el bloque de Inicio.
export async function resumenParaInicio(ctx) {
  const d = await crearModelo(ctx).cargar();
  return { d, r: d.resumenMes(mesActual()) };
}
