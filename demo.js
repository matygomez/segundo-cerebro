// Vista previa: datos de ejemplo (inventados) y después la app.
const semillas = [
async () => {
  const D = await import('./js/core/datos.js'); const db = await import('./js/core/db.js');
  const c = n => D.coleccion('tareas', n);
  const iso = (n) => { const f = new Date(); f.setDate(f.getDate() + n); return f.toISOString().slice(0,10).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$1-$2-$3'); };
  const loc = (n) => { const f = new Date(); f.setDate(f.getDate() + n); return `${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}-${String(f.getDate()).padStart(2,'0')}`; };
  const A = {};
  let o = 1;
  for (const [n, ic] of [['Personal','persona'],['Muchtek','maletin'],['Familia','casa'],['U762','diana']]) A[n] = await c('areas').crear({ nombre: n, icono: ic, orden: o++, archivada: false });
  const P = {};
  for (const [a, n] of [['Personal','Salud'],['Personal','Someday'],['Muchtek','Logística'],['Muchtek','Procedimientos'],['Familia','Vacaciones de enero'],['Familia','Casa'],['U762','Torneo de marzo'],['U762','Equipo']]) P[n] = await c('proyectos').crear({ nombre: n, areaId: A[a], orden: o++, archivado: false });
  const T = (titulo, extra) => c('tareas').crear({ titulo, estado: 'pendiente', fecha: '', hora: '', notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: o++, ...extra });
  const hechaHace = (dias, h=10) => { const f = new Date(); f.setDate(f.getDate() - dias); f.setHours(h, 15); return f.getTime(); };
  await T('Renovar el DNI', { areaId: A.Personal, fecha: loc(-3), etiquetas: ['tramite'], duracion: 15 });
  await T('Pagar la patente', { areaId: A.Personal, fecha: loc(-1), etiquetas: ['tramite'] });
  await T('Revisar el resumen de la Visa', { areaId: A.Personal, fecha: loc(0), hora: '20:30', duracion: 20 });
  await T('Entrenar', { areaId: A.Personal, fecha: loc(0), hora: '18:00', duracion: 60, repeticion: { tipo: 'semanal', cada: 1 } });
  await T('Turno con el dentista', { areaId: A.Personal, proyectoId: P.Salud, fecha: loc(2), hora: '17:30' });
  await T('Análisis de sangre', { areaId: A.Personal, proyectoId: P.Salud });
  await T('Renovar receta', { areaId: A.Personal, proyectoId: P.Salud, estado: 'hecha', completada: hechaHace(4) });
  await T('Leer "Hábitos atómicos"', { areaId: A.Personal, proyectoId: P.Someday });
  await T('Curso de fotografía', { areaId: A.Personal, proyectoId: P.Someday });
  await T('Informe mensual de stock', { areaId: A.Muchtek, proyectoId: P['Logística'], fecha: loc(0), hora: '09:00', duracion: 120, etiquetas: ['compu'] });
  await T('Reunión con proveedores', { areaId: A.Muchtek, proyectoId: P['Logística'], fecha: loc(3), hora: '10:00', etiquetas: ['llamar'] });
  await T('Cierre de inventario', { areaId: A.Muchtek, proyectoId: P['Logística'], fecha: loc(12) });
  await T('Mover stock de devoluciones', { areaId: A.Muchtek, proyectoId: P['Logística'], estado: 'hecha', completada: hechaHace(1, 15) });
  await T('Actualizar PG-LOG-012 Recepción', { areaId: A.Muchtek, proyectoId: P.Procedimientos, fecha: loc(4) });
  await T('Tablero de indicadores', { areaId: A.Muchtek });
  await T('Responder mail de RRHH', { areaId: A.Muchtek, estado: 'hecha', completada: hechaHace(0, 9) });
  await T('Llevar el auto al taller', { areaId: A.Familia, fecha: loc(-2) });
  await T('Comprar regalo para el cumple de Sofi', { areaId: A.Familia, fecha: loc(-1), etiquetas: ['comprar'] });
  await T('Llamar a mamá', { areaId: A.Familia, fecha: loc(0), etiquetas: ['llamar'], duracion: 15 });
  await T('Tareas CASA', { areaId: A.Familia, fecha: loc(0), hora: '14:00', duracion: 90 });
  await T('Reservar la cabaña', { areaId: A.Familia, proyectoId: P['Vacaciones de enero'], fecha: loc(8) });
  await T('Comparar pasajes', { areaId: A.Familia, proyectoId: P['Vacaciones de enero'] });
  await T('Elegir destino', { areaId: A.Familia, proyectoId: P['Vacaciones de enero'], estado: 'hecha', completada: hechaHace(6, 21) });
  await T('Arreglar canilla del baño', { areaId: A.Familia, proyectoId: P.Casa, fecha: loc(4) });
  await T('Revisar seguro del hogar', { areaId: A.Familia, fecha: loc(10), inicio: loc(7) });
  await T('Mandar fotos del auto al seguro', { areaId: A.Familia, estado: 'hecha', completada: hechaHace(0, 11) });
  await T('Preparar la mochila para la práctica', { areaId: A.U762, fecha: loc(0), hora: '21:00' });
  await T('Inscribirse en el torneo', { areaId: A.U762, proyectoId: P['Torneo de marzo'], fecha: loc(23) });
  await T('Comprar munición', { areaId: A.U762, proyectoId: P.Equipo, etiquetas: ['comprar'] });
  const viejos = [['Llamar al plomero por la pérdida', 12], ['Averiguar curso de primeros auxilios', 9], ['Idea: checklist de viaje', 5], ['Pedir presupuesto de racks', 3], ['Comprar pilas para el control', 0]];
  const ids = [];
  for (const [t] of viejos) ids.push(await T(t, { areaId: '' }));
  const regs = await db.registrosDeGrupo('tareas/tareas');
  for (const r of regs) { const k = viejos.findIndex(v => v[0] === r.datos.titulo); if (k >= 0) r.creado = Date.now() - viejos[k][1] * 86400000; }
  await db.guardarRegistros(regs);
  await c('filtros').crear({ nombre: 'Llamadas', nuevo: { etiq: ['llamar'] }, icono: 'persona', orden: 'fecha', numero: true });
  return 'ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const c = n => D.coleccion('finanzas', n);
  let o = 1;
  const G = {};
  for (const n of ['Bancos', 'Efectivo', 'Reservas']) G[n] = await c('grupos').crear({ nombre: n, orden: o++ });
  const C = {};
  const cta = async (n, g, s, extra = {}) => { C[n] = await c('cuentas').crear({ nombre: n, tipo: 'cuenta', grupoId: G[g], saldoInicial: s, orden: o++, ...extra }); };
  const ING = 4493345.95;
  const GASTOS_EF = 721000 + 25758.02 + 599515.31 + 42002.77 + 10768 + 588060 + 31000 + 1481439.48 - 38888.87 - 212906.73;
  await cta('MercadoPago', 'Bancos', 1453.91);
  await cta('Banco Nacion', 'Bancos', 0);
  await cta('Brubank', 'Bancos', 0);
  await cta('Billetera', 'Efectivo', 56040 - ING + GASTOS_EF);
  await cta('Caja', 'Efectivo', 600000);
  await cta('Fondo (Credito)', 'Reservas', 111977.28, { tipo: 'reserva', fondoCredito: true });
  C.Nexo = await c('cuentas').crear({ nombre: 'Nexo', tipo: 'inversion', saldoInicial: 3158250.1, orden: o++ });
  const K = {};
  K.MercadoPago = await c('creditos').crear({ nombre: 'MercadoPago', diaCierre: 28, diaVencimiento: 10, orden: o++ });
  K.Naranja = await c('creditos').crear({ nombre: 'Naranja', diaCierre: 28, diaVencimiento: 10, orden: o++ });
  const cat = (nombre, tipo, extra = {}) => c('categorias').crear({ nombre, tipo, orden: o++, ...extra });
  const F = {};
  const fijo = async (n, g, pres, auto, dia, extra = {}) => { F[n] = await cat(n, 'fijo', { grupoFijo: g, presupuestos: [{ desde: '2026-01', monto: pres }], automatico: auto, dia: dia || null, ...extra }); };
  await fijo('Alquiler', 'familia', 721000, false, 10); await fijo('Gas', 'familia', 61118.94, true);
  await fijo('Electricidad', 'familia', 25758.02, true, 13); await fijo('Supermercado', 'familia', 560000, false);
  await fijo('Seguro Casa', 'familia', 28480.09, true, 19); await fijo('Internet + Celular', 'familia', 45000, true, 13, { cerrados: ['2026-11'] });
  await fijo('Streaming', 'familia', 26460, false); await fijo('Jardin', 'familia', 588060, false, 10);
  await fijo('Seguro Auto', 'familia', 133141, true); await fijo('Strix', 'familia', 41206.96, true);
  await fijo('IA', 'personal', 31000, true); await fijo('Peluqueria', 'personal', 15000, false); await fijo('Nafta', 'personal', 26548.08, false);
  await fijo('Seguro Moto', 'personal', 61651.84, true); await fijo('Mant. Naranja', 'personal', 35147.65, true, 28);
  const V = {};
  for (const [p, subs] of [['Personal', ['Elementos', 'Hobbies / Salidas']], ['Casa', ['Delivery', 'Muebles']], ['Bebe', ['Medicina / Insumos']], ['Transporte', ['Auto / Moto', 'Uber']], ['Adicionale', ['Regalos', 'Otro']]]) {
    const id = await cat(p, 'variable'); for (const s of subs) V[s] = await cat(s, 'variable', { padreId: id });
  }
  const sueldo = await cat('Sueldo', 'ingreso');
  const mov = (x) => c('movimientos').crear(x);
  await mov({ tipo: 'ingreso', fecha: '2026-11-01', importe: ING, cuentaId: C.Billetera, categoriaId: sueldo, descripcion: 'Sueldo' });
  let d = 2;
  for (const [n, imp] of [['Alquiler', 721000], ['Electricidad', 25758.02], ['Supermercado', 599515.31], ['Internet + Celular', 42002.77], ['Streaming', 10768], ['Jardin', 588060], ['IA', 31000]])
    await mov({ tipo: 'gasto', fecha: `2026-11-${String(d++).padStart(2, '0')}`, importe: imp, cuentaId: C.Billetera, categoriaId: F[n], descripcion: n });
  for (const [s, imp] of [['Elementos', 810165.59 - 38888.87 - 212906.73], ['Hobbies / Salidas', 12400], ['Delivery', 197436], ['Muebles', 61000], ['Medicina / Insumos', 48000], ['Auto / Moto', 100020], ['Uber', 112337.89], ['Regalos', 110000], ['Otro', 30080]])
    await mov({ tipo: 'gasto', fecha: '2026-11-12', importe: imp, cuentaId: C.Billetera, categoriaId: V[s], descripcion: s });
  await mov({ tipo: 'gasto', fecha: '2026-11-03', importe: 38888.87, creditoId: K.MercadoPago, cuotas: 1, categoriaId: V.Elementos, descripcion: 'Compra MP' });
  await mov({ tipo: 'gasto', fecha: '2026-11-04', importe: 212906.73, creditoId: K.Naranja, cuotas: 1, categoriaId: V.Elementos, descripcion: 'Compra Naranja' });
  await mov({ tipo: 'rendimiento', fecha: '2026-11-15', importe: 243470.9, cuentaId: C.Nexo });
  await c('ajustes').crear({ clave: 'panel', columnas: [['cuentas', 'inversiones'], ['fijos'], ['variables', 'credito', 'prestamos']] });
  return 'ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const c = n => D.coleccion('bitacora', n);
  const ahora = Date.now(), dia = 864e5;
  let o = 1;
  const K = {};
  const carp = async (k, nombre, padre = '', extra = {}) => { K[k] = await c('carpetas').crear({ nombre, padreId: padre ? K[padre] : '', color: '', icono: '', orden: o++, base: false, campos: [], vistas: [], ...extra }); };
  // Nombres con número, como los tiene Matias (la app tiene que sacar el número y numerar sola).
  await carp('doc', '1 - Documentacion'); await carp('pers', '1.1 - Personales', 'doc'); await carp('mati', '1.1.1 - Matias Gomez', 'pers');
  await carp('recibos', '1.1.1.1 - Recibos de sueldo', 'mati'); await carp('tecno', '1.1.1.1.2 - Tecnoperfiles / Muchtek', 'recibos'); await carp('firmas', '1.1.1.1.2.1 - Firmas', 'tecno');
  await carp('sinfirmar', '1.1.1.1.2.2 - Sin firmar', 'tecno'); await carp('dni', '1.1.1.2 - DNI y pasaporte', 'mati');
  await carp('casa', '1.2 - Casa', 'doc'); await carp('serv', 'Servicios', 'casa'); await carp('garantias', 'Garantías y manuales', 'casa');
  await carp('salud', '2 - Salud'); await carp('estudios', 'Estudios', 'salud'); await carp('bebe', 'Bebé', 'salud');
  await carp('autos', '3 - Autos y moto');
  await carp('trabajo', '4 - Muchtek'); await carp('reuniones', 'Reuniones', 'trabajo');
  await carp('papeles', '5 - Papeles'); await carp('impuestos', 'Impuestos', 'papeles'); await carp('banco', 'Bancos y tarjetas', 'papeles');
  await carp('recetas', '6 - Recetas', '', { icono: '🍲' });
  await carp('ideas', '7 - Ideas', '', { icono: '💡' });
  await carp('libros', '8 - Libros', '', { icono: '📚', base: true, campos: [{ id: 'autor', nombre: 'Autor', tipo: 'texto' }, { id: 'estado', nombre: 'Estado', tipo: 'seleccion', opciones: ['Leyendo', 'Leído', 'Quiero leer'] }, { id: 'nota', nombre: 'Puntaje', tipo: 'numero' }] });
  const nota = async (titulo, k, texto, hace, extra = {}) => c('notas').crear({ titulo, carpetaId: k ? K[k] : '', texto, props: {}, etiquetas: [], adjuntos: [], modificado: ahora - hace * dia, creado: ahora - (hace + 3) * dia, ...extra });
  const arch = (que, de, fecha, monto = 0, extra = {}) => ({ archivo: { que, de, fecha, vence: '', monto, contenido: '', huella: 'h' + (o++), original: que + '.pdf', lectura: 'ok', revisado: true, driveId: '', ...extra } });
  await nota('Factura Edesur noviembre', 'serv', 'Consumo 312 kWh. #factura #luz', 2, arch('Factura de luz', 'Edesur', '2026-11-05', 25758.02, { vence: '2026-11-25' }));
  await nota('Factura Metrogas octubre', 'serv', '#factura #gas', 22, arch('Factura de gas', 'Metrogas', '2026-10-08', 58210));
  await nota('Telecentro: plan y claves del router', 'serv', 'Plan 1000 megas + celular. Router en el living. #casa/wifi', 40);
  await nota('Garantía heladera Samsung', 'garantias', 'Vence 03/2028. Comprada en Frávega. #garantia', 120, arch('Garantía', 'Samsung', '2025-03-14'));
  await nota('Manual lavarropas Drean', 'garantias', '#manual', 300, arch('Manual', 'Drean', '2023-06-01'));
  await nota('Análisis de sangre 2026', 'estudios', 'Colesterol 182, glucemia 91. Repetir en un año. #salud/analisis', 9, arch('Análisis clínico', 'Laboratorio Hidalgo', '2026-11-12'));
  await nota('Turno dermatólogo', 'salud', 'Dra. Pereyra, jueves 27 a las 10:30. Llevar estudios. #turno', 1);
  await nota('Vacunas de Sofi', 'bebe', '- 2 meses ✔\n- 4 meses ✔\n- 6 meses: 15 de diciembre #vacunas', 5, { fijada: true });
  await nota('Pediatra: indicaciones', 'bebe', 'Paracetamol 2,5 ml cada 6 h si pasa 38°. #salud', 14);
  await nota('Service Corolla 60.000 km', 'autos', 'Cambio de aceite, filtros y pastillas. #auto/service', 33, arch('Factura service', 'Toyota Maipú', '2026-10-21', 312500));
  await nota('Seguro moto: póliza 2026', 'autos', '#seguro', 60, arch('Póliza', 'La Caja', '2026-09-01', 61651.84));
  await nota('VTV Corolla', 'autos', 'Vence en marzo. #auto', 80);
  await nota('Reunión semanal 18/11', 'reuniones', '- Migrar servidor de mails\n- Presupuesto cámaras #muchtek/reunion', 5);
  await nota('Reunión semanal 11/11', 'reuniones', '#muchtek/reunion', 12);
  await nota('Clientes: contraseñas de routers', 'trabajo', 'Ver gestor. #muchtek', 18, { fijada: true });
  await nota('Presupuesto cámaras Oficina Centro', 'trabajo', '8 cámaras IP + NVR. #muchtek/presupuesto', 3, arch('Presupuesto', 'Hikvision', '2026-11-19', 1840000));
  await nota('Ganancias: deducciones 2026', 'impuestos', 'Alquiler, prepaga, servicio doméstico. #impuestos', 25);
  await nota('Monotributo noviembre', 'impuestos', '#impuestos', 7, arch('Comprobante de pago', 'ARCA', '2026-11-16', 42386));
  await nota('Resumen Visa octubre', 'banco', '#tarjeta', 28, arch('Resumen de tarjeta', 'Banco Nación', '2026-10-28', 418900));
  await nota('Guiso de lentejas', 'recetas', 'Lentejas, chorizo, panceta, zapallo. 1 h 30. #receta/invierno', 45);
  await nota('Pan casero sin amasado', 'recetas', '500 g harina, 7 g levadura, 400 ml agua. #receta', 70);
  await nota('Ideas para el cumple de Sofi', 'ideas', 'Temática animales de la granja. #familia', 4);
  await nota('Segundo Cerebro: cosas para pedir', 'ideas', 'Widget de Bitácora. #app', 0.2, { fijada: true });
  await nota('El nombre del viento', 'libros', '', 50, { props: { autor: 'Patrick Rothfuss', estado: 'Leído', nota: 9 } });
  await nota('Hábitos atómicos', 'libros', '', 10, { props: { autor: 'James Clear', estado: 'Leyendo', nota: 8 } });
  await nota('Sapiens', 'libros', '', 90, { props: { autor: 'Yuval Harari', estado: 'Quiero leer' } });
  await nota('Recibo de sueldo octubre 2026', 'firmas', 'Firmado el 5/11. #sueldo', 18, arch('Recibo de sueldo', 'Tecnoperfiles SA', '2026-10-31', 1850400));
  await nota('Recibo de sueldo septiembre 2026', 'firmas', '#sueldo', 48, arch('Recibo de sueldo', 'Tecnoperfiles SA', '2026-09-30', 1792300));
  await nota('Recibo de sueldo noviembre 2026', 'sinfirmar', 'Falta firmar. #sueldo', 1, arch('Recibo de sueldo', 'Tecnoperfiles SA', '2026-11-20', 1912000));
  await nota('Link: cómo armar una red mesh', '', 'https://ejemplo.com/mesh', 1);
  await nota('Foto ticket ferretería', '', '', 0.5, arch('Ticket', 'Ferretería Lugano', '2026-11-22', 18450, { revisado: false }));
  await nota('Anotar: llamar al plomero', '', '', 2);
  await c('recordatorios').crear({ notaId: (await c('notas').listar()).find(n => n.titulo === 'Turno dermatólogo').id, fecha: new Date(ahora).toISOString().slice(0, 10) });
  await c('pendientes').crear({ estado: 'listo', original: 'IMG_20261122_1830.jpg', tipo: 'image/jpeg', via: 'Compartido desde el celular', adjunto: { nombre: 'IMG_20261122_1830.jpg' }, propuesta: { titulo: 'Ticket supermercado Coto', carpetaId: K.casa, que: 'Ticket', de: 'Coto', fecha: '2026-11-22', monto: 48210 } });
  await c('pendientes').crear({ estado: 'listo', original: 'resumen_naranja.pdf', tipo: 'application/pdf', via: 'Subido en la PC', adjunto: { nombre: 'resumen_naranja.pdf' }, propuesta: { titulo: 'Resumen Naranja noviembre', carpetaId: K.banco, que: 'Resumen de tarjeta', de: 'Naranja', fecha: '2026-11-20', monto: 35147.65 } });
  return 'semilla bitácora ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const c = n => D.coleccion('familia', n);
  const p = (x) => String(x).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const l = new Date(); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); const lunes = iso(l);
  await c('config').crear({ pareja: 'Paula', bebe: 'Axel', tel: '', jardin: { dias: [0, 1, 2, 3, 4], entrada: '08:00', salida: '17:00', viaje: 15 }, siLosDos: 'pareja',
    personas: [{ n: 'Abuela', tel: '' }, { n: 'Tía Lu', tel: '' }], mensaje: { hora: '07:00', jardin: true, comida: true, trabajo: true, gastos: true }, avisos: { dejar: 20, cuidar: 30 } });
  const C = (n, momento, antes = [], comodin = false) => c('comidas').crear({ n, momento, antes, comodin });
  await C('Milanesas con puré', 'a', [{ t: 'Sacar las milanesas del freezer', dia: 1, hora: '21:30' }]);
  await C('Pollo al horno con verduras', 'n', [{ t: 'Descongelar el pollo', dia: 0, hora: '09:00' }]);
  await C('Tarta de verdura', 'a'); await C('Pastas con tuco', 'n'); await C('Arroz con pollo', 'm');
  await C('Hamburguesas caseras', 'n'); await C('Ensalada completa', 'm');
  await C('Fideos con manteca y queso', 'a', [], true); await C('Huevos revueltos con tostadas', 'a', [], true);
  await c('semanas').crear({ lunes,
    turnos: [{}, {}, {}, {}, { desde: '14:00', hasta: '22:00' }, {}, {}],
    yo: [null, null, null, null, { desde: '08:00', hasta: '16:30' }, null, null],
    menu: [['Arroz con pollo', 'Milanesas con puré'], ['Tarta de verdura', 'Pollo al horno con verduras'], ['Ensalada completa', 'Pastas con tuco'], ['', 'Hamburguesas caseras'], ['', ''], ['', ''], ['', '']],
    manual: {}, especiales: {}, asignado: {}, sale: {} });
  return 'familia ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const c = n => D.coleccion('tareas', n);
  const loc = (n) => { const f = new Date(); f.setDate(f.getDate() + n); return `${f.getFullYear()}-${String(f.getMonth()+1).padStart(2,'0')}-${String(f.getDate()).padStart(2,'0')}`; };
  const area = await c('areas').crear({ nombre: 'Salud', icono: 'persona', orden: 3, archivada: false, frase: 'Soy una persona que entrena y se cuida' });
  await c('tareas').crear({ titulo: 'Entrenar', estado: 'pendiente', fecha: loc(0), hora: '19:00', duracion: 60, notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: 900, areaId: area, repeticion: { tipo: 'diaria', cada: 1 }, habito: { minima: '15 min de cinta', minMin: 15 } });
  await c('tareas').crear({ titulo: 'Pesarme', estado: 'pendiente', fecha: loc(0), notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: 901, areaId: area, repeticion: { tipo: 'semanal', cada: 1 }, habito: { minima: '', minMin: 2 } });
  return 'ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const t = (n) => D.coleccion('tareas', n), f = (n) => D.coleccion('familia', n);
  const p = (x) => String(x).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const hoy = iso(new Date());
  // Tu base ya guardada (como si hubieras tocado "Usar así").
  await t('ajustes').crear({ clave: 'base', base: { levantarse: '06:30', horas: 8, avisoDormir: 30,
    comidas: [{ id: 'desayuno', n: 'Desayuno', hora: '07:00', min: 20, bloquea: false, aviso: 0 }, { id: 'almuerzo', n: 'Almuerzo', hora: '13:00', min: 45, bloquea: false, aviso: 0 }, { id: 'cena', n: 'Cena', hora: '21:00', min: 45, bloquea: true, aviso: 15 }],
    trabajo: { n: 'Muchtek', area: 'Muchtek', dias: [0, 1, 2, 3, 4], desde: '09:00', hasta: '18:00', traslado: 30, aviso: 15 } } });
  // Rutinas = tareas que se repiten con sus pasos como subtareas y "Es un hábito".
  const personal = (await t('areas').listar()).find(a => a.nombre === 'Personal');
  const rutina = async (titulo, hora, duracion, minima, pasos) => {
    const id = await t('tareas').crear({ titulo, estado: 'pendiente', fecha: hoy, hora, duracion, notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: 800, areaId: personal.id,
      repeticion: { tipo: 'diaria', cada: 1 }, habito: { minima, minMin: 5 } });
    let o = 1;
    for (const x of pasos) await t('tareas').crear({ titulo: x, estado: 'pendiente', fecha: '', hora: '', notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: o++, areaId: personal.id, padreId: id });
  };
  // Familia: hoy no hay jardín y Paula trabaja → lo cuidás vos (para ver el aviso de poca energía).
  const cfg = (await f('config').listar())[0];
  await f('config').actualizar(cfg.id, { jardin: { ...cfg.jardin, dias: [0, 1, 2, 3, 4, 5] } });
  await f('sinclase').crear({ fecha: hoy, motivo: 'Jornada docente' });
  const l = new Date(); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); const lunes = iso(l);
  const i = (new Date().getDay() + 6) % 7;
  const sem = (await f('semanas').listar()).find(s => s.lunes === lunes);
  const turnos = [{}, {}, {}, {}, {}, {}, {}]; turnos[i] = { desde: '08:00', hasta: '18:00' };
  if (sem) await f('semanas').actualizar(sem.id, { turnos });
  else await f('semanas').crear({ lunes, turnos, yo: [null, null, null, null, null, null, null], menu: [['', ''], ['', ''], ['', ''], ['', ''], ['', ''], ['', ''], ['', '']], manual: {}, especiales: {}, asignado: {}, sale: {} });
  // 0.59: guarniciones, desayunos, salud de Axel, un período, personas con parentesco y tareas para Paula.
  const fc = (n) => D.coleccion('familia', n);
  for (const n of ['Puré', 'Ensalada mixta', 'Arroz blanco']) await fc('comidas').crear({ n, tipo: 'guarnicion', momento: 'a', comodin: false, antes: [] });
  for (const n of ['Tostadas con queso', 'Yogur con cereales']) await fc('comidas').crear({ n, tipo: 'desayuno', momento: 'a', comodin: false, antes: [] });
  await fc('config').actualizar(cfg.id, { personas: [{ n: 'Marta', parentesco: 'abuela', tel: '+54 9 11 5555 0000' }, { n: 'Lu', parentesco: 'tía', tel: '' }], salud: { pediatra: 'Dra. Gómez', telPediatra: '4444-0000', obra: 'OSDE 210', sangre: '0+', alergias: 'Ninguna conocida' } });
  const sum = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return iso(x); };
  await fc('salud').crear({ tipo: 'control', fecha: sum(9), hora: '10:30', titulo: 'Control de los 18 meses', nota: '' });
  await fc('salud').crear({ tipo: 'vacuna', fecha: sum(-20), titulo: 'Triple viral', nota: 'Sin fiebre después' });
  await fc('periodos').crear({ desde: sum(20), hasta: sum(48), motivo: 'Vacaciones del jardín', cuida: 'esp:Marta' });
  const fam = (await t('areas').listar()).find(a => a.nombre === 'Familia');
  const P = (titulo, fecha = '', hora = '') => t('tareas').crear({ titulo, estado: 'pendiente', fecha, hora, notas: '', etiquetas: [], subtareas: [], adjuntos: [], orden: 950, areaId: fam.id, para: 'pareja' });
  await P('Comprar pañales'); await P('Llamar al pediatra por la vacuna', hoy, '11:00'); await P('Pasar a buscar el regalo de Sofi', sum(2));
  // Salud de Axel: visitas y crecimiento. Gastos de la familia y de Paula (este mes y el anterior).
  await fc('salud').crear({ tipo: 'visita', fecha: sum(-12), medico: 'Guardia Htal. Italiano', motivo: 'Fiebre 38,5', dijo: 'Angina viral', indicaciones: 'Reposo y mucho líquido', remedios: 'Ibuprofeno cada 8 h por 3 días' });
  for (const [d, kg, cm] of [[-200, 9.1, 74], [-140, 9.8, 77], [-80, 10.4, 79.5], [-20, 11.0, 82]]) await fc('salud').crear({ tipo: 'medida', fecha: sum(d), peso: kg, altura: cm });
  const fin = (n) => D.coleccion('finanzas', n);
  const cats = (await fin('categorias').listar()).filter(c => c.tipo !== 'ingreso');
  const cuenta = (await fin('cuentas').listar())[0];
  const G = (dias, importe, desc, ci, de) => fin('movimientos').crear({ tipo: 'gasto', fecha: sum(dias), importe, descripcion: desc, categoriaId: cats[ci % cats.length]?.id || '', cuentaId: cuenta?.id || '', de });
  await G(-1, 85000, 'Supermercado', 0, 'familia'); await G(-3, 42000, 'Pañales y farmacia', 1, 'familia'); await G(-5, 23000, 'Verdulería', 0, 'pareja');
  await G(-9, 120000, 'Ropa de Axel', 2, 'familia'); await G(-30, 95000, 'Supermercado', 0, 'familia'); await G(-34, 30000, 'Farmacia', 1, 'pareja'); await G(-60, 70000, 'Supermercado', 0, 'familia');
  return 'rutinas ok';
}
,
async () => {
  const D = await import('./js/core/datos.js');
  const ahora = Date.now(), h = 36e5, dia = 864e5;
  await D.coleccion('bitacora', 'ajustes').crear({ clave: 'gemini', api: 'demo', ok: true });
  const carp = await D.coleccion('bitacora', 'carpetas').crear({ nombre: 'Filmoteca', icono: '', color: '#6B4E9B', padreId: '', sistema: 'filmoteca', orden: 0, base: false, campos: [], vistas: [] });
  await D.coleccion('bitacora', 'notas').crear({ titulo: 'Severance', carpetaId: carp, texto: '', props: {}, etiquetas: [], adjuntos: [], creado: ahora - 30 * dia,
    cine: { tipo: 'tv', titulo: 'Severance', anio: 2022, estado: 'viendo', calificacion: 0, vistos: { '2-1': '2026-12-10', '2-2': '2026-12-15', '2-3': '2026-12-20' }, vistas: [], agregada: ahora - 30 * dia, ultimo: ahora - 9 * dia, manual: true } });
  const e = D.coleccion('bandeja', 'entradas');
  const g1 = 'g1', t1 = 'Paula compró pañales 8.500 y el viernes vence la luz';
  await e.crear({ grupo: g1, texto: t1, tipo: 'gasto', titulo: 'Pañales', importe: 8500, de: 'pareja', fecha: '', estado: 'pendiente', cuando: ahora - 3 * h });
  await e.crear({ grupo: g1, texto: t1, tipo: 'tarea', titulo: 'Pagar la luz', fecha: '2027-01-01', hora: '', estado: 'pendiente', cuando: ahora - 3 * h });
  await e.crear({ grupo: 'g2', texto: 'idea: armar una caja de juguetes que roten cada semana', tipo: 'nota', titulo: 'Caja de juguetes que roten cada semana', estado: 'pendiente', cuando: ahora - 9 * dia });
}
,
];
try {
  if (!localStorage.getItem('demo-bandeja-c-1')) {
    for (const s of semillas) { try { await s(); } catch (e) { console.warn('semilla', e); } }
    localStorage.setItem('demo-bandeja-c-1', '1');
  }
} catch (e) { console.warn(e); }
try {
  const db = await import('./js/core/db.js');
  const d = new Date();
  await db.escribirMeta('drive:ordenado', true);
  await db.escribirMeta('copia:ultima', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
} catch (e) { console.warn(e); }
await import('./gemini-falso.js');
if (!location.hash) location.hash = '#/';
await import('./js/app.js');
