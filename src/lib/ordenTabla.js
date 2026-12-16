// Cómo se compara el texto de las celdas al ordenar una tabla por un encabezado: fechas como fechas, plata y porcentajes como números, lo demás alfabético.
const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };
const MES = "(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\\.?";
const plano = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

const hora = (h, m, resto) => {
  let hh = Number(h || 0);
  if (/p\.?\s*m/.test(resto || "") && hh < 12) hh += 12;
  if (/a\.?\s*m/.test(resto || "") && hh === 12) hh = 0;
  return hh * 60 + Number(m || 0);
};
const dia = (a, m, d, min = 0) => ((a * 372 + m * 31 + d) * 1440) + min;

// Devuelve null (celda vacía), un número o el texto.
export function valorDe(texto) {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (!t || /^(-+|–|—|n\/a|sin dato)$/i.test(t)) return null;
  const p = plano(t);
  let m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(.*))?$/.exec(p);
  if (m) return dia(+m[3], +m[2], +m[1], m[4] ? hora(m[4], m[5], m[6]) : 0);
  m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[ t](\d{1,2}):(\d{2}).*)?$/.exec(p);
  if (m) return dia(+m[1], +m[2], +(m[3] || 0), m[4] ? hora(m[4], m[5]) : 0);
  m = new RegExp(`^(?:[a-z]{3,9}\\.?,? )?(\\d{1,2})(?: de)? ${MES}(?:(?: de)? (\\d{4}))?$`).exec(p);
  if (m) return dia(+(m[3] || 0), MESES[m[2]], +m[1]);
  m = new RegExp(`^${MES}(?: de)?[ -](\\d{4}|\\d{2})$`).exec(p);
  if (m) return dia(m[2].length === 2 ? 2000 + +m[2] : +m[2], MESES[m[1]], 0);
  m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s*m\.?)?$/.exec(p);
  if (m) return hora(m[1], m[2], m[3]);
  m = /^(\d+)\s*h(?:oras?)?\.?(?:\s*(\d+)\s*m(?:in)?\.?)?$/.exec(p);
  if (m) return Number(m[1]) * 60 + Number(m[2] || 0);

  // Número, con o sin $, signo, separadores de miles y una unidad corta o una aclaración: "$ 1.234.500", "-12,5 %", "3 de 8", "45 min", "12 (30 %)".
  m = /^([+\-−])?\s*\$?\s*([+\-−])?\s*(\d[\d.,]*)\s*(.*)$/.exec(p);
  if (m && /^(|%.*|\(.*|de \d.*|\/ ?\d.*|[x×]|pts?\.?.*|min\.?.*|h\.?|horas?|dias?.*|d\.?|und?s?\.?|unidades?|km.*|m|k|mm)$/.test(m[4])) {
    let n = m[3];
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n) && (n.match(/,/g).length > 1 || n.includes("."))) n = n.replace(/,/g, "");
    else n = n.replace(",", ".");
    const v = Number(n);
    if (!Number.isNaN(v)) return /[-−]/.test((m[1] || "") + (m[2] || "")) ? -v : v;
  }
  return t;
}

// Las celdas vacías quedan siempre al final, se ordene hacia donde se ordene.
export function comparar(a, b, dir) {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const na = typeof a === "number", nb = typeof b === "number";
  let r;
  if (na && nb) r = a - b;
  else if (na !== nb) r = na ? -1 : 1;
  else r = collator.compare(a, b);
  return dir === "desc" ? -r : r;
}

// unidades: [{ key }] en el orden original; info: Map(key → { valores, fija, detalle }).
// Las filas fijas (totales, separadores) no se mueven y parten la tabla en tramos; las de detalle viajan con la fila de arriba.
export function ordenarUnidades(unidades, info, orden) {
  const grupos = [];
  for (const u of unidades) {
    const i = info.get(u.key), ult = grupos[grupos.length - 1];
    if ((!i || i.detalle) && ult && !ult.fija) ult.unidades.push(u);
    else grupos.push({ fija: !!i?.fija, valor: i ? (i.valores[orden.col] ?? null) : null, unidades: [u] });
  }
  const out = [];
  let tramo = [];
  const cerrar = () => {
    tramo.map((g, n) => [g, n]).sort((x, y) => comparar(x[0].valor, y[0].valor, orden.dir) || x[1] - y[1]).forEach(([g]) => out.push(...g.unidades));
    tramo = [];
  };
  for (const g of grupos) {
    if (g.fija) { cerrar(); out.push(...g.unidades); } else tramo.push(g);
  }
  cerrar();
  return out;
}
