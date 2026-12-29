// ─────────────────────────────────────────────────────────────
// Módulo Bandeja: una sola puerta de entrada.
//
// Escribís (o dictás con el micrófono del teclado) lo que se te cruza,
// como te sale. Gemini lo separa en cosas (gasto, tarea, dato de salud del
// bebé, idea, episodio visto) y cada una queda "para confirmar" con su
// destino propuesto. Al confirmar, la Bandeja se la pide al módulo que
// corresponde (nunca guarda en otro módulo por su cuenta):
//   tarea → Tareas 'crear-tarea' · gasto → Finanzas 'nuevo-gasto' (abre el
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
  tarea: { nombre: 'Tarea', destino: 'Tareas', color: 'var(--laton)' },
  bebe: { nombre: 'Salud', destino: 'Familia', color: 'var(--verde)' },
  nota: { nombre: 'Idea', destino: 'Bitácora', color: '#B9A2E0' },
  serie: { nombre: 'Filmoteca', destino: 'Bitácora', color: '#8DB4DC' },
};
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
  if (x.tipo === 'gasto') p.push(plata(x.importe), { vos: 'Tuyo', pareja: 'De tu pareja', familia: 'Familiar' }[x.de] || 'Tuyo');
  if (x.tipo === 'bebe') p.push(x.fecha ? '' : 'hoy');
  if (x.tipo === 'serie') p.push(x.temporada && x.episodio ? `T${x.temporada} E${x.episodio} visto` : 'Vista');
  if (x.fecha && (x.tipo !== 'gasto' || x.fecha !== hoyISO())) p.push(fechaLinda(x.fecha));
  if (x.hora) p.push(x.hora);
  if (x.nota) p.push(x.nota);
  return p.filter(Boolean).join(' · ');
}

// ── Gemini: de texto libre a una lista de cosas ──
async function interpretar(ctx, texto) {
  const hoy = new Date();
  const bebe = await ctx.pedir('familia-bebe').catch(() => 'el bebé');
  const pareja = await ctx.pedir('familia-pareja').catch(() => 'mi pareja');
  const pedido = `Sos el asistente de una app personal en Argentina. Hoy es ${DIAS[hoy.getDay()]} ${hoyISO()}.
El bebé se llama ${bebe} y la pareja ${pareja}. Separá lo que escribió el usuario en cosas sueltas y devolvé SOLO un JSON (sin texto alrededor):
[{"tipo":"gasto|tarea|bebe|nota|serie","titulo":"corto, con verbo si es tarea","fecha":"AAAA-MM-DD o vacío","hora":"HH:MM o vacío",
"importe":número o 0,"de":"vos|pareja|familia","peso":número o 0,"altura":número o 0,"temporada":número o 0,"episodio":número o 0,"nota":"dato extra corto o vacío"}]
Reglas: gasto = algo que se pagó (fecha hoy si no dice; de "pareja" si lo pagó ${pareja}, "familia" si es de la casa o del bebé). tarea = algo para hacer
(fechas relativas → fecha real). bebe = salud de ${bebe}: peso, altura, fiebre, remedio, vacuna (titulo corto, ej. "Fiebre 38 °C"). serie = episodio o película vista
(titulo = nombre de la serie). nota = idea o algo para recordar que no es acción.
Texto: """${texto}"""`;
  const r = await ctx.pedir('gemini-preguntar', { texto: pedido });
  const crudo = (r?.texto || '').replace(/^```(json)?/m, '').replace(/```\s*$/m, '').trim();
  let lista;
  try { lista = JSON.parse(crudo.slice(crudo.indexOf('['), crudo.lastIndexOf(']') + 1)); } catch { throw new Error('Gemini contestó algo que no entendí. Probá de nuevo.'); }
  return (Array.isArray(lista) ? lista : []).filter(x => TIPOS[x?.tipo] && x.titulo);
}

// ── Guardar una cosa en su módulo ──
async function guardarEn(ctx, x) {
  if (x.tipo === 'tarea') { await ctx.pedir('crear-tarea', { titulo: x.titulo, fecha: x.fecha || '', hora: x.hora || '', notas: x.nota || '' }); return 'Tarea creada'; }
  if (x.tipo === 'gasto') {
    const ok = await ctx.pedir('nuevo-gasto', { importe: x.importe || '', descripcion: x.titulo, fecha: x.fecha || hoyISO() });
    return ok ? 'Gasto guardado' : null;   // cerraste el formulario: queda en la Bandeja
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

async function pantalla(contenedor, ctx, sub = []) {
  cargarEstilos();
  const { h } = ctx;
  const col = ctx.datos('entradas');
  const bebe = await ctx.pedir('familia-bebe').catch(() => 'Bebé');

  const texto = h('textarea', { class: 'bj-texto', rows: 3, placeholder: '¿Qué tenés en la cabeza? Ej.: pagué 12.000 de farmacia, mañana llamar al pediatra a las 10', 'aria-label': 'Anotar' });
  const ordenar = h('button', { type: 'button', class: 'boton primario bj-ordenar' }, 'Ordenar');
  const res = h('div', { class: 'bj-res' });
  const lista = h('div', { class: 'bj-lista' });
  const cuenta = h('small', { class: 'bj-cuenta' });
  const deAUna = h('button', { type: 'button', class: 'bj-deauna' }, 'Confirmar de a una');

  const pendientes = async () => (await col.listar()).filter(x => x.estado === 'pendiente').sort((a, b) => a.cuando - b.cuando);

  // Una tarjeta: tipo y destino, título, lo entendido y Guardar / Cambiar / Quitar.
  const tarjeta = (x, { grande = false, alListo = null } = {}) => {
    const t = TIPOS[x.tipo];
    const acciones = h('div', { class: 'bj-acc' },
      h('button', { type: 'button', class: 'bj-ok', onclick: async (e) => {
        e.currentTarget.disabled = true;
        try {
          const dijo = await guardarEn(ctx, x);
          if (dijo) { await col.actualizar(x.id, { estado: 'guardado' }); ctx.aviso(dijo); alListo?.(); }
          else e.currentTarget.disabled = false;
        } catch (err) { ctx.aviso(err.message || 'No se pudo guardar'); e.currentTarget.disabled = false; }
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
      h('div', { class: 'bj-dijo' }, `Encontré ${recien.length} ${recien.length === 1 ? 'cosa' : 'cosas'}. Si cerrás sin guardar, quedan en la Bandeja.`),
      ...recien.map(x => tarjeta(x)),
      recien.length > 1 ? h('button', { type: 'button', class: 'boton bj-todo', onclick: async (e) => {
        e.currentTarget.disabled = true;
        for (const x of recien) {
          try { const dijo = await guardarEn(ctx, x); if (dijo) await col.actualizar(x.id, { estado: 'guardado' }); } catch (err) { ctx.aviso(err.message); }
        }
        ctx.aviso('Listo');
      } }, 'Guardar todo') : null,
    ] : []));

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

  ordenar.onclick = async () => {
    const t = texto.value.trim();
    if (!t || E.ocupado) return;
    if (!(await ctx.pedir('gemini-hay-clave').catch(() => false))) { ctx.aviso('Falta la clave de Gemini (Configuración › Claves)'); return; }
    E.ocupado = true; ordenar.disabled = true; ordenar.textContent = 'Ordenando…';
    try {
      const cosas = await interpretar(ctx, t);
      if (!cosas.length) { ctx.aviso('No encontré nada para guardar. Probá decirlo de otra forma.'); return; }
      const grupo = `g${Date.now()}`, cuando = Date.now();
      for (const x of cosas) await col.crear({ ...x, grupo, texto: t, estado: 'pendiente', cuando });
      E.grupo = grupo; E.deAUna = false; texto.value = '';
    } catch (e) {
      // Si Gemini no anda, no se pierde: queda como idea para confirmar.
      const grupo = `g${Date.now()}`;
      await col.crear({ tipo: 'nota', titulo: t.slice(0, 80), nota: t, grupo, texto: t, estado: 'pendiente', cuando: Date.now() });
      E.grupo = grupo; texto.value = '';
      ctx.aviso(`${e.message || 'Gemini no respondió'} Lo dejé en la Bandeja para ordenarlo después.`);
    } finally { E.ocupado = false; ordenar.disabled = false; ordenar.textContent = 'Ordenar'; }
  };
  texto.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ordenar.click(); };

  const m = ctx.molde;
  contenedor.replaceChildren(m.pantalla([
    m.panel({ titulo: 'Anotar', sub: 'Escribí o dictá con el micrófono del teclado', cuerpo: h('div', { class: 'bj-anotar' },
      h('div', { class: 'bj-caja' }, texto, h('div', { class: 'bj-fila' }, h('small', {}, 'Gasto, tarea, salud, idea o serie: la app lo separa sola.'), ordenar)), res), ancho: 1 }),
    m.panel({ titulo: 'Para confirmar', extra: h('div', { class: 'bj-der' }, cuenta), arriba: deAUna, cuerpo: lista, ancho: 2 }),
  ], { columnas: 3, clase: 'bj' }));
  // Desde el botón Anotar se escribe directo; desde el aviso del Inicio (#/bandeja/confirmar) se mira la lista.
  if (sub[0] !== 'confirmar') setTimeout(() => texto.focus(), 50);
  await pintar();
  return ctx.alCambiarDatos?.(() => pintar());
}

export default {
  id: 'bandeja',
  nombre: 'Bandeja',

  // No va en el menú (oculto en js/modulos.js): se abre con el botón Anotar junto a Buscar. Sin columna: la pantalla usa todo el ancho.
  sinColumna: true,

  pantalla,

  // Avisa a los botones Anotar cuántas cosas hay para confirmar (anotadas + archivos de la Bitácora).
  alIniciar(ctx) {
    const contar = async () => {
      const n = (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente').length
        + ((await ctx.pedir('para-revisar-lista').catch(() => [])) || []).length;
      window.dispatchEvent(new CustomEvent('bandeja-cuenta', { detail: n }));
    };
    setTimeout(contar, 300);
    ctx.alCambiarDatos?.(contar);
    ctx.alCambiarDatosDe?.('bitacora', contar);
  },

  // En el Inicio: "N para confirmar", solo si hay algo esperando.
  panelesPC(ctx) {
    const { h } = ctx;
    return [{
      lugar: 'aviso',
      async dibujar(cont, { mostrar } = {}) {
        cargarEstilos();
        const pintar = async () => {
          const n = (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente').length
            + ((await ctx.pedir('para-revisar-lista').catch(() => [])) || []).length;
          if (!n) { mostrar?.(false); cont.replaceChildren(); return; }
          mostrar?.(true);
          cont.replaceChildren(h('a', { class: 'ip-bt p bj-aviso', href: '#/bandeja/confirmar' }, h('b', { class: 'bj-num' }, String(n)), 'para confirmar'));
        };
        await pintar();
        return ctx.alCambiarDatos?.(() => pintar());
      },
    }];
  },

  // Búsqueda general: lo que está esperando en la Bandeja.
  async buscar(texto, ctx, { coincide }) {
    return (await ctx.datos('entradas').listar()).filter(x => x.estado === 'pendiente' && (coincide(x.titulo) || coincide(x.texto)))
      .map(x => ({ grupo: 'Bandeja', icono: 'mensaje', titulo: x.titulo, sub: `${TIPOS[x.tipo]?.nombre || ''} para confirmar`, abrir: () => ctx.navegar('bandeja/confirmar') }));
  },
};
