// Mide: scroll de la página en cada pantalla, si la columna se anima al navegar dentro de Tareas,
// y cómo queda la pantalla después de abrir y cerrar el detalle.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const R = process.argv[2] || path.join(__dirname, '..', '..'), OUT = process.argv[3] || path.join(__dirname, '..', 'capturas');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const SEED = fs.readFileSync(path.join(__dirname, 'semilla-tareas.js'), 'utf8');
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); let fallas = 0; const chk = (c, n) => { console.log(c ? 'ok   ' : 'FALLA', n); if (!c) fallas++; };
  for (const [w, hh] of [[1902, 910], [1366, 768], [1536, 730]]) {
    const c = await b.newContext({ viewport: { width: w, height: hh }, serviceWorkers: 'block' });
    await c.route('http://app.local/**', r => { let u = new URL(r.request().url()).pathname; if (u === '/') u = '/index.html'; const f = path.join(R, u); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: T[path.extname(f)] || 'application/octet-stream' }); });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://app.local/#/inicio'); await esperar(1200); await p.evaluate(`(${SEED})()`);
    const fam = await p.evaluate(async () => { const D = await import('/js/core/datos.js'); return (await D.coleccion('tareas', 'areas').listar()).find(a => a.nombre === 'Familia').id; });
    const scroll = () => p.evaluate(() => ({ v: document.scrollingElement.scrollHeight - innerHeight, h: document.scrollingElement.scrollWidth - innerWidth }));
    for (const h of ['tareas', 'tareas/hoy', 'tareas/proximos', 'tareas/bandeja', 'tareas/area/' + fam]) {
      await p.goto('http://app.local/#/' + h); await esperar(1300);
      const s = await scroll(); chk(s.v <= 0 && s.h <= 0, `${w}x${hh} ${h}: sin barra de desplazamiento (sobra ${s.v} px alto, ${s.h} px ancho)`);
    }
    // Columna: al tocar Hoy desde Bandeja, ¿se anima o se reemplaza?
    await p.goto('http://app.local/#/tareas/bandeja'); await esperar(1300);
    await p.evaluate(() => { window.__marca = document.querySelector('.pc-col .pc-cab'); window.__anim = 0; new MutationObserver(() => { if (document.querySelector('.pc-col.cambia')) window.__anim++; }).observe(document.querySelector('.pc-col'), { attributes: true }); });
    await p.click('.pc-col .pc-pest[href="#/tareas/hoy"]'); await esperar(1300);
    const col = await p.evaluate(() => ({ anim: window.__anim, mismo: window.__marca === document.querySelector('.pc-col .pc-cab') }));
    chk(col.anim === 0, `${w}: la columna no se anima al cambiar de vista (animó ${col.anim})`);
    // Detalle: abrir y cerrar
    const antes = await p.evaluate(() => document.querySelector('.tp-bento').getBoundingClientRect().toJSON());
    await p.locator('.tp-lista .tp-f', { hasText: 'Tareas CASA' }).first().click(); await esperar(800);
    const abierto = await p.evaluate(() => { const a = document.querySelector('.tr-panel').getBoundingClientRect(), g = document.querySelector('.tp-bento').getBoundingClientRect(); return { top: a.top, bottom: a.bottom, right: a.right, left: a.left, gDer: g.right }; });
    chk(abierto.top <= 0.5 && Math.abs(abierto.bottom - hh) <= 0.5 && Math.abs(abierto.right - w) <= 0.5, `${w}: detalle de arriba a abajo pegado a la derecha (${JSON.stringify(abierto)})`);
    chk(abierto.left - abierto.gDer >= 11 && abierto.left - abierto.gDer <= 13, `${w}: el tablero se corre y deja 12 px (${Math.round(abierto.left - abierto.gDer)})`);
    let s = await scroll(); chk(s.v <= 0 && s.h <= 0, `${w}: con detalle abierto sin barra (${s.v}/${s.h})`);
    await p.screenshot({ path: `${OUT}/det_abierto_${w}.png` });
    await p.click('.tr-panel [aria-label="Cerrar"], .tr-panel .tr-editor-cerrar, .tr-panel button:has-text("Cancelar")').catch(() => p.keyboard.press('Escape'));
    await esperar(900);
    const despues = await p.evaluate(() => document.querySelector('.tp-bento').getBoundingClientRect().toJSON());
    s = await scroll();
    chk(Math.abs(despues.width - antes.width) < 1 && Math.abs(despues.left - antes.left) < 1, `${w}: al cerrar el tablero vuelve a su lugar (${Math.round(antes.width)} → ${Math.round(despues.width)})`);
    chk(s.v <= 0 && s.h <= 0, `${w}: al cerrar sin barra (${s.v}/${s.h})`);
    await p.screenshot({ path: `${OUT}/det_cerrado_${w}.png` });
    chk(!errs.length, `${w}: sin errores ${errs.slice(0, 3)}`);
    await c.close();
  }
  console.log(fallas ? `${fallas} fallas` : 'todo ok'); await b.close();
})();
