import { useState, useEffect } from "react";
import { Save, Check, AlertTriangle } from "lucide-react";
import { guardarValorKm, pesosZona } from "./lib/viaticoBiver";

// Valor general del kilómetro para el Viático Biver. Solo el administrador lo cambia.
export default function ValorKmPanel({ valorKm, puedeEditar, userId, onGuardado }) {
  const [texto, setTexto] = useState(String(valorKm));
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState(null); // { ok, texto }
  useEffect(() => { setTexto(String(valorKm)); }, [valorKm]);
  const nuevo = Number(texto);
  const valido = texto.trim() !== "" && Number.isFinite(nuevo) && nuevo >= 0;
  const guardar = async () => {
    setBusy(true); setAviso(null);
    try { await guardarValorKm(nuevo, userId); onGuardado(nuevo, valorKm); setAviso({ ok: true, texto: `Guardado: ${pesosZona(nuevo)} por kilómetro.` }); }
    catch (e) { setAviso({ ok: false, texto: `No se pudo guardar: ${e.message}` }); }
    setBusy(false);
  };
  return (
    <div className="amg-card amg-valor-km" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12.5 }}>
      <label className="amg-label" style={{ margin: 0 }}>Valor del kilómetro ($)</label>
      <input type="number" min="0" step="100" className="amg-input" style={{ width: 130 }} value={texto} disabled={!puedeEditar} onChange={(e) => { setTexto(e.target.value); setAviso(null); }} />
      {puedeEditar && <button className="amg-btn primary" disabled={busy || !valido || nuevo === valorKm} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar valor"}</button>}
      <span style={{ color: "var(--text-faint)" }}><b>Viático Biver</b> = Km × valor del kilómetro. Si una zona se paga distinto, edítala con el lápiz y ponle su propio valor.</span>
      {aviso && <span style={{ color: aviso.ok ? "var(--green)" : "var(--red)" }}>{aviso.ok ? <Check size={13} /> : <AlertTriangle size={13} />} {aviso.texto}</span>}
    </div>
  );
}
