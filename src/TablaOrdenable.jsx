import { Children, Fragment, cloneElement, isValidElement, useLayoutEffect, useReducer, useRef, useState } from "react";
import { valorDe, ordenarUnidades } from "./lib/ordenTabla";

// Reemplazo de <table> que ordena sus filas al pulsar un encabezado (ascendente → descendente → como estaba).
// Se usa igual que una tabla normal. Las filas de TOTAL se quedan en su sitio y las de detalle viajan con su fila.
// paginar = { datos, pagina, porPagina, alOrdenar }: el <tbody> recibe TODAS las filas y la tabla muestra la página después de ordenar.
// Un <th data-orden-propio> conserva el ordenamiento que ya tenía esa tabla.

// Cuántos <tr> produce un hijo del <tbody> (un Fragment puede traer la fila y su detalle).
const trsDe = (el) => (el.type === Fragment ? Children.toArray(el.props.children).reduce((n, c) => n + (isValidElement(c) ? trsDe(c) : 0), 0) : 1);

// Columna de cada encabezado que se puede pulsar, teniendo en cuenta colSpan y rowSpan.
function columnasDe(thead) {
  const out = new Map(), ocupadas = [];
  if (!thead) return out;
  [...thead.rows].forEach((tr, f) => {
    let c = 0;
    for (const th of tr.cells) {
      while (ocupadas[f]?.[c]) c++;
      for (let i = 0; i < th.rowSpan; i++) for (let j = 0; j < th.colSpan; j++) (ocupadas[f + i] ||= [])[c + j] = true;
      if (th.colSpan === 1 && th.textContent.trim() && !th.querySelector("input")) out.set(th, c);
      c += th.colSpan;
    }
  });
  return out;
}

function textoDe(td) {
  if (td.dataset.valor !== undefined) return td.dataset.valor;
  const sel = td.querySelector("select");
  if (sel) return sel.selectedOptions[0]?.text || "";
  return (td.innerText || td.textContent || "").split("\n").map((x) => x.trim()).find(Boolean) || "";
}

function leerFila(tr) {
  const valores = [];
  let combinadas = false;
  for (const td of tr.cells) {
    if (td.rowSpan > 1) combinadas = true;
    const v = valorDe(textoDe(td));
    for (let j = 0; j < td.colSpan; j++) valores.push(v);
  }
  const sola = tr.cells.length === 1 && tr.cells[0].colSpan > 1;
  const detalle = sola && !!tr.cells[0].querySelector("table");
  const fija = !detalle && (sola || tr.dataset.ordenFija !== undefined || /^(total|totales)\b/i.test(tr.cells[0] ? textoDe(tr.cells[0]) : ""));
  return { valores, detalle, fija, combinadas, firma: JSON.stringify([valores, detalle, fija]) };
}

export default function TablaOrdenable({ children, paginar, onClick, ...props }) {
  const ref = useRef(null);
  const [orden, setOrden] = useState(null);
  const [, repintar] = useReducer((x) => x + 1, 0);
  const cache = useRef({ datos: undefined, filas: new Map() });
  if (paginar && cache.current.datos !== paginar.datos) cache.current = { datos: paginar.datos, filas: new Map() };

  const hijos = Children.toArray(children);
  const cuerpo = hijos.find((h) => isValidElement(h) && h.type === "tbody");
  const unidades = cuerpo ? Children.toArray(cuerpo.props.children).filter(isValidElement) : [];
  const filas = cache.current.filas;
  const puede = orden && ![...filas.values()].some((x) => x.combinadas);
  let visibles = puede ? ordenarUnidades(unidades, filas, orden) : unidades;
  // Para ordenar una tabla paginada primero hay que leer todas sus filas: se pintan una vez (antes de que se vea) y luego queda la página.
  if (paginar && !(puede && unidades.some((u) => !filas.has(u.key)))) visibles = visibles.slice(paginar.pagina * paginar.porPagina, (paginar.pagina + 1) * paginar.porPagina);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    for (const th of columnasDe(t.tHead).keys()) {
      if (th.hasAttribute("data-orden-propio")) continue;
      const activo = orden && columnasDe(t.tHead).get(th) === orden.col;
      th.setAttribute("data-ordenable", "");
      if (activo) th.setAttribute("data-orden", orden.dir); else th.removeAttribute("data-orden");
    }
    const tb = t.tBodies[0];
    if (!orden || !tb) return;
    const trs = [...tb.rows];
    if (trs.length !== visibles.reduce((n, u) => n + trsDe(u), 0)) return; // una fila que no se sabe leer: se deja la tabla como está
    let p = 0, cambio = false;
    for (const u of visibles) {
      const info = leerFila(trs[p]);
      p += trsDe(u);
      if (filas.get(u.key)?.firma !== info.firma) { filas.set(u.key, info); cambio = true; }
    }
    if (cambio) repintar();
  });

  const clic = (e) => {
    onClick?.(e);
    const t = ref.current, th = e.target.closest?.("th");
    if (!th || th.closest("table") !== t || th.closest("thead") !== t.tHead) return;
    if (th.hasAttribute("data-orden-propio")) { setOrden(null); return; }
    if (e.target.closest("input, select, button, a, label")) return;
    const col = columnasDe(t.tHead).get(th);
    if (col === undefined) return;
    if (!orden) filas.clear();
    setOrden(!orden || orden.col !== col ? { col, dir: "asc" } : orden.dir === "asc" ? { col, dir: "desc" } : null);
    paginar?.alOrdenar?.();
  };

  return (
    <table ref={ref} onClick={clic} {...props}>
      {hijos.map((h) => (h === cuerpo ? cloneElement(h, undefined, visibles) : h))}
    </table>
  );
}
