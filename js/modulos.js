// ─────────────────────────────────────────────────────────────
// Registro de módulos y versión de la app.
// (Separado de config.js para que las actualizaciones no pisen
// tus claves de Google.)
//
// Para sumar un módulo: crear su carpeta en /modules y agregar una
// línea acá. El orden de la lista es el orden del menú.
// ─────────────────────────────────────────────────────────────

export const VERSION = '0.67.1';

export const MODULOS = [
  { id: 'home', nombre: 'Inicio', icono: 'inicio', archivo: './modules/home/modulo.js' },
  // Anotar (la Bandeja única) no va en el menú: es el botón fijo junto a Buscar.
  { id: 'bandeja', nombre: 'Anotar', icono: 'bandeja', oculto: true, archivo: './modules/bandeja/modulo.js' },
  { id: 'tareas', nombre: 'Tareas', icono: 'tareas', archivo: './modules/tareas/modulo.js' },
  { id: 'familia', nombre: 'Familia', icono: 'casa', archivo: './modules/familia/modulo.js' },
  { id: 'salud', nombre: 'Salud', icono: 'salud', archivo: './modules/salud/modulo.js' },
  { id: 'finanzas', nombre: 'Finanzas', icono: 'finanzas', archivo: './modules/finanzas/modulo.js' },
  { id: 'bitacora', nombre: 'Bitácora', icono: 'bitacora', archivo: './modules/bitacora/modulo.js' },
  // Hábitos desaparece: cada hábito es una tarea de su sector (paso 3).
  // { id: 'habitos', nombre: 'Hábitos', icono: 'habitos', archivo: './modules/habitos/modulo.js' },
  // Compras está apagada (pedido de Matías, 0.48.0): el código sigue en modules/compras por si vuelve.
  // { id: 'compras', nombre: 'Compras', icono: 'compras', archivo: './modules/compras/modulo.js' },
  // El Calendario pasó a Tareas › Mes en 0.50 y el Resumen se repartió en 0.52 (clima → Inicio,
  // "Tu mes y patrimonio" → Finanzas, la semana → la revisión de Tareas, el globo → Tareas).
];
