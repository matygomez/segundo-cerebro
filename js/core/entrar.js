// ─────────────────────────────────────────────────────────────
// Pantalla para entrar con tu mail y contraseña (una vez por equipo).
// Aparece encima de la app si este equipo todavía no entró.
// ─────────────────────────────────────────────────────────────

import { entrar, salir, mensajeError, recuperarClave } from './servidor.js';
import { sincronizar } from './sincronizacion.js';
import { pendientesServidor } from './datos.js';
import * as db from './db.js';
import * as drive from './drive.js';
import { h, aviso, confirmar } from './ui.js';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Salir de la cuenta en este equipo: primero se sube lo pendiente; después se
// borran tus datos de acá y se desconecta Drive, así nadie más los ve.
// Todo sigue en el servidor y vuelve a bajar cuando entres de nuevo.
export async function salirDeLaCuenta() {
  if (!(await confirmar('¿Salir de tu cuenta en este equipo? Se borran tus datos de este equipo (siguen en el servidor) y se desconecta Drive.', { si: 'Salir' }))) return;
  aviso('Subiendo lo último antes de salir…');
  await Promise.race([sincronizar(), esperar(15_000)]).catch(() => {});
  const sinSubir = (await pendientesServidor()).length + (await db.listarArchivos()).length;
  if (sinSubir && !(await confirmar(`Hay ${sinSubir} ${sinSubir === 1 ? 'cambio que no se pudo' : 'cambios que no se pudieron'} subir (¿sin internet?). Si salís ahora se pierden.`, { si: 'Salir igual', peligro: true }))) return;
  try { await salir(); } catch (e) { console.warn(e); }
  drive.desconectar();
  await db.borrarTodo();
  try { await caches.delete('sc-imagenes'); } catch { /* sin copias de imágenes */ }
  location.reload();
}

export function mostrarEntrar() {
  if (document.querySelector('.entrar')) return;
  const mail = h('input', { type: 'email', name: 'mail', autocomplete: 'username', required: true, placeholder: 'tu@mail.com' });
  const clave = h('input', { type: 'password', name: 'clave', autocomplete: 'current-password', required: true });
  const error = h('p', { class: 'entrar-error', role: 'alert', hidden: true });
  const boton = h('button', { type: 'submit', class: 'boton principal' }, 'Entrar');
  // Sin internet no se puede entrar la primera vez: se puede seguir usando la app
  // en este equipo y entrar después (los cambios esperan para subirse).
  const sinRed = h('p', { class: 'entrar-nota' }, 'Sin internet. Para entrar necesitás conexión; podés seguir y entrar más tarde.');
  const despues = h('button', { type: 'button', class: 'boton', onclick: () => cerrar() }, 'Seguir sin entrar');
  const olvido = h('button', { type: 'button', class: 'entrar-olvido', onclick: async () => {
    error.hidden = true;
    try { await recuperarClave(mail.value); aviso('Te mandamos un mail para elegir una contraseña nueva.'); }
    catch (err) { error.textContent = mensajeError(err); error.hidden = false; }
  } }, '¿Te olvidaste la contraseña?');
  const red = () => { sinRed.hidden = despues.hidden = navigator.onLine; };

  const form = h('form', {
    class: 'entrar-caja', onsubmit: async (e) => {
      e.preventDefault();
      boton.disabled = true; boton.textContent = 'Entrando…'; error.hidden = true;
      try {
        await entrar(mail.value, clave.value);
        cerrar();
        aviso('Listo, entraste. Tus datos se están subiendo al servidor.');
        sincronizar();
      } catch (err) {
        error.textContent = mensajeError(err);
        error.hidden = false;
      } finally {
        boton.disabled = false; boton.textContent = 'Entrar';
      }
    },
  },
  h('span', { class: 'marca-cuad entrar-logo', 'aria-hidden': 'true' }, h('span', { class: 'marca-signo' })),
  h('h1', {}, 'Entrá a tu Cerebro'),
  h('p', { class: 'entrar-nota' }, 'Con tu mail y contraseña. Se pide una sola vez en cada equipo.'),
  h('label', {}, h('span', {}, 'Mail'), mail),
  h('label', {}, h('span', {}, 'Contraseña'), clave),
  error, boton, olvido, sinRed, despues);

  const capa = h('div', { class: 'entrar', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Entrar' }, form);
  function cerrar() {
    window.removeEventListener('online', red);
    window.removeEventListener('offline', red);
    capa.remove();
  }
  window.addEventListener('online', red);
  window.addEventListener('offline', red);
  red();
  document.body.append(capa);
  mail.focus();
}
