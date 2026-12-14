# Datos de ejemplo de Tareas y funciones comunes (U, chk, SEED…) que usan otras pruebas.
# Salió de test_tareas.py (0.48), que quedó en viejas/.
from playwright.sync_api import sync_playwright
U='http://localhost:8765/'; S=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/capturas/'
ok=0; fallas=[]
def chk(c,n):
    global ok
    if c: ok+=1
    else: fallas.append(n); print('FALLA',n)
SEED="""async () => {
  const D = await import('/js/core/datos.js'); const c = (n) => D.coleccion('tareas', n);
  const p=(x)=>String(x).padStart(2,'0'); const f=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
  const per = await c('areas').crear({ nombre: 'Personal', orden: 1, archivada: false });
  const tra = await c('areas').crear({ nombre: 'Trabajo', orden: 2, archivada: false });
  const mud = await c('proyectos').crear({ nombre: 'Mudanza', areaId: per, orden: 1, archivado: false });
  const proc = await c('proyectos').crear({ nombre: 'Procedimientos', areaId: tra, orden: 1, archivado: false });
  const sec = await c('secciones').crear({ nombre: 'Pendientes de firma', proyectoId: proc, orden: 1 });
  const T = (titulo, d, areaId='', proyectoId='', seccionId='', estado='pendiente') => c('tareas').crear({ titulo, fecha: d===null?'':f(d), hora:'', estado, areaId, proyectoId, seccionId, etiquetas:[], subtareas:[], adjuntos:[], orden: Date.now()+Math.random() });
  await T('Pagar seguro', -2, per); await T('Llamar mecánico', -1, per, mud);
  await T('Revisar recepción', 0, tra, proc); await T('Comprar cajas', 0, per, mud); await T('Responder mails', 0, tra);
  await T('Idea suelta', null); await T('Armar clase', 1, per);
  await T('Informe semanal', 2, tra); await T('Contratar flete', 3, per, mud); await T('Lejos', 20, tra);
  await T('Revisar stock', null, tra, proc, sec); await T('Firmar contrato', null, per, mud, '', 'hecha');
  await T('Cortar pasto', null, per);
  for (let i=0;i<14;i++) await T('Relleno '+i, i%5+1, tra);
}"""
def tx(page, sel): return page.locator(sel).first.inner_text().replace('\xa0',' ')
def hojas(page): return [x.get_attribute('title') for x in page.locator('.tr-hojas .tr-pest').all()]
def swipe(page, sel, dx):
    page.evaluate("""([sel,dx])=>{const el=document.querySelector(sel);const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;
      const ev=(t,cx)=>el.dispatchEvent(new PointerEvent(t,{pointerType:'touch',clientX:cx,clientY:y,bubbles:true,pointerId:7}));
      ev('pointerdown',x);for(let i=1;i<=8;i++)ev('pointermove',x+dx*i/8);ev('pointerup',x+dx);}""", [sel,dx])
