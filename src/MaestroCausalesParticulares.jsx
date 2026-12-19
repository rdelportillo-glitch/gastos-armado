import { useState, useEffect } from "react";
import { AlertTriangle, Check, Plus } from "lucide-react";
import * as C from "./lib/causalesParticulares";

// Maestros → Causales: qué puede pedir un cliente particular y cuánto de la tarifa se le cobra.
export default function MaestroCausalesParticulares({ db, persist, addAudit, session }) {
  const [lista, setLista] = useState(null);
  const [guardada, setGuardada] = useState([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { C.cargarCausales().then((l) => { setLista(l.map((c) => ({ ...c }))); setGuardada(l); }).catch((e) => setError(`No se pudieron leer las causales de particulares: ${e.message}`)); }, []);

  const cambiar = (id, cambios) => { setMsg(""); setError(""); setLista((l) => l.map((c) => (c.id === id ? { ...c, ...cambios } : c))); };
  const resumen = (l) => l.map((c) => `${c.nombre} ${c.porcentaje}%${c.activo === false ? " (inactiva)" : ""}`).join(", ");
  const guardar = async () => {
    const malo = C.problema(lista);
    if (malo) { setError(malo); return; }
    setBusy(true); setError("");
    try {
      const nueva = await C.guardarCausales(lista, session.id);
      await persist(addAudit(db, { userId: session.id, action: "Cambio de causales de particulares", record: "causales_particulares", oldValue: resumen(guardada), newValue: resumen(nueva) }));
      setGuardada(nueva); setLista(nueva.map((c) => ({ ...c }))); setMsg("Guardado. Se usa en las próximas cotizaciones; las ya guardadas conservan su valor.");
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <div className="amg-card amg-causales-particulares" style={{ padding: 14, marginBottom: 16 }}>
      <div style={{ fontWeight: 600 }}>Servicios particulares · qué pide el cliente</div>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", margin: "4px 0 10px" }}>Se elige en Leads y cotizaciones junto a la línea y sublínea. El valor es el porcentaje del tarifario de particulares.</div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 8, color: "var(--green)" }}><Check size={14} /> {msg}</div>}
      {lista && (<>
        <table className="amg-table" style={{ maxWidth: 560 }}>
          <thead><tr><th>Causal</th><th style={{ width: 150 }}>% de la tarifa</th><th style={{ width: 80 }}>Activa</th></tr></thead>
          <tbody>{lista.map((c) => (
            <tr key={c.id} className="amg-cp-fila">
              <td><input className="amg-input amg-cp-nombre" value={c.nombre} onChange={(e) => cambiar(c.id, { nombre: e.target.value })} placeholder="Nombre" /></td>
              <td><input type="number" min="1" className="amg-input amg-mono amg-cp-porcentaje" value={c.porcentaje} onChange={(e) => cambiar(c.id, { porcentaje: e.target.value })} /></td>
              <td style={{ textAlign: "center" }}><input type="checkbox" className="amg-cp-activa" checked={c.activo !== false} onChange={(e) => cambiar(c.id, { activo: e.target.checked })} /></td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button className="amg-btn amg-cp-agregar" onClick={() => setLista((l) => [...l, { id: `cp${Date.now().toString(36)}`, nombre: "", porcentaje: 100, activo: true }])}><Plus size={14} /> Agregar</button>
          <button className="amg-btn primary amg-cp-guardar" disabled={busy} onClick={guardar}>{busy ? "Guardando..." : "Guardar cambios"}</button>
        </div>
      </>)}
    </div>
  );
}
