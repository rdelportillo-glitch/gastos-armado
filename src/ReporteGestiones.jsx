import { useState, useEffect, useMemo } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { AlertTriangle } from "lucide-react";
import ExportMenu from "./ExportMenu";
import { periodoAnterior, mesAnterior, sumarDias, variacion } from "./lib/tablero/tableroVentas";
import { cargarGestiones, cargarObjetivo } from "./lib/gestiones/datosGestiones";
import * as R from "./lib/gestiones/reporteGestiones";
import * as O from "./lib/gestiones/objetivo";
import { AvanceDelDia, ObjetivoPorDia } from "./ObjetivoGestiones";
import * as H from "./lib/gestiones/horas";
import { reporteGestionesPdf } from "./lib/gestiones/reporteGestionesPdf";
import { downloadBlob } from "./lib/asignacion/outputs";

/* ============================================================================
   LLAMADAS Y GESTIONES (Reportes → Operación del día)
   Cuántas llamadas se hicieron por día, por proceso y por usuario: Instalación de TV (tv_calls), Monitoreos → Auditorías por causal (cancel_audits)
   y Auditoría a la gestión de TV (tv_auditoria_llamadas, sql/105; de antes del historial solo se conserva la última llamada de cada servicio).
============================================================================ */

const num = (v) => (v || 0).toLocaleString("es-CO", { maximumFractionDigits: 1 });
const pct = (v) => (v === null || v === undefined ? "-" : `${Math.round(v * 100)}%`);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiqueta = (clave) => (clave.length === 7 ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(2, 4)}` : `${clave.slice(8, 10)}/${clave.slice(5, 7)}`);
const TINTA = "#6B5D4D";

function Delta({ v }) {
  if (v === null || v === undefined) return <span style={{ color: "var(--text-faint)" }}>sin período anterior</span>;
  return <span style={{ color: v >= 0 ? "var(--green)" : "var(--red)", fontWeight: 600 }}>{v >= 0 ? "▲" : "▼"} {Math.round(Math.abs(v) * 100)}%</span>;
}
function Tarjeta({ label, valor, nota, accent }) {
  return (
    <div className="amg-card amg-ges-kpi" style={{ padding: "14px 16px" }}>
      <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 6 }}>{label}</div>
      <div className="amg-kpi-value" style={{ color: accent ? "var(--accent)" : "var(--text)" }}>{valor}</div>
      {nota && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>{nota}</div>}
    </div>
  );
}
const Punto = ({ color }) => <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: color, marginRight: 8 }} />;

export default function ReporteGestiones({ db, ui }) {
  const hoy = R.hoyColombia();
  const [f, setF] = useState(() => ({ desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, proceso: "", usuario: "" }));
  const [crudo, setCrudo] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [horasGuardadas, setHorasGuardadas] = useState(null);
  const [errorHoras, setErrorHoras] = useState("");
  const [pdf, setPdf] = useState({ busy: "", error: "" });
  useEffect(() => {
    let vivo = true;
    H.cargarHoras()
      .then((h) => { if (vivo) setHorasGuardadas(h); })
      .catch((e) => { if (vivo) setErrorHoras(`No se pudieron leer las horas laboradas, así que no se muestra el TMO: ${e.message}`); });
    return () => { vivo = false; };
  }, []);
  const rangoOk = !!f.desde && !!f.hasta && f.desde <= f.hasta;
  const previo = rangoOk ? periodoAnterior(f.desde, f.hasta) : null;

  useEffect(() => {
    if (!rangoOk) return undefined;
    let vivo = true;
    setCargando(true);
    cargarGestiones({ desde: previo.desde, hasta: f.hasta })
      .then((d) => { if (vivo) { setCrudo(d); setError(""); setCargando(false); } })
      .catch((e) => { if (vivo) { setCrudo(null); setError(`No se pudieron leer las gestiones: ${e.message}`); setCargando(false); } });
    return () => { vivo = false; };
  }, [f.desde, f.hasta]);

  // Objetivo (de cuántos clientes había que llamar): se lee aparte para que, si falla, el resto del reporte siga saliendo. Se refresca solo por el avance de hoy.
  const [objetivo, setObjetivo] = useState({ datos: null, error: "", cargando: true, hora: "" });
  const [vueltaObjetivo, setVueltaObjetivo] = useState(0);
  const desdeObjetivo = f.desde && f.desde < hoy ? f.desde : hoy;
  useEffect(() => {
    let vivo = true;
    setObjetivo((x) => ({ ...x, cargando: true }));
    cargarObjetivo({ desde: desdeObjetivo, hoy, causales: db.causales })
      .then((datos) => { if (vivo) setObjetivo({ datos, error: "", cargando: false, hora: new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Bogota" }) }); })
      .catch((e) => { if (vivo) setObjetivo({ datos: null, error: `No se pudo calcular el objetivo de llamadas: ${e.message}`, cargando: false, hora: "" }); });
    return () => { vivo = false; };
  }, [desdeObjetivo, hoy, vueltaObjetivo, db.causales]);
  useEffect(() => { const t = setInterval(() => setVueltaObjetivo((n) => n + 1), 180000); return () => clearInterval(t); }, []);
  const armado = useMemo(() => (objetivo.datos ? O.armar({ ...objetivo.datos, services: db.services, technicians: db.technicians, causales: db.causales }) : null), [objetivo.datos, db.services, db.technicians, db.causales]);
  // El avance es de un día: el que esté filtrado o, si el filtro es un período, hoy.
  const diaAvance = f.desde && f.desde === f.hasta && f.desde <= hoy ? f.desde : hoy;
  const filaAvance = useMemo(() => (armado ? O.porDia(armado, diaAvance, diaAvance, hoy, f.proceso)[0] || null : null), [armado, diaAvance, hoy, f.proceso]);
  const objetivoDias = useMemo(() => (armado && rangoOk ? O.porDia(armado, f.desde, f.hasta, hoy, f.proceso) : []), [armado, rangoOk, f.desde, f.hasta, hoy, f.proceso]);
  const grupos = O.GRUPOS.filter((g) => !f.proceso || g.procesos.includes(f.proceso));

  const nombres = useMemo(() => Object.fromEntries((db.users || []).map((u) => [u.id, u.name])), [db.users]);
  const todas = useMemo(() => (crudo ? R.unificar({ ...crudo, nombres }) : []), [crudo, nombres]);
  // Minutos laborados por día de cada persona (Maestros → Llamadas y gestiones), por nombre, que es como se agrupan las gestiones.
  const minutosDia = useMemo(() => {
    if (!horasGuardadas) return {};
    const porId = H.minutosPorUsuario(db.users, horasGuardadas);
    return Object.fromEntries((db.users || []).filter((u) => porId[u.id]).map((u) => [u.name, porId[u.id]]));
  }, [db.users, horasGuardadas]);
  const enPeriodo = useMemo(() => (rangoOk ? R.filtrar(todas, { desde: f.desde, hasta: f.hasta }) : []), [todas, f.desde, f.hasta]);
  const lista = useMemo(() => (rangoOk ? R.filtrar(todas, f) : []), [todas, f]);
  const anterior = useMemo(() => (rangoOk ? R.filtrar(todas, { ...f, ...previo }) : []), [todas, f]);
  const res = R.resumen(lista), resAnt = R.resumen(anterior);
  const conOtras = todas.some((g) => g.proceso === "otras");
  const seMuestra = (p) => !p.opcional || conOtras;
  const PROCS = R.PROCESOS.filter(seMuestra);
  const procesos = R.porProceso(lista).filter(seMuestra), procesosAnt = R.porProceso(anterior).filter(seMuestra);
  const visibles = f.proceso ? PROCS.filter((p) => p.key === f.proceso) : PROCS;
  const usuarios = R.porUsuario(lista);
  const usuariosAnt = new Map(R.porUsuario(anterior).map((u) => [u.usuario, u.total]));
  const dias = R.porDia(lista);
  const horas = R.porHora(lista);
  const serie = rangoOk ? R.serie(lista, f.desde, f.hasta) : [];
  // El TMO es sobre toda la jornada: con un solo proceso filtrado no se calcula.
  const verTmo = !f.proceso && !!horasGuardadas;
  const tmoDe = (usuario, gestiones, dias) => (verTmo ? H.tmo(gestiones, (minutosDia[usuario] || 0) * dias) : null);
  const conHoras = usuarios.filter((u) => minutosDia[u.usuario]);
  const tmoTotal = verTmo ? H.tmo(conHoras.reduce((s, u) => s + u.total, 0), conHoras.reduce((s, u) => s + minutosDia[u.usuario] * u.dias, 0)) : null;
  const opcionesUsuario = [...new Set([...enPeriodo.map((g) => g.usuario), ...(f.usuario ? [f.usuario] : [])])].sort((a, b) => a.localeCompare(b, "es"));

  const presets = [["Hoy", { desde: hoy, hasta: hoy }], ["Ayer", { desde: sumarDias(hoy, -1), hasta: sumarDias(hoy, -1) }], ["Últimos 7 días", { desde: sumarDias(hoy, -6), hasta: hoy }], ["Este mes", { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }], ["Mes anterior", mesAnterior(hoy)]];

  const exportarExcel = async () => {
    const XL = await import("xlsx");
    const libro = XL.utils.book_new();
    const add = (nombre, filas, anchos) => { const h = XL.utils.aoa_to_sheet(filas); h["!cols"] = anchos.map((wch) => ({ wch })); XL.utils.book_append_sheet(libro, h, nombre); };
    const cab = PROCS.map((p) => p.nombre), val = (x) => PROCS.map((p) => x[p.key]);
    add("Por proceso", [["Proceso", "Gestiones", "Contestaron", "No contestaron", "% contactabilidad", "Servicios", "Período anterior"],
      ...procesos.map((p, i) => [p.nombre, p.total, p.contestaron, p.noContestaron, p.tasa === null ? "" : p.tasa, p.servicios, procesosAnt[i].total]),
      ["TOTAL", res.total, res.contestaron, res.noContestaron, res.tasa === null ? "" : res.tasa, res.servicios, resAnt.total]], [34, 12, 12, 15, 17, 10, 16]);
    const colTmo = verTmo ? ["Horas laboradas", "Llamadas por hora", "TMO"] : [];
    const valTmo = (usuario, total, dias) => { if (!verTmo) return []; const x = tmoDe(usuario, total, dias); return x ? [H.escribirHoras(x.minutos), Math.round(x.porHora * 10) / 10, H.escribirTmo(x.segundosPorLlamada)] : ["", "", ""]; };
    add("Por usuario", [["Usuario", ...cab, "Total", "Contestaron", "% contactabilidad", "Días con gestiones", "Promedio por día", ...colTmo],
      ...usuarios.map((u) => [u.usuario, ...val(u), u.total, u.contestaron, u.tasa, u.dias, Math.round(u.promedioDia * 10) / 10, ...valTmo(u.usuario, u.total, u.dias)])], [28, 16, 24, 30, 28, 24, 10, 12, 17, 17, 16, 15, 16, 14]);
    add("Por día", [["Fecha", ...cab, "Total", "Contestaron"], ...dias.map((d) => [d.dia, ...val(d), d.total, d.contestaron])], [12, 16, 24, 30, 28, 24, 10, 12]);
    add("Por día y usuario", [["Fecha", "Usuario", ...cab, "Total", "Contestaron", ...colTmo], ...R.porDiaUsuario(lista).map((d) => [d.dia, d.usuario, ...val(d), d.total, d.contestaron, ...valTmo(d.usuario, d.total, 1)])], [12, 28, 16, 24, 30, 28, 24, 10, 12, 15, 16, 14]);
    if (objetivoDias.length && !f.usuario) {
      const cuenta = (dia, proceso, c) => [dia, proceso, c.objetivo, c.mismoDia, c.objetivo ? c.mismoDia / c.objetivo : "", c.siguiente, c.despues, c.sin, c.objetivo ? O.cubiertos(c) / c.objetivo : ""];
      add("Objetivo por día", [["Fecha", "Proceso", "Debían", "Hechas ese día", "% ese día", "Al día siguiente", "Después", "Sin gestionar", "% cubierto"],
        ...objetivoDias.filter((d) => d.objetivo > 0).flatMap((d) => [...visibles.filter((p) => d.procesos[p.key] && d.procesos[p.key].objetivo > 0).map((p) => cuenta(d.dia, p.nombre, d.procesos[p.key])), cuenta(d.dia, "TOTAL DEL DÍA", d)])], [12, 32, 9, 14, 10, 15, 9, 13, 11]);
    }
    add("Detalle", [["Fecha", "Hora", "Proceso", "Usuario", "Servicio", "Resultado"], ...[...lista].sort((a, b) => `${a.dia}${a.hhmm}`.localeCompare(`${b.dia}${b.hhmm}`)).map((g) => [g.dia, g.hhmm, R.nombreProceso(g.proceso), g.usuario, g.servicio, g.resultado])], [12, 7, 32, 28, 12, 34]);
    XL.writeFile(libro, `llamadas_y_gestiones_${f.desde}_${f.hasta}.xlsx`);
  };

  const exportarPdf = async () => {
    setPdf({ busy: "Generando el PDF...", error: "" });
    try {
      const blob = await reporteGestionesPdf({
        filtros: { desde: f.desde, hasta: f.hasta, proceso: f.proceso, procesoNombre: f.proceso ? R.nombreProceso(f.proceso) : "", usuario: f.usuario },
        previo, hoy, fmtDate: ui.fmtDate, res, resAnt, procesos, procesosAnt, visibles, usuarios, usuariosAnt, dias, horas, serie, verTmo, tmoDe, tmoTotal,
        minutosUsuario: f.usuario ? minutosDia[f.usuario] : 0, objetivoDias: armado ? objetivoDias : [], grupos,
      });
      downloadBlob(blob, `llamadas_y_gestiones_${f.desde}_${f.hasta}.pdf`);
      setPdf({ busy: "", error: "" });
    } catch (e) { setPdf({ busy: "", error: `No se pudo generar el PDF: ${e.message}` }); }
  };

  const th = { textAlign: "right" };
  const vacio = <span style={{ color: "var(--text-faint)" }}>-</span>;
  const celda = (v) => <td className="amg-mono" style={th}>{v ? num(v) : vacio}</td>;
  const celdasTmo = (x, conHorasLaboradas) => (<>
    {conHorasLaboradas && <td className="amg-mono" style={th}>{x ? H.escribirHoras(x.minutos) : vacio}</td>}
    <td className="amg-mono" style={th}>{x ? num(x.porHora) : vacio}</td>
    <td className="amg-mono" style={{ ...th, whiteSpace: "nowrap", fontWeight: 600 }}>{x ? H.escribirTmo(x.segundosPorLlamada) : vacio}</td>
  </>);
  return (
    <div className="amg-gestiones">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {pdf.error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {pdf.error}</div>}
      {errorHoras && <div className="amg-alert warn" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {errorHoras}</div>}
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Desde <input type="date" className="amg-input amg-ges-desde" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input amg-ges-hasta" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        {presets.map(([n, r]) => <button key={n} type="button" className="amg-btn ghost amg-ges-preset" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setF({ ...f, ...r })}>{n}</button>)}
        <select className="amg-select amg-ges-proceso" style={{ width: 260 }} value={f.proceso} onChange={(e) => setF({ ...f, proceso: e.target.value })}>
          <option value="">Todos los procesos</option>{PROCS.map((p) => <option key={p.key} value={p.key}>{p.nombre}</option>)}
        </select>
        <select className="amg-select amg-ges-usuario" style={{ width: 220 }} value={f.usuario} onChange={(e) => setF({ ...f, usuario: e.target.value })}>
          <option value="">Todos los usuarios</option>{opcionesUsuario.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <span style={{ marginLeft: "auto" }}><ExportMenu disabled={!lista.length} busy={pdf.busy} items={[{ label: "PDF (informe)", onClick: exportarPdf, title: "Informe con resumen, tablas y gráficas del período filtrado" }, { label: "Excel (proceso, usuario, día y detalle)", onClick: exportarExcel }]} /></span>
      </div>
      {!rangoOk && <div className="amg-alert warn"><AlertTriangle size={14} /> Elige un período válido (la fecha «desde» no puede ser posterior a «hasta»).</div>}
      {rangoOk && cargando && <div style={{ color: "var(--text-faint)", marginBottom: 10 }}>Cargando...</div>}

      <AvanceDelDia fila={filaAvance} dia={diaAvance} hoy={hoy} grupos={grupos} procesos={visibles} error={objetivo.error} cargando={objetivo.cargando} hora={objetivo.hora} fmtDate={ui.fmtDate}
        onActualizar={() => setVueltaObjetivo((n) => n + 1)} onDia={(d) => setF({ ...f, desde: d, hasta: d })} />

      {rangoOk && crudo && (<>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px,1fr))", gap: 12, marginBottom: 14 }}>
          <Tarjeta label="Llamadas y gestiones" valor={num(res.total)} accent nota={<><Delta v={variacion(res.total, resAnt.total)} /> {resAnt.total > 0 && `(antes ${num(resAnt.total)})`}</>} />
          <Tarjeta label="Contactabilidad" valor={pct(res.tasa)} nota={`${num(res.contestaron)} contestaron · ${num(res.noContestaron)} no${resAnt.tasa === null ? "" : ` · antes ${pct(resAnt.tasa)}`}`} />
          <Tarjeta label="Servicios gestionados" valor={num(res.servicios)} nota="sin repetir" />
          <Tarjeta label="Promedio por día" valor={res.promedioDia === null ? "-" : num(res.promedioDia)} nota={`${res.dias} día(s) con gestiones`} />
          <Tarjeta label="Usuarios que gestionaron" valor={num(res.usuarios)} />
          {tmoTotal && <Tarjeta label="TMO" valor={<span style={{ fontSize: 20 }}>{H.escribirTmo(tmoTotal.segundosPorLlamada)}</span>} nota={`${num(tmoTotal.porHora)} llamadas por hora · ${H.escribirHoras(tmoTotal.minutos)} horas laboradas`} />}
        </div>

        {armado && <ObjetivoPorDia filas={objetivoDias} grupos={grupos} usuario={f.usuario} hoy={hoy} fmtDate={ui.fmtDate} />}

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Por proceso</div>
          <TablaOrdenable className="amg-table amg-ges-procesos" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Proceso</th><th style={th}>Gestiones</th><th style={th}>Contestaron</th><th style={th}>No contestaron</th><th style={th}>Contactabilidad</th><th style={th}>Servicios</th><th>Frente al período anterior</th></tr></thead>
            <tbody>
              {procesos.map((p, i) => (f.proceso && p.key !== f.proceso ? null : (
                <tr key={p.key}>
                  <td><Punto color={p.color} />{p.nombre}</td><td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{num(p.total)}</td>{celda(p.contestaron)}{celda(p.noContestaron)}
                  <td className="amg-mono" style={th}>{pct(p.tasa)}</td>{celda(p.servicios)}
                  <td style={{ fontSize: 12 }}><Delta v={variacion(p.total, procesosAnt[i].total)} /></td>
                </tr>
              )))}
              {!f.proceso && <tr style={{ fontWeight: 700 }}><td>TOTAL</td><td className="amg-mono" style={th}>{num(res.total)}</td><td className="amg-mono" style={th}>{num(res.contestaron)}</td><td className="amg-mono" style={th}>{num(res.noContestaron)}</td><td className="amg-mono" style={th}>{pct(res.tasa)}</td><td className="amg-mono" style={th}>{num(res.servicios)}</td><td style={{ fontSize: 12 }}><Delta v={variacion(res.total, resAnt.total)} /></td></tr>}
            </tbody>
          </TablaOrdenable>
          {(!f.proceso || f.proceso === "audTv") && <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)" }}>En la auditoría a gestión de TV se cuenta cada llamada desde que se activó el historial (diciembre de 2026). De antes solo se conserva la última llamada de cada servicio.</div>}
        </div>

        <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Tendencia {serie.length > 0 && (serie[0].clave.length === 7 ? "(por mes)" : "(por día)")}</div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={serie.map((p) => ({ ...p, etiqueta: etiqueta(p.clave) }))}>
              <CartesianGrid vertical={false} stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: TINTA, fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} width={32} tick={{ fill: TINTA, fontSize: 10 }} />
              <Tooltip cursor={{ fill: "rgba(150,120,80,0.10)" }} itemStyle={{ color: "#3d3327", fontSize: 12 }} labelStyle={{ color: TINTA, fontSize: 12 }} />
              <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: TINTA }}>{v}</span>} />
              {visibles.map((p) => <Bar key={p.key} isAnimationActive={false} dataKey={p.key} name={p.nombre} stackId="g" fill={p.color} stroke="#ffffff" strokeWidth={1} maxBarSize={38} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Por usuario <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-faint)" }}>Pulsa un nombre para ver solo sus gestiones.</span></div>
          <TablaOrdenable className="amg-table amg-ges-usuarios" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Usuario</th>{visibles.map((p) => <th key={p.key} style={th} title={p.nombre}>{p.corto}</th>)}<th style={th}>Total</th><th style={th}>Contactabilidad</th><th style={th}>Días</th><th style={th}>Promedio por día</th>{verTmo && <><th style={th}>Horas laboradas</th><th style={th}>Llamadas por hora</th><th style={th}>TMO</th></>}<th>Frente al período anterior</th></tr></thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.usuario} style={f.usuario === u.usuario ? { background: "var(--panel-2)" } : undefined}>
                  <td><button type="button" className="amg-btn ghost" style={{ padding: 0, fontWeight: 600, textAlign: "left" }} onClick={() => setF({ ...f, usuario: f.usuario === u.usuario ? "" : u.usuario })}>{u.usuario}</button></td>
                  {visibles.map((p) => <td key={p.key} className="amg-mono" style={th}>{u[p.key] ? num(u[p.key]) : vacio}</td>)}
                  <td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{num(u.total)}</td><td className="amg-mono" style={th}>{pct(u.tasa)}</td><td className="amg-mono" style={th}>{u.dias}</td><td className="amg-mono" style={th}>{num(u.promedioDia)}</td>
                  {verTmo && celdasTmo(tmoDe(u.usuario, u.total, u.dias), true)}
                  <td style={{ fontSize: 12 }}><Delta v={variacion(u.total, usuariosAnt.get(u.usuario))} /></td>
                </tr>
              ))}
              {usuarios.length === 0 && <tr><td colSpan={visibles.length + (verTmo ? 9 : 6)} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay llamadas ni gestiones con estos filtros.</td></tr>}
            </tbody>
          </TablaOrdenable>
          {verTmo && usuarios.length > 0 && <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)" }}>Horas laboradas = días con gestiones × horas por día de cada persona, que se configuran en Maestros → Llamadas y gestiones. Llamadas por hora = gestiones ÷ horas laboradas. TMO = horas laboradas ÷ gestiones.</div>}
          {f.proceso && <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)" }}>El TMO se calcula sobre toda la jornada: para verlo, deja «Todos los procesos».</div>}
        </div>

        {dias.length > 0 && <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14, maxHeight: 420, overflowY: "auto" }}>
          <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Día por día{f.usuario ? ` · ${f.usuario}` : ""}</div>
          <TablaOrdenable className="amg-table amg-ges-dias" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Fecha</th>{visibles.map((p) => <th key={p.key} style={th} title={p.nombre}>{p.corto}</th>)}<th style={th}>Total</th><th style={th}>Contactabilidad</th>{verTmo && f.usuario && minutosDia[f.usuario] && <><th style={th}>Llamadas por hora</th><th style={th}>TMO</th></>}</tr></thead>
            <tbody>{dias.map((d) => (
              <tr key={d.dia}><td className="amg-mono">{ui.fmtDate(d.dia)}</td>{visibles.map((p) => <td key={p.key} className="amg-mono" style={th}>{d[p.key] ? num(d[p.key]) : vacio}</td>)}
                <td className="amg-mono" style={{ ...th, fontWeight: 700 }}>{num(d.total)}</td><td className="amg-mono" style={th}>{pct(d.tasa)}</td>{verTmo && f.usuario && minutosDia[f.usuario] && celdasTmo(tmoDe(f.usuario, d.total, 1), false)}</tr>
            ))}</tbody>
          </TablaOrdenable>
        </div>}

        {horas.length > 0 && <div className="amg-card amg-ges-horas" style={{ padding: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>A qué hora se llama</div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>Llamadas y gestiones por hora del día en el período. Al pasar el cursor se ve cuántas contestaron.</div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={horas}>
              <CartesianGrid vertical={false} stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: TINTA, fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} width={32} tick={{ fill: TINTA, fontSize: 10 }} />
              <Tooltip cursor={{ fill: "rgba(150,120,80,0.10)" }} formatter={(v, n, x) => [`${v} (contestaron ${x.payload.contestaron}, ${pct(v ? x.payload.contestaron / v : null)})`, "Gestiones"]} itemStyle={{ color: "#3d3327", fontSize: 12 }} labelStyle={{ color: TINTA, fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="total" name="Gestiones" fill="#8a6d3b" radius={[4, 4, 0, 0]} maxBarSize={38} />
            </BarChart>
          </ResponsiveContainer>
        </div>}
      </>)}
    </div>
  );
}
