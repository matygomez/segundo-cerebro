# Inicio en la PC (0.52): franja con fecha/tiempo/memento (el globo de la revisión solo si hay una pendiente),
# paneles fijos de cada módulo, sin columna; el viejo Resumen lleva al Inicio. El celular, en una columna.
from playwright.sync_api import sync_playwright
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
exec(open('viejas/test_020.py').read().split("\nwith sync_playwright")[0])
exec(open('semilla_resumen.py').read())
with sync_playwright() as p:
  b=p.chromium.launch()
  for w, hgt in ((1366, 700), (1920, 940)):
    cx=b.new_context(viewport={'width':w,'height':hgt}); page=cx.new_page(); err=[]
    page.on('pageerror',lambda e: err.append(str(e)))
    page.goto(U); page.wait_for_timeout(800); page.evaluate(SEED); page.evaluate(SEEDH); page.evaluate(SEEDR)
    page.goto(U+'#/tareas'); page.wait_for_timeout(500); page.goto(U+'#/home'); page.wait_for_timeout(3000)
    chk(page.locator('.ip').count()==1, f'{w}: Inicio de la PC')
    lugares=page.evaluate("[...document.querySelectorAll('.ip-card')].map(c=>[...c.classList].find(x=>x.startsWith('ip-')&&x!=='ip-card'))"); print(lugares)
    chk(lugares==['ip-dia','ip-habitos','ip-mes','ip-bitacora','ip-semana','ip-viendo'], 'los seis paneles en su lugar')
    chk(page.evaluate("getComputedStyle(document.querySelector('.pc-colw')).display")=='none', 'sin columna')
    chk(page.locator('.pc-mods [data-id="resumen"]').count()==0, 'Resumen fuera de la barra')
    chk(page.evaluate("document.documentElement.scrollHeight<=innerHeight+2 && document.documentElement.scrollWidth<=innerWidth"), 'entra en una pantalla')
    chk(page.locator('.clp-ahora').count()==1, 'Mi día con la línea de ahora')
    chk(page.locator('.clp-sem .clp-dia').count()==7, 'semana de 7 días')
    # 0.52: sin revisión pendiente no hay globo arriba y se ve el memento; el tiempo es del Inicio,
    # "Quién quiero ser" de Tareas y "Tu mes y patrimonio" de Finanzas.
    chk(page.locator('.id-globo').count()==0 and page.locator('.ip-mm').is_visible(), 'sin revisión pendiente: memento (sin globo)')
    chk(page.locator('.ip-habitos h2').inner_text()=='Quién quiero ser / Objetivos', 'Quién quiero ser / Objetivos en el lugar de hábitos')
    chk(page.locator('.ip-mes .ip-sec').count()>=1, 'Tu mes y patrimonio desde Finanzas')
    # Tocar un día de la semana lo muestra en Mi día; "Hoy" vuelve.
    page.locator('.clp-dia:not(.hoy)').first.click(); page.wait_for_timeout(800)
    chk(page.locator('.ip-dia h2').inner_text()!='Mi día', 'otro día en Mi día')
    page.locator('.ip-dia .ip-enlace').click(); page.wait_for_timeout(800)
    chk(page.locator('.ip-dia h2').inner_text()=='Mi día', 'vuelve a hoy')
    page.screenshot(path=S+f'inicio_pc_{w}.png')
    page.goto(U+'#/resumen/mes'); page.wait_for_timeout(2500)
    chk(page.evaluate('location.hash')=='#/home', 'el viejo Resumen lleva al Inicio')
    print(w, err[:3]); chk(not err, 'sin errores')
    cx.close()
  cx=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True); page=cx.new_page()
  page.goto(U+'#/home'); page.wait_for_timeout(1500)
  # Desde 0.42 el celular usa la misma pantalla en una columna: Mi día con la tira de la semana, sin botones ni "Anotá algo".
  chk(page.locator('.ip.ip-cel').count()==1 and page.locator('.ip-tira .clp-dia').count()==7, 'celular: una columna con la tira de la semana')
  chk(page.locator('.clp-agenda').count()==1 and page.locator('.clp-d24').count()==0 and page.locator('.captura-form, .accesos').count()==0, 'celular: Mi día como lista, sin botones ni captura')
  chk(page.locator('.menu-item[data-id="resumen"]').count()==0, 'celular: Resumen fuera de la barra de abajo')
  print('FIN', ok, 'ok', len(fallas), 'fallas', fallas)
