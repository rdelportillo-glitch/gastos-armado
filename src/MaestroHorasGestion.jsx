import { useState, useEffect } from "react";
import { AlertTriangle, Check, Save } from "lucide-react";
import * as H from "./lib/gestiones/horas";

// Maestros → Llamadas y gestiones: horas laboradas por día de cada usuario. Con ellas se calcula el TMO en Reportes → Llamadas y gestiones.
export default function MaestroHorasGestion({ db, persist, addAudit, session }) {
  const [textos, setTextos] = useState(null); // id → "5:30"
  const [inicial, setInicial] = useState({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const usuarios = (db.users || []).filter((u) => u.active && u.role !== "tecnico" && u.role !== "cliente").sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));

  useEffect(() => {
    let vivo = true;
    H.cargarHoras()
      .then((guardado) => {
        if (!vivo) return;
        const min = H.minutosPorUsuario(db.users, guardado);
        const t = Object.fromEntries(Object.entries(min).map(([id, m]) => [id, m ? H.escribirHoras(m) : ""]));
        setInicial(guardado); setTextos(t);
      })
      .catch((e) => { if (vivo) setError(`No se pudieron leer las horas: ${e.message}`); });
    return () => { vivo = false; };
  }, []);

  if (!textos) return error ? <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div> : <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const guardar = async () => {
    setError(""); setMsg("");
    const malo = usuarios.find((u) => H.leerHoras(textos[u.id]) === null);
    if (malo) { setError(`Revisa las horas de ${malo.name}: escríbelas como 5:30.`); return; }
    const nuevo = { ...inicial };
    usuarios.forEach((u) => { nuevo[u.id] = H.leerHoras(textos[u.id]); });
    setBusy(true);
    try {
      await H.guardarHoras(nuevo, session.id);
      setInicial(nuevo);
      setTextos((t) => ({ ...t, ...Object.fromEntries(usuarios.map((u) => [u.id, nuevo[u.id] ? H.escribirHoras(nuevo[u.id]) : ""])) }));
      setMsg("Horas guardadas. El TMO del reporte de Llamadas y gestiones ya se calcula con ellas.");
      persist(addAudit(db, { userId: session.id, action: "Cambio de horas laboradas (TMO)", record: "gestiones_horas", oldValue: "-", newValue: usuarios.filter((u) => nuevo[u.id]).map((u) => `${u.name} ${H.escribirHoras(nuevo[u.id])}`).join(", ").slice(0, 480) || "sin horas" }));
    } catch (e) { setError(`No se pudieron guardar las horas: ${e.message}`); }
    setBusy(false);
  };

  return (
    <div className="amg-maestro-horas" style={{ maxWidth: 640 }}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        Horas que cada persona dedica por día a llamadas y gestiones. Con ellas se calcula el <b>TMO</b> en Reportes → Llamadas y gestiones.
        Escríbelas como <b>5:30</b>. Si la dejas vacía, esa persona no entra en el TMO.
      </div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 12 }}>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Usuario</th><th>Rol</th><th style={{ width: 170 }}>Horas laboradas por día</th></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td style={{ textTransform: "capitalize" }}>{u.role}</td>
                <td><input className="amg-input amg-horas-input" data-usuario={u.id} style={{ width: 110 }} placeholder="sin TMO" value={textos[u.id] || ""} onChange={(e) => { setMsg(""); setTextos({ ...textos, [u.id]: e.target.value }); }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="amg-btn primary amg-guardar-horas" disabled={busy} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar horas"}</button>
    </div>
  );
}
