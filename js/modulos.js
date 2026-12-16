// ─────────────────────────────────────────────────────────────
// Registro de módulos y versión de la app.
// (Separado de config.js para que las actualizaciones no pisen
// tus claves de Google.)
//
// Para sumar un módulo: crear su carpeta en /modules y agregar una
// línea acá. El orden de la lista es el orden del menú.
// ─────────────────────────────────────────────────────────────

export const VERSION = '0.51.0';

export const MODULOS = [
  { id: 'home', nombre: 'Inicio', icono: 'inicio', archivo: './modules/home/modulo.js' },
  { id: 'tareas', nombre: 'Tareas', icono: 'tareas', archivo: './modules/tareas/modulo.js' },
  { id: 'familia', nombre: 'Familia', icono: 'casa', archivo: './modules/familia/modulo.js' },
  { id: 'finanzas', nombre: 'Finanzas', icono: 'finanzas', archivo: './modules/finanzas/modulo.js' },
  { id: 'bitacora', nombre: 'Bitácora', icono: 'bitacora', archivo: './modules/bitacora/modulo.js' },
  // Hábitos desaparece: cada hábito es una tarea de su sector (paso 3).
  // { id: 'habitos', nombre: 'Hábitos', icono: 'habitos', archivo: './modules/habitos/modulo.js' },
  // Compras está apagada (pedido de Matías, 0.48.0): el código sigue en modules/compras por si vuelve.
  // { id: 'compras', nombre: 'Compras', icono: 'compras', archivo: './modules/compras/modulo.js' },
  // En la PC vive dentro del Inicio (aviso arriba, Semana y Mes): no sale en la barra.
  { id: 'resumen', nombre: 'Resumen', icono: 'resumen', archivo: './modules/resumen/modulo.js', fueraDePC: true },
  // El Calendario pasó a Tareas › Mes en 0.50 (se abre también tocando la fecha en el Inicio).
];
