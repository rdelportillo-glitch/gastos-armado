import { useState, useEffect, useMemo } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { AlertTriangle, Download } from "lucide-react";
import ExportMenu from "./ExportMenu";
import { cargarVentas, fmtCOP, plano } from "./lib/ventas";
import { cargarTodasAuditoriasTv } from "./lib/tv/tvData";
import { cargarOfertasRealizadas, cargarCostos, cargarOfertasDeAuditorias, cargarLeadsEfectivos } from "./lib/tablero/datosTablero";
import { estadoOrden, esDeOrden } from "./lib/programacion/progData";
import * as X from "./lib/tablero/tableroVentas";
import { serviciosParticulares } from "./lib/tablero/particulares";
import { festivosColombia } from "./lib/monitoreos/cronogramaData";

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
const COLOR = { productos: "#D98D34", tv: "#4C7EC9", descuentos: "#3F9D6E", particulares: "#8E5BB5", venta: "#6B4A2B" };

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

export default function TableroVentas({ db, ui }) {
  const [f, setF] = useState(() => { const h = hoyLocal(); return { desde: X.mesVigente(h).desde, hasta: h, incluir: X.INCLUIR_VALIDADOS }; }); // por defecto, solo los descuentos que aplicaron
  const [datos, setDatos] = useState({ ventas: [], ofertas: [] });
  const [auditorias, setAuditorias] = useState([]);
  const [costos, setCostos] = useState({ porDefecto: "", productos: {}, comisionAparte: {}, particularesPct: 60 });
  const [leadsEf, setLeadsEf] = useState({ leads: [], ordenes: [] }); // servicios particulares de Leads y cotizaciones // Maestros → Ganancia de ventas
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const rangoOk = !!f.desde && !!f.hasta && f.desde <= f.hasta;
  const previo = rangoOk ? X.periodoComparable(f.desde, f.hasta) : null;

  // Descuentos por auditoría y costos: una sola vez.
  useEffect(() => {
    let vivo = true;
    cargarTodasAuditoriasTv().then(async (l) => { const ofertas = await cargarOfertasDeAuditorias(l); if (vivo) setAuditorias(X.conValorServicio(l, ofertas)); }).catch((e) => { if (vivo) setError(`No se pudieron leer los descuentos por auditoría: ${e.message}`); });
    cargarCostos().then((c) => { if (vivo) setCostos(c); }).catch(() => {});
    cargarLeadsEfectivos().then((r) => { if (vivo) setLeadsEf(r); }).catch((e) => { if (vivo) setError(`No se pudieron leer los servicios particulares: ${e.message}`); }); // sin configuración guardada: valen los valores por defecto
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

  // Servicios particulares: efectivos, programados (orden no cancelada) y pagados del todo.
  const particulares = useMemo(() => serviciosParticulares({ ...leadsEf,
    vigente: (o) => estadoOrden(o, db.services).texto !== "Cancelada",
    tecnicoDe: (o) => ((db.services || []).find((s) => esDeOrden(s, o) && s.technicianId && !(s.asig && s.asig.cancelada)) || {}).technicianId }), [leadsEf, db.services]);
  const base = { ventas: datos.ventas, ofertas: datos.ofertas, auditorias, particulares, costos, incluir: f.incluir };
  const act = useMemo(() => (rangoOk ? X.tablero({ ...base, desde: f.desde, hasta: f.hasta }) : null), [datos, auditorias, particulares, costos, f]);
  const ant = useMemo(() => (rangoOk ? X.tablero({ ...base, desde: previo.desde, hasta: previo.hasta }) : null), [datos, auditorias, particulares, costos, f]);
  const serie = useMemo(() => (rangoOk ? X.serieTiempo({ ...base, desde: f.desde, hasta: f.hasta }) : []), [datos, auditorias, particulares, costos, f]);
  const nombreTec = useMemo(() => Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name])), [db.technicians]);
  const tecnicos = useMemo(() => (rangoOk ? X.porTecnico({ ...base, desde: f.desde, hasta: f.hasta, nombreDe: (id) => nombreTec[id] || "Sin técnico" }) : []), [datos, auditorias, particulares, costos, f, nombreTec]);
  // Por departamento: el del servicio; una venta sin servicio registrado cuenta en el departamento del técnico.
  const departamentos = useMemo(() => {
    if (!rangoOk) return { filas: [], antes: new Map() };
    const deServicio = new Map((db.services || []).filter((s) => s.servicioExterno && s.departamentoExterno).map((s) => [String(s.servicioExterno), s.departamentoExterno]));
    const deTecnico = Object.fromEntries((db.technicians || []).map((t) => [t.id, t.department || ""]));
    const datosDe = (desde, hasta) => X.porDepartamento({ ...base, desde, hasta, deptoDeVenta: (v) => (v.servicio && deServicio.get(String(v.servicio).trim())) || deTecnico[v.technicianId] || "", deptoDeTecnico: (id) => deTecnico[id] || "" });
    return { filas: datosDe(f.desde, f.hasta), antes: new Map(datosDe(previo.desde, previo.hasta).map((d) => [d.clave, d])) };
  }, [datos, auditorias, particulares, costos, f, db.services, db.technicians]);
  const sumaDeptos = (k) => departamentos.filas.reduce((s, d) => s + d[k], 0);
  const productosAnt = useMemo(() => new Map(((ant && ant.productos) || []).map((p) => [p.productId, p])), [ant]);

  // Proyección del Full Fresh diluido con el precio y el costo reales (o los de la presentación si todavía no hay ventas).
  const ff = act && act.productos.find((p) => /FULL ?FRESH/.test(plano(p.nombre)) && !X.esPuro(p.nombre));
  const precioFF = ff && ff.unidades > 0 ? ff.venta / ff.unidades : X.PRECIO_FULLFRESH;
  const costoFF = ff && ff.unidades > 0 ? (ff.costo + ff.comisionRestada) / ff.unidades : X.costoDe(costos, null);
  const proy = X.proyeccion({ precio: precioFF, costo: costoFF, unidadesReales: ff ? ff.unidades : 0 });
  const unidadesFF = ff ? ff.unidades : 0;

  const presets = () => { const h = hoyLocal(); return [["Este mes", { desde: X.mesVigente(h).desde, hasta: h }], ["Mes anterior", X.mesAnterior(h)], ["Últimos 30 días", { desde: X.sumarDias(h, -29), hasta: h }], ["Este año", { desde: X.anioVigente(h).desde, hasta: h }]]; };
  // Lo que todavía no se ha validado con el técnico: se informa aparte cuando no se está sumando.
  const porValidar = useMemo(() => {
    if (!rangoOk || f.incluir !== X.INCLUIR_VALIDADOS) return { n: 0, valor: 0 };
    const todos = X.resumenDescuentos(auditorias, { desde: f.desde, hasta: f.hasta, incluir: X.INCLUIR_TODOS });
    const aplican = X.resumenDescuentos(auditorias, { desde: f.desde, hasta: f.hasta, incluir: X.INCLUIR_VALIDADOS });
    return { n: todos.n - aplican.n, valor: todos.ganancia - aplican.ganancia };
  }, [auditorias, f]);
  // Promedios por día hábil, del período y del que se compara.
  const habiles = useMemo(() => {
    if (!rangoOk) return null;
    const deRango = (desde, hasta) => {
      const festivos = new Set();
      for (let y = Number(desde.slice(0, 4)); y <= Number(hasta.slice(0, 4)); y++) festivosColombia(y).forEach((d) => festivos.add(d));
      return X.diasHabilesDe(desde, hasta, { festivos, hoy: hoyLocal() });
    };
    return { act: deRango(f.desde, f.hasta), ant: deRango(previo.desde, previo.hasta) };
  }, [f.desde, f.hasta]);
  const porDia = act && habiles ? {
    venta: X.promedioPorDia(act.total.venta, habiles.act), ganancia: X.promedioPorDia(act.total.ganancia, habiles.act),
    ventaAnt: X.promedioPorDia(ant.total.venta, habiles.ant), gananciaAnt: X.promedioPorDia(ant.total.ganancia, habiles.ant),
  } : null;
  const periodo = rangoOk ? `${ui.fmtDate(f.desde)} al ${ui.fmtDate(f.hasta)}` : "";
  const archivo = `tablero_ventas_${f.desde}_${f.hasta}`;
  const exportarExcel = async () => {
    const XL = await import("xlsx");
    const libro = XL.utils.book_new();
    const add = (nombre, filas, anchos) => { const h = XL.utils.aoa_to_sheet(filas); if (anchos) h["!cols"] = anchos.map((wch) => ({ wch })); XL.utils.book_append_sheet(libro, h, nombre); };
    add("Resumen", [["Período", periodo], ["Descuentos por auditoría", f.incluir === X.INCLUIR_TODOS ? "Validados y por validar" : "Solo los que aplicaron"],
      ["Días hábiles (lunes a sábado, sin festivos, hasta hoy)", habiles.act], ["Venta promedio por día hábil", porDia.venta ?? ""], ["Ganancia Biver promedio por día hábil", porDia.ganancia ?? ""], [],
      ["Fuente", "Unidades", "Venta", "Ganancia Biver", "Margen"],
      ...act.lineas.map((l) => [l.nombre, l.unidades, l.venta, l.ganancia, l.venta > 0 ? l.ganancia / l.venta : ""]), ["TOTAL", "", act.total.venta, act.total.ganancia, act.total.margen ?? ""]], [40, 12, 16, 16, 10]);
    add("Por producto", [["Producto", "Unidades", "Venta", "Costo por unidad", "Costo total", "Comisión técnicos", "Comisión restada aparte", "Ganancia", "Margen"],
      ...act.productos.map((p) => [p.nombre, p.unidades, p.venta, p.costoUnidad, p.costo, p.comision, p.comisionRestada, p.ganancia, p.venta > 0 ? p.ganancia / p.venta : ""])], [36, 10, 14, 14, 14, 18, 22, 14, 10]);
    add("Por departamento", [["Departamento", "Productos vendidos (uds)", "Venta productos", "Ganancia productos", "Televisores instalados", "Cobrado TV", "Enviado a Biver TV", "Venta auditorías", "Descuentos", "Servicios particulares", "Venta particulares", "Ganancia particulares", "Venta total", "Ganancia Biver"],
      ...departamentos.filas.map((t) => [t.nombre, t.unidades, t.ventaProductos, t.gananciaProductos, t.tvs, t.ventaTv, t.gananciaTv, t.ventaDescuentos, t.descuentos, t.particulares, t.ventaParticulares, t.gananciaParticulares, t.venta, t.ganancia])], [30, 14, 16, 16, 14, 14, 16, 16, 14, 14, 16, 16, 16, 16]);
    add("Por técnico", [["Técnico", "Productos vendidos (uds)", "Venta productos", "Ganancia productos", "Televisores instalados", "Cobrado TV", "Enviado a Biver TV", "Venta auditorías", "Descuentos", "Servicios particulares", "Venta particulares", "Ganancia particulares", "Venta total", "Ganancia Biver"],
      ...tecnicos.map((t) => [t.nombre, t.unidades, t.ventaProductos, t.gananciaProductos, t.tvs, t.ventaTv, t.gananciaTv, t.ventaDescuentos, t.descuentos, t.particulares, t.ventaParticulares, t.gananciaParticulares, t.venta, t.ganancia])], [30, 14, 16, 16, 14, 14, 16, 16, 14, 14, 16, 16, 16, 16]);
    add("Tendencia", [["Período", "Unidades de producto", "Venta productos", "Ganancia productos", "Cobrado TV", "Enviado a Biver TV", "Venta auditorías", "Descuentos", "Venta particulares", "Ganancia particulares", "Venta total", "Ganancia Biver"],
      ...serie.map((p) => [p.clave, p.unidades, p.ventaProductos, p.gananciaProductos, p.ventaTv, p.gananciaTv, p.ventaDescuentos, p.descuentos, p.ventaParticulares, p.gananciaParticulares, p.venta, p.ganancia])], [12, 14, 16, 16, 14, 16, 16, 14, 16, 16, 16, 16]);
    XL.writeFile(libro, `${archivo}.xlsx`);
  };

  const th = { textAlign: "right" };
  return (
    <div className="amg-tablero">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Desde <input type="date" className="amg-input amg-tab-desde" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input amg-tab-hasta" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        {presets().map(([n, r]) => <button key={n} type="button" className="amg-btn ghost amg-tab-preset" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setF({ ...f, ...r })}>{n}</button>)}
        <select className="amg-select amg-tab-incluir" style={{ width: 300 }} value={f.incluir} onChange={(e) => setF({ ...f, incluir: e.target.value })} title="Los descuentos que el técnico no aceptó («No aplica») nunca se cuentan">
          <option value={X.INCLUIR_VALIDADOS}>Descuentos: solo los que aplicaron</option><option value={X.INCLUIR_TODOS}>Descuentos: incluir también por validar</option>
        </select>
        <span style={{ marginLeft: "auto" }}><ExportMenu disabled={!act} items={[{ label: "Excel (resumen, producto, departamento, técnico y tendencia)", onClick: exportarExcel }]} /></span>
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
          <Tarjeta label="Descuentos por auditoría" valor={fmtCOP(act.lineas[2].ganancia)} nota={`${act.lineas[2].unidades} descuento(s) · venta ${fmtCOP(act.lineas[2].venta)}${porValidar.n > 0 ? ` · ${fmtCOP(porValidar.valor)} por validar, no suman` : ""}`} delta={X.variacion(act.lineas[2].ganancia, ant.lineas[2].ganancia)} />
          <Tarjeta label="Servicios particulares" valor={fmtCOP(act.lineas[3].ganancia)} nota={`${act.lineas[3].unidades} servicio(s) · venta ${fmtCOP(act.lineas[3].venta)} · ${X.porcentajeParticulares(costos)}% de ganancia`} delta={X.variacion(act.lineas[3].ganancia, ant.lineas[3].ganancia)} />
          <Tarjeta label="Días hábiles" valor={habiles.act.toLocaleString("es-CO")} nota={`Lunes a sábado, sin festivos, hasta hoy · período anterior: ${habiles.ant}`} />
          <Tarjeta label="Venta promedio por día hábil" valor={porDia.venta === null ? "-" : fmtCOP(porDia.venta)} delta={X.variacion(porDia.venta, porDia.ventaAnt)} accent />
          <Tarjeta label="Ganancia Biver promedio por día hábil" valor={porDia.ganancia === null ? "-" : fmtCOP(porDia.ganancia)} delta={X.variacion(porDia.ganancia, porDia.gananciaAnt)} accent />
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
            <b>Productos:</b> ganancia = venta − unidades × costo, y menos la comisión del técnico en los productos que la restan aparte (se configura en Maestros → Ganancia de ventas). <b>TV:</b> venta = lo cobrado al cliente; ganancia = lo que se envía a Biver. <b>Servicios particulares:</b> leads efectivos, con su servicio programado (orden no cancelada) y pagado del todo, en la fecha del servicio; venta = lo cobrado por el servicio (sin la instalación de TV ni los insumos, que ya suman en sus fuentes) y ganancia = {X.porcentajeParticulares(costos)}% (Maestros → Ganancia de ventas). <b>Descuentos:</b> venta = valor del servicio auditado; ganancia = lo descontado al técnico. Cuentan los que aplicaron (validados con el técnico); el valor completo es venta y ganancia (no tienen costo).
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
              <Bar isAnimationActive={false} dataKey="gananciaParticulares" stackId="g" name="Servicios particulares" fill={COLOR.particulares} />
              <Line isAnimationActive={false} type="linear" dataKey="venta" name="Venta total" stroke={COLOR.venta} strokeWidth={2.2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <b>Productos vendidos</b>
            <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>El costo por unidad y el tratamiento de la comisión se configuran en Maestros → Ganancia de ventas.</span>
          </div>
          <TablaOrdenable className="amg-table amg-tab-productos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Producto</th><th style={th}>Unidades</th><th style={th}>Venta</th><th style={th}>Precio promedio</th><th style={th}>Costo por unidad</th><th style={th}>Costo total</th><th style={th}>Comisión técnicos</th><th style={th}>Ganancia</th><th style={th}>Margen</th><th>Unidades vs anterior</th></tr></thead>
            <tbody>
              {act.productos.map((p) => (
                <tr key={p.productId}>
                  <td>{p.nombre}</td><td className="amg-mono" style={th}>{p.unidades.toLocaleString("es-CO")}</td><td className="amg-mono" style={th}>{fmtCOP(p.venta)}</td>
                  <td className="amg-mono" style={th}>{p.unidades > 0 ? fmtCOP(p.venta / p.unidades) : "-"}</td>
                  <td className="amg-mono" style={th}>{fmtCOP(p.costoUnidad)}</td>
                  <td className="amg-mono" style={th}>{fmtCOP(p.costo)}</td><td className="amg-mono" style={th}>{fmtCOP(p.comision)}{p.comisionAparte && <div className="amg-comision-aparte" style={{ fontSize: 10.5, color: "var(--text-faint)", fontFamily: "inherit" }}>se resta aparte</div>}</td>
                  <td className="amg-mono" style={{ ...th, color: p.ganancia < 0 ? "var(--red)" : "inherit" }}>{fmtCOP(p.ganancia)}</td><td className="amg-mono" style={th}>{p.venta > 0 ? pct(p.ganancia / p.venta) : "-"}</td>
                  <td style={{ fontSize: 12 }}><Delta v={X.variacion(p.unidades, (productosAnt.get(p.productId) || {}).unidades)} sufijo="" /></td>
                </tr>
              ))}
              {act.productos.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay ventas de productos en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Por departamento</div>
          <TablaOrdenable className="amg-table amg-tab-departamentos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Departamento</th><th style={th}>Productos (uds)</th><th style={th}>Ganancia productos</th><th style={th}>TV instalados</th><th style={th}>Enviado a Biver (TV)</th><th style={th}>Descuentos</th><th style={th}>Particulares</th><th style={th}>Venta total</th><th style={th}>Ganancia Biver</th><th style={th}>% de la ganancia</th><th>Ganancia vs período anterior</th></tr></thead>
            <tbody>
              {departamentos.filas.map((t) => (
                <tr key={t.clave}><td>{t.nombre}</td><td className="amg-mono" style={th}>{t.unidades || "-"}</td><td className="amg-mono" style={th}>{t.unidades || t.gananciaProductos ? fmtCOP(t.gananciaProductos) : "-"}</td><td className="amg-mono" style={th}>{t.tvs || "-"}</td>
                  <td className="amg-mono" style={th}>{t.gananciaTv ? fmtCOP(t.gananciaTv) : "-"}</td><td className="amg-mono" style={th}>{t.descuentos ? fmtCOP(t.descuentos) : "-"}</td><td className="amg-mono" style={th}>{t.particulares ? `${t.particulares} · ${fmtCOP(t.gananciaParticulares)}` : "-"}</td><td className="amg-mono" style={th}>{fmtCOP(t.venta)}</td><td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{fmtCOP(t.ganancia)}</td>
                  <td className="amg-mono" style={th}>{act.total.ganancia > 0 ? pct(t.ganancia / act.total.ganancia) : "-"}</td><td style={{ fontSize: 12 }}><Delta v={X.variacion(t.ganancia, (departamentos.antes.get(t.clave) || {}).ganancia)} sufijo="" /></td></tr>
              ))}
              {departamentos.filas.length > 0 && <tr style={{ fontWeight: 700 }}><td>TOTAL</td><td className="amg-mono" style={th}>{sumaDeptos("unidades") || "-"}</td><td className="amg-mono" style={th}>{fmtCOP(sumaDeptos("gananciaProductos"))}</td><td className="amg-mono" style={th}>{sumaDeptos("tvs") || "-"}</td><td className="amg-mono" style={th}>{fmtCOP(sumaDeptos("gananciaTv"))}</td><td className="amg-mono" style={th}>{fmtCOP(sumaDeptos("descuentos"))}</td><td className="amg-mono" style={th}>{sumaDeptos("particulares") ? `${sumaDeptos("particulares")} · ${fmtCOP(sumaDeptos("gananciaParticulares"))}` : "-"}</td><td className="amg-mono" style={th}>{fmtCOP(sumaDeptos("venta"))}</td><td className="amg-mono" style={th}>{fmtCOP(sumaDeptos("ganancia"))}</td><td className="amg-mono" style={th}>100%</td><td style={{ fontSize: 12 }}><Delta v={X.variacion(act.total.ganancia, ant.total.ganancia)} sufijo="" /></td></tr>}
              {departamentos.filas.length === 0 && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin movimientos en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
          <div style={{ padding: "0 14px 12px", fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.6 }}>Cada venta, instalación o descuento cuenta en el departamento del servicio. Las ventas sin número de servicio (y los descuentos sin instalación registrada) cuentan en el departamento del técnico.</div>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Por técnico</div>
          <TablaOrdenable className="amg-table amg-tab-tecnicos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Técnico</th><th style={th}>Productos (uds)</th><th style={th}>Ganancia productos</th><th style={th}>TV instalados</th><th style={th}>Enviado a Biver (TV)</th><th style={th}>Descuentos</th><th style={th}>Particulares</th><th style={th}>Venta total</th><th style={th}>Ganancia Biver</th></tr></thead>
            <tbody>
              {tecnicos.map((t) => (
                <tr key={t.clave}><td>{t.nombre}</td><td className="amg-mono" style={th}>{t.unidades || "-"}</td><td className="amg-mono" style={th}>{t.unidades || t.gananciaProductos ? fmtCOP(t.gananciaProductos) : "-"}</td><td className="amg-mono" style={th}>{t.tvs || "-"}</td>
                  <td className="amg-mono" style={th}>{t.gananciaTv ? fmtCOP(t.gananciaTv) : "-"}</td><td className="amg-mono" style={th}>{t.descuentos ? fmtCOP(t.descuentos) : "-"}</td><td className="amg-mono" style={th}>{t.particulares ? `${t.particulares} · ${fmtCOP(t.gananciaParticulares)}` : "-"}</td><td className="amg-mono" style={th}>{fmtCOP(t.venta)}</td><td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{fmtCOP(t.ganancia)}</td></tr>
              ))}
              {tecnicos.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin movimientos en este período.</td></tr>}
            </tbody>
          </TablaOrdenable>
        </div>

        <div className="amg-card amg-tab-proyeccion" style={{ padding: 14 }}>
          <div style={{ fontWeight: 600 }}>Proyección comercial · Full Fresh 1 L diluido</div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", margin: "2px 0 10px", lineHeight: 1.6 }}>
            Con precio de {fmtCOP(precioFF)} y costo de {fmtCOP(costoFF)} por unidad: ganancia de {fmtCOP(precioFF - costoFF)} por litro ({pct((precioFF - costoFF) / precioFF)}).
            {ff ? "" : " Todavía no hay ventas de Full Fresh diluido en el período: se usa el precio de la proyección."} En la presentación comercial: $13.000 de venta y $6.364 de costo (ganancia $6.636, 51%).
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
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Valores estimados: los costos reales se validan durante el piloto. El costo por unidad se ajusta en Maestros → Ganancia de ventas.</div>
        </div>
      </>)}
    </div>
  );
}
