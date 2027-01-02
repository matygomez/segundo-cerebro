// ─────────────────────────────────────────────────────────────
// Volver atrás (gesto o botón del celular, o el del navegador) cierra
// lo que está abierto encima —una tarea, un cuadro, un detalle— en vez
// de mover la pantalla de fondo (0.73).
// Cada cosa que se abre agrega un paso al historial (misma dirección, sin
// cambiar la pantalla); volver atrás lo saca y la cierra. Si se cierra
// de otra forma (✕, Guardar), se saca ese paso solo si seguimos en él.
// Todos los cuadros de la app son <dialog> con showModal(): se engancha ahí.
// ─────────────────────────────────────────────────────────────

const pila = [];      // lo abierto, el de más arriba al final
let sig = 1;
let ignorar = 0;      // "atrás" que hicimos nosotros al cerrar algo

// Registra algo abierto. Devuelve la función para avisar que se cerró solo.
export function alAbrir(cerrar) {
  const x = { id: sig++, cerrar };
  pila.push(x);
  // El paso de abajo queda marcado: volver a él (y solo a él) es "atrás" para esto.
  history.replaceState({ ...(history.state || {}), debajo: x.id }, '');
  history.pushState({ capa: x.id }, '');
  return () => {
    const i = pila.indexOf(x);
    if (i < 0) return;
    pila.splice(i, 1);
    // Solo si seguimos en su paso (si después se navegó a otra pantalla, se deja).
    if (history.state?.capa === x.id) { ignorar++; history.back(); }
  };
}

function alVolver() {
  if (ignorar) { ignorar--; return; }
  // Ir a otra dirección (un enlace, #/…) también dispara esto: eso no es "atrás", lo maneja la pantalla.
  const x = pila.at(-1);
  if (x && history.state?.debajo === x.id) { pila.pop(); x.cerrar(); return; }
  // Un paso que quedó de algo ya cerrado: se salta.
  if (history.state?.capa && !pila.some(y => y.id === history.state.capa)) history.back();
}

export function iniciarAtras() {
  addEventListener('popstate', alVolver);
  const mostrar = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function (...args) {
    mostrar.apply(this, args);
    if (this.__atras) return;
    let porAtras = false;
    const quitar = alAbrir(() => { porAtras = true; this.close(); });
    this.__atras = true;
    this.addEventListener('close', () => { this.__atras = false; if (!porAtras) quitar(); }, { once: true });
  };
}
