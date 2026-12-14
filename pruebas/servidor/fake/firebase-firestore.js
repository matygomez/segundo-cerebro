const pedir = async (ruta, cuerpo) => (await fetch('/__fake/' + ruta, { method: 'POST', body: JSON.stringify(cuerpo) })).json();
const conHora = (d) => ({ ...d, actualizado: { toMillis: () => d.actualizado } });
const foto = (lista) => ({ docs: lista.map(x => ({ data: () => conHora(x), metadata: { hasPendingWrites: false } })) });
export const getFirestore = () => ({});
export const collection = (b, ...partes) => ({ ruta: partes.join('/') });
export const doc = (col, id) => ({ ruta: col.ruta, id });
export const where = (campo, op, v) => ({ desde: v.ms });
export const query = (col, w) => ({ ruta: col.ruta, desde: w.desde });
export const Timestamp = { fromMillis: (ms) => ({ ms }) };
export const serverTimestamp = () => '__ts__';
export async function getDocs(q) { return foto(await pedir('get', { ruta: q.ruta, desde: q.desde || 0, pasada: true })); }
export function writeBatch() { const w = []; return { set: (d, datos) => w.push({ ruta: d.ruta, id: d.id, datos }), commit: () => pedir('commit', w) }; }
export function onSnapshot(q, cb) {
  let desde = q.desde || 0, vivo = true;
  (async function vuelta() {
    while (vivo) {
      await new Promise(r => setTimeout(r, 400));
      const lista = await pedir('get', { ruta: q.ruta, desde });
      const nuevos = lista.filter(x => x.actualizado > desde);
      if (nuevos.length) { desde = Math.max(...nuevos.map(x => x.actualizado)); cb({ docChanges: () => foto(nuevos).docs.map(d => ({ type: 'modified', doc: d })) }); }
    }
  })();
  return () => { vivo = false; };
}
