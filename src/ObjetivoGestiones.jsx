import TablaOrdenable from "./TablaOrdenable";
import { AlertTriangle, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import * as O from "./lib/gestiones/objetivo";
import { sumarDias } from "./lib/tablero/tableroVentas";

// Objetivo de llamadas en Reportes → Llamadas y gestiones: el avance de un día por proceso (cuántos había que gestionar, cuántos se hicieron ese día y cuántos
// se cubrieron después) y la misma cuenta día por día para el período elegido.

const num = (v) => (v || 0).toLocaleString("es-CO");
const pct = (v) => (v === null ? "-" : `${Math.round(v * 100)}%`);
const colorAvance = (v) => (v === null ? "var(--text-faint)" : v >= 0.9 ? "var(--green)" : v >= 0.6 ? "#9a6b00" : "var(--red)");
const corta = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const COLORES = { mismoDia: "#3f9d6e", siguiente: "#f2a600", despues: "#a89b8a" };
const clientes = (n) => `${num(n)} ${n === 1 ? "cliente" : "clientes"}`;

function Barra({ c, alto = 9 }) {
  return (
    <div style={{ display: "flex", gap: 2, height: alto, borderRadius: alto, background: "rgba(150,120,80,0.15)", overflow: "hidden" }}>
      {Object.entries(COLORES).map(([k, color]) => (c[k] ? <div key={k} style={{ width: `${(c[k] / c.objetivo) * 100}%`, background: color }} /> : null))}
    </div>
  );
}

function Renglon({ color, texto, n, c, fuerte }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 5 }}>
      <span style={{ width: 9, height: 9, borderRadius: 2, background: color || "rgba(150,120,80,0.15)", border: color ? "none" : "1px solid rgba(150,120,80,0.35)", flexShrink: 0 }} />
      <span style={{ color: "var(--text-dim)" }}>{texto}</span>
      <span className="amg-mono" style={{ marginLeft: "auto", fontWeight: fuerte ? 700 : 500 }}>{num(n)} · {pct(O.pctDe(n, c))}</span>
    </div>
  );
}

function deQue(grupo, dia) {
  if (grupo === "tv") return `Clientes con servicio el ${corta(O.siguienteHabil(dia))}`;
  if (grupo === "resultados") return `Cierres de Extreme del ${corta(dia)}`;
  const ayer = O.anteriorHabil(dia);
  return `Instalaciones no realizadas del ${corta(ayer)}`;
}

function Proceso({ grupo, fila, procesos, hoy }) {
  const c = fila.grupos[grupo.key], esHoy = fila.dia === hoy;
  const causales = grupo.key === "resultados" ? procesos.filter((p) => grupo.procesos.includes(p.key) && fila.procesos[p.key].objetivo > 0) : [];
  let cuerpo;
  if (grupo.key === "tv" && !fila.baseTv) {
    cuerpo = <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginTop: 12, lineHeight: 1.5 }}>Todavía no se conoce el objetivo. Sale apenas se cargue la base de asignación del <b>{corta(O.siguienteHabil(fila.dia))}</b>.</div>;
  } else if (!c.objetivo) {
    cuerpo = <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 12 }}>{grupo.key === "resultados" && esHoy ? "Todavía no se han cargado resultados de hoy para auditar." : "No había nada por gestionar."}</div>;
  } else {
    cuerpo = (<>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, margin: "10px 0 8px" }}>
        <span className="amg-kpi-value">{num(c.mismoDia)} <span style={{ fontSize: 14, color: "var(--text-dim)", fontWeight: 500 }}>de {clientes(c.objetivo)}</span></span>
        <span className="amg-kpi-value" style={{ marginLeft: "auto", color: colorAvance(O.pctDe(c.mismoDia, c)) }}>{pct(O.pctDe(c.mismoDia, c))}</span>
      </div>
      <Barra c={c} />
      <div style={{ marginTop: 6 }}>
        <Renglon color={COLORES.mismoDia} texto={esHoy ? "Hechas hoy" : "Hechas ese día"} n={c.mismoDia} c={c} fuerte />
        {!esHoy && <Renglon color={COLORES.siguiente} texto="Cubiertas al día siguiente" n={c.siguiente} c={c} />}
        {!esHoy && c.despues > 0 && <Renglon color={COLORES.despues} texto="Cubiertas después" n={c.despues} c={c} />}
        <Renglon texto={esHoy ? "Faltan" : "Sin gestionar"} n={c.sin} c={c} />
      </div>
      {causales.length > 0 && <div style={{ borderTop: "1px solid var(--border, #e3d8c4)", marginTop: 10, paddingTop: 8 }}>
        {causales.map((p) => (
          <div key={p.key} className="amg-ges-causal" style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11.5, color: "var(--text-dim)", marginTop: 3 }}>
            <span>{p.corto}</span><span className="amg-mono">{num(fila.procesos[p.key].mismoDia)} de {num(fila.procesos[p.key].objetivo)}</span>
          </div>
        ))}
      </div>}
    </>);
  }
  return (
    <div className="amg-ges-proc" data-grupo={grupo.key} style={{ border: "1px solid var(--border, #e3d8c4)", borderRadius: 10, padding: 12 }}>
      <div style={{ fontWeight: 600, fontSize: 13 }}>{grupo.nombre}</div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 2 }}>{deQue(grupo.key, fila.dia)}{grupo.key === "resultados" && esHoy && c.objetivo > 0 ? " · sube a medida que se cargan" : ""}</div>
      {cuerpo}
    </div>
  );
}

export function AvanceDelDia({ fila, dia, hoy, grupos, procesos, error, cargando, hora, onActualizar, onDia, fmtDate }) {
  const esHoy = dia === hoy, ayer = sumarDias(hoy, -1);
  const nombre = esHoy ? "hoy" : dia === ayer ? "ayer" : "";
  const boton = { padding: "4px 8px", fontSize: 12 };
  const cubiertos = fila ? O.cubiertos(fila) : 0;
  return (
    <div className="amg-card amg-ges-dia" style={{ padding: 16, marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ fontWeight: 600 }}>Avance del día</div>
        <button type="button" className="amg-btn ghost amg-ges-dia-antes" style={boton} aria-label="Día anterior" disabled={dia <= O.INICIO} onClick={() => onDia(sumarDias(dia, -1))}><ChevronLeft size={15} /></button>
        <span className="amg-mono amg-ges-dia-fecha" style={{ fontSize: 13 }}>{fmtDate(dia)}{nombre ? ` (${nombre})` : ""}</span>
        <button type="button" className="amg-btn ghost amg-ges-dia-despues" style={boton} aria-label="Día siguiente" disabled={dia >= hoy} onClick={() => onDia(sumarDias(dia, 1))}><ChevronRight size={15} /></button>
        {!esHoy && <button type="button" className="amg-btn ghost amg-ges-dia-hoy" style={boton} onClick={() => onDia(hoy)}>Hoy</button>}
        {dia !== ayer && <button type="button" className="amg-btn ghost amg-ges-dia-ayer" style={boton} onClick={() => onDia(ayer)}>Ayer</button>}
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          {hora && <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>actualizado a las {hora}</span>}
          <button type="button" className="amg-btn ghost" style={boton} disabled={cargando} onClick={onActualizar}><RotateCcw size={13} /> Actualizar</button>
        </span>
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 10, marginBottom: 0 }}><AlertTriangle size={14} /> {error}</div>}
      {!error && !fila && <div style={{ color: "var(--text-faint)", fontSize: 12.5, marginTop: 10 }}>{cargando ? "Calculando el objetivo..." : "El objetivo se calcula del 7 de diciembre de 2026 en adelante."}</div>}
      {!error && fila && (<>
        {fila.objetivo > 0 && <div className="amg-ges-dia-resumen" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.6 }}>
          {esHoy
            ? <>Por ahora hay <b>{num(fila.objetivo)}</b> gestiones para hoy{fila.baseTv ? "" : " (sin contar la gestión de TV)"}. Van <b>{num(fila.mismoDia)}</b>, el <b style={{ color: colorAvance(O.pctDe(fila.mismoDia, fila)) }}>{pct(O.pctDe(fila.mismoDia, fila))}</b>, y faltan <b>{num(fila.sin)}</b>.</>
            : <>Había que hacer <b>{num(fila.objetivo)}</b> gestiones. Ese día se hicieron <b>{num(fila.mismoDia)}</b>, el <b style={{ color: colorAvance(O.pctDe(fila.mismoDia, fila)) }}>{pct(O.pctDe(fila.mismoDia, fila))}</b>.{fila.siguiente > 0 && <> Al día siguiente se cubrieron <b>{num(fila.siguiente)}</b> más.</>}{fila.despues > 0 && <> Después, otras <b>{num(fila.despues)}</b>.</>} {fila.sin > 0 ? <>En total van cubiertas <b>{num(cubiertos)}</b> ({pct(O.pctDe(cubiertos, fila))}) y quedan <b>{num(fila.sin)}</b> sin gestionar.</> : <>Quedaron todas cubiertas.</>}</>}
        </div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(250px,100%),1fr))", gap: 12, marginTop: 14 }}>
          {grupos.map((g) => <Proceso key={g.key} grupo={g} fila={fila} procesos={procesos} hoy={hoy} />)}
        </div>
      </>)}
    </div>
  );
}

export function ObjetivoPorDia({ filas, grupos, usuario, hoy, fmtDate }) {
  const th = { textAlign: "right" };
  const raya = <span style={{ color: "var(--text-faint)" }}>-</span>;
  const deProceso = (c, key, porCargar) => (
    <td key={key} className="amg-mono" style={{ ...th, whiteSpace: "nowrap" }}>
      {porCargar ? <span style={{ color: "var(--text-faint)" }}>por cargar</span> : c.objetivo ? <><b>{num(c.mismoDia)}</b> <span style={{ color: "var(--text-faint)" }}>de {num(c.objetivo)}</span></> : raya}
    </td>
  );
  const cola = (c) => (<>
    <td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{c.objetivo ? num(c.objetivo) : raya}</td>
    <td className="amg-mono" style={th}>{c.objetivo ? num(c.mismoDia) : raya}</td>
    <td className="amg-mono" style={{ ...th, fontWeight: 700, color: colorAvance(O.pctDe(c.mismoDia, c)) }}>{pct(O.pctDe(c.mismoDia, c))}</td>
    <td className="amg-mono" style={th}>{c.siguiente ? num(c.siguiente) : raya}</td>
    <td className="amg-mono" style={th}>{c.despues ? num(c.despues) : raya}</td>
    <td className="amg-mono" style={th}>{c.objetivo ? num(c.sin) : raya}</td>
    <td className="amg-mono" style={{ ...th, fontWeight: 700, color: colorAvance(O.pctDe(O.cubiertos(c), c)) }}>{pct(O.pctDe(O.cubiertos(c), c))}</td>
  </>);
  const conDatos = filas.filter((f) => f.objetivo > 0 || f.dia === hoy);
  return (
    <div className="amg-card amg-ges-objetivo" style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Objetivo por día <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-faint)" }}>cuántos clientes había que gestionar cada día y cuándo se cubrieron</span></div>
      {usuario
        ? <div style={{ padding: "8px 14px 14px", fontSize: 12.5, color: "var(--text-faint)" }}>El objetivo es de todo el equipo. Para verlo, deja «Todos los usuarios».</div>
        : conDatos.length === 0
          ? <div style={{ padding: "8px 14px 14px", fontSize: 12.5, color: "var(--text-faint)" }}>No hay objetivo en este período. Se calcula del 7 de diciembre de 2026 en adelante.</div>
          : (<>
            <div style={{ maxHeight: 460, overflowY: "auto" }}>
              <TablaOrdenable className="amg-table amg-ges-objetivo-tabla" style={{ fontSize: 12.5 }}>
                <thead><tr>
                  <th>Fecha</th>{grupos.map((g) => <th key={g.key} style={th} title={`${g.nombre}: hechas ese día, de cuántas`}>{g.corto}</th>)}
                  <th style={th}>Debían</th><th style={th}>Ese día</th><th style={th}>% ese día</th><th style={th}>Al día siguiente</th><th style={th}>Después</th><th style={th}>Sin gestionar</th><th style={th}>% cubierto</th>
                </tr></thead>
                <tbody>
                  {conDatos.map((f) => (
                    <tr key={f.dia}>
                      <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{fmtDate(f.dia)}{f.dia === hoy ? " (hoy)" : ""}</td>
                      {grupos.map((g) => deProceso(f.grupos[g.key], g.key, g.key === "tv" && !f.baseTv))}
                      {cola(f)}
                    </tr>
                  ))}
                  {conDatos.length > 1 && <tr style={{ fontWeight: 700 }}>
                    <td>TOTAL</td>{grupos.map((g) => deProceso(O.sumar(conDatos.map((f) => f.grupos[g.key])), g.key, false))}{cola(O.sumar(conDatos))}
                  </tr>}
                </tbody>
              </TablaOrdenable>
            </div>
            <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.5 }}>
              En cada proceso se lee «hechas ese día, de cuántas había». Gestión de TV: los clientes con servicio al día siguiente. Auditorías de resultados: los cierres de Extreme de ese mismo día. Auditoría a gestión de TV: las instalaciones no realizadas del día anterior.
              Se cuentan clientes, no llamadas, y cada cliente va en el día de su lote: lo que se cubre después sale en «Al día siguiente» o en «Después». El domingo no cuenta como día hábil.
            </div>
          </>)}
    </div>
  );
}
