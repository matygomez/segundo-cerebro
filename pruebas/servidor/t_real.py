import asyncio
import os
AQUI = os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/opt/pw-browsers/chromium-1243/chrome-linux/chrome' if __import__('os').path.exists('/opt/pw-browsers/chromium-1243/chrome-linux/chrome') else '/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':1366,'height':800})
        logs=[]
        pg.on('console', lambda m: logs.append(m.type+': '+m.text))
        pg.on('pageerror', lambda e: logs.append('ERR '+str(e)))
        await pg.goto('http://localhost:8765/')
        await pg.wait_for_timeout(2500)
        await pg.evaluate("import('./js/core/entrar.js').then(m => m.mostrarEntrar())")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(AQUI, '..', 'capturas', 'entrar-pc.png'))
        await pg.fill('.entrar input[name=mail]', 'prueba-no-existe-xyz@example.com')
        await pg.fill('.entrar input[name=clave]', 'cualquiera123')
        await pg.click('.entrar button[type=submit]')
        await pg.wait_for_timeout(6000)
        print('error:', await pg.text_content('.entrar-error'))
        await pg.screenshot(path=os.path.join(AQUI, '..', 'capturas', 'entrar-err.png'))
        print('\n'.join(l for l in logs if 'ERR' in l or 'error' in l.lower())[:2000])
        await b.close()
asyncio.run(main())
