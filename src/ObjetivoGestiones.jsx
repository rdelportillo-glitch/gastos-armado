import TablaOrdenable from "./TablaOrdenable";
import { AlertTriangle, RotateCcw } from "lucide-react";
import * as O from "./lib/gestiones/objetivo";

// Objetivo de llamadas en Reportes → Llamadas y gestiones: el avance de hoy y, para el período elegido, de cuántos clientes había que llamar cada día a cuántos se llamó.

const num = (v) => (v || 0).toLocaleString("es-CO");
const pct = (v) => (v === null ? "-" : `${Math.round(v * 100)}%`);
const colorAvance = (v) => (v === null ? "var(--text-faint)" : v >= 0.9 ? "var(--green)" : v >= 0.6 ? "#9a6b00" : "var(--red)");

function Barra({ valor, color, alto = 8 }) {
  return (
    <div style={{ height: alto, borderRadius: alto, background: "rgba(150,120,80,0.15)", overflow: "hidden" }}>
      <div style={{ width: `${Math.round((valor || 0) * 100)}%`, height: "100%", borderRadius: alto, background: color }} />
    </div>
  );
}

export function AvanceDeHoy({ fila, procesos, error, cargando, hora, onActualizar }) {
  const total = fila ? O.avance(fila) : null;
  const conTrabajo = fila ? procesos.filter((p) => fila.procesos[p.key].objetivo > 0) : [];
  return (
    <div className="amg-card amg-ges-hoy" style={{ padding: 16, marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={{ fontWeight: 600 }}>Avance de hoy</div>
        {hora && <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>actualizado a las {hora}</div>}
        <button type="button" className="amg-btn ghost amg-ges-hoy-actualizar" style={{ marginLeft: "auto", padding: "3px 10px", fontSize: 12 }} disabled={cargando} onClick={onActualizar}><RotateCcw size={13} /> Actualizar</button>
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 10, marginBottom: 0 }}><AlertTriangle size={14} /> {error}</div>}
      {!error && !fila && <div style={{ color: "var(--text-faint)", fontSize: 12.5, marginTop: 8 }}>{cargando ? "Calculando el objetivo..." : "Sin datos."}</div>}
      {!error && fila && (fila.objetivo === 0
        ? <div style={{ color: "var(--text-faint)", fontSize: 12.5, marginTop: 8 }}>Hoy no hay clientes por llamar.</div>
        : (<>
          <div style={{ display: "flex", gap: 14, alignItems: "baseline", flexWrap: "wrap", margin: "10px 0 8px" }}>
            <span className="amg-kpi-value" style={{ color: "var(--accent)" }}>{num(fila.gestionados)} <span style={{ fontSize: 16, color: "var(--text-dim)", fontWeight: 500 }}>de {num(fila.objetivo)} clientes</span></span>
            <span className="amg-kpi-value" style={{ color: colorAvance(total) }}>{pct(total)}</span>
            <span style={{ fontSize: 13, color: "var(--text-dim)" }}>{fila.objetivo === fila.gestionados ? "Ya se llamó a todos." : fila.objetivo - fila.gestionados === 1 ? "Falta 1 por llamar" : `Faltan ${num(fila.objetivo - fila.gestionados)} por llamar`}</span>
          </div>
          <Barra valor={total} color="var(--accent)" alto={10} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(230px,100%),1fr))", gap: "12px 20px", marginTop: 16 }}>
            {conTrabajo.map((p) => {
              const x = fila.procesos[p.key];
              return (
                <div key={p.key} className="amg-ges-hoy-proceso">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, marginBottom: 5 }}>
                    <span>{p.nombre}</span>
                    <span className="amg-mono" style={{ textAlign: "right" }}><b>{num(x.gestionados)}</b> de {num(x.objetivo)} · {pct(O.avance(x))}</span>
                  </div>
                  <Barra valor={O.avance(x)} color={p.color} />
                </div>
              );
            })}
          </div>
        </>))}
    </div>
  );
}

export function ObjetivoPorDia({ filas, procesos, usuario, hoy, fmtDate }) {
  const th = { textAlign: "right" };
  const celda = (x, key) => (x.objetivo
    ? <td key={key} className="amg-mono" style={{ ...th, whiteSpace: "nowrap" }}><b>{num(x.gestionados)}</b> <span style={{ color: "var(--text-faint)" }}>de {num(x.objetivo)}</span></td>
    : <td key={key} className="amg-mono" style={th}><span style={{ color: "var(--text-faint)" }}>-</span></td>);
  const suma = (de) => filas.reduce((s, f) => ({ objetivo: s.objetivo + de(f).objetivo, gestionados: s.gestionados + de(f).gestionados }), { objetivo: 0, gestionados: 0 });
  const total = suma((f) => f);
  return (
    <div className="amg-card amg-ges-objetivo" style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Objetivo por día <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-faint)" }}>a cuántos clientes se llamó, de cuántos había que llamar</span></div>
      {usuario
        ? <div style={{ padding: "8px 14px 14px", fontSize: 12.5, color: "var(--text-faint)" }}>El objetivo es de todo el equipo. Para verlo, deja «Todos los usuarios».</div>
        : filas.length === 0
          ? <div style={{ padding: "8px 14px 14px", fontSize: 12.5, color: "var(--text-faint)" }}>El objetivo se calcula desde el 7 de diciembre de 2026, cuando arrancó la cola de llamadas.</div>
          : (<>
            <div style={{ maxHeight: 420, overflowY: "auto" }}>
              <TablaOrdenable className="amg-table amg-ges-objetivo-tabla" style={{ fontSize: 12.5 }}>
                <thead><tr><th>Fecha</th>{procesos.map((p) => <th key={p.key} style={th} title={p.nombre}>{p.corto}</th>)}<th style={th}>Total</th><th style={th}>Faltaron</th><th style={th}>Cumplimiento</th></tr></thead>
                <tbody>
                  {filas.map((f) => {
                    const a = O.avance(f);
                    return (
                      <tr key={f.dia}>
                        <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{fmtDate(f.dia)}{f.dia === hoy ? " (hoy)" : ""}</td>
                        {procesos.map((p) => celda(f.procesos[p.key], p.key))}
                        {celda(f)}
                        <td className="amg-mono" style={th}>{f.objetivo ? num(f.objetivo - f.gestionados) : "-"}</td>
                        <td className="amg-mono" style={{ ...th, fontWeight: 700, color: colorAvance(a) }}>{pct(a)}</td>
                      </tr>
                    );
                  })}
                  {filas.length > 1 && <tr style={{ fontWeight: 700 }}>
                    <td>TOTAL</td>{procesos.map((p) => celda(suma((f) => f.procesos[p.key]), p.key))}{celda(total)}
                    <td className="amg-mono" style={th}>{num(total.objetivo - total.gestionados)}</td>
                    <td className="amg-mono" style={{ ...th, color: colorAvance(O.avance(total)) }}>{pct(O.avance(total))}</td>
                  </tr>}
                </tbody>
              </TablaOrdenable>
            </div>
            <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.5 }}>
              Se cuentan clientes, no llamadas: si a uno se le llamó tres veces, es un gestionado. El objetivo de cada día son los clientes nuevos por llamar, las rellamadas que tocaban ese día y lo que venía pendiente.
              Lo que llega después de las 5 p. m. cuenta para el día siguiente. Los días pasados se calculan con lo que quedó registrado, así que si un servicio se reprogramó después, ese día puede moverse un poco.
            </div>
          </>)}
    </div>
  );
}
