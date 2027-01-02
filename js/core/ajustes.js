// ─────────────────────────────────────────────────────────────
// Configuración: tu usuario, Drive y las copias, módulos y barra,
// Inicio, este dispositivo y la app de Android.
// Es parte del núcleo, no un módulo. Desde 0.49 usa el molde común:
// cada sección es una pestaña de la columna (#/ajustes/<sección>).
// ─────────────────────────────────────────────────────────────

import * as drive from './drive.js';
import * as android from './android.js';
import { seccionAjustes as seccionAndroid } from './android-app.js';
import * as db from './db.js';
import { sincronizar, estadoSync } from './sincronizacion.js';
import { escuchar } from './eventos.js';
import { h, icono, aviso, confirmar, fechaRelativa } from './ui.js';
import { idDispositivo } from './datos.js';
import { CARPETA_DRIVE } from '../config.js';
import { VERSION } from '../modulos.js';

// Avisos de la actualización que la app de Android baja sola (APK 11).
window.addEventListener('android-actualizacion', ({ detail: { estado, pct } }) => {
  if (estado === 'permiso') aviso('Activá "Permitir de esta fuente" para Cerebro y volvé: la actualización sigue sola.', { duracion: 8000 });
  else if (estado === 'bajando') aviso(`Bajando la actualización… ${pct} %`, { duracion: 4000 });
  else if (estado === 'instalando') aviso('Listo: confirmá "Actualizar" en el cartel de Android.', { duracion: 6000 });
  else if (estado === 'error') aviso('No se pudo bajar la actualización. Probá de nuevo en un rato.', { duracion: 6000 });
});
import * as servidor from './servidor.js';
import { mostrarEntrar, salirDeLaCuenta } from './entrar.js';
import { abrirFormulario } from './formularios.js';
import { listaModulos, cargarTodos, cargar, contexto } from './registro.js';
import { navegacion, guardarNavegacion, ordenBarra, ordenPC, MAX_BARRA } from './preferencias.js';
import { seccionInicio } from './ajustes-inicio.js';
import { listarCopias, leerCopia, restaurarCopia } from './copia.js';
import * as molde from './molde.js';

// Secciones de Configuración: [ruta, nombre, ícono].
const SECCIONES = [['perfil', 'Tu perfil y Drive', 'persona'], ['modulos', 'Módulos y menú', 'panel'], ['inicio', 'Inicio', 'inicio'], ['claves', 'Claves', 'llave'], ['equipo', 'Este dispositivo', 'descargar']];
// La sección de la ruta: una de las generales o el id de un módulo (su configuración).
const seccionActual = () => location.hash.replace(/^#\/ajustes\/?/, '').split('/')[0] || 'perfil';
// Los módulos que traen su configuración (contrato configuracion(contenedor, ctx) en registro.js).
const conConfiguracion = async () => (await cargarTodos()).filter(d => typeof d.configuracion === 'function');
conConfiguracion.claves = async () => (await cargarTodos()).filter(d => typeof d.claves === 'function');

// Lo que barra-pc.js dibuja en la columna (PC) y en la barra de arriba (celular).
export const defAjustes = {
  id: 'ajustes', nombre: 'Configuración', icono: 'engranaje', pestañasCel: true,
  async columna() {
    const actual = seccionActual();
    const meta = Object.fromEntries(listaModulos().map(m => [m.id, m]));
    const defs = await conConfiguracion();
    const mods = defs.filter(d => meta[d.id]).map(d => meta[d.id]);
    return {
      contexto: `Versión ${VERSION}`,
      sinFiltros: true,
      grupos: [
        { titulo: 'General', pestañas: SECCIONES.map(([id, nombre, icono]) => ({ id, nombre, icono, href: `#/ajustes/${id}`, activa: actual === id, modo: 'ambos' })) },
        // El módulo abierto muestra sus secciones debajo (Finanzas: Cuentas, Crédito, Gastos…).
        { titulo: 'Cada módulo', pestañas: mods.flatMap(m => {
          const def = defs.find(d => d.id === m.id);
          const subs = actual === m.id ? (def.seccionesConfiguracion || []) : [];
          const sub = location.hash.split('/')[3] || subs[0]?.[0];
          return [{ id: m.id, nombre: m.nombre, icono: m.icono, href: `#/ajustes/${m.id}`, activa: actual === m.id && !subs.length, modo: 'ambos' },
            ...subs.map(([id, nombre]) => ({ id: `${m.id}-${id}`, nombre, nivel: 1, href: `#/ajustes/${m.id}/${id}`, activa: sub === id }))];
        }) },
      ],
    };
  },
};

let pedidoInstalacion = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalacion = e; });

export function pantallaAjustes(contenedor) {
  const seccion = seccionActual();
  // La configuración de un módulo: el módulo la dibuja acá (con el molde), y sigue siendo suya.
  if (!SECCIONES.some(x => x[0] === seccion)) return configuracionDeModulo(contenedor, seccion);
  // Cada parte se dibuja dentro de un panel del molde (su contenido se rehace solo).
  const seccionUsuario = h('div', { class: 'aj-panel' });
  const seccionDrive = h('div', { class: 'aj-panel' });
  const seccionCopias = h('div', { class: 'aj-panel' });
  const seccionDispositivo = h('div', { class: 'aj-panel' });
  const seccionModulos = h('div', { class: 'aj-panel' });
  const seccionBarra = h('div', { class: 'aj-panel' });
  const seccionPC = h('div', { class: 'aj-panel' });
  const seccionIni = h('div', { class: 'aj-panel aj-inicio', id: 'ajustes-inicio' });

  // ── Módulos: visible u oculto, por separado en PC y celular ──
  const NOMBRES = { ajustes: 'Configuración' };
  const ICONOS = { ajustes: 'engranaje' };
  for (const m of listaModulos()) { NOMBRES[m.id] = m.nombre; ICONOS[m.id] = m.icono; }
  const delMenu = () => listaModulos().filter(m => !m.oculto);

  function dibujarModulos() {
    const nav = navegacion();
    const segmento = (id, disp) => {
      const oculto = nav.ocultos[disp].includes(id);
      const elegir = async (ocultar) => {
        if (ocultar === oculto) return;
        nav.ocultos[disp] = ocultar ? [...nav.ocultos[disp], id] : nav.ocultos[disp].filter(x => x !== id);
        await guardarNavegacion(nav);
        aviso(`${NOMBRES[id]} ${ocultar ? 'oculto' : 'visible'} en ${disp === 'pc' ? 'la PC' : 'el celular'}`);
      };
      return h('span', { class: 'seg-vis', role: 'group', 'aria-label': `${NOMBRES[id]} en ${disp === 'pc' ? 'PC' : 'celular'}` },
        h('button', { type: 'button', class: oculto ? '' : 'activo', 'aria-pressed': String(!oculto), onclick: () => elegir(false) }, 'Visible'),
        h('button', { type: 'button', class: oculto ? 'activo oculto' : '', 'aria-pressed': String(oculto), onclick: () => elegir(true) }, 'Oculto'));
    };
    seccionModulos.replaceChildren(
      h('p', { class: 'nota' }, 'Ocultar no borra nada: el módulo sigue guardando sus datos y vuelve tal cual al mostrarlo. Se elige por separado en PC y en celular.'),
      h('div', { class: 'aj-tabla' },
        h('div', { class: 'aj-fila aj-enc' }, h('span', {}), h('span', { class: 'aj-col' }, 'PC'), h('span', { class: 'aj-col' }, 'Celular')),
        delMenu().map(m => h('div', { class: 'aj-fila' },
          h('span', { class: 'aj-nombre' }, icono(m.icono), m.nombre),
          m.id === 'home'
            ? h('span', { class: 'nota aj-siempre' }, 'siempre visible')
            : [h('span', { class: 'aj-col' }, segmento(m.id, 'pc')), h('span', { class: 'aj-col' }, segmento(m.id, 'cel'))]))));
  }

  // ── Barra lateral de la PC: solo el orden (va aparte del celular; Configuración queda siempre abajo) ──
  function dibujarOrdenPC() {
    const nav = navegacion();
    const lista = ordenPC(delMenu().map(m => m.id));
    const guardar = async () => { nav.ordenPC = [...lista]; await guardarNavegacion(nav); };
    const mover = async (i, j) => { [lista[i], lista[j]] = [lista[j], lista[i]]; await guardar(); };
    seccionPC.replaceChildren(
      h('p', { class: 'nota' }, 'El orden de los módulos en la barra de la izquierda de la PC. El celular tiene el suyo, aparte.'),
      h('div', { class: 'aj-tabla' }, lista.map((id, i) => h('div', { class: 'aj-fila' },
        h('span', { class: 'aj-nombre' }, icono(ICONOS[id] || 'ajustes'), NOMBRES[id] || id, nav.ocultos.pc.includes(id) ? h('small', { class: 'nota' }, ' (oculto en la PC)') : null),
        h('span', { class: 'aj-acciones' },
          h('button', { type: 'button', class: 'aj-flecha', 'aria-label': `Subir ${NOMBRES[id]}`, disabled: i === 0, onclick: () => mover(i, i - 1) }, '↑'),
          h('button', { type: 'button', class: 'aj-flecha', 'aria-label': `Bajar ${NOMBRES[id]}`, disabled: i === lista.length - 1, onclick: () => mover(i, i + 1) }, '↓'))))));
  }

  // ── Barra de abajo del celular ──
  function dibujarBarra() {
    const nav = navegacion();
    const todos = [...delMenu().map(m => m.id), 'ajustes'];
    const lista = ordenBarra(todos);
    const ocultoCel = (id) => id !== 'ajustes' && nav.ocultos.cel.includes(id);
    const prendidos = () => lista.filter(x => x.on && !ocultoCel(x.id)).length;
    const guardar = async () => { nav.barra = lista.map(x => ({ id: x.id, on: x.on })); await guardarNavegacion(nav); };
    seccionBarra.replaceChildren(
      h('p', { class: 'nota' }, `Elegí qué aparece y en qué orden. Hasta ${MAX_BARRA}. Si sacás Configuración, la tenés tocando el logo de arriba.`),
      h('div', { class: 'aj-tabla' }, lista.map((x, i) => {
        const oculto = ocultoCel(x.id);
        const fijo = x.id === 'home';
        const lleno = !x.on && prendidos() >= MAX_BARRA;
        return h('div', { class: 'aj-fila' },
          h('span', { class: 'aj-nombre' }, icono(ICONOS[x.id] || 'ajustes'), NOMBRES[x.id] || x.id, oculto ? h('small', { class: 'nota' }, ' (oculto en celular)') : null),
          h('span', { class: 'aj-acciones' },
            h('button', { type: 'button', class: 'aj-flecha', 'aria-label': `Subir ${NOMBRES[x.id]}`, disabled: i === 0, onclick: async () => { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; await guardar(); } }, '↑'),
            h('button', { type: 'button', class: 'aj-flecha', 'aria-label': `Bajar ${NOMBRES[x.id]}`, disabled: i === lista.length - 1, onclick: async () => { [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]]; await guardar(); } }, '↓'),
            h('button', {
              type: 'button', role: 'switch', class: `aj-switch${x.on && !oculto ? ' on' : ''}`, 'aria-checked': String(x.on && !oculto),
              'aria-label': `${NOMBRES[x.id]} en la barra`, disabled: fijo || oculto || lleno,
              title: fijo ? 'Inicio está siempre' : lleno ? `Ya hay ${MAX_BARRA}` : '',
              onclick: async () => { x.on = !x.on; await guardar(); },
            })));
      })));
  }

  // Tu usuario del servidor (Firebase), arriba de Drive.
  function filasServidor(s) {
    const mail = servidor.mailActual();
    const nombre = servidor.nombreActual();
    const filas = [h('dl', { class: 'datos' },
      h('dt', {}, 'Nombre'), h('dd', {}, nombre || (mail ? 'Sin nombre' : '—')),
      h('dt', {}, 'Mail'), h('dd', {}, mail || 'Sin entrar'),
      h('dt', {}, 'Última sincronización'), h('dd', {}, fechaRelativa(s.ultima)),
      h('dt', {}, 'Cambios sin subir'), h('dd', {}, String(s.pendientes)))];
    if (mail) filas.push(h('div', { class: 'botonera' },
      h('button', { class: 'boton', onclick: async () => {
        const r = await abrirFormulario({ titulo: 'Tu nombre', textoGuardar: 'Guardar', campos: [{ id: 'nombre', etiqueta: 'Cómo querés que te llame la app', tipo: 'texto', valor: nombre, requerido: true }] });
        if (!r) return;
        try { await servidor.cambiarNombre(r.nombre); aviso('Nombre guardado'); } catch (e) { aviso(servidor.mensajeError(e)); }
      } }, 'Cambiar nombre'),
      h('button', { class: 'boton', onclick: async () => {
        if (!(await confirmar(`Te mandamos un mail a ${mail} con un link para elegir una contraseña nueva.`, { si: 'Mandar mail' }))) return;
        try { await servidor.recuperarClave(mail); aviso('Listo, revisá tu mail (fijate en spam si no llega).'); } catch (e) { aviso(servidor.mensajeError(e)); }
      } }, 'Cambiar contraseña')));
    if (s.fase === 'error') filas.push(h('p', { class: 'nota error' }, icono('alerta'), ' ', s.error));
    filas.push(h('p', { class: 'nota' }, 'El texto se guarda en tu servidor; fotos y archivos, en Drive.'));
    filas.push(h('div', { class: 'botonera' }, mail
      ? [h('button', { class: 'boton principal', disabled: s.fase === 'sincronizando', onclick: () => sincronizar() }, icono('girar'), s.fase === 'sincronizando' ? 'Sincronizando…' : 'Sincronizar ahora'),
        h('button', { class: 'boton', onclick: () => salirDeLaCuenta() }, 'Salir')]
      : h('button', { class: 'boton principal', onclick: () => mostrarEntrar() }, icono('persona'), 'Entrar')));
    return filas;
  }

  async function dibujarDrive() {
    const s = estadoSync();
    const e = drive.estado();
    const filas = [];

    if (e === 'sin-configurar') {
      filas.push(
        h('p', {}, 'La app todavía no está vinculada a Google. Por ahora todo se guarda solo en este dispositivo.'),
        h('p', { class: 'nota' }, 'Para activarlo hay que completar GOOGLE_CLIENT_ID en js/config.js. Es el próximo paso de la guía.'));
    } else {
      const textoEstado = {
        conectado: 'Conectada',
        desconectado: 'Sin conectar',
      }[e];
      filas.push(h('dl', { class: 'datos' },
        h('dt', {}, 'Cuenta de Google'), h('dd', {}, textoEstado),
        h('dt', {}, 'Carpeta en Drive'), h('dd', {}, CARPETA_DRIVE),
        s.archivos ? [h('dt', {}, 'Archivos sin subir'), h('dd', {}, String(s.archivos))] : null,
      ));
      if (s.fase === 'error') filas.push(h('p', { class: 'nota error' }, icono('alerta'), ' ', s.error));
      if (s.fase === 'sin-internet') filas.push(h('p', { class: 'nota' }, 'Sin internet. Los cambios se suben solos cuando vuelva la conexión.'));

      const botones = h('div', { class: 'botonera' });
      if (e === 'conectado') {
        // "Sincronizar ahora" está una sola vez, en Tu usuario.
        botones.append(
          h('button', {
            class: 'boton', onclick: async () => {
              if (await confirmar('¿Desconectar la cuenta de Google? Tus datos siguen en Drive y en este dispositivo.', { si: 'Desconectar' })) drive.desconectar();
            },
          }, 'Desconectar'));
      } else {
        botones.append(h('button', {
          class: 'boton principal', onclick: async () => {
            try { await drive.conectar(); aviso('Cuenta conectada'); } catch (err) { aviso(err.message); }
          },
        }, icono('nube'), s.ultima ? 'Reconectar' : 'Conectar con Google'));
      }
      filas.push(botones);
    }
    seccionUsuario.replaceChildren(...filasServidor(s));
    seccionDrive.replaceChildren(...filas);
    dibujarCopias(s, e);
  }

  // ── Copias de seguridad: cuándo fue la última y volver a una ──
  let copias = null;   // lista de Drive, se pide al tocar "Ver copias"
  function dibujarCopias(s = estadoSync(), e = drive.estado()) {
    const dias = s.copia ? Math.floor((Date.now() - new Date(`${s.copia}T00:00`).getTime()) / 864e5) : null;
    const cuando = s.copia ? (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`) : 'todavía ninguna en este equipo';
    const filas = [
      h('p', { class: 'nota' }, 'Todos los días queda una copia de todo el texto en Drive › Segundo Cerebro › Copias de seguridad (se guardan las últimas 30).'),
      h('dl', { class: 'datos' }, h('dt', {}, 'Última copia'), h('dd', { class: dias > 2 ? 'aj-estado-mal' : '' }, cuando)),
      dias > 2 ? h('p', { class: 'nota error' }, icono('alerta'), ' Hace más de 2 días que no se hace la copia. Revisá que Drive esté conectado.') : null,
    ];
    if (e !== 'conectado') filas.push(h('p', { class: 'nota' }, 'Conectá Drive para ver tus copias o volver a una.'));
    else if (!copias) filas.push(h('div', { class: 'botonera' }, h('button', { type: 'button', class: 'boton', onclick: verCopias }, 'Ver copias y restaurar')));
    else filas.push(copias.length ? h('div', { class: 'aj-tabla aj-copias' }, copias.slice(0, 30).map(c => h('div', { class: 'aj-fila' },
      h('span', { class: 'aj-nombre' }, fechaLarga(c.fecha)),
      h('button', { type: 'button', class: 'boton chico', onclick: () => restaurar(c) }, 'Restaurar…'))))
      : h('p', { class: 'nota' }, 'Todavía no hay copias en Drive.'));
    seccionCopias.replaceChildren(...filas.filter(Boolean));
  }
  const fechaLarga = (f) => new Date(`${f}T12:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase());
  async function verCopias() {
    try { copias = await listarCopias(); } catch (err) { aviso(`No se pudieron leer las copias: ${err.message}`); copias = null; }
    dibujarCopias();
  }
  async function restaurar(c) {
    let leida;
    try { aviso('Bajando la copia…'); leida = await leerCopia(c.id); } catch (err) { aviso(err.message); return; }
    const NOMBRE = Object.fromEntries(listaModulos().map(m => [m.id, m.nombre]));
    const detalle = Object.entries(leida.porModulo).map(([m, n]) => `${NOMBRE[m] || m}: ${n}`).join(' · ');
    const ok = await confirmar(`¿Volver todo a como estaba el ${fechaLarga(c.fecha).toLowerCase()}? La copia tiene ${leida.total} registros (${detalle}). Lo que cambiaste desde ese día vuelve a como estaba y lo que borraste reaparece; lo que creaste después queda. Antes se guarda una copia de cómo está todo ahora, por las dudas.`, { si: 'Restaurar' });
    if (!ok) return;
    try {
      const n = await restaurarCopia(leida.copia);
      aviso(n ? `Listo: ${n} ${n === 1 ? 'cosa volvió' : 'cosas volvieron'} a como estaban. Se están subiendo al servidor.` : 'Todo ya estaba como en esa copia: no hubo nada que cambiar.', { duracion: 8000 });
      sincronizar();
    } catch (err) { aviso(`No se pudo restaurar: ${err.message}`); }
  }

  // ── Actualizar la app ──
  const botonBuscar = h('button', { type: 'button', class: 'boton chico', onclick: buscarActualizacion }, 'Buscar actualización');
  async function buscarActualizacion() {
    const reg = await navigator.serviceWorker?.getRegistration();
    // Sin copia guardada (p. ej. la app de Android a veces): igual se mira si hay APK nuevo.
    if (!reg) { if (await ofrecerAndroidNueva().catch(() => false)) return; aviso('En este navegador la app no se guarda para usar sin conexión: siempre abre la última versión.'); return; }
    botonBuscar.disabled = true; botonBuscar.textContent = 'Buscando…';
    try {
      await reg.update();
      // Si se está bajando, esperar a que termine.
      const nuevo = reg.installing;
      if (nuevo) await new Promise((ok) => { const ver = () => { if (nuevo.state === 'installed' || nuevo.state === 'redundant') ok(); }; nuevo.addEventListener('statechange', ver); ver(); });
      if (reg.waiting) { aviso('Instalando la versión nueva…'); reg.waiting.postMessage('actualizar'); return; }   // la app se recarga sola
      if (await ofrecerAndroidNueva()) return;
      aviso(`Ya tenés la última versión (${VERSION}).`);
    } catch {
      aviso('No se pudo buscar (¿sin internet?). Probá de nuevo en un rato.');
    } finally {
      botonBuscar.disabled = false; botonBuscar.textContent = 'Buscar actualización';
    }
  }
  // Los cambios en el widget, botones o avisos vienen en un archivo nuevo de la app de Android.
  async function ofrecerAndroidNueva() {
    if (!await android.hayVersionNueva().catch(() => false)) return false;
    const sola = android.seActualizaSola();
    if (await confirmar(sola
      ? 'Hay una versión nueva de la app de Android. La app la baja sola y Android te pregunta "¿Actualizar?". Tus datos no se tocan.'
      : 'Hay una versión nueva de la app de Android. Se baja el archivo y Android te pregunta si la querés instalar. Tus datos no se tocan.', { si: sola ? 'Actualizar' : 'Bajar' })) {
      android.bajarVersionNueva();
    }
    return true;
  }
  // Borra la copia guardada de la app y la vuelve a bajar. Los datos no se tocan.
  async function forzarActualizacion() {
    if (!navigator.onLine) { aviso('Necesitás internet para forzar la actualización.'); return; }
    if (!await confirmar('Se borra la copia guardada de la app y se vuelve a bajar de internet. Tus datos no se tocan.', { si: 'Forzar actualización' })) return;
    try {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await caches.keys()) if (k !== 'sc-imagenes' && k !== 'sc-fuentes' && k !== 'sc-compartido') await caches.delete(k);
    } catch (e) { console.warn(e); }
    location.reload();
  }

  async function dibujarDispositivo() {
    const total = await db.contarRegistros();
    const instalada = matchMedia('(display-mode: standalone)').matches;
    seccionDispositivo.replaceChildren(...[
      h('dl', { class: 'datos' },
        h('dt', {}, 'Registros guardados'), h('dd', {}, String(total)),
        h('dt', {}, 'Módulos instalados'), h('dd', {}, listaModulos().map(m => m.nombre).join(', ')),
        h('dt', {}, 'Identificador'), h('dd', {}, await idDispositivo()),
        h('dt', {}, 'Versión de la app'), h('dd', {}, h('span', { class: 'aj-version' }, VERSION, botonBuscar)),
      ),
      'serviceWorker' in navigator ? h('p', { class: 'aj-forzar' }, h('button', { type: 'button', class: 'aj-link', onclick: forzarActualizacion }, 'Forzar actualización')) : null,
      h('div', { class: 'botonera' },
        !instalada && pedidoInstalacion ? h('button', {
          class: 'boton principal', onclick: async () => {
            pedidoInstalacion.prompt();
            await pedidoInstalacion.userChoice;
            pedidoInstalacion = null;
            dibujarDispositivo();
          },
        }, icono('descargar'), 'Instalar la app') : null,
        h('button', {
          class: 'boton peligro', onclick: async () => {
            const s = estadoSync();
            const aviso1 = s.pendientes
              ? `Hay ${s.pendientes} cambios que todavía no se subieron al servidor y se van a perder.`
              : 'Lo que ya está en el servidor no se toca y vuelve a bajar al entrar.';
            if (!await confirmar(`¿Borrar todos los datos de este dispositivo? ${aviso1}`, { si: 'Borrar datos', peligro: true })) return;
            await db.borrarTodo();
            drive.desconectar();
            location.reload();
          },
        }, 'Borrar datos de este dispositivo')),
    ].filter(Boolean));
  }

  const [seccionApp, quitarApp] = seccionAndroid();
  const { panel, pantalla } = molde;
  const PANELES = {
    perfil: [panel({ titulo: 'Tu usuario', cuerpo: seccionUsuario }), panel({ titulo: 'Google Drive', cuerpo: seccionDrive }), panel({ titulo: 'Copias de seguridad', cuerpo: seccionCopias })],
    modulos: [panel({ titulo: 'Módulos', cuerpo: seccionModulos }), panel({ titulo: 'Orden en la barra de la PC', cuerpo: seccionPC }), panel({ titulo: 'Barra de abajo del celular', cuerpo: seccionBarra })],
    inicio: [panel({ titulo: 'Memento mori', cuerpo: seccionIni, alto: 2 })],
    equipo: [panel({ titulo: 'Este dispositivo', cuerpo: seccionDispositivo }), android.esAndroid() ? panel({ titulo: 'App de Android', cuerpo: seccionApp }) : null],
    claves: [],
  };
  contenedor.replaceChildren(pantalla(PANELES[seccion], { clase: 'aj', columnas: seccion === 'inicio' ? 2 : 3, llenar: false }));
  // Claves de servicios: cada módulo que usa una (Gemini, TMDB…) dibuja la suya acá (contrato claves() en registro.js).
  const limpiezas = [];
  // Inicio: los módulos que suman opciones del Inicio (el tiempo) ponen sus paneles acá (configuracionInicio).
  if (seccion === 'inicio') {
    const grilla = contenedor.querySelector('.mo-grilla');
    cargarTodos().then(async (defs) => {
      for (const def of defs.filter(d => typeof d.configuracionInicio === 'function')) {
        const caja = h('div', { class: 'aj-claves' }); grilla.append(caja);
        limpiezas.push(await def.configuracionInicio(caja, contexto(def.id)));
      }
    });
  }
  if (seccion === 'claves') {
    const grilla = contenedor.querySelector('.mo-grilla');
    conConfiguracion.claves().then(async (defs) => {
      if (!defs.length) grilla.append(panel({ titulo: 'Claves', cuerpo: molde.vacio('Ningún módulo usa claves de servicios.') }));
      for (const def of defs) { const caja = h('div', { class: 'aj-claves' }); grilla.append(caja); limpiezas.push(await def.claves(caja, contexto(def.id))); }
    });
  }
  const quitarInicio = seccionInicio(seccionIni);
  dibujarDrive();
  if (drive.configurado()) servidor.usuario().then(() => dibujarDrive()).catch(() => {});
  dibujarModulos();
  dibujarBarra();
  dibujarOrdenPC();
  dibujarDispositivo();

  const quitar = [
    escuchar('sync', dibujarDrive),
    escuchar('sesion', dibujarDrive),
    escuchar('servidor', dibujarDrive),
    escuchar('datos', dibujarDispositivo),
    escuchar('preferencias', () => { dibujarModulos(); dibujarBarra(); dibujarOrdenPC(); }),
  ];
  return () => { quitar.forEach(q => q()); quitarInicio(); quitarApp(); limpiezas.forEach(f => f?.()); };
}

// Configuración › <módulo>: Configuración le presta el lugar y el módulo dibuja sus paneles.
// Si el módulo no existe o no tiene configuración, vuelve a Tu perfil.
function configuracionDeModulo(contenedor, id) {
  let limpiar = null, vivo = true;
  contenedor.replaceChildren(h('p', { class: 'cargando' }, 'Abriendo…'));
  (async () => {
    const def = await cargar(id).catch(() => null);
    if (!vivo) return;
    if (typeof def?.configuracion !== 'function') { location.replace('#/ajustes/perfil'); return; }
    try { limpiar = await def.configuracion(contenedor, contexto(id), location.hash.split('/')[3] || def.seccionesConfiguracion?.[0]?.[0]); } catch (e) { console.error(e); contenedor.replaceChildren(h('p', { class: 'nota error' }, `No se pudo abrir: ${e.message}`)); }
    if (!vivo) limpiar?.();
  })();
  return () => { vivo = false; limpiar?.(); };
}

