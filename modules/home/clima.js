// ─────────────────────────────────────────────────────────────
// El tiempo en el Inicio (desde 0.52; antes lo daba el módulo Resumen).
//   - Panel "clima" al lado de la fecha y acción 'clima-hoy' (Mi día pide
//     la temperatura de cada hora).
//   - De Open-Meteo (gratis, sin clave): por GPS o por la ciudad que elijas
//     en Configuración › Inicio. Se guarda en ajustes del Inicio: { lugar }.
// ─────────────────────────────────────────────────────────────

import { cargarEstilosPC } from './pc.js';

const iso = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

export async function leerLugar(ctx) {
  const r = (await ctx.datos('ajustes').listar()).find(x => x.clave === 'clima');
  return r?.lugar || { tipo: 'gps' };
}
async function guardarLugar(ctx, lugar) {
  const col = ctx.datos('ajustes');
  const r = (await col.listar()).find(x => x.clave === 'clima');
  if (r) await col.actualizar(r.id, { lugar }); else await col.crear({ clave: 'clima', lugar });
}

const CLIMA = [[0, 'Despejado'], [1, 'Mayormente despejado'], [2, 'Parcial nublado'], [3, 'Nublado'], [45, 'Niebla'],
  [51, 'Llovizna'], [61, 'Lluvia débil'], [63, 'Lluvia'], [65, 'Lluvia fuerte'], [71, 'Nieve'], [80, 'Chaparrones'], [95, 'Tormenta']];
const textoClima = (codigo) => ([...CLIMA].reverse().find(([c]) => codigo >= c) || CLIMA[0])[1];

// Si el permiso de ubicación todavía no se dio, el Inicio no lo pide solo: se pide al tocar "Ver el tiempo".
async function puedeUbicar() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; }
}
function ubicacion() {
  return new Promise((ok, mal) => {
    if (!navigator.geolocation) { mal(new Error('Este dispositivo no da la ubicación. Elegí una ciudad en Configuración › Inicio.')); return; }
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, nombre: 'Ubicación actual' }),
      () => mal(new Error('No pude usar tu ubicación. Permitila o elegí una ciudad en Configuración › Inicio.')),
      { timeout: 10000, maximumAge: 3 * 3600e3 });
  });
}
let guardado = null;   // { clave, t, dato }: no se pide de nuevo en media hora
export async function clima(lugar, { pedirPermiso = false } = {}) {
  const l = lugar || { tipo: 'gps' };
  const clave = JSON.stringify(l) + iso(new Date());
  if (guardado?.clave === clave && Date.now() - guardado.t < 30 * 60e3) return guardado.dato;
  let c;
  if (l.tipo === 'ciudad' && l.lat !== undefined) c = l;
  else if (pedirPermiso || await puedeUbicar()) c = await ubicacion();
  else return null;
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`)
    .catch(() => { throw new Error('Sin conexión para ver el tiempo.'); });
  if (!r.ok) throw new Error('No se pudo ver el tiempo ahora.');
  const j = await r.json();
  const dato = {
    temp: Math.round(j.current.temperature_2m), codigo: j.current.weather_code, lugar: c.nombre,
    max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), lluvia: j.daily.precipitation_probability_max?.[0] ?? null,
    horas24: Array.from({ length: 24 }, (_, hh) => Math.round(j.hourly.temperature_2m[hh])),   // Mi día
  };
  guardado = { clave, t: Date.now(), dato };
  return dato;
}
async function buscarCiudades(texto) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto)}&count=6&language=es`);
  if (!r.ok) throw new Error('No se pudo buscar la ciudad.');
  return ((await r.json()).results || []).map(x => ({ tipo: 'ciudad', nombre: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}

// Panel "clima" del Inicio: la temperatura al lado de la fecha.
export function panelClima(ctx) {
  const { h } = ctx;
  return {
    lugar: 'clima',
    async dibujar(cont) {
      const lugar = await leerLugar(ctx);
      let t = await clima(lugar).catch(() => null);
      const pintar = () => {
        if (!t) {
          cont.replaceChildren(h('a', { href: '#', onclick: async (e) => {
            e.preventDefault();
            try { t = await clima(lugar, { pedirPermiso: true }); pintar(); } catch (err) { ctx.aviso(err.message); }
          } }, 'Ver el tiempo'));
          return;
        }
        cont.replaceChildren(h('span', { class: 'ip-tmp' }, `${t.temp}°`),
          h('div', {}, h('b', {}, textoClima(t.codigo)),
            h('small', {}, [`máx ${t.max}° · mín ${t.min}°`, t.lluvia !== null ? `lluvia ${t.lluvia} %` : ''].filter(Boolean).join(' · '))));
        cont.title = t.lugar || '';
      };
      pintar();
    },
  };
}

// Configuración › Inicio › Tiempo: GPS o una ciudad.
export async function configuracionClima(contenedor, ctx) {
  cargarEstilosPC();
  const { h } = ctx;
  let lugar = await leerLugar(ctx);
  const cuerpo = h('div', { class: 'ic-clima' });
  const guardar = async (l) => { lugar = l; await guardarLugar(ctx, l); guardado = null; pintar(); };
  function pintar() {
    const gps = lugar.tipo !== 'ciudad';
    const buscar = h('input', { type: 'search', placeholder: 'Buscar ciudad…', enterkeyhint: 'search' });
    const resultados = h('div', { class: 'ic-chips' });
    const hacerBusqueda = async () => {
      if (buscar.value.trim().length < 2) return;
      resultados.replaceChildren(h('span', { class: 'nota' }, 'Buscando…'));
      try {
        const l = await buscarCiudades(buscar.value.trim());
        resultados.replaceChildren(...(l.length ? l.map(c => h('button', { type: 'button', class: 'ic-chip', onclick: () => guardar(c) }, c.nombre)) : [h('span', { class: 'nota' }, 'No encontré esa ciudad.')]));
      } catch (e) { resultados.replaceChildren(h('span', { class: 'nota' }, e.message)); }
    };
    buscar.addEventListener('keydown', (e) => { if (e.key === 'Enter') hacerBusqueda(); });
    cuerpo.replaceChildren(
      h('div', { class: 'ic-chips' },
        h('button', { type: 'button', class: `ic-chip${gps ? ' on' : ''}`, onclick: () => guardar({ tipo: 'gps' }) }, 'Ubicación actual (GPS)'),
        !gps ? h('button', { type: 'button', class: 'ic-chip on' }, lugar.nombre) : null),
      h('div', { class: 'ic-fila' }, buscar, h('button', { type: 'button', class: 'boton', onclick: hacerBusqueda }, 'Buscar')),
      resultados);
  }
  pintar();
  contenedor.replaceChildren(ctx.molde.panel({ titulo: 'Tiempo', sub: 'El que se ve al lado de la fecha y en Mi día', cuerpo }));
}
