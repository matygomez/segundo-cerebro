// ─────────────────────────────────────────────────────────────
// Fusión de registros. No depende de nada: se prueba aislada.
//
// Cada registro tiene: id, datos, creado, modificado, borrado, dispositivo.
// Regla: por cada id gana la versión con "modificado" más reciente.
// Si empatan, gana la marcada como borrada; si sigue el empate,
// decide el id de dispositivo, así todos los equipos llegan
// exactamente al mismo resultado.
// ─────────────────────────────────────────────────────────────

export function ganador(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (a.modificado !== b.modificado) return a.modificado > b.modificado ? a : b;
  if (!!a.borrado !== !!b.borrado) return a.borrado ? a : b;
  return (a.dispositivo || '') >= (b.dispositivo || '') ? a : b;
}
