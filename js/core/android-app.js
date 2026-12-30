// ─────────────────────────────────────────────────────────────
// Lo que la app de Android le pide a la app web: las ventanitas del
// panel de arriba, las tareas para el widget y los avisos, los pedidos
// que llegan del widget y de las notificaciones, "Compartir" y la
// sección de Ajustes. En el navegador nada de esto se activa.
// ─────────────────────────────────────────────────────────────

import * as android from './android.js';
import { pedir, capturar, existeAccion } from './registro.js';
import { sincronizar } from './sincronizacion.js';
import { pasada, usuario } from './servidor.js';
import { FIREBASE } from './firebase-config.js';
import { escuchar } from './eventos.js';
import { abrirFormulario } from './formularios.js';
import { h, aviso } from './ui.js';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Antes de cerrar algo, que lo nuevo llegue al servidor (o a Drive) sin esperar para siempre.
async function subirADrive(maximo) {
  await Promise.race([sincronizar(), esperar(maximo)]).catch(() => {});
}

// ── Ventanitas del panel (Finanzas, Nueva tarea, Anotar) y de las tareas del widget ──
// Se abren encima de lo que estés haciendo: la página queda transparente
// y solo se ve el formulario. Al cerrarlo, Android cierra la ventanita.
export async function abrirVentana(cual) {
  // Segundo plano (APK 7, SincronizarFondo): nadie ve esta página. Trae lo nuevo del servidor,
  // manda las tareas al widget y avisa que terminó. Sin Drive: eso queda para cuando abras la app.
  if (cual === 'fondo') {
    let ok = false;
    try {
      android.paso('trayendo del servidor');
      // Si no llega a traer lo del servidor, falla (↻ queda en rojo): no se manda al widget algo viejo como si fuera nuevo.
      const trajo = await Promise.race([pasada().then(() => true), esperar(40000).then(() => false)]);
      if (!trajo) throw new Error('el servidor no respondió');
      android.paso('leyendo notificaciones');
      await procesarNotificaciones();
      android.paso('mandando las tareas al widget');
      await enviarTareas();
      ok = true;
      // Lo anotado sin ordenar se ordena después de actualizar el widget (así ↻ no espera a Gemini) y se sube.
      android.paso('ordenando lo anotado');
      if (await existeAccion('ordenar-pendientes') && await Promise.race([pedir('ordenar-pendientes'), esperar(25000).then(() => 0)])) await Promise.race([pasada(), esperar(8000)]).catch(() => {});
      android.paso('listo');
    } catch (e) { console.warn('Widget en segundo plano:', e); android.paso(`error: ${e?.message || e}`); }
    android.cerrarVentana(ok);
    return;
  }
  const estilo = document.createElement('style');
  estilo.textContent = 'html, body { background: transparent !important; } #app { display: none !important; }';
  document.head.append(estilo);
  let guardado = false;
  try {
    if (cual === 'finanzas') guardado = await pedir('movimiento-rapido', { tipo: 'gasto' });
    else if (cual === 'tarea') guardado = await pedir('nueva-tarea-ventana');
    else if (cual.startsWith('ver-tarea:')) {
      // Tocaste una tarea en el widget.
      const id = cual.slice('ver-tarea:'.length);
      const hecho = await pedir('tarea-ventana', { id });
      if (hecho === 'abrir') { android.abrirEnApp(`abrir-tarea:${id}`); return; }
      guardado = !!hecho;
    }
    else if ((cual === 'anotar' || cual === 'dictar') && await existeAccion('anotar-ventana')) {
      // La Bandeja: escribís o dictás (el micrófono del widget empieza escuchando) y se guarda al toque.
      guardado = await pedir('anotar-ventana', { dictar: android.puedeDictar() ? android.dictar : null, empezarDictando: cual === 'dictar' });
      // Se sube ya (un par de segundos) y se cierra: lo ordena con Gemini el primer equipo con la app abierta.
      if (guardado) { await Promise.race([pasada(), esperar(6000)]).catch(() => {}); android.cerrarVentana(true); return; }
    }
    else if (cual === 'anotar' || cual === 'dictar') {
      const r = await abrirFormulario({ titulo: 'Anotar', textoGuardar: 'Guardar', campos: [{ id: 'texto', etiqueta: 'Anotá algo', tipo: 'parrafo', requerido: true }] });
      const texto = String(r?.texto || '').trim();
      if (texto) { aviso(`Guardado en ${await capturar(texto)}`); guardado = true; }
    }
  } catch (e) {
    aviso(e.message);
    await esperar(2500);
  }
  if (guardado) {
    await esperar(900);   // que se llegue a leer "Guardado"
    await enviarTareas().catch(() => {});   // el widget muestra la tarea nueva al instante
    await subirADrive(8000);
  }
  android.cerrarVentana(guardado);
}

// ── Gastos e ingresos desde las notificaciones de las apps elegidas ──
// Android las junta; acá se mandan a la Bandeja, que las ordena con Gemini y las deja para confirmar (lupa).
async function procesarNotificaciones() {
  const lista = android.tomarNotificaciones();
  if (!lista.length || !await existeAccion('anotar-notificaciones')) return;
  await pedir('anotar-notificaciones', { lista });
}

// ── Tareas para el widget y los avisos ──
// Android guarda esta lista: con ella arma el widget y los avisos aunque la app esté cerrada.
function momentoAviso(t) {
  const texto = t.recordatorio || (t.fecha && t.hora ? `${t.fecha}T${t.hora}` : '');
  const ms = texto ? new Date(texto).getTime() : 0;   // hora del teléfono
  return Number.isFinite(ms) ? ms : 0;
}

async function enviarTareas() {
  if (!await existeAccion('tareas-android')) return;
  const { areas, tareas } = await pedir('tareas-android');
  for (const t of tareas) t.aviso = momentoAviso(t);
  android.guardarTareas({ areas, tareas });
}

let espera = null;
const programarEnvio = () => {
  clearTimeout(espera);
  espera = setTimeout(() => enviarTareas().catch(e => console.warn('Widget:', e)), 1500);
};

// ── Pedidos del widget y de las notificaciones ──
async function atenderAccion() {
  const pedido = android.tomarAccion();
  if (!pedido) return;
  const corte = pedido.indexOf(':');
  const tipo = corte < 0 ? pedido : pedido.slice(0, corte);
  const id = corte < 0 ? '' : pedido.slice(corte + 1);
  try {
    if (tipo === 'abrir-tarea') await pedir('abrir-tarea', { id });
    else if (tipo === 'completar') { location.hash = '#/tareas'; await pedir('tarea-completar', { id }); }
    else if (tipo === 'tareas') location.hash = '#/tareas';
    else if (tipo === 'compartir') await recibirCompartido();
    else if (tipo === 'actualizar') {
      aviso('Actualizando…');
      await subirADrive(15000);
      await enviarTareas();
      android.volver();   // vuelve a donde estabas
    }
  } catch (e) {
    aviso(e.message);
  }
}

// ── Compartir desde otra app ──
// Se guarda igual que lo que recibe la versión web (ver js/core/compartido.js)
// y se abre la Bitácora para ordenarlo.
async function recibirCompartido() {
  const d = android.tomarCompartido();
  if (!d) return;
  // Texto o link sin archivos (un mensaje de WhatsApp, una página): se anota y se separa como en la lupa.
  // Fotos y archivos siguen yendo a la Bitácora (Para revisar, que también cuenta en la lupa).
  if (!(d.archivos || []).length && (d.texto || d.url) && await existeAccion('anotar-ventana')) {
    const texto = [d.titulo, d.texto, d.url && !String(d.texto || '').includes(d.url) ? d.url : ''].filter(Boolean).join(' — ');
    await pedir('anotar-ventana', { texto, dictar: android.puedeDictar() ? android.dictar : null });
    return;
  }
  const c = await caches.open('sc-compartido');
  const base = new URL('./__compartido/', location.href).href;
  const archivos = [];
  for (const [i, a] of (d.archivos || []).entries()) {
    const bytes = Uint8Array.from(atob(a.base64 || ''), (x) => x.charCodeAt(0));
    if (!bytes.length) continue;
    const clave = `archivo-${i}`;
    await c.put(base + clave, new Response(new Blob([bytes], { type: a.tipo || '' })));
    archivos.push({ clave, nombre: a.nombre || `compartido-${Date.now()}`, tipo: a.tipo || '' });
  }
  const info = { titulo: d.titulo || '', texto: d.texto || '', url: d.url || '', archivos, llegada: Date.now() };
  await c.put(base + 'datos', new Response(JSON.stringify(info), { headers: { 'Content-Type': 'application/json' } }));
  const destino = '#/bitacora/compartir';
  if (location.hash === destino) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = destino;
}

export function iniciarAndroid() {
  if (!android.esAndroid()) return;
  window.__cerebroAndroid.accion = () => atenderAccion();
  escuchar('datos', (e) => { if (e.modulo === 'tareas') programarEnvio(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { atenderAccion(); procesarNotificaciones().catch(() => {}); } });
  programarEnvio();
  atenderAccion();
  // Android actualiza el widget solo hablando directo con el servidor: necesita tu sesión (no la contraseña).
  usuario().then((u) => { if (u?.refreshToken) android.guardarSesion({ uid: u.uid, refresh: u.refreshToken, apiKey: FIREBASE.apiKey, proyecto: FIREBASE.projectId }); }).catch(() => {});
  procesarNotificaciones().catch(e => console.warn('Notificaciones:', e));
}

// ── Ajustes › App de Android ──
// Devuelve [sección, quitar] (quitar se llama al salir de Ajustes).
export function seccionAjustes() {
  const seccion = h('section', { class: 'tarjeta', hidden: !android.esAndroid() });
  if (!android.esAndroid()) return [seccion, () => {}];
  const interruptor = (on, etiqueta, alTocar) => h('button', {
    type: 'button', role: 'switch', class: `aj-switch${on ? ' on' : ''}`, 'aria-checked': String(on), 'aria-label': etiqueta, onclick: alTocar,
  });
  const fila = (nombre, nota, derecha) => h('div', { class: 'aj-fila' },
    h('span', { class: 'aj-nombre' }, nombre, nota ? h('small', { class: 'nota', style: 'display:block' }, nota) : null), derecha);
  const estadoTexto = (ok, si, no) => h('span', { class: ok ? 'aj-estado-ok' : 'aj-estado-mal' }, ok ? si : no);

  function dibujar() {
    const est = android.estadoAvisos();
    const aj = android.ajustesAvisos();
    if (!est || !aj) {
      seccion.replaceChildren(h('h2', {}, 'App de Android'),
        h('p', { class: 'nota' }, 'Para los avisos y los botones del panel hace falta la app nueva: tocá "Buscar actualización", más abajo.'));
      return;
    }
    const cambiar = (clave, valor) => { android.guardarAjustesAvisos({ ...aj, [clave]: valor }); dibujar(); };
    const hora = h('input', { type: 'time', value: aj.horaDiaria || '09:00', 'aria-label': 'Hora del aviso diario', onchange: (e) => cambiar('horaDiaria', e.target.value || '09:00') });
    seccion.replaceChildren(
      h('h2', {}, 'App de Android'),
      fila('Permiso de notificaciones', 'Sin él no llega ningún aviso', est.permiso
        ? estadoTexto(true, 'Activado')
        : h('button', { type: 'button', class: 'boton chico', onclick: () => android.pedirPermisoNotificaciones() }, 'Activar')),
      fila('Ahorro de batería', 'Puede atrasar los avisos', est.bateria
        ? estadoTexto(true, 'Sin límite')
        : h('button', { type: 'button', class: 'boton chico', onclick: () => android.abrirAjuste('bateria') }, 'Arreglar')),
      fila('Probar notificación', 'Manda una ahora', h('button', { type: 'button', class: 'boton chico', onclick: probar }, 'Probar')),
      fila('Aviso diario', 'Lo que vence hoy y lo vencido', h('span', { class: 'aj-dos' }, hora, interruptor(aj.diario, 'Aviso diario', () => cambiar('diario', !aj.diario)))),
      fila('Aviso a la hora de cada tarea', 'Solo las que tienen hora o recordatorio', interruptor(aj.porTarea, 'Aviso por tarea', () => cambiar('porTarea', !aj.porTarea))),
      fila('Notificación fija', 'Finanzas, Nueva tarea y Anotar siempre arriba', interruptor(aj.fija, 'Notificación fija', () => cambiar('fija', !aj.fija))),
      ...seccionNotificaciones(fila, interruptor, estadoTexto, dibujar),
      h('p', { class: 'nota' }, 'Botones del panel: bajá el panel de arriba, tocá el lápiz y arrastrá Finanzas, Nueva tarea y Anotar. ',
        'Widget: mantené apretada la pantalla de inicio › Widgets › Cerebro.'),
    );
  }

  // Cuentas de Finanzas para "Directo a Finanzas" (se piden una vez y se redibuja).
  let cuentas = null;
  existeAccion('metas-cuentas').then(si => si && pedir('metas-cuentas')).then(r => { cuentas = r?.cuentas || []; dibujar(); }).catch(() => { cuentas = []; });

  // Cómo le fue a la última actualización en segundo plano (para saber si anda y, si no, dónde se corta).
  function ultimaVuelta() {
    const u = android.fondoUltima();
    if (!u?.cuando) return null;
    const min = Math.round((Date.now() - u.cuando) / 6e4);
    const hace = min < 1 ? 'recién' : min < 60 ? `hace ${min} min` : `hace ${Math.round(min / 60)} h`;
    return h('small', { class: u.ok ? 'aj-estado-ok' : 'aj-estado-mal' }, u.ok ? `Última actualización: ${hace} ✓` : `La última (${hace}) no terminó: se cortó ${u.paso || 'cargando'}.`);
  }

  // Widget (cada cuánto se actualiza solo) y gastos desde notificaciones (permiso, qué apps y adónde va cada una).
  function seccionNotificaciones(fila, interruptor, estadoTexto, redibujar) {
    const n = android.notificacionesEstado();
    if (!n) return [];
    const cada = android.widgetCada();
    const selCada = h('select', { 'aria-label': 'Cada cuánto se actualiza el widget', onchange: (e) => { android.elegirWidgetCada(e.target.value); aviso('Listo'); } },
      [[15, 'Cada 15 minutos'], [30, 'Cada 30 minutos'], [60, 'Cada 1 hora'], [0, 'Solo al tocar ↻']].map(([v, t]) => h('option', { value: v, selected: Number(cada) === v }, t)));
    const opcionesApp = (a) => {
      if (!a.elegida) return null;
      const directo = a.modo === 'finanzas';
      const modo = h('div', { class: 'an-modo' }, ...[['confirmar', 'Para confirmar'], ['finanzas', 'Directo a Finanzas']].map(([k, t]) =>
        h('button', { type: 'button', class: `boton chico${(k === 'finanzas') === directo ? ' on' : ''}`, 'aria-pressed': String((k === 'finanzas') === directo), onclick: () => {
          android.configurarAppNotificaciones(a.paquete, k, a.cuenta || (k === 'finanzas' ? cuentas?.find(c => c.nombre.toLowerCase().replace(/\s/g, '').includes(a.nombre.toLowerCase().replace(/\s/g, '')))?.id : '') || '');
          redibujar();
        } }, t)));
      const cuenta = directo ? h('select', { 'aria-label': `Cuenta de ${a.nombre}`, onchange: (e) => { android.configurarAppNotificaciones(a.paquete, 'finanzas', e.target.value); redibujar(); } },
        h('option', { value: '' }, 'Elegí la cuenta…'), ...(cuentas || []).map(c => h('option', { value: c.id, selected: c.id === a.cuenta }, c.nombre))) : null;
      return h('div', { class: 'an-app' }, modo, cuenta,
        h('small', { class: 'nota' }, directo
          ? (a.cuenta ? 'Se guarda solo en esa cuenta, con la categoría que mejor encaje. Si duda, queda para confirmar.' : 'Elegí la cuenta: sin cuenta queda para confirmar.')
          : 'Queda en la lupa para que lo revises. Ideal para probar que lo lea bien.'));
    };
    const apps = [...(n.apps || [])].sort((a, b) => Number(b.elegida) - Number(a.elegida) || a.nombre.localeCompare(b.nombre));
    return [
      ...(cada === undefined ? [] : [h('div', { class: 'an-app an-widget' }, h('span', { class: 'aj-nombre' }, 'Actualizar el widget'), selCada,
        h('small', { class: 'nota' }, 'Solo, en segundo plano. Android no deja menos de 15 minutos; lo que cambies en este celular se ve al instante.'),
        ultimaVuelta())]),
      h('h3', {}, 'Gastos desde notificaciones'),
      h('p', { class: 'nota' }, 'Cuando una app elegida (Mercado Pago, tu banco…) te avisa de un pago o un cobro, la app lo anota solo y queda para confirmar en la lupa. Solo lee las apps que prendas acá.'),
      fila('Permiso para leer notificaciones', 'Android lo pide aparte, en sus ajustes', n.permiso
        ? estadoTexto(true, 'Activado')
        : h('button', { type: 'button', class: 'boton chico', onclick: () => android.permisoLeerNotificaciones() }, 'Activar')),
      ...(apps.length
        ? apps.flatMap(a => [fila(a.nombre, null, interruptor(a.elegida, a.nombre, () => { android.elegirAppNotificaciones(a.paquete, !a.elegida); redibujar(); })), opcionesApp(a)].filter(Boolean))
        : [h('p', { class: 'nota' }, n.permiso ? 'Todavía no llegó ninguna notificación: cada app aparece acá la primera vez que te avisa algo.' : '')]),
    ];
  }

  function probar() {
    const r = android.probarNotificacion();
    if (r === 'ok') aviso('Listo: tendría que haber llegado "Las notificaciones funcionan".');
    else if (r === 'sin-permiso') { aviso('Falta el permiso de notificaciones.'); android.pedirPermisoNotificaciones(); }
    else if (r === 'apagadas') { aviso('Las notificaciones de Cerebro están apagadas en Android. Te llevo a prenderlas.'); android.abrirAjuste('notificaciones'); }
    else aviso('Para esto hace falta la app nueva: tocá "Buscar actualización".');
  }

  dibujar();
  // Al volver de los ajustes de Android, se muestra el estado nuevo.
  const alVolver = () => { if (document.visibilityState === 'visible') dibujar(); };
  document.addEventListener('visibilitychange', alVolver);
  return [seccion, () => document.removeEventListener('visibilitychange', alVolver)];
}
