import { Plus, X } from "lucide-react";
import * as T from "./lib/tv/tvData";

// Uno o varios televisores del mismo cliente: pulgadas y adicionales de cada uno. La tarifa se calcula por televisor.
export default function TvLista({ lista, cfg, defs, onChange, nota = null, clasePulgadas = "" }) {
  const varios = lista.length > 1;
  const cambiar = (i, p) => onChange(lista.map((t, j) => (j === i ? { ...t, ...p } : t)));
  return (
    <div className="amg-tvs">
      {lista.map((t, i) => (
        <div key={i} className="amg-tv-item" style={varios ? { border: "1px solid var(--border)", borderRadius: 8, padding: 10, marginBottom: 8 } : { marginBottom: 8 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ width: 220 }}>
              <label className="amg-label">Pulgadas del TV{varios ? ` ${i + 1}` : ""} * {!varios && nota}</label>
              <input type="number" min="1" className={`amg-input amg-tv-pulgadas ${clasePulgadas}`} value={t.pulgadas} onChange={(e) => cambiar(i, { pulgadas: e.target.value })} />
            </div>
            {varios && <div className="amg-tv-tarifa" style={{ fontSize: 12, color: "var(--text-dim)", paddingBottom: 8 }}>Tarifa: <b>{T.fmtCOP(T.calcPrecio({ ...cfg, acciones: defs }, t.pulgadas, t.acciones).total)}</b></div>}
            {varios && <button type="button" className="amg-btn ghost amg-tv-quitar" style={{ marginLeft: "auto" }} title="Quitar este televisor" onClick={() => onChange(lista.filter((_, j) => j !== i))}><X size={13} /> Quitar</button>}
          </div>
          {defs.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <label className="amg-label">Acciones adicionales{varios ? ` del TV ${i + 1}` : ""}</label>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {defs.map((a) => (
                  <label key={a.key} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5 }}>
                    <input type="checkbox" checked={!!t.acciones[a.key]} onChange={(e) => cambiar(i, { acciones: { ...t.acciones, [a.key]: e.target.checked } })} />
                    {a.nombre}{Number(a.valor) ? ` (+${T.fmtCOP(a.valor)})` : ""}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
      <button type="button" className="amg-btn amg-tv-agregar" style={{ fontSize: 12 }} onClick={() => onChange([...lista, { pulgadas: "", acciones: {} }])}><Plus size={13} /> Agregar otro televisor</button>
    </div>
  );
}
