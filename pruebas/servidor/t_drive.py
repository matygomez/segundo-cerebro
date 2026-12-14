# Orden de Drive (0.47) + salir borrando. Usa fake_drive.py y Firebase falso (servidor/fake).
import json, time, os
import os
AQUI = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
exec(open('fake_drive.py').read())
from playwright.sync_api import sync_playwright
ok = 0; fallas = 0
def chequear(n, c):
    global ok, fallas
    if c: ok += 1
    else: fallas += 1; print('FALLA', n)
SERV = {}
def fake_fb(route, req):
    url = req.url
    if '/__fake/' in url:
        cuerpo = json.loads(req.post_data or 'null')
        if url.endswith('/get'):
            res = [d for d in SERV.get(cuerpo['ruta'], {}).values() if d['actualizado'] > cuerpo['desde']]
        else:
            for w in cuerpo:
                d = dict(w['datos']); d['actualizado'] = int(time.time() * 1000); SERV.setdefault(w['ruta'], {})[w['id']] = d
            res = {}
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(res))
    nombre = url.split('/js/vendor/firebase/')[1].split('?')[0]
    return route.fulfill(status=200, content_type='application/javascript', body=open(os.path.join(AQUI, 'fake', nombre)).read())

fd = FakeDrive()
F = 'application/vnd.google-apps.folder'
raiz = fd.nuevo('Segundo Cerebro', [], F)['id']
bit = fd.nuevo('Bitácora', [raiz], F)['id']
doc = fd.nuevo('1 - Documentacion', [bit], F)['id']
pdf = fd.nuevo('dni.pdf', [doc], 'application/pdf')['id']
lec = fd.nuevo('Lecturas', [bit], F)['id']
fd.nuevo('nota.md', [lec], 'text/markdown')
bmod = fd.nuevo('bitacora', [raiz], F)['id']
fd.nuevo('notas.json', [bmod], 'application/json', b'{"registros":[]}')
badj = fd.nuevo('adjuntos', [bmod], F)['id']
pend = fd.nuevo('pendiente.pdf', [badj], 'application/pdf')['id']
tmod = fd.nuevo('tareas', [raiz], F)['id']
fd.nuevo('tareas.json', [tmod], 'application/json', b'{"registros":[]}')
tadj = fd.nuevo('adjuntos', [tmod], F)['id']
foto = fd.nuevo('foto.jpg', [tadj], 'image/jpeg')['id']
fmod = fd.nuevo('finanzas', [raiz], F)['id']
fd.nuevo('movimientos.json', [fmod], 'application/json', b'{"registros":[]}')
amod = fd.nuevo('app', [raiz], F)['id']
fd.nuevo('preferencias.json', [amod], 'application/json', b'{"registros":[]}')
copias = fd.nuevo('Copias de seguridad', [raiz], F)['id']
fd.nuevo('copia-2026-12-13.json', [copias], 'application/json', b'{"registros":[{"grupo":"x/y","id":"1"}]}')

with sync_playwright() as p:
    print('lanzando', flush=True)
    b = p.chromium.launch()
    print('lanzado', flush=True)
    c = b.new_context(viewport={'width': 1366, 'height': 800}, service_workers='block')
    page = c.new_page()
    page.on('pageerror', lambda e: print('ERR', e))
    page.on('dialog', lambda d: d.accept())
    page.route('**/js/config.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body="export const GOOGLE_CLIENT_ID='x.apps.googleusercontent.com'; export const GOOGLE_API_KEY=''; export const GOOGLE_APP_ID=''; export const CARPETA_DRIVE='Segundo Cerebro';"))
    page.route('https://www.googleapis.com/**', lambda r, req: fd.handle(r, req))
    page.route('**/__fake/**', fake_fb)
    page.route('**/js/vendor/firebase/**', fake_fb)

    page.route('https://accounts.google.com/**', lambda r: r.fulfill(status=200, body='window.google={accounts:{oauth2:{initTokenClient:()=>({requestAccessToken(){}}),revoke(){}}}};'))
    print("abriendo", flush=True)
    page.goto('http://localhost:8765/#/home'); page.wait_for_timeout(2500)
    # registros del espejo que apuntan a la carpeta vieja "Bitácora"
    page.evaluate("""async ([bit, doc, badj]) => { const d = await import('./js/core/datos.js'); const c = d.coleccion('bitacora','espejo');
      await c.crear({ clave: 'dir:1 - Documentacion', archivoId: doc, padreId: bit, nombre: '1 - Documentacion' });
      await c.crear({ clave: 'n1', archivoId: 'zz', padreId: doc, origen: badj, fuente: 'zz', nombre: 'x.pdf', version: 'v' }); }""", [bit, doc, badj])
    print("entrando", flush=True)
    r = page.evaluate("""async () => { const s = await import('./js/core/servidor.js'); await s.entrar('m@x.com','bien');
      localStorage.setItem('sc-sesion', JSON.stringify({token:'tok', expira: Date.now()+3600e3, alcances:'https://www.googleapis.com/auth/drive.file'})); localStorage.setItem('sc-cuenta','yo@test.com');
      (await import('./js/core/drive.js')).restaurar();
      const o = await import('./js/core/reordenar.js'); return o.asegurarOrden(); }""")
    chequear('reordenó', r is True)
    vivos = lambda pid: sorted(f['name'] for f in fd.vivos() if pid in f['parents'])
    print('raíz:', vivos(raiz)); print('bit', fd.files[bit]); print('hijos bit', [f['name'] for f in fd.files.values() if bit in f['parents']]); print([l for l in fd.log if l[0]!='GET'][:30])
    chequear('raíz nueva', vivos(raiz) == sorted(['1 - Documentacion', 'Lecturas', 'Archivos para revisar', 'Archivos de tareas', 'Copias de seguridad']))
    chequear('foto mismo id en Archivos de tareas', fd.files[foto]['parents'] == [tadj] and fd.files[tadj]['name'] == 'Archivos de tareas' and fd.files[tadj]['parents'] == [raiz])
    chequear('pendiente en Archivos para revisar', fd.files[pend]['parents'] == [badj] and fd.files[badj]['name'] == 'Archivos para revisar')
    chequear('pdf sigue', fd.files[pdf]['parents'] == [doc] and fd.files[doc]['parents'] == [raiz])
    chequear('viejas a papelera', all(fd.files[x]['trashed'] for x in [bit, bmod, tmod, fmod, amod]))
    esp = page.evaluate("async () => { const d = await import('./js/core/datos.js'); return d.coleccion('bitacora','espejo').listar(); }")
    chequear('espejo padre nuevo', next(e for e in esp if e['clave'].startswith('dir:'))['padreId'] == raiz)
    chequear('espejo origen intacto', next(e for e in esp if e['clave'] == 'n1')['origen'] == badj)
    # sincronización completa: sube una foto, copia diaria, nada duplicado
    page.evaluate("""async () => { const a = await import('./js/core/archivos.js');
      await a.subir('tareas', new File([new Uint8Array([1,2,3])], 'nueva.jpg', { type: 'image/jpeg' }));
      const y = await import('./js/core/sincronizacion.js'); await y.sincronizar(); }""")
    page.wait_for_timeout(2500)
    chequear('nueva en Archivos de tareas', 'nueva.jpg' in vivos(tadj))
    print('raíz después:', vivos(raiz))
    chequear('sin carpetas repetidas', len(vivos(raiz)) == len(set(vivos(raiz))) and 'tareas' not in vivos(raiz) and 'Bitácora' not in vivos(raiz))
    chequear('copia del día', len(vivos(copias)) == 2)
    grupos = page.evaluate("async () => [...new Set((await (await import('./js/core/db.js')).todosLosRegistros()).map(r => r.grupo))]")
    chequear('sin grupos raros', all(not g.startswith('Copias') for g in grupos))
    # 0.49: volver a una copia (Configuración › Tu perfil › Copias de seguridad)
    vieja = fd.nuevo('copia-2026-12-01.json', [copias], 'application/json',
        json.dumps({'formato': 1, 'registros': [{'grupo': 'tareas/tareas', 'id': 'r-copia', 'datos': {'titulo': 'De la copia'}, 'creado': 1, 'modificado': 1}]}).encode())['id']
    r = page.evaluate("""async (id) => { const c = await import('./js/core/copia.js');
      const lista = await c.listarCopias(); const l = await c.leerCopia(id);
      const n = await c.restaurarCopia(l.copia); const n2 = await c.restaurarCopia(l.copia);
      const d = await import('./js/core/datos.js');
      const t = (await d.coleccion('tareas','tareas').listar()).map(x => x.titulo);
      return { fechas: lista.map(x => x.fecha), total: l.total, porModulo: l.porModulo, n, n2, t, pend: await d.pendientesServidor() }; }""", vieja)
    print('restaurar:', r)
    chequear('lista de copias', '2026-12-01' in r['fechas'] and r['fechas'] == sorted(r['fechas'], reverse=True))
    chequear('lee la copia', r['total'] == 1 and r['porModulo'] == {'tareas': 1})
    chequear('restaura', r['n'] == 1 and 'De la copia' in r['t'] and 'tareas/tareas/r-copia' in r['pend'])
    chequear('restaurar otra vez no cambia nada', r['n2'] == 0)
    chequear('copia de antes de restaurar', any(n.startswith('antes-de-restaurar-') for n in vivos(copias)))
    # Salir borrando
    print('saliendo', flush=True)
    page.evaluate("import('./js/core/entrar.js').then(m => { m.salirDeLaCuenta(); })")
    page.wait_for_timeout(800)
    page.click('dialog.hoja button:text-is("Salir")')
    page.wait_for_timeout(4000)
    n = page.evaluate("async () => (await import('./js/core/db.js')).contarRegistros()")
    chequear('equipo vacío', n == 0)
    chequear('drive desconectado', page.evaluate("localStorage.getItem('sc-sesion')") is None)
    chequear('servidor conserva', len(SERV.get('usuarios/u1/registros', {})) >= 2)
    print('FIN', ok, 'ok', fallas, 'fallas')
    b.close()
