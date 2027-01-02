// ─────────────────────────────────────────────────────────────
// Puente con la app de Android (carpeta android/ del repo).
// Adentro de la app existe window.CerebroAndroid; en el navegador no,
// y todo esto queda sin efecto.
// ─────────────────────────────────────────────────────────────

const RELEASES = 'https://api.github.com/repos/matygomez/segundo-cerebro/releases/latest';
const DESCARGA = 'https://github.com/matygomez/segundo-cerebro/releases/latest/download/segundo-cerebro.apk';

const nativo = () => window.CerebroAndroid;
export const esAndroid = () => !!nativo();

export function versionAndroid() {
  try { return Number(nativo()?.version()) || 0; } catch { return 0; }
}

// Android contesta llamando a window.__cerebroAndroid.token(respuesta).
let esperando = null;
let esperandoDictado = null;
window.__cerebroAndroid = {
  token(r) { const p = esperando; esperando = null; p?.ok(r || {}); },
  // Lo que entendió el dictado de Android ('' si cancelaste, null si el celular no tiene dictado).
  dictado(t) { const ok = esperandoDictado; esperandoDictado = null; ok?.(t); },
  // Cómo va la actualización que baja la app sola (APK 11): permiso | bajando | instalando | error.
  actualizacion(estado, pct) { window.dispatchEvent(new CustomEvent('android-actualizacion', { detail: { estado, pct } })); },
};

// Dictado por voz de Android (APK 7+). Devuelve el texto, '' si cancelaste o null si no hay dictado.
export const puedeDictar = () => typeof nativo()?.dictar === 'function';
export function dictar() {
  if (!puedeDictar()) return Promise.resolve(null);
  return new Promise((ok) => { esperandoDictado = ok; nativo().dictar(); });
}

// Pide el permiso de Google con la cuenta del teléfono → { token, alcances } o { error }.
export function pedirToken(alcances, cuenta, interactivo) {
  if (esperando) return esperando.promesa;
  let ok;
  const promesa = new Promise((a) => { ok = a; });
  esperando = { ok, promesa };
  nativo().pedirToken(alcances, cuenta || '', !!interactivo);
  return promesa;
}

// ¿Hay en GitHub una versión de la app de Android más nueva que la instalada?
export async function hayVersionNueva() {
  if (!esAndroid()) return false;
  const r = await fetch(RELEASES, { cache: 'no-store' });
  if (!r.ok) return false;
  const release = await r.json();
  const ultima = Number(String(release.tag_name || '').replace('android-', '')) || 0;
  // El archivo con la versión en el nombre (cerebro-v4.apk), para saber cuál es al bajarlo.
  const conVersion = (release.assets || []).find(a => /^cerebro-v\d+\.apk$/.test(a.name));
  if (conVersion) descarga = conVersion.browser_download_url;
  return ultima > versionAndroid();
}

// APK 11+: la app la baja e instala sola (permiso una vez para Cerebro). Antes: se abría en el navegador.
let descarga = DESCARGA;
export const seActualizaSola = () => typeof nativo()?.instalarActualizacion === 'function';
export function bajarVersionNueva() {
  if (seActualizaSola()) nativo().instalarActualizacion(descarga);
  else nativo()?.abrirAfuera(descarga);
}

// ── Lo demás que ofrece la app (botones, avisos, widget) ──
// Cada función devuelve algo razonable si la app instalada es vieja y no la tiene.
const llamar = (nombre, ...args) => {
  try { return typeof nativo()?.[nombre] === 'function' ? nativo()[nombre](...args) : undefined; } catch { return undefined; }
};
const json = (texto, siNo) => { try { return texto ? JSON.parse(texto) : siNo; } catch { return siNo; } };

// Qué abrió la ventanita del panel ('finanzas', 'tarea', 'anotar'); '' en la app normal.
export const ventana = () => llamar('ventana') || '';
export const cerrarVentana = (guardado) => llamar('cerrarVentana', !!guardado);
// Pedido que llegó desde el widget o una notificación ('abrir-tarea:<id>', 'actualizar', …).
export const tomarAccion = () => llamar('tomarAccion') || '';
export const volver = () => llamar('volver');
// Desde la ventanita: abre la app completa con un pedido y cierra la ventanita.
export const abrirEnApp = (accion) => llamar('abrirEnApp', accion);
export const guardarTareas = (datos) => llamar('guardarTareas', JSON.stringify(datos));
export const ajustesAvisos = () => json(llamar('ajustesAvisos'), null);
export const guardarAjustesAvisos = (datos) => llamar('guardarAjustesAvisos', JSON.stringify(datos));
export const estadoAvisos = () => json(llamar('estadoAvisos'), null);
export const pedirPermisoNotificaciones = () => llamar('pedirPermisoNotificaciones');
export const abrirAjuste = (cual) => llamar('abrirAjuste', cual);
export const probarNotificacion = () => llamar('probarNotificacion') || 'vieja';
export const tomarCompartido = () => json(llamar('tomarCompartido'), null);

// ── Gastos desde notificaciones (APK 7) ──
// { permiso, apps: [{ paquete, nombre, elegida }] } o null si la app es vieja.
export const notificacionesEstado = () => json(llamar('notificacionesEstado'), null);
export const elegirAppNotificaciones = (paquete, si) => llamar('elegirAppNotificaciones', paquete, !!si);
export const permisoLeerNotificaciones = () => llamar('permisoLeerNotificaciones');
// Adónde va lo de esa app: 'confirmar' (lupa) o 'finanzas' (directo a esa cuenta).
export const configurarAppNotificaciones = (paquete, modo, cuenta) => llamar('configurarAppNotificaciones', paquete, modo, cuenta || '');
// Cada cuántos minutos se actualiza solo el widget (15, 30, 60; 0 = solo al tocar ↻). undefined si la app es vieja.
export const widgetCada = () => llamar('widgetCada');
export const elegirWidgetCada = (min) => llamar('elegirWidgetCada', Number(min) || 0);
// Lo que llegó de las apps elegidas desde la última vez: [{ app, texto, cuando }] (Android las borra al darlas).
export const tomarNotificaciones = () => json(llamar('tomarNotificaciones'), []) || [];

// Segundo plano (APK 8): ordenar lo anotado ya, contar por dónde va y cómo le fue a la última vuelta.
export const puedeOrdenarEnFondo = () => typeof nativo()?.ordenarEnFondo === 'function';
export const ordenarEnFondo = () => llamar('ordenarEnFondo');
export const paso = (que) => llamar('paso', que);
export const fondoUltima = () => json(llamar('fondoUltima'), null);
// Sesión del servidor para que Android actualice el widget solo, sin cargar la app (APK 9).
export const guardarSesion = (datos) => llamar('guardarSesion', JSON.stringify(datos));
