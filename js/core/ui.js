// ─────────────────────────────────────────────────────────────
// Herramientas de interfaz compartidas: crear elementos, íconos,
// avisos cortos y ventanas de confirmación.
// ─────────────────────────────────────────────────────────────

// h('button', { class: 'boton', onclick: fn }, 'Texto')
export function h(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

// Íconos de trazo, dibujados a mano para no depender de nada externo.
const TRAZOS = {
  // Mancuerna (0.73, días de entrenar en Salud).
  pesa: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  salud: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M8.5 12h2l1-2 1.5 4 1-2h1.5"/>',
  reloj: '<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.5M10 3h4"/>',
  casa: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><circle cx="12" cy="14" r="1.8"/>',
  plato: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
  mensaje: '<path d="M5 18.5 6.2 15A7 7 0 1 1 9 17.8z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  bandeja: '<path d="M4 13h4l1.5 2.5h5L16 13h4"/><path d="M6.5 5h11L20 13v6H4v-6z"/>',
  inicio: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
  habitos: '<circle cx="12" cy="12" r="8"/><path d="m8.5 12 2.5 2.5 4.5-5"/><path d="M12 2.5v1.5"/>',
  calendario: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  tareas: '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  finanzas: '<rect x="3.5" y="6" width="17" height="12" rx="2.5"/><path d="M3.5 10h17"/><path d="M7 14.5h3"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  nube: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11 3.5 3.5 0 0 0 7 18Z"/>',
  'nube-check': '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11 3.5 3.5 0 0 0 7 18Z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>',
  'nube-off': '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11 3.5 3.5 0 0 0 7 18Z"/><path d="M4 4l16 16"/>',
  girar: '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4v4h-4"/>',
  bitacora: '<path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3Z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M9 8.5h6"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  resumen: '<path d="M5 19V11M10 19V5M15 19v-6M20 19V8"/>',
  pelicula: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4"/>',
  meta: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.6"/>',
  enviar: '<path d="M5 12h13"/><path d="m13 7 5 5-5 5"/>',
  filtro: '<path d="M4 5h16l-6 7v6l-4 2v-8z"/>',
  engranaje: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  persona: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  salir: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 16l4-4-4-4M19 12H9"/>',
  panel: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M9 4v16"/>',
  alerta: '<path d="M12 4 3 19h18L12 4Z"/><path d="M12 10v4M12 16.5v.5"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  descargar: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/>',
  llave: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2M14 9l2 2"/>',
  compras: '<path d="M3.5 4.5h2l2.3 10.5h9.9l2.3-7.5H6.4"/><circle cx="9" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',
  punto: '<circle cx="12" cy="12" r="3"/>',
  menos: '<path d="M6 12h12"/>',
  'flecha-izq': '<path d="m15 6-6 6 6 6"/>',
  'flecha-der': '<path d="m9 6 6 6-6 6"/>',
};

export function icono(nombre, clase = 'icono') {
  const span = document.createElement('span');
  span.className = clase;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${TRAZOS[nombre] || TRAZOS.punto}</svg>`;
  return span;
}

// Aviso corto abajo de la pantalla. Opcional: un botón de acción.
export function aviso(texto, { accion, alTocar, duracion = 3500 } = {}) {
  const zona = document.getElementById('avisos');
  while (zona.children.length >= 2) zona.firstElementChild.remove();   // como máximo dos a la vista
  const el = h('div', { class: 'aviso', role: 'status' }, h('span', {}, texto));
  if (accion) el.append(h('button', { class: 'aviso-accion', onclick: () => { alTocar?.(); el.remove(); } }, accion));
  zona.append(el);
  if (duracion) setTimeout(() => el.remove(), duracion);
  return el;
}

// Ventana de confirmación. Devuelve true o false.
export function confirmar(texto, { si = 'Confirmar', no = 'Cancelar', peligro = false } = {}) {
  return new Promise((ok) => {
    const dlg = h('dialog', { class: 'hoja' },
      h('p', { class: 'hoja-texto' }, texto),
      h('div', { class: 'hoja-botones' },
        h('button', { class: 'boton', value: 'no', onclick: () => dlg.close('no') }, no),
        h('button', { class: peligro ? 'boton peligro' : 'boton principal', onclick: () => dlg.close('si') }, si),
      ),
    );
    dlg.addEventListener('close', () => { ok(dlg.returnValue === 'si'); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function fechaRelativa(ms) {
  if (!ms) return 'nunca';
  const seg = Math.round((Date.now() - ms) / 1000);
  if (seg < 60) return 'recién';
  if (seg < 3600) return `hace ${Math.round(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.round(seg / 3600)} h`;
  return new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Ventanita para escribir un nombre. Devuelve el texto o null si cancela.
export function pedirNombre(titulo, { placeholder = '', si = 'Agregar', valor = '' } = {}) {
  return new Promise((ok) => {
    const entrada = h('input', { type: 'text', class: 'hoja-entrada', placeholder, value: valor, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': titulo });
    const dlg = h('dialog', { class: 'hoja' },
      h('p', { class: 'hoja-texto' }, titulo), entrada,
      h('div', { class: 'hoja-botones' },
        h('button', { type: 'button', class: 'boton', onclick: () => dlg.close('no') }, 'Cancelar'),
        h('button', { type: 'button', class: 'boton principal', onclick: () => dlg.close('si') }, si)));
    entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dlg.close('si'); } });
    dlg.addEventListener('close', () => { const t = entrada.value.trim(); ok(dlg.returnValue === 'si' && t ? t : null); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    entrada.focus();
  });
}

// Suma "+ Nuevo…" al final de un desplegable: pide el nombre, lo crea (crear
// devuelve el valor nuevo) y lo deja elegido, sin salir del formulario.
// Lo de cada lista lo decide el módulo; esto es solo el gesto común.
export function conNuevo(select, { texto = '+ Nuevo…', titulo = 'Nombre', placeholder = '', crear }) {
  const NUEVO = '@nuevo-en-lista';
  select.append(h('option', { value: NUEVO }, texto));
  let anterior = select.value === NUEVO ? '' : select.value;
  // En captura: el módulo no llega a ver el valor "@nuevo" en su propio onchange.
  select.addEventListener('change', async (e) => {
    if (select.value !== NUEVO) { anterior = select.value; return; }
    e.stopImmediatePropagation();
    select.value = anterior;
    const nombre = await pedirNombre(titulo, { placeholder });
    if (!nombre) return;
    const valor = await crear(nombre);
    if (valor == null || valor === '') return;
    if (![...select.options].some(o => o.value === String(valor))) {
      select.insertBefore(h('option', { value: valor }, nombre), select.querySelector(`option[value="${NUEVO}"]`));
    }
    select.value = anterior = String(valor);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, true);
  return select;
}
