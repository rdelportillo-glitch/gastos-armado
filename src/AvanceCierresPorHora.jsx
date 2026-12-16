import { useState, useEffect, useMemo, Fragment } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { AlertTriangle, Download } from "lucide-react";
import * as C from "./lib/cierreExtreme";

/* Reportes → Avance de auditoría → Cierres por hora.
   Mapa de calor de los productos cerrados en cada hora del día. La hora es la HORA FIN DE TRABAJO del reporte de Extreme (tabla cierre_extreme, se llena al cargar el reporte en Carga).
   Solo personal de Biver (el relacionado en Personal), igual que el reporte de Cierre en línea. */

// El mapa va de esta hora en adelante: lo cerrado antes no entra en las casillas, los totales ni los porcentajes (se informa aparte cuántos fueron).
const DESDE_HORA = 7;
const FILAS = [["tecnico", "Técnico"], ["departamento", "Departamento"], ["coordinador", "Coordinador"], ["semana", "Día de la semana"], ["dia", "Fecha"]];
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
// Un solo tono, de claro a oscuro. A partir del cuarto paso el número va en blanco.
const ESCALA = ["#dbe9fb", "#b7d2f6", "#86b0ee", "#4f8be2", "#2467c9", "#0f4393"];
const paso = (n, max) => Math.min(ESCALA.length - 1, Math.ceil((n / max) * ESCALA.length) - 1);
const num = (n) => Math.round(n || 0).toLocaleString("es-CO");
const pct = (n, d) => `${(d ? (n / d) * 100 : 0).toFixed(1).replace(".", ",")}%`;
const horaLarga = (h) => `${h % 12 || 12} ${h < 12 ? "a. m." : "p. m."}`;
const bonito = (s) => (s ? String(s).charAt(0) + String(s).slice(1).toLowerCase() : s);
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function AvanceCierresPorHora({ db, ui, coordDe, coordVersion }) {
  const hoy = hoyLocal();
  const [from, setFrom] = useState(C.sumarDias(hoy, -6));
  const [to, setTo] = useState(hoy);
  const [por, setPor] = useState("tecnico");
  const [modo, setModo] = useState("cantidad"); // "cantidad": productos · "porcentaje": parte de los cierres de cada fila que cae en esa hora
  const [f, setF] = useState({ dept: "", coord: "", tec: "", est: "" });
  const [crudo, setCrudo] = useState(null);
  const [error, setError] = useState("");
  const rangoOk = !!from && !!to && from <= to;

  useEffect(() => {
    if (!rangoOk) return undefined;
    let vivo = true;
    setError(""); setCrudo(null);
    C.cargarCierres({ from, to })
      .then((r) => { if (vivo) setCrudo(r); })
      .catch((e) => { if (vivo) { setCrudo([]); setError(`No se pudieron leer los cierres de Extreme: ${e.message}`); } });
    return () => { vivo = false; };
  }, [from, to, rangoOk]);

  // El departamento y el coordinador se resuelven como en la pantalla de Cumplimiento: departamento del producto (o el del técnico) y coordinador de ese departamento en Maestros.
  const base = useMemo(() => {
    if (!crudo) return [];
    const porId = new Map((db.technicians || []).map((t) => [t.id, t]));
    return C.soloBiver(crudo, db.technicians || []).filas.map((r) => {
      const t = porId.get(r.technician_id);
      const depto = C.plano(r.departamento || (t && t.department) || "");
      return { ...r, depto: depto ? bonito(depto) : "Sin departamento", coord: (depto && coordDe(depto)) || r.coordinador || (t && t.coordinator) || "Sin coordinador", tec: r.tecnico || "Sin técnico" };
    });
  }, [crudo, db.technicians, coordVersion]);

  const opciones = useMemo(() => {
    const u = (l, fn) => [...new Set(l.map(fn))].sort((a, b) => a.localeCompare(b, "es"));
    const enDepto = base.filter((r) => !f.dept || r.depto === f.dept);
    return { dept: u(base, (r) => r.depto), coord: u(enDepto, (r) => r.coord), tec: u(enDepto.filter((r) => !f.coord || r.coord === f.coord), (r) => r.tec) };
  }, [base, f.dept, f.coord]);

  const rows = useMemo(() => base.filter((r) => (!f.dept || r.depto === f.dept) && (!f.coord || r.coord === f.coord) && (!f.tec || r.tec === f.tec) && (!f.est || r.estado === f.est)), [base, f]);

  const M = useMemo(() => {
    const conHora = rows.filter((r) => C.tieneHora(r) && r.closed_hour >= DESDE_HORA);
    const sinHora = rows.filter((r) => !C.tieneHora(r)).length;
    const clave = { tecnico: (r) => r.tec, departamento: (r) => r.depto, coordinador: (r) => r.coord, semana: (r) => DIAS[(C.diaSemana(r.closed_day) + 6) % 7], dia: (r) => String(r.closed_day).slice(0, 10) }[por];
    const m = new Map(); const porHora = Array(24).fill(0);
    conHora.forEach((r) => {
      const k = clave(r);
      if (!m.has(k)) m.set(k, { key: k, horas: Array(24).fill(0), total: 0, antes: 0 });
      const g = m.get(k);
      g.horas[r.closed_hour] += 1; g.total += 1; porHora[r.closed_hour] += 1;
      if (C.estaDentro(r, C.HORA_LIMITE)) g.antes += 1;
    });
    const filas = [...m.values()].sort(por === "semana" ? (a, b) => DIAS.indexOf(a.key) - DIAS.indexOf(b.key) : por === "dia" ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.total - a.total || a.key.localeCompare(b.key, "es"));
    const con = porHora.map((n, h) => (n ? h : -1)).filter((h) => h >= 0);
    const horas = con.length ? Array.from({ length: con[con.length - 1] - DESDE_HORA + 1 }, (_, i) => DESDE_HORA + i) : [];
    const max = filas.reduce((x, g) => Math.max(x, ...g.horas), 0);
    const maxParte = filas.reduce((x, g) => Math.max(x, ...g.horas.map((n) => n / g.total)), 0);
    const pico = con.reduce((x, h) => (x === null || porHora[h] > porHora[x] ? h : x), null);
    return { filas, horas, max, maxParte, pico, porHora, total: conHora.length, antes: conHora.filter((r) => C.estaDentro(r, C.HORA_LIMITE)).length, sinHora, tempranos: rows.length - conHora.length - sinHora };
  }, [rows, por]);

  const enPct = modo === "porcentaje";
  // En la casilla el porcentaje va sin decimales para que quepa; el exacto está al pasar el cursor y en el CSV.
  const enCasilla = (n, total) => { if (!n) return ""; if (!enPct) return num(n); const p = Math.round((n / total) * 100); return p ? `${p}%` : "<1%"; };
  const enCsv = (n, total) => (enPct ? pct(n, total) : n);
  const nombre = (k) => (por === "dia" ? ui.fmtDate(k) : k);
  const titulo = FILAS.find((x) => x[0] === por)[1];
  const lim = C.HORA_LIMITE;
  const setFiltro = (k, v) => setF((x) => ({ ...x, [k]: v, ...(k === "dept" ? { coord: "", tec: "" } : {}), ...(k === "coord" ? { tec: "" } : {}) }));
  const presets = [["Hoy", hoy, hoy], ["Ayer", C.sumarDias(hoy, -1), C.sumarDias(hoy, -1)], ["7 días", C.sumarDias(hoy, -6), hoy], ["30 días", C.sumarDias(hoy, -29), hoy], ["Este mes", `${hoy.slice(0, 7)}-01`, hoy]];
  const exportar = () => ui.downloadCSV(enPct ? "cierres_por_hora_porcentaje.csv" : "cierres_por_hora.csv",
    [titulo, ...M.horas.map(horaLarga), "Total", `% antes de las ${horaLarga(lim)}`],
    [...M.filas.map((g) => [nombre(g.key), ...M.horas.map((h) => enCsv(g.horas[h], g.total)), g.total, pct(g.antes, g.total)]), ["TOTAL", ...M.horas.map((h) => enCsv(M.porHora[h], M.total)), M.total, pct(M.antes, M.total)]]);

  const corte = (h) => (h === lim ? { borderLeft: "2px solid #c2410c" } : null);
  const fija = { position: "sticky", left: 0, zIndex: 1, background: "var(--panel)", textAlign: "left", minWidth: 190, maxWidth: 260 };
  const der = { textAlign: "right", whiteSpace: "nowrap" };

  return (
    <div className="amg-card amg-cph" style={{ padding: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontWeight: 600 }}>Cierres por hora</div>
        <input type="date" className="amg-input amg-cph-desde" style={{ width: 150 }} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <input type="date" className="amg-input amg-cph-hasta" style={{ width: 150 }} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        {presets.map(([t, d, h]) => <button key={t} type="button" className="amg-btn" style={from === d && to === h ? { borderColor: "var(--accent)", color: "var(--accent)", fontWeight: 600 } : undefined} onClick={() => { setFrom(d); setTo(h); }}>{t}</button>)}
        <button type="button" className="amg-btn" style={{ marginLeft: "auto" }} disabled={!M.filas.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <div role="group" aria-label="Mostrar en" style={{ display: "inline-flex", gap: 4 }}>
          {[["cantidad", "Cantidades"], ["porcentaje", "Porcentaje"]].map(([k, t]) => <button key={k} type="button" className={`amg-btn amg-cph-modo ${modo === k ? "primary" : ""}`} aria-pressed={modo === k} onClick={() => setModo(k)}>{t}</button>)}
        </div>
        <select className="amg-select amg-cph-por" style={{ width: 210 }} value={por} onChange={(e) => setPor(e.target.value)}>
          {FILAS.map(([k, t]) => <option key={k} value={k}>Ver por {t.toLowerCase()}</option>)}
        </select>
        <select className="amg-select amg-cph-depto" style={{ width: 210 }} value={f.dept} onChange={(e) => setFiltro("dept", e.target.value)}>
          <option value="">Todos los departamentos</option>{opciones.dept.map((x) => <option key={x}>{x}</option>)}{f.dept && !opciones.dept.includes(f.dept) && <option>{f.dept}</option>}
        </select>
        <select className="amg-select amg-cph-coord" style={{ width: 210 }} value={f.coord} onChange={(e) => setFiltro("coord", e.target.value)}>
          <option value="">Todos los coordinadores</option>{opciones.coord.map((x) => <option key={x}>{x}</option>)}{f.coord && !opciones.coord.includes(f.coord) && <option>{f.coord}</option>}
        </select>
        <select className="amg-select amg-cph-tec" style={{ width: 230 }} value={f.tec} onChange={(e) => setFiltro("tec", e.target.value)}>
          <option value="">Todos los técnicos</option>{opciones.tec.map((x) => <option key={x}>{x}</option>)}{f.tec && !opciones.tec.includes(f.tec) && <option>{f.tec}</option>}
        </select>
        <select className="amg-select amg-cph-estado" style={{ width: 200 }} value={f.est} onChange={(e) => setFiltro("est", e.target.value)}>
          <option value="">Realizados y no realizados</option><option value="Realizado">Solo realizados</option><option value="No realizado">Solo no realizados</option>
        </select>
      </div>

      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {!rangoOk && <div className="amg-alert warn">La fecha «desde» no puede ser posterior a la fecha «hasta».</div>}
      {rangoOk && crudo === null && <div style={{ padding: 24, textAlign: "center", color: "var(--text-faint)" }}>Cargando cierres...</div>}

      {rangoOk && crudo !== null && (<>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px,1fr))", gap: 12, marginBottom: 14 }}>
          <ui.StatCard label="Productos cerrados" value={num(M.total)} sub={[`desde las ${horaLarga(DESDE_HORA)}`, M.tempranos ? `${num(M.tempranos)} antes de esa hora (no salen)` : "", M.sinHora ? `${num(M.sinHora)} sin hora de cierre (no salen)` : ""].filter(Boolean).join(" · ")} accent />
          <ui.StatCard label="Hora pico" value={M.pico === null ? "-" : horaLarga(M.pico)} sub={M.pico === null ? "" : `${num(M.porHora[M.pico])} productos (${pct(M.porHora[M.pico], M.total)})`} />
          <ui.StatCard label={`Antes de las ${horaLarga(lim)}`} value={M.total ? pct(M.antes, M.total) : "-"} sub={`${num(M.antes)} productos dentro del NDS`} />
          <ui.StatCard label={`Desde las ${horaLarga(lim)}`} value={M.total ? pct(M.total - M.antes, M.total) : "-"} sub={`${num(M.total - M.antes)} productos fuera del NDS`} />
        </div>

        {M.filas.length === 0 ? (!error && (
          <div style={{ padding: 24, textAlign: "center", color: "var(--text-faint)" }}>No hay cierres desde las {horaLarga(DESDE_HORA)} para estas fechas y estos filtros. Los cierres entran al cargar el reporte de Extreme en Carga → Cargar reporte Extreme.</div>
        )) : (<>
          <div style={{ overflow: "auto", maxHeight: 620 }}>
            <TablaOrdenable className="amg-cph-mapa" style={{ borderCollapse: "separate", borderSpacing: 2, fontSize: 12, width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ ...fija, fontSize: 11, color: "var(--text-faint)", verticalAlign: "bottom" }}>{titulo}</th>
                  {M.horas.map((h) => <th key={h} title={horaLarga(h)} style={{ minWidth: 34, fontWeight: 600, lineHeight: 1.15, padding: "2px 0", ...corte(h) }}>{h % 12 || 12}<div style={{ fontSize: 9.5, fontWeight: 400, color: "var(--text-faint)" }}>{h < 12 ? "am" : "pm"}</div></th>)}
                  <th style={{ ...der, paddingLeft: 8, verticalAlign: "bottom", fontSize: 11 }}>Total</th>
                  <th style={{ ...der, paddingLeft: 8, verticalAlign: "bottom", fontSize: 11 }}>Antes de<br />las {horaLarga(lim)}</th>
                </tr>
              </thead>
              <tbody>
                {M.filas.map((g) => (
                  <tr key={g.key}>
                    <th scope="row" style={{ ...fija, fontWeight: 500, padding: "0 6px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={nombre(g.key)}>{nombre(g.key)}</th>
                    {M.horas.map((h) => {
                      const n = g.horas[h], p = !n ? -1 : enPct ? paso(n / g.total, M.maxParte) : paso(n, M.max);
                      return <td key={h} data-hora={h} data-n={n} title={`${nombre(g.key)} · ${horaLarga(h)}: ${num(n)} ${n === 1 ? "producto" : "productos"} (${pct(n, g.total)} de sus cierres)`}
                        style={{ height: 28, textAlign: "center", borderRadius: 4, fontVariantNumeric: "tabular-nums", background: n ? ESCALA[p] : "var(--panel-2)", color: p >= 3 ? "#fff" : "#0b1c38", ...corte(h) }}>{enCasilla(n, g.total)}</td>;
                    })}
                    <td className="amg-mono" style={{ ...der, paddingLeft: 8, fontWeight: 700 }}>{num(g.total)}</td>
                    <td className="amg-mono" style={{ ...der, paddingLeft: 8 }}>{pct(g.antes, g.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" style={{ ...fija, fontWeight: 700 }}>Total</th>
                  {M.horas.map((h) => <td key={h} style={{ textAlign: "center", fontWeight: 700, paddingTop: 4, ...corte(h) }}>{enCasilla(M.porHora[h], M.total)}</td>)}
                  <td className="amg-mono" style={{ ...der, paddingLeft: 8, fontWeight: 700 }}>{num(M.total)}</td>
                  <td className="amg-mono" style={{ ...der, paddingLeft: 8, fontWeight: 700 }}>{pct(M.antes, M.total)}</td>
                </tr>
              </tfoot>
            </TablaOrdenable>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", marginTop: 12, fontSize: 11.5, color: "var(--text-dim)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{enPct ? "Menor porcentaje" : "Menos cierres"}
              <span style={{ display: "inline-flex", gap: 2 }}>{ESCALA.map((c) => <Fragment key={c}><i style={{ width: 20, height: 12, borderRadius: 3, background: c, display: "block" }} /></Fragment>)}</span>
              {enPct ? "Mayor porcentaje" : "Más cierres"}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={{ width: 2, height: 16, background: "#c2410c", display: "block" }} />Límite del NDS: {horaLarga(lim)}</span>
          </div>
        </>)}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10, lineHeight: 1.5 }}>Se muestran los cierres <b>de las {horaLarga(DESDE_HORA)} en adelante</b>. La hora es la <b>hora fin de trabajo</b> del reporte de Extreme, y la fecha, el día de ese cierre. Se cuenta por producto (un servicio con 3 productos suma 3) y solo el personal de Biver (el relacionado en Personal). {enPct ? "Cada casilla es el porcentaje de los cierres de esa fila que se hizo en esa hora (cada fila suma 100%), y la fila Total, el de todos los cierres." : "Cada casilla es la cantidad de productos cerrados en esa hora."} La columna de 3 pm va de 3:00 a 3:59 p. m.</div>
      </>)}
    </div>
  );
}
