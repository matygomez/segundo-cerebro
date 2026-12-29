// ─────────────────────────────────────────────────────────────
// Panel del Inicio "Tu mes y patrimonio" (desde 0.52; antes lo armaba el Resumen).
//   - Patrimonio con su curva y dónde se fue la plata (5 categorías + Otros,
//     contra el mes anterior): de Finanzas.
//   - Dónde se fue el tiempo (% de tareas hechas por área): se lo pide a Tareas (resumen-tareas).
// ─────────────────────────────────────────────────────────────

import { cargarEstilos } from './comun.js';
import { plata } from './modelo.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const finDeMes = (mes) => { const [a, m] = mes.split('-').map(Number); return iso(new Date(a, m, 0)); };
const mesAnterior = (mes) => { const [a, m] = mes.split('-').map(Number); return iso(new Date(a, m - 2, 1)).slice(0, 7); };
const pct = (x) => `${Math.round(x * 100)} %`;

async function pedir(ctx, accion, datos, sino = null) {
  try { return (await ctx.existeAccion?.(accion)) ? await ctx.pedir(accion, datos) : sino; } catch { return sino; }
}

// Curva chiquita (SVG) con el área pintada abajo.
function curva(valores) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 30'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'fzi-curva');
  if (valores.length < 2) return svg;
  const max = Math.max(...valores), min = Math.min(...valores);
  const pts = valores.map((v, i) => `${((i / (valores.length - 1)) * 100).toFixed(1)},${(30 - ((v - min) / ((max - min) || 1)) * 26 - 2).toFixed(1)}`).join(' ');
  const area = document.createElementNS(ns, 'polygon'); area.setAttribute('points', `0,30 ${pts} 100,30`); area.setAttribute('class', 'fzi-area');
  const linea = document.createElementNS(ns, 'polyline'); linea.setAttribute('points', pts); linea.setAttribute('class', 'fzi-linea'); linea.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(area, linea);
  return svg;
}

export function panelMes(ctx) {
  const { h } = ctx;
  return {
    lugar: 'mes', titulo: 'Tu mes y patrimonio', enlace: { texto: 'Finanzas', href: '#/finanzas' },
    async dibujar(cont) {
      cargarEstilos();
      async function pintar() {
        const mes = iso(new Date()).slice(0, 7), ant = mesAnterior(mes);
        const periodos = [{ desde: `${mes}-01`, hasta: finDeMes(mes) }, { desde: `${ant}-01`, hasta: finDeMes(ant) }];
        const [[a, b], pat, tar] = await Promise.all([
          pedir(ctx, 'resumen-finanzas', { periodos }, [null, null]),
          pedir(ctx, 'resumen-patrimonio', { meses: 12 }),
          pedir(ctx, 'resumen-tareas', { periodos }, [null, null]),
        ]);
        const nomAnt = MESES[Number(ant.slice(5, 7)) - 1];
        const partes = [];
        if (pat) {
          const hist = [...(pat.historia || []).map(x => x.total), pat.total];
          const previo = pat.historia?.[pat.historia.length - 1]?.total;
          const dif = previo ? (pat.total - previo) / Math.abs(previo) : null;
          partes.push(h('div', { class: 'ip-sec' }, 'Patrimonio', h('span', {}, 'cuentas + inversiones + fondo − tarjeta')),
            h('div', { class: 'fzi-pat' },
              h('div', {}, h('div', { class: 'fzi-pat-n' }, plata(pat.total)),
                dif !== null ? h('small', { class: dif >= 0 ? 'ip-ok' : 'ip-mal' }, `${dif >= 0 ? '▲' : '▼'} ${Math.abs(dif * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`, h('span', {}, ` vs fin de ${nomAnt}`)) : null),
              curva(hist)));
        }
        if (a) {
          const cats = a.categorias || [];
          const antes = new Map((b?.categorias || []).map(c => [c.nombre, c.monto]));
          const top = cats.slice(0, 5);
          const resto = cats.slice(5).reduce((s, c) => s + c.monto, 0);
          const restoAntes = (b?.categorias || []).filter(c => !top.some(t => t.nombre === c.nombre)).reduce((s, c) => s + c.monto, 0);
          const filas = [...top.map(c => ({ nombre: c.nombre, monto: c.monto, antes: antes.get(c.nombre) })), ...(resto ? [{ nombre: 'Otros', monto: resto, antes: restoAntes }] : [])];
          const max = Math.max(1, ...filas.map(x => x.monto));
          partes.push(h('div', { class: 'ip-sec' }, 'Dónde se fue tu plata', h('span', {}, `${plata(a.gastado)} · vs ${nomAnt}`)),
            filas.length ? filas.map(x => {
              const d = x.antes ? (x.monto - x.antes) / x.antes : null;
              return h('div', { class: 'fzi-hbar' }, h('span', { class: 'fzi-hn' }, x.nombre, h('small', {}, plata(x.monto))),
                h('span', { class: 'ip-barra' }, h('i', { style: `width:${(x.monto / max) * 100}%` })),
                h('span', { class: `fzi-d ${d === null ? '' : d > 0.02 ? 'ip-mal' : d < -0.02 ? 'ip-ok' : ''}` }, d === null ? 'nuevo' : Math.abs(d) <= 0.02 ? '=' : `${d > 0 ? '▲' : '▼'} ${Math.round(Math.abs(d) * 100)} %`));
            }) : h('p', { class: 'ip-nota' }, 'Todavía no hay gastos este mes.'));
        }
        // El tiempo lo da Tareas: % de las tareas hechas por área, contra el mes anterior.
        const [ta, tb] = tar || [];
        if (ta) {
          const tot = ta.hechas || 0, totAnt = tb?.hechas || 0;
          const antes = new Map(tb?.porArea || []);
          partes.push(h('div', { class: 'ip-sec' }, 'Dónde se fue tu tiempo', h('span', {}, `${tot} tareas hechas · % por área`)),
            tot ? ta.porArea.slice(0, 6).map(([area, n]) => {
              const p = n / tot, pa = totAnt ? (antes.get(area) || 0) / totAnt : null;
              const d = pa === null ? null : Math.round((p - pa) * 100);
              return h('div', { class: 'fzi-hbar' }, h('span', { class: 'fzi-hn' }, area, h('small', {}, `${n} · ${pct(p)}`)),
                h('span', { class: 'ip-barra' }, h('i', { class: 'z', style: `width:${p * 100}%` })),
                h('span', { class: 'fzi-d' }, d === null ? '' : d === 0 ? '=' : `${d > 0 ? '+' : ''}${d} pts`));
            }) : h('p', { class: 'ip-nota' }, 'Todavía no hay tareas hechas este mes.'));
        }
        cont.replaceChildren(...(partes.length ? partes.flat() : [h('p', { class: 'ip-nota' }, 'Todavía no hay datos de este mes.')]));
      }
      await pintar();
      let espera = null;
      const otra = () => { clearTimeout(espera); espera = setTimeout(pintar, 300); };
      const q = [ctx.alCambiarDatos(otra), ctx.alCambiarDatosDe?.('tareas', otra)];
      return () => { clearTimeout(espera); q.forEach(x => x?.()); };
    },
  };
}
