import asyncio, json, time
import os
AQUI = os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
SERVIDOR = {}  # ruta -> {id: datos}
PEDIDOS = {'get': 0}  # cuántas veces se pidió al servidor (para ver que no quede en un bucle)
ok = 0; fallas = 0
def chequear(nombre, cond):
    global ok, fallas
    if cond: ok += 1
    else: fallas += 1; print('FALLA', nombre)
async def fake(route):
    url = route.request.url
    if '/__fake/' in url:
        cuerpo = json.loads(route.request.post_data or 'null')
        if url.endswith('/get'):
            if cuerpo.get('pasada'): PEDIDOS['get'] += 1
            col = SERVIDOR.get(cuerpo['ruta'], {})
            res = [d for d in col.values() if d['actualizado'] > cuerpo['desde']]
        else:
            for w in cuerpo:
                d = dict(w['datos']); d['actualizado'] = int(time.time() * 1000)
                SERVIDOR.setdefault(w['ruta'], {})[w['id']] = d
                time.sleep(0.002)
            res = {}
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps(res))
    nombre = url.split('/js/vendor/firebase/')[1].split('?')[0]
    return await route.fulfill(status=200, content_type='application/javascript', body=open(os.path.join(AQUI, 'fake', nombre)).read())

async def equipo(b):
    c = await b.new_context(viewport={'width': 1366, 'height': 800}, service_workers='block')
    await c.route('**/__fake/**', fake)
    await c.route('**/js/vendor/firebase/**', fake)
    pg = await c.new_page()
    pg.on('pageerror', lambda e: print('ERR', e))
    await pg.goto('http://localhost:8765/#/home'); await pg.wait_for_timeout(1500)
    return pg

CREAR = "async (t) => { const d = await import('./js/core/datos.js'); return d.coleccion('tareas','tareas').crear({ titulo: t }); }"
TITULOS = "async () => { const d = await import('./js/core/datos.js'); return (await d.coleccion('tareas','tareas').listar()).map(x => x.titulo).sort(); }"
async def entrar_y_sync(pg, clave='bien'):
    return await pg.evaluate("""async (clave) => {
      const s = await import('./js/core/servidor.js'); const y = await import('./js/core/sincronizacion.js');
      try { await s.entrar('m@x.com', clave); } catch (e) { return s.mensajeError(e); }
      await y.sincronizar(); return y.estadoSync(); }""", clave)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        A = await equipo(b)
        for t in ['Comprar pan', 'Pagar luz', 'Llamar a mamá']: await A.evaluate(CREAR, t)
        r = await entrar_y_sync(A, 'mal')
        chequear('clave mal', r == 'Mail o contraseña incorrectos.')
        r = await entrar_y_sync(A)
        chequear('A al dia', r['fase'] == 'al-dia' and r['pendientes'] == 0)
        col = SERVIDOR.get('usuarios/u1/registros', {})
        chequear('3 en servidor', len(col) == 3)
        chequear('datos texto', all(json.loads(d['datos'])['titulo'] for d in col.values()))
        await A.wait_for_timeout(500)
        chip = await A.text_content('#estado-sync')
        print('chip A:', chip)

        # Equipo B con algo propio antes de entrar
        B = await equipo(b)
        await B.evaluate(CREAR, 'Idea de B')
        r = await entrar_y_sync(B)
        chequear('B al dia', r['fase'] == 'al-dia' and r['pendientes'] == 0)
        tb = await B.evaluate(TITULOS)
        chequear('B tiene todo', tb == sorted(['Comprar pan', 'Pagar luz', 'Llamar a mamá', 'Idea de B']))
        chequear('4 en servidor', len(SERVIDOR['usuarios/u1/registros']) == 4)

        # A recibe lo de B al instante (escucha), sin sincronizar a mano
        await A.wait_for_timeout(1500)
        ta = await A.evaluate(TITULOS)
        chequear('A recibe de B', 'Idea de B' in ta)

        # B edita y borra; A lo ve
        await B.evaluate("""async () => { const d = await import('./js/core/datos.js'); const c = d.coleccion('tareas','tareas');
          const l = await c.listar(); await c.actualizar(l.find(x => x.titulo === 'Pagar luz').id, { titulo: 'Pagar luz y gas' });
          await c.borrar(l.find(x => x.titulo === 'Comprar pan').id); }""")
        await B.wait_for_timeout(4500)  # se sincroniza solo a los 3 s
        await A.wait_for_timeout(1500)
        ta = await A.evaluate(TITULOS)
        chequear('A ve edicion y borrado', ta == sorted(['Pagar luz y gas', 'Llamar a mamá', 'Idea de B']))
        # Una versión vieja del servidor no pisa una más nueva local
        rb = await B.evaluate("async () => (await import('./js/core/sincronizacion.js')).estadoSync()")
        chequear('B sin pendientes', rb['pendientes'] == 0)
        # 0.48: un registro demasiado grande no se da por subido, y no se reintenta cada 3 segundos.
        await A.evaluate("async () => { const d = await import('./js/core/datos.js'); return d.coleccion('tareas','tareas').crear({ titulo: 'Grande', notas: 'x'.repeat(1000000) }); }")
        ra = await A.evaluate("async () => { const y = await import('./js/core/sincronizacion.js'); await y.sincronizar(); return y.estadoSync(); }")
        chequear('grande queda sin subir', ra['pendientes'] == 1)
        chequear('grande no llega al servidor', not any(json.loads(d['datos']).get('titulo') == 'Grande' for d in SERVIDOR['usuarios/u1/registros'].values()))
        antes = PEDIDOS['get']; await A.wait_for_timeout(8000)
        chequear('sin bucle de reintentos', PEDIDOS['get'] - antes <= 1)
        # Ajustes muestra el usuario
        await A.goto('http://localhost:8765/#/ajustes'); await A.wait_for_timeout(1500)
        txt = await A.text_content('#pantalla')
        chequear('ajustes usuario', 'm@x.com' in txt and 'Copias de seguridad' in txt)
        await A.screenshot(path=os.path.join(AQUI, '..', 'capturas', 'ajustes.png'))
        print(ok, 'ok', fallas, 'fallas')
        await b.close()
if __name__ == "__main__": asyncio.run(main())
