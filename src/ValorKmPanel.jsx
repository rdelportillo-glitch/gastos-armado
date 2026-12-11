import { useState, useEffect } from "react";
import { Save, Check, AlertTriangle } from "lucide-react";
import { guardarValoresKm, pesosZona } from "./lib/viaticoBiver";

const CAMPOS = [{ key: "biver", label: "Valor km Viático Biver ($)" }, { key: "tecnico", label: "Valor km Viático Técnico ($)" }];
const comoTexto = (v) => ({ biver: String(v.biver), tecnico: String(v.tecnico) });

// Valores generales del kilómetro para el Viático Biver y el Viático Técnico. Solo el administrador los cambia.
export default function ValorKmPanel({ valores, puedeEditar, userId, onGuardado }) {
  const [texto, setTexto] = useState(comoTexto(valores));
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState(null); // { ok, texto }
  useEffect(() => { setTexto(comoTexto(valores)); }, [valores.biver, valores.tecnico]);
  const nuevos = { biver: Number(texto.biver), tecnico: Number(texto.tecnico) };
  const valido = CAMPOS.every(({ key }) => texto[key].trim() !== "" && Number.isFinite(nuevos[key]) && nuevos[key] >= 0);
  const cambio = CAMPOS.some(({ key }) => nuevos[key] !== valores[key]);
  const guardar = async () => {
    setBusy(true); setAviso(null);
    try { await guardarValoresKm(nuevos, userId); onGuardado(nuevos, valores); setAviso({ ok: true, texto: `Guardado: Biver ${pesosZona(nuevos.biver)} y Técnico ${pesosZona(nuevos.tecnico)} por kilómetro.` }); }
    catch (e) { setAviso({ ok: false, texto: `No se pudo guardar: ${e.message}` }); }
    setBusy(false);
  };
  return (
    <div className="amg-card amg-valor-km" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12.5 }}>
      {CAMPOS.map(({ key, label }) => (
        <label key={key} className={`amg-valor-km-${key}`} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span className="amg-label" style={{ margin: 0 }}>{label}</span>
          <input type="number" min="0" step="100" className="amg-input" style={{ width: 110 }} value={texto[key]} disabled={!puedeEditar} onChange={(e) => { setTexto({ ...texto, [key]: e.target.value }); setAviso(null); }} />
        </label>
      ))}
      {puedeEditar && <button className="amg-btn primary" disabled={busy || !valido || !cambio} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar valores"}</button>}
      <span style={{ color: "var(--text-faint)", flex: "1 1 100%" }}>Cada viático = Km × su valor del kilómetro. Si una zona tiene otro valor para el <b>Viático Biver</b>, edítala con el lápiz y pónselo (sale marcada con *).</span>
      {aviso && <span style={{ color: aviso.ok ? "var(--green)" : "var(--red)" }}>{aviso.ok ? <Check size={13} /> : <AlertTriangle size={13} />} {aviso.texto}</span>}
    </div>
  );
}
