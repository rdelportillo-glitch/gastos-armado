import { AlertTriangle } from "lucide-react";
import { MINIMO_PROGRAMADAS } from "./lib/tv/bajaConcrecion";

export const pctTv = (v) => `${Math.round(v)}%`;
export const TEXTO_BAJA_CONCRECION = "Técnico con bajo porcentaje de concreción de TV: favor asignar a otro técnico.";

// Asignación, paso 3: aviso (no bloquea nada) de los paneles y centros de entretenimiento que quedaron con un técnico bajo el promedio,
// y la lista de todos los que están por debajo en el mes.
// alertas: [{ nombre, dato: { pct, realizadas, programadas }, servicios: [número] }] · lista: [{ id, nombre, pct, realizadas, programadas }]
export default function AvisoConcrecionTv({ alertas, lista, promedio, rango, fmtDate }) {
  if (!lista.length) return null;
  const periodo = `del ${fmtDate(rango.from)} al ${fmtDate(rango.to)}`;
  return (
    <>
      {alertas.length > 0 && (
        <div className="amg-alert warn amg-aviso-concrecion" style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontWeight: 700, display: "flex", gap: 6, alignItems: "center" }}><AlertTriangle size={14} /> {TEXTO_BAJA_CONCRECION}</div>
          {alertas.map((a) => (
            <div key={a.nombre} style={{ marginTop: 4, color: "var(--text)" }}>
              <b>{a.nombre}</b> · {pctTv(a.dato.pct)} ({a.dato.realizadas} de {a.dato.programadas}) · servicio{a.servicios.length > 1 ? "s" : ""} con panel o centro de entretenimiento: <span className="amg-mono">{a.servicios.join(", ")}</span>
            </div>
          ))}
          <div style={{ marginTop: 6, fontSize: 11.5, color: "var(--text-dim)" }}>Promedio del equipo: {pctTv(promedio)} ({periodo}). Es solo un aviso: puedes dejar la asignación como está.</div>
        </div>
      )}
      <details className="amg-card amg-bajos-concrecion" style={{ padding: "8px 14px", marginBottom: 12, fontSize: 12.5 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Técnicos con concreción de TV por debajo del promedio ({lista.length}) · promedio {pctTv(promedio)}</summary>
        <div style={{ overflowX: "auto", marginTop: 6 }}>
          <table className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Técnico</th><th>Realizadas</th><th>Programadas</th><th>Concreción</th></tr></thead>
            <tbody>{lista.map((t) => <tr key={t.id}><td>{t.nombre}</td><td className="amg-mono">{t.realizadas}</td><td className="amg-mono">{t.programadas}</td><td className="amg-mono" style={{ color: "var(--red)", fontWeight: 700 }}>{pctTv(t.pct)}</td></tr>)}</tbody>
          </table>
        </div>
        <div style={{ marginTop: 6, fontSize: 11.5, color: "var(--text-faint)" }}>Concreción = instalaciones realizadas ÷ programadas {periodo}. Solo técnicos con {MINIMO_PROGRAMADAS} o más programadas en el mes.</div>
      </details>
    </>
  );
}
