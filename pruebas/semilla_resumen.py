# Datos de ejemplo del Resumen (SEEDR). Salió de test_021.py (0.48), que quedó en viejas/.
SEEDR="""async () => {
  const D = await import('/js/core/datos.js');
  const p=(x)=>String(x).padStart(2,'0'); const f=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
  const T = (n) => D.coleccion('tareas', n);
  for (let k=1;k<40;k++) await T('tareas').crear({ titulo:'Hecha '+k, estado:'hecha', completada: Date.now()-k*864e5*0.9, fecha:'', areaId:'', proyectoId:'', etiquetas:[], subtareas:[], adjuntos:[], orden:k });
  await T('tareas').crear({ titulo:'Preparar examen teórico CLU', estado:'pendiente', fecha:'', notas:'módulo 3 normativa', areaId:'', proyectoId:'', etiquetas:[], subtareas:[], adjuntos:[], orden:1 });
  const F=(n)=>D.coleccion('finanzas',n);
  const cu = await F('cuentas').crear({nombre:'Banco', tipo:'cuenta', saldoInicial:100000, orden:1});
  const su = await F('categorias').crear({nombre:'Súper', tipo:'variable', orden:1, presupuestos:[{desde:'2020-01', monto:120000}]});
  const ing = await F('categorias').crear({nombre:'Sueldo', tipo:'ingreso', orden:2});
  for (let k=1;k<30;k+=3) await F('movimientos').crear({tipo:'gasto', fecha:f(-k), importe:8000+k*100, cuentaId:cu, categoriaId:su, descripcion:'Súper Coto'});
  await F('movimientos').crear({tipo:'ingreso', fecha:f(-10), importe:500000, cuentaId:cu, categoriaId:ing, descripcion:'Cuota curso CLU'});
  const B=(n)=>D.coleccion('bitacora',n);
  await B('notas').crear({titulo:'Programa del curso CLU', carpetaId:'', texto:'Módulo 3: normativa y tenencia para el examen', props:{}, etiquetas:[], fijada:false, papelera:0, adjuntos:[]});
}"""
