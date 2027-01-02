// ─────────────────────────────────────────────────────────────
// Módulo Bandeja: una sola puerta de entrada.
//
// Escribís (o dictás con el micrófono del teclado) lo que se te cruza,
// como te sale. Gemini lo separa en cosas (gasto, tarea, dato de salud del
// bebé, idea, episodio visto) y cada una queda "para confirmar" con su
// destino propuesto. Al confirmar, la Bandeja se la pide al módulo que
// corresponde (nunca guarda en otro módulo por su cuenta):
//   tarea → Tareas 'crear-tarea' · gasto/ingreso/transferencia → Finanzas 'nuevo-movimiento' (abre el
//   formulario ya completo) · bebé → Familia 'familia-salud-agregar' ·
//   idea → Bitácora 'crear-nota' · serie → Bitácora 'filmoteca-visto'.
// Lo que no confirmás queda acá. También muestra los archivos de
// "Para revisar" de la Bitácora, así hay una sola bandeja en toda la app.
//
// Datos: entradas { grupo, texto, tipo, titulo, fecha, hora, importe, de,
//   peso, altura, temporada, episodio, nota, estado: pendiente|guardado|quitado, cuando (ms) }
// La clave de Gemini es la de la Bitácora ('gemini-preguntar').
// ─────────────────────────────────────────────────────────────

const TIPOS = {
  gasto: { nombre: 'Gasto', destino: 'Finanzas', color: 'var(--rojo)' },
  ingreso: { nombre: 'Ingreso', destino: 'Finanzas', color: '#7FC48A' },
  transferencia: { nombre: 'Transferencia', destino: 'Finanzas', color: '#C9A0DC' },
  tarea: { nombre: 'Tarea', destino: 'Tareas', color: 'var(--laton)' },
  bebe: { nombre: 'Salud', destino: 'Familia', color: 'var(--verde)' },
  nota: { nombre: 'Idea', destino: 'Bitácora', color: '#B9A2E0' },
  serie: { nombre: 'Filmoteca', destino: 'Bitácora', color: '#8DB4DC' },
  // Recién anotado, todavía sin ordenar (Gemini lo separa en segundo plano).
  crudo: { nombre: 'Ordenando…', destino: '', color: 'var(--tinta-2)' },
};
// Dónde se escribe: true = caja Anotar arriba del Inicio; false = solo desde Buscar ("Anotar esto").
const CAJA_EN_INICIO = false;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoyISO = () => iso(new Date());
const plata = (n) => `$${Number(n || 0).toLocaleString('es-AR')}`;

function cargarEstilos() {
  if (document.getElementById('estilos-bandeja')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-bandeja', rel: 'stylesheet', href: new URL('./bandeja.css', import.meta.url).href }));
}

// "lunes 28", "hoy", "mañana"…
function fechaLinda(f) {
  if (!f) return '';
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const d = new Date(`${f}T00:00`);
  const dif = Math.round((d - hoy) / 864e5);
  if (dif === 0) return 'hoy';
  if (dif === 1) return 'mañana';
  if (dif === -1) return 'ayer';
  return `${DIAS[d.getDay()]} ${d.getDate()}`;
}
function haceCuanto(ms) {
  const m = Math.round((Date.now() - ms) / 6e4);
  if (m < 60) return m <= 1 ? 'recién' : `hace ${m} min`;
  const hs = Math.round(m / 60);
  if (hs < 24) return `hace ${hs} h`;
  const d = Math.round(hs / 24);
  return `hace ${d} día${d === 1 ? '' : 's'}`;
}
const viejo = (ms) => Date.now() - ms > 7 * 864e5;

// La línea chica debajo del título: lo que la app entendió.
function detalleDe(x, bebe) {
  const p = [];
  if (x.tipo === 'gasto') p.push(plata(x.importe), x.de === 'pareja' ? 'De tu pareja' : 'Tuyo');
  if (x.tipo === 'ingreso' || x.tipo === 'transferencia') p.push(plata(x.importe));
  if (x.tipo === 'bebe') p.push(x.fecha ? '' : 'hoy');
  if (x.tipo === 'serie') p.push(x.temporada && x.episodio ? `T${x.temporada} E${x.episodio} visto` : 'Vista');
  if (x.fecha && (!['gasto', 'ingreso', 'transferencia'].includes(x.tipo) || x.fecha !== hoyISO())) p.push(fechaLinda(x.fecha));
  if (x.hora) p.push(x.hora);
  if (x.nota) p.push(x.nota);
  return p.filter(Boolean).join(' · ');
}

// ── Gemini: de texto libre a una lista de cosas ──
async function interpretar(ctx, texto, { deNotificacion = '', categorias = null } = {}) {
  const hoy = new Date();
  const bebe = await ctx.pedir('familia-bebe').catch(() => 'el bebé');
  const pareja = await ctx.pedir('familia-pareja').catch(() => 'mi pareja');
  const pedido = `Sos el asistente de una app personal en Argentina. Hoy es ${DIAS[hoy.getDay()]} ${hoyISO()}.
El bebé se llama ${bebe} y la pareja ${pareja}. Separá lo que escribió el usuario en cosas sueltas y devolvé SOLO un JSON (sin texto alrededor):
[{"tipo":"gasto|ingreso|transferencia|tarea|bebe|nota|serie","titulo":"corto, con verbo si es tarea","fecha":"AAAA-MM-DD o vacío","hora":"HH:MM o vacío",
"importe":número o 0,"de":"vos|pareja","peso":número o 0,"altura":número o 0,"temporada":número o 0,"episodio":número o 0,"nota":"dato extra corto o vacío"}]
Reglas: ingreso = plata que entró (sueldo, cobré, me pagaron, devolución). transferencia = plata que se pasó entre cuentas ("pasé 50.000 a Mercado Pago", pago de tarjeta, ahorro); titulo = desde/hacia dónde. gasto = algo que se pagó (fecha hoy si no dice; de "pareja" si lo pagó ${pareja}, si no "vos"). tarea = algo para hacer
(fechas relativas → fecha real). bebe = salud de ${bebe}: peso, altura, fiebre, remedio, vacuna (titulo corto, ej. "Fiebre 38 °C"). serie = episodio o película vista
(titulo = nombre de la serie). nota = idea o algo para recordar que no es acción.
${deNotificacion ? `Es una notificación de la app ${deNotificacion}: sacá SOLO gastos, ingresos o transferencias (el comercio o quien te pagó como titulo). Si no es un movimiento de plata (publicidad, código, aviso), devolvé [].\n` : ''}${categorias ? `Agregá "categoria" con el nombre EXACTO de una de estas (o vacío si ninguna encaja seguro). Gastos: ${categorias.gasto.join(', ')}. Ingresos: ${categorias.ingreso.join(', ')}.\n` : ''}Texto: """${texto}"""`;
  const r = await ctx.pedir('gemini-preguntar', { texto: pedido });
  const crudo = (r?.texto || '').replace(/^```(json)?/m, '').replace(/```\s*$/m, '').trim();
  let lista;
  try { lista = JSON.parse(crudo.slice(crudo.indexOf('['), crudo.lastIndexOf(']') + 1)); } catch { throw new Error('Gemini contestó algo que no entendí. Probá de nuevo.'); }
  return (Array.isArray(lista) ? lista : []).filter(x => TIPOS[x?.tipo] && x.titulo);
}

// ── Guardar una cosa en su módulo ──
async function guardarEn(ctx, x) {
  if (x.tipo === 'tarea') { await ctx.pedir('crear-tarea', { titulo: x.titulo, fecha: x.fecha || '', hora: x.hora || '', notas: x.nota || '' }); return 'Tarea creada'; }
  if (['gasto', 'ingreso', 'transferencia'].includes(x.tipo)) {
    // Abre el formulario de Finanzas ya completo (cuenta y categoría las elegís ahí).
    const ok = await ctx.pedir('nuevo-movimiento', { tipo: x.tipo, importe: x.importe || '', descripcion: x.titulo, fecha: x.fecha || hoyISO() });
    return ok ? `${TIPOS[x.tipo].nombre} guardado` : null;   // cerraste el formulario: queda para confirmar
  }
  if (x.tipo === 'bebe') {
    const tipo = x.peso || x.altura ? 'medida' : /vacuna/i.test(x.titulo) ? 'vacuna' : 'visita';
    await ctx.pedir('familia-salud-agregar', { tipo, fecha: x.fecha || hoyISO(), titulo: x.titulo, peso: x.peso, altura: x.altura, nota: x.nota || '' });
    return 'Anotado en su salud';
  }
  if (x.tipo === 'nota') { await ctx.pedir('crear-nota', { titulo: x.titulo, texto: x.nota || x.texto || '' }); return 'Idea guardada en la Bitácora'; }
  if (x.tipo === 'serie') { const t = await ctx.pedir('filmoteca-visto', { titulo: x.titulo, temporada: x.temporada, episodio: x.episodio }); return `${t}: marcado`; }
  return null;
}

// Estado de la pantalla mientras la app está abierta.
const E = { grupo: '', ocupado: false, deAUna: false, editando: '' };

// La lista "Para confirmar" (lo recién anotado arriba, después lo que espera y los archivos de la Bitácora).
// Devuelve { nodo, pintar, cuenta }; se repinta sola cuando cambian los datos (cortar con apagar()).
async function armarLista(ctx, { soloRecien = false } = {}) {
  cargarEstilos();
  const { h } = ctx;
  const col = ctx.datos('entradas');
  const bebe = await ctx.pedir('familia-bebe').catch(() => 'Bebé');

  const res = h('div', { class: 'bj-res' });
  const lista = h('div', { class: 'bj-lista' });
  const cuenta = h('small', { class: 'bj-cuenta' });
  const deAUna = h('button', { type: 'button', class: 'bj-deauna' }, 'Confirmar de a una');

  const esperando = (x) => x.estado === 'pendiente' || x.estado === 'sin-ordenar';
  const pendientes = async () => (await col.listar()).filter(esperando).sort((a, b) => a.cuando - b.cuando);

  // Una tarjeta: tipo y destino, título, lo entendido y Guardar / Cambiar / Quitar.
  const tarjeta = (x, { grande = false, alListo = null } = {}) => {
    const t = TIPOS[x.tipo];
    // Todavía sin ordenar: se ve lo que anotaste y que la app lo está separando (solo se puede quitar).
    if (x.tipo === 'crudo') {
      return h('div', { class: 'bj-item bj-crudo', style: `--c:${t.color}` },
        h('div', { class: 'bj-tipo' }, h('span', {}, 'Ordenando…'), h('span', {}, haceCuanto(x.cuando))),
        h('div', { class: 'bj-tit' }, x.texto.length > 120 ? `${x.texto.slice(0, 120)}…` : x.texto),
        h('div', { class: 'bj-det' }, 'Se separa solo en gasto, tarea, idea… y queda acá para confirmar. Sin internet, apenas vuelva.'),
        h('div', { class: 'bj-acc' }, h('button', { type: 'button', onclick: () => col.actualizar(x.id, { estado: 'quitado' }) }, 'Quitar')));
    }
    const acciones = h('div', { class: 'bj-acc' },
      h('button', { type: 'button', class: 'bj-ok', onclick: async (e) => {
        const b = e.currentTarget;   // después de esperar ya no existe e.currentTarget
        b.disabled = true;
        try {
          const dijo = await guardarEn(ctx, x);
          if (dijo) { await col.actualizar(x.id, { estado: 'guardado' }); ctx.aviso(dijo); alListo?.(); }
          else b.disabled = false;
        } catch (err) { ctx.aviso(err.message || 'No se pudo guardar'); b.disabled = false; }
      } }, grande ? 'Guardar y seguir' : 'Guardar'),
      h('button', { type: 'button', onclick: () => { E.editando = x.id; pintar(); } }, 'Cambiar'),
      grande ? h('button', { type: 'button', onclick: () => alListo?.(true) }, 'Saltar') : h('button', { type: 'button', onclick: async () => { await col.actualizar(x.id, { estado: 'quitado' }); } }, 'Quitar'));
    if (E.editando === x.id) return editor(x);
    return h('div', { class: `bj-item${grande ? ' grande' : ''}${viejo(x.cuando) ? ' viejo' : ''}`, style: `--c:${t.color}` },
      h('div', { class: 'bj-tipo' }, h('span', {}, t.nombre === 'Salud' ? `Salud de ${bebe}` : t.nombre), h('span', {}, `→ ${t.destino}`)),
      h('div', { class: 'bj-tit' }, x.titulo),
      h('div', { class: 'bj-det' }, detalleDe(x, bebe)),
      grande || E.grupo !== x.grupo ? h('div', { class: 'bj-hace' }, `${haceCuanto(x.cuando)} · “${x.texto.length > 60 ? `${x.texto.slice(0, 60)}…` : x.texto}”`) : null,
      acciones);
  };

  // Cambiar: tipo, título y los datos que van con ese tipo. Lo que cambies se guarda en la entrada.
  const editor = (x) => {
    const v = { ...x };
    const campo = (et, k, tipo = 'text') => h('label', { class: 'bj-campo' }, h('span', {}, et),
      h('input', { type: tipo, value: v[k] ?? '', oninput: (e) => { v[k] = tipo === 'number' ? Number(e.target.value) : e.target.value; } }));
    const extra = h('div', { class: 'bj-campos' });
    const dibujarExtra = () => extra.replaceChildren(...{
      gasto: [campo('Importe', 'importe', 'number'), campo('Fecha', 'fecha', 'date')],
      ingreso: [campo('Importe', 'importe', 'number'), campo('Fecha', 'fecha', 'date')],
      transferencia: [campo('Importe', 'importe', 'number'), campo('Fecha', 'fecha', 'date')],
      tarea: [campo('Fecha', 'fecha', 'date'), campo('Hora', 'hora', 'time')],
      bebe: [campo('Peso (kg)', 'peso', 'number'), campo('Altura (cm)', 'altura', 'number'), campo('Fecha', 'fecha', 'date')],
      nota: [campo('Nota', 'nota')],
      serie: [campo('Temporada', 'temporada', 'number'), campo('Episodio', 'episodio', 'number')],
    }[v.tipo]);
    dibujarExtra();
    return h('div', { class: 'bj-item editando', style: `--c:${TIPOS[v.tipo].color}` },
      h('div', { class: 'bj-chips' }, ...Object.entries(TIPOS).map(([k, t]) => h('button', { type: 'button', class: `bj-chip${v.tipo === k ? ' on' : ''}`,
        onclick: (e) => { v.tipo = k; e.currentTarget.parentNode.querySelectorAll('.bj-chip').forEach(b => b.classList.toggle('on', b === e.currentTarget)); dibujarExtra(); } },
      k === 'bebe' ? bebe : t.nombre))),
      campo('Qué es', 'titulo'), extra,
      h('div', { class: 'bj-acc' },
        h('button', { type: 'button', class: 'bj-ok', onclick: async () => { E.editando = ''; const { id, ...resto } = v; await col.actualizar(x.id, resto); } }, 'Listo'),
        h('button', { type: 'button', onclick: () => { E.editando = ''; pintar(); } }, 'Cancelar')));
  };

  const pintar = async () => {
    const todas = await pendientes();
    const archivos = await ctx.pedir('para-revisar-lista').catch(() => []);
    const recien = todas.filter(x => x.grupo === E.grupo);
    const resto = todas.filter(x => x.grupo !== E.grupo);
    const total = todas.length + archivos.length;
    cuenta.textContent = total ? `${total} para confirmar` : '';

    // Lo recién ordenado, debajo de donde escribiste.
    res.replaceChildren(...(recien.length ? [
      h('div', { class: 'bj-dijo' }, `Encontré ${recien.length} ${recien.length === 1 ? 'cosa' : 'cosas'}. Si cerrás sin guardar, quedan acá para confirmar después.`),
      ...recien.map(x => tarjeta(x)),
      recien.length > 1 ? h('button', { type: 'button', class: 'boton bj-todo', onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        for (const x of recien) {
          try { const dijo = await guardarEn(ctx, x); if (dijo) await col.actualizar(x.id, { estado: 'guardado' }); } catch (err) { ctx.aviso(err.message); }
        }
        ctx.aviso('Listo');
      } }, 'Guardar todo') : null,
    ] : []));

    // En la ventanita del celular (widget, Compartir) solo se ve lo recién anotado.
    if (soloRecien) { lista.replaceChildren(); deAUna.hidden = true; return; }

    // "Confirmar de a una": una sola cosa grande por vez, hasta dejarla en cero.
    if (E.deAUna) {
      const cola = [...todas];
      if (!cola.length) { E.deAUna = false; }
      else {
        const x = cola[0];
        lista.replaceChildren(h('div', { class: 'bj-dijo' }, `1 de ${cola.length}`),
          tarjeta(x, { grande: true, alListo: async (saltar) => { if (saltar) await col.actualizar(x.id, { cuando: Date.now() }); } }),
          h('button', { type: 'button', class: 'bj-link', onclick: () => { E.deAUna = false; pintar(); } }, 'Ver la lista'));
        deAUna.hidden = true;
        return;
      }
    }
    deAUna.hidden = !resto.length;
    deAUna.onclick = () => { E.deAUna = true; E.grupo = ''; pintar(); };
    lista.replaceChildren(...(!resto.length && !archivos.length
      ? [h('p', { class: 'bj-vacio' }, recien.length ? 'Nada más esperando.' : 'Bandeja en cero. No queda nada por confirmar.')]
      : [
        resto.length ? h('h3', { class: 'bj-sub' }, 'Anotadas') : null,
        ...resto.map(x => tarjeta(x)),
        archivos.length ? h('h3', { class: 'bj-sub' }, 'Archivos de la Bitácora') : null,
        ...archivos.map(a => h('a', { class: `bj-item bj-arch${a.creado && viejo(a.creado) ? ' viejo' : ''}`, href: '#/bitacora/pendientes', style: '--c:#B9A2E0' },
          h('div', { class: 'bj-tipo' }, h('span', {}, 'Archivo'), h('span', {}, a.creado ? haceCuanto(a.creado) : 'en Para revisar')),
          h('div', { class: 'bj-tit' }, a.titulo),
          h('div', { class: 'bj-det' }, a.donde ? `→ ${a.donde}` : '→ falta elegir carpeta'))),
      ]));
  };

  const nodo = h('div', { class: 'bj bj-panel' }, deAUna, res, lista);
  await pintar();
  const apagar = ctx.alCambiarDatos?.(() => pintar());
  return { nodo, pintar, cuenta, apagar };
}

// Lo que escribiste → Gemini → cosas "para confirmar" (todas del mismo grupo). Si Gemini no anda, no se pierde: queda como idea.
async function ordenarTexto(ctx, t) {
  // Se guarda al instante tal cual lo escribiste/dictaste y se ordena en segundo plano: no hay que esperar a Gemini.
  E.grupo = await guardarSinOrdenar(ctx, t); E.deAUna = false;
  ordenarPendientes(ctx).catch(e => console.warn('Bandeja:', e));
}

async function guardarSinOrdenar(ctx, t) {
  const grupo = `g${Date.now()}`;
  await ctx.datos('entradas').crear({ tipo: 'crudo', titulo: t.slice(0, 80), texto: t, grupo, estado: 'sin-ordenar', cuando: Date.now() });
  return grupo;
}

// Ordena lo que quedó "sin ordenar" (de este equipo o de otro): Gemini lo separa y cada cosa queda para confirmar,
// con el mismo grupo. Si Gemini no anda, se deja como está y se reintenta la próxima vez (al abrir la app,
// cuando vuelve internet o en el segundo plano de Android). Devuelve cuántos ordenó.
let ordenando = null;
const RECLAMO = 3 * 60_000;   // si otro equipo lo está ordenando hace menos de esto, se lo deja
function ordenarPendientes(ctx) {
  if (ordenando) return ordenando;
  ordenando = (async () => {
    const col = ctx.datos('entradas');
    let n = 0;
    try {
      const yo = `${navigator.userAgent.length}-${Math.random().toString(36).slice(2, 7)}`;
      const crudos = (await col.listar()).filter(x => x.estado === 'sin-ordenar' && !(x.reclamo && Date.now() - x.reclamo < RECLAMO))
        .sort((a, b) => a.cuando - b.cuando);
      if (!crudos.length || !(await ctx.pedir('gemini-hay-clave').catch(() => false))) return 0;
      for (const x of crudos) {
        // Se marca "lo ordeno yo" antes de llamar a Gemini, así otro equipo abierto no lo duplica.
        await col.actualizar(x.id, { reclamo: Date.now(), reclamoDe: yo });
        if (x.origen === 'notificacion') {
          // Llegó por notificación (Android lo subió sin ordenar): solo plata, y "Directo a Finanzas" si así se eligió.
          try { await anotarNotificaciones(ctx, [{ app: x.app, texto: x.mensaje || x.texto, cuando: x.cuando, modo: x.modo, cuenta: x.cuenta }], { grupo: x.grupo }); }
          catch (e) { console.warn('Bandeja: notificación', e); await col.actualizar(x.id, { reclamo: 0 }); break; }
          await col.actualizar(x.id, { estado: 'ordenado' }); n++;
          continue;
        }
        let cosas;
        try { cosas = await interpretar(ctx, x.texto); } catch (e) { console.warn('Bandeja: Gemini', e); await col.actualizar(x.id, { reclamo: 0 }); break; }
        if (!cosas.length) cosas = [{ tipo: 'nota', titulo: x.texto.slice(0, 80), nota: x.texto }];
        for (const c of cosas) await col.crear({ ...c, grupo: x.grupo, texto: x.texto, estado: 'pendiente', cuando: x.cuando });
        await col.actualizar(x.id, { estado: 'ordenado' });
        n++;
      }
    } finally { ordenando = null; }
    return n;
  })();
  return ordenando;
}

// Notificaciones de las apps elegidas (Android): cada una se ordena sola; si no es plata, no se anota.
// Si Gemini no anda, queda como idea con el texto, para no perderla.
async function anotarNotificaciones(ctx, lista = [], { grupo: grupoFijo = '' } = {}) {
  const col = ctx.datos('entradas');
  let n = 0;
  for (const x of lista) {
    const t = String(x?.texto || '').trim();
    if (!t) continue;
    const grupo = grupoFijo || `n${x.cuando || Date.now()}`, cuando = Number(x.cuando) || Date.now(), texto = `${x.app}: ${t}`;
    try {
      if (!(await ctx.pedir('gemini-hay-clave').catch(() => false))) throw new Error('sin clave');
      // "Directo a Finanzas" (elegido por app en Configuración): se pasan las categorías para que Gemini elija una.
      const directo = x.modo === 'finanzas' && x.cuenta;
      let categorias = null;
      if (directo) {
        const r = await ctx.pedir('metas-cuentas').catch(() => null);
        if (r) categorias = { gasto: r.categorias.filter(c => c.tipo !== 'ingreso').map(c => c.nombre), ingreso: r.categorias.filter(c => c.tipo === 'ingreso').map(c => c.nombre) };
      }
      const cosas = (await interpretar(ctx, t, { deNotificacion: x.app || 'del banco', categorias })).filter(c => ['gasto', 'ingreso', 'transferencia'].includes(c.tipo));
      for (const c of cosas) {
        let estado = 'pendiente';
        if (directo && c.tipo !== 'transferencia') {
          // Si la cuenta o la categoría no encajan, no se inventa: queda para confirmar en la lupa.
          const id = await ctx.pedir('crear-movimiento-directo', { tipo: c.tipo, importe: c.importe, descripcion: c.titulo, fecha: c.fecha || '', cuentaId: x.cuenta, categoria: c.categoria || '', de: c.de }).catch(() => null);
          if (id) estado = 'guardado';
        }
        await col.crear({ ...c, grupo, texto, origen: 'notificacion', estado, cuando }); n++;
      }
    } catch (e) {
      if (grupoFijo) throw e;   // ya está guardada sin ordenar: se reintenta después
      await col.crear({ tipo: 'nota', titulo: texto.slice(0, 80), nota: texto, grupo, texto, origen: 'notificacion', estado: 'pendiente', cuando }); n++;
    }
  }
  return n;
}

// El panel al costado del Inicio con la lista. Uno solo por Inicio dibujado.
let lado = null;
async function abrirLista(ctx, anfitrion) {
  if (!lado || lado.anfitrion !== anfitrion) {
    lado?.apagar?.();
    const det = ctx.molde.detalle({ clave: 'bandeja', titulo: 'Para confirmar', etiqueta: 'Para confirmar', alCerrar: () => { lado?.apagar?.(); lado = null; E.grupo = ''; } });
    lado = { det, anfitrion };
  }
  const L = await armarLista(ctx);
  lado.apagar?.(); lado.apagar = L.apagar;
  lado.det.cuerpo.replaceChildren(L.nodo);
  lado.det.abrir(anfitrion);
}

// La caja "Anotar" del Inicio: un renglón que crece al escribir. Enter ordena (Shift+Enter, renglón nuevo).
function cajaAnotar(ctx, anfitrion) {
  const { h } = ctx;
  const texto = h('textarea', { class: 'bj-texto', rows: 1, placeholder: 'Anotá lo que sea: un gasto, una tarea, algo de Axel, una idea…', 'aria-label': 'Anotar' });
  const ordenar = h('button', { type: 'button', class: 'bj-ordenar', 'aria-label': 'Ordenar', title: 'Ordenar (Enter)' }, ctx.icono('enviar'));
  const crecer = () => { texto.style.height = 'auto'; texto.style.height = `${Math.min(texto.scrollHeight, 140)}px`; };
  ordenar.onclick = async () => {
    const t = texto.value.trim();
    if (!t || E.ocupado) return;
    E.ocupado = true; ordenar.disabled = true; caja.classList.add('pensando');
    try { await ordenarTexto(ctx, t); texto.value = ''; crecer(); await abrirLista(ctx, anfitrion); }
    finally { E.ocupado = false; ordenar.disabled = false; caja.classList.remove('pensando'); }
  };
  texto.oninput = crecer;
  texto.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ordenar.click(); } };
  const caja = h('div', { class: 'bj-caja bj-linea' }, ctx.icono('mas'), texto, ordenar);
  return caja;
}

// ── Ventanita "Anotar" (widget, botón del panel y Compartir de Android) ──
// Escribís o dictás y se guarda al instante; se ordena en segundo plano y queda en la lupa para confirmar.
// dictar: función de la app de Android (o null) que devuelve lo que entendió; empezarDictando: el micrófono del widget.
// Devuelve true si se anotó algo.
function ventanaAnotar(ctx, { texto: inicial = '', dictar = null, empezarDictando = false } = {}) {
  cargarEstilos();
  const { h } = ctx;
  return new Promise((listo) => {
    let anoto = false;
    const texto = h('textarea', { class: 'bj-texto', rows: 3, placeholder: 'Un gasto, una tarea, algo de Axel, una idea…', 'aria-label': 'Anotar' });
    texto.value = inicial;
    const guardar = h('button', { type: 'button', class: 'boton primario bj-ordenar-v' }, 'Guardar');
    const mic = dictar ? h('button', { type: 'button', class: 'boton bj-mic', 'aria-label': 'Dictar' }, ctx.icono('mic'), h('span', {}, 'Dictar')) : null;
    const cancelar = h('button', { type: 'button', class: 'boton bj-v-listo' }, 'Cancelar');
    const dlg = h('dialog', { class: 'bj-ventana' },
      h('div', { class: 'bj-v-cab' }, h('h2', {}, 'Anotar'), h('small', {}, 'Se guarda al toque; la app lo ordena sola y queda en la lupa para confirmar.')),
      h('div', { class: 'bj-caja' }, texto, h('div', { class: 'bj-fila' }, mic || h('span'), guardar)),
      h('div', { class: 'bj-v-pie' }, cancelar));
    dlg.addEventListener('close', () => { dlg.remove(); listo(anoto); });
    cancelar.onclick = () => dlg.close();
    // Guardar no espera a Gemini: queda "sin ordenar" y se ordena en segundo plano.
    guardar.onclick = async () => {
      const t = texto.value.trim();
      if (!t || anoto) return;
      guardar.disabled = true;
      await guardarSinOrdenar(ctx, t);
      anoto = true;
      ctx.aviso('Anotado ✓');
      setTimeout(() => dlg.close(), 500);
    };
    const escuchar = async () => {
      if (!dictar) return;
      mic.disabled = true; mic.lastChild.textContent = 'Escuchando…';
      let dicho = '';
      try { dicho = await dictar(); } finally { mic.disabled = false; mic.lastChild.textContent = 'Dictar'; }
      if (dicho === null) { ctx.aviso('Este celular no tiene dictado por voz. Usá el micrófono del teclado.'); return; }
      if (!dicho) { if (empezarDictando && !texto.value.trim()) dlg.close(); return; }   // cancelaste el dictado del widget
      texto.value = texto.value.trim() ? `${texto.value.trim()} ${dicho}` : dicho;
      // Micrófono del widget: lo dictado queda en la caja para revisarlo y tocar Guardar (no se guarda solo).
    };
    if (mic) mic.onclick = escuchar;
    texto.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); guardar.click(); } };
    document.body.append(dlg);
    dlg.showModal();
    if (empezarDictando && dictar) escuchar();
    else setTimeout(() => texto.focus(), 50);
  });
}

// Si alguien entra a #/bandeja (enlace viejo, búsqueda), va al Inicio con la lista abierta.
async function pantalla(contenedor, ctx) {
  try { sessionStorage.setItem('bandeja-abrir', '1'); } catch {}
  ctx.navegar('');
}

export default {
  id: 'bandeja',
  nombre: 'Bandeja',

  // No va en el menú (oculto en js/modulos.js): vive en el Inicio.
  pantalla,

  // En el Inicio: la caja Anotar arriba y el aviso "N para confirmar" (abre la lista al costado).
  panelesPC(ctx) {
    const { h } = ctx;
    return [{
      lugar: 'anotar',
      dibujar(cont, { anfitrion } = {}) {
        cargarEstilos();
        if (!CAJA_EN_INICIO) { cont.hidden = true; return null; }
        cont.replaceChildren(cajaAnotar(ctx, anfitrion));
        return () => { lado?.apagar?.(); lado = null; };
      },
    }, {
      lugar: 'aviso',
      async dibujar(cont, { mostrar, anfitrion } = {}) {
        cargarEstilos();
        // En el celular no hay botón: lo pendiente aparece al tocar la lupa (vacioBusqueda), como pidió Matías.
        const enCelular = matchMedia('(max-width: 899px)').matches;
        const pintar = async () => {
          const n = enCelular ? 0 : (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente' || x.estado === 'sin-ordenar').length
            + ((await ctx.pedir('para-revisar-lista').catch(() => [])) || []).length;
          if (!n) { mostrar?.(false); cont.replaceChildren(); return; }
          mostrar?.(true);
          cont.replaceChildren(h('button', { type: 'button', class: 'ip-bt p bj-aviso', onclick: () => abrirLista(ctx, anfitrion) }, h('b', { class: 'bj-num' }, String(n)), 'para confirmar'));
        };
        await pintar();
        // Llegaste desde Buscar › Anotar (o un enlace a #/bandeja): la lista se abre sola.
        let abrir = false; try { abrir = sessionStorage.getItem('bandeja-abrir') === '1'; sessionStorage.removeItem('bandeja-abrir'); } catch {}
        if (abrir) setTimeout(() => abrirLista(ctx, anfitrion), 200);
        return ctx.alCambiarDatos?.(() => pintar());
      },
    }];
  },

  // Avisa cuántas cosas hay para confirmar (el numerito de la lupa lo pinta la búsqueda).
  alIniciar(ctx) {
    const contar = async () => {
      const n = (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente' || x.estado === 'sin-ordenar').length
        + ((await ctx.pedir('para-revisar-lista').catch(() => [])) || []).length;
      window.dispatchEvent(new CustomEvent('bandeja-cuenta', { detail: n }));
    };
    setTimeout(contar, 300);
    // Lo anotado sin ordenar (en el celular, en otro equipo o sin internet) se ordena al abrir y al volver internet.
    setTimeout(() => ordenarPendientes(ctx).catch(() => {}), 2500);
    addEventListener('online', () => ordenarPendientes(ctx).catch(() => {}));
    ctx.alCambiarDatos?.(contar);
    ctx.alCambiarDatosDe?.('bitacora', contar);
    // Llegó algo sin ordenar (del celular, de una notificación): este equipo lo ordena si está abierto.
    let espera = 0;
    ctx.alCambiarDatos?.(() => { clearTimeout(espera); espera = setTimeout(() => ordenarPendientes(ctx).catch(() => {}), 1500); });
  },

  // Buscar sin escribir nada: arriba, lo que falta confirmar. Tocar algo abre la lista completa al costado del Inicio.
  async vacioBusqueda(cont, ctx, { cerrar } = {}) {
    cargarEstilos();
    const { h } = ctx;
    const anotadas = (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente' || x.estado === 'sin-ordenar').sort((a, b) => b.cuando - a.cuando);
    const archivos = (await ctx.pedir('para-revisar-lista').catch(() => [])) || [];
    const total = anotadas.length + archivos.length;
    if (!total) return;
    const abrir = (deAUna = false) => { E.deAUna = deAUna; E.grupo = ''; cerrar?.(); try { sessionStorage.setItem('bandeja-abrir', '1'); } catch {} location.hash = '#/bandeja'; };
    const fila = (color, tipo, titulo, der) => h('button', { type: 'button', class: 'bq-r bj-bq', style: `--c:${color}`, onclick: () => abrir() },
      h('i', { class: 'bj-bq-pto' }), h('span', {}, h('b', {}, titulo), h('small', {}, tipo)), der ? h('small', { class: 'bj-bq-der' }, der) : null);
    const filas = [
      ...anotadas.map(x => fila(TIPOS[x.tipo]?.color, `${TIPOS[x.tipo]?.nombre || ''}${x.origen === 'notificacion' ? ` · aviso de ${String(x.texto || '').split(':')[0]}` : ''}`, x.titulo, x.importe ? plata(x.importe) : haceCuanto(x.cuando))),
      ...archivos.map(a => fila('#B9A2E0', 'Archivo de la Bitácora', a.titulo, '')),
    ];
    const max = 5;
    cont.replaceChildren(h('section', { class: 'bj-bq-sec' },
      h('h4', {}, `Para confirmar · ${total}`, h('button', { type: 'button', onclick: () => abrir(true) }, 'Confirmar de a una ›')),
      ...filas.slice(0, max),
      filas.length > max ? h('button', { type: 'button', class: 'bj-bq-mas', onclick: () => abrir() }, `Ver las ${filas.length} ›`) : null));
  },

  acciones: {
    // anotar-ventana { texto, dictar, empezarDictando } → la ventanita Anotar (la usa la app de Android). Devuelve true si se anotó algo.
    'anotar-ventana': (datos, ctx) => ventanaAnotar(ctx, datos || {}),
    // anotar-notificaciones { lista: [{ app, texto, cuando }] } → gastos/ingresos de las notificaciones, para confirmar. Devuelve cuántos.
    'anotar-notificaciones': ({ lista = [] } = {}, ctx) => anotarNotificaciones(ctx, lista),
    // ordenar-pendientes → ordena lo anotado sin ordenar (lo usa el segundo plano de Android). Devuelve cuántos.
    'ordenar-pendientes': (_, ctx) => ordenarPendientes(ctx),
  },

  // Captura rápida (Buscar › Anotar esto, botón Anotar de Android): se ordena y se abre la lista en el Inicio.
  async capturar(texto, ctx) {
    await ordenarTexto(ctx, texto);
    try { sessionStorage.setItem('bandeja-abrir', '1'); } catch {}
    location.hash = '#/bandeja';
  },

  // Búsqueda general: lo que está esperando en la Bandeja.
  async buscar(texto, ctx, { coincide }) {
    return (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente' && (coincide(x.titulo) || coincide(x.texto)))
      .map(x => ({ grupo: 'Bandeja', icono: 'mensaje', titulo: x.titulo, sub: `${TIPOS[x.tipo]?.nombre || ''} para confirmar`, abrir: () => ctx.navegar('bandeja') }));
  },
};
