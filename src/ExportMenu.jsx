import { useState, useEffect, useRef } from "react";
import { Download, ChevronDown } from "lucide-react";

/* ============================================================================
   Un solo botón "Exportar" que agrupa las descargas de una pantalla (CSV, Excel, PDF, imagen).
   items: [{ label, onClick, title, disabled }] o { header: "Título de sección" }; los valores vacíos se ignoran.
   La lista se dibuja fija sobre la pantalla (no la recortan las tarjetas ni las ventanas) y se abre hacia arriba si abajo no cabe.
============================================================================ */

const ANCHO = 300;

export default function ExportMenu({ items, label = "Exportar", busy = "", nota = "", disabled = false, primary = false, style }) {
  const [pos, setPos] = useState(null); // null = cerrado
  const boton = useRef(null);
  const lista = useRef(null);
  const visibles = (items || []).filter(Boolean);
  const abrible = visibles.some((i) => !i.header && !i.disabled);

  useEffect(() => {
    if (!pos) return undefined;
    const fuera = (e) => { if (![boton.current, lista.current].some((el) => el && el.contains(e.target))) setPos(null); };
    // Escape cierra solo el menú (no la ventana que lo contiene).
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); setPos(null); } };
    const mover = (e) => { if (!lista.current || !lista.current.contains(e.target)) setPos(null); };
    document.addEventListener("mousedown", fuera, true);
    document.addEventListener("keydown", tecla, true);
    window.addEventListener("scroll", mover, true);
    window.addEventListener("resize", mover);
    return () => { document.removeEventListener("mousedown", fuera, true); document.removeEventListener("keydown", tecla, true); window.removeEventListener("scroll", mover, true); window.removeEventListener("resize", mover); };
  }, [pos]);

  const alternar = () => {
    if (pos) { setPos(null); return; }
    const r = boton.current.getBoundingClientRect();
    const alto = visibles.length * 34 + (nota ? 70 : 12);
    const abajo = window.innerHeight - r.bottom - 12, arriba = r.top - 12;
    const haciaArriba = alto > abajo && arriba > abajo;
    const ancho = Math.min(ANCHO, window.innerWidth - 16);
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)), width: ancho, ...(haciaArriba ? { bottom: window.innerHeight - r.top + 4, maxHeight: arriba } : { top: r.bottom + 4, maxHeight: abajo }) });
  };

  return (
    <>
      <button type="button" ref={boton} className={`amg-btn amg-export-btn ${primary ? "primary" : ""}`} style={style} disabled={disabled || (!busy && !abrible)} aria-haspopup="menu" aria-expanded={!!pos} onClick={alternar}>
        <Download size={14} /> {busy || label} <ChevronDown size={13} />
      </button>
      {pos && (
        <div ref={lista} role="menu" className="amg-card amg-export-menu" style={{ position: "fixed", zIndex: 130, overflowY: "auto", padding: "6px 0", textAlign: "left", boxShadow: "0 10px 30px rgba(40,30,20,0.28)", ...pos }}>
          {visibles.map((i, n) => (i.header
            ? <div key={`h${n}`} style={{ padding: "7px 14px 3px", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--text-faint)" }}>{i.header}</div>
            : (
              <button type="button" role="menuitem" key={`${i.label}${n}`} className="amg-btn ghost amg-export-item" title={i.title || ""} disabled={i.disabled || !!busy}
                style={{ display: "flex", width: "100%", justifyContent: "flex-start", textAlign: "left", borderRadius: 0, padding: "7px 14px", whiteSpace: "normal" }}
                onClick={() => { setPos(null); i.onClick(); }}>
                {i.label}
              </button>
            )))}
          {nota && <div style={{ padding: "8px 14px 4px", marginTop: 4, borderTop: "1px solid var(--border)", fontSize: 11, color: "var(--text-faint)", lineHeight: 1.5 }}>{nota}</div>}
        </div>
      )}
    </>
  );
}
