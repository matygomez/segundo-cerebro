// Prueba lo que se toca en Tareas (PC) sin servidor: tildar, detalle, plegar, Por área,
// Proyectos, Hechas (4 formas), Ordenar de a una, Filtros (chips, guardar, borrar),
// agregar con "#área 18:00" y arrastrar en la semana.
// Uso: NODE_PATH=$(npm root -g) node interaccion.js /ruta/al/repo /ruta/salida
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const R = process.argv[2] || path.join(__dirname, '..', '..'), OUT = process.argv[3] || path.join(__dirname, '..', 'capturas');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const SEED = fs.readFileSync(path.join(__dirname, 'semilla-tareas.js'), 'utf8');
fs.mkdirSync(OUT, { recursive: true });
let ok = 0; const fallas = [];
const chk = (c, n) => { if (c) ok++; else { fallas.push(n); console.log('FALLA', n); } };
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1902, height: 910 }, serviceWorkers: 'block' });
  await c.route('http://app.local/**', r => { let u = new URL(r.request().url()).pathname; if (u === '/') u = '/index.html'; const f = path.join(R, u); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: T[path.extname(f)] || 'application/octet-stream' }); });
  const p = await c.newPage(); const errs = [];
  // Reloj fijo a las 10 de la mañana de hoy: las tareas de la tarde y la noche no pasan a Vencidas
  // según la hora en que se corra la prueba (antes fallaba "momentos" después de las ~18 h).
  const diez = new Date(); diez.setHours(10, 0, 0, 0);
  await p.clock.install({ time: diez });
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://app.local/#/inicio'); await esperar(1200); await p.evaluate(`(${SEED})()`);
  const areas = Object.fromEntries(await p.evaluate(async () => { const D = await import('/js/core/datos.js'); return (await D.coleccion('tareas', 'areas').listar()).map(a => [a.nombre, a.id]); }));
  const ir = async (h) => { await p.goto('http://app.local/#/' + h); await esperar(1300); };
  const titulos = (sel) => p.$$eval(sel, els => els.map(e => e.querySelector('.tp-tx')?.childNodes[0]?.textContent || ''));
  const shot = (n) => p.screenshot({ path: `${OUT}/int_${n}.png` });

  // ── Hoy ──
  await ir('tareas/hoy');
  const secs = await p.$$eval('.tp-lista .tp-gsec', els => els.map(e => e.textContent));
  chk(secs[0]?.startsWith('VENCIDAS'), 'Hoy: empieza con Vencidas');
  chk(!secs.some(s => /SIN HORA/.test(s)), 'Hoy: no hay grupo Sin hora');
  chk(secs.includes('A LA TARDE') && secs.includes('A LA NOCHE'), 'Hoy: momentos sin número');
  // Una tarea con hora que ya pasó está en Vencidas (Informe 09:00 si ya pasaron las 9)
  const hora = await p.evaluate(() => new Date().getHours());
  const vencidas = await p.$$eval('.tp-lista .tp-gsec', els => { const g = els.find(e => e.textContent.startsWith('VENCIDAS')); return g ? [...g.nextElementSibling.querySelectorAll('.tp-f .tp-tx')].map(x => x.childNodes[0].textContent) : []; });
  if (hora >= 9) chk(vencidas.includes('Informe mensual de stock'), 'Hoy: la de las 09:00 pasó a Vencidas');
  // Tildar: se va y aparece en Hechas hoy con brillo
  const fila = p.locator('.tp-lista .tp-f', { hasText: 'Llamar a mamá' }).first();
  await fila.locator('.tp-ck').click(); await esperar(250);
  chk(await fila.evaluate(e => e.classList.contains('hecha')), 'Tildar: se marca enseguida');
  await esperar(1200);
  const llega = p.locator('.tp-f.llega', { hasText: 'Llamar a mamá' });
  chk(await llega.count() === 1, 'Tildar: llega a Hechas hoy con brillo');
  const hechasSec = await p.$$eval('.tp-lista .tp-gsec', els => els.map(e => e.textContent).find(t => t.startsWith('COMPLETADAS')));
  chk(hechasSec === 'COMPLETADAS · 3', `Tildar: Completadas suma (${hechasSec})`);
  await shot('hoy_tildada');
  // Hoy: cada grupo se pliega (Vencidas, momentos, Completadas)
  for (const g of ['VENCIDAS', 'A LA TARDE', 'COMPLETADAS']) { const cab = p.locator('.tp-lista .tp-gsec', { hasText: g }).first(); await cab.click(); await esperar(350); const a = await cab.evaluate(e => e.nextElementSibling.classList.contains('plegado')); await cab.click(); await esperar(350); const b2 = await cab.evaluate(e => e.nextElementSibling.classList.contains('plegado')); chk(a && !b2, `Hoy: plegar ${g}`); }
  // Destildar: vuelve
  await p.locator('.tp-lista .tp-f.hecha', { hasText: 'Llamar a mamá' }).locator('.tp-ck').click(); await esperar(1500);
  chk(await p.locator('.tp-lista .tp-f:not(.hecha)', { hasText: 'Llamar a mamá' }).count() === 1, 'Destildar: vuelve a pendientes');
  // Detalle al costado
  await p.locator('.tp-lista .tp-f', { hasText: 'Tareas CASA' }).first().click(); await esperar(700);
  const panel = await p.evaluate(() => { const a = document.querySelector('.tr-panel'); const g = document.querySelector('.tp-bento'); if (!a || a.hidden) return null; const ra = a.getBoundingClientRect(), rg = g.getBoundingClientRect(); return { izq: ra.left, der: rg.right, ancho: ra.width }; });
  chk(panel && panel.izq - panel.der >= 11 && panel.izq - panel.der <= 13, `Detalle: al costado con 12 px (${panel && Math.round(panel.izq - panel.der)})`);
  chk(panel && panel.ancho >= 320 && panel.ancho <= 680, `Detalle: ancho entre 320 y 680 (${panel && Math.round(panel.ancho)})`);
  chk(await p.locator('.tp-f.abierta', { hasText: 'Tareas CASA' }).count() === 1, 'Detalle: la fila queda marcada');
  const tapado = await p.evaluate(() => { const g = document.querySelector('.tp-bento').getBoundingClientRect(); return g.right > window.innerWidth; });
  chk(!tapado, 'Detalle: el tablero se achica, no queda tapado');
  await shot('hoy_detalle');
  await p.keyboard.press('Escape'); await esperar(400);
  await p.mouse.click(700, 15); await esperar(500);
  // Por área: filtra y "Ver todas ×"
  await p.locator('.tp-area-f', { hasText: 'Familia' }).first().click(); await esperar(500);
  const tit = await p.textContent('.tp-lista .tp-kcab h2');
  chk(tit === 'Hoy en Familia', `Por área: filtra (${tit})`);
  const otras = await p.$$eval('.tp-lista .tp-f small', els => els.map(e => e.textContent.split(' · ')[0]).filter(x => x !== 'Familia'));
  chk(otras.length === 0, 'Por área: solo Familia');
  await p.locator('.tp-a', { hasText: 'Ver todas ×' }).click(); await esperar(500);
  chk((await p.textContent('.tp-lista .tp-kcab h2')).startsWith('Hoy, '), 'Por área: Ver todas × saca el filtro');
  // Agregar con #área y hora
  await p.fill('.tp-qadd input', 'Comprar pan #familia 18:30'); await p.press('.tp-qadd input', 'Enter'); await esperar(1200);
  const nueva = await p.evaluate(async () => { const D = await import('/js/core/datos.js'); const t = (await D.coleccion('tareas', 'tareas').listar()).find(x => x.titulo === 'Comprar pan'); return t && { area: t.areaId, hora: t.hora, fecha: t.fecha }; });
  chk(nueva && nueva.area === areas.Familia && nueva.hora === '18:30', `Agregar: entiende #familia y 18:30 (${JSON.stringify(nueva)})`);

  // ── Área ──
  await ir(`tareas/area/${areas.Familia}`);
  // Grupos: se pliegan tocando el título. Carpetas (0.56): solo con su flechita; tocar el nombre la abre sola.
  const plegar = async (texto) => { const cab = p.locator('.tp-gsec, .tp-pcab', { hasText: texto }).first(); const toque = (await cab.evaluate(e => e.classList.contains('tp-pcab'))) ? cab.locator('.tp-pflecha') : cab; await toque.click(); await esperar(400); const a = await cab.evaluate(e => e.nextElementSibling.classList.contains('plegado')); await toque.click(); await esperar(400); const b2 = await cab.evaluate(e => e.nextElementSibling.classList.contains('plegado')); return a && !b2; };
  for (const g of ['Vacaciones de enero', 'Casa', 'PROGRAMADAS', 'COMPLETADAS']) chk(await plegar(g), `Plegar y desplegar ${g}`);
  chk(await p.locator('.tp-pcab .tp-barra').count() === 0, 'Carpetas: sin barra de avance');
  await p.locator('.tp-pcab b', { hasText: 'Casa' }).first().click(); await esperar(500);
  chk((await p.textContent('.tp-lista .tp-kcab h2')) === 'Familia › Casa', 'Carpetas: tocar el nombre la abre sola');
  await p.locator('.tp-a', { hasText: 'Ver todo ×' }).click(); await esperar(500);
  await p.locator('.tp-area-f', { hasText: 'Vacaciones de enero' }).click(); await esperar(500);
  chk((await p.textContent('.tp-lista .tp-kcab h2')) === 'Familia › Vacaciones de enero', 'Carpetas: el índice la abre sola');
  await p.locator('.tp-a', { hasText: 'Ver todo ×' }).click(); await esperar(500);
  chk((await p.textContent('.tp-lista .tp-kcab h2')) === 'Familia', 'Carpetas: Ver todo × vuelve al área');
  for (const [k, sel] of [['Lista', '.tp-card .tp-f.hecha'], ['Calendario', '.tp-hcal i'], ['Por carpeta', '.tp-card .tp-f .tp-der'], ['Semana', '.tp-cols .tp-co']]) {
    await p.locator('.tp-hchips .tp-chip', { hasText: k }).click(); await esperar(400);
    chk(await p.locator(sel).count() > 0, `Hechas: ${k}`);
    await shot(`hechas_${k.replace(' ', '_')}`);
  }

  // ── Filtros ──
  await ir(`tareas/area/${areas.Personal}`);
  await p.locator('.pc-cpie [aria-label="Filtros"]').click(); await esperar(400);
  chk(await p.locator('.tp-fpanel').count() === 1, 'Filtros: abre el panel');
  await shot('filtros_panel');
  await p.locator('.tp-fpanel .tp-chip', { hasText: /^Vencidas$/ }).click(); await esperar(500);
  const vis = await titulos('.tp-lista .tp-f');
  chk(vis.length === 2 && vis.includes('Renovar el DNI'), `Filtros: Vencidas filtra (${vis})`);
  chk(await p.locator('.tp-fchips .tp-chip.on').count() === 1, 'Filtros: aparece el chip con ×');
  chk((await p.getAttribute('.pc-cpie [aria-label="Filtros"]', 'data-n')) === '1', 'Filtros: el botón muestra 1');
  await p.keyboard.press('Escape'); await esperar(300);
  chk(await p.locator('.tp-fpanel').count() === 0, 'Filtros: Esc cierra el panel');
  await p.locator('.tp-fchips .tp-chip.on').click(); await esperar(500);
  chk((await titulos('.tp-lista .tp-f')).length > 2, 'Filtros: el × saca el filtro');
  await p.locator('.pc-cpie [aria-label="Filtros"]').click(); await esperar(400);
  // Guardar con nombre
  await p.locator('.tp-fpanel .tp-chip', { hasText: '#tramite' }).click(); await esperar(400);
  await p.fill('.tp-fpanel .tp-fg input', 'Trámites'); await p.locator('.tp-fpanel .tp-fg .tp-btn').click(); await esperar(1500);
  chk(/#\/tareas\/filtro\//.test(p.url()), 'Filtros: guardar abre la vista');
  const enCol = await p.locator('.pc-pest', { hasText: 'Trámites' }).textContent().catch(() => '');
  chk(/Trámites\s*2/.test(enCol), `Filtros: queda en Mis filtros con su número (${enCol})`);
  await shot('filtro_guardado');
  p.once('dialog', d => d.accept());
  await p.locator('.tp-btn', { hasText: 'Borrar este filtro' }).click(); await esperar(600);
  const conf = p.locator('dialog[open] button', { hasText: 'Borrar' });
  if (await conf.count()) { await conf.first().click(); await esperar(1200); }
  chk(await p.locator('.pc-pest', { hasText: 'Trámites' }).count() === 0, 'Filtros: borrar lo saca de la columna');

  // ── Próximos: arrastrar a otro día ──
  await ir('tareas/proximos');
  const dias = p.locator('.tp-dia:not(.as-eje)');   // 0.51: la primera columna es la de las horas
  chk(await dias.count() === 7, 'Próximos: 7 días');
  const destino = dias.nth(6);
  await p.locator('.tp-card .tp-f', { hasText: 'Tablero de indicadores' }).dragTo(destino); await esperar(1200);
  const movida = await p.evaluate(async () => { const D = await import('/js/core/datos.js'); return (await D.coleccion('tareas', 'tareas').listar()).find(x => x.titulo === 'Tablero de indicadores').fecha; });
  chk(!!movida, `Próximos: arrastrar le pone fecha (${movida})`);
  await shot('proximos_arrastre');

  // ── Bandeja: Ordenar de a una ──
  await ir('tareas/bandeja');
  await p.locator('.tp-btn', { hasText: 'Ordenar de a una' }).click(); await esperar(400);
  for (let i = 0; i < 5; i++) {
    await p.locator('.tp-uno .tp-op').first().locator('.tp-btn').nth(i % 4).click();
    await p.locator('.tp-uno .tp-btn', { hasText: 'Mover y seguir' }).click(); await esperar(1000);
    if (i === 0) await shot('uno_a_uno');
  }
  chk((await p.textContent('.tp-uno-fin b').catch(() => '')) === 'Bandeja en cero', 'Ordenar de a una: termina en Bandeja en cero');
  await p.locator('.tp-uno .tp-btn', { hasText: 'Volver a la Bandeja' }).click(); await esperar(1200);
  chk(await p.locator('.tp-vacio', { hasText: 'Bandeja en cero' }).count() === 1, 'Bandeja: queda vacía');
  chk(await p.locator('.tp-card', { hasText: 'Ordenadas' }).locator('.tp-f').count() === 5, 'Bandeja: Ordenadas muestra las 5');

  console.log('errores de consola:', errs.slice(0, 10));
  chk(errs.length === 0, 'Sin errores de consola');
  console.log(`${ok} ok ${fallas.length} fallas`);
  await b.close();
})();
