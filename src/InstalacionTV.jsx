import { useState, useEffect, useMemo, useRef, useLayoutEffect } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { BarChart, Bar, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Phone, Check, AlertTriangle, Download, Save, Plus, Paperclip, Send } from "lucide-react";
import * as C from "./lib/tv/cartaDescuento";
import * as G from "./lib/tv/guionAuditoria";
import * as R from "./lib/tv/reporteDescuentos";
import GuionLlamada from "./GuionLlamada";
import { telefonoWsp, urlWsp } from "./lib/whatsapp";
import { mensajeCliente } from "./lib/tv/mensajeWsp";
import { cuentasDePago } from "./lib/guiones";
import { subirCatalogo, urlCatalogo, enlaceCatalogo } from "./lib/tv/catalogoPdf";
import ConciliacionTv from "./ConciliacionTv";
import Particulares from "./InstalacionTVParticulares";
import { referenciaValida, esNomina } from "./lib/tv/conciliacion";
import ExportMenu from "./ExportMenu";
import { clasificarOtra } from "./lib/tv/objeciones";
import { downloadBlob } from "./lib/asignacion/outputs";
import DatosTransferencia from "./DatosTransferencia";
import * as T from "./lib/tv/tvData";
import TvLista from "./TvLista";
import { useEstrato, TarifaEstrato, avisoEstrato } from "./TvEstrato";
import TarifaDelMes, { faltaRevisarTarifa } from "./TvTarifaMes";
import { cambiosEntre, fechaColombia } from "./lib/tv/tvSugerencia";
import { valorACobrar, valorBiver, parteTecnico, sobreTarifa, descuentoAlCliente, descuentoABiver, DESCUENTO_CLIENTE, repartoDeEstrato, REPARTOS_DEPTO } from "./lib/tv/tvCobro";
import * as P from "./lib/preventiva";
import { loadCoordinadores, coordinadorDe, cfgEfectiva } from "./lib/coordinadores";

/* ============================================================================
   INSTALACIÓN DE TV (servicio adicional)
   Agenda de llamadas para los servicios con panel de TV o centro de entretenimiento cargados en
   Asignación: llamada guiada con el guion de la propuesta, resultado (aceptó / indeciso / no aceptó),
   datos de la instalación, indicadores de contactabilidad y aceptación, y configuración.
   La asignación lee las ofertas Aceptó / Indeciso para marcar el servicio, sumar tiempo y avisar al técnico.
============================================================================ */

const ESTADO_COLOR = { "Por llamar": "gray", Rellamar: "amber", "Aceptó": "green", Indeciso: "blue", "No aceptó": "red", "No contactado": "gray", Retirado: "red", Cancelado: "gray" };
const RESULTADOS_NO_CONTACTO = ["No contesta", "Ocupado", "Buzón", "Número errado"];
// Resultados que retiran el servicio de la asignación (igual que en Gestión preventiva): resultado de la llamada → resultado de la preventiva (causal PREVENTIVA y aviso a quienes asignan).
const RETIRA_TV = { "Cliente cancela": "Cancela", "Cliente arma": "Cliente arma" };
const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };
const warnBox = { background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" };
const pct1 = (n) => `${(Number(n) || 0).toFixed(1)}%`;

const toLocalInput = (d) => { const x = new Date(d); const p = (n) => String(n).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
const fmtHora = (iso) => (iso ? new Date(iso).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-");
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export default function InstalacionTVModule({ db, session, addAudit, persist, ui }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const isAdmin = session.role === "admin";
  const esTecnico = session.role === "tecnico"; // el técnico solo ve y registra SUS instalaciones en Ejecución y cobro
  const [tab, setTab] = useState(esTecnico ? "ejecucion" : "agenda");
  const [cfg, setCfg] = useState(null);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [sel, setSel] = useState(null);

  const usuarios = useMemo(() => Object.fromEntries(db.users.map((u) => [u.id, u.name])), [db.users]);
  const zona = useZonaCoord(db, !esTecnico);

  const recargar = async () => {
    setLoading(true); setError("");
    try {
      const c = await T.loadTvConfig();
      setCfg(c);
      setOffers(await T.loadOffers({ since: new Date(Date.now() - 90 * 864e5).toISOString() }));
    } catch (e) { setError(`${e.message}. Si es la primera vez, falta correr el SQL de Instalación de TV (sql/19) en Supabase.`); setCfg((c) => c || T.TV_CONFIG_DEFAULT); }
    setLoading(false);
  };
  useEffect(() => { recargar(); }, []);

  // Incluye los servicios de días ya cerrados (los que nunca se gestionaron, desde hace 30 días).
  const queue = useMemo(() => (cfg ? T.colaAgenda(db.services, cfg, offers, addDays(ui.todayISO(), -30)) : []), [db.services, cfg, offers]);
  const [porEjecutar, setPorEjecutar] = useState(null); // instalación que el técnico ya hizo: se abre su registro en Ejecución y cobro
  const offerBy = useMemo(() => new Map(offers.map((o) => [String(o.servicio), o])), [offers]);

  // La configuración está en Maestros → Instalación de TV; contactabilidad y concreción/cobro están en el dashboard del grupo Resumen.
  const TABS = [{ key: "agenda", label: "Agenda de llamadas" }, { key: "particulares", label: "Particulares" }, { key: "ejecucion", label: "Ejecución y cobro" }, { key: "auditorias", label: "Auditorías" }, { key: "conciliacion", label: "Conciliación" }, { key: "tarifa", label: "Tarifa del mes" }].filter((x) => (!esTecnico || x.key === "ejecucion") && (isAdmin || (x.key !== "conciliacion" && x.key !== "tarifa")));
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap" }}>
        {TABS.map((t) => <div key={t.key} className={`amg-tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>{t.label}{t.key === "tarifa" && cfg && faltaRevisarTarifa(cfg) && <span className="amg-tv-tarifa-punto" title="Todavía no has revisado la tarifa de este mes" style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "var(--red)", marginLeft: 6, verticalAlign: "middle" }} />}</div>)}
      </div>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {loading && !cfg && <div style={{ color: "var(--text-faint)" }}>Cargando...</div>}

      {cfg && tab === "agenda" && <Agenda zona={zona} queue={queue} offerBy={offerBy} cfg={cfg} canEdit={canEdit} ui={ui} usuarios={usuarios} onOpen={setSel} onReload={recargar} loading={loading} db={db} persist={persist} addAudit={addAudit} session={session} onMsg={setMsg} onError={setError} />}
      {cfg && tab === "particulares" && !esTecnico && <Particulares cfg={cfg} db={db} session={session} canEdit={canEdit} ui={ui} persist={persist} addAudit={addAudit} onMsg={setMsg} onChanged={recargar} />}
      {cfg && tab === "ejecucion" && <Ejecucion zona={zona} offers={offers} db={db} cfg={cfg} canEdit={canEdit} esTecnico={esTecnico} ui={ui} session={session} onReload={recargar} onMsg={setMsg} abrir={porEjecutar} onAbierto={() => setPorEjecutar(null)} />}
      {cfg && tab === "conciliacion" && isAdmin && <ConciliacionTv db={db} session={session} ui={ui} />}
      {cfg && tab === "tarifa" && isAdmin && <TarifaDelMes cfg={cfg} setCfg={setCfg} session={session} ui={ui} db={db} persist={persist} addAudit={addAudit} />}
      {cfg && tab === "auditorias" && !esTecnico && <AuditoriasTv cfg={cfg} offers={offers} technicians={db.technicians}session={session} canEdit={canEdit} ui={ui} onMsg={setMsg} />}

      {sel && (
        <LlamadaModal cand={sel} offer={offerBy.get(String(sel.servicio)) || null} cfg={cfg} session={session} canEdit={canEdit} ui={ui} usuarios={usuarios} db={db} persist={persist} addAudit={addAudit}
          conEjecucion onClose={() => setSel(null)} onSaved={async (txt, extra) => { setSel(null); setMsg(txt); await recargar(); if (extra && extra.ejecutar) { setPorEjecutar(extra.ejecutar); setTab("ejecucion"); } }} />
      )}
    </div>
  );
}

/* ------------------------- Objetivos con porcentaje de avance ------------------------- */

// Tarjeta de un objetivo: valor actual, objetivo y barra con el % de avance (valor ÷ objetivo).
function ObjetivoCard({ titulo, actual, meta, avance, sub }) {
  return (
    <div className="amg-card" style={{ padding: 12 }}>
      <div style={{ fontSize: 12, color: "var(--text-faint)" }}>{titulo}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 22, fontWeight: 700 }}>{actual}</span>
        <span style={{ fontSize: 12, color: "var(--text-dim)" }}>objetivo {meta}</span>
      </div>
      <div style={{ height: 8, background: "var(--panel-2)", borderRadius: 4, margin: "8px 0 4px" }}>
        <div style={{ width: `${Math.min(100, avance ? avance.pct : 0)}%`, height: "100%", borderRadius: 4, background: avance ? avance.color : "var(--text-faint)" }} />
      </div>
      <div style={{ fontSize: 12, fontWeight: 600, color: avance ? avance.color : "var(--text-faint)" }}>{avance ? `${pct1(avance.pct)} de avance hacia el objetivo` : "Sin datos o sin objetivo configurado"}</div>
      {sub && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

/* ------------------------- Filtros por departamento y coordinador ------------------------- */

const SIN_COORD = "__sin_coordinador";
const plano = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toUpperCase();

// Coordinador de cada departamento (Maestros → Coordinadores; si allí falta, el de Personal). pasa(departamento, depto, coord) dice si un
// registro de ese departamento cumple los filtros elegidos (cada filtro vacío no filtra).
function useZonaCoord(db, enabled = true) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { if (enabled) loadCoordinadores().then((r) => setCfg(r.cfg)).catch(() => setCfg({ coordinadores: [], asignaciones: [] })); else setCfg({ coordinadores: [], asignaciones: [] }); }, [enabled]);
  const ef = useMemo(() => cfgEfectiva(cfg, db.technicians), [cfg, db.technicians]);
  const nombres = useMemo(() => ((ef && ef.coordinadores) || []).filter((c) => c.activo !== false).map((c) => c.nombre), [ef]);
  const coordDe = (depto) => (ef ? coordinadorDe(ef, depto) || "" : "");
  const pasa = (departamento, depto, coord) => (!depto || plano(departamento) === plano(depto))
    && (!coord || !ef || (coord === SIN_COORD ? !coordDe(departamento) : coordDe(departamento) === coord));
  return { nombres, coordDe, pasa };
}

// Los dos filtros juntos: departamento (de los que hay en los datos) y coordinador.
function FiltrosZona({ zona, depto, setDepto, coord, setCoord, deptos }) {
  return (
    <>
      <select className="amg-select" style={{ width: 170 }} value={depto} onChange={(e) => setDepto(e.target.value)}>
        <option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d}>{d}</option>)}
      </select>
      <select className="amg-select" style={{ width: 190 }} value={coord} onChange={(e) => setCoord(e.target.value)} title="Filtra por los departamentos que tiene a cargo cada coordinador (Maestros → Coordinadores)">
        <option value="">Todos los coordinadores</option>{zona.nombres.map((n) => <option key={n} value={n}>{n}</option>)}<option value={SIN_COORD}>Sin coordinador</option>
      </select>
    </>
  );
}

/* ---------------------------------- Agenda ---------------------------------- */

// Instalaciones sin técnico porque el servicio se devolvió en la asignación (SOBRECARGA, ALMACEN...): devuelve el motivo, tomado de Carga o, si ya no está allí, del histórico.
function useDevoluciones(services, sinTecnico) {
  const [hist, setHist] = useState({});
  const clave = sinTecnico.join("|");
  useEffect(() => {
    if (!sinTecnico.length) return undefined;
    let alive = true;
    T.devolucionesDeHistorico(sinTecnico).then((m) => { if (alive) setHist(m); }).catch(() => {});
    return () => { alive = false; };
  }, [clave]);
  const enCarga = useMemo(() => Object.fromEntries((services || []).filter((s) => s.servicioExterno && !s.technicianId && s.asig && s.asig.motivoDevolucion).map((s) => [String(s.servicioExterno), s.asig.motivoDevolucion])), [services]);
  return (servicio) => enCarga[String(servicio)] || hist[String(servicio)] || "";
}

const Devuelto = ({ ui, motivo }) => (motivo ? <div className="amg-devuelto" style={{ marginTop: 3, whiteSpace: "nowrap" }} title="El servicio se devolvió en la asignación"><ui.Badge text={`Devuelto: ${motivo}`} color="amber" /></div> : null);

function Agenda({ zona, queue, offerBy, cfg, canEdit, ui, usuarios, onOpen, onReload, loading, db, persist, addAudit, session, onMsg, onError }) {
  const [busyDeshacer, setBusyDeshacer] = useState("");
  const [estado, setEstado] = useState("");
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const [q, setQ] = useState("");
  // Por defecto muestra los servicios del día (la fecha se toma al abrir la pantalla, así cambia cada día).
  const hoy = ui.todayISO();
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [now] = useState(() => new Date());
  const [valorDe, setValorDe] = useState(null); // oferta a la que se le completa el valor a cobrar

  const filas = useMemo(() => queue.map((c) => ({ c, o: offerBy.get(String(c.servicio)) || null })), [queue, offerBy]);
  // Técnico de cada fila: el del registro vivo de Carga; si no tiene (p. ej. quedó Pendiente aunque ya se realizó), el de la oferta y, por último, el que tuvo en el histórico de asignación.
  const tecName = useMemo(() => Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name])), [db.technicians]);
  const [tecHist, setTecHist] = useState({});
  const faltanTec = useMemo(() => [...new Set(filas.filter((r) => !r.c.tecnicoNombre && !r.c.retirado && !(r.o && (r.o.tecnico_id || r.o.sin_tecnico)) && (!desde || r.c.fechaProg >= desde) && (!hasta || r.c.fechaProg <= hasta)).map((r) => String(r.c.servicio)))].sort(), [filas, desde, hasta]);
  const faltanClave = faltanTec.join("|");
  useEffect(() => {
    if (!faltanTec.length) return undefined;
    let alive = true;
    T.tecnicosDeHistorico(faltanTec).then((m) => { if (alive) setTecHist(m); }).catch(() => {});
    return () => { alive = false; };
  }, [faltanClave]);
  const tecnicoDe = (r) => {
    if (r.c.tecnicoNombre) return { nombre: r.c.tecnicoNombre, deHistorico: false };
    if (r.o && r.o.sin_tecnico) return { nombre: "", deHistorico: false }; // "Sin técnico" no se le atribuye a nadie
    const id = (r.o && r.o.tecnico_id) || r.c.tecnicoId || tecHist[String(r.c.servicio)] || null;
    return { nombre: (id && tecName[id]) || "", deHistorico: !!id && !(r.o && r.o.tecnico_id) && !r.c.tecnicoId };
  };
  const devueltoPor = useDevoluciones(db.services, [...new Set(filas.filter((r) => !r.c.tecnicoNombre && !r.c.tecnicoId && !r.c.retirado && !(r.o && r.o.tecnico_id) && (!desde || r.c.fechaProg >= desde) && (!hasta || r.c.fechaProg <= hasta)).map((r) => String(r.c.servicio)))].sort());
  const estadoDe = (r) => (r.c.retirado ? "Retirado" : r.o ? r.o.estado : r.c.cerrado ? "Sin gestionar" : "Por llamar");
  const [rellamar, setRellamar] = useState(false); // lista de quienes hay que volver a llamar hoy, sin importar la fecha del servicio
  const paraRellamar = (r) => {
    if (r.c.retirado || !r.o || r.o.estado !== "Rellamar" || r.c.fechaProg < addDays(hoy, -7)) return false;
    const finDeHoy = new Date(now); finDeHoy.setHours(23, 59, 59, 999);
    return !r.o.proxima_llamada || new Date(r.o.proxima_llamada) <= finDeHoy;
  };
  const pendientesRellamar = filas.filter((r) => paraRellamar(r) && zona.pasa(r.c.departamento, depto, coord)).length;
  const verFechas = (a, b) => { setRellamar(false); setDesde(a); setHasta(b); };
  // Deshacer un retiro hecho desde la llamada (o desde Gestión preventiva): el servicio vuelve a la asignación como estaba y se avisa de nuevo a quienes asignan.
  const deshacer = async (c) => {
    setBusyDeshacer(c.servicio); onError(""); onMsg("");
    try {
      const ids = new Set(c.registros || []);
      const nuevos = new Map(P.devolverRegistros(db.services.filter((s) => ids.has(s.id))).map((s) => [s.id, s]));
      const ok = await persist(addAudit({ ...db, services: db.services.map((s) => nuevos.get(s.id) || s) }, { userId: session.id, action: "Instalación de TV: devuelto a la asignación", record: c.servicio, oldValue: (c.retirado && c.retirado.resultado) || "-", newValue: "En asignación" }));
      if (!ok) throw new Error("No se pudo devolver el servicio a la asignación. Intenta de nuevo.");
      await P.registrarLlamada({ servicio: String(c.servicio), fecha_servicio: c.fechaProg, resultado: "Revertido", nota: "Se deshizo el retiro hecho desde Instalación de TV", cliente: c.cliente || null, telefono: c.telefonoTxt || null, technician_id: c.tecnicoId || null, technician_name: c.tecnicoNombre || null,
        departamento: c.departamento || null, ciudad: c.ciudad || null, productos: c.productos.join(" | ").slice(0, 500), alerta: true, created_by_name: session.name });
      onMsg(`Servicio ${c.servicio} devuelto a la asignación.`);
      await onReload();
    } catch (e) { onError(e.message); }
    setBusyDeshacer("");
  };
  const sinValor = (r) => r.o && ["Aceptó", "Indeciso"].includes(r.o.estado) && !(Number(r.o.valor_total) > 0);
  const vencida = (r) => r.o && r.o.estado === "Rellamar" && r.o.proxima_llamada && new Date(r.o.proxima_llamada) <= now;
  const deptos = useMemo(() => [...new Set(queue.map((c) => c.departamento).filter(Boolean))].sort(), [queue]);

  // Los contadores siguen las fechas, el departamento y la búsqueda (no el filtro de estado); la tabla además filtra por estado.
  const enRango = filas.filter((r) => zona.pasa(r.c.departamento, depto, coord)
    && (rellamar ? paraRellamar(r) : q.trim() ? true : (!desde || r.c.fechaProg >= desde) && (!hasta || r.c.fechaProg <= hasta))
    && (!q.trim() || `${r.c.servicio} ${r.c.cliente} ${r.c.telefonoTxt} ${r.c.direccion} ${(r.c.tipoArmado || []).join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  // Se buscó un número de servicio que no está en la agenda: se explica por qué.
  const numeroBuscado = /^\d{5,}$/.test(q.trim()) && !filas.some((r) => String(r.c.servicio).includes(q.trim())) ? q.trim() : "";
  const vis = enRango.filter((r) => !estado || estadoDe(r) === estado)
    .sort((a, b) => {
      const rank = (r) => (r.c.retirado ? 4 : vencida(r) ? 0 : !r.o ? 1 : r.o.estado === "Rellamar" ? 2 : 3);
      return rank(a) - rank(b) || (rank(a) === 2 ? String(a.o.proxima_llamada).localeCompare(String(b.o.proxima_llamada)) : String(a.c.fechaProg).localeCompare(String(b.c.fechaProg))) || String(a.c.servicio).localeCompare(String(b.c.servicio));
    });

  const n = (f) => enRango.filter(f).length;
  const aceptados = enRango.filter((r) => r.o && r.o.estado === "Aceptó");
  // Objetivos (Maestros → Instalación de TV) con su avance, sobre los servicios del rango y filtros de arriba.
  const obj = cfg.objetivos || {};
  const llamados = n((r) => r.o && r.o.intentos > 0);
  const contactados = n((r) => r.o && ["Aceptó", "Indeciso", "No aceptó"].includes(r.o.estado));
  // Concreción = (aceptaron + indecisos) ÷ total de gestiones; cada cliente con oferta en el rango es una gestión.
  const gestiones = n((r) => !!r.o);
  const concretados = n((r) => r.o && ["Aceptó", "Indeciso"].includes(r.o.estado));
  const contPct = llamados ? (contactados / llamados) * 100 : 0;
  const concPct = gestiones ? (concretados / gestiones) * 100 : 0;
  return (
    <div>
      {n(sinValor) > 0 && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {n(sinValor)} cliente(s) que aceptaron o quedaron indecisos no tienen valor a cobrar. Registra las pulgadas o el valor ("Completar valor"): sin eso el recaudo no es real.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px,1fr))", gap: 12, marginBottom: 14 }}>
        <ObjetivoCard titulo="Contactabilidad" actual={llamados ? pct1(contPct) : "-"} meta={`${pct1(obj.contactabilidad)}`} avance={llamados ? T.avanceObjetivo(contPct, obj.contactabilidad) : null} sub={`${contactados} contactados de ${llamados} llamados`} />
        <ObjetivoCard titulo="Concreción" actual={gestiones ? pct1(concPct) : "-"} meta={`${pct1(obj.concrecion)}`} avance={gestiones ? T.avanceObjetivo(concPct, obj.concrecion) : null} sub={`${concretados} (aceptaron + indecisos) de ${gestiones} gestiones`} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Por llamar" value={n((r) => !r.o && !r.c.retirado && !r.c.cerrado)} accent />
        <ui.StatCard label="Rellamar" value={n((r) => r.o && r.o.estado === "Rellamar")} sub={`${n(vencida)} ya vencidas`} />
        <ui.StatCard label="Aceptaron" value={aceptados.length} sub={T.fmtCOP(aceptados.reduce((s, r) => s + valorACobrar(r.o), 0))} />
        <ui.StatCard label="Indecisos" value={n((r) => r.o && r.o.estado === "Indeciso")} sub="los conversa el técnico" />
        <ui.StatCard label="No aceptaron" value={n((r) => r.o && r.o.estado === "No aceptó")} />
        <ui.StatCard label="No contactados" value={n((r) => r.o && r.o.estado === "No contactado")} />
      </div>

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 230 }} placeholder="Buscar servicio, cliente, teléfono..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="amg-select" style={{ width: 160 }} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>{["Por llamar", "Rellamar", "Aceptó", "Indeciso", "No aceptó", "No contactado", "Retirado", "Sin gestionar"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <FiltrosZona zona={zona} depto={depto} setDepto={setDepto} coord={coord} setCoord={setCoord} deptos={deptos} />
        <label style={{ fontSize: 12.5 }}>Servicio desde <input type="date" className="amg-input" style={{ width: 145 }} value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input" style={{ width: 145 }} value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
        <button className="amg-btn" onClick={() => verFechas(addDays(hoy, -1), addDays(hoy, -1))}>Ayer</button>
        <button className="amg-btn" onClick={() => verFechas(hoy, hoy)}>Hoy</button>
        <button className="amg-btn" onClick={() => verFechas(addDays(hoy, 1), addDays(hoy, 1))}>Mañana</button>
        <button className="amg-btn" onClick={() => verFechas("", "")}>Todas las fechas</button>
        <button className={`amg-btn amg-tv-rellamar ${rellamar ? "primary" : ""}`} title="Clientes que no contestaron y hay que volver a llamar hoy (servicios de la última semana en adelante)" style={!rellamar && pendientesRellamar ? { borderColor: "var(--accent)", color: "var(--accent)", fontWeight: 600 } : undefined} onClick={() => { setEstado(""); setRellamar(!rellamar); }}><Phone size={12} /> Para rellamar ({pendientesRellamar})</button>
        <button className="amg-btn" onClick={onReload} disabled={loading}>{loading ? "Actualizando..." : "Actualizar"}</button>
      </div>

      {q.trim() && !rellamar && <div style={{ fontSize: 11.5, color: "var(--text-faint)", margin: "-6px 0 8px" }}>Al buscar se muestran todas las fechas.</div>}
      {numeroBuscado && <div className="amg-alert danger amg-tv-no-esta" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> El servicio <b>{numeroBuscado}</b> no está en la agenda: {T.porQueNoEsta(db.services, cfg, numeroBuscado)}</div>}
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Servicio</th><th>Cliente</th><th>Teléfonos</th><th>Ciudad</th><th>Panel / centro</th><th title="TIPOARMADO de la base de Jamar">TIPOARMADO</th><th>Fecha serv.</th><th>Técnico</th><th>Estado</th><th>Int.</th><th>Próxima llamada</th><th>Valor</th><th></th></tr></thead>
          <tbody>
            {vis.map((r) => (
              <tr key={r.c.servicio} style={vencida(r) ? { background: "rgba(192,70,58,0.06)" } : undefined}>
                <td className="amg-mono">{r.c.servicio}</td>
                <td>{r.c.cliente}</td>
                <td className="amg-mono" style={{ fontSize: 11.5 }}>{r.c.telefonos.join(" · ") || "-"}</td>
                <td>{r.c.ciudad}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{r.c.departamento}</div></td>
                <td style={{ width: 240, minWidth: 200 }}><div style={{ whiteSpace: "normal", lineHeight: 1.3, wordBreak: "break-word" }}>{r.c.productos.join(" · ")}</div></td>
                <td style={{ fontSize: 11.5 }}>{(r.c.tipoArmado || []).join(" · ") || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(r.c.fechaProg)}</td>
                <td>{(() => { const t = tecnicoDe(r); return t.nombre ? <span title={t.deHistorico ? "Según el histórico de asignación (el servicio sigue sin técnico en Asignación)" : undefined}>{t.nombre}</span> : <><span style={{ color: "var(--text-faint)" }}>sin asignar</span><Devuelto ui={ui} motivo={devueltoPor(r.c.servicio)} /></>; })()}</td>
                <td><ui.Badge text={estadoDe(r)} color={ESTADO_COLOR[estadoDe(r)] || "gray"} />{r.o && r.o.gestion_en_casa && <div style={{ fontSize: 10.5, color: "var(--accent)" }}>gestionado en casa</div>}{r.c.cerrado && <div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>servicio cerrado</div>}{vencida(r) && <div style={{ fontSize: 10.5, color: "var(--red)" }}>rellamada vencida</div>}{r.c.retirado && <div style={{ fontSize: 10.5, color: "var(--red)" }}>{P.TEXTO_RESULTADO[r.c.retirado.resultado] || r.c.retirado.resultado} · fuera de la asignación</div>}</td>
                <td className="amg-mono">{r.o ? r.o.intentos : 0}</td>
                <td className="amg-mono" style={{ fontSize: 11.5 }}>{r.o && r.o.proxima_llamada ? fmtHora(r.o.proxima_llamada) : "-"}</td>
                <td className="amg-mono">{r.o && r.o.valor_total ? <>{T.fmtCOP(valorACobrar(r.o))}{r.o.descuento_cliente ? <div style={{ fontSize: 10.5, color: "var(--accent)" }}>con descuento</div> : null}</> : sinValor(r) ? <span style={{ color: "var(--red)" }}>Falta valor</span> : "-"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{r.c.retirado
                  ? (canEdit ? <button className="amg-btn" style={{ padding: "3px 10px" }} disabled={busyDeshacer === r.c.servicio} title="Devuelve el servicio a la asignación del día" onClick={() => deshacer(r.c)}>{busyDeshacer === r.c.servicio ? "Devolviendo..." : "Deshacer"}</button> : null)
                  : <button className="amg-btn primary" style={{ padding: "3px 10px" }} onClick={() => onOpen(r.c)}><Phone size={12} /> {r.o ? "Gestionar" : "Llamar"}</button>}
                  {sinValor(r) && canEdit && <button className="amg-btn" style={{ padding: "3px 8px", marginLeft: 4, color: "var(--red)" }} title="Registrar las pulgadas o el valor a cobrar, sin hacer una llamada nueva" onClick={() => setValorDe(r)}>Completar valor</button>}</td>
              </tr>
            ))}
            {vis.length === 0 && <tr><td colSpan={13} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>No hay servicios con panel de TV, centro de entretenimiento o mesa flotante para estos filtros. {desde || hasta ? "Por defecto se muestran los del día: usa \"Mañana\" o \"Todas las fechas\" para ver otros. " : ""}Aparecen cuando cargas la base en Asignación (paso 1) y quedan Pendientes o En gestión.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>
        Primero van las rellamadas vencidas, luego los que faltan por llamar (por fecha de servicio) y después el resto. Entran los productos de la línea {cfg.linea} con sublínea {cfg.sublineas.join(" / ").toLowerCase()}.
      </div>
      {valorDe && <ValorModal offer={valorDe.o} zona={valorDe.c.zona} departamento={valorDe.c.departamento || valorDe.o.departamento} cfg={cfg} ui={ui} onClose={() => setValorDe(null)} onSaved={async () => { setValorDe(null); await onReload(); }} />}
    </div>
  );
}

// Completa el valor a cobrar de una oferta que quedó sin él (pulgadas o valor), sin registrar una llamada nueva.
function ValorModal({ offer, zona, departamento, cfg: cfgBase, ui, onClose, onSaved }) {
  const est = useEstrato(zona, offer, departamento, cfgBase);
  const cfg = T.cfgEstrato(cfgBase, est.estrato);
  const defs = T.accionesDisponibles(cfg, offer);
  const [tvs, setTvs] = useState(() => T.tvsDeOferta(offer));
  const [valorEd, setValorEd] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const precio = T.calcPrecioTvs({ ...cfg, acciones: defs }, tvs);
  const valor = valorEd === null ? precio.total : valorEd;
  const guardar = async () => {
    setError("");
    if (avisoEstrato(est)) return setError(avisoEstrato(est));
    const falta = T.tvSinPulgadas(tvs);
    if (falta) return setError(`Escribe las pulgadas del televisor ${falta}, o quítalo.`);
    if (!(Number(tvs[0].pulgadas) > 0) && !(Number(valor) > 0)) return setError("Escribe las pulgadas del TV o el valor a cobrar.");
    if (!(Number(valor) > 0)) return setError("El valor a cobrar debe ser mayor a cero.");
    setBusy(true);
    try {
      await T.actualizarOferta(offer.id, { ...T.camposTvs(cfg, offer, tvs), ...(est.fijo ? {} : { estrato: est.estrato }), valor_total: Number(valor), ...(T.esParticular(offer.servicio) ? {} : { tiempo_min: T.minutosOferta(cfg, offer, tvs, offer.estado) }) });
      await onSaved();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <ui.Modal title={`Completar valor · Servicio ${offer.servicio}`} onClose={busy ? () => {} : onClose} width={620}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={busy} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar valor"}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>{offer.cliente} · <ui.Badge text={offer.estado} color={ESTADO_COLOR[offer.estado]} /></div>
      <TarifaEstrato est={est} cfg={cfg} style={{ marginBottom: 10 }} />
      <TvLista lista={tvs} cfg={cfg} defs={defs} onChange={(l) => { setTvs(l); setValorEd(null); }} />
      <div style={{ marginTop: 10, maxWidth: 260 }}>
        <div><label className="amg-label">Valor a cobrar *</label><input type="number" min="0" className="amg-input amg-mono" value={valor || ""} onChange={(e) => setValorEd(e.target.value === "" ? "" : Number(e.target.value))} />
          <div style={{ fontSize: 11, color: "var(--text-faint)" }}>Calculado: {T.fmtCOP(precio.total)}</div></div>
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

/* ------------------------------ Llamada guiada ------------------------------ */

export function LlamadaModal({ cand, offer, cfg: cfgBase, session, canEdit, ui, usuarios, db, persist, addAudit, onClose, onSaved, conEjecucion = false }) {
  const est = useEstrato(cand.zona, offer, cand.departamento, cfgBase);
  const cfg = T.cfgEstrato(cfgBase, est.estrato); // tarifas del estrato del barrio: precio, guion y lo que se guarda
  const vacio = { telefono: cand.telefonos[0] || "", resultado: "", decision: "", tvs: T.tvsDeOferta(offer),
    valorEditado: null, descuento: !!(offer && offer.descuento_cliente), objecion: "", nota: "", proxima: "", pagaria: "", pagariaOtra: "" };
  const [f, setF] = useState(vacio);
  const [paso, setPaso] = useState(0);
  const [historial, setHistorial] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (offer) T.loadCallsOfOffer(offer.id).then(setHistorial).catch(() => {}); }, [offer && offer.id]);

  const defsAcciones = T.accionesDisponibles(cfg, offer);
  const precio = T.calcPrecioTvs({ ...cfg, acciones: defsAcciones }, f.tvs);
  const valor = f.valorEditado === null ? precio.total : f.valorEditado;
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const sub = (t) => String(t || "").replace(/\{cliente\}/g, cand.cliente || "cliente").replace(/\{valorMenor\}/g, T.fmtCOP(cfg.valorMenor)).replace(/\{valorMayor\}/g, T.fmtCOP(cfg.valorMayor)).replace(/\{umbral\}/g, cfg.umbralPulgadas);
  const PASOS = [{ t: "1 · Apertura", txt: sub(cfg.guion.apertura) }, { t: "2 · Oferta del servicio", txt: sub(cfg.guion.oferta) }, { t: "3 · Cierre y pago", txt: sub(cfg.guion.cierre) + (cfg.cuenta ? `\n\nCuenta para transferencia: ${cfg.cuenta}` : "") }];
  const contacto = f.resultado === "Contactado";
  // La gestión puede ser una llamada o el técnico en casa del cliente (que también puede haberla instalado de una vez).
  const [enCasa, setEnCasa] = useState(false);
  const [tecCasa, setTecCasa] = useState(() => (offer && offer.tecnico_id) || cand.tecnicoId || "");
  const [yaInstalada, setYaInstalada] = useState(true);
  const tecnicosCampo = (db.technicians || []).filter((t) => (t.category !== "Administrativo" && t.status === "Activo") || t.id === tecCasa).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const cambiarCanal = (casa) => { setEnCasa(casa); setError(""); set(casa ? { resultado: "Contactado", decision: f.decision === "Indeciso" ? "" : f.decision, proxima: "" } : { resultado: "", decision: "" }); };
  const respuesta = (cfg.objeciones.find((o) => o.objecion === f.objecion) || {}).respuesta;
  // A quien no acepta porque lo hace por su cuenta se le pregunta cuánto pagaría (sql/113).
  const preguntaPagaria = contacto && f.decision === "No aceptó" && plano(f.objecion) === "LO HAGO YO MISMO";

  const retira = RETIRA_TV[f.resultado] || ""; // Cliente cancela / Cliente arma: retiran el servicio de la asignación
  const setResultado = (r) => set({ resultado: r, decision: r === "Contactado" ? f.decision : "", proxima: r !== "Contactado" && !RETIRA_TV[r] && !f.proxima ? toLocalInput(T.proximaPorDefecto(cfg)) : (RETIRA_TV[r] ? "" : f.proxima) });

  // Cliente cancela / Cliente arma: igual que en Gestión preventiva, el servicio sale de la asignación (sus registros de Carga quedan cancelados con la causal PREVENTIVA) y se avisa a quienes asignan.
  const retirar = async () => {
    setBusy(true);
    try {
      const ids = new Set(cand.registros || []);
      const actuales = (db.services || []).filter((s) => ids.has(s.id));
      if (!actuales.length) throw new Error("No encontré los registros de este servicio en la asignación. Actualiza la pantalla e intenta de nuevo.");
      if (actuales.some((s) => s.finalizedAt)) throw new Error("Ese servicio ya se finalizó en Carga: no se puede retirar.");
      const nuevos = new Map(P.retirarRegistros(actuales, { resultado: retira, nuevaFecha: "", nota: f.nota.trim(), usuario: session.name }).map((s) => [s.id, s]));
      const ok = await persist(addAudit({ ...db, services: db.services.map((s) => nuevos.get(s.id) || s) }, { userId: session.id, action: `Instalación de TV: ${P.TEXTO_RESULTADO[retira]}`, record: cand.servicio, oldValue: "En asignación", newValue: P.CAUSAL_PREVENTIVA[retira] }));
      if (!ok) throw new Error("No se pudo retirar el servicio de la asignación. Intenta de nuevo.");
      const tec = (db.technicians || []).find((t) => t.id === cand.tecnicoId);
      try {
        await P.registrarLlamada({ servicio: String(cand.servicio), fecha_servicio: cand.fechaProg, resultado: retira, causal: P.CAUSAL_PREVENTIVA[retira] || null, nueva_fecha: null, nota: `${f.nota.trim() ? `${f.nota.trim()} · ` : ""}Desde la llamada de Instalación de TV`, cliente: cand.cliente || null, telefono: f.telefono || cand.telefonoTxt || null,
          technician_id: cand.tecnicoId || null, technician_name: (tec && tec.name) || cand.tecnicoNombre || null, departamento: cand.departamento || null, ciudad: cand.ciudad || null, productos: cand.productos.join(" | ").slice(0, 500), alerta: true, created_by_name: session.name });
      } catch (e) { throw new Error(`El servicio ya se retiró de la asignación, pero no se pudo registrar el aviso: ${e.message}`); }
      onSaved(`Servicio ${cand.servicio}: ${P.TEXTO_RESULTADO[retira].toLowerCase()}. Se retiró de la asignación y se avisó a quienes asignan.`);
    } catch (e) { setError(e.message); setBusy(false); }
  };

  const guardar = async () => {
    setError("");
    if (!f.resultado) return setError("Elige el resultado de la llamada.");
    if (retira) return retirar();
    if (enCasa && !tecCasa) return setError("Elige el técnico que gestionó en casa del cliente.");
    if (contacto && !f.decision) return setError("Elige qué respondió el cliente: Aceptó, Indeciso o No aceptó.");
    if (contacto && (f.decision === "Aceptó" || f.decision === "Indeciso") && avisoEstrato(est)) return setError(avisoEstrato(est));
    const falta = (f.decision === "Aceptó" || f.decision === "Indeciso") ? T.tvSinPulgadas(f.tvs) : 0;
    if (contacto && falta) return setError(`Escribe las pulgadas del televisor ${falta}, o quítalo.`);
    if (f.decision === "Aceptó" && !(Number(f.tvs[0].pulgadas) > 0)) return setError("Escribe las pulgadas del TV para calcular el valor.");
    // Sin pulgadas o valor no hay recaudo real: un indeciso también debe quedar con un valor a cobrar.
    if (f.decision === "Indeciso" && !(Number(f.tvs[0].pulgadas) > 0) && !(Number(valor) > 0)) return setError("Para un cliente indeciso registra las pulgadas del TV o el valor a cobrar: sin eso el recaudo no es real.");
    if ((f.decision === "Aceptó" || f.decision === "Indeciso") && !(Number(valor) > 0)) return setError("El valor a cobrar debe ser mayor a cero.");
    if (f.decision === "No aceptó" && !f.objecion) return setError("Elige la objeción principal del cliente.");
    let dispuesto = null;
    if (preguntaPagaria) {
      if (f.pagariaOtra) dispuesto = { respuesta: f.pagariaOtra, valor: null };
      else if (f.pagaria === "") return setError("Pregúntele cuánto estaría dispuesto a pagar y escriba el valor, o marque la respuesta que dio.");
      else if (!(Number(f.pagaria) >= 1000)) return setError("Escribe el valor completo, por ejemplo 50000.");
      else dispuesto = { respuesta: "Dio un valor", valor: Math.round(Number(f.pagaria)) };
    }
    setBusy(true);
    try {
      const nombreTec = (tecnicosCampo.find((t) => t.id === tecCasa) || {}).name || "";
      const guardada = await T.registrarLlamada({
        cand, offer, cfg, session,
        llamada: { telefono: enCasa ? "" : f.telefono, resultado: f.resultado, decision: contacto ? f.decision : null, objecion: f.objecion, nota: enCasa ? `Gestionado por el técnico en casa del cliente (${nombreTec})${f.nota.trim() ? ` · ${f.nota.trim()}` : ""}` : f.nota.trim(), proxima: f.proxima ? new Date(f.proxima).toISOString() : null, dispuesto, ...(enCasa ? { enCasa: { tecnicoId: tecCasa } } : {}) },
        datos: contacto && (f.decision === "Aceptó" || f.decision === "Indeciso") ? { tvs: f.tvs, valorTotal: valor, formaPago: f.decision === "Aceptó" ? "Transferencia" : null, descuentoCliente: f.descuento, ...(est.fijo ? {} : { estrato: est.estrato }) } : null,
      });
      onSaved(`${enCasa ? "Gestión en casa registrada" : "Llamada registrada"}: ${cand.cliente} · ${contacto ? f.decision : f.resultado}.`, enCasa && conEjecucion && yaInstalada && f.decision === "Aceptó" ? { ejecutar: guardada } : undefined);
    } catch (e) { setError(e.message); setBusy(false); }
  };

  // WhatsApp al cliente: según lo que respondió en esta llamada o, si se vuelve a abrir, según como quedó la oferta.
  const respuestaWsp = f.resultado ? (contacto ? f.decision : "") : (offer && ["Aceptó", "Indeciso", "No aceptó"].includes(offer.estado) ? offer.estado : "");
  const valorCliente = f.resultado ? (Number(valor) > 0 ? valorACobrar({ valor_total: valor, descuento_cliente: f.descuento, televisores: f.tvs }) : 0) : (offer && Number(offer.valor_total) > 0 ? valorACobrar(offer) : 0);

  return (
    <ui.Modal title={`Gestión de llamada · Servicio ${cand.servicio}`} onClose={busy ? () => {} : onClose} width={980}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Cerrar</button>
        <button className="amg-btn primary" disabled={busy || !canEdit} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : enCasa ? "Guardar gestión" : "Guardar llamada"}</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) minmax(360px, 1.3fr)", gap: 16, fontSize: 13 }}>
        {/* Cliente */}
        <div>
          <div className="amg-card" style={{ padding: 12, marginBottom: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{cand.cliente}</div>
            <div style={{ color: "var(--text-dim)", margin: "4px 0 8px" }}>{cand.direccion} · {cand.barrio ? cand.barrio + " · " : ""}{cand.ciudad} ({cand.departamento})</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
              {cand.telefonos.length ? cand.telefonos.map((t) => <a key={t} className="amg-btn" style={{ textDecoration: "none", padding: "3px 10px" }} href={`tel:${t}`}><Phone size={12} /> {t}</a>) : <span style={{ color: "var(--red)" }}>Sin teléfono</span>}
            </div>
            <TarifaEstrato est={est} cfg={cfg} style={{ marginBottom: 8 }} />
            <div><b>Producto:</b> {cand.productos.join(" · ")}</div>
            <div><b>Servicio de armado:</b> {ui.fmtDate(cand.fechaProg)} · {cand.tecnicoNombre ? `técnico ${cand.tecnicoNombre}` : "técnico sin asignar"}</div>
            {offer && <div style={{ marginTop: 6 }}><ui.Badge text={offer.estado} color={ESTADO_COLOR[offer.estado]} /> <span style={{ color: "var(--text-faint)", fontSize: 12 }}>{offer.intentos} intento(s){offer.gestor_id ? ` · último: ${usuarios[offer.gestor_id] || "-"}` : ""}</span></div>}
          </div>

          {historial.length > 0 && (
            <div className="amg-card" style={{ padding: 12, marginBottom: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Historial de llamadas</div>
              {historial.map((h) => (
                <div key={h.id} style={{ fontSize: 12, padding: "4px 0", borderTop: "1px solid var(--border)" }}>
                  <span className="amg-mono">{fmtHora(h.called_at)}</span> · {usuarios[h.gestor_id] || "-"} · <b>{h.resultado}{h.decision ? ` → ${h.decision}` : ""}</b>{h.telefono ? ` · ${h.telefono}` : ""}
                  {h.objecion ? ` · objeción: ${h.objecion}` : ""}{h.dispuesto_respuesta ? ` · ${h.dispuesto_respuesta === "Dio un valor" ? `pagaría ${T.fmtCOP(h.dispuesto_pagar)}` : h.dispuesto_respuesta}` : ""}{h.nota ? <div style={{ color: "var(--text-dim)" }}>{h.nota}</div> : null}
                </div>
              ))}
            </div>
          )}

          <div className="amg-card" style={{ padding: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Manejo de objeciones</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {cfg.objeciones.map((o) => <button key={o.objecion} className={`amg-btn ${f.objecion === o.objecion ? "primary" : ""}`} style={{ padding: "3px 8px", fontSize: 12 }} onClick={() => set({ objecion: f.objecion === o.objecion ? "" : o.objecion })}>{o.objecion}</button>)}
            </div>
            {respuesta ? <div style={{ ...warnBox, padding: 10, borderRadius: 6, lineHeight: 1.5 }}><b>Respuesta sugerida:</b> {respuesta}</div> : <div style={{ fontSize: 12, color: "var(--text-faint)" }}>Toca la objeción que ponga el cliente para ver cómo responderla.</div>}
          </div>
        </div>

        {/* Guion + resultado */}
        <div>
          <div className="amg-card" style={{ padding: 12, marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
              {PASOS.map((p, i) => <button key={p.t} className={`amg-btn ${paso === i ? "primary" : ""}`} style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setPaso(i)}>{p.t}</button>)}
            </div>
            <div style={{ lineHeight: 1.6, whiteSpace: "pre-wrap", background: "var(--panel-2)", padding: 12, borderRadius: 6 }}>«{PASOS[paso].txt}»</div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8, gap: 6 }}>
              <button className="amg-btn" disabled={paso === 0} onClick={() => setPaso(paso - 1)}>← Anterior</button>
              <button className="amg-btn" disabled={paso === PASOS.length - 1} onClick={() => setPaso(paso + 1)}>Siguiente →</button>
            </div>
          </div>

          <div className="amg-card" style={{ padding: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Resultado de la gestión</div>
            <label className="amg-label">¿Cómo se gestionó?</label>
            <div className="amg-tv-canal" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              <button type="button" className={`amg-btn ${!enCasa ? "primary" : ""}`} onClick={() => enCasa && cambiarCanal(false)}><Phone size={12} /> Llamada telefónica</button>
              <button type="button" className={`amg-btn ${enCasa ? "primary" : ""}`} onClick={() => !enCasa && cambiarCanal(true)}>Técnico en casa del cliente</button>
            </div>
            {enCasa && (
              <div style={{ marginBottom: 10 }}><label className="amg-label">Técnico que lo gestionó *</label>
                <select className="amg-select amg-tv-tec-casa" style={{ width: 280 }} value={tecCasa} onChange={(e) => setTecCasa(e.target.value)}><option value="">Seleccionar...</option>{tecnicosCampo.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
            )}
            {!enCasa && cand.telefonos.length > 1 && (
              <div style={{ marginBottom: 8 }}><label className="amg-label">Teléfono marcado</label>
                <select className="amg-select" style={{ width: 200 }} value={f.telefono} onChange={(e) => set({ telefono: e.target.value })}>{cand.telefonos.map((t) => <option key={t}>{t}</option>)}</select></div>
            )}
            {!enCasa && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {[...RESULTADOS_NO_CONTACTO, "Contactado"].map((r) => <button key={r} className={`amg-btn ${f.resultado === r ? "primary" : ""}`} onClick={() => setResultado(r)}>{r}</button>)}
              {!cand.cerrado && <span style={{ borderLeft: "1px solid var(--border)", margin: "0 4px" }} />}
              {!cand.cerrado && Object.keys(RETIRA_TV).map((r) => <button key={r} className={`amg-btn ${f.resultado === r ? "primary" : ""}`} style={f.resultado === r ? undefined : { color: "var(--red)", borderColor: "var(--red)" }} title="Retira el servicio de la asignación y avisa a quienes asignan (como en Gestión preventiva)" onClick={() => setResultado(r)}>{r}</button>)}
            </div>}

            {retira && (
              <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> Al guardar, el servicio sale de la asignación del {ui.fmtDate(cand.fechaProg)} (queda cancelado en Carga con la causal <b>{P.CAUSAL_PREVENTIVA[retira]}</b>), no se registra oferta de TV y se avisa a quienes asignan. Lo puedes deshacer desde la agenda.</div>
            )}

            {f.resultado && !contacto && !retira && (
              <div>
                <label className="amg-label">Volver a llamar el {f.resultado === "Número errado" ? "(prueba con otro teléfono)" : ""}</label>
                <input type="datetime-local" className="amg-input" style={{ width: 230 }} value={f.proxima} onChange={(e) => set({ proxima: e.target.value })} />
                <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>Después de {cfg.maxIntentos} intentos sin contacto queda como "No contactado".</div>
              </div>
            )}

            {contacto && (
              <div>
                <label className="amg-label">¿Qué respondió el cliente?</label>
                <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                  {[["Aceptó", "green"], ["Indeciso", "blue"], ["No aceptó", "red"]].filter(([d]) => !enCasa || d !== "Indeciso").map(([d]) => <button key={d} className={`amg-btn ${f.decision === d ? "primary" : ""}`} onClick={() => set({ decision: d })}>{d === "Indeciso" ? "Indeciso (lo conversa el técnico en casa)" : d}</button>)}
                </div>

                {(f.decision === "Aceptó" || f.decision === "Indeciso") && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <TvLista lista={f.tvs} cfg={cfg} defs={defsAcciones} onChange={(tvs) => set({ tvs, valorEditado: null })}
                        nota={f.decision === "Indeciso" ? <span style={{ fontWeight: 400, color: "var(--text-faint)" }}>(o escribe el valor)</span> : null} />
                    </div>
                    <div><label className="amg-label">Valor a cobrar *</label>
                      <input type="number" min="0" className="amg-input amg-mono" value={valor || ""} onChange={(e) => set({ valorEditado: e.target.value === "" ? "" : Number(e.target.value) })} />
                      <div style={{ fontSize: 11, color: "var(--text-faint)" }}>Calculado: {T.fmtCOP(precio.total)}{f.valorEditado !== null && f.valorEditado !== precio.total ? <span style={{ color: "var(--accent)", cursor: "pointer", marginLeft: 6 }} onClick={() => set({ valorEditado: null })}>restablecer</span> : null}</div></div>
                    <div><label className="amg-label">Forma de pago</label>
                      <input className="amg-input amg-forma-pago" value="Transferencia" readOnly disabled />
                      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>No se recibe efectivo. Envía la cuenta: {cfg.cuenta}</div></div>
                    <label className="amg-descuento-llamada" style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "center" }}>
                      <input type="checkbox" checked={f.descuento} onChange={(e) => set({ descuento: e.target.checked })} /> Aplica descuento ({T.fmtCOP(descuentoAlCliente({ televisores: f.tvs }))}{f.tvs.length > 1 ? `: ${T.fmtCOP(DESCUENTO_CLIENTE)} por televisor` : ""})
                      {f.descuento && Number(valor) > 0 ? <b>· el cliente paga {T.fmtCOP(valorACobrar({ valor_total: valor, descuento_cliente: true, televisores: f.tvs }))}</b> : null}
                    </label>
                    <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "var(--text-dim)" }}>Suma <b>{T.minutosOferta(cfg, offer, f.tvs, f.decision)} min</b> a la ruta del técnico.</div>
                  </div>
                )}

                {f.decision === "No aceptó" && (
                  <div>
                    <label className="amg-label">Objeción principal *</label>
                    <select className="amg-select" value={f.objecion} onChange={(e) => set({ objecion: e.target.value })}>
                      <option value="">Seleccionar...</option>{cfg.objeciones.map((o) => <option key={o.objecion}>{o.objecion}</option>)}<option>Otra</option>
                    </select>
                    {preguntaPagaria && (
                      <div className="amg-tv-pagaria" style={{ ...warnBox, padding: 10, borderRadius: 8, marginTop: 10 }}>
                        <div style={{ marginBottom: 8 }}>Pregúntele: <b>«¿Cuánto estaría dispuesto a pagar para que se lo dejemos instalado?»</b></div>
                        <label className="amg-label">Valor que dijo *</label>
                        <input type="number" min="0" className="amg-input amg-mono" style={{ width: 200 }} placeholder="Ej. 50000" value={f.pagaria} onChange={(e) => set({ pagaria: e.target.value, pagariaOtra: "" })} />
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                          {["No pagaría nada", "No quiso decir"].map((r) => <button key={r} type="button" className={`amg-btn ${f.pagariaOtra === r ? "primary" : ""}`} style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => set({ pagariaOtra: f.pagariaOtra === r ? "" : r, pagaria: "" })}>{r}</button>)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {f.decision === "Indeciso" && (
                  <div style={{ marginTop: 10 }}><label className="amg-label">Volver a llamar (opcional)</label>
                    <input type="datetime-local" className="amg-input" style={{ width: 230 }} value={f.proxima} onChange={(e) => set({ proxima: e.target.value })} /></div>
                )}
              </div>
            )}

            {enCasa && conEjecucion && f.decision === "Aceptó" && (
              <label className="amg-tv-ya-instalada" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
                <input type="checkbox" checked={yaInstalada} onChange={(e) => setYaInstalada(e.target.checked)} /> Ya quedó instalada: registrar el resultado y el cobro al guardar
              </label>
            )}

            {!enCasa && respuestaWsp && (
              <WhatsappCliente key={respuestaWsp} respuesta={respuestaWsp} cfg={cfg} ui={ui} cliente={cand.cliente} telefono={f.telefono || cand.telefonos[0]}
                valor={valorCliente ? T.fmtCOP(valorCliente) : ""} fecha={cand.fechaProg ? ui.fmtDate(cand.fechaProg) : ""} />
            )}

            <div style={{ marginTop: 10 }}><label className="amg-label">Observación</label>
              <textarea className="amg-textarea" rows={2} value={f.nota} onChange={(e) => set({ nota: e.target.value })} /></div>
            {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
          </div>
        </div>
      </div>
    </ui.Modal>
  );
}

// Mensaje de WhatsApp al cliente con el catálogo. WhatsApp no permite adjuntar archivos por enlace: va el enlace en el texto y un botón para descargar el PDF y adjuntarlo a mano.
function WhatsappCliente({ respuesta, cfg, cliente, telefono, valor, fecha }) {
  const catalogo = enlaceCatalogo(cfg.catalogo);
  const sugerido = mensajeCliente((cfg.mensajesWsp || {})[respuesta], { cliente, valor, fecha, catalogo, cuentas: cuentasDePago(null, cfg.datosPago) });
  const [editado, setEditado] = useState(null); // lo que la persona ajustó antes de enviar
  const texto = editado === null ? sugerido : editado;
  const numero = telefonoWsp(telefono);
  // El cuadro crece con el mensaje: si quedara cortado, parecería que el catálogo (al final) no va.
  const caja = useRef(null);
  useLayoutEffect(() => { const e = caja.current; if (e) { e.style.height = "auto"; e.style.height = `${e.scrollHeight + 2}px`; } }, [texto]);
  return (
    <div className="amg-wsp-cliente" style={{ marginTop: 12, border: "1px solid rgba(63,157,110,0.4)", background: "rgba(63,157,110,0.08)", borderRadius: 8, padding: 10 }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Mensaje por WhatsApp al cliente</div>
      <textarea ref={caja} className="amg-textarea" rows={8} style={{ width: "100%", fontSize: 12.5, lineHeight: 1.5, overflow: "hidden" }} value={texto} onChange={(e) => setEditado(e.target.value)} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
        {numero
          ? <a className="amg-btn primary amg-wsp-enviar" style={{ textDecoration: "none" }} href={urlWsp(numero, texto)} target="_blank" rel="noreferrer"><Send size={13} /> Escribir por WhatsApp</a>
          : <button type="button" className="amg-btn amg-wsp-enviar" disabled><Send size={13} /> Escribir por WhatsApp</button>}
        {catalogo && <a className="amg-btn amg-wsp-descargar" style={{ textDecoration: "none" }} href={urlCatalogo(cfg.catalogo, true)} target="_blank" rel="noreferrer"><Download size={13} /> Descargar catálogo</a>}
        {editado !== null && <button type="button" className="amg-btn ghost" onClick={() => setEditado(null)}>Restablecer mensaje</button>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>
        {!numero && <div style={{ color: "var(--red)" }}>El teléfono {telefono || ""} no es un celular: no se puede escribir por WhatsApp.</div>}
        {catalogo ? "El mensaje lleva el enlace del catálogo. Si quiere mandarlo como archivo, descárguelo y adjúntelo en el chat." : "Todavía no hay catálogo cargado (Maestros → Instalación de TV): el mensaje va sin él."}
        {" "}Envíelo antes de guardar la llamada, o vuelva a abrirla después.
      </div>
    </div>
  );
}

/* ----------------------------- Ejecución y cobro ----------------------------- */

const SIN_TECNICO_TV = "__sin_tecnico"; // opción "Sin técnico" al registrar (se guarda como sin_tecnico, sql/82)

const EJEC_COLOR = { Realizada: "green", "No realizada": "red", Reprogramada: "amber", Pendiente: "gray" };

function Ejecucion({ zona, offers, db, cfg, canEdit, esTecnico, ui, session, onReload, onMsg, abrir, onAbierto }) {
  const hoy = ui.todayISO();
  const [desde, setDesde] = useState(abrir ? abrir.fecha_prog || "" : esTecnico ? addDays(hoy, -7) : hoy); // el técnico ve por defecto la última semana y lo que viene
  const [hasta, setHasta] = useState(abrir ? abrir.fecha_prog || "" : esTecnico ? "" : hoy);
  const [estadoE, setEstadoE] = useState("");
  const [tec, setTec] = useState("");
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(abrir || null);
  useEffect(() => { if (abrir && onAbierto) onAbierto(); }, []);
  const [error, setError] = useState("");
  // Auditoría de las realizadas y las no realizadas (el técnico no la ve): llamada al cliente, descuento, valor y comentarios.
  const [auditorias, setAuditorias] = useState(new Map());
  const [errorAud, setErrorAud] = useState("");
  const [audDe, setAudDe] = useState(null);
  const [filtroAud, setFiltroAud] = useState("");
  const [filtroEnvio, setFiltroEnvio] = useState(""); // qué se transfirió a Biver
  const auditablesIds = offers.filter(T.sePuedeAuditar).map((o) => o.id);
  const claveAud = auditablesIds.join("|");
  const leerAuditorias = () => T.cargarAuditoriasTv(auditablesIds).then((m) => { setAuditorias(m); setErrorAud(""); }).catch((e) => setErrorAud(e.message));
  useEffect(() => { if (!esTecnico) leerAuditorias(); }, [claveAud, esTecnico]);
  const audDeOferta = (o) => (T.sePuedeAuditar(o) ? auditorias.get(o.id) || null : null);
  const pasaAud = (o) => {
    if (!filtroAud) return true;
    const a = audDeOferta(o);
    if (filtroAud === "pendiente") return o.ejecucion === "No realizada" && !a;
    if (filtroAud === "pendienteRealizada") return o.ejecucion === "Realizada" && !a;
    if (!a) return false;
    if (filtroAud === "descuento") return !!a.aplica_descuento;
    if (filtroAud === "novedad") return T.NOVEDADES_REALIZADA.includes(a.resultado);
    return filtroAud === "auditada" || a.resultado === "Lo realizó por aparte";
  };

  const tecName = useMemo(() => ({ ...(esTecnico && session.technicianId ? { [session.technicianId]: session.name } : {}), ...Object.fromEntries(db.technicians.map((t) => [t.id, t.name])) }), [db.technicians, esTecnico]);
  // El técnico asignado al servicio de armado (si no se ha registrado uno en la oferta)
  const tecDeServicio = useMemo(() => { const m = {}; (db.services || []).forEach((s) => { if (s.technicianId && s.servicioExterno) m[String(s.servicioExterno)] = s.technicianId; }); return m; }, [db.services]);
  // Si el servicio ya no tiene técnico en Carga (no se realizó y volvió a Pendientes), se usa el que le asignó el histórico de asignación.
  const [tecHist, setTecHist] = useState({});
  const faltanTec = useMemo(() => [...new Set(offers.filter((o) => (o.estado === "Aceptó" || o.estado === "Indeciso") && (!desde || (o.fecha_prog || "") >= desde) && (!hasta || (o.fecha_prog || "") <= hasta) && !o.tecnico_id && !o.sin_tecnico && !tecDeServicio[String(o.servicio)]).map((o) => String(o.servicio)))].sort(), [offers, tecDeServicio, desde, hasta]);
  const faltanClave = faltanTec.join("|");
  useEffect(() => {
    if (!faltanTec.length) return undefined;
    let alive = true;
    T.tecnicosDeHistorico(faltanTec).then((m) => { if (alive) setTecHist(m); }).catch(() => {});
    return () => { alive = false; };
  }, [faltanClave]);
  const tecDe = (o) => (o.sin_tecnico ? null : o.tecnico_id || tecDeServicio[String(o.servicio)] || tecHist[String(o.servicio)] || null); // "Sin técnico" no se le atribuye a nadie
  const ejecDe = (o) => o.ejecucion || "Pendiente";
  const devueltoPor = useDevoluciones(db.services, esTecnico ? [] : [...new Set(offers.filter((o) => (o.estado === "Aceptó" || o.estado === "Indeciso") && (!desde || (o.fecha_prog || "") >= desde) && (!hasta || (o.fecha_prog || "") <= hasta) && !o.tecnico_id && !tecDeServicio[String(o.servicio)]).map((o) => String(o.servicio)))].sort());
  const motivoDevuelto = (o) => (tecDe(o) ? "" : devueltoPor(o.servicio));

  const progs = offers.filter((o) => o.estado === "Aceptó" || o.estado === "Indeciso");
  const enRango = progs.filter((o) => (!desde || (o.fecha_prog || "") >= desde) && (!hasta || (o.fecha_prog || "") <= hasta)
    && (!tec || tecDe(o) === tec) && zona.pasa(o.departamento, depto, coord) && (!q.trim() || `${o.servicio} ${o.cliente} ${o.direccion}`.toLowerCase().includes(q.toLowerCase())));
  const pasaEnvio = (o) => !filtroEnvio || (o.ejecucion === "Realizada" && (filtroEnvio === "sin" ? !o.envio_monto : o.envio_monto === filtroEnvio));
  const vis = enRango.filter((o) => (!estadoE || ejecDe(o) === estadoE) && pasaAud(o) && pasaEnvio(o))
    .sort((a, b) => String(b.fecha_prog || "").localeCompare(String(a.fecha_prog || "")) || String(a.servicio).localeCompare(String(b.servicio)));
  const n = (f) => enRango.filter(f).length;
  const realizadas = enRango.filter((o) => o.ejecucion === "Realizada");
  const deptosEj = useMemo(() => [...new Set(progs.map((o) => o.departamento).filter(Boolean))].sort(), [offers]);
  const tecnicosCampo = esTecnico ? [{ id: session.technicianId, name: session.name }] : db.technicians.filter((t) => t.category !== "Administrativo" && t.status === "Activo").sort((a, b) => a.name.localeCompare(b.name, "es"));

  const toggle = async (o, patch) => {
    setError("");
    try { await T.actualizarOferta(o.id, patch); await onReload(); } catch (e) { setError(e.message); }
  };
  const verSoporte = async (o) => {
    setError("");
    try { window.open(await T.urlSoporte(o.soporte_pago_path), "_blank", "noopener"); } catch (e) { setError(`No se pudo abrir el soporte: ${e.message}`); }
  };
  const adjuntar = async (o, file) => {
    if (!file) return;
    setError("");
    try { await T.subirSoporte(o, file, session); onMsg(`Soporte de pago adjuntado: servicio ${o.servicio}.`); await onReload(); } catch (e) { setError(e.message); }
  };

  // Descuento al cliente: operador y administrador lo marcan mientras no esté realizada (después, desde "Editar"). El técnico solo lo ve.
  const descuentoDe = (o) => {
    if (canEdit && o.ejecucion !== "Realizada") return (
      <label className="amg-descuento-fila" style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11, marginTop: 3, whiteSpace: "nowrap" }}>
        <input type="checkbox" checked={!!o.descuento_cliente} onChange={(e) => toggle(o, { descuento_cliente: e.target.checked })} /> Aplica descuento
      </label>
    );
    return o.descuento_cliente ? <div style={{ fontSize: 10.5, color: "var(--accent)" }}>con descuento</div> : null;
  };

  // Control del cobro de una instalación: comprobante verificado / soporte de pago. Lo usan la tabla y las tarjetas del técnico.
  const controlCobro = (o) => (
    <>
                {o.ejecucion === "Realizada" && canEdit && (
                  <div className="amg-tv-envio" style={{ marginBottom: 4, display: "flex", flexDirection: "column", gap: 3, minWidth: 175 }}>
                    <select className="amg-select amg-tv-envio-quien" style={{ fontSize: 11.5, padding: "2px 6px" }} value={o.envio_quien || ""} onChange={(e) => toggle(o, { envio_quien: e.target.value || null })} title="Quién hizo la transferencia">
                      <option value="">¿Quién envió?</option><option value="Cliente">Envió el cliente</option><option value="Técnico">Envió el técnico</option>
                    </select>
                    <select className="amg-select amg-tv-envio-monto" style={{ fontSize: 11.5, padding: "2px 6px" }} value={o.envio_monto || ""} onChange={(e) => toggle(o, { envio_monto: e.target.value || null })} title="Qué se transfirió a Biver">
                      <option value="">¿Cuánto envió?</option><option value="Completa">Tarifa completa</option><option value="Ganancia">Solo ganancia Biver</option>
                    </select>
                    {parteTecnico(o) !== null && <div className="amg-tv-parte-tecnico" style={{ color: "var(--accent)", fontWeight: 600 }}>Parte del técnico: {T.fmtCOP(parteTecnico(o))}</div>}
                  </div>
                )}
                {o.ejecucion === "Realizada" && canEdit && (() => {
                  // ¿La parte del técnico ya se pagó? (Gastos → Pagos)
                  const g = o.parte_gasto_id && (db.expenses || []).find((e) => e.id === o.parte_gasto_id && e.status === "Activo");
                  if (g) return <div className="amg-tv-parte-estado" style={{ marginBottom: 3, color: "var(--green)" }}>Parte del técnico pagada ({ui.fmtDate(g.date)})</div>;
                  return parteTecnico(o) > 0 ? <div className="amg-tv-parte-estado" style={{ marginBottom: 3, color: "var(--text-dim)" }}>Por pagar en Gastos → Pagos</div> : null;
                })()}
                {o.ejecucion === "Realizada" && !canEdit && (o.envio_quien || o.envio_monto) && (
                  <div style={{ marginBottom: 3, color: "var(--text-dim)" }}>{o.envio_quien ? `Envió el ${o.envio_quien.toLowerCase()}` : "Envío"}{o.envio_monto ? ` · ${o.envio_monto === "Completa" ? "tarifa completa" : "solo ganancia Biver"}` : ""}</div>
                )}
                {o.ejecucion === "Realizada" && (
                  <label style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" disabled={!canEdit} checked={!!o.comprobante_ok} onChange={(e) => toggle(o, { comprobante_ok: e.target.checked })} /> Comprobante verificado</label>
                )}
                {o.ejecucion === "Realizada" && (
                  <div style={{ marginTop: 3, display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
                    {o.soporte_pago_path
                      ? <button className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11 }} title={o.soporte_pago_nombre || ""} onClick={() => verSoporte(o)}><Paperclip size={11} /> Ver soporte</button>
                      : <span style={{ color: "var(--red)" }}>Sin soporte de pago</span>}
                    {(canEdit || (esTecnico && !o.soporte_pago_path && o.ejecucion_by === session.id)) && (
                      <label className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11, cursor: "pointer" }}>{o.soporte_pago_path ? "Reemplazar" : "Adjuntar soporte"}
                        <input type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => { adjuntar(o, e.target.files[0]); e.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                )}
    </>
  );
  // Botón de resultado: el técnico solo registra una vez (después ve "Registrada"). wide = ocupa todo el ancho (tarjetas del técnico).
  const botonEjec = (o, wide) => (esTecnico && ejecDe(o) !== "Pendiente"
    ? <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Registrada</span>
    : <button className="amg-btn primary" style={wide ? { width: "100%", padding: "9px 10px", fontSize: 14 } : { padding: "3px 10px" }} disabled={!canEdit && !esTecnico} onClick={() => setSel(o)}>{o.ejecucion && o.ejecucion !== "Pendiente" ? "Editar" : "Registrar"}</button>);

  return (
    <div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}. Si es la primera vez, falta correr el SQL de la fase 2 (sql/20) en Supabase.</div>}
      {cfg && !esTecnico && (() => {
        // Objetivo de cobro: lo cobrado ÷ lo programado (valor acordado de todas las instalaciones del rango).
        const programado = enRango.reduce((s, o) => s + valorACobrar(o), 0);
        const cobrado = realizadas.reduce((s, o) => s + (Number(o.valor_cobrado) || 0), 0);
        const pctCobro = programado ? (cobrado / programado) * 100 : 0;
        const objCobro = (cfg.objetivos || {}).cobro;
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px,1fr))", gap: 12, marginBottom: 14 }}>
            <ObjetivoCard titulo="Cobrado sobre lo programado" actual={programado ? pct1(pctCobro) : "-"} meta={pct1(objCobro)} avance={programado ? T.avanceObjetivo(pctCobro, objCobro) : null}
              sub={`Cobrado ${T.fmtCOP(cobrado)} de ${T.fmtCOP(programado)} programados · faltan ${T.fmtCOP(Math.max(0, programado - cobrado))}`} />
          </div>
        );
      })()}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Programadas" value={enRango.length} sub={`${n((o) => o.estado === "Indeciso")} indecisas`} accent />
        <ui.StatCard label="Sin resultado" value={n((o) => !o.ejecucion)} sub="falta registrar" />
        <ui.StatCard label="Realizadas" value={realizadas.length} />
        <ui.StatCard label="No realizadas" value={n((o) => o.ejecucion === "No realizada")} sub={`${n((o) => o.ejecucion === "Reprogramada")} reprogramadas`} />
        <ui.StatCard label="Cobrado" value={T.fmtCOP(realizadas.reduce((s, o) => s + (Number(o.valor_cobrado) || 0), 0))} />
        <ui.StatCard label="Enviado a Biver" value={T.fmtCOP(realizadas.reduce((s, o) => s + (Number(o.valor_facturado) || 0), 0))} sub={`${realizadas.filter((o) => !(Number(o.valor_facturado) > 0)).length} realizadas sin valor enviado`} />
        {!esTecnico && <ui.StatCard label="Parte del técnico (llegó completa)" value={T.fmtCOP(realizadas.reduce((s, o) => s + (parteTecnico(o) || 0), 0))} sub={`${realizadas.filter((o) => o.envio_monto === "Completa").length} con tarifa completa · ${realizadas.filter((o) => !o.envio_monto).length} sin definir`} />}
        <ui.StatCard label="Realizadas sin soporte" value={realizadas.filter((o) => !o.soporte_pago_path).length} />
        <ui.StatCard label="Comprobantes pendientes" value={realizadas.filter((o) => !o.comprobante_ok).length} />
        {!esTecnico && <ui.StatCard label="No realizadas por auditar" value={n((o) => o.ejecucion === "No realizada" && !auditorias.get(o.id))} sub={`${n((o) => (audDeOferta(o) || {}).resultado === "Lo realizó por aparte")} lo hicieron por aparte`} />}
        {!esTecnico && <ui.StatCard label="Realizadas por auditar" value={n((o) => o.ejecucion === "Realizada" && !auditorias.get(o.id))} sub={`${n((o) => T.NOVEDADES_REALIZADA.includes((audDeOferta(o) || {}).resultado))} con novedad`} />}
        {!esTecnico && <ui.StatCard label="Descuentos por auditoría" value={T.fmtCOP(enRango.reduce((s, o) => s + (T.descuentoVigente(audDeOferta(o)) ? Number(audDeOferta(o).valor) || 0 : 0), 0))} sub={`${n((o) => T.descuentoVigente(audDeOferta(o)))} con descuento · ${n((o) => T.estadoValidacion(audDeOferta(o)) === "Por validar")} por validar`} />}
      </div>
      {!esTecnico && errorAud && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> No se pudo leer la auditoría ({errorAud}). Si es la primera vez, falta correr el SQL sql/80 en Supabase.</div>}

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 220 }} placeholder="Buscar servicio, cliente..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="amg-select" style={{ width: 160 }} value={estadoE} onChange={(e) => setEstadoE(e.target.value)}>
          <option value="">Toda ejecución</option>{["Pendiente", "Realizada", "No realizada", "Reprogramada"].map((s) => <option key={s}>{s}</option>)}
        </select>
        {!esTecnico && <select className="amg-select" style={{ width: 190 }} value={tec} onChange={(e) => setTec(e.target.value)}>
          <option value="">Todos los técnicos</option>{tecnicosCampo.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>}
        {!esTecnico && <FiltrosZona zona={zona} depto={depto} setDepto={setDepto} coord={coord} setCoord={setCoord} deptos={deptosEj} />}
        {!esTecnico && <select className="amg-select amg-tv-filtro-envio" style={{ width: 210 }} value={filtroEnvio} onChange={(e) => setFiltroEnvio(e.target.value)} title="Qué se transfirió a Biver en las realizadas">
          <option value="">Envío: todo</option><option value="Completa">Envió tarifa completa</option><option value="Ganancia">Envió solo ganancia Biver</option><option value="sin">Envío sin definir</option>
        </select>}
        {!esTecnico && <select className="amg-select" style={{ width: 200 }} value={filtroAud} onChange={(e) => setFiltroAud(e.target.value)} title="Auditoría de las instalaciones">
          <option value="">Auditoría: todo</option><option value="pendiente">No realizadas por auditar</option><option value="pendienteRealizada">Realizadas por auditar</option><option value="auditada">Auditadas</option><option value="aparte">Lo realizó por aparte</option><option value="novedad">Realizadas con novedad</option><option value="descuento">Con descuento</option>
        </select>}
        {!esTecnico && <button className="amg-btn" disabled={!vis.some(T.sePuedeAuditar)} title="Las realizadas y no realizadas que se ven, con su auditoría" onClick={() => ui.downloadCSV(`auditoria_tv_${desde || "todo"}_${hasta || hoy}.csv`, ["Servicio", "Fecha servicio", "Cliente", "Teléfonos", "Ciudad", "Departamento", "Técnico", "Valor acordado", "Motivo no realizada", "Resultado auditoría", "Aplica descuento", "Valor descuento", "Motivo del cliente", "Comentarios", "Auditó", "Fecha auditoría", "Ejecución", "Valor cobrado"],
          vis.filter(T.sePuedeAuditar).map((o) => { const a = auditorias.get(o.id) || {}; const c = G.separarMotivo(a.comentarios); return [o.servicio, o.fecha_prog ? ui.fmtDate(o.fecha_prog) : "", o.cliente, o.telefonos || "", o.ciudad || "", o.departamento || "", tecName[tecDe(o)] || (motivoDevuelto(o) ? `Devuelto: ${motivoDevuelto(o)}` : ""), o.valor_total ?? "", o.ejecucion === "No realizada" ? o.ejecucion_nota || "" : "", a.resultado || "Pendiente", a.resultado ? (a.aplica_descuento ? "Sí" : "No") : "", a.valor ?? "", c.motivo, c.resto,a.auditado_por_nombre || "", a.auditado_at ? fmtHora(a.auditado_at) : "", o.ejecucion, o.ejecucion === "Realizada" ? o.valor_cobrado ?? "" : ""]; }))}><Download size={14} /> Auditoría (CSV)</button>}
        <label style={{ fontSize: 12.5 }}>Servicio desde <input type="date" className="amg-input" style={{ width: 145 }} value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input" style={{ width: 145 }} value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
        <button className="amg-btn" onClick={() => { setDesde(hoy); setHasta(hoy); }}>Hoy</button>
        <button className="amg-btn" onClick={() => { const a = addDays(hoy, -1); setDesde(a); setHasta(a); }}>Ayer</button>
        <button className="amg-btn" onClick={() => { setDesde(""); setHasta(""); }}>Todas las fechas</button>
      </div>

      {esTecnico && <DatosTransferencia cfg={cfg} />}
      {esTecnico ? (
        // El técnico (casi siempre desde el celular) ve una tarjeta por instalación, con todo a la vista y el botón de registrar, sin desplazarse hacia los lados.
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(320px, 100%), 1fr))", gap: 10 }}>
          {vis.map((o) => (
            <div key={o.id} className="amg-card" style={{ padding: 12, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div><span className="amg-mono" style={{ fontWeight: 700 }}>{o.servicio}</span> <span className="amg-mono" style={{ fontSize: 12, color: "var(--text-dim)" }}>· {ui.fmtDate(o.fecha_prog)}</span>{T.esParticular(o.servicio) && <span style={{ marginLeft: 6 }}><ui.Badge text="Particular" color="blue" /></span>}</div>
                <ui.Badge text={ejecDe(o)} color={EJEC_COLOR[ejecDe(o)]} />
              </div>
              <div style={{ fontWeight: 600 }}>{o.cliente}</div>
              <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 6 }}>{[o.ciudad, o.direccion].filter(Boolean).join(" · ")}</div>
              {T.esParticular(o.servicio) && T.telefonosDe(o.telefonos).map((n) => <div key={n} style={{ fontSize: 12.5, marginBottom: 6 }}><a href={`tel:${n}`}><Phone size={12} /> {n}</a></div>)}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 12 }}>
                <ui.Badge text={o.estado} color={ESTADO_COLOR[o.estado]} />
                <span className="amg-mono" style={{ fontWeight: 600 }}>{T.textoPulgadas(o) ? `${T.textoPulgadas(o)} · ` : ""}Cobrar {T.fmtCOP(valorACobrar(o))}</span>
                {o.descuento_cliente && <ui.Badge text="Con descuento" color="amber" />}
                <span>Pago: {o.forma_pago || "-"}</span>
                {o.gestion_en_casa && <ui.Badge text="Gestionado en casa" color="blue" />}
              </div>
              {o.estado === "Indeciso" && o.convertido_en_casa !== null && o.convertido_en_casa !== undefined && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 4 }}>{o.convertido_en_casa ? "aceptó en casa" : "no aceptó en casa"}</div>}
              {o.reclamo && <div style={{ fontSize: 11, color: "var(--red)", marginTop: 4 }}>reclamo</div>}
              {o.ejecucion === "Realizada" && (
                <div style={{ marginTop: 6, fontSize: 12 }} className="amg-mono">
                  Cobrado {o.valor_cobrado !== null && o.valor_cobrado !== undefined ? T.fmtCOP(o.valor_cobrado) : "-"}{o.cobro_metodo ? ` · ${o.cobro_metodo}` : ""}
                  <span style={{ marginLeft: 8 }}>Enviado a Biver: {Number(o.valor_facturado) > 0 ? T.fmtCOP(o.valor_facturado) : <span style={{ color: "var(--text-faint)" }}>sin enviar</span>}</span>
                </div>
              )}
              {o.ejecucion === "Realizada" && <div style={{ marginTop: 6, fontSize: 11.5 }}>{controlCobro(o)}</div>}
              <div style={{ marginTop: 10 }}>{botonEjec(o, true)}</div>
            </div>
          ))}
          {vis.length === 0 && <div className="amg-card" style={{ padding: 20, textAlign: "center", color: "var(--text-faint)", gridColumn: "1 / -1" }}>No tienes instalaciones de TV programadas en estas fechas. Aparecen cuando un cliente que tienes asignado acepta la instalación. {desde || hasta ? "Prueba con \"Todas las fechas\"." : ""}</div>}
        </div>
      ) : (
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Servicio</th><th>Cliente</th><th>Fecha serv.</th><th>Técnico</th><th>Oferta</th><th>Pago acordado</th><th>Ejecución</th><th>Cobrado</th><th>Valor enviado a Biver</th><th>Control del cobro</th><th>Auditoría</th><th></th></tr></thead>
          <tbody>
            {vis.map((o) => (
              <tr key={o.id}>
                <td className="amg-mono">{o.servicio}{T.esParticular(o.servicio) && <div><ui.Badge text="Particular" color="blue" /></div>}</td>
                <td>{o.cliente}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.ciudad}</div></td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(o.fecha_prog)}</td>
                <td>{o.sin_tecnico ? <ui.Badge text="Sin técnico" color="gray" /> : tecName[tecDe(o)] || <span style={{ color: "var(--text-faint)" }}>sin técnico</span>}<Devuelto ui={ui} motivo={motivoDevuelto(o)} /></td>
                <td><ui.Badge text={o.estado} color={ESTADO_COLOR[o.estado]} />{o.gestion_en_casa && <div className="amg-tv-en-casa" style={{ fontSize: 10.5, color: "var(--accent)" }}>gestionado en casa</div>}<div style={{ fontSize: 11 }} className="amg-mono">{T.textoPulgadas(o) ? `${T.textoPulgadas(o)} · ` : ""}{T.fmtCOP(valorACobrar(o))}</div>{descuentoDe(o)}</td>
                <td>{o.forma_pago || "-"}</td>
                <td><ui.Badge text={ejecDe(o)} color={EJEC_COLOR[ejecDe(o)]} />{o.estado === "Indeciso" && o.convertido_en_casa !== null && o.convertido_en_casa !== undefined && <div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>{o.convertido_en_casa ? "aceptó en casa" : "no aceptó en casa"}</div>}
                  {o.reclamo && <div style={{ fontSize: 10.5, color: "var(--red)" }}>reclamo</div>}</td>
                <td className="amg-mono">{o.valor_cobrado !== null && o.valor_cobrado !== undefined && o.ejecucion === "Realizada" ? T.fmtCOP(o.valor_cobrado) : "-"}{o.cobro_metodo && o.ejecucion === "Realizada" ? <div style={{ fontSize: 10.5 }}>{o.cobro_metodo}</div> : null}</td>
                <td className="amg-mono">{o.ejecucion === "Realizada" ? (Number(o.valor_facturado) > 0 ? T.fmtCOP(o.valor_facturado) : <span style={{ color: "var(--text-faint)" }}>sin enviar</span>) : "-"}</td>
                <td style={{ fontSize: 11.5 }}>{controlCobro(o)}
                </td>
                <td style={{ fontSize: 11.5, maxWidth: 220 }}>{!T.sePuedeAuditar(o) ? <span style={{ color: "var(--text-faint)" }}>-</span> : (() => { const a = audDeOferta(o); return (
                  <>
                    {a ? <><ui.Badge text={a.resultado || `Desde monitoreo ${a.monitoreo_no || ""}`} color={T.colorAuditoria(a.resultado)} />
                      <div className="amg-mono" style={{ marginTop: 2, color: T.descuentoVigente(a) ? "var(--red)" : "var(--text-faint)", textDecoration: a.validacion_tecnico === "No aplica" ? "line-through" : "none" }}>{a.aplica_descuento ? `Descuento ${T.fmtCOP(a.valor)}` : "Sin descuento"}</div>
                      <ChipValidacion ui={ui} a={a} />
                      <ComentarioAuditoria texto={a.comentarios} max={70} /></>
                      : <ui.Badge text="Por auditar" color="gray" />}
                    <div><button className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11 }} onClick={() => setAudDe(o)}><Phone size={11} /> {canEdit ? (a ? "Editar auditoría" : "Auditar") : "Ver"}</button></div>
                  </>
                ); })()}</td>
                <td>{botonEjec(o)}</td>
              </tr>
            ))}
            {vis.length === 0 && <tr><td colSpan={12} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>{esTecnico ? "No tienes instalaciones de TV programadas en estas fechas. Aparecen cuando un cliente que tienes asignado acepta la instalación." : "No hay instalaciones programadas para estos filtros. Aparecen cuando un cliente acepta o queda indeciso en la agenda."} {desde || hasta ? (esTecnico ? "Prueba con \"Todas las fechas\"." : "Por defecto se muestran las del día; usa \"Ayer\" o \"Todas las fechas\".") : ""}</td></tr>}
          </tbody>
        </table>
      </div>
      )}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>El técnico reporta cómo le fue; aquí se registra el resultado, el cobro y la transferencia a Biver (referencia, soporte y comprobante verificado).</div>

      {audDe && (
        <AuditoriaTvModal cfg={cfg} session={session} offer={audDe}auditoria={auditorias.get(audDe.id) || null} tecnico={tecName[tecDe(audDe)] || ""} tecnicoId={tecDe(audDe)} canEdit={canEdit} ui={ui} onClose={() => setAudDe(null)}
          onSaved={async () => { setAudDe(null); onMsg(`Auditoría guardada: servicio ${audDe.servicio}.`); await leerAuditorias(); }} />
      )}

      {sel && (
        <EjecucionModal offer={sel} tecDefault={tecDe(sel)} tecnicos={tecnicosCampo} cfg={cfg} esTecnico={esTecnico} ui={ui} session={session} onClose={() => setSel(null)}
          onSaved={async () => { setSel(null); onMsg(`Resultado registrado: servicio ${sel.servicio}.`); await onReload(); }} />
      )}
    </div>
  );
}

// Todas las auditorías con descuento centralizado: las de instalaciones no realizadas y las copiadas de los monitoreos.
function AuditoriasTv({ cfg, offers, technicians, session,canEdit, ui, onMsg }) {
  const [cartaDe, setCartaDe] = useState(null); // auditoría de la que se genera la carta de descuento
  const tecnicoDe = (a) => technicians.find((t) => t.id === a.tecnico_id) || technicians.find((t) => String(t.name).trim().toUpperCase() === String(a.tecnico_nombre || "").trim().toUpperCase()) || null;
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  // Por defecto: el mes vigente y solo las auditorías que proponen descuento (el filtro «Descuento» deja ver todas o las que no lo tienen).
  const [f, setF] = useState(() => { const h = new Date(), y = h.getFullYear(), m = h.getMonth(), p = (n) => String(n).padStart(2, "0"); return { desde: `${y}-${p(m + 1)}-01`, hasta: `${y}-${p(m + 1)}-${p(new Date(y, m + 1, 0).getDate())}`, tecnico: "", q: "", descuento: "con", validacion: "", contrato: "" }; });
  const [sel, setSel] = useState(null);
  const leer = () => T.cargarTodasAuditoriasTv().then((l) => { setLista(l); setError(""); }).catch((e) => { setLista([]); setError(e.message); });
  useEffect(() => { leer(); }, []);
  const ofertaDe = useMemo(() => new Map(offers.map((o) => [String(o.servicio), o])), [offers]);
  const dia = (a) => String(a.auditado_at || "").slice(0, 10);
  // Tipo de contrato de la ficha del técnico en Personal (Biver, Producción, Temporal...).
  const contratoDe = (a) => String((tecnicoDe(a) || {}).contractType || "").trim();
  const contratos = useMemo(() => [...new Set(technicians.map((t) => String(t.contractType || "").trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es")), [technicians]);
  const esDeRealizada = (a) => T.auditoriaDeRealizada(a, ofertaDe.get(String(a.servicio)));
  const origen = (a) => (a.monitoreo_no ? `Monitoreo ${a.monitoreo_no}` : esDeRealizada(a) ? "Realizada" : "No realizada");
  const tecnicos = useMemo(() => [...new Set((lista || []).map((a) => a.tecnico_nombre).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es")), [lista]);
  const vis = (lista || []).filter((a) => (!f.desde || dia(a) >= f.desde) && (!f.hasta || dia(a) <= f.hasta) && (!f.tecnico || a.tecnico_nombre === f.tecnico) && (!f.descuento || (f.descuento === "con") === !!a.aplica_descuento) && (!f.validacion || T.estadoValidacion(a) === f.validacion) && (!f.contrato || (f.contrato === "__sin" ? !contratoDe(a) : contratoDe(a) === f.contrato))
    && (!f.q.trim() || `${a.servicio} ${a.tecnico_nombre || ""} ${(ofertaDe.get(String(a.servicio)) || {}).cliente || ""} ${a.comentarios || ""} ${a.monitoreo_no || ""}`.toLowerCase().includes(f.q.trim().toLowerCase())));
  const conDesc = vis.filter((a) => T.descuentoVigente(a));
  const motivos = G.contarMotivos(vis);
  const ofertaModal = (a) => { const o = ofertaDe.get(String(a.servicio)) || {}; return { id: a.offer_id, servicio: a.servicio, cliente: o.cliente || "", ciudad: o.ciudad || "", direccion: o.direccion || "", telefonos: o.telefonos || "", valor_total: o.valor_total || null, valor_base: o.valor_base ?? null, valor_adicionales: o.valor_adicionales ?? null, televisores: o.televisores ?? null, descuento_cliente: !!o.descuento_cliente, fecha_prog: a.fecha_servicio || o.fecha_prog || null, ejecucion_nota: o.ejecucion_nota || "", ejecucion: esDeRealizada(a) ? "Realizada" : "", valor_cobrado: o.valor_cobrado ?? null }; };
  return (
    <div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> No se pudieron leer las auditorías ({error}). Falta correr los SQL sql/80 y sql/81 en Supabase.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Auditorías" value={vis.length} sub={`${vis.filter((a) => a.monitoreo_no).length} vienen de monitoreo`} accent />
        <ui.StatCard label="Por descontar" value={T.fmtCOP(conDesc.reduce((s, a) => s + (Number(a.valor) || 0), 0))} sub={`${conDesc.length} con descuento · ${vis.filter((a) => T.estadoValidacion(a) === "Por validar").length} por validar`} />
        <ui.StatCard label="Lo hicieron por aparte" value={vis.filter((a) => a.resultado === "Lo realizó por aparte").length} />
      </div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 240 }} placeholder="Buscar servicio, técnico, comentario..." value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select className="amg-select" style={{ width: 220 }} value={f.tecnico} onChange={(e) => setF({ ...f, tecnico: e.target.value })}><option value="">Todos los técnicos</option>{tecnicos.map((t) => <option key={t}>{t}</option>)}</select>
        <label style={{ fontSize: 12.5 }}>Auditada desde <input type="date" className="amg-input" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        <select className="amg-select amg-filtro-validacion" style={{ width: 210 }} value={f.validacion} onChange={(e) => setF({ ...f, validacion: e.target.value })}><option value="">Validación con el técnico: todas</option><option value="Por validar">Por validar con el técnico</option><option value="Aplica">Aplica</option><option value="No aplica">No aplica</option></select>
        <select className="amg-select amg-filtro-contrato" style={{ width: 190 }} value={f.contrato} onChange={(e) => setF({ ...f, contrato: e.target.value })}><option value="">Todos los contratos</option>{contratos.map((c) => <option key={c} value={c}>{c}</option>)}<option value="__sin">Sin contrato definido</option></select>
        <select className="amg-select amg-filtro-descuento" style={{ width: 170 }} value={f.descuento} onChange={(e) => setF({ ...f, descuento: e.target.value })}><option value="con">Con descuento</option><option value="sin">Sin descuento</option><option value="">Todas (con y sin descuento)</option></select>
        <button className="amg-btn" style={{ marginLeft: "auto" }} disabled={!vis.length} onClick={() => ui.downloadCSV("auditorias_tv.csv", ["Fecha auditoría", "Servicio", "Fecha servicio", "Técnico", "Tipo de contrato", "Cliente", "Origen", "Resultado", "Aplica descuento", "Valor descuento", "Validación con el técnico", "Justificación", "Validó", "Motivo del cliente", "Comentarios", "Auditó"],
          vis.map((a) => { const c = G.separarMotivo(a.comentarios); return [ui.fmtDate(dia(a)), a.servicio, a.fecha_servicio ? ui.fmtDate(a.fecha_servicio) : "", a.tecnico_nombre || "", contratoDe(a), (ofertaDe.get(String(a.servicio)) || {}).cliente || "", origen(a), a.resultado || "", a.aplica_descuento ? "Sí" : "No", a.valor ?? "", T.estadoValidacion(a), a.validacion_comentario || "", a.validado_por_nombre || "", c.motivo, c.resto, a.auditado_por_nombre || ""]; }))}><Download size={14} /> Exportar CSV</button>
      </div>
      {motivos.length > 0 && (
        <div className="amg-card amg-motivos-cliente" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 12.5 }}>
          <b>Por qué no la tomaron con nosotros:</b>
          {motivos.map((m) => <span key={m.motivo} style={{ border: "1px solid var(--border)", borderRadius: 999, padding: "2px 10px" }}>{m.motivo} <b className="amg-mono">{m.n}</b></span>)}
        </div>
      )}
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Auditada</th><th>Servicio</th><th>Técnico</th><th>Contrato</th><th>Origen</th><th>Resultado</th><th>Descuento</th><th>Comentarios</th><th>Auditó</th><th></th></tr></thead>
          <tbody>
            {vis.map((a) => (
              <tr key={a.id}>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(dia(a))}</td>
                <td className="amg-mono">{a.servicio}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{(ofertaDe.get(String(a.servicio)) || {}).cliente || ""}</div></td>
                <td>{a.tecnico_nombre || "-"}</td>
                <td>{contratoDe(a) || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td><ui.Badge text={origen(a)} color={a.monitoreo_no ? "blue" : esDeRealizada(a) ? "green" : "gray"} /></td>
                <td>{a.resultado || "-"}</td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap", color: T.descuentoVigente(a) ? "var(--red)" : "var(--text-faint)" }}><span style={{ textDecoration: a.validacion_tecnico === "No aplica" ? "line-through" : "none" }}>{a.aplica_descuento ? T.fmtCOP(a.valor) : "No"}</span><ChipValidacion ui={ui} a={a} /></td>
                <td style={{ maxWidth: 360, whiteSpace: "normal" }}>{a.comentarios ? <ComentarioAuditoria texto={a.comentarios} max={140} /> : "-"}</td>
                <td style={{ fontSize: 12 }}>{a.auditado_por_nombre || "-"}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11 }} onClick={() => setSel(a)}>{canEdit ? "Editar" : "Ver"}</button>
                  {canEdit && T.descuentoVigente(a) && <button className="amg-btn" style={{ padding: "1px 8px", fontSize: 11 }} title="Carta de notificación del descuento y mensaje de WhatsApp al técnico" onClick={() => setCartaDe(a)}><Send size={11} /> Carta</button>}
                </td>
              </tr>
            ))}
            {lista !== null && vis.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{lista.length ? "Ninguna auditoría coincide con los filtros." : "Aún no hay auditorías. Se crean desde Ejecución y cobro, en las instalaciones realizadas o no realizadas."}</td></tr>}
          </tbody>
        </table>
      </div>
      {cartaDe && <CartaDescuentoModal auditoria={cartaDe} tecnico={tecnicoDe(cartaDe)} cliente={ofertaModal(cartaDe).cliente} ciudad={ofertaModal(cartaDe).ciudad} fechaServicio={ofertaModal(cartaDe).fecha_prog} session={session} ui={ui} onClose={() => setCartaDe(null)} />}
      {sel && <AuditoriaTvModal cfg={cfg} session={session} offer={ofertaModal(sel)}auditoria={sel} tecnico={sel.tecnico_nombre || ""} tecnicoId={sel.tecnico_id} canEdit={canEdit} ui={ui} onClose={() => setSel(null)} onSaved={async () => { onMsg(`Auditoría guardada: servicio ${sel.servicio}.`); setSel(null); await leer(); }} />}
    </div>
  );
}

// Reporte de los descuentos que aplican en las auditorías: por técnico y en detalle, con Excel, CSV y PDF. Vive en Reportes → Clientes y comercial.
export function ReporteDescuentosTv({ session, ui, technicians = [] }) {
  const [lista, setLista] = useState(null);
  const [offers, setOffers] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [f, setF] = useState(() => { const h = new Date(), y = h.getFullYear(), m = h.getMonth(), p = (n) => String(n).padStart(2, "0"); return { desde: `${y}-${p(m + 1)}-01`, hasta: `${y}-${p(m + 1)}-${p(new Date(y, m + 1, 0).getDate())}`, tecnico: "", incluir: R.INCLUIR_VALIDADOS, contrato: "" }; });
  // Las auditorías con descuento y, de sus servicios, la oferta de TV (cliente y si fue una instalación realizada).
  useEffect(() => {
    let vivo = true;
    T.cargarTodasAuditoriasTv()
      .then(async (l) => {
        if (!vivo) return;
        setLista(l); setError("");
        const servicios = [...new Set(l.filter((a) => a.aplica_descuento).map((a) => String(a.servicio)))];
        if (servicios.length) { const o = await T.loadOffersByServicio(servicios); if (vivo) setOffers(o); }
      })
      .catch((e) => { if (vivo) { setLista((x) => x || []); setError(e.message); } });
    return () => { vivo = false; };
  }, []);
  const ofertaDe = useMemo(() => new Map(offers.map((o) => [String(o.servicio), o])), [offers]);
  const dia = (a) => String(a.auditado_at || "").slice(0, 10);
  const origen = (a) => (a.monitoreo_no ? `Monitoreo ${a.monitoreo_no}` : T.auditoriaDeRealizada(a, ofertaDe.get(String(a.servicio))) ? "Realizada" : "No realizada");
  const tecnicos = useMemo(() => [...new Set((lista || []).filter((a) => a.aplica_descuento).map((a) => a.tecnico_nombre).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es")), [lista]);
  // Tipo de contrato de la ficha del técnico en Personal.
  const contratoDe = (a) => { const t = technicians.find((x) => x.id === a.tecnico_id) || technicians.find((x) => String(x.name).trim().toUpperCase() === String(a.tecnico_nombre || "").trim().toUpperCase()); return String((t && t.contractType) || "").trim(); };
  const contratos = useMemo(() => [...new Set(technicians.map((t) => String(t.contractType || "").trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es")), [technicians]);
  const rows = useMemo(() => R.descuentosQueAplican(lista, { ...f, contratoDe }), [lista, f, technicians]);
  const resumen = useMemo(() => R.resumenPorTecnico(rows, contratoDe), [rows, technicians]);
  const total = R.totalDe(rows);
  // Los que siguen por validar con el técnico y no entran al reporte (solo cuando se piden los validados).
  const porValidar = f.incluir === R.INCLUIR_VALIDADOS ? R.descuentosQueAplican(lista, { ...f, incluir: R.INCLUIR_TODOS, contratoDe }).filter((a) => a.validacion_tecnico !== "Aplica") : [];
  const filas = rows.map((a) => [ui.fmtDate(dia(a)), a.servicio, a.fecha_servicio ? ui.fmtDate(a.fecha_servicio) : "", a.tecnico_nombre || "", contratoDe(a), (ofertaDe.get(String(a.servicio)) || {}).cliente || "", origen(a), a.resultado || "", Number(a.valor) || 0, T.estadoValidacion(a), a.validacion_comentario || "", a.validado_por_nombre || ""]);
  const periodo = f.desde || f.hasta ? `${f.desde ? ui.fmtDate(f.desde) : "inicio"} al ${f.hasta ? ui.fmtDate(f.hasta) : "hoy"}` : "todas las fechas";
  const incluirTxt = f.incluir === R.INCLUIR_VALIDADOS ? "Solo descuentos validados con el técnico (Aplica)" : "Aplica y por validar con el técnico";
  const archivo = `descuentos_auditoria_tv_${ui.todayISO()}`;
  const exportarExcel = async () => {
    setBusy("Generando..."); setError("");
    try {
      const X = await import("xlsx");
      const libro = X.utils.book_new();
      const hojaR = X.utils.aoa_to_sheet([R.COLUMNAS_RESUMEN, ...resumen.map((r) => [r.tecnico, r.contrato, r.n, r.total]), ["TOTAL", "", resumen.reduce((s, r) => s + r.n, 0), total]]);
      hojaR["!cols"] = [{ wch: 34 }, { wch: 16 }, { wch: 12 }, { wch: 18 }];
      X.utils.book_append_sheet(libro, hojaR, "Resumen por técnico");
      const hojaD = X.utils.aoa_to_sheet([R.COLUMNAS_DETALLE, ...filas]);
      hojaD["!cols"] = [14, 11, 14, 30, 16, 28, 16, 24, 16, 20, 40, 18].map((wch) => ({ wch }));
      X.utils.book_append_sheet(libro, hojaD, "Detalle");
      X.writeFile(libro, `${archivo}.xlsx`);
    } catch (e) { setError(`No se pudo generar el Excel: ${e.message}`); }
    setBusy("");
  };
  const exportarPdf = async () => {
    setBusy("Generando..."); setError("");
    try { downloadBlob(await R.reporteDescuentosPdf({ filas, resumen, total, periodo, tecnico: f.tecnico, contrato: f.contrato === R.SIN_CONTRATO ? "sin contrato definido" : f.contrato, incluirTxt, generadoPor: session && session.name, hoy: ui.fmtDate(ui.todayISO()) }), `${archivo}.pdf`); }
    catch (e) { setError(`No se pudo generar el PDF: ${e.message}`); }
    setBusy("");
  };
  return (
    <div className="amg-reporte-descuentos">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Auditada desde <input type="date" className="amg-input amg-rep-desde" style={{ width: 145 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>hasta <input type="date" className="amg-input amg-rep-hasta" style={{ width: 145 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        <select className="amg-select amg-rep-tecnico" style={{ width: 220 }} value={f.tecnico} onChange={(e) => setF({ ...f, tecnico: e.target.value })}><option value="">Todos los técnicos</option>{tecnicos.map((t) => <option key={t}>{t}</option>)}</select>
        <select className="amg-select amg-rep-contrato" style={{ width: 190 }} value={f.contrato} onChange={(e) => setF({ ...f, contrato: e.target.value })}><option value="">Todos los contratos</option>{contratos.map((c) => <option key={c} value={c}>{c}</option>)}<option value={R.SIN_CONTRATO}>Sin contrato definido</option></select>
        <select className="amg-select amg-rep-incluir" style={{ width: 290 }} value={f.incluir} onChange={(e) => setF({ ...f, incluir: e.target.value })}><option value={R.INCLUIR_VALIDADOS}>Solo validados con el técnico (Aplica)</option><option value={R.INCLUIR_TODOS}>Aplica y por validar con el técnico</option></select>
        <span style={{ marginLeft: "auto" }}><ExportMenu busy={busy} disabled={!rows.length} items={[{ label: "Excel (resumen y detalle)", onClick: exportarExcel }, { label: "CSV (detalle)", onClick: () => ui.downloadCSV(`${archivo}.csv`, R.COLUMNAS_DETALLE, filas) }, { label: "PDF", onClick: exportarPdf }]} /></span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Total a descontar" value={T.fmtCOP(total)} sub={periodo} accent />
        <ui.StatCard label="Descuentos" value={rows.length} sub={f.incluir === R.INCLUIR_VALIDADOS ? "validados con el técnico" : "validados y por validar"} />
        <ui.StatCard label="Técnicos" value={resumen.length} />
        {f.incluir === R.INCLUIR_VALIDADOS && <ui.StatCard label="Por validar (no incluidos)" value={porValidar.length} sub={T.fmtCOP(R.totalDe(porValidar))} />}
      </div>
      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
        <TablaOrdenable className="amg-table amg-rep-resumen" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Técnico</th><th>Contrato</th><th style={{ textAlign: "right" }}>Descuentos</th><th style={{ textAlign: "right" }}>Total a descontar</th></tr></thead>
          <tbody>
            {resumen.map((r) => <tr key={r.tecnico}><td>{r.tecnico}</td><td>{r.contrato || <span style={{ color: "var(--text-faint)" }}>-</span>}</td><td className="amg-mono" style={{ textAlign: "right" }}>{r.n}</td><td className="amg-mono" style={{ textAlign: "right" }}>{T.fmtCOP(r.total)}</td></tr>)}
            {resumen.length > 0 && <tr style={{ fontWeight: 700 }}><td>TOTAL</td><td></td><td className="amg-mono" style={{ textAlign: "right" }}>{rows.length}</td><td className="amg-mono" style={{ textAlign: "right" }}>{T.fmtCOP(total)}</td></tr>}
            {lista !== null && resumen.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{f.incluir === R.INCLUIR_VALIDADOS && porValidar.length ? `Ningún descuento validado en este período. Hay ${porValidar.length} por validar con el técnico (cambia a «Aplica y por validar» para verlos).` : "Ningún descuento que aplique en este período."}</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <TablaOrdenable className="amg-table amg-rep-detalle" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Auditada</th><th>Servicio</th><th>Técnico</th><th>Contrato</th><th>Cliente</th><th>Origen</th><th>Resultado</th><th style={{ textAlign: "right" }}>Descuento</th><th>Validación</th><th>Justificación</th></tr></thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={a.id}>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{filas[i][0]}</td>
                <td className="amg-mono">{a.servicio}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{filas[i][2] ? `servicio ${filas[i][2]}` : ""}</div></td>
                <td>{a.tecnico_nombre || "-"}</td><td>{filas[i][4] || <span style={{ color: "var(--text-faint)" }}>-</span>}</td><td>{filas[i][5] || "-"}</td><td>{filas[i][6]}</td><td>{filas[i][7] || "-"}</td>
                <td className="amg-mono" style={{ textAlign: "right", whiteSpace: "nowrap" }}>{T.fmtCOP(a.valor)}</td>
                <td><ui.Badge text={filas[i][9]} color={filas[i][9] === "Aplica" ? "green" : "amber"} /></td>
                <td style={{ maxWidth: 280, whiteSpace: "normal" }}>{a.validacion_comentario || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
              </tr>
            ))}
          </tbody>
        </TablaOrdenable>
      </div>
    </div>
  );
}

// Carta de notificación del descuento al técnico. WhatsApp no deja adjuntar archivos desde un enlace: se descarga el PDF y se abre el chat del técnico (teléfono de Personal)
// con la introducción escrita; la persona arrastra el PDF al chat y envía.
function CartaDescuentoModal({ auditoria: a, tecnico, cliente, ciudad, fechaServicio, session, ui, onClose }) {
  const nombre = (tecnico && tecnico.name) || a.tecnico_nombre || "";
  const numero = telefonoWsp(tecnico && tecnico.phone);
  const [hallazgo, setHallazgo] = useState(() => C.hallazgoSugerido(a));
  const [mensaje, setMensaje] = useState(() => C.mensajeWhatsappCarta({ tecnico: nombre, servicio: a.servicio, valor: a.valor }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const archivo = C.nombreArchivoCarta(a.servicio, nombre);
  const generar = async (conWhatsapp) => {
    setError(""); setHecho(""); setBusy(true);
    // La ventana se abre antes de generar el PDF para que el navegador no la bloquee.
    const ventana = conWhatsapp ? window.open("", "_blank") : null;
    try {
      const blob = await C.cartaDescuentoPdf({
        hoy: ui.todayISO(), ciudad: (tecnico && tecnico.city) || ciudad || "", tecnico: nombre, documento: (tecnico && tecnico.document) || "", cargo: (tecnico && tecnico.type) || "",
        servicio: a.servicio, cliente, fechaServicio, fechaAuditoria: String(a.auditado_at || "").slice(0, 10), valor: a.valor, hallazgo, firma: session.name, monitoreo: a.monitoreo_no,
      });
      downloadBlob(blob, archivo);
      if (conWhatsapp) {
        const url = urlWsp(numero, mensaje);
        if (ventana) ventana.location.href = url; else window.location.href = url;
        setHecho(`Se descargó «${archivo}» y se abrió el chat de ${C.nombreBonito(nombre)}. Arrastra el PDF al chat (o usa el clip para adjuntarlo) y envía.`);
      } else setHecho(`Se descargó «${archivo}».`);
    } catch (e) { if (ventana) ventana.close(); setError(`No se pudo generar la carta: ${e.message}`); }
    setBusy(false);
  };
  return (
    <ui.Modal title={`Carta de descuento · servicio ${a.servicio}`} onClose={onClose} width={680}
      footer={<><button className="amg-btn" onClick={onClose}>Cerrar</button>
        <button className="amg-btn" disabled={busy || !hallazgo.trim()} onClick={() => generar(false)}><Download size={14} /> Solo descargar</button>
        <button className="amg-btn primary" disabled={busy || !numero || !hallazgo.trim()} title={numero ? "" : "El técnico no tiene un celular válido en Personal"} onClick={() => generar(true)}><Send size={14} /> {busy ? "Generando..." : "Descargar y abrir WhatsApp"}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.7 }}>
        Técnico: <b>{C.nombreBonito(nombre) || "sin técnico"}</b> · WhatsApp: {numero ? <span className="amg-mono">+{numero}</span> : <span style={{ color: "var(--red)" }}>sin celular válido en Personal (agrégalo en la ficha del técnico)</span>} · Descuento: <b>{T.fmtCOP(a.valor)}</b>
      </div>
      <label className="amg-label">Detalle del hallazgo (va en la carta; revísalo antes de enviar)</label>
      <textarea className="amg-textarea" rows={6} value={hallazgo} onChange={(e) => setHallazgo(e.target.value)} />
      <label className="amg-label" style={{ marginTop: 10 }}>Mensaje de WhatsApp</label>
      <textarea className="amg-textarea" rows={3} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
      {hecho && <div className="amg-alert" style={{ marginTop: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {hecho}</div>}
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

// Estado de la validación del descuento con el técnico (sql/103), con la justificación al pasar el mouse.
function ChipValidacion({ ui, a }) {
  const e = T.estadoValidacion(a);
  if (!e) return null;
  const color = e === "Aplica" ? "green" : e === "No aplica" ? "gray" : "amber";
  const tip = e === "Por validar" ? "Falta validar con el técnico si el descuento aplica" : `${a.validado_por_nombre ? `${a.validado_por_nombre}: ` : ""}${a.validacion_comentario || ""}`;
  return (
    <div className="amg-validacion-chip" style={{ marginTop: 2, fontFamily: "inherit", whiteSpace: "normal" }} title={tip}>
      <ui.Badge text={e === "Por validar" ? "Por validar con el técnico" : e === "Aplica" ? "Aplica (validado)" : "No aplica (validado)"} color={color} />
      {a.validacion_comentario && <div style={{ fontSize: 11, color: "var(--text-dim)" }}>{a.validacion_comentario.length > 80 ? `${a.validacion_comentario.slice(0, 80)}…` : a.validacion_comentario}</div>}
    </div>
  );
}

// Comentarios de una auditoría, con el motivo del cliente aparte.
function ComentarioAuditoria({ texto, max }) {
  const { motivo, resto } = G.separarMotivo(texto);
  if (!motivo && !resto) return null;
  return (
    <div style={{ color: "var(--text-dim)", whiteSpace: "normal" }} title={resto}>
      {motivo && <div><b>Motivo del cliente:</b> {motivo}</div>}
      {resto && <div>{resto.length > max ? `${resto.slice(0, max)}…` : resto}</div>}
    </div>
  );
}

// Auditoría de una instalación: llamar al cliente y registrar el resultado (según si quedó Realizada o No realizada), si aplica descuento, el valor y comentarios.
export function AuditoriaTvModal({ cfg, session, offer: o, auditoria: a, tecnico, tecnicoId, canEdit, ui, onClose, onSaved }) {
  const deMonitoreo = !!(a && a.monitoreo_id); // copiada de un monitoreo: el resultado de la llamada es opcional
  const realizada = o.ejecucion === "Realizada";
  const resultados = realizada ? T.RESULTADOS_REALIZADA : T.RESULTADOS_AUDITORIA;
  const [resultado, setResultado] = useState(a ? a.resultado || "" : "");
  const [descuento, setDescuento] = useState(a ? (a.aplica_descuento ? "si" : "no") : "");
  const [valor, setValor] = useState(a && a.valor !== null && a.valor !== undefined ? String(a.valor) : "");
  const [comentarios, setComentarios] = useState(() => G.separarMotivo(a && a.comentarios).resto);
  const [motivo, setMotivo] = useState(() => G.separarMotivo(a && a.comentarios).motivo);
  const motivos = G.motivosPosibles(cfg && cfg.objeciones);
  const noTomo = resultado === "No lo realizó";
  // Validación del descuento con el técnico (sql/103): después de poner el valor, se habla con él y se decide si aplica o no, con su justificación.
  const [validacion, setValidacion] = useState((a && a.validacion_tecnico) || "");
  const [justificacion, setJustificacion] = useState((a && a.validacion_comentario) || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Historial de llamadas (sql/105). Una auditoría que ya tiene resultado se puede reabrir para volver a llamar o solo para corregir datos:
  // por defecto cuenta como llamada nueva si la anterior fue "No contesta". El id se fija al abrir, así un reintento de guardado no la cuenta dos veces.
  const yaLlamada = !!(a && a.resultado);
  const [llamadaNueva, setLlamadaNueva] = useState(!yaLlamada || a.resultado === "No contesta");
  const [llamadaId] = useState(() => crypto.randomUUID());
  const [historial, setHistorial] = useState([]);
  useEffect(() => {
    if (!a || !a.id) return undefined;
    let vivo = true;
    T.cargarLlamadasAuditoriaTv(a.id).then((l) => { if (vivo) setHistorial(l); }).catch(() => { /* sin historial la auditoría funciona igual */ });
    return () => { vivo = false; };
  }, [a && a.id]);
  const telefonos = [...new Set((String(o.telefonos || "").match(/\d{7,}/g) || []))];
  // Si se cambia el valor (o se quita el descuento) la validación hecha sobre el valor anterior ya no vale: la base de datos también la borra.
  useEffect(() => {
    if (a && a.validacion_tecnico && validacion === a.validacion_tecnico && (descuento !== "si" || Number(valor) !== Number(a.valor))) { setValidacion(""); setJustificacion(""); }
  }, [descuento, valor]);
  useEffect(() => { setError(""); }, [resultado, descuento, valor, validacion, justificacion]); // el aviso se quita al corregir el campo
  // El descuento al técnico es fijo: lo que se envía a Biver por ese servicio (lib/tv/tvCobro). Solo se escribe a mano si el servicio no tiene uno de los dos precios.
  // En una realizada no hay valor fijo: se escribe según lo que se haya encontrado.
  const fijo = realizada ? null : valorBiver(o);
  // Una auditoría que ya tenía descuento conserva su valor; al quitarlo y volverlo a poner toma el valor fijo.
  const [conservaValor, setConservaValor] = useState(!!(a && a.aplica_descuento && Number(a.valor) > 0));
  const elegirDescuento = (v) => {
    setDescuento(v);
    if (v !== "si") setConservaValor(false);
    else if (!conservaValor && fijo !== null) setValor(String(fijo));
  };
  const bloqueado = !realizada && (fijo !== null || conservaValor);
  const guardar = async () => {
    setError("");
    if (!resultado && !deMonitoreo) { setError("Elige el resultado de la llamada."); return; }
    if (!descuento) { setError("Indica si aplica descuento."); return; }
    if (descuento === "si" && !(Number(valor) > 0)) { setError("Escribe el valor del descuento."); return; }
    if (descuento === "si" && validacion && !justificacion.trim()) { setError("Escribe la justificación de la validación con el técnico."); return; }
    if (descuento === "si" && !validacion && justificacion.trim()) { setError("Elige si el descuento aplica o no aplica, según lo validado con el técnico."); return; }
    setBusy(true);
    // La validación solo se envía si hay algo que guardar o que borrar (así la auditoría se guarda aunque el SQL 103 aún no esté).
    const conValidacion = validacion || (a && a.validacion_tecnico) ? { decision: validacion, comentario: justificacion } : undefined;
    try { await T.guardarAuditoriaTv({ offer: o, auditId: a && a.id, tecnico: { id: tecnicoId, name: tecnico }, resultado, aplicaDescuento: descuento === "si", valor, comentarios: G.unirMotivo(noTomo ? motivo : "", comentarios), validacion: conValidacion, llamadaId: resultado && llamadaNueva ? llamadaId : undefined }); await onSaved(); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <ui.Modal title={`Auditoría · servicio ${o.servicio}`} onClose={onClose} width={640}
      footer={<><button className="amg-btn" onClick={onClose}>{canEdit ? "Cancelar" : "Cerrar"}</button>{canEdit && <button className="amg-btn primary" disabled={busy} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar auditoría"}</button>}</>}>
      <div style={{ fontSize: 13, lineHeight: 1.7, marginBottom: 12 }}>
        <div><b>{o.cliente}</b> · {[o.ciudad, o.direccion].filter(Boolean).join(" · ")}</div>
        <div>Fecha del servicio: {o.fecha_prog ? ui.fmtDate(o.fecha_prog) : "-"} · Técnico: <b>{tecnico || "sin técnico"}</b> · Valor acordado: {T.fmtCOP(o.valor_total)}</div>
        {realizada && <div className="amg-aud-cobrado">Instalación realizada · Cobrado registrado: <b>{o.valor_cobrado !== null && o.valor_cobrado !== undefined ? T.fmtCOP(o.valor_cobrado) : "sin dato"}</b></div>}
        {!realizada && o.ejecucion_nota && <div style={{ color: "var(--text-dim)" }}>Motivo de no realizada: {o.ejecucion_nota}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          {telefonos.length ? telefonos.map((t) => <a key={t} className="amg-btn" style={{ textDecoration: "none", padding: "3px 10px" }} href={`tel:${t}`}><Phone size={12} /> {t}</a>) : <span style={{ color: "var(--red)" }}>Sin teléfono</span>}
        </div>
      </div>
      {deMonitoreo && <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>Copiada del monitoreo <b>{a.monitoreo_no}</b>.</div>}
      {canEdit && realizada && (
        <div className="amg-guion-realizada amg-card" style={{ padding: 10, marginBottom: 10, fontSize: 12.5, lineHeight: 1.6, background: "var(--panel-2)" }}>
          <b>Pregúntele al cliente:</b> ¿le instalaron el televisor?, ¿quedó a su gusto? y ¿cuánto pagó por la instalación?
          <div style={{ color: "var(--text-faint)" }}>Es una llamada para saber cómo le fue: no diga que es una auditoría ni mencione descuentos.</div>
        </div>
      )}
      {canEdit && !realizada && <GuionLlamada ramas={G.RAMAS} tono="Es una llamada para saber cómo le fue: no diga que es una auditoría, no acuse al técnico ni mencione descuentos." saludo={G.saludo({ cliente: o.cliente, agente: session && session.name, fecha: o.fecha_prog ? ui.fmtDate(o.fecha_prog) : "" })} resultado={resultado} onResultado={setResultado} inicial={!a || a.resultado === "No contesta"} />}
      <label className="amg-label">Resultado de la llamada al cliente{deMonitoreo ? "" : " *"}</label>
      <select className="amg-select" value={resultado} disabled={!canEdit} onChange={(e) => setResultado(e.target.value)} style={{ marginBottom: 10 }}><option value="">Seleccionar...</option>{(resultado && !resultados.includes(resultado) ? [resultado, ...resultados] : resultados).map((r) => <option key={r}>{r}</option>)}</select>
      {canEdit && yaLlamada && (
        <label className="amg-aud-llamada-nueva" style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginBottom: 12 }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={llamadaNueva} onChange={(e) => setLlamadaNueva(e.target.checked)} />
          <span>Esta es una llamada nueva al cliente<span style={{ display: "block", fontSize: 11.5, color: "var(--text-faint)" }}>{llamadaNueva ? "Se suma al historial y al reporte de llamadas. Desmárcala si solo vas a corregir datos." : "Solo se corrigen los datos de la auditoría: no suma como llamada."}</span></span>
        </label>
      )}
      {noTomo && (
        <div style={{ marginBottom: 10 }}>
          <label className="amg-label">¿Por qué no la tomó con nosotros? (motivo que da el cliente)</label>
          <select className="amg-select amg-motivo-cliente" value={motivo} disabled={!canEdit} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Sin dato</option>
            {(motivo && !motivos.includes(motivo) ? [motivo, ...motivos] : motivos).map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 10 }}>
        <div><label className="amg-label">¿Aplica descuento? *</label>
          <select className="amg-select" value={descuento} disabled={!canEdit} onChange={(e) => elegirDescuento(e.target.value)}><option value="">Seleccionar...</option><option value="si">Sí aplica</option><option value="no">No aplica</option></select></div>
        <div><label className="amg-label">Valor del descuento{descuento === "si" ? " *" : ""}</label>
          <input type="number" min="0" className="amg-input amg-valor-descuento" value={descuento === "si" ? valor : ""} disabled={!canEdit || descuento !== "si" || bloqueado} placeholder={descuento === "si" ? "" : "solo si aplica"} onChange={(e) => setValor(e.target.value)} /></div>
      </div>
      {descuento === "si" && (
        <div className="amg-nota-descuento" style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: -4, marginBottom: 10 }}>
          {realizada ? "Escriba el valor a descontar." : conservaValor && Number(valor) !== fijo
            ? `Valor guardado antes.${fijo !== null ? ` Para dejar el valor fijo (${T.fmtCOP(fijo)}), cambie a «No aplica» y vuelva a «Sí aplica».` : ""}`
            : fijo !== null
              ? `Valor fijo: lo que se envía a Biver por este servicio${o.descuento_cliente ? " (con descuento al cliente)" : ""}.`
              : "Este servicio no tiene uno de los dos precios: escriba el valor."}
        </div>
      )}
      {descuento === "si" && Number(valor) > 0 && (
        <div className="amg-validacion-tecnico amg-card" style={{ padding: 12, marginBottom: 12, background: "var(--panel-2)" }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Validación con el técnico</div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>Hable con {tecnico || "el técnico"} sobre este descuento de {T.fmtCOP(valor)} y registre si aplica o no. La justificación es interna: el técnico no la ve.</div>
          <label className="amg-label">¿El descuento aplica?</label>
          <select className="amg-select amg-validacion-select" value={validacion} disabled={!canEdit} onChange={(e) => setValidacion(e.target.value)} style={{ marginBottom: 8 }}>
            <option value="">Por validar con el técnico</option><option value="Aplica">Sí aplica (el técnico lo acepta)</option><option value="No aplica">No aplica (se retira el descuento)</option>
          </select>
          {(validacion || justificacion) && <>
            <label className="amg-label">Justificación *</label>
            <textarea className="amg-textarea amg-validacion-justificacion" rows={2} value={justificacion} disabled={!canEdit} onChange={(e) => setJustificacion(e.target.value)} placeholder={validacion === "No aplica" ? "Por qué no aplica: lo que explicó el técnico, evidencia..." : "Por qué aplica: lo que confirmó el técnico..."} />
          </>}
          {a && a.validado_por_nombre && a.validacion_tecnico && validacion === a.validacion_tecnico && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Validado por {a.validado_por_nombre} · {fmtHora(a.validado_at)}</div>}
          {validacion === "No aplica" && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Con «No aplica» el descuento deja de sumar en los totales y no se genera la carta.</div>}
        </div>
      )}
      <label className="amg-label">Comentarios</label>
      <textarea className="amg-textarea" rows={3} value={comentarios} disabled={!canEdit} onChange={(e) => setComentarios(e.target.value)} placeholder="Lo que dijo el cliente, quién atendió la llamada..." />
      {a && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Última auditoría: {a.auditado_por_nombre || "-"} · {fmtHora(a.auditado_at)}</div>}
      {historial.length > 0 && (
        <div className="amg-aud-historial" style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: 8, lineHeight: 1.6 }}>
          <b>Llamadas registradas ({historial.length})</b>
          {historial.map((h) => <div key={h.id}>{fmtHora(h.created_at)} · {h.created_by_name || "-"} · <b>{h.resultado}</b>{h.comentarios ? ` — ${h.comentarios}` : ""}</div>)}
        </div>
      )}
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

function EjecucionModal({ offer, tecDefault, tecnicos, cfg, esTecnico, ui, session, onClose, onSaved }) {
  const indeciso = offer.estado === "Indeciso";
  // Si no se realizó o se reprogramó, el motivo se elige de las objeciones de Maestros → Instalación de TV (u "Otra"); se guarda como "Objeción" o "Objeción — detalle".
  const objs = ((cfg && cfg.objeciones) || []).map((o) => o.objecion).filter(Boolean);
  const notaIni = offer.ejecucion_nota || "";
  const sep = notaIni.indexOf(" — ");
  const parteMotivo = sep >= 0 ? notaIni.slice(0, sep) : notaIni;
  const motivoIni = offer.ejecucion && offer.ejecucion !== "Realizada" && notaIni ? (objs.includes(parteMotivo) || parteMotivo === "Otra" ? parteMotivo : "Otra") : "";
  const detalleIni = offer.ejecucion === "Realizada" ? notaIni : (motivoIni && (objs.includes(parteMotivo) || parteMotivo === "Otra") ? (sep >= 0 ? notaIni.slice(sep + 3) : "") : notaIni);
  const [f, setF] = useState({
    ejecucion: offer.ejecucion || "", tecnicoId: esTecnico ? (session.technicianId || "") : offer.sin_tecnico ? SIN_TECNICO_TV : (offer.tecnico_id || tecDefault || ""), motivo: motivoIni,
    descuento: !!offer.descuento_cliente,
    // Valor cobrado y valor a Biver salen de las reglas fijas (lib/tv/tvCobro); si ya está realizada se muestra lo guardado.
    valorCobrado: offer.ejecucion === "Realizada" && offer.valor_cobrado !== null && offer.valor_cobrado !== undefined ? offer.valor_cobrado : valorACobrar(offer) || "",
    valorFacturado: offer.ejecucion === "Realizada" ? offer.valor_facturado ?? "" : valorBiver(offer) ?? "",
    comprobanteOk: !!offer.comprobante_ok, comprobanteRef: offer.comprobante_ref || "", nomina: offer.ejecucion === "Realizada" && esNomina(offer.ejecucion_nota),
    reclamo: offer.reclamo || "", nota: detalleIni, envioQuien: offer.envio_quien || "", envioMonto: offer.envio_monto || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [archivo, setArchivo] = useState(null);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const realizada = f.ejecucion === "Realizada";
  const nadaQueEnviar = !esTecnico && f.valorFacturado !== "" && Number(f.valorFacturado) === 0;
  const pideSoporte = realizada && !f.nomina && !nadaQueEnviar;
  const esAdmin = session.role === "admin"; // solo el administrador cambia el valor cobrado
  const conDescuento = { ...offer, descuento_cliente: f.descuento };
  const ponerDescuento = (v) => { const o = { ...offer, descuento_cliente: v }; set({ descuento: v, valorCobrado: valorACobrar(o) || "", valorFacturado: valorBiver(o) ?? "" }); };

  const guardar = async () => {
    setError("");
    if (!f.ejecucion) return setError("Elige qué pasó con la instalación.");
    if (!f.tecnicoId) return setError("Elige el técnico que hizo (o debía hacer) la instalación, o \"Sin técnico\".");
    if (realizada && (f.valorCobrado === "" || f.valorCobrado === null) && (esAdmin || Number(offer.valor_total) > 0)) return setError("Escribe el valor cobrado.");
    // El soporte de la transferencia a Biver es obligatorio, salvo descuento por nómina o cuando no hay nada que enviar. La referencia es opcional,
    // pero si se escribe debe parecer un número de comprobante (la conciliación cruza por ella). Lo que ya estaba registrado se puede seguir editando.
    if (pideSoporte) {
      const yaSinRef = offer.ejecucion === "Realizada" && !referenciaValida(offer.comprobante_ref) && f.comprobanteRef.trim() === String(offer.comprobante_ref || "").trim();
      if (f.comprobanteRef.trim() && !referenciaValida(f.comprobanteRef) && !yaSinRef) return setError("La referencia no parece un número de comprobante (mínimo 4 dígitos). Corrígela o déjala vacía.");
      if (!archivo && !offer.soporte_pago_path && offer.ejecucion !== "Realizada") return setError("Adjunta el soporte de pago: la foto o el PDF del comprobante de la transferencia.");
    }
    const nota = f.nomina && !esNomina(f.nota) ? ["Descontado por nómina", f.nota.trim()].filter(Boolean).join(". ") : f.nota.trim();
    if (!realizada && !f.motivo) return setError("Elige la objeción principal (por qué no se realizó o se reprogramó).");
    if (!realizada && f.motivo === "Otra" && !f.nota.trim()) return setError("Escribe cuál fue el motivo.");
    setBusy(true);
    // El soporte se sube primero: así no queda un cobro registrado sin él si la subida falla.
    if (realizada && archivo) {
      try { await T.subirSoporte(offer, archivo, session); }
      catch (e) { setError(`No se pudo subir el soporte, así que no se guardó el resultado: ${e.message}`); setBusy(false); return; }
    }
    try {
      await T.registrarEjecucion({ offer, session, soloTecnico: esTecnico, datos: {
        ejecucion: f.ejecucion, tecnicoId: f.tecnicoId === SIN_TECNICO_TV ? null : f.tecnicoId, sinTecnico: f.tecnicoId === SIN_TECNICO_TV, valorCobrado: f.valorCobrado, valorFacturado: f.valorFacturado, envioQuien: f.nomina ? "" : f.envioQuien, envioMonto: f.nomina ? "" : f.envioMonto, cobroMetodo: "Transferencia", comprobanteOk: f.comprobanteOk, comprobanteRef: f.comprobanteRef.trim(),
        descuentoCliente: f.descuento, reclamo: f.reclamo.trim(), nota: realizada ? nota : (f.motivo + (f.nota.trim() ? " — " + f.nota.trim() : "")),
        convertidoEnCasa: indeciso ? (realizada ? true : f.ejecucion === "No realizada" && f.motivo ? false : null) : null,
      } });
    } catch (e) { setError(`${e.message}. Si es la primera vez, falta correr el SQL de la fase 2 (sql/20), el del valor facturado (sql/30) y el de "Sin técnico" (sql/82) en Supabase.`); setBusy(false); return; }
    onSaved();
  };

  return (
    <ui.Modal title={`Resultado de la instalación · Servicio ${offer.servicio}`} onClose={busy ? () => {} : onClose} width={620}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={busy} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : "Guardar"}</button></>}>
      <div style={{ fontSize: 13 }}>
        <div className="amg-card" style={{ padding: 10, marginBottom: 12 }}>
          <b>{offer.cliente}</b> · {offer.direccion}, {offer.ciudad}<br />
          Oferta: <ui.Badge text={offer.estado} color={ESTADO_COLOR[offer.estado]} /> {T.televisoresDe(offer) ? `${T.televisoresDe(offer).length} TV (${T.detalleTvs(offer)}) · ` : offer.pulgadas ? `${offer.pulgadas}" · ` : ""}<b>{T.fmtCOP(offer.valor_total)}</b> · pago acordado: {offer.forma_pago || "-"}
          <div className="amg-a-cobrar" style={{ marginTop: 4 }}>Cobrar al cliente: <b>{T.fmtCOP(valorACobrar(conDescuento))}</b>{f.descuento ? <span style={{ color: "var(--accent)" }}> (con descuento de {T.fmtCOP(descuentoAlCliente(offer))})</span> : null}</div>
          {indeciso && <div style={{ color: "var(--accent)", marginTop: 4 }}>Cliente indeciso: el técnico lo conversa en casa. Si acepta allá y se instala, marca Realizada.</div>}
        </div>

        {!esTecnico && (
          <label className="amg-descuento-resultado" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
            <input type="checkbox" checked={f.descuento} onChange={(e) => ponerDescuento(e.target.checked)} /> Aplica descuento al cliente ({T.fmtCOP(descuentoAlCliente(offer))}; a Biver se envían {T.fmtCOP(descuentoABiver(offer))} menos)
          </label>
        )}

        <label className="amg-label">¿Qué pasó?</label>
        <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
          {["Realizada", "No realizada", "Reprogramada"].map((r) => <button key={r} className={`amg-btn ${f.ejecucion === r ? "primary" : ""}`} onClick={() => set({ ejecucion: r })}>{r === "Realizada" && indeciso ? "Realizada (aceptó en casa)" : r === "No realizada" && indeciso ? "No realizada (no aceptó en casa)" : r}</button>)}
        </div>

        <div style={{ marginBottom: 12 }}>
          <label className="amg-label">Técnico *</label>
          <select className="amg-select" disabled={esTecnico} value={f.tecnicoId} onChange={(e) => set({ tecnicoId: e.target.value })}><option value="">Seleccionar...</option>{!esTecnico && <option value={SIN_TECNICO_TV}>Sin técnico</option>}{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          {f.tecnicoId === SIN_TECNICO_TV && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Esta instalación no se le contará a ningún técnico (concreción y Técnico integral).</div>}
        </div>

        {realizada && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
            <div><label className="amg-label">Valor cobrado *</label><input type="number" min="0" className="amg-input amg-mono amg-valor-cobrado" disabled={!esAdmin} title={esAdmin ? undefined : "Valor fijo: solo el administrador lo puede cambiar"} value={f.valorCobrado} onChange={(e) => set({ valorCobrado: e.target.value === "" ? "" : Number(e.target.value) })} />
              {Number(f.valorCobrado) !== valorACobrar(conDescuento) && offer.valor_total ? <div style={{ fontSize: 11, color: "var(--accent)" }}>Acordado: {T.fmtCOP(valorACobrar(conDescuento))}</div> : null}
              {!esAdmin && !(Number(offer.valor_total) > 0) ? <div style={{ fontSize: 11, color: "var(--red)" }}>Sin valor acordado: lo completa el administrador.</div> : null}</div>
            <div><label className="amg-label">Valor Enviado a Biver</label><input type="number" min="0" className="amg-input amg-mono amg-valor-biver" disabled={esTecnico} title={esTecnico ? "Valor fijo" : undefined} value={f.valorFacturado} onChange={(e) => set({ valorFacturado: e.target.value === "" ? "" : Number(e.target.value) })} placeholder="Monto enviado a Biver por la instalación" />
              <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>{esTecnico ? (f.valorFacturado === "" ? "Este valor no tiene tarifa fija: lo completa el operador." : "Valor fijo según lo cobrado al cliente.") : valorBiver(conDescuento) === null ? "Valor acordado sin tarifa fija: escríbelo." : sobreTarifa(conDescuento) ? `Calculado: ${T.fmtCOP(valorBiver(conDescuento))}. Se cobra ${T.fmtCOP(Math.abs(sobreTarifa(conDescuento)))} ${sobreTarifa(conDescuento) > 0 ? "sobre" : "menos que"} la tarifa: Biver y el técnico se lo reparten por mitades.` : `Tarifa fija: ${T.fmtCOP(valorBiver(conDescuento))}.`}</div></div>
            <div><label className="amg-label">Referencia de la transferencia (opcional)</label><input className="amg-input amg-referencia" placeholder="Número que aparece en el comprobante" value={f.comprobanteRef} onChange={(e) => set({ comprobanteRef: e.target.value })} /></div>
            <div style={{ fontSize: 11.5, color: "var(--text-faint)", alignSelf: "end" }}>El pago es siempre por transferencia: no se recibe efectivo. Si un solo comprobante paga varios servicios, escribe la misma referencia y adjunta el mismo archivo en cada uno.</div>
            {!esTecnico && !f.nomina && (
              <>
                <div><label className="amg-label">¿Quién envió?</label>
                  <select className="amg-select amg-envio-quien" value={f.envioQuien} onChange={(e) => set({ envioQuien: e.target.value })}><option value="">Sin definir</option><option value="Cliente">El cliente</option><option value="Técnico">El técnico</option></select></div>
                <div><label className="amg-label">¿Cuánto envió?</label>
                  <select className="amg-select amg-envio-monto" value={f.envioMonto} onChange={(e) => set({ envioMonto: e.target.value })}><option value="">Sin definir</option><option value="Completa">Tarifa completa</option><option value="Ganancia">Solo ganancia Biver</option></select>
                  {f.envioMonto === "Completa" && Number(f.valorCobrado) > 0 && Number(f.valorFacturado) > 0 ? <div style={{ fontSize: 11, color: "var(--accent)", marginTop: 2 }}>Parte del técnico: {T.fmtCOP(Math.max(0, Number(f.valorCobrado) - Number(f.valorFacturado)))}. «Valor enviado a Biver» sigue siendo la ganancia de Biver.</div> : null}</div>
              </>
            )}
            {!esTecnico && (
              <>
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={f.comprobanteOk} onChange={(e) => set({ comprobanteOk: e.target.checked })} /> Comprobante verificado</label>
                <label className="amg-por-nomina" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={f.nomina} onChange={(e) => set({ nomina: e.target.checked })} /> Se descuenta por nómina (sin transferencia)</label>
              </>
            )}
            <div style={{ gridColumn: "1 / -1" }}><DatosTransferencia cfg={cfg} compacto /></div>
          </div>
        )}

        {realizada && (
          <div style={{ marginBottom: 12 }}>
            <label className="amg-label">Soporte de pago (comprobante de la transferencia){pideSoporte && !offer.soporte_pago_path && offer.ejecucion !== "Realizada" ? " *" : ""}</label>
            <input className="amg-soporte" type="file" accept="image/*,application/pdf" onChange={(e) => setArchivo(e.target.files[0] || null)} />
            <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>
              Foto o PDF de hasta 5 MB (las fotos se reducen solas). También se puede adjuntar después desde la tabla.
              {offer.soporte_pago_path ? ` Ya hay un soporte (${offer.soporte_pago_nombre || "archivo"}); si subes otro, pasa a ser el vigente y el anterior queda guardado.` : ""}
            </div>
          </div>
        )}
        {realizada ? (
          <><label className="amg-label">Observación (opcional)</label>
            <textarea className="amg-textarea" rows={2} value={f.nota} onChange={(e) => set({ nota: e.target.value })} /></>
        ) : (
          <><label className="amg-label">Objeción principal *</label>
            <select className="amg-select" value={f.motivo} onChange={(e) => set({ motivo: e.target.value })}>
              <option value="">Seleccionar...</option>{objs.map((o) => <option key={o}>{o}</option>)}<option>Otra</option>
            </select>
            <label className="amg-label" style={{ marginTop: 8 }}>{f.motivo === "Otra" ? "¿Cuál fue el motivo? *" : "Detalle (opcional)"}</label>
            <textarea className="amg-textarea" rows={2} value={f.nota} onChange={(e) => set({ nota: e.target.value })} /></>
        )}
        <label className="amg-label" style={{ marginTop: 10 }}>Reclamo o problema posterior a la instalación (opcional)</label>
        <textarea className="amg-textarea" rows={2} value={f.reclamo} onChange={(e) => set({ reclamo: e.target.value })} />
        {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
      </div>
    </ui.Modal>
  );
}

/* ------------------------------ Concreción y cobro ------------------------------ */

function Concrecion({ db, zona, usuarios, ui, cfg }) {
  const hoy = ui.todayISO();
  const [from, setFrom] = useState(addDays(hoy, -6));
  const [to, setTo] = useState(hoy);
  const [offers, setOffers] = useState([]);
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const tecnicos = useMemo(() => Object.fromEntries(db.technicians.map((t) => [t.id, t.name])), [db.technicians]);

  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    T.loadOffersRange({ from, to }).then((o) => { if (alive) setOffers(o); }).catch((e) => { if (alive) setError(e.message); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [from, to]);

  // Si la oferta aún no tiene técnico registrado, se usa el que tiene asignado el servicio de armado.
  const tecDeServicio = useMemo(() => { const m = {}; (db.services || []).forEach((s) => { if (s.technicianId && s.servicioExterno) m[String(s.servicioExterno)] = s.technicianId; }); return m; }, [db.services]);
  // Y si el servicio ya no tiene técnico en Carga (volvió a Pendientes), el que le asignó el histórico de asignación.
  const [tecHist, setTecHist] = useState({});
  const faltanClave = useMemo(() => [...new Set(offers.filter((o) => !o.tecnico_id && !o.sin_tecnico && !tecDeServicio[String(o.servicio)]).map((o) => String(o.servicio)))].sort().join("|"), [offers, tecDeServicio]);
  useEffect(() => {
    if (!faltanClave) return undefined;
    let alive = true;
    T.tecnicosDeHistorico(faltanClave.split("|")).then((m) => { if (alive) setTecHist(m); }).catch(() => {});
    return () => { alive = false; };
  }, [faltanClave]);
  const deptos = useMemo(() => [...new Set(offers.map((o) => o.departamento).filter(Boolean))].sort(), [offers]);
  const ofertas = useMemo(() => offers.filter((o) => zona.pasa(o.departamento, depto, coord)).map((o) => (o.tecnico_id || o.sin_tecnico ? o : { ...o, tecnico_id: tecDeServicio[String(o.servicio)] || tecHist[String(o.servicio)] || null })), [offers, tecDeServicio, tecHist, depto, coord, zona.nombres]);
  const c = useMemo(() => T.calcConcrecion(ofertas, { usuarios, tecnicos }), [ofertas, usuarios, tecnicos]);
  const t = c.total;
  // Ranking de técnicos: ordenado por concreción y cobrado (o por lo que se elija en la tabla). Solo se numeran los que tienen un mínimo de instalaciones programadas.
  const [orden, setOrden] = useState({ campo: "concrecion", dir: "desc" });
  const [minimo, setMinimo] = useState(3);
  const ranking = useMemo(() => {
    const min = Math.max(1, Number(minimo) || 1);
    const valor = (g, campo) => (campo === "cobrado" ? g.cobrado : campo === "programadas" ? g.programadas : g.concrecionTecnico);
    const otro = (campo) => (campo === "cobrado" ? "concrecion" : "cobrado");
    const sg = orden.dir === "asc" ? 1 : -1;
    const comparar = (a, b) => sg * (valor(a, orden.campo) - valor(b, orden.campo)) || -(valor(a, otro(orden.campo)) - valor(b, otro(orden.campo))) || b.programadas - a.programadas || a.clave.localeCompare(b.clave, "es");
    const reales = c.porTecnico.filter((g) => g.clave !== "Sin técnico");
    const califican = reales.filter((g) => g.programadas >= min).sort(comparar).map((g, i) => ({ ...g, puesto: i + 1 }));
    const pocas = reales.filter((g) => g.programadas < min).sort(comparar).map((g) => ({ ...g, puesto: null }));
    const sinTecnico = c.porTecnico.filter((g) => g.clave === "Sin técnico").map((g) => ({ ...g, puesto: null }));
    return { califican, filas: [...califican, ...pocas, ...sinTecnico], min };
  }, [c, orden, minimo]);
  // Mejores y peores 10 por concreción (y cobrado como desempate), sin importar cómo se ordene la tabla; los peores no repiten a los mejores.
  const mejoresPeores = useMemo(() => {
    const mejor = [...ranking.califican].sort((a, b) => b.concrecionTecnico - a.concrecionTecnico || b.cobrado - a.cobrado || b.programadas - a.programadas || a.clave.localeCompare(b.clave, "es")).map((g, i) => ({ ...g, puestoConcrecion: i + 1 }));
    const mejores = mejor.slice(0, 10);
    const peores = mejor.slice(mejores.length).reverse().slice(0, 10);
    return { mejores, peores };
  }, [ranking]);

  // Tendencia de la concreción: por día (30 días) o por mes (6 meses), con los mismos filtros de departamento y coordinador. No depende del rango de fechas de arriba.
  const [vistaTendencia, setVistaTendencia] = useState("dia");
  const [ofertasTendencia, setOfertasTendencia] = useState([]);
  const [errorTendencia, setErrorTendencia] = useState("");
  useEffect(() => {
    let alive = true;
    const desde = new Date(`${hoy}T12:00:00`); desde.setMonth(desde.getMonth() - 5); desde.setDate(1);
    const iso = `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, "0")}-01`;
    T.loadOffersRange({ from: iso, to: hoy }).then((o) => { if (alive) { setOfertasTendencia(o); setErrorTendencia(""); } }).catch((e) => { if (alive) setErrorTendencia(e.message); });
    return () => { alive = false; };
  }, [hoy]);
  const tendencia = useMemo(() => T.tendenciaConcrecion(ofertasTendencia.filter((o) => zona.pasa(o.departamento, depto, coord)), { por: vistaTendencia, hoy }), [ofertasTendencia, vistaTendencia, depto, coord, zona.nombres, hoy]);
  const meta = (ok) => ({ color: ok ? "var(--green)" : "var(--red)" });

  const Tabla = ({ titulo, filas, col, tecnico }) => (
    <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13 }}>{titulo}</div>
      <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
        <thead><tr><th>{col}</th><th>Contactados</th><th>Aceptaron</th><th>Indecisos</th><th>Programadas</th><th>Realizadas</th><th>No realiz.</th><th>Repro.</th><th>Sin resultado</th><th>{tecnico ? "Concreción (realiz. ÷ programadas)" : "Concreción (aceptaron + indecisos ÷ gestiones)"}</th><th>Cumplimiento</th><th>Indecisos convertidos</th><th>Cobrado</th></tr></thead>
        <tbody>
          {filas.map((g) => {
            const conc = tecnico ? g.concrecionTecnico : g.concrecionGestor;
            return (
              <tr key={g.clave}><td>{g.clave}</td><td className="amg-mono">{g.contactados}</td><td className="amg-mono">{g.aceptaron}</td><td className="amg-mono">{g.indecisos}</td><td className="amg-mono">{g.programadas}</td>
                <td className="amg-mono" style={{ color: "var(--green)" }}>{g.realizadas}</td><td className="amg-mono">{g.noRealizadas}</td><td className="amg-mono">{g.reprogramadas}</td><td className="amg-mono">{g.pendientes}</td>
                <td className="amg-mono" style={{ fontWeight: 600 }}>{pct1(conc)}</td><td className="amg-mono" style={meta(g.cumplimiento >= 95 || g.realizadas + g.noRealizadas + g.reprogramadas === 0)}>{g.realizadas + g.noRealizadas + g.reprogramadas ? pct1(g.cumplimiento) : "-"}</td>
                <td className="amg-mono">{g.indecisos ? `${g.convertidos} de ${g.indecisos} (${pct1(g.conversionCasa)})` : "-"}</td><td className="amg-mono">{T.fmtCOP(g.cobrado)}</td></tr>
            );
          })}
          {filas.length === 0 && <tr><td colSpan={13} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Sin datos en este rango.</td></tr>}
        </tbody>
      </TablaOrdenable>
    </div>
  );

  const exportar = () => ui.downloadCSV("concrecion_instalacion_tv.csv",
    ["Técnico", "Programadas", "Realizadas", "No realizadas", "Reprogramadas", "Sin resultado", "% concreción", "% cumplimiento", "Indecisos", "Indecisos convertidos", "Cobrado", "Valor enviado a Biver", "Comprobantes pendientes", "Reclamos"],
    ranking.filas.map((g) => [g.clave, g.programadas, g.realizadas, g.noRealizadas, g.reprogramadas, g.pendientes, pct1(g.concrecionTecnico), pct1(g.cumplimiento), g.indecisos, g.convertidos, g.cobrado, g.facturado, g.comprobantesPendientes, g.reclamos]));

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label className="amg-label" style={{ margin: 0 }}>Servicios desde</label><input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <label className="amg-label" style={{ margin: 0 }}>hasta</label><input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        {[["Hoy", 0], ["7 días", 6], ["30 días", 29]].map(([tt, n]) => <button key={tt} className="amg-btn" onClick={() => { setFrom(addDays(hoy, -n)); setTo(hoy); }}>{tt}</button>)}
        <FiltrosZona zona={zona} depto={depto} setDepto={setDepto} coord={coord} setCoord={setCoord} deptos={deptos} />
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportar}><Download size={14} /> Exportar por técnico (CSV)</button>
      </div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}. Si es la primera vez, falta correr el SQL de la fase 2 (sql/20) en Supabase.</div>}
      {loading && <div style={{ color: "var(--text-faint)", marginBottom: 8 }}>Calculando...</div>}

      {cfg && (() => {
        const obj = cfg.objetivos || {};
        const rec = T.metaRecaudo(obj.recaudoMes, from, to);
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px,1fr))", gap: 12, marginBottom: 14 }}>
            <ObjetivoCard titulo="Concreción" actual={t.gestiones ? pct1(t.concrecionGestor) : "-"} meta={pct1(obj.concrecion)} avance={t.gestiones ? T.avanceObjetivo(t.concrecionGestor, obj.concrecion) : null} sub={`${t.aceptaron + t.indecisos} (aceptaron + indecisos) de ${t.gestiones} gestiones`} />
            <ObjetivoCard titulo="Cobro sobre lo programado" actual={t.valorProgramado ? pct1(t.cobroSobreProgramado) : "-"} meta={pct1(obj.cobro)} avance={t.valorProgramado ? T.avanceObjetivo(t.cobroSobreProgramado, obj.cobro) : null} sub={`Cobrado ${T.fmtCOP(t.cobrado)} de ${T.fmtCOP(t.valorProgramado)} programados`} />
            <ObjetivoCard titulo="Dinero a recaudar (ingresado a Biver)" actual={T.fmtCOP(t.facturado)} meta={T.fmtCOP(rec.meta)} avance={T.avanceObjetivo(t.facturado, rec.meta)}
              sub={`Faltan ${T.fmtCOP(Math.max(0, rec.meta - t.facturado))} · meta mensual ${T.fmtCOP(obj.recaudoMes)} prorrateada por ${rec.dias} día(s) · cobrado a los clientes: ${T.fmtCOP(t.cobrado)}${t.sinFacturar ? ` · ${t.sinFacturar} realizada(s) sin valor enviado` : ""}`} />
            <ObjetivoCard titulo="Cumplimiento de instalaciones" actual={t.realizadas + t.noRealizadas + t.reprogramadas ? pct1(t.cumplimiento) : "-"} meta="95.0%" avance={t.realizadas + t.noRealizadas + t.reprogramadas ? T.avanceObjetivo(t.cumplimiento, 95) : null} sub="realizadas ÷ con resultado" />
          </div>
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Clientes contactados" value={t.contactados} sub={`${t.aceptaron} aceptaron · ${t.indecisos} indecisos`} />
        <ui.StatCard label="Instalaciones programadas" value={t.programadas} sub={`${t.pendientes} sin resultado${t.particulares ? ` · ${t.particulares} de particulares (no cuentan como gestiones)` : ""}`} />
        <ui.StatCard label="Realizadas" value={t.realizadas} sub={`${t.noRealizadas} no realizadas · ${t.reprogramadas} reprogramadas`} accent />
        <ui.StatCard label="Concreción de las gestiones" value={t.gestiones ? pct1(t.concrecionGestor) : "-"} sub={`aceptaron + indecisos ÷ ${t.gestiones} gestiones`} />
        <ui.StatCard label="Concreción del técnico" value={pct1(t.concrecionTecnico)} sub="realizadas ÷ programadas" />
        <ui.StatCard label="Cumplimiento" value={<span style={meta(t.cumplimiento >= 95 || t.realizadas + t.noRealizadas + t.reprogramadas === 0)}>{t.realizadas + t.noRealizadas + t.reprogramadas ? pct1(t.cumplimiento) : "-"}</span>} sub="realizadas ÷ con resultado · meta ≥ 95%" />
        <ui.StatCard label="Indecisos convertidos" value={t.indecisos ? pct1(t.conversionCasa) : "-"} sub={`${t.convertidos} de ${t.indecisos} aceptaron en casa`} />
        <ui.StatCard label="Cobrado" value={T.fmtCOP(t.cobrado)} sub="valor pagado por los clientes" />
        <ui.StatCard label="Enviado a Biver" value={T.fmtCOP(t.facturado)} sub={`${t.sinFacturar} realizadas sin valor enviado`} />
        <ui.StatCard label="Comprobantes pendientes" value={t.comprobantesPendientes} sub="realizadas sin comprobante verificado" />
        <ui.StatCard label="Reclamos" value={t.reclamos} />
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14, borderColor: c.alertas.length ? "var(--red)" : undefined }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: c.alertas.length ? "var(--red)" : "var(--green)" }}>{c.alertas.length ? `Señales de alerta (${c.alertas.length})` : "Sin señales de alerta en este rango"}</div>
        {c.alertas.length > 0 && (
          <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Alerta</th><th>Servicio</th><th>Técnico</th><th>Valor</th><th>Detalle</th></tr></thead>
            <tbody>{c.alertas.map((a, i) => <tr key={i}><td><ui.Badge text={a.tipo} color="red" /></td><td className="amg-mono">{a.servicio}</td><td>{a.tecnico}</td><td className="amg-mono">{a.valor === null ? "-" : T.fmtCOP(a.valor)}</td><td>{a.detalle}</td></tr>)}</tbody>
          </TablaOrdenable>
        )}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Transferencias sin comprobante verificado o sin soporte, cobros que difieren más de 5 % de lo acordado y realizadas sin valor cobrado.</div>
      </div>

      <div className="amg-card amg-tendencia-tv" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>Tendencia de la concreción del técnico (realizadas ÷ programadas)</div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            <button className={`amg-btn amg-tendencia-dia ${vistaTendencia === "dia" ? "primary" : ""}`} onClick={() => setVistaTendencia("dia")}>Por día · últimos 30</button>
            <button className={`amg-btn amg-tendencia-mes ${vistaTendencia === "mes" ? "primary" : ""}`} onClick={() => setVistaTendencia("mes")}>Por mes · últimos 6</button>
          </div>
        </div>
        {errorTendencia && <div className="amg-alert danger"><AlertTriangle size={14} /> {errorTendencia}</div>}
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={tendencia.map((x) => ({ ...x, concrecion: x.concrecion === null ? null : Math.round(x.concrecion * 10) / 10 }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: "#6B5D4D", fontSize: 10 }} interval={vistaTendencia === "dia" ? 2 : 0} />
            <YAxis yAxisId="n" tick={{ fill: "#6B5D4D", fontSize: 10 }} allowDecimals={false} /><YAxis yAxisId="p" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: "#6B5D4D", fontSize: 10 }} />
            <Tooltip formatter={(v, nombre) => (nombre === "Concreción" ? (v === null ? "-" : `${v}%`) : v)} /><Legend />
            <Bar yAxisId="n" dataKey="programadas" name="Programadas" fill="#E7C28A" /><Bar yAxisId="n" dataKey="realizadas" name="Realizadas" fill="#3F9D6E" />
            <Line yAxisId="p" type="monotone" dataKey="concrecion" name="Concreción" stroke="#4C7EC9" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
        {(() => {
          const con = tendencia.filter((x) => x.concrecion !== null);
          if (vistaTendencia !== "mes" || con.length < 2) return <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>{vistaTendencia === "dia" ? "Los días recientes pueden verse bajos: la concreción cuenta las instalaciones sin resultado todavía." : ""}</div>;
          const a = con[con.length - 1], b = con[con.length - 2], dif = a.concrecion - b.concrecion;
          return <div className="amg-comparacion-mes" style={{ fontSize: 12.5, marginTop: 6 }}>{a.etiqueta}: <b>{pct1(a.concrecion)}</b> ({a.realizadas} de {a.programadas}) frente a {b.etiqueta}: <b>{pct1(b.concrecion)}</b> ({b.realizadas} de {b.programadas}) · <b style={{ color: dif >= 0 ? "var(--green)" : "var(--red)" }}>{dif >= 0 ? "+" : ""}{dif.toFixed(1)} puntos</b></div>;
        })()}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px,1fr))", gap: 14, marginBottom: 14 }}>
        {[["Mejores 10 técnicos", mejoresPeores.mejores, "var(--green)", "amg-mejores-tv"], ["Peores 10 técnicos", mejoresPeores.peores, "var(--red)", "amg-peores-tv"]].map(([titulo, lista, color, clase]) => (
          <div key={titulo} className={`amg-card ${clase}`} style={{ overflowX: "auto" }}>
            <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13, color }}>{titulo} <span style={{ fontWeight: 400, fontSize: 11.5, color: "var(--text-faint)" }}>por concreción y, en empate, por cobrado</span></div>
            <TablaOrdenable className="amg-table compact" style={{ fontSize: 12.5 }}>
              <thead><tr><th>#</th><th>Técnico</th><th>Programadas</th><th>Realizadas</th><th>Concreción</th><th>Cobrado</th></tr></thead>
              <tbody>
                {lista.map((g, i) => <tr key={g.clave}><td className="amg-mono">{g.puestoConcrecion}</td><td>{g.clave}</td><td className="amg-mono">{g.programadas}</td><td className="amg-mono">{g.realizadas}</td><td className="amg-mono" style={{ fontWeight: 700, color }}>{pct1(g.concrecionTecnico)}</td><td className="amg-mono">{T.fmtCOP(g.cobrado)}</td></tr>)}
                {lista.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-faint)", padding: 14 }}>{ranking.califican.length ? "No hay más técnicos para esta lista." : `Ningún técnico tiene ${ranking.min} o más instalaciones programadas en este rango.`}</td></tr>}
              </tbody>
            </TablaOrdenable>
          </div>
        ))}
      </div>

      <Tabla titulo="Por gestor (concreción = aceptaron + indecisos ÷ total de gestiones)" filas={c.porGestor} col="Gestor" />
      <div className="amg-card amg-ranking-tecnicos" style={{ overflowX: "auto", marginBottom: 14 }}>
        <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          Ranking por técnico (concreción = realizadas ÷ instalaciones programadas con él)
          <label style={{ marginLeft: "auto", fontSize: 12, fontWeight: 400, display: "flex", alignItems: "center", gap: 6 }} title="Los técnicos con menos instalaciones programadas aparecen al final sin puesto y no entran en mejores y peores">Mínimo de programadas para el ranking <input type="number" min="1" className="amg-input amg-minimo-ranking" style={{ width: 64 }} value={minimo} onChange={(e) => setMinimo(e.target.value)} /></label>
        </div>
        <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>#</th><th>Técnico</th>
            {[["programadas", "Programadas"]].map(([k, n]) => <th key={k} data-orden-propio="" style={{ cursor: "pointer" }} onClick={() => setOrden({ campo: k, dir: orden.campo === k && orden.dir === "desc" ? "asc" : "desc" })}>{n}{orden.campo === k ? (orden.dir === "desc" ? " ▼" : " ▲") : ""}</th>)}
            <th>Realizadas</th><th>No realiz.</th><th>Repro.</th><th>Sin resultado</th>
            <th className="amg-orden-concrecion" data-orden-propio="" style={{ cursor: "pointer" }} onClick={() => setOrden({ campo: "concrecion", dir: orden.campo === "concrecion" && orden.dir === "desc" ? "asc" : "desc" })}>Concreción{orden.campo === "concrecion" ? (orden.dir === "desc" ? " ▼" : " ▲") : ""}</th>
            <th>Cumplimiento</th><th>Indecisos convertidos</th>
            <th className="amg-orden-cobrado" data-orden-propio="" style={{ cursor: "pointer" }} onClick={() => setOrden({ campo: "cobrado", dir: orden.campo === "cobrado" && orden.dir === "desc" ? "asc" : "desc" })}>Cobrado{orden.campo === "cobrado" ? (orden.dir === "desc" ? " ▼" : " ▲") : ""}</th>
            </tr></thead>
          <tbody>
            {ranking.filas.map((g) => (
              <tr key={g.clave} style={g.puesto === null ? { opacity: 0.6 } : undefined} title={g.puesto === null && g.clave !== "Sin técnico" ? `Menos de ${ranking.min} instalaciones programadas: no entra al ranking` : undefined}>
                <td className="amg-mono" style={{ fontWeight: 700 }}>{g.puesto ?? "-"}</td><td>{g.clave}</td><td className="amg-mono">{g.programadas}</td>
                <td className="amg-mono" style={{ color: "var(--green)" }}>{g.realizadas}</td><td className="amg-mono">{g.noRealizadas}</td><td className="amg-mono">{g.reprogramadas}</td><td className="amg-mono">{g.pendientes}</td>
                <td className="amg-mono" style={{ fontWeight: 600 }}>{pct1(g.concrecionTecnico)}</td><td className="amg-mono" style={meta(g.cumplimiento >= 95 || g.realizadas + g.noRealizadas + g.reprogramadas === 0)}>{g.realizadas + g.noRealizadas + g.reprogramadas ? pct1(g.cumplimiento) : "-"}</td>
                <td className="amg-mono">{g.indecisos ? `${g.convertidos} de ${g.indecisos} (${pct1(g.conversionCasa)})` : "-"}</td><td className="amg-mono">{T.fmtCOP(g.cobrado)}</td></tr>
            ))}
            {ranking.filas.length === 0 && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Sin datos en este rango.</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      <Tabla titulo="Por departamento" filas={c.porDepartamento} col="Departamento" />
    </div>
  );
}

/* ------------------------------ Pendientes por ejecutar ------------------------------ */

// Instalaciones programadas (el cliente aceptó o quedó indeciso) que todavía no tienen resultado: por servicio y acumulado por técnico.
// Valor a descontar = 40% del valor acordado de cada instalación pendiente (el acumulado suma los valores ya redondeados por servicio).
const PCT_DESCUENTO_PENDIENTE = 40;
const descuentoPendiente = (o) => Math.round((valorACobrar(o) * PCT_DESCUENTO_PENDIENTE) / 100);
function PendientesEjecucion({ db, zona, ui, session }) {
  const puedeCarta = !!session && (session.role === "admin" || session.role === "operador");
  const [cartaDe, setCartaDe] = useState(null); // nombre del técnico al que se le genera la carta
  const hoy = ui.todayISO();
  const [from, setFrom] = useState(addDays(hoy, -30));
  const [to, setTo] = useState(""); // sin "hasta": incluye las programadas a futuro
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const [tec, setTec] = useState("");
  const [cuando, setCuando] = useState("");
  const [conRepro, setConRepro] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    T.loadOffersRange({ from, to }).then((o) => { if (alive) setOffers(o); }).catch((e) => { if (alive) { setOffers([]); setError(e.message); } }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [from, to]);

  const pendientes = useMemo(() => offers.filter((o) => (o.estado === "Aceptó" || o.estado === "Indeciso") && (!o.ejecucion || o.ejecucion === "Pendiente" || (conRepro && o.ejecucion === "Reprogramada"))), [offers, conRepro]);
  // Técnico: el de la instalación; si no tiene, el del servicio en Carga o, si volvió a Pendientes, el del histórico ("Sin técnico" registrado no se atribuye).
  const tecDeServicio = useMemo(() => { const m = {}; (db.services || []).forEach((s) => { if (s.technicianId && s.servicioExterno) m[String(s.servicioExterno)] = s.technicianId; }); return m; }, [db.services]);
  const [tecHist, setTecHist] = useState({});
  const faltanClave = useMemo(() => [...new Set(pendientes.filter((o) => !o.tecnico_id && !o.sin_tecnico && !tecDeServicio[String(o.servicio)]).map((o) => String(o.servicio)))].sort().join("|"), [pendientes, tecDeServicio]);
  useEffect(() => {
    if (!faltanClave) return undefined;
    let alive = true;
    T.tecnicosDeHistorico(faltanClave.split("|")).then((m) => { if (alive) setTecHist(m); }).catch(() => {});
    return () => { alive = false; };
  }, [faltanClave]);
  const nombres = useMemo(() => Object.fromEntries(db.technicians.map((t) => [t.id, t.name])), [db.technicians]);
  const tecnicoDe = (o) => nombres[o.sin_tecnico ? "" : o.tecnico_id || tecDeServicio[String(o.servicio)] || tecHist[String(o.servicio)]] || "Sin técnico";

  const dias = (f) => (f ? Math.round((new Date(`${hoy}T12:00:00`) - new Date(`${f}T12:00:00`)) / 864e5) : null); // positivo = ya pasó
  const grupoFecha = (o) => { const d = dias(o.fecha_prog); return d === null ? "sin" : d > 0 ? "vencida" : d === 0 ? "hoy" : "futura"; };
  const textoDias = (o) => { const d = dias(o.fecha_prog); return d === null ? "sin fecha" : d > 0 ? `vencida hace ${d} día${d === 1 ? "" : "s"}` : d === 0 ? "es hoy" : `en ${-d} día${d === -1 ? "" : "s"}`; };

  const base = pendientes.filter((o) => zona.pasa(o.departamento, depto, coord) && (!cuando || grupoFecha(o) === cuando) && (!q.trim() || `${o.servicio} ${o.cliente} ${o.direccion} ${o.ciudad} ${tecnicoDe(o)}`.toLowerCase().includes(q.trim().toLowerCase())));
  const lista = base.filter((o) => !tec || tecnicoDe(o) === tec).sort((a, b) => String(a.fecha_prog || "9999").localeCompare(String(b.fecha_prog || "9999")) || String(a.servicio).localeCompare(String(b.servicio)));
  const porTecnico = useMemo(() => {
    const m = new Map();
    base.forEach((o) => {
      const k = tecnicoDe(o);
      const g = m.get(k) || { tecnico: k, total: 0, vencidas: 0, hoy: 0, futuras: 0, valor: 0, descuento: 0, antigua: "" };
      g.total++; const gf = grupoFecha(o); if (gf === "vencida") g.vencidas++; else if (gf === "hoy") g.hoy++; else if (gf === "futura") g.futuras++;
      g.valor += valorACobrar(o);
      g.descuento += descuentoPendiente(o);
      if (o.fecha_prog &&(!g.antigua || o.fecha_prog < g.antigua)) g.antigua = o.fecha_prog;
      m.set(k, g);
    });
    return [...m.values()].sort((a, b) => b.vencidas - a.vencidas || b.total - a.total || a.tecnico.localeCompare(b.tecnico, "es"));
  }, [base, nombres, tecHist]);
  const total = (fn) => lista.filter(fn).length;
  const deptos = useMemo(() => [...new Set(pendientes.map((o) => o.departamento).filter(Boolean))].sort(), [pendientes]);
  const tecnicosLista = useMemo(() => [...new Set(pendientes.map(tecnicoDe))].sort((a, b) => a.localeCompare(b, "es")), [pendientes, nombres, tecHist]);

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label className="amg-label" style={{ margin: 0 }}>Servicios desde</label><input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="amg-label" style={{ margin: 0 }}>hasta</label><input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="amg-btn" onClick={() => { setFrom(addDays(hoy, -30)); setTo(""); }}>30 días y futuras</button>
        <button className="amg-btn" onClick={() => { setFrom(""); setTo(""); }}>Todas las fechas</button>
        <FiltrosZona zona={zona} depto={depto} setDepto={setDepto} coord={coord} setCoord={setCoord} deptos={deptos} />
        <select className="amg-select" style={{ width: 210 }} value={tec} onChange={(e) => setTec(e.target.value)}><option value="">Todos los técnicos</option>{(tec && !tecnicosLista.includes(tec) ? [tec, ...tecnicosLista] : tecnicosLista).map((t) => <option key={t}>{t}</option>)}</select>
        <select className="amg-select" style={{ width: 170 }} value={cuando} onChange={(e) => setCuando(e.target.value)}><option value="">Todas (vencidas, hoy, futuras)</option><option value="vencida">Solo vencidas</option><option value="hoy">Solo de hoy</option><option value="futura">Solo futuras</option></select>
        <input className="amg-input" style={{ width: 200 }} placeholder="Buscar servicio, cliente..." value={q} onChange={(e) => setQ(e.target.value)} />
        <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={conRepro} onChange={(e) => setConRepro(e.target.checked)} /> Incluir reprogramadas</label>
        <ExportMenu style={{ marginLeft: "auto" }} items={[
          { label: "Acumulado por técnico (CSV)", disabled: !porTecnico.length, onClick: () => ui.downloadCSV("tv_pendientes_por_tecnico.csv", ["Técnico", "Pendientes", "Vencidas", "De hoy", "Futuras", "Valor por recaudar", `Valor a descontar (${PCT_DESCUENTO_PENDIENTE}%)`, "Fecha más antigua"], porTecnico.map((g) => [g.tecnico, g.total, g.vencidas, g.hoy, g.futuras, g.valor, g.descuento, g.antigua ? ui.fmtDate(g.antigua) : ""])) },
          { label: "Detalle por servicio (CSV)", disabled: !lista.length, onClick: () => ui.downloadCSV("tv_pendientes_por_servicio.csv", ["Servicio", "Fecha servicio", "Situación", "Cliente", "Teléfonos", "Dirección", "Ciudad", "Departamento", "Técnico", "Oferta", "Ejecución", "Valor acordado", `Valor a descontar (${PCT_DESCUENTO_PENDIENTE}%)`, "Forma de pago"],
            lista.map((o) => [o.servicio, o.fecha_prog ? ui.fmtDate(o.fecha_prog) : "", textoDias(o), o.cliente || "", o.telefonos || "", o.direccion || "", o.ciudad || "", o.departamento || "", tecnicoDe(o), o.estado, o.ejecucion || "Pendiente", o.valor_total ? valorACobrar(o) : "", descuentoPendiente(o), o.forma_pago || ""])) },
        ]} />
      </div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {loading && <div style={{ color: "var(--text-faint)", marginBottom: 8 }}>Cargando...</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Pendientes por ejecutar" value={lista.length} sub={`${porTecnico.length} técnico(s)`} accent />
        <ui.StatCard label="Vencidas" value={<span style={{ color: total((o) => grupoFecha(o) === "vencida") ? "var(--red)" : undefined }}>{total((o) => grupoFecha(o) === "vencida")}</span>} sub="la fecha del servicio ya pasó" />
        <ui.StatCard label="De hoy" value={total((o) => grupoFecha(o) === "hoy")} />
        <ui.StatCard label="Futuras" value={total((o) => grupoFecha(o) === "futura")} />
        <ui.StatCard label="Valor por recaudar" value={T.fmtCOP(lista.reduce((s, o) => s + valorACobrar(o), 0))} sub="valor acordado de las pendientes" />
        <ui.StatCard label="Valor a descontar" value={T.fmtCOP(lista.reduce((s, o) => s + descuentoPendiente(o), 0))} sub={`${PCT_DESCUENTO_PENDIENTE}% del valor acordado`} />
      </div>

      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
        <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          Acumulado por técnico <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-faint)" }}>Pulsa un técnico para ver solo sus servicios.</span>
        </div>
        <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Técnico</th><th>Pendientes</th><th>Vencidas</th><th>De hoy</th><th>Futuras</th><th>Valor por recaudar</th><th>Valor a descontar ({PCT_DESCUENTO_PENDIENTE}%)</th><th>Más antigua</th>{puedeCarta && <th>Carta</th>}</tr></thead>
          <tbody>
            {porTecnico.map((g) => (
              <tr key={g.tecnico} style={tec === g.tecnico ? { background: "var(--panel-2)" } : undefined}>
                <td><button className="amg-btn ghost" style={{ padding: 0, fontWeight: 600 }} onClick={() => setTec(tec === g.tecnico ? "" : g.tecnico)}>{g.tecnico}</button></td>
                <td className="amg-mono" style={{ fontWeight: 700 }}>{g.total}</td><td className="amg-mono" style={{ color: g.vencidas ? "var(--red)" : undefined }}>{g.vencidas}</td><td className="amg-mono">{g.hoy}</td><td className="amg-mono">{g.futuras}</td>
                <td className="amg-mono">{T.fmtCOP(g.valor)}</td><td className="amg-mono" style={{ color: "var(--red)" }}>{T.fmtCOP(g.descuento)}</td><td className="amg-mono">{g.antigua ? ui.fmtDate(g.antigua) : "-"}</td>
                {puedeCarta && <td>{g.tecnico === "Sin técnico" ? <span style={{ color: "var(--text-faint)" }}>-</span> : <button className="amg-btn" style={{ padding: "1px 8px", fontSize: 11 }} title="Carta de notificación del descuento con el detalle de sus servicios (según los filtros) y mensaje de WhatsApp" onClick={() => setCartaDe(g.tecnico)}><Send size={11} /> Carta</button>}</td>}
              </tr>
            ))}
            {porTecnico.length === 0 && <tr><td colSpan={puedeCarta ? 9 : 8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay instalaciones pendientes con estos filtros.</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>

      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
        <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          Por servicio ({lista.length}){tec && <button className="amg-btn" style={{ padding: "1px 8px", fontSize: 11 }} onClick={() => setTec("")}>✕ {tec}</button>}
        </div>
        <TablaOrdenable paginar={{ datos: lista, pagina: 0, porPagina: 500 }} className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Servicio</th><th>Fecha serv.</th><th>Situación</th><th>Cliente</th><th>Teléfonos</th><th>Ciudad</th><th>Técnico</th><th>Oferta</th><th>Valor</th><th>Valor a descontar ({PCT_DESCUENTO_PENDIENTE}%)</th></tr></thead>
          <tbody>
            {lista.map((o) => (
              <tr key={o.id}>
                <td className="amg-mono">{o.servicio}</td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{o.fecha_prog ? ui.fmtDate(o.fecha_prog) : "-"}</td>
                <td style={{ whiteSpace: "nowrap", color: grupoFecha(o) === "vencida" ? "var(--red)" : undefined }}>{textoDias(o)}{o.ejecucion === "Reprogramada" && <div style={{ fontSize: 11, color: "var(--accent)" }}>reprogramada</div>}</td>
                <td>{o.cliente}</td><td className="amg-mono" style={{ fontSize: 11.5 }}>{o.telefonos || "-"}</td>
                <td>{o.ciudad}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.departamento}</div></td>
                <td>{tecnicoDe(o)}</td>
                <td><ui.Badge text={o.estado} color={ESTADO_COLOR[o.estado]} /></td>
                <td className="amg-mono">{T.fmtCOP(valorACobrar(o))}</td>
                <td className="amg-mono" style={{ color: "var(--red)" }}>{T.fmtCOP(descuentoPendiente(o))}</td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay instalaciones pendientes con estos filtros.</td></tr>}
          </tbody>
        </TablaOrdenable>
        {lista.length > 500 && <div style={{ padding: 8, fontSize: 12, color: "var(--text-faint)" }}>Se muestran 500; el CSV trae todas.</div>}
      </div>
      {cartaDe && <CartaPendientesModal nombre={cartaDe} tecnico={db.technicians.find((t) => t.name === cartaDe) || null} session={session} ui={ui} onClose={() => setCartaDe(null)}
        filtros={[`desde ${from ? ui.fmtDate(from) : "el inicio"}${to ? ` hasta ${ui.fmtDate(to)}` : " en adelante"}`, depto && `departamento ${depto}`, coord && "coordinador elegido", cuando && { vencida: "solo vencidas", hoy: "solo de hoy", futura: "solo futuras" }[cuando], q.trim() && `búsqueda «${q.trim()}»`, conRepro && "con reprogramadas"].filter(Boolean).join(" · ")}
        items={base.filter((o) => tecnicoDe(o) === cartaDe).sort((a, b) => String(a.fecha_prog || "9999").localeCompare(String(b.fecha_prog || "9999")) || String(a.servicio).localeCompare(String(b.servicio))).map((o) => ({
          id: o.id, servicio: String(o.servicio), fecha: o.fecha_prog || "", grupo: grupoFecha(o), situacion: `${textoDias(o)}${o.ejecucion === "Reprogramada" ? " (reprogramada)" : ""}`,
          cliente: o.cliente || "", ciudad: o.ciudad || "", oferta: textoOferta(o), valor: valorACobrar(o), descuento: descuentoPendiente(o),
        }))} />}
    </div>
  );
}

// Lo que se le ofreció al cliente: respuesta, pulgadas, adicionales y forma de pago.
const textoOferta = (o) => [o.estado, T.televisoresDe(o) ? `${T.televisoresDe(o).length} TV (${T.detalleTvs(o)})` : o.pulgadas ? `${o.pulgadas}"` : "", !T.televisoresDe(o) && Array.isArray(o.adicionales) && o.adicionales.length ? `adicionales: ${o.adicionales.map((a) => a.nombre).join(", ")}` : "", o.forma_pago ? `pago: ${o.forma_pago}` : ""].filter(Boolean).join(" · ");

// Carta al técnico por sus instalaciones pendientes (las que dejan ver los filtros): PDF con cada servicio y su oferta, y el mensaje de WhatsApp.
function CartaPendientesModal({ nombre, tecnico, items: todos, filtros, session, ui, onClose }) {
  const [soloVencidas, setSoloVencidas] = useState(false);
  const items = soloVencidas ? todos.filter((x) => x.grupo === "vencida") : todos;
  const sinVencer = todos.filter((x) => x.grupo !== "vencida").length;
  const sinValor = items.filter((x) => !x.valor).length;
  const valor = items.reduce((s, x) => s + x.valor, 0), descuento = items.reduce((s, x) => s + x.descuento, 0);
  const numero = telefonoWsp(tecnico && tecnico.phone);
  const [detalle, setDetalle] = useState(C.DETALLE_PENDIENTES);
  const [mensajeEditado, setMensajeEditado] = useState(null); // mientras no se edite, sigue a los servicios que van en la carta
  const mensaje = mensajeEditado ?? C.mensajeWhatsappPendientes({ tecnico: nombre, servicios: items.map((x) => x.servicio), valor: descuento });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const archivo = C.nombreArchivoPendientes(nombre, ui.todayISO());
  const generar = async (conWhatsapp) => {
    setError(""); setHecho(""); setBusy(true);
    // La ventana se abre antes de generar el PDF para que el navegador no la bloquee.
    const ventana = conWhatsapp ? window.open("", "_blank") : null;
    try {
      const blob = await C.cartaPendientesPdf({
        hoy: ui.todayISO(), ciudad: (tecnico && tecnico.city) || "", tecnico: nombre, documento: (tecnico && tecnico.document) || "", cargo: (tecnico && tecnico.type) || "",
        porcentaje: PCT_DESCUENTO_PENDIENTE, detalle, firma: session.name, items,
      });
      downloadBlob(blob, archivo);
      if (conWhatsapp) {
        const url = urlWsp(numero, mensaje);
        if (ventana) ventana.location.href = url; else window.location.href = url;
        setHecho(`Se descargó «${archivo}» y se abrió el chat de ${C.nombreBonito(nombre)}. Arrastra el PDF al chat (o usa el clip para adjuntarlo) y envía.`);
      } else setHecho(`Se descargó «${archivo}».`);
    } catch (e) { if (ventana) ventana.close(); setError(`No se pudo generar la carta: ${e.message}`); }
    setBusy(false);
  };
  const lista = !busy && items.length > 0 && descuento > 0;
  return (
    <ui.Modal title={`Carta de descuento · ${C.nombreBonito(nombre)}`} onClose={onClose} width={820}
      footer={<><button className="amg-btn" onClick={onClose}>Cerrar</button>
        <button className="amg-btn" disabled={!lista} onClick={() => generar(false)}><Download size={14} /> Solo descargar</button>
        <button className="amg-btn primary" disabled={!lista || !numero} title={numero ? "" : "El técnico no tiene un celular válido en Personal"} onClick={() => generar(true)}><Send size={14} /> {busy ? "Generando..." : "Descargar y abrir WhatsApp"}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 8, lineHeight: 1.7 }}>
        <b>{items.length}</b> servicio(s) · valor acordado {T.fmtCOP(valor)} · <b>descuento ({PCT_DESCUENTO_PENDIENTE}%): {T.fmtCOP(descuento)}</b><br />
        WhatsApp: {numero ? <span className="amg-mono">+{numero}</span> : <span style={{ color: "var(--red)" }}>sin celular válido en Personal (agrégalo en la ficha del técnico)</span>}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Según los filtros del reporte: {filtros}.</div>
      </div>
      {sinVencer > 0 && <div className="amg-alert warn" style={{ marginBottom: 8, display: "block" }}>
        <div><AlertTriangle size={14} /> {sinVencer} de sus servicios todavía no está(n) vencido(s) (son de hoy, futuros o sin fecha).</div>
        <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}><input type="checkbox" checked={soloVencidas} onChange={(e) => setSoloVencidas(e.target.checked)} /> Incluir en la carta solo las vencidas</label>
      </div>}
      {sinValor > 0 && <div className="amg-alert warn" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {sinValor} servicio(s) sin valor registrado: salen en la carta con descuento $ 0.</div>}
      <div style={{ maxHeight: 190, overflow: "auto", marginBottom: 10 }}>
        <TablaOrdenable className="amg-table compact" style={{ fontSize: 12 }}>
          <thead><tr><th>Servicio</th><th>Fecha serv.</th><th>Cliente</th><th>Oferta</th><th>Valor</th><th>Descuento</th></tr></thead>
          <tbody>
            {items.map((x) => <tr key={x.id}><td className="amg-mono">{x.servicio}</td><td style={{ whiteSpace: "nowrap" }}>{x.fecha ? ui.fmtDate(x.fecha) : "-"}<div style={{ fontSize: 10.5, color: x.grupo === "vencida" ? "var(--red)" : "var(--text-faint)" }}>{x.situacion}</div></td><td>{x.cliente}</td><td>{x.oferta}</td><td className="amg-mono">{T.fmtCOP(x.valor)}</td><td className="amg-mono">{T.fmtCOP(x.descuento)}</td></tr>)}
            {items.length === 0 && <tr><td colSpan={6} style={{ color: "var(--text-faint)" }}>No quedan servicios para la carta.</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      <label className="amg-label">Detalle (va en la carta; revísalo antes de enviar)</label>
      <textarea className="amg-textarea" rows={3} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
      <label className="amg-label" style={{ marginTop: 10 }}>Mensaje de WhatsApp</label>
      <textarea className="amg-textarea" rows={3} value={mensaje} onChange={(e) => setMensajeEditado(e.target.value)} />
      {hecho && <div className="amg-alert" style={{ marginTop: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {hecho}</div>}
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

// Dashboard de Instalación de TV (grupo Resumen): contactabilidad (llamadas) y concreción / cobro, con los objetivos de Maestros y su % de avance.
export function TVDashboard({ db, ui, session }) {
  const [vista, setVista] = useState("contactabilidad");
  const [cfg, setCfg] = useState(null);
  const [error, setError] = useState("");
  const usuarios = useMemo(() => Object.fromEntries(db.users.map((u) => [u.id, u.name])), [db.users]);
  const zona = useZonaCoord(db);
  useEffect(() => { T.loadTvConfig().then(setCfg).catch((e) => { setError(e.message); setCfg(T.TV_CONFIG_DEFAULT); }); }, []);
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap" }}>
        <div className={`amg-tab ${vista === "contactabilidad" ? "active" : ""}`} onClick={() => setVista("contactabilidad")}>Contactabilidad</div>
        <div className={`amg-tab ${vista === "concrecion" ? "active" : ""}`} onClick={() => setVista("concrecion")}>Concreción y cobro</div>
        <div className={`amg-tab ${vista === "pendientes" ? "active" : ""}`} onClick={() => setVista("pendientes")}>Pendientes por ejecutar</div>
      </div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {!cfg ? <div style={{ color: "var(--text-faint)" }}>Cargando...</div> : vista === "pendientes" ? <PendientesEjecucion db={db} zona={zona} ui={ui} session={session} /> : vista === "concrecion" ? <Concrecion db={db} zona={zona} usuarios={usuarios} ui={ui} cfg={cfg} /> : <Indicadores zona={zona} usuarios={usuarios} ui={ui} cfg={cfg} />}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Los objetivos se configuran en Maestros → Instalación de TV.</div>
    </div>
  );
}
// Para Reportes (se conserva el acceso): es el mismo dashboard.
export function ReporteInstalacionTV({ db, ui, session }) { return <TVDashboard db={db} ui={ui} session={session} />; }

// Configuración de Instalación de TV (Maestros): tarifas, objetivos, adicionales, guion y objeciones.
export function TVConfiguracion({ db, session, persist, addAudit, ui }) {
  const [cfg, setCfg] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { T.loadTvConfig().then(setCfg).catch((e) => { setError(`${e.message}. Si es la primera vez, falta correr el SQL de Instalación de TV (sql/19) en Supabase.`); setCfg(T.TV_CONFIG_DEFAULT); }); }, []);
  if (!cfg) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;
  return (
    <div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}</div>}
      <Configuracion cfg={cfg} setCfg={setCfg} isAdmin={session.role === "admin"} session={session} db={db} persist={persist} addAudit={addAudit} ui={ui} />
    </div>
  );
}

/* -------------------------------- Indicadores -------------------------------- */

function Indicadores({ zona, usuarios, ui, cfg }) {
  const hoy = ui.todayISO();
  const [from, setFrom] = useState(addDays(hoy, -6));
  const [to, setTo] = useState(hoy);
  const [data, setData] = useState({ calls: [], offers: [] });
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verOtra, setVerOtra] = useState(false); // ventana con los comentarios de las objeciones «Otra"

  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    Promise.all([T.loadCalls({ from, to }), T.loadOffers({ since: new Date(new Date(from).getTime() - 45 * 864e5).toISOString() })])
      .then(([calls, offers]) => { if (alive) setData({ calls, offers }); })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [from, to]);

  // Los filtros se aplican a las ofertas (que traen el departamento) y a las llamadas de esas ofertas.
  const deptos = useMemo(() => [...new Set(data.offers.map((o) => o.departamento).filter(Boolean))].sort(), [data]);
  const filtrado = useMemo(() => {
    if (!depto && !coord) return data;
    const offers = data.offers.filter((o) => zona.pasa(o.departamento, depto, coord));
    const ids = new Set(offers.map((o) => o.id));
    return { offers, calls: data.calls.filter((c) => ids.has(c.offer_id)) };
  }, [data, depto, coord, zona.nombres]);
  const k = useMemo(() => T.calcIndicadores(filtrado.calls, filtrado.offers, usuarios), [filtrado, usuarios]);
  const meta = (ok) => ({ color: ok ? "var(--green)" : "var(--red)" });

  const exportar = () => ui.downloadCSV("indicadores_instalacion_tv.csv",
    ["Gestor", "Clientes llamados", "Llamadas", "Contactados", "Aceptaron", "Indecisos", "No aceptaron", "% contactabilidad", "% aceptación (sobre contactados)", "% conversión (sobre llamados)", "Valor aceptado"],
    k.porGestor.map((g) => [g.clave, g.llamados, g.llamadas, g.contactados, g.aceptados, g.indecisos, g.noAcepto, pct1(g.contactabilidad), pct1(g.aceptacion), pct1(g.conversion), g.valor]));

  const Tabla = ({ titulo, filas, col }) => (
    <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13 }}>{titulo}</div>
      <TablaOrdenable className="amg-table" style={{ fontSize: 12.5 }}>
        <thead><tr><th>{col}</th><th>Llamados</th><th>Llamadas</th><th>Contactados</th><th>Aceptaron</th><th>Indecisos</th><th>No aceptaron</th><th>Contactabilidad</th><th>Aceptación</th><th>Conversión</th><th>Valor aceptado</th></tr></thead>
        <tbody>
          {filas.map((g) => (
            <tr key={g.clave}><td>{g.clave}</td><td className="amg-mono">{g.llamados}</td><td className="amg-mono">{g.llamadas}</td><td className="amg-mono">{g.contactados}</td>
              <td className="amg-mono" style={{ color: "var(--green)" }}>{g.aceptados}</td><td className="amg-mono">{g.indecisos}</td><td className="amg-mono">{g.noAcepto}</td>
              <td className="amg-mono">{pct1(g.contactabilidad)}</td><td className="amg-mono">{pct1(g.aceptacion)}</td><td className="amg-mono" style={meta(g.conversion >= 30)}>{pct1(g.conversion)}</td><td className="amg-mono">{T.fmtCOP(g.valor)}</td></tr>
          ))}
          {filas.length === 0 && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Sin llamadas en este rango.</td></tr>}
        </tbody>
      </TablaOrdenable>
    </div>
  );

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label className="amg-label" style={{ margin: 0 }}>Desde</label><input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <label className="amg-label" style={{ margin: 0 }}>Hasta</label><input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        {[["Hoy", 0], ["7 días", 6], ["30 días", 29]].map(([t, n]) => <button key={t} className="amg-btn" onClick={() => { setFrom(addDays(hoy, -n)); setTo(hoy); }}>{t}</button>)}
        <FiltrosZona zona={zona} depto={depto} setDepto={setDepto} coord={coord} setCoord={setCoord} deptos={deptos} />
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportar}><Download size={14} /> Exportar CSV</button>
      </div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {loading && <div style={{ color: "var(--text-faint)", marginBottom: 8 }}>Calculando...</div>}

      {cfg && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px,1fr))", gap: 12, marginBottom: 14 }}>
          <ObjetivoCard titulo="Contactabilidad" actual={k.llamados ? pct1(k.contactabilidad) : "-"} meta={pct1((cfg.objetivos || {}).contactabilidad)} avance={k.llamados ? T.avanceObjetivo(k.contactabilidad, (cfg.objetivos || {}).contactabilidad) : null} sub={`${k.contactados} contactados de ${k.llamados} llamados`} />
          <ObjetivoCard titulo="Conversión (aceptaron ÷ llamados)" actual={k.llamados ? pct1(k.conversion) : "-"} meta="30.0%" avance={k.llamados ? T.avanceObjetivo(k.conversion, 30) : null} sub="meta de la propuesta" />
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Clientes llamados" value={k.llamados} sub={`${k.llamadas} llamadas · ${k.intentosPromedio.toFixed(1)} por cliente`} />
        <ui.StatCard label="Contactabilidad" value={pct1(k.contactabilidad)} sub={`${k.contactados} contactados de ${k.llamados}`} accent />
        <ui.StatCard label="Aceptaron" value={k.aceptados} sub={`${pct1(k.aceptacion)} de los contactados`} />
        <ui.StatCard label="Tasa de conversión" value={<span style={meta(k.conversion >= 30)}>{pct1(k.conversion)}</span>} sub="aceptaron ÷ llamados · meta ≥ 30%" />
        <ui.StatCard label="Indecisos" value={k.indecisos} sub={`${pct1(k.contactados ? (k.indecisos / k.contactados) * 100 : 0)} de los contactados`} />
        <ui.StatCard label="No aceptaron" value={k.noAcepto} sub={`${pct1(k.contactados ? (k.noAcepto / k.contactados) * 100 : 0)} de los contactados`} />
        <ui.StatCard label="Valor aceptado" value={T.fmtCOP(k.valorAceptado)} />
        <ui.StatCard label="Hasta la 1ª llamada" value={k.tiempoPromedioMin === null ? "-" : `${Math.round(k.tiempoPromedioMin)} min`} sub={k.pctPrimeraHora === null ? "" : `${Math.round(k.pctPrimeraHora)}% en menos de 1 hora (meta)`} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px,1fr))", gap: 14, marginBottom: 14 }}>
        <div className="amg-card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Llamadas y contactos por día</div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={k.porDia.map((d) => ({ ...d, etiqueta: `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}` }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="etiqueta" tick={{ fill: "#6B5D4D", fontSize: 10 }} /><YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} allowDecimals={false} />
              <Tooltip /><Legend /><Bar dataKey="llamadas" name="Llamadas" fill="#D98D34" /><Bar dataKey="contactos" name="Contactos" fill="#3F9D6E" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="amg-card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>Objeciones más frecuentes
            {k.objecionesOtras > 0 && <button className="amg-btn amg-ver-otra" style={{ marginLeft: "auto", padding: "2px 10px", fontSize: 11.5 }} title="Lo que escribieron los gestores cuando eligieron la objeción «Otra»" onClick={() => setVerOtra(true)}>Ver comentarios de «Otra» ({k.objecionesOtras})</button>}
          </div>
          {k.objeciones.length === 0 ? <div style={{ color: "var(--text-faint)", fontSize: 13 }}>Aún no hay clientes que no aceptaron en este rango.</div> : k.objeciones.map(([o, n]) => (
            <div key={o} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 12.5 }}>
              <div style={{ width: 190 }}>{o}</div>
              <div style={{ flex: 1, height: 8, background: "var(--panel-2)", borderRadius: 4 }}><div style={{ width: `${(n / k.objeciones[0][1]) * 100}%`, height: "100%", background: "var(--red)", borderRadius: 4 }} /></div>
              <span className="amg-mono">{n}</span>
            </div>
          ))}
          {k.objecionesClasificadas > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8, lineHeight: 1.5 }}>De las {k.objecionesOtras} llamadas con «Otra», {k.objecionesClasificadas} se clasificaron solas según lo que escribió el gestor{k.objecionesOtras - k.objecionesClasificadas > 0 ? `; ${k.objecionesOtras - k.objecionesClasificadas} siguen como «Otra»` : ""}.</div>}
        </div>
      </div>

      {verOtra && <ComentariosOtraModal calls={filtrado.calls.filter((c) => c.decision === "No aceptó" && c.objecion === "Otra")} offers={filtrado.offers} usuarios={usuarios} desde={from} hasta={to} ui={ui} onClose={() => setVerOtra(false)} />}
      <Tabla titulo="Por gestor" filas={k.porGestor} col="Gestor" />
      <Tabla titulo="Por departamento" filas={k.porDepartamento} col="Departamento" />
      <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>
        Contactabilidad = clientes contactados ÷ clientes llamados. Aceptación = aceptaron ÷ contactados. Conversión (de la propuesta) = aceptaron ÷ llamados. Cada cliente cuenta una vez, con su última respuesta del rango.
        La concreción (instalaciones realizadas) y el cobro están en la otra pestaña de este dashboard, "Concreción y cobro".
      </div>
    </div>
  );
}

// Comentarios que escribieron los gestores cuando el cliente no aceptó y eligieron la objeción «Otra»: sirve para ver qué razones se repiten y convertirlas en objeciones propias (Maestros → Instalación de TV).
// Las palabras más repetidas ayudan a agrupar; tocar una filtra la lista.
const PALABRAS_VACIAS = new Set("para pero porque como cuando donde desde hasta entre sobre ahora todavia aun tambien solo mas muy menos esta este esto estan estos estas esta ese eso esos esas aquel tiene tienen tengo tenia tener hace hacer hizo dice dijo dicen quiere quieren quiso puede pueden poder podria seria fuera fue ser son hay habia estar estaba cliente clientes senor senora llamar llamada llamado llamo contesto contesta nota servicio instalacion instalar instala instalan instalado instalada televisor tele los las del por con sin que una uno unos unas sus mis tus nos les lo le me se su mi tu al el la en de y o a un no si ya va ve ven vez veces dia dias hoy manana".split(" "));
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const palabrasDe = (texto) => [...new Set(sinTildes(texto).split(/[^a-zñ]+/).filter((w) => w.length >= 4 && !PALABRAS_VACIAS.has(w)))];

function ComentariosOtraModal({ calls, offers, usuarios, desde, hasta, ui, onClose }) {
  const [q, setQ] = useState("");
  const ofertaDe = useMemo(() => new Map(offers.map((o) => [o.id, o])), [offers]);
  const filas = useMemo(() => calls.map((c) => ({ fecha: String(c.called_at || "").slice(0, 10), servicio: c.servicio, depto: (ofertaDe.get(c.offer_id) || {}).departamento || "", gestor: usuarios[c.gestor_id] || "", nota: String(c.nota || "").trim(), clase: clasificarOtra(c.nota) })).sort((a, b) => b.fecha.localeCompare(a.fecha)), [calls, ofertaDe, usuarios]);
  const conNota = filas.filter((x) => x.nota);
  const frecuentes = useMemo(() => { const m = new Map(); conNota.forEach((x) => palabrasDe(x.nota).forEach((w) => m.set(w, (m.get(w) || 0) + 1))); return [...m.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 24); }, [conNota]);
  const visibles = useMemo(() => { const b = sinTildes(q).trim(); return b ? filas.filter((x) => sinTildes(`${x.nota} ${x.servicio} ${x.gestor} ${x.depto} ${x.clase}`).includes(b)) : filas; }, [filas, q]);
  const csv = () => ui.downloadCSV(`comentarios_objecion_otra_${desde}_${hasta}.csv`, ["Fecha de la llamada", "Servicio", "Departamento", "Gestor", "Comentario", "Clasificación automática"], visibles.map((x) => [ui.fmtDate(x.fecha), x.servicio, x.depto, x.gestor, x.nota, x.clase || "Otra (sin clasificar)"]));
  return (
    <ui.Modal title={`Objeción «Otra» · ${ui.fmtDate(desde)} al ${ui.fmtDate(hasta)}`} onClose={onClose} width={900}
      footer={<><button className="amg-btn" onClick={onClose}>Cerrar</button><button className="amg-btn primary amg-csv-otra" disabled={!visibles.length} onClick={csv}><Download size={14} /> Descargar comentarios (CSV)</button></>}>
      <div style={{ fontSize: 13, marginBottom: 8 }}><b>{filas.length}</b> llamadas con la objeción «Otra» · <b>{conNota.length}</b> con comentario · <span style={{ color: filas.length - conNota.length ? "var(--red)" : undefined }}>{filas.length - conNota.length} sin comentario</span></div>
      {frecuentes.length > 0 && <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 4 }}>Palabras que más se repiten en los comentarios (toca una para filtrar)</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{frecuentes.map(([w, n]) => <button key={w} className={`amg-btn amg-palabra-otra ${sinTildes(q).trim() === w ? "primary" : ""}`} style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setQ(sinTildes(q).trim() === w ? "" : w)}>{w} <span className="amg-mono" style={{ opacity: 0.7 }}>{n}</span></button>)}</div>
      </div>}
      <input className="amg-input" style={{ marginBottom: 8 }} placeholder="Buscar en los comentarios..." value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ maxHeight: 360, overflow: "auto" }}>
        <TablaOrdenable className="amg-table compact amg-comentarios-otra" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Fecha</th><th>Servicio</th><th>Gestor</th><th>Comentario</th><th>Se cuenta como</th></tr></thead>
          <tbody>
            {visibles.slice(0, 300).map((x, i) => <tr key={i}><td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(x.fecha)}</td><td className="amg-mono">{x.servicio}</td><td style={{ whiteSpace: "nowrap" }}>{x.gestor}</td><td style={{ whiteSpace: "normal" }}>{x.nota || <span style={{ color: "var(--text-faint)" }}>(sin comentario)</span>}</td><td style={{ whiteSpace: "normal", fontSize: 11.5, color: x.clase ? "var(--text-dim)" : "var(--red)" }}>{x.clase || "Otra"}</td></tr>)}
            {visibles.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay comentarios que coincidan.</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      {visibles.length > 300 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Se muestran 300; el CSV trae todos.</div>}
    </ui.Modal>
  );
}

/* ------------------------------- Configuración ------------------------------- */

function Configuracion({ cfg, setCfg, isAdmin, session, db, persist, addAudit, ui }) {
  const [f, setF] = useState(cfg);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const upd = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); setMsg(""); };
  const num = (k) => (e) => upd({ [k]: e.target.value === "" ? "" : Number(e.target.value) });
  const [subiendo, setSubiendo] = useState(false);
  const cargarCatalogo = async (file) => {
    if (!file) return;
    setError(""); setSubiendo(true);
    try {
      const catalogo = await subirCatalogo(file);
      upd({ catalogo });
      setMsg("Catálogo subido. Pulse «Guardar configuración» para que el equipo lo use.");
    } catch (e) { setError(e.message); }
    setSubiendo(false);
  };

  const guardar = async () => {
    setError("");
    const limpio = { ...f, objecionesNuevasV1: true, sublineas: f.sublineas.map((s) => String(s).trim()).filter(Boolean), acciones: f.acciones.map((a) => ({ ...a, nombre: String(a.nombre || "").trim() })) };
    if (!limpio.sublineas.length) return setError("Debe haber al menos una sublínea.");
    if (limpio.acciones.some((a) => !a.nombre)) return setError("Todos los adicionales deben tener nombre (o quita el que está vacío).");
    try {
      // Un cambio hecho aquí a mano también queda en el historial de tarifas: la sugerencia del mes compara antes y después de esa fecha.
      const actual = await T.loadTvConfig();
      limpio.tarifaHistorial = [...(actual.tarifaHistorial || []), ...cambiosEntre(actual, limpio, fechaColombia(), (db.users.find((u) => u.id === session.id) || {}).name || "")];
      limpio.tarifaRevisada = actual.tarifaRevisada;
      await T.saveTvConfig(limpio, session.id);
      setF(limpio); setCfg(limpio); setDirty(false); setMsg("Configuración guardada para todo el equipo (Maestros → Instalación de TV).");
      persist(addAudit(db, { userId: session.id, action: "Cambio de configuración (Instalación de TV)", record: "tv_config", oldValue: "-", newValue: "Actualizada" }));
    } catch (e) { setError(e.message); }
  };

  const Campo = ({ label, children, hint }) => <div><label className="amg-label">{label}</label>{children}{hint && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>{hint}</div>}</div>;
  return (
    <div style={{ maxWidth: 900 }}>
      {!isAdmin && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>Solo el administrador puede cambiar la configuración. Estos son los valores en uso.</div>}
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Tarifas y tiempos</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px,1fr))", gap: 12 }}>
          <Campo label="Pulgadas límite"><input type="number" className="amg-input" disabled={!isAdmin} value={f.umbralPulgadas} onChange={num("umbralPulgadas")} /></Campo>
          <Campo label="Valor hasta el límite, estrato 3 ($)"><input type="number" className="amg-input" disabled={!isAdmin} value={f.valorMenor} onChange={num("valorMenor")} /></Campo>
          <Campo label="Valor sobre el límite, estrato 3 ($)"><input type="number" className="amg-input" disabled={!isAdmin} value={f.valorMayor} onChange={num("valorMayor")} /></Campo>
          <Campo label="Minutos base de la instalación" hint="Se suman a la ruta del técnico."><input type="number" className="amg-input" disabled={!isAdmin} value={f.minutosBase} onChange={num("minutosBase")} /></Campo>
          <Campo label="Intentos máximos sin contacto" hint="Después queda como No contactado."><input type="number" min="1" className="amg-input" disabled={!isAdmin} value={f.maxIntentos} onChange={num("maxIntentos")} /></Campo>
          <Campo label="Horas para rellamar (por defecto)"><input type="number" min="0" className="amg-input" disabled={!isAdmin} value={f.horasRellamada} onChange={num("horasRellamada")} /></Campo>
        </div>
        <div className="amg-tv-por-estrato" style={{ marginTop: 14 }}>
          <label className="amg-label">Cómo queda por estrato</label>
          <table className="amg-table" style={{ fontSize: 12.5, maxWidth: 760 }}>
            <thead><tr><th>Estrato del barrio</th><th>Hasta {f.umbralPulgadas}"</th><th>A Biver</th><th>Técnico</th><th>Más de {f.umbralPulgadas}"</th><th>A Biver</th><th>Técnico</th></tr></thead>
            <tbody>{[1, 2, 3, 4, 5, 6].map((e) => <tr key={e}><td>{e}{e === 3 ? " (base, y sin estrato)" : ""}</td>{repartoDeEstrato(e).map((r) => [<td key={`c${r.cobra}`} className="amg-mono"><b>{T.fmtCOP(r.cobra)}</b></td>, <td key={`b${r.cobra}`} className="amg-mono">{T.fmtCOP(r.biver)}</td>, <td key={`t${r.cobra}`} className="amg-mono">{T.fmtCOP(r.tecnico)}</td>])}</tr>)}</tbody>
          </table>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Cada estrato suma o resta un 10 % a la tarifa del estrato 3. Salvo en los departamentos de abajo, el técnico gana lo mismo en todos: la diferencia de precio es de Biver. El estrato de cada barrio se cambia en Maestros → Barrios y zonas equivalentes.</div>
          {Object.entries(REPARTOS_DEPTO).map(([k, r]) => (
            <div key={k} style={{ marginTop: 14 }}>
              <label className="amg-label">{T.DEPTOS_TV[k] || k}: instalaciones desde el {ui.fmtDate(r.desde)}, {r.biver} % Biver y {100 - r.biver} % técnico</label>
              <table className="amg-table amg-tv-reparto-depto" style={{ fontSize: 12.5, maxWidth: 760 }}>
                <thead><tr><th>Estrato del barrio</th><th>Hasta {f.umbralPulgadas}"</th><th>A Biver</th><th>Técnico</th><th>Más de {f.umbralPulgadas}"</th><th>A Biver</th><th>Técnico</th></tr></thead>
                <tbody>{[1, 2, 3, 4, 5, 6].map((e) => <tr key={e}><td>{e}{e === 3 ? " (base, y sin estrato)" : ""}</td>{repartoDeEstrato(e, r.biver).map((r) => [<td key={`c${r.cobra}`} className="amg-mono"><b>{T.fmtCOP(r.cobra)}</b></td>, <td key={`b${r.cobra}`} className="amg-mono">{T.fmtCOP(r.biver)}</td>, <td key={`t${r.cobra}`} className="amg-mono">{T.fmtCOP(r.tecnico)}</td>])}</tr>)}</tbody>
              </table>
            </div>
          ))}
        </div>
        <div className="amg-tv-por-depto" style={{ marginTop: 16 }}>
          <label className="amg-label">Dónde se sube y dónde se baja</label>
          <div style={{ overflowX: "auto" }}>
            <table className="amg-table" style={{ fontSize: 12.5 }}>
              <thead><tr><th>Departamento</th><th>Bajar a estratos 1 y 2</th><th>Subir a estratos 4 a 6</th>{[1, 2, 3, 4, 5, 6].map((e) => <th key={e}>E{e}</th>)}</tr></thead>
              <tbody>{[...new Set([...Object.keys(T.DEPTOS_TV), ...Object.keys(f.tarifaDeptos || {})])].map((k) => {
                const r = T.reglaDepto(f, k);
                const poner = (cambio) => upd({ tarifaDeptos: { ...f.tarifaDeptos, [k]: { ...r, ...cambio } } });
                return (
                  <tr key={k} data-depto={k}>
                    <td>{T.DEPTOS_TV[k] || k}</td>
                    <td style={{ textAlign: "center" }}><input type="checkbox" disabled={!isAdmin} checked={r.baja} onChange={(e) => poner({ baja: e.target.checked })} /></td>
                    <td><select className="amg-select" style={{ minWidth: 128 }} disabled={!isAdmin} value={r.tope} onChange={(e) => poner({ tope: Number(e.target.value) })}>
                      <option value={0}>No subir</option><option value={1}>Hasta +10 %</option><option value={2}>Hasta +20 %</option><option value={3}>Hasta +30 %</option>
                    </select></td>
                    {[1, 2, 3, 4, 5, 6].map((e) => { const c = T.cfgEstrato(f, T.estratoQueSeCobra(r, e)); const d = c.valorMenor - f.valorMenor; return <td key={e} className="amg-mono" style={{ textAlign: "right", color: d > 0 ? "var(--blue, #2a6fdb)" : d < 0 ? "var(--green, #3f9d6e)" : undefined, fontWeight: d ? 600 : 400 }}>{Math.round(c.valorMenor / 1000)}</td>; })}
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>E1 a E6: lo que paga el cliente por un TV de hasta {f.umbralPulgadas}", en miles. El de más de {f.umbralPulgadas}" se mueve en el mismo porcentaje. El cambio aplica a las cotizaciones nuevas después de guardar; los precios ya acordados no se tocan.</div>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 13 }}><input type="checkbox" disabled={!isAdmin} checked={!!f.sumarIndeciso} onChange={(e) => upd({ sumarIndeciso: e.target.checked })} /> Sumar los minutos base también a los clientes indecisos (el técnico llega preparado para instalar)</label>
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Objetivos</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px,1fr))", gap: 12 }}>
          <Campo label="Contactabilidad objetivo (%)" hint="Clientes contactados ÷ clientes llamados."><input type="number" min="0" max="100" className="amg-input" disabled={!isAdmin} value={f.objetivos?.contactabilidad ?? ""} onChange={(e) => upd({ objetivos: { ...f.objetivos, contactabilidad: e.target.value === "" ? "" : Number(e.target.value) } })} /></Campo>
          <Campo label="Concreción objetivo (%)" hint="(Aceptaron + indecisos) ÷ total de gestiones."><input type="number" min="0" max="100" className="amg-input" disabled={!isAdmin} value={f.objetivos?.concrecion ?? ""} onChange={(e) => upd({ objetivos: { ...f.objetivos, concrecion: e.target.value === "" ? "" : Number(e.target.value) } })} /></Campo>
          <Campo label="Cobro sobre lo programado (%)" hint="Valor cobrado ÷ valor acordado de las instalaciones programadas (Ejecución y cobro)."><input type="number" min="0" max="100" className="amg-input" disabled={!isAdmin} value={f.objetivos?.cobro ?? ""} onChange={(e) => upd({ objetivos: { ...f.objetivos, cobro: e.target.value === "" ? "" : Number(e.target.value) } })} /></Campo>
          <Campo label="Dinero a recaudar por mes ($)" hint="Lo que debe ingresar a Biver: se compara con el valor enviado a Biver de las instalaciones realizadas; si el rango no es un mes, se prorratea por días."><input type="number" min="0" className="amg-input" disabled={!isAdmin} value={f.objetivos?.recaudoMes ?? ""} onChange={(e) => upd({ objetivos: { ...f.objetivos, recaudoMes: e.target.value === "" ? "" : Number(e.target.value) } })} /></Campo>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Son valores sugeridos de partida. Se muestran con su porcentaje de avance en la agenda de llamadas y en el dashboard de Instalación de TV (grupo Resumen).</div>
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Acciones adicionales</div>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Adicional</th><th>Valor adicional ($)</th><th>Minutos adicionales</th><th>Activo</th><th></th></tr></thead>
          <tbody>{f.acciones.map((a, i) => (
            <tr key={a.key} style={a.activo === false ? { opacity: 0.55 } : undefined}>
              <td><input className="amg-input" disabled={!isAdmin} value={a.nombre} placeholder="Ej. Soporte de TV" onChange={(e) => upd({ acciones: f.acciones.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)) })} /></td>
              <td><input type="number" min="0" className="amg-input" style={{ width: 150 }} disabled={!isAdmin} value={a.valor} onChange={(e) => upd({ acciones: f.acciones.map((x, j) => (j === i ? { ...x, valor: e.target.value === "" ? "" : Number(e.target.value) } : x)) })} /></td>
              <td><input type="number" min="0" className="amg-input" style={{ width: 120 }} disabled={!isAdmin} value={a.minutos} onChange={(e) => upd({ acciones: f.acciones.map((x, j) => (j === i ? { ...x, minutos: e.target.value === "" ? "" : Number(e.target.value) } : x)) })} /></td>
              <td><input type="checkbox" disabled={!isAdmin} checked={a.activo !== false} title="Si se desactiva, deja de ofrecerse pero las ofertas que ya lo llevan lo conservan" onChange={(e) => upd({ acciones: f.acciones.map((x, j) => (j === i ? { ...x, activo: e.target.checked } : x)) })} /></td>
              <td>{isAdmin && !["desmonte_tv", "organizar_cables", "mover_punto", "soporte_tv"].includes(a.key) && <button className="amg-btn ghost" style={{ padding: 4, fontSize: 11 }} onClick={() => upd({ acciones: f.acciones.filter((_, j) => j !== i) })}>Quitar</button>}</td>
            </tr>
          ))}</tbody>
        </table>
        {isAdmin && <button className="amg-btn" style={{ marginTop: 10 }} onClick={() => upd({ acciones: [...f.acciones, { key: `extra_${Date.now().toString(36)}`, nombre: "", valor: 0, minutos: 10, activo: true }] })}><Plus size={14} /> Agregar adicional</button>}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>El valor a cobrar = tarifa por pulgadas + el valor de cada acción elegida, sumado por cada televisor (el gestor puede ajustarlo). Los minutos de cada acción se suman a los minutos base.</div>
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Qué productos entran a la agenda</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12 }}>
          <Campo label="Línea"><input className="amg-input" disabled={!isAdmin} value={f.linea} onChange={(e) => upd({ linea: e.target.value })} /></Campo>
          <Campo label="Sublíneas (separadas por coma)" hint="Basta una parte del nombre: CENTRO ENTRETEN cubre las dos escrituras que trae Jamar. Por defecto: panel de TV, centros de entretenimiento y mesa flotante; las mesas de TV no entran."><input className="amg-input" disabled={!isAdmin} value={f.sublineas.join(", ")} onChange={(e) => upd({ sublineas: e.target.value.split(",") })} /></Campo>
        </div>
        <Campo label="Cuenta para transferencias"><input className="amg-input" disabled={!isAdmin} value={f.cuenta} onChange={(e) => upd({ cuenta: e.target.value })} /></Campo>
        <div style={{ fontWeight: 600, margin: "12px 0 6px" }}>Datos de pago para copiar (los ve el técnico)</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          {[["banco", "Banco"], ["cuenta", "Número de cuenta"], ["llave", "Llave"], ["titular", "A nombre de"]].map(([k, t]) => (
            <Campo key={k} label={t}><input className="amg-input amg-mono" disabled={!isAdmin} value={(f.datosPago || {})[k] || ""} onChange={(e) => upd({ datosPago: { ...(f.datosPago || {}), [k]: e.target.value } })} /></Campo>
          ))}
        </div>
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Guion de la llamada</div>
        {[["apertura", "Apertura"], ["oferta", "Oferta del servicio"], ["cierre", "Cierre y pago"]].map(([k, t]) => (
          <div key={k} style={{ marginBottom: 10 }}><label className="amg-label">{t}</label>
            <textarea className="amg-textarea" rows={3} disabled={!isAdmin} value={f.guion[k]} onChange={(e) => upd({ guion: { ...f.guion, [k]: e.target.value } })} /></div>
        ))}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Se reemplazan solos: <code>{"{cliente}"}</code>, <code>{"{valorMenor}"}</code>, <code>{"{valorMayor}"}</code> y <code>{"{umbral}"}</code>.</div>
      </div>

      <div className="amg-card amg-cfg-wsp" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>WhatsApp al cliente y catálogo</div>
        <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 10 }}>El catálogo se envía como enlace: cualquier persona que lo tenga puede verlo, así que no incluya datos internos.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          {f.catalogo
            ? <><span style={{ fontSize: 13 }}>Catálogo actual: <b>{f.catalogo.nombre}</b></span>
                <a className="amg-btn" style={{ textDecoration: "none" }} href={urlCatalogo(f.catalogo)} target="_blank" rel="noreferrer">Ver</a></>
            : <span style={{ fontSize: 13, color: "var(--text-faint)" }}>Sin catálogo cargado.</span>}
          {isAdmin && <label className="amg-btn" style={{ cursor: "pointer" }}><Paperclip size={14} /> {subiendo ? "Subiendo..." : f.catalogo ? "Cambiar PDF" : "Cargar catálogo (PDF)"}
            <input className="amg-input-catalogo" type="file" accept="application/pdf" style={{ display: "none" }} disabled={subiendo} onChange={(e) => { const file = e.target.files[0]; e.target.value = ""; cargarCatalogo(file); }} /></label>}
          {isAdmin && f.catalogo && <button type="button" className="amg-btn ghost" onClick={() => upd({ catalogo: null })}>Quitar</button>}
        </div>
        {["Aceptó", "Indeciso", "No aceptó"].map((k) => (
          <div key={k} style={{ marginBottom: 10 }}><label className="amg-label">Mensaje si el cliente respondió «{k}»</label>
            <textarea className="amg-textarea" rows={12} disabled={!isAdmin} value={(f.mensajesWsp || {})[k] || ""} onChange={(e) => upd({ mensajesWsp: { ...(f.mensajesWsp || {}), [k]: e.target.value } })} /></div>
        ))}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Se reemplazan solos: <code>{"{cliente}"}</code>, <code>{"{valor}"}</code>, <code>{"{fecha}"}</code>, <code>{"{cuentas}"}</code> (las de «Datos de pago para copiar»), <code>{"{catalogo}"}</code> y <code>{"{web}"}</code> (biver.com.co). Si un dato no existe, se quita el renglón completo. Un texto entre *asteriscos* sale en negrita en WhatsApp.</div>
      </div>

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Objeciones y respuestas sugeridas</div>
        {f.objeciones.map((o, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 2.2fr", gap: 8, marginBottom: 8 }}>
            <input className="amg-input" disabled={!isAdmin} value={o.objecion} onChange={(e) => upd({ objeciones: f.objeciones.map((x, j) => (j === i ? { ...x, objecion: e.target.value } : x)) })} />
            <textarea className="amg-textarea" rows={2} disabled={!isAdmin} value={o.respuesta} onChange={(e) => upd({ objeciones: f.objeciones.map((x, j) => (j === i ? { ...x, respuesta: e.target.value } : x)) })} />
          </div>
        ))}
        {isAdmin && <button className="amg-btn" onClick={() => upd({ objeciones: [...f.objeciones, { objecion: "", respuesta: "" }] })}><Plus size={14} /> Agregar objeción</button>}
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="amg-btn primary" disabled={!isAdmin || !dirty} onClick={guardar}><Save size={14} /> Guardar configuración</button>
        <button className="amg-btn" disabled={!isAdmin} onClick={() => { setF({ ...T.TV_CONFIG_DEFAULT, catalogo: f.catalogo }); setDirty(true); }}>Restablecer los valores de la propuesta</button>
        {dirty && <span style={{ fontSize: 12, color: "var(--accent)" }}>Hay cambios sin guardar.</span>}
      </div>
    </div>
  );
}
