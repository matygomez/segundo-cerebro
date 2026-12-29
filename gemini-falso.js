// Vista previa: en lugar de Gemini, un intérprete simple que separa el texto con reglas.
// (En la app real lo hace Gemini con tu clave; acá no hay internet hacia Google.)
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sinTilde = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function fechaDe(t) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (/pasado manana/.test(t)) { d.setDate(d.getDate() + 2); return iso(d); }
  if (/manana/.test(t)) { d.setDate(d.getDate() + 1); return iso(d); }
  if (/\bhoy\b/.test(t)) return iso(d);
  const i = DIAS.findIndex(x => new RegExp(`\\b${x}\\b`).test(t));
  if (i >= 0) { d.setDate(d.getDate() + (((i - d.getDay()) + 7) % 7 || 7)); return iso(d); }
  return '';
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function una(frag) {
  const t = sinTilde(frag);
  const num = (re) => { const m = t.match(re); return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : 0; };
  const hora = (t.match(/a las (\d{1,2})(?::(\d{2}))?/) || []);
  const h = hora[1] ? `${hora[1].padStart(2, '0')}:${hora[2] || '00'}` : '';
  if (/axel|bebe/.test(t)) {
    const peso = num(/(\d+(?:[.,]\d+)?) ?(?:kg|kilo)/), alt = num(/(\d+(?:[.,]\d+)?) ?cm/);
    const fiebre = num(/(\d{2}(?:[.,]\d)?) ?(?:de fiebre|grados)/) || (/fiebre/.test(t) ? num(/(\d{2}(?:[.,]\d)?)/) : 0);
    if (peso || alt || /fiebre|vacuna|remedio|ibuprofeno|paracetamol|tos|vomit/.test(t))
      return { tipo: 'bebe', titulo: peso ? `Peso: ${String(peso).replace('.', ',')} kg` : alt ? `Altura: ${alt} cm` : fiebre ? `Fiebre ${String(fiebre).replace('.', ',')} °C` : cap(frag.replace(/^(axel|el bebe)\s*/i, '')),
        peso, altura: alt, fecha: '', nota: /ibuprofeno|paracetamol/.test(t) ? (t.match(/ibuprofeno|paracetamol/)[0] + (h ? ` a las ${h}` : '')) : '' };
  }
  if (/capitulo|episodio|temporada|\bvi\b/.test(t)) {
    const e = num(/(?:capitulo|episodio|el) (\d+)/), s = num(/temporada (\d+)/);
    const nombre = (frag.match(/(?:de|vi) ([A-ZÁÉÍÓÚ][\wáéíóúñ ]+)$/) || [])[1] || frag.split(' de ').pop();
    return { tipo: 'serie', titulo: nombre.trim(), temporada: s || 1, episodio: e || 1 };
  }
  const plata = num(/\$? ?(\d{1,3}(?:\.\d{3})+|\d{3,})/);
  if (plata && /cobre|me pagaron|me depositaron|sueldo|aguinaldo|ingres|me devolvieron|vendi/.test(t)) {
    const que = /sueldo|aguinaldo/.test(t) ? t.match(/sueldo|aguinaldo/)[0] : (frag.match(/(?:de|por) ([a-záéíóúñ ]+?)(?: \$?\d|$)/i) || [])[1] || 'Ingreso';
    return { tipo: 'ingreso', titulo: cap(que.trim()), importe: plata, fecha: '' };
  }
  if (plata && /transfer|pase|mande|movi|ahorre|pague la tarjeta|pague la visa/.test(t)) {
    const a = (frag.match(/(?:a|al|hacia) ((?:la |el )?[A-Za-záéíóúñ ]+?)(?: \$?\d|$)/) || [])[1] || 'otra cuenta';
    return { tipo: 'transferencia', titulo: `A ${a.trim()}`, importe: plata, fecha: '' };
  }
  if (plata && /pag|gast|compr|\$|sali|cost/.test(t)) {
    const que = (frag.match(/(?:de|en|un|una|unos|unas) ([a-záéíóúñ ]+?)(?: \$?\d|$)/i) || frag.match(/compr[oóé] ([a-záéíóúñ ]+?)(?: \$?\d|$)/i) || [])[1] || 'Gasto';
    return { tipo: 'gasto', titulo: cap(que.trim()), importe: plata, de: /paula/.test(t) ? 'pareja' : /panal|casa|axel|super/.test(t) ? 'familia' : 'vos', fecha: '' };
  }
  if (/^idea|recordar que|ocurrio/.test(t)) return { tipo: 'nota', titulo: cap(frag.replace(/^idea:?\s*/i, '')) };
  const tit = frag.replace(/\b(hoy|ma[nñ]ana|pasado ma[nñ]ana|el (lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))\b/gi, '').replace(/a las \d{1,2}(:\d{2})?/i, '').replace(/\s+/g, ' ').trim();
  return { tipo: 'tarea', titulo: cap(tit.replace(/^(tengo que|hay que)\s*/i, '')), fecha: fechaDe(t), hora: h };
}
function interpretar(texto) {
  return texto.split(/,(?!\d)|;|\.\s|\by\b(?= (?:el|la|mañana|hoy|axel|paula|pagu|compr|llamar|vi\b|tengo))/i).map(s => s.trim()).filter(s => s.length > 2).map(una);
}
const fetchReal = window.fetch.bind(window);
window.fetch = async (url, op) => {
  if (!String(url).includes('generativelanguage')) return fetchReal(url, op);
  await new Promise(r => setTimeout(r, 900));
  const pedido = JSON.parse(op.body).contents[0].parts[0].text;
  const texto = (pedido.match(/Texto: """([\s\S]*)"""/) || [])[1] || pedido;
  const json = JSON.stringify(interpretar(texto));
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: json }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
