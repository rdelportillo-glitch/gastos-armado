import { useState, useEffect, useMemo, useCallback } from "react";
import { Check, AlertTriangle, Download, RotateCcw, Phone, MessageCircle } from "lucide-react";
import * as A from "./lib/auditoriaCancelacion";
import * as G from "./lib/guionCancelacion";
import GuionLlamada from "./GuionLlamada";
import NotificarNovedad, { notificacionInicial } from "./NotificarNovedad";
import { resumenNotificacion } from "./lib/notificacionNovedad";
import { soloBiver } from "./lib/cierreExtreme";
import { numerosDeTelefono, urlLlamada, urlWsp, telefonoWsp } from "./lib/whatsapp";

/* ============================================================================
   Monitoreos → Auditorías: llamar a los clientes de los servicios que Extreme cerró como "CLIENTE CANCELA" (para confirmar quién canceló),
   "NO ARMADO POR NOVEDAD" o "ARMADO CON NOVEDAD" (para confirmar la novedad).
   La lista sale del reporte de Extreme que se carga en Carga → Cargar reporte Extreme (solo técnicos de Personal).
   Si el cliente dice que no canceló (fue el técnico) se genera una alerta aparte de la gestión preventiva. No cambia nada en Carga ni en el histórico.
============================================================================ */

const COLOR_ESTADO = { "Por llamar": "gray", "No contesta": "amber", "Cliente canceló": "green", "Técnico canceló": "red", "Novedad confirmada": "green", "Novedad no confirmada": "red", "Causal confirmada": "green", "Causal no confirmada": "red" };
const COLOR_CAUSAL = { [A.CAUSAL_CANCELA]: "gray", [A.CAUSAL_NO_ARMADO]: "red", [A.CAUSAL_ARMADO_NOVEDAD]: "amber" };
const GUION_CANCELA = { tono: G.TONO, saludo: G.saludo, ramas: G.RAMAS };
const POR_CAUSAL = {
  [A.CAUSAL_CANCELA]: { titulo: "Auditoría de cancelación", guion: GUION_CANCELA, opciones: [
    { valor: "Cliente canceló", texto: "El cliente SÍ canceló" },
    { valor: "Técnico canceló", texto: "El cliente NO canceló: fue el técnico" },
    { valor: "No contesta", texto: "No contesta" },
  ] },
  [A.CAUSAL_NO_ARMADO]: { titulo: "Auditoría de no armado por novedad", guion: G.GUION_NO_ARMADO, opciones: [
    { valor: A.NOVEDAD_SI, texto: "El cliente confirma: no se pudo armar por una novedad del producto" },
    { valor: A.NOVEDAD_NO, texto: "El cliente NO confirma la novedad" },
    { valor: "No contesta", texto: "No contesta" },
  ] },
  [A.CAUSAL_ARMADO_NOVEDAD]: { titulo: "Auditoría de armado con novedad", guion: G.GUION_ARMADO_NOVEDAD, opciones: [
    { valor: A.NOVEDAD_SI, texto: "El cliente confirma: quedó armado con una novedad" },
    { valor: A.NOVEDAD_NO, texto: "El cliente NO confirma la novedad" },
    { valor: "No contesta", texto: "No contesta" },
  ] },
};
const configDe = (tipo) => POR_CAUSAL[tipo] || { titulo: `Auditoría · ${tipo}`, guion: G.guionCausal(tipo), opciones: [
  { valor: A.CAUSAL_SI, texto: "El cliente confirma la causal" },
  { valor: A.CAUSAL_NO, texto: "El cliente NO confirma la causal" },
  { valor: "No contesta", texto: "No contesta" },
] };
const ESTADOS_CANCELA = ["Cliente canceló", "Técnico canceló"];
const ESTADOS_NOVEDAD = [A.NOVEDAD_SI, A.NOVEDAD_NO];
const ESTADOS_OTRAS = [A.CAUSAL_SI, A.CAUSAL_NO];
const esNovedad = (tipo) => tipo === A.CAUSAL_NO_ARMADO || tipo === A.CAUSAL_ARMADO_NOVEDAD;
const exigeNota = (r) => A.RESULTADOS_ALERTA.includes(r);
const SQL_PENDIENTE = "Si es la primera vez, falta correr en Supabase el SQL de Auditorías (sql/84 y sql/104).";

const restarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const cuando = (iso) => { try { return new Date(iso).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "numeric", minute: "2-digit", hour12: true }); } catch (e) { return ""; } };

export default function AuditoriasCancelacion({ db, session, ui, onGuardado }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const hoy = ui.todayISO();
  const [desde, setDesde] = useState(hoy); // abre en el día de hoy; los botones traen días anteriores
  const [hasta, setHasta] = useState(hoy);
  const rango = (d, h) => { setDesde(d); setHasta(h); };
  const [filas, setFilas] = useState([]);
  const [auditorias, setAuditorias] = useState([]);
  const [clientes, setClientes] = useState(new Map());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [errorAud, setErrorAud] = useState("");
  const [errorCli, setErrorCli] = useState("");
  const [msg, setMsg] = useState("");
  const [f, setF] = useState({ q: "", causal: "", tecnico: "", depto: "", coord: "", estado: "" });
  // Qué causales se auditan se elige en Maestros → Causales (columna "Aplica para auditoría").
  const auditables = useMemo(() => A.causalesAuditables(db.causales), [db.causales]);
  const claveAuditables = auditables.join("|");
  const enVista = (es) => (f.causal ? es(f.causal) : auditables.some(es));
  const verCancela = enVista((c) => c === A.CAUSAL_CANCELA);
  const verNovedad = enVista(esNovedad);
  const verOtras = enVista((c) => !A.CAUSALES.includes(c));
  const [modal, setModal] = useState(null); // servicio que se está auditando

  const leerAuditorias = useCallback(async () => {
    try { setAuditorias(await A.cargarAuditorias({ from: desde })); setErrorAud(""); }
    catch (e) { setErrorAud(`No se pudieron leer las auditorías (${e.message}). ${SQL_PENDIENTE}`); }
  }, [desde]);
  const leerCancelados = useCallback(async () => {
    setCargando(true);
    try { setFilas(await A.cargarAuditables({ from: desde, to: hasta }, db.causales)); setError(""); }
    catch (e) { setFilas([]); setError(`No se pudo leer el reporte de Extreme cargado: ${e.message}`); }
    setCargando(false);
  }, [desde, hasta, claveAuditables]);
  useEffect(() => { leerCancelados(); }, [leerCancelados]);
  useEffect(() => { leerAuditorias(); const t = setInterval(leerAuditorias, 30000); return () => clearInterval(t); }, [leerAuditorias]);

  const biver = useMemo(() => soloBiver(filas, db.technicians), [filas, db.technicians]);
  const grupos = useMemo(() => A.agruparCancelados(biver.filas, auditables), [biver, claveAuditables]);
  const claveServicios = useMemo(() => [...new Set(grupos.map((g) => g.servicio))].sort().join("|"), [grupos]);
  useEffect(() => {
    if (!claveServicios) { setClientes(new Map()); return undefined; }
    let vivo = true;
    A.datosDeClientes(claveServicios.split("|"), db.services)
      .then((m) => { if (vivo) { setClientes(m); setErrorCli(""); } })
      .catch((e) => { if (vivo) setErrorCli(`No se pudieron leer los datos de los clientes: ${e.message}`); });
    return () => { vivo = false; };
  }, [claveServicios, db.services]);

  const todos = useMemo(() => A.completarCancelados(grupos, clientes, auditorias), [grupos, clientes, auditorias]);

  const sinEstado = todos.filter((g) => (!f.causal || g.tipo === f.causal) && (!f.tecnico || g.tecnico === f.tecnico) && (!f.depto || g.departamento === f.depto) && (!f.coord || g.coordinador === f.coord)
    && (!f.q.trim() || `${g.servicio} ${g.cliente} ${g.telefono} ${g.ciudad} ${g.tecnico} ${g.productos.join(" ")} ${g.tipoArmado}`.toLowerCase().includes(f.q.trim().toLowerCase())));
  const lista = sinEstado.filter((g) => !f.estado || g.est.estado === f.estado).sort((a, b) => b.dia.localeCompare(a.dia) || a.tecnico.localeCompare(b.tecnico, "es") || a.servicio.localeCompare(b.servicio));
  const n = (estado) => sinEstado.filter((g) => g.est.estado === estado).length;
  const concluidas = n("Cliente canceló") + n(A.FUE_TECNICO);
  const unicos = (campo) => [...new Set(todos.map((g) => g[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

  const porTecnico = useMemo(() => {
    const m = new Map();
    sinEstado.forEach((g) => {
      const k = g.tecnico || "Sin técnico";
      const t = m.get(k) || { tecnico: k, total: 0, porLlamar: 0, noContesta: 0, cliente: 0, fueTecnico: 0, novedadSi: 0, novedadNo: 0, causalSi: 0, causalNo: 0 };
      t.total++;
      const campo = { "Por llamar": "porLlamar", "No contesta": "noContesta", "Cliente canceló": "cliente", [A.FUE_TECNICO]: "fueTecnico", [A.NOVEDAD_SI]: "novedadSi", [A.NOVEDAD_NO]: "novedadNo", [A.CAUSAL_SI]: "causalSi", [A.CAUSAL_NO]: "causalNo" }[g.est.estado];
      if (campo) t[campo]++;
      m.set(k, t);
    });
    return [...m.values()].sort((a, b) => b.fueTecnico - a.fueTecnico || b.total - a.total || a.tecnico.localeCompare(b.tecnico, "es"));
  }, [sinEstado]);
  const pct = (t) => (t.cliente + t.fueTecnico ? `${Math.round((t.fueTecnico / (t.cliente + t.fueTecnico)) * 100)}%` : "-");

  const exportar = () => ui.downloadCSV(`auditorias_${desde}_${hasta}.csv`,
    ["Fecha cierre", "Servicio", "Causal", "Cliente", "Teléfonos", "Dirección", "Barrio", "Ciudad", "Departamento", "Coordinador", "Productos", "Tipo de armado", "Técnico", "Causal Extreme", "Estado auditoría", "Intentos sin contestar", "Comentario", "Auditó", "Fecha y hora de la auditoría"],
    lista.map((g) => { const u = g.est.ultima || {}; return [ui.fmtDate(g.dia), g.servicio, g.tipo, g.cliente, g.telefono, g.direccion, g.barrio, g.ciudad, g.departamento, g.coordinador, g.productos.join(" | "), g.tipoArmado, g.tecnico, g.causal || "", g.est.estado, g.est.intentos, u.nota || "", u.created_by_name || "", u.created_at ? new Date(u.created_at).toLocaleString("es-CO") : ""]; }));

  const sel = (campo, etiqueta, opciones, ancho = 200) => (
    <select className="amg-select" style={{ width: ancho }} value={f[campo]} onChange={(e) => setF({ ...f, [campo]: e.target.value })}>
      <option value="">{etiqueta}</option>{opciones.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <div>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        {auditables.length ? <>Servicios que Extreme cerró como {auditables.map((c, i) => <span key={c}>{i === 0 ? "" : i === auditables.length - 1 ? " o " : ", "}<b>{c}</b></span>)} (del reporte que se carga en Carga → Cargar reporte Extreme).</> : <>No hay ninguna causal marcada para auditar.</>}
        {" "}Llama al cliente y registra lo que responde. Si desmiente lo que reportó el técnico, se genera una alerta para administradores y operadores. Qué causales se auditan se elige en Maestros → Causales.
      </div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label className="amg-label" style={{ margin: 0 }}>Cerrados desde</label><input type="date" className="amg-input" style={{ width: 150 }} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <label className="amg-label" style={{ margin: 0 }}>hasta</label><input type="date" className="amg-input" style={{ width: 150 }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
        <button className="amg-btn" onClick={() => rango(hoy, hoy)}>Hoy</button>
        <button className="amg-btn" onClick={() => rango(restarDias(hoy, 1), restarDias(hoy, 1))}>Ayer</button>
        <button className="amg-btn" onClick={() => rango(restarDias(hoy, 7), hoy)}>Últimos 7 días</button>
        <select className="amg-select amg-filtro-causal" style={{ width: 230 }} value={f.causal} onChange={(e) => setF({ ...f, causal: e.target.value, estado: "" })}>
          <option value="">Todas las causales</option>{auditables.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {sel("tecnico", "Todos los técnicos", unicos("tecnico"))}
        {sel("depto", "Todos los departamentos", unicos("departamento"), 220)}
        {sel("coord", "Todos los coordinadores", unicos("coordinador"), 210)}
        {sel("estado", "Todos los estados", ["Por llamar", "No contesta", ...(verCancela ? ESTADOS_CANCELA : []), ...(verNovedad ? ESTADOS_NOVEDAD : []), ...(verOtras ? ESTADOS_OTRAS : [])], 190)}
        <input className="amg-input" style={{ width: 200 }} placeholder="Buscar servicio, cliente..." value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <button className="amg-btn" onClick={() => { leerCancelados(); leerAuditorias(); }}><RotateCcw size={14} /> Actualizar</button>
        <button className="amg-btn" disabled={!lista.length} onClick={exportar}><Download size={14} /> CSV</button>
      </div>
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {[error, errorAud, errorCli].filter(Boolean).map((e) => <div key={e} className="amg-alert danger"><AlertTriangle size={14} /> {e}</div>)}
      {cargando && <div style={{ color: "var(--text-faint)", marginBottom: 8 }}>Cargando...</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label={f.causal === A.CAUSAL_CANCELA ? "Cancelados por cliente" : "Servicios por causal"} value={sinEstado.length} sub="servicios según Extreme" accent />
        <ui.StatCard label="Por llamar" value={n("Por llamar")} />
        <ui.StatCard label="No contesta" value={n("No contesta")} />
        {verCancela && <ui.StatCard label="El cliente sí canceló" value={n("Cliente canceló")} />}
        {verCancela && <ui.StatCard label="Fue el técnico" value={<span style={{ color: n(A.FUE_TECNICO) ? "var(--red)" : undefined }}>{n(A.FUE_TECNICO)}</span>} sub={concluidas ? `${Math.round((n(A.FUE_TECNICO) / concluidas) * 100)}% de las ${concluidas} confirmadas` : "sin confirmar todavía"} />}
        {verNovedad && <ui.StatCard label="Novedad confirmada" value={n(A.NOVEDAD_SI)} />}
        {verNovedad && <ui.StatCard label="Novedad no confirmada" value={<span style={{ color: n(A.NOVEDAD_NO) ? "var(--red)" : undefined }}>{n(A.NOVEDAD_NO)}</span>} />}
        {verOtras && <ui.StatCard label="Causal confirmada" value={n(A.CAUSAL_SI)} />}
        {verOtras && <ui.StatCard label="Causal no confirmada" value={<span style={{ color: n(A.CAUSAL_NO) ? "var(--red)" : undefined }}>{n(A.CAUSAL_NO)}</span>} />}
      </div>
      {biver.ocultas > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 10 }}>{biver.ocultas} fila(s) del reporte no se muestran porque su técnico no está en Personal (otros proveedores).</div>}

      {porTecnico.length > 0 && (
        <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
          <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13 }}>Por técnico <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-faint)" }}>Pulsa un técnico para ver solo sus servicios.</span></div>
          <table className="amg-table amg-por-tecnico" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Técnico</th><th>Servicios</th><th>Por llamar</th><th>No contesta</th>{verCancela && <><th>Cliente sí canceló</th><th>Fue el técnico</th><th title="Fue el técnico ÷ cancelaciones confirmadas">% técnico</th></>}{verNovedad && <><th>Novedad confirmada</th><th>Novedad no confirmada</th></>}{verOtras && <><th>Causal confirmada</th><th>Causal no confirmada</th></>}</tr></thead>
            <tbody>{porTecnico.map((t) => (
              <tr key={t.tecnico} style={f.tecnico === t.tecnico ? { background: "var(--panel-2)" } : undefined}>
                <td><button className="amg-btn ghost" style={{ padding: 0, fontWeight: 600 }} onClick={() => setF({ ...f, tecnico: f.tecnico === t.tecnico || t.tecnico === "Sin técnico" ? "" : t.tecnico })}>{t.tecnico}</button></td>
                <td className="amg-mono">{t.total}</td><td className="amg-mono">{t.porLlamar}</td><td className="amg-mono">{t.noContesta}</td>
                {verCancela && <><td className="amg-mono">{t.cliente}</td><td className="amg-mono" style={{ color: t.fueTecnico ? "var(--red)" : undefined, fontWeight: t.fueTecnico ? 700 : 400 }}>{t.fueTecnico}</td><td className="amg-mono">{pct(t)}</td></>}
                {verNovedad && <><td className="amg-mono">{t.novedadSi}</td><td className="amg-mono" style={{ color: t.novedadNo ? "var(--red)" : undefined, fontWeight: t.novedadNo ? 700 : 400 }}>{t.novedadNo}</td></>}
                {verOtras && <><td className="amg-mono">{t.causalSi}</td><td className="amg-mono" style={{ color: t.causalNo ? "var(--red)" : undefined, fontWeight: t.causalNo ? 700 : 400 }}>{t.causalNo}</td></>}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table amg-cancelados" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Cierre y causal</th><th>Servicio</th><th>Cliente y teléfonos</th><th>Ubicación</th><th>Productos</th><th title="TIPOARMADO de la base de Jamar">Tipo de armado</th><th>Técnico</th><th>Auditoría</th><th></th></tr></thead>
          <tbody>
            {lista.slice(0, 300).map((g) => (
              <tr key={g.llave}>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(g.dia)}{g.hora !== null && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.hora}:00</div>}<div style={{ marginTop: 3, fontFamily: "inherit" }}><ui.Badge text={g.tipo} color={COLOR_CAUSAL[g.tipo] || "blue"} /></div></td>
                <td className="amg-mono">{g.servicio}</td>
                <td>{g.cliente || <span style={{ color: "var(--text-faint)" }}>sin dato</span>}<Telefonos texto={g.telefono} /></td>
                <td>{g.ciudad}{g.departamento && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.departamento}</div>}{g.direccion && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.direccion}{g.barrio ? ` · ${g.barrio}` : ""}</div>}</td>
                <td style={{ maxWidth: 240, whiteSpace: "normal" }}>{g.productos.join(" · ") || "-"}{g.diagnostico && <div style={{ fontSize: 11, color: "var(--text-dim)" }} title="Diagnóstico de Extreme">“{g.diagnostico}”</div>}</td>
                <td style={{ fontSize: 11.5 }}>{g.tipoArmado || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td>{g.tecnico || "-"}</td>
                <td style={{ maxWidth: 220, whiteSpace: "normal" }}>
                  <ui.Badge text={g.est.estado} color={COLOR_ESTADO[g.est.estado]} />
                  {g.est.intentos > 0 && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.est.intentos} intento(s) sin contestar</div>}
                  {g.est.ultima && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.est.ultima.created_by_name || ""} {cuando(g.est.ultima.created_at)}</div>}
                  {g.est.ultima && g.est.ultima.nota && <div style={{ fontSize: 11, color: "var(--text-dim)" }}>“{g.est.ultima.nota}”</div>}
                </td>
                <td>{canEdit && <button className={g.est.ultima && g.est.estado !== "No contesta" ? "amg-btn" : "amg-btn primary"} style={{ padding: "3px 10px", fontSize: 12 }} disabled={!!errorAud} onClick={() => { setMsg(""); setModal(g); }}>{g.est.estado === "Por llamar" ? "Auditar" : g.est.estado === "No contesta" ? "Volver a llamar" : "Corregir"}</button>}</td>
              </tr>
            ))}
            {!cargando && lista.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay servicios por auditar con estos filtros. Salen del reporte de Extreme que se carga en Carga. Para ver días anteriores usa «Ayer» o «Últimos 7 días».</td></tr>}
          </tbody>
        </table>
        {lista.length > 300 && <div style={{ padding: 8, fontSize: 12, color: "var(--text-faint)" }}>Se muestran 300; usa los filtros. El CSV trae todos.</div>}
      </div>

      {modal && <AuditarModal g={modal} agente={session.name} ui={ui}onClose={() => setModal(null)} onSaved={async (texto) => { setModal(null); setMsg(texto); await leerAuditorias(); if (onGuardado) onGuardado(); }} />}
    </div>
  );
}

function Telefonos({ texto }) {
  const numeros = numerosDeTelefono(texto);
  if (!numeros.length) return <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>sin teléfono</div>;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
      {numeros.map((t) => (
        <span key={t} className="amg-mono" style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 11.5 }}>
          <a href={urlLlamada(t)} title="Llamar" style={{ color: "var(--accent)", display: "inline-flex", gap: 3, alignItems: "center" }}><Phone size={11} /> {t}</a>
          {/^3\d{9}$/.test(t) && <a href={urlWsp(telefonoWsp(t), "")} target="_blank" rel="noreferrer" title="Abrir WhatsApp" style={{ color: "var(--green)" }}><MessageCircle size={12} /></a>}
        </span>
      ))}
    </div>
  );
}

export function AuditarModal({ g, agente, ui, onClose, onSaved }) {
  const [resultado, setResultado] = useState("");
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tipo = g.tipo || A.CAUSAL_CANCELA;
  const { titulo, guion, opciones } = configDe(tipo);
  const faltaNota = exigeNota(resultado) && !nota.trim();
  const conNovedad = esNovedad(tipo);
  const [notif, setNotif] = useState(() => notificacionInicial(g));
  // Si el cliente no confirma la novedad no hay qué notificarle (salvo que ya se le haya escrito: eso se conserva).
  const verNotif = conNovedad && (resultado !== A.NOVEDAD_NO || notif.enviado);
  const guardar = async () => {
    setBusy(true); setError("");
    try {
      await A.registrarAuditoria({
        servicio: g.servicio, fecha_cierre: g.dia, ...(tipo !== A.CAUSAL_CANCELA ? { causal: tipo } : {}), resultado, nota: [nota.trim(), verNotif ? resumenNotificacion(notif) : ""].filter(Boolean).join(" · ") || null, cliente: g.cliente || null, telefono: g.telefono || null,
        technician_id: g.technician_id || null, technician_name: g.tecnico || null, departamento: g.departamento || null, ciudad: g.ciudad || null, productos: g.productos.join(" · ") || null,
      });
      await onSaved(`Auditoría guardada: servicio ${g.servicio} · ${resultado}.${A.RESULTADOS_ALERTA.includes(resultado) ? " Se generó la alerta para administradores y operadores." : ""}`);
    } catch (e) { setError(`No se pudo guardar: ${e.message}. ${SQL_PENDIENTE}`); setBusy(false); }
  };
  return (
    <ui.Modal title={`${titulo} · servicio ${g.servicio}`} onClose={onClose} width={640}
      footer={<><button className="amg-btn" onClick={onClose}>Volver</button><button className="amg-btn primary" disabled={busy || !resultado || faltaNota} onClick={guardar}>{busy ? "Guardando..." : "Guardar auditoría"}</button></>}>
      <div style={{ fontSize: 13, lineHeight: 1.7, marginBottom: 10 }}>
        <b>{g.cliente || "Cliente sin dato"}</b><Telefonos texto={g.telefono} />
        <div>{[g.direccion, g.barrio, g.ciudad].filter(Boolean).join(" · ")}</div>
        <div>{g.productos.join(" · ")}</div>
        <div>Técnico: <b>{g.tecnico || "-"}</b> · cerrado en Extreme el {ui.fmtDate(g.dia)} como “{g.causal}”</div>
        {g.diagnostico && <div style={{ color: "var(--text-dim)" }}>Diagnóstico de Extreme: {g.diagnostico}</div>}
      </div>
      {g.est.historial.length > 0 && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginBottom: 10 }}>
        {g.est.historial.map((h) => <div key={h.id}>{cuando(h.created_at)} · {h.created_by_name || "-"} · <b>{h.resultado}</b>{h.nota ? ` — ${h.nota}` : ""}</div>)}
      </div>}
      <GuionLlamada ramas={guion.ramas} tono={guion.tono} saludo={guion.saludo({ cliente: g.cliente, agente, productos: g.productos.filter((x) => !/^\d+$/.test(x)).join(", "), fecha: ui.fmtDate(g.dia) })}
        resultado={resultado} onResultado={setResultado} inicial={g.est.estado === "Por llamar" || g.est.estado === "No contesta"} />
      <label className="amg-label">¿Qué respondió el cliente? *</label>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
        {opciones.map((o) => <label key={o.valor} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}><input type="radio" name="resultado-auditoria" checked={resultado === o.valor} onChange={() => setResultado(o.valor)} /> {o.texto}</label>)}
      </div>
      <label className="amg-label">Comentario {exigeNota(resultado) ? "* (qué dijo el cliente)" : ""}</label>
      <textarea className="amg-textarea" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
      {A.RESULTADOS_ALERTA.includes(resultado) && <div className="amg-alert warn" style={{ marginTop: 10 }}><AlertTriangle size={14} /> Se generará una alerta para administradores y operadores.</div>}
      {verNotif && <div style={{ marginTop: 12 }}><NotificarNovedad g={g} agente={agente} ui={ui} value={notif} onChange={setNotif} /></div>}
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}
