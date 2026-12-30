// ─────────────────────────────────────────────────────────────
// Módulo Finanzas.
//
// Ofrece al resto de la app:
//   - Inicio: bloque "Disponible" y botón "Gasto"
//   - Recordatorios de pago en Tareas (área Sistemas)
//   - Resumen para el widget (a futuro)
// ─────────────────────────────────────────────────────────────

import { crearModelo, plata, mesActual, nombreMes } from './modelo.js';

const sumarMes = (mes) => { const [a, m] = mes.split('-').map(Number); const f = new Date(a, m, 1); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`; };
import { pantallaFinanzas, mesFinanzas, moverMesFinanzas, limitesDe } from './vistas.js';
import { abrirMovimiento } from './formularios.js';
import { cargarEstilos, ic } from './comun.js';
import { panelMes } from './inicio.js';
import { vistaConfig, SECCIONES_CONFIG } from './config.js';
import { sincronizarRecordatorios, estadoRecordatorio, pagarRecordatorio } from './recordatorios.js';

// Formulario de movimiento nuevo con pestañas arriba para cambiar el tipo
// (se lleva el importe escrito). Devuelve true si se guardó algo.
async function conPestanas(ctx, tipo) {
  cargarEstilos();
  const m = crearModelo(ctx);
  let siguiente = tipo, importe = '';
  while (siguiente) {
    const actual = siguiente;
    siguiente = null;
    const alCambiarTipo = (t, imp) => { siguiente = t; importe = imp; };
    if (await abrirMovimiento(ctx, m, await m.cargar(), actual, null, { importe, alCambiarTipo })) return true;
  }
  return false;
}

// De quién es un gasto: Matías ('vos') o su pareja. Desde 0.65 no hay "familia": los viejos y los sin dato cuentan como de Matías.
const quien = (x) => (x.de === 'pareja' ? 'pareja' : 'vos');

export default {
  id: 'finanzas',
  nombre: 'Finanzas',

  pantalla: pantallaFinanzas,

  // Configuración › Finanzas: cuentas, crédito, categorías, inversiones y orden del panel.
  seccionesConfiguracion: SECCIONES_CONFIG,
  async configuracion(contenedor, ctx, seccion) {
    cargarEstilos();
    const m = crearModelo(ctx);
    const pintar = async () => {
      // Si estás escribiendo en un campo, se espera (no se pierde lo que tipeás).
      if (contenedor.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
      vistaConfig(contenedor, ctx, m, await m.cargar(), seccion);
    };
    await pintar();
    let espera = null;
    const quitar = ctx.alCambiarDatos(() => { clearTimeout(espera); espera = setTimeout(pintar, 80); });
    return () => { quitar(); clearTimeout(espera); };
  },
  pestañasCel: true,   // en el celular: pestañas, mes y botones van en la barra de arriba y el botón +

  // Columna de la PC: Gasto / Ingreso / Transferencia, el mes, las vistas y cada panel.
  async columna(ctx) {
    const m = crearModelo(ctx);
    const d = await m.cargar();
    const mes = mesFinanzas();
    const lim = limitesDe(d);
    const ruta = location.hash.replace(/^#\/finanzas\/?/, '').split('/');
    const vista = ruta[0] || 'panel', clave = ruta[1] || '';
    // modo 'ambos': en el celular la pestaña va con ícono y nombre (en la PC siempre).
    const pest = (id, nombre, icono, href, activa) => ({ id, nombre, icono: ic(icono), href, activa, modo: 'ambos' });
    const abrir = (tipo) => () => conPestanas(ctx, tipo);
    const PANELES = [['cuentas', 'Cuentas', 'banco'], ['fijos', 'Gastos fijos', 'calendario'], ['variables', 'Gastos variables', 'bolsa'],
      ['credito', 'Crédito', 'tarjeta'], ['inversiones', 'Inversiones', 'subida'], ['prestamos', 'Préstamos', 'persona']];
    return {
      contexto: `Disponible ${plata(d.resumenMes(mes).disponible)}`,
      sinFiltros: true,
      botones: [{ texto: 'Egreso', signo: '−', icono: 'menos', alTocar: abrir('gasto') }, { texto: 'Ingreso', signo: '+', icono: 'mas', alTocar: abrir('ingreso') },
        { texto: 'Transferencia', icono: ic('transferir'), corto: 'Transf.', alTocar: abrir('transferencia') }],
      mes: { texto: nombreMes(mes), otro: mes !== mesActual(), puedeAntes: mes > lim.min, puedeDespues: mes < lim.max,
        mover: async (n) => moverMesFinanzas(n, await m.cargar()) },
      grupos: [
        { titulo: 'Vistas', pestañas: [
          pest('panel', 'Panel', 'grilla', '#/finanzas', vista === 'panel'),
          pest('movimientos', 'Movimientos', 'tabla', '#/finanzas/movimientos', vista === 'movimientos'),
          pest('analisis', 'Análisis', 'grafico', '#/finanzas/analisis', vista === 'analisis')] },
        // En el celular solo van las tres vistas: cada panel se abre tocándolo en el Panel.
        { titulo: 'Paneles', enCel: false, pestañas: PANELES.map(([k, n, i]) => pest(k, n, i, `#/finanzas/detalle/${k}`, vista === 'detalle' && clave === k)) },
      ],
    };
  },

  // Al abrir la app y cada vez que cambian los datos de Finanzas,
  // se ponen al día las tareas de recordatorio.
  alIniciar(ctx) {
    let espera = null;
    ctx.alCambiarDatos(() => { clearTimeout(espera); espera = setTimeout(() => sincronizarRecordatorios(ctx), 1200); });
    setTimeout(() => sincronizarRecordatorios(ctx), 800);
    // Una vez por hora (por si cambia el mes con la app abierta).
    setInterval(() => sincronizarRecordatorios(ctx), 3_600_000);
  },

  // Búsqueda general: movimientos (descripción, categoría, cuenta o importe).
  async buscar(texto, ctx, { coincide }) {
    const m = crearModelo(ctx);
    const d = await m.cargar();
    const MS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const fechaTxt = (iso) => { const [a, mm, dd] = iso.split('-').map(Number); return `${dd} ${MS[mm - 1]}${a !== new Date().getFullYear() ? ` ${a}` : ''}`; };
    const TIPO = { gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Transferencia', rendimiento: 'Rendimiento', prestamo: 'Préstamo' };
    const soloNumero = /^[\d.,\s$]+$/.test(texto.trim()) ? Number(texto.replace(/[^\d,]/g, '').replace(',', '.')) : null;
    return d.movimientos.filter(x => {
      const cat = x.categoriaId ? d.nombreCategoria(x.categoriaId) : '';
      const cuenta = x.cuentaId ? d.nombreCuenta(x.cuentaId) : x.creditoId ? d.nombreCredito(d.credito(x.creditoId)) : '';
      if (soloNumero) return Math.round(Number(x.importe)) === Math.round(soloNumero);
      return coincide(x.descripcion, cat, cuenta);
    }).slice(0, 60).map(x => {
      const cat = x.categoriaId ? d.nombreCategoria(x.categoriaId) : '';
      const cuenta = x.cuentaId ? d.nombreCuenta(x.cuentaId) : x.creditoId ? d.nombreCredito(d.credito(x.creditoId)) : '';
      return {
        grupo: 'Finanzas', icono: 'finanzas', titulo: x.descripcion || cat || TIPO[x.tipo] || 'Movimiento',
        sub: [TIPO[x.tipo], cat && x.descripcion ? cat : '', cuenta, fechaTxt(x.fecha)].filter(Boolean).join(' · '),
        der: `${x.tipo === 'ingreso' ? '+ ' : ''}${plata(x.importe)}`, fecha: new Date(x.fecha).getTime(),
        abrir: async () => { cargarEstilos(); const dd = await m.cargar(); const mov = dd.movimientos.find(y => y.id === x.id); if (mov) abrirMovimiento(ctx, m, dd, mov.tipo, mov); },
      };
    });
  },

  // Inicio: "Tu mes y patrimonio" (desde 0.52; el tiempo por área se lo pide a Tareas).
  panelesPC: (ctx) => [panelMes(ctx)],

  acciones: {
    // Para Familia y la revisión del viernes (0.51): cuánto gastó cada uno entre dos fechas
    // (gastos por la fecha de compra, el total aunque sea en cuotas). Sin "de" = tuyo.
    async 'gastos-por-persona'({ desde, hasta } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const r = { vos: 0, pareja: 0 };
      for (const x of d.movimientos) {
        if (x.tipo !== 'gasto' || x.ajuste || x.fecha < desde || x.fecha > hasta) continue;
        const k = quien(x);
        r[k] += Number(x.importe) || 0;
      }
      return r;
    },
    // finanzas-datos-objetivo (0.63, para los Objetivos de Tareas): sin id → los datos que ofrece; con { id } → su valor hoy.
    async 'finanzas-datos-objetivo'({ id } = {}, ctx) {
      const lista = [{ id: 'patrimonio', nombre: 'Patrimonio', unidad: '$' }, { id: 'ahorro-mes', nombre: 'Ahorro del mes (ingresos − gastos)', unidad: '$' }, { id: 'gasto-mes', nombre: 'Gasto del mes', unidad: '$' }];
      if (!id) return lista;
      if (id === 'patrimonio') return (await ctx.pedir('resumen-patrimonio', { meses: 0 })).total;
      const d = await crearModelo(ctx).cargar();
      const mes = new Date().toISOString().slice(0, 7);
      const suma = (tipo) => d.movimientos.filter(x => x.tipo === tipo && !x.ajuste && String(x.fecha).startsWith(mes)).reduce((t, x) => t + (Number(x.importe) || 0), 0);
      if (id === 'gasto-mes') return Math.round(suma('gasto'));
      if (id === 'ahorro-mes') return Math.round(suma('ingreso') - suma('gasto'));
      return null;
    },
    // gastos-lista { desde, hasta, de: ['vos','pareja'] } → los gastos de esas personas (Familia › Gastos, 0.59).
    async 'gastos-lista'({ desde, hasta, de = ['pareja'] } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const cat = (id) => (d.categorias || []).find(c => c.id === id)?.nombre || '';
      return d.movimientos.filter(x => x.tipo === 'gasto' && !x.ajuste && x.fecha >= desde && x.fecha <= hasta && de.includes(quien(x)))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .map(x => ({ fecha: x.fecha, descripcion: x.descripcion || '', categoria: cat(x.categoriaId), importe: Number(x.importe) || 0, de: quien(x) }));
    },
    // Para el Resumen: gastado, ingresado y gastos por categoría (con su presupuesto) en cada período.
    async 'resumen-finanzas'({ periodos = [] } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const diasMes = (mes) => { const [a, mm] = mes.split('-').map(Number); return new Date(a, mm, 0).getDate(); };
      return periodos.map(({ desde, hasta }) => {
        const porCat = new Map();
        let gastado = 0, ingresado = 0;
        const fin = hasta.slice(0, 7);
        for (let mes = desde.slice(0, 7); mes <= fin; mes = sumarMes(mes)) {
          const primero = `${mes}-01`;
          for (const g of d.gastosDelMes(mes)) {
            // La 1ª cuota cuenta el día de la compra; las siguientes, el día 1 de su mes.
            if (g.cuota?.numero > 1 ? !(primero >= desde && primero <= hasta) : (g.mov.fecha < desde || g.mov.fecha > hasta)) continue;
            const imp = Number(g.importe) || 0;
            gastado += imp;
            const cat = d.categoriaPrincipal(g.categoriaId);
            const k = cat?.id || '-';
            if (!porCat.has(k)) porCat.set(k, { nombre: cat?.nombre || 'Sin categoría', monto: 0, cat });
            porCat.get(k).monto += imp;
          }
          for (const x of d.ingresosDelMes(mes)) if (x.fecha >= desde && x.fecha <= hasta) ingresado += Number(x.importe) || 0;
        }
        // Presupuesto de cada categoría, proporcional a los días del período.
        const presupuestoDe = (cat) => {
          if (!cat || cat.id === undefined) return 0;
          let total = 0;
          for (let f = new Date(desde + 'T00:00'); ; f.setDate(f.getDate() + 1)) {
            const iso = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
            if (iso > hasta) break;
            const mes = iso.slice(0, 7);
            total += (d.presupuesto(cat, mes) || 0) / diasMes(mes);
          }
          return Math.round(total);
        };
        const categorias = [...porCat.values()].map(x => ({ nombre: x.nombre, monto: Math.round(x.monto), presupuesto: x.cat?.presupuestos ? presupuestoDe(x.cat) : 0 }))
          .sort((a, b) => b.monto - a.monto);
        return { gastado: Math.round(gastado), ingresado: Math.round(ingresado), categorias };
      });
    },
    // Para el Inicio de la PC: patrimonio de hoy y el de fin de cada uno de los últimos meses.
    // Suma todas las cuentas (también inversiones y el fondo) y resta lo que se debe de tarjeta.
    async 'resumen-patrimonio'({ meses = 12 } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      const cuentas = d.cuentasActivas();
      const pagos = d.movimientos.filter(m => m.tipo === 'transferencia' && m.destinoCreditoId);
      const al = (fecha) => {
        const activos = cuentas.reduce((s, c) => s + d.saldo(c.id, fecha), 0);
        // Deuda de tarjeta a esa fecha: cuotas de compras hechas hasta ese día, menos lo pagado hasta ese día.
        const tope = fecha || '9999-12-31';
        const compras = d.cuotas().filter(q => !q.yaPagada && q.mov.fecha <= tope).reduce((s, q) => s + q.importe, 0);
        const pagado = pagos.filter(m => m.fecha <= tope).reduce((s, m) => s + m.importe, 0);
        return Math.round(activos - Math.max(0, compras - pagado));
      };
      const actual = mesActual();
      const historia = [];
      for (let i = meses; i >= 1; i--) {
        const [a, mm] = actual.split('-').map(Number);
        const f = new Date(a, mm - 1 - i + 1, 0);   // último día del mes que corresponde
        const fin = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
        historia.push({ mes: fin.slice(0, 7), total: al(fin) });
      }
      return { total: al(null), historia };
    },
    // ¿Está pagado lo que recuerda esta tarea?
    'recordatorio-estado': (datos, ctx) => estadoRecordatorio(ctx, datos),
    // Abre el formulario de pago con todo completo.
    'recordatorio-pagar': (datos, ctx) => pagarRecordatorio(ctx, datos),
    // Abre el formulario de gasto con el importe ya puesto (lo usa la Bitácora al ordenar una factura).
    async 'nuevo-gasto'({ importe = '', descripcion = '', fecha = '' } = {}, ctx) {
      cargarEstilos();
      const m = crearModelo(ctx);
      return !!(await abrirMovimiento(ctx, m, await m.cargar(), 'gasto', null, { importe, descripcion, ...(fecha ? { fecha } : {}) }));
    },

    // nuevo-movimiento { tipo: gasto|ingreso|transferencia, importe, descripcion, fecha } → abre ese formulario ya completo
    // (lo usa la captura rápida, que separa gastos, cobros y transferencias). Devuelve true si se guardó.
    async 'nuevo-movimiento'({ tipo = 'gasto', importe = '', descripcion = '', fecha = '' } = {}, ctx) {
      cargarEstilos();
      if (!['gasto', 'ingreso', 'transferencia'].includes(tipo)) tipo = 'gasto';
      const m = crearModelo(ctx);
      return !!(await abrirMovimiento(ctx, m, await m.cargar(), tipo, null, { importe, descripcion, ...(fecha ? { fecha } : {}) }));
    },

    // crear-movimiento-directo { tipo: gasto|ingreso, importe, descripcion, fecha, cuentaId, categoria (nombre), de } → lo guarda
    // sin formulario (gastos desde notificaciones, "Directo a Finanzas"). Devuelve el id, o null si la cuenta o la categoría no existen.
    async 'crear-movimiento-directo'({ tipo = 'gasto', importe = 0, descripcion = '', fecha = '', cuentaId = '', categoria = '', de = 'vos' } = {}, ctx) {
      if (!['gasto', 'ingreso'].includes(tipo) || !(Number(importe) > 0)) return null;
      const m = crearModelo(ctx), d = await m.cargar();
      if (!d.cuenta(cuentaId)) return null;
      const tipos = tipo === 'ingreso' ? ['ingreso'] : ['fijo', 'variable'];
      const q = String(categoria).trim().toLowerCase();
      const cat = q && d.categorias.find(c => !c.archivada && tipos.includes(c.tipo) && d.nombreCategoria(c.id).toLowerCase() === q);
      if (!cat) return null;
      const t = new Date(), hoyIso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
      return m.col.movimientos.crear({ tipo, fecha: fecha || hoyIso, importe: Number(importe), descripcion: String(descripcion).trim(), cuentaId, creditoId: '', categoriaId: cat.id,
        ...(tipo === 'gasto' ? { de: de === 'pareja' ? 'pareja' : 'vos', cuotas: 1 } : { sinDescontar: false }), origen: 'notificacion' });
    },

    // Botón Finanzas de la app de Android: abre en gasto y deja cambiar el tipo.
    // Devuelve true si se guardó algo.
    'movimiento-rapido': ({ tipo = 'gasto' } = {}, ctx) => conPestanas(ctx, tipo),

    // Para las metas de Hábitos: cuentas y categorías que se pueden elegir.
    async 'metas-cuentas'(_, ctx) {
      const d = await crearModelo(ctx).cargar();
      const cats = d.categorias.filter(c => !c.archivada).map(c => ({ id: c.id, nombre: d.nombreCategoria(c.id), tipo: c.tipo }));
      return { cuentas: d.cuentas.filter(c => !c.archivada).map(c => ({ id: c.id, nombre: c.nombre })), categorias: cats };
    },
    // Un número para una meta: saldo de una cuenta, o lo gastado / ingresado
    // en una categoría (y sus subcategorías) entre desde y hasta.
    async 'metas-valor'({ medida = 'saldo', id = '', desde = '0000-01-01', hasta = '9999-12-31' } = {}, ctx) {
      const d = await crearModelo(ctx).cargar();
      if (medida === 'saldo') { if (!d.cuenta(id)) throw new Error('la cuenta ya no existe'); return d.saldo(id); }
      const esDe = (catId) => catId === id || d.categoria(catId)?.padreId === id;
      const hoy = mesActual();
      const fin = (hasta.slice(0, 7) < hoy ? hasta.slice(0, 7) : hoy);
      let total = 0;
      for (let mes = desde.slice(0, 7); mes <= fin; mes = sumarMes(mes)) {
        if (medida === 'gastado') {
          for (const g of d.gastosDelMes(mes)) {
            if (!esDe(g.categoriaId)) continue;
            if (!(g.cuota?.numero > 1) && (g.mov.fecha < desde || g.mov.fecha > hasta)) continue;
            total += Number(g.importe) || 0;
          }
        } else {
          for (const m of d.ingresosDelMes(mes)) if (esDe(m.categoriaId) && m.fecha >= desde && m.fecha <= hasta) total += Number(m.importe) || 0;
        }
      }
      return total;
    },
  },

  botonesInicio(ctx) {
    // Con las pestañas Gasto / Ingreso / Transferencia arriba, para cambiar sin salir.
    const abrir = (tipo) => () => conPestanas(ctx, tipo);
    return [
      { id: 'gasto', texto: 'Gasto', icono: 'mas', alTocar: abrir('gasto') },
      { id: 'ingreso', texto: 'Ingreso', icono: 'mas', alTocar: abrir('ingreso'), defecto: false },
    ];
  },

};
