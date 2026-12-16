import { useState, useEffect, useMemo } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { AlertTriangle, Check, Save, Download } from "lucide-react";
import ExportMenu from "./ExportMenu";
import { cargarVentas, fmtCOP, plano } from "./lib/ventas";
import { cargarTodasAuditoriasTv } from "./lib/tv/tvData";
import { cargarOfertasRealizadas, cargarCostos, guardarCostos } from "./lib/tablero/datosTablero";
import * as X from "./lib/tablero/tableroVentas";

/* ============================================================================
   TABLERO DE VENTAS Y GANANCIA (Reportes → Clientes y comercial)
   Suma la venta y la ganancia de Biver de tres fuentes: productos vendidos en Comercial → Ventas (Full Fresh, etc.),
   instalaciones de TV realizadas y descuentos por auditoría de TV. Muestra unidades, valores, margen, tendencia frente al período anterior,
   evolución en el tiempo, detalle por producto y por técnico, y la proyección comercial del Full Fresh.
============================================================================ */

const hoyLocal = () => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const pct = (v, dec = 1) => (v === null || v === undefined ? "-" : `${(v * 100).toLocaleString("es-CO", { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiqueta = (clave) => (clave.length === 7 ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(2, 4)}` : `${clave.slice(8, 10)}/${clave.slice(5, 7)}`);
const COLOR = { productos: "#D98D34", tv: "#4C7EC9", descuentos: "#3F9D6E", venta: "#6B4A2B" };

// Variación frente al período anterior: ▲ verde si sube, ▼ rojo si baja.
function Delta({ v, sufijo = "vs período anterior" }) {
  if (v === null || v === undefined) return <span style={{ color: "var(--text-faint)" }}>sin período anterior con qué comparar</span>;
  const sube = v >= 0;
  return <span className="amg-delta" style={{ color: sube ? "var(--green)" : "var(--red)", fontWeight: 600 }}>{sube ? "▲" : "▼"} {pct(Math.abs(v))} <span style={{ color: "var(--text-faint)", fontWeight: 400 }}>{sufijo}</span></span>;
}

function Tarjeta({ label, valor, delta, nota, accent }) {
  return (
    <div className="amg-card amg-kpi" style={{ padding: "14px 16px" }}>
      <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 6 }}>{label}</div>
      <div className="amg-kpi-value" style={{ color: accent ? "var(--accent)" : "var(--text)" }}>{valor}</div>
      {delta !== undefined && <div style={{ fontSize: 11.5, marginTop: 4 }}><Delta v={delta} /></div>}
      {nota && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>{nota}</div>}
    </div>
  );
}

export default function TableroVentas({ db, session, ui }) {
  const esAdmin = session && session.role === "admin";
  const [f, setF] = useState(() => { const h = hoyLocal(); return { desde: X.mesVigente(h).desde, hasta: h, incluir: X.INCLUIR_TODOS }; });
  const [datos, setDatos] = useState({ ventas: [], ofertas: [] });
  const [auditorias, setAuditorias] = useState([]);
  const [costos, setCostos] = useState({ porDefecto: "", productos: {} });
  const [editCostos, setEditCostos] = useState(null); // copia editable de los costos (solo administrador)
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState(false);
  const rangoOk = !!f.desde && !!f.hasta && f.desde <= f.hasta;
  const previo = rangoOk ? X.periodoComparable(f.desde, f.hasta) : null;

  // Descuentos por auditoría y costos: una sola vez.
  useEffect(() => {
    let vivo = true;
    cargarTodasAuditoriasTv().then((l) => { if (vivo) setAuditorias(l); }).catch((e) => { if (vivo) setError(`No se pudieron leer los descuentos por auditoría: ${e.message}`); });
    cargarCostos().then((c) => { if (vivo) { setCostos(c); setEditCostos(c); } }).catch(() => { if (vivo) setEditCostos((c) => c || { porDefecto: "", productos: {} }); }); // sin costos guardados: se usa el valor por defecto
    return () => { vivo = false; };
  }, []);
  // Ventas e instalaciones de TV: el período elegido y el anterior (para la tendencia).
  useEffect(() => {
    if (!rangoOk) return undefined;
    let vivo = true;
    setCargando(true);
    Promise.all([cargarVentas({ from: previo.desde, to: f.hasta }), cargarOfertasRealizadas({ desde: previo.desde, hasta: f.hasta })])
      .then(([ventas, ofertas]) => { if (vivo) { setDatos({ ventas, ofertas }); setError(""); setCargando(false); } })
      .catch((e) => { if (vivo) { setError(`No se pudieron leer las ventas: ${e.message}`); setCargando(false); } });
    return () => { vivo = false; };
  }, [f.desde, f.hasta]);

  const costosVigentes = editCostos || costos; // lo que se edita se ve al instante en los números
  const base = { ventas: datos.ventas, ofertas: datos.ofertas, auditorias, costos: costosVigentes, incluir: f.incluir };
  const act = useMemo(() => (rangoOk ? X.tablero({ ...base, desde: f.desde, hasta: f.hasta }) : null), [datos, auditorias, costosVigentes, f]);
  const ant = useMemo(() => (rangoOk ? X.tablero({ ...base, desde: previo.desde, hasta: previo.hasta }) : null), [datos, auditorias, costosVigentes, f]);
  const serie = useMemo(() => (rangoOk ? X.serieTiempo({ ...base, desde: f.desde, hasta: f.hasta }) : []), [datos, auditorias, costosVigentes, f]);
  const nombreTec = useMemo(() => Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name])), [db.technicians]);
  const tecnicos = useMemo(() => (rangoOk ? X.porTecnico({ ...base, desde: f.desde, hasta: f.hasta, nombreDe: (id) => nombreTec[id] || "Sin técnico" }) : []), [datos, auditorias, costosVigentes, f, nombreTec]);
  const productosAnt = useMemo(() => new Map(((ant && ant.productos) || []).map((p) => [p.productId, p])), [ant]);

  // Proyección del Full Fresh con el precio y el costo reales (o los de la presentación si todavía no hay ventas de Full Fresh).
  const ff = act && act.productos.find((p) => /FULL ?FRESH/.test(plano(p.nombre)));
  const precioFF = ff && ff.unidades > 0 ? ff.venta / ff.unidades : X.PRECIO_FULLFRESH;
  const costoFF = ff ? ff.costoUnidad : X.costoDe(costosVigentes, null);
  const proy = X.proyeccion({ precio: precioFF, costo: costoFF, unidadesReales: ff ? ff.unidades : 0 });
  const unidadesFF = ff ? ff.unidades : 0;

  const presets = () => { const h = hoyLocal(); return [["Este mes", { desde: X.mesVigente(h).desde, hasta: h }], ["Mes anterior", X.mesAnterior(h)], ["Últimos 30 días", { desde: X.sumarDias(h, -29), hasta: h }], ["Este año", { desde: X.anioVigente(h).desde, hasta: h }]]; };
  const costoCambiado = editCostos && JSON.stringify(editCostos) !== JSON.stringify(costos);
  const setCostoProducto = (id, v) => setEditCostos((c) => ({ ...c, productos: { ...c.productos, [id]: v } }));
  const guardar = async () => {
    setGuardando(true); setError(""); setAviso("");
    try { await guardarCostos(editCostos, session.id); setCostos(editCostos); setAviso("Costos de producción guardados."); }
    catch (e) { setError(`No se pudieron guardar los costos: ${e.message}`); }
    setGuardando(false);
  };

  const periodo = rangoOk ? `${ui.fmtDate(f.desde)} al ${ui.fmtDate(f.hasta)}` : "";
  const archivo = `tablero_ventas_${f.desde}_${f.hasta}`;
  const exportarExcel = async () => {
    const XL = await import("xlsx");
    const libro = XL.utils.book_new();
    const add = (nombre, filas, anchos) => { const h = XL.utils.aoa_to_sheet(filas); if (anchos) h["!cols"] = anchos.map((wch) => ({ wch })); XL.utils.book_append_sheet(libro, h, nombre); };
    add("Resumen", [["Período", periodo], ["Descuentos por auditoría", f.incluir === X.INCLUIR_TODOS ? "Validados y por validar" : "Solo validados"], [],
      ["Fuente", "Unidades", "Venta", "Ganancia Biver", "Margen"],
      ...act.lineas.map((l) => [l.nombre, l.unidades, l.venta, l.ganancia, l.venta > 0 ? l.ganancia / l.venta : ""]), ["TOTAL", "", act.total.venta, act.total.ganancia, act.total.margen ?? ""]], [40, 12, 16, 16, 10]);
    add("Por producto", [["Producto", "Unidades", "Venta", "Costo por unidad", "Costo total", "Comisión técnicos (incluida en el costo)", "Ganancia", "Margen"],
      ...act.productos.map((p) => [p.nombre, p.unidades, p.venta, p.costoUnidad, p.costo, p.comision, p.ganancia, p.venta > 0 ? p.ganancia / p.venta : ""])], [36, 10, 14, 14, 14, 22, 14, 10]);
    add("Por técnico", [["Técnico", "Productos vendidos (uds)", "Venta productos", "Ganancia productos", "Televisores instalados", "Cobrado TV", "Enviado a Biver TV", "Descuentos", "Venta total", "Ganancia Biver"],
      ...tecnicos.map((t) => [t.nombre, t.unidades, t.ventaProductos, t.gananciaProductos, t.tvs, t.ventaTv, t.gananciaTv, t.descuentos, t.venta, t.ganancia])], [30, 14, 16, 16, 14, 14, 16, 14, 16, 16]);
    add("Tendencia", [["Período", "Unidades de producto", "Venta productos", "Ganancia productos", "Cobrado TV", "Enviado a Biver TV", "Descuentos", "Venta total", "Ganancia Biver"],
      ...serie.map((p) => [p.clave, p.unidades, p.ventaProductos, p.gananciaProductos, p.ventaTv, p.gananciaTv, p.descuentos, p.venta, p.ganancia])], [12, 14, 16, 16, 14, 16, 14, 16, 16]);
    XL.writeFile(libro, `${archivo}.xlsx`);
  };

  const th = { textAlign: "right" };
  return (
    <div className="amg-tablero">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {aviso && <div className="amg-alert" style={{ marginBottom: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {aviso}</div>}

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Desde <input type="date" className="amg-input amg-tab-desde" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input amg-tab-hasta" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        {presets().map(([n, r]) => <button key={n} type="button" className="amg-btn ghost amg-tab-preset" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setF({ ...f, ...r })}>{n}</button>)}
        <select className="amg-select amg-tab-incluir" style={{ width: 300 }} value={f.incluir} onChange={(e) => setF({ ...f, incluir: e.target.value })} title="Los descuentos que el técnico no aceptó («No aplica») nunca se cuentan">
          <option value={X.INCLUIR_TODOS}>Descuentos: validados y por validar</option><option value={X.INCLUIR_VALIDADOS}>Descuentos: solo validados con el técnico</option>
        </select>
        <span style={{ marginLeft: "auto" }}><ExportMenu disabled={!act} items={[{ label: "Excel (resumen, producto, técnico y tendencia)", onClick: exportarExcel }]} /></span>
      </div>
      {!rangoOk && <div className="amg-alert warn"><AlertTriangle size={14} /> Elige un período válido (la fecha «desde» no puede ser posterior a «hasta»).</div>}
      {rangoOk && cargando && <div style={{ color: "var(--text-faint)", marginBottom: 10 }}>Cargando...</div>}

      {act && (<>
        <div className="amg-tab-comparado" style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>Los porcentajes comparan contra el {ui.fmtDate(previo.desde)} al {ui.fmtDate(previo.hasta)}.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px,1fr))", gap: 12, marginBottom: 14 }}>
          <Tarjeta label="Venta total" valor={fmtCOP(act.total.venta)} delta={X.variacion(act.total.venta, ant.total.venta)} accent />
          <Tarjeta label="Ganancia Biver" valor={fmtCOP(act.total.ganancia)} delta={X.variacion(act.total.ganancia, ant.total.ganancia)} accent />
          <Tarjeta label="Margen sobre la venta" valor={pct(act.total.margen)} nota={ant.total.margen === null ? "" : `Período anterior: ${pct(ant.total.margen)}`} />
          <Tarjeta label="Productos vendidos (unidades)" valor={act.lineas[0].unidades.toLocaleString("es-CO")} delta={X.variacion(act.lineas[0].unidades, ant.lineas[0].unidades)} />
          <Tarjeta label="Televisores instalados" valor={act.lineas[1].unidades.toLocaleString("es-CO")} delta={X.variacion(act.lineas[1].unidades, ant.lineas[1].unidades)} />
          <Tarjeta label="Descuentos por auditoría" valor={fmtCOP(act.lineas[2].venta)} nota={`${act.lineas[2].unidades} descuento(s)`} delta={X.variacion(act.lineas[2].venta, ant.lineas[2].venta)} />
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>De dónde sale la venta y la ganancia</div>
          <TablaOrdenable className="amg-table amg-tab-lineas" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Fuente</th><th style={th}>Unidades</th><th style={th}>Venta</th><th style={th}>Ganancia Biver</th><th style={th}>Margen</th><th style={th}>% de la ganancia</th><th>Ganancia vs período anterior</th></tr></thead>
            <tbody>
              {act.lineas.map((l, i) => (
                <tr key={l.key}>
                  <td><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: COLOR[l.key], marginRight: 8 }} />{l.nombre}</td>
                  <td className="amg-mono" style={th}>{l.unidades.toLocaleString("es-CO")}</td><td className="amg-mono" style={th}>{fmtCOP(l.venta)}</td><td className="amg-mono" style={th}>{fmtCOP(l.ganancia)}</td>
                  <td className="amg-mono" style={th}>{l.venta > 0 ? pct(l.ganancia / l.venta) : "-"}</td><td className="amg-mono" style={th}>{act.total.ganancia > 0 ? pct(l.ganancia / act.total.ganancia) : "-"}</td>
                  <td style={{ fontSize: 12 }}><Delta v={X.variacion(l.ganancia, ant.lineas[i].ganancia)} sufijo="" /></td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700 }}><td>TOTAL</td><td></td><td className="amg-mono" style={th}>{fmtCOP(act.total.venta)}</td><td className="amg-mono" style={th}>{fmtCOP(act.total.ganancia)}</td><td className="amg-mono" style={th}>{pct(act.total.margen)}</td><td className="amg-mono" style={th}>100%</td><td style={{ fontSize: 12 }}><Delta v={X.variacion(act.total.ganancia, ant.total.ganancia)} sufijo="" /></td></tr>
            </tbody>
          </TablaOrdenable>
          <div style={{ padding: "0 14px 12px", fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.6 }}>
            <b>Productos:</b> ganancia = venta − unidades × costo de producción (el costo incluye la comisión del técnico). <b>TV:</b> venta = lo cobrado al cliente; ganancia = lo que se envía a Biver. <b>Descuentos:</b> el valor completo es venta y ganancia (no tienen costo).
          </div>
        </div>

        <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Tendencia {serie.length > 0 && (serie[0].clave.length === 7 ? "(por mes)" : "(por día)")}</div>
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={serie.map((p) => ({ ...p, etiqueta: etiqueta(p.clave) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: "#6B5D4D", fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : `${Math.round(v / 1000)} mil`)} />
              <Tooltip formatter={(v) => fmtCOP(v)} /><Legend />
              <Bar isAnimationActive={false} dataKey="gananciaProductos" stackId="g" name="Ganancia productos" fill={COLOR.productos} />
              <Bar isAnimationActive={false} dataKey="gananciaTv" stackId="g" name="Ganancia TV (enviado a Biver)" fill={COLOR.tv} />
              <Bar isAnimationActive={false} dataKey="descuentos" stackId="g" name="Descuentos por auditoría" fill={COLOR.descuentos} />
              <Line isAnimationActive={false} type="linear" dataKey="venta" name="Venta total" stroke={COLOR.venta} strokeWidth={2.2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <b>Productos vendidos</b>
            <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Costo de producción por unidad: incluye producto, envase, etiqueta, transporte, administración y la comisión del técnico.</span>
            {esAdmin && editCostos && <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
              Costo por defecto <input type="number" min="0" className="amg-input amg-costo-defecto" style={{ width: 100 }} value={editCostos.porDefecto === null ? "" : editCostos.porDefecto} placeholder={String(X.COSTO_DEFECTO)} onChange={(e) => setEditCostos({ ...editCostos, porDefecto: e.target.value })} />
              <button type="button" className="amg-btn primary amg-guardar-costos" disabled={!costoCambiado || guardando} onClick={guardar}><Save size={13} /> {guardando ? "Guardando..." : "Guardar costos"}</button>
            </span>}
          </div>
          <TablaOrdenable className="amg-table amg-tab-productos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Producto</th><th style={th}>Unidades</th><th style={th}>Venta</th><th style={th}>Precio promedio</th><th style={th}>Costo por unidad</th><th style={th}>Costo total</th><th style={th}>Comisión técnicos</th><th style={th}>Ganancia</th><th style={th}>Margen</th><th>Unidades vs anterior</th></tr></thead>
            <tbody>
              {act.productos.map((p) => (
                <tr key={p.productId}>
                  <td>{p.nombre}</td><td className="amg-mono" style={th}>{p.unidades.toLocaleString("es-CO")}</td><td className="amg-mono" style={th}>{fmtCOP(p.venta)}</td>
                  <td className="amg-mono" style={th}>{p.unidades > 0 ? fmtCOP(p.venta / p.unidades) : "-"}</td>
                  <td className="amg-mono" style={th}>{esAdmin && editCostos
                    ? <input type="number" min="0" className="amg-input amg-costo-input" data-producto={p.productId} style={{ width: 90, textAlign: "right" }} value={editCostos.productos[p.productId] ?? ""} placeholder={String(X.costoDe(editCostos, null))} onChange={(e) => setCostoProducto(p.productId, e.target.value)} />
                    : fmtCOP(p.costoUnidad)}</td>
                  <td className="amg-mono" style={th}>{fmtCOP(p.costo)}</td><td className="amg-mono" style={th}>{fmtCOP(p.comision)}</td>
                  <td className="amg-mono" style={{ ...th, color: p.ganancia < 0 ? "var(--red)" : "inherit" }}>{fmtCOP(p.ganancia)}</td><td className="amg-mono" style={th}>{p.venta > 0 ? pct(p.ganancia / p.venta) : "-"}</td>
                  <td style={{ fontSize: 12 }}><Delta v={X.variacion(p.unidades, (productosAnt.get(p.productId) || {}).unidades)} sufijo="" /></td>
                </tr>
              ))}
              {act.productos.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay ventas de productos en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Por técnico</div>
          <TablaOrdenable className="amg-table amg-tab-tecnicos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Técnico</th><th style={th}>Productos (uds)</th><th style={th}>Venta productos</th><th style={th}>TV instalados</th><th style={th}>Enviado a Biver (TV)</th><th style={th}>Descuentos</th><th style={th}>Venta total</th><th style={th}>Ganancia Biver</th></tr></thead>
            <tbody>
              {tecnicos.map((t) => (
                <tr key={t.clave}><td>{t.nombre}</td><td className="amg-mono" style={th}>{t.unidades || "-"}</td><td className="amg-mono" style={th}>{t.ventaProductos ? fmtCOP(t.ventaProductos) : "-"}</td><td className="amg-mono" style={th}>{t.tvs || "-"}</td>
                  <td className="amg-mono" style={th}>{t.gananciaTv ? fmtCOP(t.gananciaTv) : "-"}</td><td className="amg-mono" style={th}>{t.descuentos ? fmtCOP(t.descuentos) : "-"}</td><td className="amg-mono" style={th}>{fmtCOP(t.venta)}</td><td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{fmtCOP(t.ganancia)}</td></tr>
              ))}
              {tecnicos.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin movimientos en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
        </div>

        <div className="amg-card amg-tab-proyeccion" style={{ padding: 14 }}>
          <div style={{ fontWeight: 600 }}>Proyección comercial · Full Fresh 1 L</div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", margin: "2px 0 10px", lineHeight: 1.6 }}>
            Con precio de {fmtCOP(precioFF)} y costo de {fmtCOP(costoFF)} por unidad: ganancia de {fmtCOP(precioFF - costoFF)} por litro ({pct((precioFF - costoFF) / precioFF)}).
            {ff ? "" : " Todavía no hay ventas de Full Fresh en el período: se usa el precio de la proyección."} En la presentación comercial: $13.000 de venta y $6.364 de costo (ganancia $6.636, 51%).
          </div>
          <TablaOrdenable className="amg-table" style={{ fontSize: 12.5, marginBottom: 10 }}>
            <thead><tr><th>Escenario</th><th style={th}>Facturación</th><th style={th}>Ganancia Biver</th><th>Avance con las ventas del período ({unidadesFF.toLocaleString("es-CO")} uds de Full Fresh)</th></tr></thead>
            <tbody>
              {proy.map((e) => (
                <tr key={e.unidades} style={e.clave ? { fontWeight: 700 } : undefined}>
                  <td>{e.unidades.toLocaleString("es-CO")} unidades{e.clave ? " ★ escenario clave" : ""}</td><td className="amg-mono" style={th}>{fmtCOP(e.venta)}</td><td className="amg-mono" style={th}>{fmtCOP(e.ganancia)}</td>
                  <td style={{ minWidth: 220 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ flex: 1, height: 8, background: "var(--panel-2)", borderRadius: 4 }}><div style={{ width: `${Math.min(100, (unidadesFF / e.unidades) * 100)}%`, height: "100%", background: e.alcanzado ? "var(--green)" : "var(--accent)", borderRadius: 4 }} /></div>
                      <span className="amg-mono" style={{ fontSize: 11.5, whiteSpace: "nowrap" }}>{e.alcanzado ? "Alcanzado" : `${pct(unidadesFF / e.unidades, 0)} · faltan ${(e.unidades - unidadesFF).toLocaleString("es-CO")}`}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TablaOrdenable>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Valores estimados: los costos reales se validan durante el piloto. Ajusta el costo por unidad en la tabla de productos.</div>
        </div>
      </>)}
    </div>
  );
}
