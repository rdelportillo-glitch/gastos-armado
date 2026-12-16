import { useState, useEffect, useCallback, useRef } from "react";
import { PhoneOff, X } from "lucide-react";
import * as A from "./lib/auditoriaCancelacion";

/* ============================================================================
   Alertas de Monitoreos → Auditorías, cuando el cliente desmiente lo que reportó el técnico: no canceló (fue el técnico)
   o no confirma la novedad de un NO ARMADO POR NOVEDAD o de un ARMADO CON NOVEDAD.
   Funcionan como las de la gestión preventiva (campana, cuadro emergente y franja) pero son aparte: otro ícono, otro color y su propia lista.
   Las ven el administrador y el operador.
============================================================================ */

const COLOR = "#7b3fb3";
const FONDO = "rgba(123,63,179,0.09)";
const hora = (iso) => { try { return new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true }); } catch (e) { return ""; } };

export function useAlertasAuditoria(session) {
  const activo = !!session && (session.role === "admin" || session.role === "operador");
  const [alertas, setAlertas] = useState([]);
  const [nueva, setNueva] = useState(null);
  const vistas = useRef(null);
  const cargar = useCallback(async () => {
    if (!activo) return;
    try {
      const a = await A.cargarAlertas({ userId: session.id });
      setAlertas(a);
      const sinLeer = a.filter((x) => !x.leida);
      if (vistas.current === null) vistas.current = new Set(a.map((x) => x.id)); // la primera carga no genera emergentes
      else { const frescas = sinLeer.filter((x) => !vistas.current.has(x.id)); if (frescas.length) setNueva(frescas[0]); sinLeer.forEach((x) => vistas.current.add(x.id)); }
    } catch (e) { /* sin la tabla (SQL 84 pendiente) o sin red: no molesta */ }
  }, [activo, session && session.id]);
  useEffect(() => { if (!activo) return undefined; vistas.current = null; cargar(); const t = setInterval(cargar, 30000); return () => clearInterval(t); }, [cargar, activo]);
  const marcarLeidas = async (ids) => {
    if (!ids.length) return;
    setAlertas((a) => a.map((x) => (ids.includes(x.id) ? { ...x, leida: true } : x)));
    try { await A.marcarAlertas(ids, session.id); } catch (e) { cargar(); }
  };
  return { activo, alertas, sinLeer: alertas.filter((x) => !x.leida), marcarLeidas, nueva, cerrarNueva: () => setNueva(null), recargar: cargar };
}

const tituloDe = (a) => (a.resultado === A.NOVEDAD_NO ? `EL CLIENTE NO CONFIRMA LA NOVEDAD (${a.causal})` : a.resultado === A.CAUSAL_NO ? `EL CLIENTE NO CONFIRMA LA CAUSAL (${a.causal})` : "EL CLIENTE NO CANCELÓ");
function resumen(lista) {
  const cuantas = (r) => lista.filter((a) => a.resultado === r).length;
  const novedad = cuantas(A.NOVEDAD_NO), causal = cuantas(A.CAUSAL_NO), cancela = lista.length - novedad - causal;
  return [cancela && `${cancela} ${cancela === 1 ? "cancelación que hizo" : "cancelaciones que hizo"} el técnico, no el cliente`, novedad && `${novedad} ${novedad === 1 ? "novedad que el cliente no confirma" : "novedades que el cliente no confirma"}`, causal && `${causal} ${causal === 1 ? "causal que el cliente no confirma" : "causales que el cliente no confirma"}`].filter(Boolean).join(" · ");
}

function Detalle({ a, ui }) {
  return (
    <>
      <div style={{ fontWeight: 700, fontSize: 12.5, color: COLOR }}>{tituloDe(a)} · Servicio {a.servicio}</div>
      <div style={{ fontSize: 12.5 }}>Técnico: <b>{a.technician_name || "sin técnico"}</b> · {a.cliente || "-"}</div>
      {(a.departamento || a.ciudad) && <div style={{ fontSize: 12 }}>📍 {[a.departamento, a.ciudad].filter(Boolean).join(" · ")}</div>}
      {a.productos && <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>{a.productos}</div>}
      {a.nota && <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>“{a.nota}”</div>}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Cerrado en Extreme el {ui.fmtDate(a.fecha_cierre)} · auditó {a.created_by_name || "-"} {hora(a.created_at)}</div>
    </>
  );
}

// Ícono de la barra superior con la lista de alertas.
export function CampanaAuditoria({ al, ui, onIr }) {
  const [abierto, setAbierto] = useState(false);
  if (!al.activo) return null;
  const n = al.sinLeer.length;
  const titulo = n ? `${n} alerta(s) de auditoría: ${resumen(al.sinLeer)}` : "Alertas de auditoría";
  return (
    <div style={{ position: "relative" }}>
      <button className="amg-btn ghost amg-campana-auditoria" style={{ padding: "4px 8px", position: "relative" }} title={titulo} aria-label={titulo} onClick={() => setAbierto((v) => !v)}>
        <PhoneOff size={16} color={n ? COLOR : undefined} />
        {n > 0 && <span style={{ position: "absolute", top: -2, right: -2, background: COLOR, color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 700, padding: "0 5px", minWidth: 16, textAlign: "center" }}>{n}</span>}
      </button>
      {abierto && (
        <div className="amg-card" style={{ position: "absolute", right: 0, top: 36, width: 380, maxWidth: "90vw", maxHeight: 460, overflow: "auto", zIndex: 60, padding: 0, boxShadow: "0 8px 30px rgba(0,0,0,0.35)" }}>
          <div style={{ padding: "10px 12px", display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid var(--border)" }}>
            <b style={{ fontSize: 13 }}>Alertas de auditoría</b>
            {n > 0 && <button className="amg-btn ghost" style={{ marginLeft: "auto", fontSize: 11.5, padding: "2px 8px" }} onClick={() => al.marcarLeidas(al.sinLeer.map((x) => x.id))}>Marcar todo leído</button>}
            <X size={16} style={{ cursor: "pointer", marginLeft: n ? 0 : "auto" }} onClick={() => setAbierto(false)} />
          </div>
          {al.alertas.length === 0 && <div style={{ padding: 16, fontSize: 12.5, color: "var(--text-faint)" }}>Sin alertas. Aquí llegan las auditorías en las que el cliente dice que no canceló (fue el técnico) o no confirma la novedad o la causal que reportó el técnico.</div>}
          {al.alertas.map((a) => (
            <div key={a.id} style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)", background: a.leida ? "transparent" : FONDO, opacity: a.leida ? 0.7 : 1 }}>
              <Detalle a={a} ui={ui} />
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                {!a.leida && <button className="amg-btn" style={{ fontSize: 11.5, padding: "2px 8px" }} onClick={() => al.marcarLeidas([a.id])}>Marcar leído</button>}
                <button className="amg-btn ghost" style={{ fontSize: 11.5, padding: "2px 8px" }} onClick={() => { setAbierto(false); onIr("auditoriacancel"); }}>Ver auditorías</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Cuadro emergente cuando llega una alerta nueva. Sale arriba a la derecha para no tapar el de la gestión preventiva (abajo).
export function EmergenteAuditoria({ al, ui, onIr }) {
  useEffect(() => { if (!al.nueva) return undefined; const t = setTimeout(al.cerrarNueva, 20000); return () => clearTimeout(t); }, [al.nueva]);
  if (!al.activo || !al.nueva) return null;
  return (
    <div className="amg-card amg-emergente-auditoria" role="alert" style={{ position: "fixed", right: 16, top: 64, width: 360, maxWidth: "92vw", zIndex: 80, padding: 12, borderLeft: `5px solid ${COLOR}`, boxShadow: "0 8px 30px rgba(0,0,0,0.4)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}><PhoneOff size={15} color={COLOR} /><b style={{ fontSize: 13 }}>Alerta de auditoría</b><X size={15} style={{ marginLeft: "auto", cursor: "pointer" }} onClick={al.cerrarNueva} /></div>
      <Detalle a={al.nueva} ui={ui} />
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button className="amg-btn primary" style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { al.marcarLeidas([al.nueva.id]); al.cerrarNueva(); }}>Entendido</button>
        <button className="amg-btn" style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { al.cerrarNueva(); onIr("auditoriacancel"); }}>Ver auditorías</button>
      </div>
    </div>
  );
}

// Franja visible mientras haya alertas sin leer.
export function FranjaAuditoria({ al, ui, onIr, enModulo = false }) {
  if (!al.activo || al.sinLeer.length === 0) return null;
  return (
    <div className="amg-alert amg-franja-auditoria" style={{ display: "block", marginBottom: 12, background: FONDO, border: `1px solid ${COLOR}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, color: COLOR, flexWrap: "wrap" }}>
        <PhoneOff size={15} /><b>Auditorías: {resumen(al.sinLeer)}</b>
        <button className="amg-btn" style={{ marginLeft: "auto", fontSize: 11.5, padding: "2px 8px" }} onClick={() => al.marcarLeidas(al.sinLeer.map((x) => x.id))}>Marcar todo leído</button>
        {!enModulo && <button className="amg-btn ghost" style={{ fontSize: 11.5, padding: "2px 8px" }} onClick={() => onIr("auditoriacancel")}>Ver auditorías</button>}
      </div>
      {al.sinLeer.slice(0, 6).map((a) => <div key={a.id} style={{ padding: "4px 0", borderTop: `1px solid ${FONDO}`, color: "var(--text)" }}><Detalle a={a} ui={ui} /></div>)}
      {al.sinLeer.length > 6 && <div style={{ fontSize: 12, marginTop: 4 }}>y {al.sinLeer.length - 6} más en el ícono de la barra superior.</div>}
    </div>
  );
}
