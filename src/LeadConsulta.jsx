import { useEffect, useState } from "react";
import { Search, AlertTriangle } from "lucide-react";
import { llenar } from "./lib/guiones";
import { cierreDelHistorico, detalleCierre } from "./lib/consultaServicio";

// Cuerpo de la conversación cuando el cliente pregunta por su servicio (ruta, hora): se busca y sale el mensaje según cómo está.
const PLANTILLA = { programado: ["jamarProgramado", "Servicio programado"], pendiente: ["jamarPendiente", "Sin técnico todavía"], otro: ["jamarOtro", "Estado del servicio"] };

export default function LeadConsulta({ ui, Guion, telefono, guiones, datos, texto, onTexto, hallados, sel, onSel, cargado }) {
  const guion = (key, titulo, extra = {}) => <Guion key={`${key}-${extra.servicio || ""}`} clave={key} titulo={titulo} telefono={telefono} texto={llenar(guiones.pasos[key], { ...datos, ...extra })} />;
  const buscado = texto.replace(/\D/g, "").length >= 5;
  // Causal y diagnóstico de un servicio que ya pasó, según el histórico. Si no está ahí (o no se puede leer), quedan los de Carga.
  const [historico, setHistorico] = useState(null);
  const pasado = sel && sel.tipo === "otro" ? sel : null;
  useEffect(() => {
    if (!pasado) return undefined;
    let vivo = true;
    cierreDelHistorico(pasado.servicio, pasado.fecha).then((c) => { if (vivo) setHistorico({ clave: pasado.clave, ...c }); }).catch(() => {});
    return () => { vivo = false; };
  }, [pasado?.clave]);
  const cierre = (h) => {
    const x = historico && historico.clave === h.clave ? historico : {};
    return detalleCierre({ causal: x.causal || h.causal, diagnostico: x.diagnostico || h.diagnostico, etiqueta: h.etiqueta });
  };
  return (
    <div className="amg-consulta">
      {!sel && guion("jamarDato", "Pedir la cédula")}
      <div style={{ marginTop: 12 }}>
        <label className="amg-label">Buscar el servicio</label>
        <div style={{ position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input amg-mono amg-j-buscar" style={{ paddingLeft: 28 }} placeholder="Cédula del comprador, número de servicio o teléfono" value={texto} onChange={(e) => onTexto(e.target.value)} />
        </div>
      </div>

      {hallados.map((h) => (
        <button type="button" key={h.clave} className="amg-j-servicio" data-servicio={h.servicio} onClick={() => onSel(h.clave)}
          style={{ display: "block", width: "100%", textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit", background: "var(--panel-2)", border: `1px solid ${sel?.clave === h.clave ? "var(--accent)" : "var(--border)"}`, borderRadius: 8, padding: 10, marginTop: 8, fontSize: 12.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <b>{h.empresa} · Servicio {h.servicio} · {ui.fmtDate(h.fecha)}</b>
            <ui.Badge text={h.etiqueta} color={h.tipo === "programado" ? "green" : h.tipo === "pendiente" ? "amber" : "gray"} />
          </div>
          <div style={{ marginTop: 3 }}>{h.productos}</div>
          <div style={{ color: "var(--text-faint)", marginTop: 3 }}>
            {[h.ciudad, h.depto].filter(Boolean).join(", ")}{h.tecnico ? ` · Técnico: ${h.tecnico}` : ""}{h.tipo === "programado" && h.ruta ? ` · Visita ${h.ruta.n} de ${h.ruta.total} en su ruta` : ""}
          </div>
        </button>
      ))}
      {sel && guion(PLANTILLA[sel.tipo][0], PLANTILLA[sel.tipo][1], { servicio: sel.servicio, fecha: ui.fmtDate(sel.fecha), tecnico: sel.tecnico, estado: sel.etiqueta, detalle: cierre(sel), productos: sel.productos })}

      {buscado && !hallados.length && (<>
        <div className="amg-alert danger amg-j-noesta" style={{ marginTop: 10, display: "block", fontSize: 12.5 }}>
          <div><AlertTriangle size={14} /> <b>No aparece en la plataforma.</b> Antes de responder, revisa que ya esté cargada la base del departamento del cliente:</div>
          {cargado.map((c) => <div key={c.fecha} style={{ marginTop: 4 }}>Cargado para el {ui.fmtDate(c.fecha)}: {c.deptos}</div>)}
          {!cargado.length && <div style={{ marginTop: 4 }}>No hay servicios cargados de hoy en adelante.</div>}
        </div>
        {guion("jamarNoEsta", "No está registrado")}
      </>)}
    </div>
  );
}
