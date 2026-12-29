import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import * as R from "./lib/asignacion/reprogramar";
import { sumarDias } from "./lib/cierreExtreme";

/* ============================================================================
   REPROGRAMAR UN SERVICIO PARTICULAR (Comercial → Leads y cotizaciones)
   El registro de hoy se queda con su técnico para que lo cierre con su resultado, y el servicio pasa a la fecha nueva.
============================================================================ */

const manana = (hoy) => { let d = sumarDias(hoy, 1); if (new Date(`${d}T12:00:00`).getDay() === 0) d = sumarDias(d, 1); return d; };

export default function ReprogramarServicio({ ui, orden, registros, technicians, hoy, ocupado, error, onClose, onGuardar }) {
  const [fecha, setFecha] = useState(manana(hoy));
  const [tecnicoId, setTecnicoId] = useState("");
  const [motivo, setMotivo] = useState("");
  const deHoy = registros.filter((s) => R.dejaRegistro(s, hoy));
  const quien = [...new Set(deHoy.map((s) => String(s.tecnico2Nombre || "").replace(/_/g, " ")).filter(Boolean))].join(", ");
  const dias = [...new Set(deHoy.map((s) => s.date))].sort();
  const ultimo = dias[dias.length - 1] || "";
  const activos = (technicians || []).filter((t) => t.status === "Activo" && t.category !== "Administrativo").sort((a, b) => a.name.localeCompare(b.name, "es"));
  const falta = !fecha || fecha < hoy || (ultimo && fecha <= ultimo) ? `Elige una fecha posterior al ${ui.fmtDate(ultimo && ultimo >= hoy ? ultimo : sumarDias(hoy, -1))}.` : !motivo.trim() ? "Escribe el motivo." : "";
  return (
    <ui.Modal title={`Reprogramar el servicio ${orden.order_no}`} width={540} onClose={ocupado ? () => {} : onClose}
      footer={<><button className="amg-btn" disabled={ocupado} onClick={onClose}>Cancelar</button>
        <button className="amg-btn primary amg-repro-guardar" disabled={ocupado || !!falta} onClick={() => onGuardar({ fecha, tecnico: activos.find((t) => t.id === tecnicoId) || null, motivo: motivo.trim() })}>{ocupado ? "Reprogramando..." : `Reprogramar para el ${fecha ? ui.fmtDate(fecha) : "..."}`}</button></>}>
      <div className="amg-repro">
        {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
        <div className="amg-repro-hoy" style={{ padding: 10, background: "var(--panel-2)", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {deHoy.length ? <>El registro del <b>{dias.map((d) => ui.fmtDate(d)).join(", ")}</b> se queda con <b>{quien}</b> para que lo cierre con su resultado o causal. Además se crea el de la fecha nueva.</>
            : <>Este servicio todavía no tiene una visita con técnico hasta hoy: solo cambia de fecha.</>}
        </div>
        <label className="amg-label">Nueva fecha</label>
        <input type="date" className="amg-input amg-repro-fecha" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} />
        <label className="amg-label" style={{ marginTop: 10 }}>Técnico para la nueva fecha (opcional)</label>
        <select className="amg-select amg-repro-tecnico" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
          <option value="">Sin técnico: entra a Asignación ese día</option>{activos.map((t) => <option key={t.id} value={t.id}>{t.name.replace(/_/g, " ")}</option>)}
        </select>
        <label className="amg-label" style={{ marginTop: 10 }}>Motivo</label>
        <input className="amg-input amg-repro-motivo" placeholder="Ej.: el cliente canceló la cita y pide otro día" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        {falta && <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--red)" }}>{falta}</div>}
      </div>
    </ui.Modal>
  );
}
