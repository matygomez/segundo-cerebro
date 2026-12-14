import asyncio, sys
import os
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from t_sync import equipo, entrar_y_sync, chequear
import t_sync
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        A = await equipo(b)
        await entrar_y_sync(A)
        await A.goto('http://localhost:8765/#/ajustes/perfil'); await A.wait_for_timeout(1500)
        await A.click('text=Cambiar nombre'); await A.wait_for_timeout(400)
        await A.fill('dialog input, .formulario input, input[type=text]', 'Matias')
        await A.click('text=Guardar'); await A.wait_for_timeout(800)
        chequear('nombre en perfil', 'Matias' in await A.text_content('#pantalla'))
        await A.click('text=Cambiar contraseña'); await A.wait_for_timeout(400)
        await A.click('text=Mandar mail'); await A.wait_for_timeout(600)
        chequear('mail reset', await A.evaluate("localStorage.getItem('fakeReset')") == 'm@x.com')
        await A.click('.pc-us'); await A.wait_for_timeout(400)
        menu = await A.text_content('.pc-menu-us')
        chequear('menu', 'Matias' in menu and 'm@x.com' in menu and 'Salir de la cuenta' in menu and 'Mi perfil' in menu)
        await A.screenshot(path=os.path.join(AQUI, '..', 'capturas', 'menu.png'))
        await A.click('.pc-menu-us >> text=Salir de la cuenta'); await A.wait_for_timeout(400)
        await A.click('dialog.hoja button:text-is("Salir")'); await A.wait_for_timeout(800)
        chequear('salio', await A.evaluate("import('./js/core/servidor.js').then(s => s.mailActual())") == '')
        await A.screenshot(path=os.path.join(AQUI, '..', 'capturas', 'salio.png'))
        # celular
        C = await (await b.new_context(viewport={'width':390,'height':800}, service_workers='block')).new_page()
        print(t_sync.ok, 'ok', t_sync.fallas, 'fallas'); await b.close()
asyncio.run(main())
