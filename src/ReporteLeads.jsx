import { useState, useEffect, useMemo } from "react";
import TablaOrdenable from "./TablaOrdenable";
import ExportMenu from "./ExportMenu";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { AlertTriangle } from "lucide-react";
import * as G from "./lib/leads";
import * as X from "./lib/tablero/tableroVentas";
import * as R from "./lib/reporteLeads";
import { reporteLeadsPdf } from "./lib/reporteLeadsPdf";
import { downloadBlob } from "./lib/asignacion/outputs";

/* ============================================================================
   LEADS Y COTIZACIONES (Reportes → Clientes y comercial)
   Gestiones y sus resultados, valores (cotizado, efectivo, cobrado y por cobrar), por qué escriben, tendencia por día, semana o mes,
   comparación con el período anterior y detalle por canal, ciudad, quien atendió y producto.
============================================================================ */

const pct = (v) => (v === null || v === undefined ? "-" : `${(v * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`);
const num = (v) => Number(v || 0).toLocaleString("es-CO");
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiqueta = (clave, por) => (por === "mes" ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(2, 4)}` : `${por === "semana" ? "sem. " : ""}${clave.slice(8, 10)}/${clave.slice(5, 7)}`);
const VALORES = [{ key: "valorCotizado", nombre: "Cotizado", color: "#f2a600" }, { key: "valorEfectivo", nombre: "Efectivo", color: "#257de0" }, { key: "cobrado", nombre: "Cobrado", color: "#008a17" }];
const corto = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} mil` : String(v));
const texto = (v) => <span style={{ color: "var(--text-dim)" }}>{v}</span>; // la leyenda va en el color del texto; el cuadro de color identifica la serie
const derecha = { textAlign: "right" };
const formato = (tipo, v) => (tipo === "$" ? G.cop(v) : tipo === "%" ? pct(v) : num(v));

// Variación frente al período anterior. malo = que suba es una mala noticia (abandonos, por cobrar...).
function Delta({ actual, previo, malo, tipo }) {
  if (tipo === "%") {
    if (actual === null || previo === null) return <span style={{ color: "var(--text-faint)" }}>-</span>;
    const d = Math.round((actual - previo) * 1000) / 10;
    return <span className="amg-delta" style={{ color: d === 0 ? "var(--text-faint)" : (d > 0) === !malo ? "var(--green)" : "var(--red)", fontWeight: 600 }}>{d > 0 ? "▲" : d < 0 ? "▼" : "="} {Math.abs(d).toLocaleString("es-CO")} pts</span>;
  }
  const v = X.variacion(actual, previo);
  if (v === null) return <span style={{ color: "var(--text-faint)" }}>{actual ? "antes no hubo" : "-"}</span>;
  return <span className="amg-delta" style={{ color: v === 0 ? "var(--text-faint)" : (v > 0) === !malo ? "var(--green)" : "var(--red)", fontWeight: 600 }}>{v > 0 ? "▲" : v < 0 ? "▼" : "="} {pct(Math.abs(v))}</span>;
}

function Tarjeta({ label, valor, nota, children, onDetalle }) {
  const abrir = onDetalle ? { role: "button", tabIndex: 0, title: "Ver el detalle", onClick: onDetalle, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onDetalle(); } } } : {};
  return (
    <div className="amg-card amg-kpi" style={{ padding: "12px 14px", cursor: onDetalle ? "pointer" : undefined }} {...abrir}>
      <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 4 }}>{label}</div>
      <div className="amg-kpi-value" style={{ color: "var(--text)" }}>{valor}</div>
      <div style={{ fontSize: 11.5, marginTop: 4 }}>{children}</div>
      {nota && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 3 }}>{nota}</div>}
      {onDetalle && <div style={{ fontSize: 11.5, color: "var(--accent)", fontWeight: 600, marginTop: 6 }}>Ver detalle ›</div>}
    </div>
  );
}

// Lo que hay detrás de una tarjeta: el resumen y cada conversación.
const DETALLES = { valorCotizado: "Detalle de lo cotizado", noAtendibles: "Sin cobertura o no prestamos" };
function Detalle({ ui, cual, lista, periodo, onClose }) {
  const cotizado = cual === "valorCotizado";
  const x = cotizado ? R.detalleCotizado(lista) : R.detalleNoAtendibles(lista);
  const resumen = (titulo, columna, filas, clase) => (
    <div style={{ overflowX: "auto" }}>
      <b style={{ fontSize: 13 }}>{titulo}</b>
      <TablaOrdenable className={`amg-table ${clase}`} style={{ fontSize: 12.5 }}>
        <thead><tr><th>{columna}</th><th style={derecha}>Conversaciones</th>{cotizado && <><th style={derecha}>Cotizado</th><th style={derecha}>Del total</th></>}</tr></thead>
        <tbody>{filas.map((g) => <tr key={g.nombre}><td>{g.nombre}</td><td className="amg-mono" style={derecha}>{num(g.total)}</td>
          {cotizado && <><td className="amg-mono" style={derecha}>{G.cop(g.valor)}</td><td className="amg-mono" style={derecha}>{pct(x.total ? g.valor / x.total : null)}</td></>}</tr>)}</tbody>
      </TablaOrdenable>
    </div>
  );
  return (
    <ui.Modal title={`${DETALLES[cual]} · ${periodo}`} width={1100} onClose={onClose} footer={<button className="amg-btn" onClick={onClose}>Cerrar</button>}>
      <div className="amg-rl-detalle">
        <div style={{ marginBottom: 10, fontSize: 13 }}><b className="amg-mono">{num(x.filas.length)}</b> conversación(es){cotizado && <> · cotizado <b className="amg-mono">{G.cop(x.total)}</b></>}</div>
        {!x.filas.length ? <div style={{ color: "var(--text-faint)" }}>No hay conversaciones en este período.</div> : (<>
          <div style={{ display: "grid", gridTemplateColumns: cotizado ? "1fr" : "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: 14, marginBottom: 14 }}>
            {cotizado ? resumen("En qué quedó", "Resultado", x.porEstado, "amg-rl-det-estado") : <>{resumen("Por qué", "Motivo", x.porMotivo, "amg-rl-det-motivo")}{resumen("Desde dónde", "Ciudad", x.porCiudad, "amg-rl-det-ciudad")}</>}
          </div>
          <div style={{ overflowX: "auto" }}>
            <TablaOrdenable className="amg-table amg-rl-det-filas" style={{ fontSize: 12 }}>
              <thead><tr><th>Fecha</th><th>Registro</th><th>Cliente</th><th>Ciudad</th><th>Canal</th>{cotizado ? <><th>Productos</th><th>Resultado</th><th style={derecha}>Cotizado</th></> : <><th>Resultado</th><th>Motivo</th></>}<th>Atendió</th></tr></thead>
              <tbody>{x.filas.map((f) => (
                <tr key={f.id}><td data-valor={f.fecha} style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(f.fecha)}</td><td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{f.numero}</td><td>{f.cliente || "-"}</td><td>{f.ciudad || f.departamento || "-"}</td><td>{f.canal || "-"}</td>
                  {cotizado ? <><td style={{ whiteSpace: "normal", minWidth: 200 }}>{f.productos || "-"}</td><td>{f.estado}</td><td className="amg-mono" style={derecha}>{G.cop(f.valor)}</td></> : <><td>{f.estado}</td><td style={{ whiteSpace: "normal" }}>{f.motivo || "-"}</td></>}
                  <td>{f.atendio || "-"}</td></tr>
              ))}</tbody>
            </TablaOrdenable>
          </div>
        </>)}
      </div>
    </ui.Modal>
  );
}

function Caja({ titulo, nota, clase, children }) {
  return (
    <div className={`amg-card ${clase || ""}`} style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "12px 14px 0", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "baseline" }}><b>{titulo}</b>{nota && <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{nota}</span>}</div>
      {children}
    </div>
  );
}

// Tabla por canal, ciudad o quien atendió.
function PorCampo({ titulo, columna, filas, clase, extra }) {
  return (
    <Caja titulo={titulo} clase={clase}>
      <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
        <thead><tr><th>{columna}</th><th style={derecha}>Gestiones</th><th style={derecha}>Efectivas</th><th style={derecha}>Efectividad</th><th style={derecha}>Cotizado</th><th style={derecha}>Efectivo</th>{extra && <th style={derecha}>{extra.titulo}</th>}</tr></thead>
        <tbody>
          {filas.map((x) => (
            <tr key={x.nombre}><td>{x.nombre}</td><td className="amg-mono" style={derecha}>{num(x.gestiones)}</td><td className="amg-mono" style={derecha}>{num(x.efectivas)}</td><td className="amg-mono" style={derecha}>{pct(x.efectividad)}</td>
              <td className="amg-mono" style={derecha}>{G.cop(x.valorCotizado)}</td><td className="amg-mono" style={derecha}>{G.cop(x.valorEfectivo)}</td>{extra && <td className="amg-mono" style={derecha}>{num(extra.valor(x.nombre))}</td>}</tr>
          ))}
          {!filas.length && <tr><td colSpan={extra ? 7 : 6} style={{ color: "var(--text-faint)" }}>Sin datos en este período.</td></tr>}
        </tbody>
      </TablaOrdenable>
    </Caja>
  );
}

export default function ReporteLeads({ ui }) {
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState("");
  const [pdf, setPdf] = useState({ busy: "", error: "" });
  const [detalle, setDetalle] = useState(""); // tarjeta abierta
  const [f, setF] = useState(() => { const h = G.hoyLocal(); return { desde: `${h.slice(0, 7)}-01`, hasta: h, por: "dia", canal: "", departamento: "" }; });
  useEffect(() => {
    let vivo = true;
    R.cargarLeadsReporte().then((l) => { if (vivo) setLeads(l); }).catch((e) => { if (vivo) { setError(`No se pudieron leer los leads: ${e.message}`); setLeads([]); } });
    return () => { vivo = false; };
  }, []);

  const rangoOk = !!f.desde && !!f.hasta && f.desde <= f.hasta;
  const previo = rangoOk ? X.periodoComparable(f.desde, f.hasta) : null;
  const d = useMemo(() => {
    if (!leads || !rangoOk) return null;
    const lista = R.filtrar(leads, f), antes = R.filtrar(leads, { ...f, ...previo });
    const movs = R.movimientos(R.filtrar(leads, { canal: f.canal, departamento: f.departamento }), f);
    return {
      lista, act: R.medir(lista), ant: R.medir(antes), serie: R.porPeriodo(lista, f), motivos: R.porMotivo(lista), motivosAntes: new Map(R.porMotivo(antes).map((x) => [x.nombre, x.total])),
      canales: R.porCampo(lista, (l) => l.canal), ciudades: R.porCampo(lista.filter((l) => R.grupoDe(l)), (l) => l.ciudad), usuarios: R.porCampo(lista, R.atendio), movs,
      productos: G.porProducto(lista), objeciones: G.porObjecion(lista),
    };
  }, [leads, f]);
  const canales = useMemo(() => [...new Set((leads || []).map((l) => l.canal).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [leads]);
  const departamentos = useMemo(() => [...new Set((leads || []).map((l) => l.departamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [leads]);

  const presets = () => {
    const h = G.hoyLocal();
    return [["Hoy", { desde: h, hasta: h, por: "dia" }], ["Últimos 7 días", { desde: X.sumarDias(h, -6), hasta: h, por: "dia" }], ["Este mes", { desde: `${h.slice(0, 7)}-01`, hasta: h, por: "dia" }],
      ["Mes anterior", { ...X.mesAnterior(h), por: "dia" }], ["Este año", { desde: `${h.slice(0, 4)}-01-01`, hasta: h, por: "mes" }]];
  };
  const POR = { dia: "día", semana: "semana", mes: "mes" };

  const exportar = async () => {
    const XL = await import("xlsx");
    const libro = XL.utils.book_new();
    const add = (nombre, filas, anchos) => { const h = XL.utils.aoa_to_sheet(filas); h["!cols"] = anchos.map((wch) => ({ wch })); XL.utils.book_append_sheet(libro, h, nombre); };
    add("Comparativo", [["Período", `${ui.fmtDate(f.desde)} al ${ui.fmtDate(f.hasta)}`], ["Se compara con", `${ui.fmtDate(previo.desde)} al ${ui.fmtDate(previo.hasta)}`], ["Canal", f.canal || "Todos"], ["Departamento", f.departamento || "Todos"], [],
      ["Indicador", "Período", "Período anterior"], ...R.INDICADORES.map(([k, n]) => [n, d.act[k] ?? "", d.ant[k] ?? ""])], [34, 22, 22]);
    add(`Por ${POR[f.por]}`, [["Período", "Gestiones", ...R.GRUPOS.map((g) => g.nombre), "Vacantes", "Consultas Jamar", "Efectividad", "Cotizado", "Efectivo", "Cobrado", "Por cobrar"],
      ...d.serie.map((x) => [x.clave, x.gestiones, ...R.GRUPOS.map((g) => x[g.key]), x.vacantes, x.consultas, x.efectividad ?? "", x.valorCotizado, x.valorEfectivo, x.cobrado, x.porCobrar])], [12, 11, 11, 15, 13, 13, 28, 10, 15, 12, 14, 14, 14, 14]);
    add("Por qué escriben", [["Motivo", "Gestiones", "Período anterior"], ...d.motivos.map((x) => [x.nombre, x.total, d.motivosAntes.get(x.nombre) || 0])], [34, 12, 18]);
    add("Por qué no compran", [["Objeción o motivo", "Veces", "Terminaron en venta", "No efectivas"], ...d.objeciones.map((x) => [x.objecion, x.veces, x.efectivas, x.noEfectivas])], [34, 8, 20, 14]);
    const campo = (nombre, columna, filas) => add(nombre, [[columna, "Gestiones", "Efectivas", "Efectividad", "Cotizado", "Efectivo", "Cobrado", "Por cobrar"], ...filas.map((x) => [x.nombre, x.gestiones, x.efectivas, x.efectividad ?? "", x.valorCotizado, x.valorEfectivo, x.cobrado, x.porCobrar])], [30, 11, 10, 11, 14, 14, 14, 14]);
    campo("Canales", "Canal", d.canales); campo("Ciudades", "Ciudad", d.ciudades); campo("Quién atendió", "Usuario", d.usuarios);
    add("Productos", [["Línea", "Sublínea", "Unidades", "Contactos", "Efectivas", "Valor efectivo"], ...d.productos.map((x) => [x.linea, x.sublinea, x.unidades, x.contactos, x.efectivas, x.valor])], [22, 30, 10, 10, 10, 14]);
    XL.writeFile(libro, `leads_${f.desde}_${f.hasta}.xlsx`);
  };

  const exportarPdf = async () => {
    setPdf({ busy: "Generando el PDF...", error: "" });
    try {
      const blob = await reporteLeadsPdf({ datos: d, desde: f.desde, hasta: f.hasta, previo, canal: f.canal, departamento: f.departamento, porNombre: POR[f.por], etiqueta: (clave) => etiqueta(clave, f.por), hoy: G.hoyLocal(), fmtDate: ui.fmtDate });
      downloadBlob(blob, `leads_${f.desde}_${f.hasta}.pdf`);
      setPdf({ busy: "", error: "" });
    } catch (e) { setPdf({ busy: "", error: `No se pudo generar el PDF: ${e.message}` }); }
  };

  if (!leads) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;
  const datos = d && d.serie.map((x) => ({ ...x, etiqueta: etiqueta(x.clave, f.por) }));
  const tarjetas = d && [
    ["gestiones", "Gestiones", `${num(d.act.comerciales)} de venta · ${num(d.act.vacantes)} de vacantes · ${num(d.act.consultas)} de Jamar`],
    ["efectivas", "Efectivas"], ["efectividad", "Efectividad", "Sobre lo que se podía vender"], ["seguimiento", "En seguimiento"], ["abandonos", "Abandonadas"], ["noEfectivas", "No efectivas"],
    ["noAtendibles", "Sin cobertura o no prestamos", `${num(d.act.sinCobertura)} sin cobertura · ${num(d.act.noPrestamos)} no prestamos`],
    ["valorCotizado", "Valor cotizado"], ["valorEfectivo", "Valor efectivo"], ["cobrado", "Valor cobrado"], ["porCobrar", "Por cobrar", d.act.enManosTecnico ? `${G.cop(d.act.enManosTecnico)} en manos del técnico` : ""],
  ];

  return (
    <div className="amg-rep-leads">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {pdf.error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {pdf.error}</div>}
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Desde <input type="date" className="amg-input amg-rl-desde" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input amg-rl-hasta" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        {presets().map(([n, r]) => <button key={n} type="button" className="amg-btn ghost amg-rl-preset" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setF({ ...f, ...r })}>{n}</button>)}
        <select className="amg-select amg-rl-por" style={{ width: 130 }} value={f.por} onChange={(e) => setF({ ...f, por: e.target.value })} title="Cómo se agrupa la tendencia">
          <option value="dia">Por día</option><option value="semana">Por semana</option><option value="mes">Por mes</option>
        </select>
        <select className="amg-select amg-rl-canal" style={{ width: 160 }} value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}><option value="">Todos los canales</option>{canales.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="amg-select amg-rl-depto" style={{ width: 200 }} value={f.departamento} onChange={(e) => setF({ ...f, departamento: e.target.value })}><option value="">Todos los departamentos</option>{departamentos.map((c) => <option key={c}>{c}</option>)}</select>
        <span style={{ marginLeft: "auto" }}><ExportMenu disabled={!d} busy={pdf.busy} items={[{ label: "PDF (informe para imprimir o enviar)", onClick: exportarPdf }, { label: "Excel (comparativo, tendencia y detalles)", onClick: exportar }]} /></span>
      </div>
      {!rangoOk && <div className="amg-alert warn"><AlertTriangle size={14} /> Elige un período válido (la fecha «desde» no puede ser posterior a «hasta»).</div>}

      {d && (<>
        <div className="amg-rl-comparado" style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>Los porcentajes comparan contra el {ui.fmtDate(previo.desde)} al {ui.fmtDate(previo.hasta)}.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 10, marginBottom: 14 }}>
          {tarjetas.map(([k, n, nota]) => { const ind = R.INDICADORES.find((x) => x[0] === k) || [k, n, "n", true]; return (
            <Tarjeta key={k} label={n} valor={formato(ind[2], d.act[k])} nota={nota} onDetalle={DETALLES[k] ? () => setDetalle(k) : null}><Delta actual={d.act[k]} previo={d.ant[k]} tipo={ind[2]} malo={ind[3]} /></Tarjeta>
          ); })}
        </div>

        {detalle && <Detalle ui={ui} cual={detalle} lista={d.lista} periodo={`${ui.fmtDate(f.desde)} al ${ui.fmtDate(f.hasta)}`} onClose={() => setDetalle("")} />}

        <div className="amg-card amg-rl-tendencia" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Gestiones de venta por {POR[f.por]} y su resultado</div>
          <ResponsiveContainer width="100%" height={270}>
            <BarChart data={datos}>
              <CartesianGrid vertical={false} stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: "#6B5D4D", fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={{ fill: "#6B5D4D", fontSize: 10 }} />
              <Tooltip formatter={(v) => num(v)} cursor={{ fill: "rgba(150,120,80,0.12)" }} /><Legend formatter={texto} />
              {R.GRUPOS.map((g) => <Bar key={g.key} isAnimationActive={false} dataKey={g.key} name={g.nombre} stackId="r" fill={g.color} stroke="#FBF7EF" strokeWidth={1} maxBarSize={28} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="amg-card amg-rl-valores" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Cotizado, efectivo y cobrado por {POR[f.por]}</div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={datos} barGap={2}>
              <CartesianGrid vertical={false} stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: "#6B5D4D", fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={corto} />
              <Tooltip formatter={(v) => G.cop(v)} cursor={{ fill: "rgba(150,120,80,0.12)" }} /><Legend formatter={texto} />
              {VALORES.map((v) => <Bar key={v.key} isAnimationActive={false} dataKey={v.key} name={v.nombre} fill={v.color} radius={[4, 4, 0, 0]} maxBarSize={18} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <Caja titulo={`Detalle por ${POR[f.por]}`} nota="Solo salen los que tuvieron alguna gestión." clase="amg-rl-periodo">
          <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Período</th><th style={derecha}>Gestiones</th><th style={derecha}>Efectivas</th><th style={derecha}>En seguimiento</th><th style={derecha}>Abandonadas</th><th style={derecha}>No efectivas</th><th style={derecha}>Sin cobertura / no prestamos</th><th style={derecha}>Efectividad</th><th style={derecha}>Cotizado</th><th style={derecha}>Efectivo</th><th style={derecha}>Cobrado</th><th style={derecha}>Por cobrar</th></tr></thead>
            <tbody>
              {d.serie.filter((x) => x.gestiones).map((x) => (
                <tr key={x.clave}><td data-valor={x.clave}>{etiqueta(x.clave, f.por)}</td><td className="amg-mono" style={derecha}>{num(x.gestiones)}</td>
                  {R.GRUPOS.map((g) => <td key={g.key} className="amg-mono" style={derecha}>{x[g.key] ? num(x[g.key]) : "-"}</td>)}
                  <td className="amg-mono" style={derecha}>{pct(x.efectividad)}</td><td className="amg-mono" style={derecha}>{G.cop(x.valorCotizado)}</td><td className="amg-mono" style={derecha}>{G.cop(x.valorEfectivo)}</td><td className="amg-mono" style={derecha}>{G.cop(x.cobrado)}</td><td className="amg-mono" style={derecha}>{G.cop(x.porCobrar)}</td></tr>
              ))}
              {!d.act.gestiones && <tr><td colSpan={12} style={{ color: "var(--text-faint)" }}>Sin gestiones en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
        </Caja>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(380px, 100%), 1fr))", gap: 14 }}>
          <Caja titulo="Comparativo con el período anterior" clase="amg-rl-comparativo">
            <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
              <thead><tr><th>Indicador</th><th style={derecha}>Este período</th><th style={derecha}>Anterior</th><th style={derecha}>Variación</th></tr></thead>
              <tbody>{R.INDICADORES.map(([k, n, tipo, malo]) => (
                <tr key={k}><td>{n}</td><td className="amg-mono" style={derecha}>{formato(tipo, d.act[k])}</td><td className="amg-mono" style={derecha}>{formato(tipo, d.ant[k])}</td><td style={derecha}><Delta actual={d.act[k]} previo={d.ant[k]} tipo={tipo} malo={malo} /></td></tr>
              ))}</tbody>
            </TablaOrdenable>
          </Caja>
          <div>
            <Caja titulo="¿Por qué escriben?" clase="amg-rl-motivos">
              <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
                <thead><tr><th>Motivo</th><th style={derecha}>Gestiones</th><th style={derecha}>Del total</th><th style={derecha}>Anterior</th></tr></thead>
                <tbody>
                  {d.motivos.map((x) => (
                    <tr key={x.nombre}><td>{x.nombre}</td><td className="amg-mono" style={derecha}>{num(x.total)}</td>
                      <td style={{ ...derecha, whiteSpace: "nowrap" }} data-valor={x.total}><span style={{ display: "inline-block", width: Math.max(2, Math.round((x.total / d.act.gestiones) * 90)), height: 8, borderRadius: 4, background: "#257de0", marginRight: 6 }} /><span className="amg-mono">{pct(x.total / d.act.gestiones)}</span></td>
                      <td className="amg-mono" style={derecha}>{num(d.motivosAntes.get(x.nombre) || 0)}</td></tr>
                  ))}
                  {!d.motivos.length && <tr><td colSpan={4} style={{ color: "var(--text-faint)" }}>Sin gestiones en este período.</td></tr>}
                </tbody>
              </TablaOrdenable>
            </Caja>
            <Caja titulo="¿Por qué no compran?" nota="Objeciones anotadas y motivos de las no efectivas." clase="amg-rl-objeciones">
              <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
                <thead><tr><th>Objeción o motivo</th><th style={derecha}>Veces</th><th style={derecha}>Terminaron en venta</th><th style={derecha}>No efectivas</th></tr></thead>
                <tbody>
                  {d.objeciones.map((x) => <tr key={x.objecion}><td>{x.objecion}</td><td className="amg-mono" style={derecha}>{num(x.veces)}</td><td className="amg-mono" style={derecha}>{num(x.efectivas)}</td><td className="amg-mono" style={derecha}>{num(x.noEfectivas)}</td></tr>)}
                  {!d.objeciones.length && <tr><td colSpan={4} style={{ color: "var(--text-faint)" }}>Sin objeciones anotadas en este período.</td></tr>}
                </tbody>
              </TablaOrdenable>
            </Caja>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(480px, 100%), 1fr))", gap: 14 }}>
          <PorCampo titulo="Por canal" columna="Canal" filas={d.canales} clase="amg-rl-canales" />
          <PorCampo titulo="Por ciudad" columna="Ciudad" filas={d.ciudades} clase="amg-rl-ciudades" />
          <PorCampo titulo="Por quien atendió" columna="Usuario" filas={d.usuarios} clase="amg-rl-usuarios" extra={{ titulo: "Movimientos", valor: (n) => d.movs.get(n) || 0 }} />
          <Caja titulo="Productos que piden" clase="amg-rl-productos">
            <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
              <thead><tr><th>Línea</th><th>Sublínea</th><th style={derecha}>Unidades</th><th style={derecha}>Contactos</th><th style={derecha}>Efectivas</th><th style={derecha}>Valor efectivo</th></tr></thead>
              <tbody>
                {d.productos.map((x) => <tr key={`${x.linea}|${x.sublinea}`}><td>{x.linea}</td><td>{x.sublinea}</td><td className="amg-mono" style={derecha}>{num(x.unidades)}</td><td className="amg-mono" style={derecha}>{num(x.contactos)}</td><td className="amg-mono" style={derecha}>{num(x.efectivas)}</td><td className="amg-mono" style={derecha}>{G.cop(x.valor)}</td></tr>)}
                {!d.productos.length && <tr><td colSpan={6} style={{ color: "var(--text-faint)" }}>Sin productos cotizados en este período.</td></tr>}
              </tbody>
            </TablaOrdenable>
          </Caja>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.6 }}>
          Todo se cuenta por la fecha de la conversación; los registros anulados no cuentan. <b>Gestiones</b> son todas las conversaciones; las de vacantes y consultas de Jamar no son venta y no entran en la efectividad, las gráficas ni las ciudades.
          <b> Cobrado</b> y <b>por cobrar</b> son de las conversaciones del período, aunque el pago se haya recibido después. <b>Movimientos</b> son los cambios, notas y recordatorios que cada usuario anotó en el período.
        </div>
      </>)}
    </div>
  );
}
