// ─────────────────────────────────────────────────────────────
// Inicio: la configuración que comparten la PC y el celular.
//
// Desde 0.41/0.42 los paneles del Inicio tienen un orden fijo
// (modules/home/pc.js, con los panelesPC de cada módulo); acá solo
// queda lo del memento mori, que se elige en Configuración › Inicio.
// Se guarda en las preferencias de la app y vale para todos los equipos.
// ─────────────────────────────────────────────────────────────

import { configInicio } from './preferencias.js';

export const MEMENTO_INICIAL = { nacimiento: '', estilo: 'mezcla', frase: 'auto', fraseTexto: '', fraseAutor: '', unaLinea: true, vida: 100 };

// Devuelve { cfg } con el memento mori (lo guardado sobre lo de fábrica).
export async function armarInicio() {
  return { cfg: { ...MEMENTO_INICIAL, ...configInicio() } };
}

// Lo que se guarda: solo el memento (sin la lista vieja de cuadros y botones).
export function aGuardar(cfg) {
  const { items: _i, botones: _b, ...memento } = cfg;
  return memento;
}
