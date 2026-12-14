// ─────────────────────────────────────────────────────────────
// Módulo Resumen: revisión de la semana, resumen del mes y estadísticas.
//
// No guarda datos de los otros módulos: se los pide (ctx.pedir) a
// Tareas, Hábitos, Finanzas y Bitácora. Solo guarda tus revisiones.
// En el Inicio, arriba de todo, un cuadro que se desliza: el aviso del mes,
// el de la semana y el resumen del día (desde la hora de Configurar).
// ─────────────────────────────────────────────────────────────

import { pantallaResumen, cargarEstilos } from './vistas.js';
import { crearModelo } from './datos.js';
import { panelesResumen } from './pc.js';
import { leerAjustes, clima } from './dia.js';

export default {
  id: 'resumen',
  nombre: 'Resumen',

  // Inicio de la PC: el tiempo, el aviso (en la franja de arriba) y "Tu mes y patrimonio".
  panelesPC(ctx) {
    return panelesResumen(ctx, { cargarEstilos });
  },

  acciones: {
    // El tiempo de hoy (sin pedir permiso de ubicación): { temp, codigo, max, min, lluvia, horas24 } o null.
    async 'resumen-clima'(_, ctx) {
      return clima(await leerAjustes(ctx)).catch(() => null);
    },
    // El foco que escribiste en la revisión, para la semana que empieza en "lunes".
    async 'resumen-foco'({ lunes } = {}, ctx) {
      const [a, m, d] = String(lunes).split('-').map(Number);
      const f = new Date(a, m - 1, d - 7);
      const anterior = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
      return (await crearModelo(ctx).leer('semana', anterior))?.foco || '';
    },
  },

  pantalla(contenedor, ctx, sub = []) {
    return pantallaResumen(contenedor, ctx, sub);
  },
};
