import { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { Upload, Check, AlertTriangle, Download, RotateCcw, Lock, Unlock, Save, MapPin } from "lucide-react";
import ExportMenu from "./ExportMenu";
import { cargarComentariosConfirmacion, comentarioConfirmacion } from "./lib/preventiva";
import * as D from "./lib/asignacion/data";
import * as B from "./lib/asignacion/borrador";
import { sincronizar as sincronizarArmadosAsignacion } from "./lib/armados/armadosSync";
import * as P from "./lib/programacion/progData";
import { supabase } from "./lib/supabaseClient";
import * as E from "./lib/asignacion/engine";
import * as maestrosApi from "./lib/maestrosApi";
import { loadOffersByServicio, loadTvConfig, esProductoTv, sinMontajeTv } from "./lib/tv/tvData";
import { cargarBajaConcrecion } from "./lib/tv/bajaConcrecion";
import AvisoConcrecionTv, { TEXTO_BAJA_CONCRECION, pctTv } from "./AvisoConcrecionTv";
import { tvTexto, tvLlevaInstalacion } from "./lib/tv/tvText";
import { loadCoordinadores, coordinadorDe, cfgEfectiva, llaveDepto } from "./lib/coordinadores";
import { regionsOfPlan, buildRegionPdf, buildSummaryWorkbook, buildSummaryPdf, buildAssignmentCsv, downloadBlob, downloadWorkbook } from "./lib/asignacion/outputs";
import CambioTecnicoModal from "./CambioTecnicoModal";
import SobrecargaAsignacion from "./SobrecargaAsignacion";
import * as SB from "./lib/sobrecarga";
import { construirPivot, pivotJpgBlob } from "./lib/resumenPivot";
const MapaRutasModal = lazy(() => import("./MapaRutas")); // el mapa (Leaflet) se descarga solo al abrirlo

/* ============================================================================
   ASIGNACIÓN DE SERVICIOS
   Pasos: 1 Carga del día · 2 Técnicos del día · 3 Asignación · 4 Criterios.
   El plan en pantalla se conserva mientras no se recargue la página (es un borrador);
   lo que queda guardado son los servicios en Carga (Pendiente / En gestión).
============================================================================ */

const SIN_COORD = "__sin_coordinador";
const draft = { step: "carga", coord: "Todos", ejec: null, fecha: null, excluded: new Set(), plan: null, locks: {}, desde: null, incluirAsignados: false, techNames: [], modo: "servicios", regiones: {}, deptos: [], firma: null };
const horaDe = (iso) => { try { return new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } };

const fmt = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? "–" : Number(n).toLocaleString("es-CO"));
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const okBox ={ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };

export default function AsignacionModule({ db, persist, addAudit, session, ui }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const isAdmin = session.role === "admin";
  const [step, setStepRaw] = useState(draft.step);
  const [fecha, setFechaRaw] = useState(draft.fecha || ui.todayISO());
  const [desde, setDesdeRaw] = useState(draft.desde || D.diaAnterior(draft.fecha || ui.todayISO()));
  const [modo, setModoRaw] = useState(draft.modo);
  const [incluirAsignados, setIncluirAsignadosRaw] = useState(draft.incluirAsignados);
  const [excluded, setExcludedRaw] = useState(draft.excluded);
  const [masters, setMasters] = useState({ status: "loading" });
  const [rules, setRules] = useState(null);
  const [availability, setAvailability] = useState({});
  const [availDirty, setAvailDirty] = useState(false);
  // Coordinador: con uno elegido, Asignación solo trae los departamentos que él coordina (Maestros → Coordinadores); "Todos" es el proceso completo.
  const [coord, setCoordRaw] = useState(draft.coord);
  const [coordCfg, setCoordCfg] = useState(null);
  const [cambioOpen, setCambioOpen] = useState(false);
  useEffect(() => { loadCoordinadores().then((r) => setCoordCfg(r.cfg)).catch(() => setCoordCfg({ coordinadores: [], asignaciones: [] })); }, []);
  const coordNombres = useMemo(() => ((coordCfg && coordCfg.coordinadores) || []).filter((c) => c.activo !== false).map((c) => c.nombre), [coordCfg]);
  // Departamento → coordinador: lo configurado en Maestros y, para los departamentos que allí no tienen coordinador, el que más se repite en Personal.
  const coordEf = useMemo(() => cfgEfectiva(coordCfg, db.technicians), [coordCfg, db.technicians]);
  const enCoord = (depto) => coord === "Todos" || !coordEf || (coord === SIN_COORD ? !coordinadorDe(coordEf, depto) : coordinadorDe(coordEf, depto) === coord);
  // Departamentos marcados (para repartir la asignación entre varias personas): sin marcar ninguno entran todos los del coordinador elegido.
  const [deptos, setDeptosRaw] = useState(draft.deptos);
  const marcado = (depto) => !deptos.length || deptos.includes(llaveDepto(depto));
  const deCoord = (depto) => enCoord(depto) && marcado(depto);
  const setDeptos = (lista) => {
    if (draft.plan && !window.confirm("Cambiar los departamentos descarta el plan que tienes en pantalla (lo que ya enviaste a Carga no se toca). ¿Continuar?")) return;
    draft.deptos = lista; draft.plan = null; draft.locks = {};
    setDeptosRaw(lista); setHayPlan(false);
  };
  const deptosDeCoord = useMemo(() => (coordEf && coord !== "Todos" && coord !== SIN_COORD ? (coordEf.asignaciones || []).filter((a) => coordinadorDe(coordEf, a.depto) === coord).map((a) => a.depto) : []), [coordEf, coord]);
  const setCoord = (c) => {
    if (c === coord) return;
    if (draft.plan && !window.confirm("Cambiar de coordinador descarta el plan que tienes en pantalla (lo que ya enviaste a Carga no se toca). ¿Continuar?")) return;
    draft.coord = c; draft.plan = null; draft.locks = {}; draft.deptos = [];
    setCoordRaw(c); setDeptosRaw([]); setHayPlan(false);
  };

  const setStep = (s) => { draft.step = s; setStepRaw(s); };
  const setFecha = (f) => { draft.fecha = f; setFechaRaw(f); setDesdeRaw(D.diaAnterior(f)); draft.desde = D.diaAnterior(f); };
  // Servicios a domicilio y armados en almacén se asignan aparte: cambiar de uno a otro descarta el plan en pantalla.
  const setModo = (m) => {
    if (m === modo) return;
    if (draft.plan && !window.confirm("Cambiar entre servicios y armados en almacén descarta el plan que tienes en pantalla (lo que ya enviaste a Carga no se toca). ¿Continuar?")) return;
    draft.modo = m; draft.plan = null; draft.locks = {}; draft.excluded = new Set();
    setModoRaw(m); setExcludedRaw(draft.excluded); setHayPlan(false);
  };
  const setDesde = (v) => { draft.desde = v; setDesdeRaw(v); };
  const setIncluirAsignados = (v) => { draft.incluirAsignados = v; setIncluirAsignadosRaw(v); };
  const setExcluded = (s) => { draft.excluded = s; setExcludedRaw(s); };

  const loadMasters = () => {
    setMasters({ status: "loading" });
    D.loadMasters().then((m) => setMasters({ status: "ready", ...m })).catch((e) => setMasters({ status: "error", error: e.message }));
  };
  useEffect(() => { loadMasters(); D.loadRules().then(setRules).catch(() => setRules(D.DEFAULT_RULES)); }, []);
  const [availFecha, setAvailFecha] = useState(null); // fecha cuya disponibilidad ya se leyó
  useEffect(() => { D.loadAvailability(fecha).then((a) => { setAvailability(a); setAvailDirty(false); setAvailFecha(fecha); }).catch(() => setAvailFecha(fecha)); }, [fecha]);

  // Borradores del paso 3 (autoguardado): asignaciones que quedaron sin enviar, por ejemplo si la página se cayó o se actualizó.
  const [borradores, setBorradores] = useState([]);
  const [borradorError, setBorradorError] = useState("");
  const [hayPlan, setHayPlan] = useState(!!draft.plan);
  const [porRestaurar, setPorRestaurar] = useState(null);
  const recargarBorradores = () => B.listar(D.diaAnterior(ui.todayISO())).then((r) => { setBorradores(r.filas); setBorradorError(r.error); }).catch(() => {});
  useEffect(() => {
    if (!canEdit) return undefined;
    B.limpiarViejos(ui.todayISO()).then(() => B.subirPendientes()).then(recargarBorradores);
    const volver = () => B.subirPendientes().then(recargarBorradores);
    window.addEventListener("online", volver);
    const t = setInterval(() => B.subirPendientes(), 30000);
    return () => { window.removeEventListener("online", volver); clearInterval(t); };
  }, [canEdit]);
  useEffect(() => { if (canEdit && !hayPlan) recargarBorradores(); }, [hayPlan, step]);

  // Armados en almacén: las unidades que faltan por armar de las solicitudes abiertas entran aquí y bajan al registrarse los armados.
  // Se sincroniza al abrir Asignación (solo admin y operador) y con el botón.
  const [armadosMsg, setArmadosMsg] = useState("");
  const [armadosBusy, setArmadosBusy] = useState(false);
  const sincronizarArmados = async (manual) => {
    setArmadosBusy(true);
    try {
      const r = await sincronizarArmadosAsignacion({ db, persist, addAudit, session, masters, uid: ui.uid, hoy: ui.todayISO() });
      const partes = [];
      if (r.hayCambios) partes.push(`${r.nuevos} unidad(es) nuevas, ${r.completados} ya armadas, ${r.retirados} retiradas`);
      else if (manual) partes.push("sin cambios");
      if (r.problemas.length) partes.push(r.problemas.join(" · "));
      setArmadosMsg(partes.length ? `Armados en almacén: ${partes.join(". ")}` : "");
    } catch (e) { console.error("Sincronización de armados en almacén:", e); setArmadosMsg(`Armados en almacén: no se pudo sincronizar (${e.message})`); }
    setArmadosBusy(false);
  };
  useEffect(() => { if (masters.status === "ready" && canEdit) sincronizarArmados(false); }, [masters.status]);

  // Red de seguridad: lo de solicitudes de almacén que ya no están abiertas (canceladas o cerradas) y las órdenes de Programación canceladas
  // nunca entran a la asignación, aunque la marca en el servicio todavía no se haya actualizado.
  const [excluidos, setExcluidos] = useState(() => new Set());
  const cargarExcluidos = async () => {
    try {
      const ids = new Set();
      for (const [tabla, filtro] of [["store_requests", (q) => q.neq("status", "Abierta")], ["service_orders", (q) => q.eq("status", "Cancelada")]]) {
        for (let from = 0; ; from += 1000) {
          const { data, error } = await filtro(supabase.from(tabla).select("id").order("id")).range(from, from + 999);
          if (error) throw error;
          (data || []).forEach((x) => ids.add(x.id));
          if (!data || data.length < 1000) break;
        }
      }
      setExcluidos(ids);
    } catch (e) { /* si no se puede leer, queda el filtro por la marca de cancelado */ }
  };
  useEffect(() => { if (canEdit) cargarExcluidos(); }, [db.services, canEdit]);

  const techsCoord = useMemo(() => (masters.status === "ready" ? D.engineTechs(db.technicians, availability, masters.abbreviations, masters).filter((t) => enCoord(t.dep)) : []), [db.technicians, availability, masters, coord, coordEf]);
  const techs = useMemo(() => techsCoord.filter((t) => marcado(t.dep)), [techsCoord, deptos]);
  const regionName = useMemo(() => {
    const m = {};
    (masters.abbreviations || []).filter((a) => a.level === "MUNICIPIO").forEach((a) => { m[a.region_id] = a.name; });
    return m;
  }, [masters]);

  // El coordinador de un servicio es el del departamento que lo atiende (Caucasia, de Antioquia, se trabaja con Córdoba).
  const deptoDe = (s) => { const a = s.asig || {}; return D.deptoAtencion({ ...a, depto: a.depto || s.departamentoExterno }, masters.status === "ready" ? masters : null); };
  const poolDe = (m) => D.poolServices(db.services, { fecha, desde, incluirAsignados, modo: m }).filter((s) => !(s.asig && (excluidos.has(s.asig.solicitudId) || excluidos.has(s.asig.ordenId))))
    .filter((s) => enCoord(deptoDe(s)));
  const poolCoord = useMemo(() => poolDe(modo), [db.services, fecha, desde, incluirAsignados, modo, excluidos, coord, coordEf, masters]);
  const pool = useMemo(() => poolCoord.filter((s) => marcado(deptoDe(s))), [poolCoord, deptos]);
  const otroModo = useMemo(() => new Set(poolDe(modo === "almacen" ? "servicios" : "almacen").filter((s) => marcado(deptoDe(s))).map((s) => s.servicioExterno)).size, [db.services, fecha, desde, incluirAsignados, modo, excluidos, coord, coordEf, masters, deptos]);
  // Casillas de departamento: los del maestro y los que traigan los pendientes o los técnicos, con cuántos servicios y técnicos disponibles tiene cada uno.
  const opcionesDepto = useMemo(() => {
    const m = new Map();
    const dato = (nombre) => {
      const k = llaveDepto(nombre);
      if (!m.has(k)) m.set(k, { llave: k, nombre: k || "SIN DEPARTAMENTO", servicios: new Set(), tecnicos: 0 });
      return m.get(k);
    };
    (masters.abbreviations || []).filter((a) => a.level === "MUNICIPIO" && enCoord(a.name)).forEach((a) => dato(a.name));
    poolCoord.forEach((s) => dato(deptoDe(s)).servicios.add(s.servicioExterno));
    techsCoord.forEach((t) => { const o = dato(t.dep); if (t.activo) o.tecnicos++; });
    return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [masters, poolCoord, techsCoord, coord, coordEf]);
  const selectedPool = useMemo(() => pool.filter((s) => !excluded.has(s.servicioExterno)), [pool, excluded]);

  // Deja la pantalla como estaba cuando se guardó el borrador y pide al paso 3 que rearme el plan.
  const recuperar = (data) => {
    if (data.fecha !== fecha) setFecha(data.fecha);
    draft.coord = data.coord; setCoordRaw(data.coord);
    draft.deptos = data.deptos || []; setDeptosRaw(draft.deptos);
    draft.modo = data.modo; setModoRaw(data.modo);
    setDesde(data.desde); setIncluirAsignados(!!data.incluirAsignados); setExcluded(new Set(data.excluded || []));
    draft.plan = null; draft.locks = {}; draft.firma = null;
    setPorRestaurar({ ...data }); setStep("asignacion"); // copia nueva: permite volver varias veces a la misma versión
  };
  const descartar = async (b) => {
    if (!window.confirm("¿Descartar esta asignación sin enviar? Se borra el borrador y su versión guardada; los servicios no cambian.")) return;
    await B.borrar(b.fecha, b.alcance);
    recargarBorradores();
  };
  const listoParaRecuperar = !!coordCfg && availFecha === fecha && masters.status === "ready" && !!rules;

  const ctx = { db, persist, addAudit, session, ui, canEdit, isAdmin, masters, rules, setRules, fecha, setFecha, desde, setDesde, modo, setModo, otroModo, incluirAsignados, setIncluirAsignados, excluded, setExcluded, excluidos, techs, regionName, availability, setAvailability, availDirty, setAvailDirty, pool, selectedPool, reloadMasters: loadMasters, deCoord, coord, deptos, borradores, recargarBorradores, porRestaurar, setPorRestaurar, recuperar, availFecha, setHayPlan };

  const STEPS = [{ key: "carga", label: "1 · Carga del día" }, { key: "tecnicos", label: "2 · Técnicos" }, { key: "asignacion", label: "3 · Asignación" }, { key: "criterios", label: "Criterios" }];
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
        {STEPS.map((s) => <div key={s.key} className={`amg-tab ${step === s.key ? "active" : ""}`} onClick={() => setStep(s.key)}>{s.label}</div>)}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, paddingBottom: 6, flexWrap: "wrap" }}>
          <label className="amg-label" style={{ margin: 0 }}>Coordinador</label>
          <select className="amg-select" style={{ width: 190 }} value={coord} onChange={(e) => setCoord(e.target.value)} title="Con un coordinador elegido solo se trabajan los departamentos que él tiene a cargo">
            <option value="Todos">Todos</option>
            {coordNombres.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value={SIN_COORD}>Departamentos sin coordinador</option>
          </select>
          <label className="amg-label" style={{ margin: 0, marginLeft: 8 }}>Fecha a programar</label>
          <input type="date" className="amg-input" style={{ width: 150 }} value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
          {canEdit && <button className="amg-btn primary" onClick={() => setCambioOpen(true)} title="Un solo Excel y un solo correo con lo que enviaron todos los coordinadores a Carga para la fecha"><Download size={14} /> Cambio de técnico (Excel y correo)</button>}
        </div>
      </div>
      {masters.status === "ready" && step !== "criterios" && opcionesDepto.length > 0 && (
        <div className="amg-deptos" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10, fontSize: 12.5 }}>
          <span className="amg-label" style={{ margin: 0 }}>Departamentos</span>
          {opcionesDepto.map((o) => {
            const on = deptos.includes(o.llave);
            return (
              <label key={o.llave} className="amg-depto" style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer", padding: "3px 9px", borderRadius: 6, border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`, background: on ? "var(--panel-2)" : "transparent" }}>
                <input type="checkbox" checked={on} onChange={() => setDeptos(on ? deptos.filter((k) => k !== o.llave) : [...deptos, o.llave])} />
                <b>{o.nombre}</b>
                <span style={{ color: "var(--text-faint)", fontSize: 11.5 }}>{o.servicios.size} serv · {o.tecnicos} téc</span>
              </label>
            );
          })}
          {deptos.length > 0
            ? <button className="amg-btn ghost amg-deptos-todos" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => setDeptos([])}>Quitar marcas (ver todos)</button>
            : <span style={{ color: "var(--text-faint)" }}>Sin marcar ninguno entran todos.</span>}
        </div>
      )}
      {canEdit && !hayPlan && !porRestaurar && step !== "criterios" && borradores.map((b) => {
        const data = b.plan_auto || b.plan_guardado, r = B.resumenDe(data);
        return (
          <div key={`${b.fecha}|${b.alcance}`} className="amg-alert amg-borrador" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8, fontSize: 12.5, background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}>
            <Save size={14} />
            <span><b>Asignación sin enviar</b> del {ui.fmtDate(b.fecha)} · {B.textoAlcance(data)} · {b.updated_by_name || "otro usuario"}, {horaDe(b.updated_at)} · {r.conTecnico} de {r.total} servicios con técnico</span>
            <button className="amg-btn primary amg-recuperar" style={{ padding: "2px 10px" }} disabled={!listoParaRecuperar} onClick={() => recuperar(data)}>Recuperar</button>
            {b.plan_guardado && <button className="amg-btn amg-recuperar-version" style={{ padding: "2px 10px" }} disabled={!listoParaRecuperar} onClick={() => recuperar(b.plan_guardado)}>Recuperar versión guardada ({horaDe(b.guardado_at)})</button>}
            <button className="amg-btn ghost amg-descartar" style={{ padding: "2px 8px" }} onClick={() => descartar(b)}>Descartar</button>
          </div>
        );
      })}
      {canEdit && borradorError && <div style={{ fontSize: 12, color: "var(--red)", marginBottom: 8 }}>El autoguardado no puede leer la base ({borradorError}). ¿Corriste el SQL 91?</div>}
      {deptos.length > 0 && (
        <div className="amg-alert amg-solo-deptos" style={{ display: "block", marginBottom: 10, background: "var(--panel-2)", fontSize: 12.5 }}>
          Trabajando solo con <b>{opcionesDepto.filter((o) => deptos.includes(o.llave)).map((o) => o.nombre).join(", ")}</b>. Los pendientes, los técnicos y lo que subas de los demás departamentos no entran.
        </div>
      )}
      {coord !== "Todos" && (
        <div className="amg-alert" style={{ marginBottom: 10, background: "var(--panel-2)", fontSize: 12.5 }}>
          Trabajando solo con {coord === SIN_COORD ? "los departamentos sin coordinador" : <>los departamentos de <b>{coord}</b>{deptosDeCoord.length ? `: ${deptosDeCoord.join(", ")}` : ""}</>}. Los pendientes y los técnicos de los demás departamentos no aparecen. Elige "Todos" para ver el proceso completo.
          {coord !== SIN_COORD && coordEf && deptosDeCoord.length === 0 && <div style={{ color: "var(--red)", marginTop: 4 }}><AlertTriangle size={13} /> {coord} no tiene departamentos asignados: ni en Maestros → Coordinadores ni en la ficha de las personas de Personal. Asígnale sus departamentos allá y vuelve aquí.</div>}
        </div>
      )}

      {canEdit && masters.status === "ready" && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10, fontSize: 12, color: "var(--text-faint)" }}>
          <button className="amg-btn ghost" style={{ padding: "2px 8px", fontSize: 12 }} disabled={armadosBusy} title="Trae las unidades pendientes de las solicitudes de armado en almacén y retira las ya armadas" onClick={() => sincronizarArmados(true)}><RotateCcw size={12} /> {armadosBusy ? "Sincronizando..." : "Actualizar armados en almacén"}</button>
          {armadosMsg && <span>{armadosMsg}</span>}
        </div>
      )}
      {masters.status === "loading" && <div className="amg-alert" style={{ background: "var(--panel-2)" }}>Cargando maestros de zonas, barrios y productos...</div>}
      {masters.status === "error" && (
        <div className="amg-alert danger"><AlertTriangle size={14} /> No se pudieron cargar los maestros: {masters.error}. Verifica que corriste el SQL de Asignación en Supabase y que importaste los maestros.
          <button className="amg-btn" style={{ marginLeft: 10 }} onClick={loadMasters}>Reintentar</button></div>
      )}
      {masters.status === "ready" && (masters.counts.zonas === 0 || masters.counts.productos === 0) && (
        <div className="amg-alert danger"><AlertTriangle size={14} /> Los maestros están vacíos ({fmt(masters.counts.zonas)} zonas, {fmt(masters.counts.productos)} productos). Impórtalos en Administración → Maestros.</div>
      )}

      {masters.status === "ready" && rules && (
        <>
          {step === "carga" && <StepCarga {...ctx} />}
          {step === "tecnicos" && <StepTecnicos {...ctx} />}
          {step === "asignacion" && <StepAsignacion key={`${coord}|${deptos.join(",")}`} {...ctx} />}
          {step === "criterios" && <StepCriterios {...ctx} />}
          {cambioOpen && <CambioTecnicoModal ui={ui} db={db} fecha={fecha} onClose={() => setCambioOpen(false)} />}
        </>
      )}
    </div>
  );
}

/* ----------------------------- 1 · Carga del día ----------------------------- */

function StepCarga({ db, persist, addAudit, session, ui, canEdit, isAdmin, masters, fecha, setFecha, desde, setDesde, modo, setModo, otroModo, incluirAsignados, setIncluirAsignados, excluded, setExcluded, excluidos, pool, reloadMasters, deCoord, coord, deptos }) {
  const [byKind, setByKind] = useState({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0);
  const guardandoRef = useRef(false); // evita guardar la misma carga dos veces (un segundo clic mientras se guarda dejaba cada unidad repetida)
  const [guardando, setGuardando] = useState(false);
  // Con un coordinador o departamentos elegidos, de las bases subidas solo se revisan y se guardan sus productos.
  const todas = useMemo(() => [...(byKind.jamar || []), ...(byKind.tugo || [])], [byKind]);
  const rows = useMemo(() => todas.filter((r) => deCoord(D.deptoAtencion(r, masters))), [todas, coord, deCoord, masters, deptos]);
  // Qué departamentos del archivo quedan por fuera con el filtro actual.
  const fuera = useMemo(() => {
    const m = new Map();
    todas.filter((r) => !deCoord(D.deptoAtencion(r, masters))).forEach((r) => { const d = D.deptoAtencion(r, masters) || "SIN DEPARTAMENTO"; m.set(d, (m.get(d) || 0) + 1); });
    return [...m.entries()].map(([d, n]) => `${d} ${n}`).join(" · ");
  }, [todas, coord, deCoord, masters, deptos]);
  const val = useMemo(() => (rows.length ? D.validateRows(rows) : null), [rows, tick]);

  const onFile = async (kind, file) => {
    if (!file) return;
    setError(""); setMsg("");
    try {
      const parsed = D.parseBaseFile(await file.arrayBuffer(), kind, masters);
      setByKind((b) => ({ ...b, [kind]: parsed }));
      const f = parsed.find((r) => r.fecha)?.fecha;
      if (f) setFecha(f);
    } catch (e) { setError(e.message); }
  };

  const fixTime = (key, minutes) => {
    const n = Math.round(Number(minutes));
    if (!n || n <= 0) return;
    rows.forEach((r) => { if ((r.codigo || r.producto) === key) { r.tiempo = n; r.tiempoFuente = "MANUAL"; } });
    setTick((t) => t + 1);
  };
  const saveTimeMaster = async (key, minutes) => {
    const r = rows.find((x) => (x.codigo || x.producto) === key);
    if (!r || !r.codigo) { setError("Este producto no tiene código: no se puede guardar en el maestro."); return; }
    try {
      await maestrosApi.upsertInBatches("assembly_products", [{ code: String(r.codigo), name: r.producto, minutes: Math.round(Number(minutes)), persons: r.personas || 1 }], "code");
      D.invalidateMasters(); setMsg(`Tiempo de ${r.codigo} guardado en el maestro de productos.`);
    } catch (e) { setError(e.message); }
  };
  const fixZone = (key, z) => {
    rows.forEach((r) => { if (`${r.depto}|${r.ciudad}|${r.barrio}` === key) D.applyZoneToRow(r, z.name, masters); });
    setTick((t) => t + 1);
  };
  const saveZoneMaster = async (key, z) => {
    const r = rows.find((x) => `${x.depto}|${x.ciudad}|${x.barrio}` === key);
    if (!r) return;
    if (!r.ciudad) { setError("Esta fila no trae ciudad en la base: corrígela en el archivo; no se puede guardar en el maestro sin ciudad."); return; }
    try {
      await maestrosApi.insertRow("geo_neighborhoods", { city: r.ciudad, neighborhood: r.barrio || "TODOS", zone_id: z.id, region: z.region, zone_type: r.barrio ? "BARRIO" : "MUNICIPIO" });
      D.invalidateMasters(); setMsg(`${r.ciudad} · ${r.barrio || "TODOS"} guardado en el maestro de barrios.`);
    } catch (e) { setError(e.message); }
  };

  const guardar = () => {
    if (guardandoRef.current) return;
    guardandoRef.current = true; setGuardando(true);
    const records = D.rowsToServiceRecords(rows, session);
    const byKey = new Map();
    (db.services || []).filter((s) => s.servicioExterno).forEach((s) => { const k = `${s.servicioExterno}|${s.productoExternoCodigo || ""}`; byKey.set(k, [...(byKey.get(k) || []), s]); });
    let services = [...(db.services || [])];
    const created = [];
    let nuevos = 0, actualizados = 0, omitidos = 0;
    records.forEach((rec) => {
      const ex = D.existingForUnit(byKey.get(`${rec.servicioExterno}|${rec.productoExternoCodigo}`) || [], rec.asig.unidad);
      if (!ex) {
        created.push({ id: ui.uid("srv"), productId: null, observacionTrabajo: null, armado: null, observation: "", createdAt: new Date().toISOString(), ...rec });
        nuevos++;
      } else if (ex.estadoGestion === "Pendiente" && ex.asig && Math.round(ex.quantity || 1) === 1) {
        const { technicianId, tecnico2Nombre, tecnico3Nombre, rutaOrden, responsibleUserId, ...fields } = rec;
        services = services.map((s) => (s.id === ex.id ? { ...s, ...fields } : s));
        actualizados++;
      } else omitidos++;
    });
    let next = { ...db, services: [...created, ...services] };
    next = addAudit(next, { userId: session.id, action: "Carga de servicios para asignación", record: fecha, oldValue: "-", newValue: `${nuevos} nuevos, ${actualizados} actualizados, ${omitidos} ya gestionados (omitidos)` });
    setMsg("Guardando la carga...");
    persist(next).then((ok) => {
      if (ok) { setMsg(`Carga guardada como pendiente: ${nuevos} nuevos, ${actualizados} actualizados, ${omitidos} omitidos por estar ya en gestión o realizados.`); setByKind({}); }
      else { setMsg(""); setError("No se guardó la carga. Vuelve a intentarlo: el archivo sigue cargado en pantalla."); }
    }).catch(() => { setMsg(""); setError("No se guardó la carga. Vuelve a intentarlo: el archivo sigue cargado en pantalla."); })
      .finally(() => { guardandoRef.current = false; setGuardando(false); });
  };

  // Unidades pendientes REPETIDAS (mismo servicio, producto y unidad, o la misma unidad de un armado en almacén): casi siempre una carga guardada dos veces. Suman minutos de más a la demanda.
  // Se conserva la primera copia de cada unidad; las demás se pueden marcar como canceladas (no se borran).
  const repetidas = useMemo(() => {
    const m = new Map();
    (db.services || []).filter((s) => s.servicioExterno && s.asig && s.estadoGestion === "Pendiente" && !s.asig.cancelada && !s.asig.armadoAlmacen && Math.round(s.quantity || 1) === 1).forEach((s) => {
      const k = s.asig.armadoKey ? `A|${s.asig.armadoKey}` : `${s.servicioExterno}|${s.productoExternoCodigo || ""}|${s.asig.unidad || 1}`;
      m.set(k, [...(m.get(k) || []), s]);
    });
    const sobran = [];
    m.forEach((lista) => { if (lista.length > 1) [...lista].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || String(a.id).localeCompare(String(b.id))).slice(1).forEach((s) => sobran.push(s)); });
    const porDepto = {};
    sobran.forEach((s) => { const d = (s.asig && s.asig.depto) || s.departamentoExterno || "Sin departamento"; porDepto[d] = porDepto[d] || { n: 0, min: 0 }; porDepto[d].n++; porDepto[d].min += s.tiempoMin || 0; });
    return { sobran, porDepto, min: sobran.reduce((x, s) => x + (s.tiempoMin || 0), 0) };
  }, [db.services]);
  const cancelarRepetidas = () => {
    if (!repetidas.sobran.length) return;
    if (!window.confirm(`Se marcarán como canceladas ${repetidas.sobran.length} unidades repetidas (${fmt(repetidas.min)} min). Se conserva la primera copia de cada unidad y nada se borra. ¿Continuar?`)) return;
    const ids = new Set(repetidas.sobran.map((s) => s.id));
    let next = { ...db, services: (db.services || []).map((s) => (ids.has(s.id) ? { ...s, asig: { ...s.asig, cancelada: true, canceladaMotivo: "Duplicado (carga repetida)" } } : s)) };
    next = addAudit(next, { userId: session.id, action: "Duplicados cancelados en Asignación", record: fecha, oldValue: `${ids.size} unidades repetidas`, newValue: Object.entries(repetidas.porDepto).map(([d, v]) => `${d}: ${v.n}`).join(", ").slice(0, 480) });
    setMsg("Cancelando duplicados..."); persist(next).then((ok) => { if (ok) setMsg(`Se cancelaron ${ids.size} unidades repetidas (${fmt(repetidas.min)} min).`); else { setMsg(""); setError("No se pudieron cancelar los duplicados. Vuelve a intentarlo."); } });
  };

  // Pendientes agrupados por servicio
  const grupos = useMemo(() => {
    const m = new Map();
    pool.forEach((s) => {
      const g = m.get(s.servicioExterno) || { servicio: s.servicioExterno, cliente: s.clienteNombre, ciudad: s.ciudadExterna, fecha: s.date, productos: 0, min: 0, prio: false, estado: s.estadoGestion, region: s.asig?.region, origen: s.asig?.origen || "Base", porAsignar: false };
      if (D.esPorAsignar(s)) g.porAsignar = true;
      g.productos += s.quantity || 1; g.min += s.tiempoMin || 0; if (s.asig?.prioridad === "Prioridad 1") g.prio = true; if (s.date < g.fecha) g.fecha = s.date;
      m.set(s.servicioExterno, g);
    });
    return [...m.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.servicio).localeCompare(String(b.servicio)));
  }, [pool]);
  const sel = grupos.filter((g) => !excluded.has(g.servicio));
  const toggle = (servicio) => { const s = new Set(excluded); if (s.has(servicio)) s.delete(servicio); else s.add(servicio); setExcluded(s); };

  const bloqueos = val ? val.sinZona.length + val.sinTiempo.length + val.sinRegion : 0;

  // Servicios de Programación y de armados en almacén que están pendientes pero NO entran a esta asignación: son de una fecha posterior
  // (solo entran los de la fecha elegida y los anteriores) o más antiguos que "Pendientes desde". Se muestran para saltar a su fecha.
  const fueraDeRango = useMemo(() => {
    const fut = new Map(); const antiguos = new Map();
    (db.services || []).forEach((s) => {
      const o = s.asig && s.asig.origen;
      if (!s.asig || s.asig.cancelada || s.asig.armadoAlmacen || excluidos.has(s.asig.solicitudId) || excluidos.has(s.asig.ordenId) || s.estadoGestion !== "Pendiente" || (o !== "Programación" && o !== "Almacén")) return;
      if ((o === "Almacén") !== (modo === "almacen")) return;
      const destino = s.date > fecha ? fut : modo !== "almacen" && !D.entraSiempre(s) && desde && s.date < desde ? antiguos : null;
      if (!destino) return;
      const e = destino.get(s.date) || { fecha: s.date, servicios: new Set(), porOrigen: {} };
      if (!e.servicios.has(s.servicioExterno)) { e.servicios.add(s.servicioExterno); e.porOrigen[o] = (e.porOrigen[o] || 0) + 1; }
      destino.set(s.date, e);
    });
    const lista = (m) => [...m.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
    return { futuros: lista(fut), antiguos: lista(antiguos) };
  }, [db.services, fecha, desde, modo, excluidos]);
  const txtOrigen = (e) => Object.entries(e.porOrigen).map(([k, v]) => `${k} ${v}`).join(" · ");

  // Órdenes de Programación (por ejemplo solicitudes de un cliente) que todavía no se enviaron a Asignación: no tienen servicios aquí.
  const [ordenesSinEnviar, setOrdenesSinEnviar] = useState([]);
  useEffect(() => {
    if (!canEdit) return;
    let vivo = true;
    P.listOrders().then((os) => {
      if (!vivo) return;
      const con = new Set((db.services || []).filter((s) => s.asig && s.asig.ordenId).map((s) => s.asig.ordenId));
      setOrdenesSinEnviar(os.filter((o) => o.status !== "Cancelada" && !con.has(o.id)));
    }).catch(() => {});
    return () => { vivo = false; };
  }, [db.services, canEdit]);

  return (
    <div>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}

      <div className="amg-card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Subir las bases del día</div>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
          Sube la <b>Base de Asignación</b> (Jamar, hoja <i>Hoja139</i>) y/o la <b>Base TUGO</b>. Cada producto se cruza con los maestros (zona, tiempo, complejidad) y, al guardar, queda en Carga como <b>Pendiente</b>.
          Los pendientes del día anterior, lo que quedó por asignar y lo programado para esta fecha entran solos a la asignación (abajo). Los armados en almacén se asignan aparte.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <label className={`amg-btn ${canEdit ? "primary" : ""}`} style={{ cursor: canEdit ? "pointer" : "not-allowed" }}>
            <Upload size={14} /> Base de Asignación (Jamar){byKind.jamar ? ` · ${byKind.jamar.length} productos` : ""}
            <input type="file" accept=".xlsx,.xls" disabled={!canEdit} style={{ display: "none" }} onChange={(e) => { onFile("jamar", e.target.files[0]); e.target.value = ""; }} />
          </label>
          <label className="amg-btn" style={{ cursor: canEdit ? "pointer" : "not-allowed" }}>
            <Upload size={14} /> Base TUGO{byKind.tugo ? ` · ${byKind.tugo.length} productos` : ""}
            <input type="file" accept=".xlsx,.xls" disabled={!canEdit} style={{ display: "none" }} onChange={(e) => { onFile("tugo", e.target.files[0]); e.target.value = ""; }} />
          </label>
          <button className="amg-btn" onClick={reloadMasters} title="Vuelve a leer zonas, barrios y productos"><RotateCcw size={14} /> Recargar maestros</button>
        </div>
      </div>

      {todas.length > 0 && rows.length === 0 && <div className="amg-alert danger"><AlertTriangle size={14} /> Ninguno de los {fmt(todas.length)} productos del archivo es de lo que tienes marcado ({fuera}). Cambia los departamentos o el coordinador.</div>}

      {val && (
        <div className="amg-card" style={{ padding: 16, marginBottom: 16 }}>
          {rows.length < todas.length && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 6 }}>Filtrado: {fmt(rows.length)} de {fmt(todas.length)} productos del archivo. Solo estos se revisan y se guardan. Quedan sin guardar (los trabaja otra persona): {fuera}.</div>}
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Revisión de la carga ({fmt(rows.length)} productos · {fmt(new Set(rows.map((r) => r.servicio)).size)} servicios · {fmt(rows.reduce((s, r) => s + (r.tiempo || 0), 0))} min)</div>
          {val.sinZona.length === 0 && val.sinTiempo.length === 0 && val.sinRegion === 0 && <div style={{ color: "var(--green)", fontSize: 13 }}>✓ Todos los productos tienen zona, región y tiempo.</div>}

          {val.sinZona.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--red)" }}>{val.sinZona.length} barrio(s) sin zona equivalente</div>
              <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 6 }}>Elige la zona para esta carga{isAdmin ? " y, si quieres, guárdala en el maestro de barrios" : ""}.</div>
              {val.sinZona.map(([key, list]) => <ZoneFixRow key={key} label={`${list[0].ciudad || `código de municipio "${list[0].deptoCod}|${list[0].ciudadCod}" sin nombre (agrégalo en Maestros → Códigos de municipio y sube la base otra vez)`} · ${list[0].barrio || "(sin barrio)"} (${list[0].depto}) — ${list.length} producto(s)`} ui={ui} isAdmin={isAdmin} onPick={(z) => fixZone(key, z)} onSave={(z) => saveZoneMaster(key, z)} />)}
            </div>
          )}
          {val.sinTiempo.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--red)" }}>{val.sinTiempo.length} producto(s) sin tiempo de armado</div>
              <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 6 }}>Escribe los minutos para esta carga{isAdmin ? " y, si quieres, guárdalos en el maestro de productos" : ""}.</div>
              {val.sinTiempo.map(([key, list]) => <TimeFixRow key={key} label={`${list[0].codigo || "(sin código)"} · ${list[0].producto} — ${list.length} unidad(es)`} isAdmin={isAdmin} onApply={(m) => fixTime(key, m)} onSave={(m) => saveTimeMaster(key, m)} />)}
            </div>
          )}
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-dim)", display: "flex", gap: 16, flexWrap: "wrap" }}>
            {val.tiempoJamar > 0 && <span>{val.tiempoJamar} producto(s) con tiempo de Jamar (sin tiempo BIVER)</span>}
            {val.sinComplejidad > 0 && <span>{val.sinComplejidad} sin complejidad (se tratan como Aprendiz)</span>}
            {val.sinTelefono > 0 && <span>{val.sinTelefono} sin teléfono del cliente</span>}
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button className="amg-btn primary" disabled={!canEdit || bloqueos > 0 || guardando} onClick={guardar}><Save size={14} /> {guardando ? "Guardando la carga..." : "Guardar carga como pendiente"}</button>
            {bloqueos > 0 && <span style={{ fontSize: 12, color: "var(--red)" }}>Resuelve los {bloqueos} puntos en rojo para poder guardar.</span>}
          </div>
        </div>
      )}

      {sel.length > 0 && <SobrecargaAsignacion items={SB.itemsDePool(pool, excluded)} fecha={fecha} ui={ui} />}

      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>{modo === "almacen" ? "Armados en almacén" : "Servicios"} que entran a la asignación del {ui.fmtDate(fecha)}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10, fontSize: 12.5 }}>
          <span className="amg-label" style={{ margin: 0 }}>Qué asignar</span>
          <button className={`amg-btn amg-modo-servicios ${modo === "servicios" ? "primary" : ""}`} onClick={() => setModo("servicios")}>Servicios a domicilio</button>
          <button className={`amg-btn amg-modo-almacen ${modo === "almacen" ? "primary" : ""}`} onClick={() => setModo("almacen")}>Armados en almacén</button>
          {otroModo > 0 && <span className="amg-otro-modo" style={{ color: "var(--text-faint)" }}>{modo === "almacen" ? `Hay ${fmt(otroModo)} servicio(s) a domicilio pendientes: se asignan aparte.` : `Hay ${fmt(otroModo)} servicio(s) de armados en almacén pendientes: se asignan aparte.`}</span>}
        </div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", marginBottom: 10, fontSize: 13 }}>
          {modo !== "almacen" && <label style={{ display: "flex", alignItems: "center", gap: 6 }}>Pendientes desde <input type="date" className="amg-input amg-desde" style={{ width: 150 }} value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} /></label>}
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={incluirAsignados} onChange={(e) => setIncluirAsignados(e.target.checked)} /> Incluir los ya asignados de esta fecha (para reasignar)</label>
          <span style={{ color: "var(--text-dim)" }}>Seleccionados: <b>{fmt(sel.length)}</b> de {fmt(grupos.length)} servicios · {fmt(sel.reduce((s, g) => s + g.productos, 0))} productos · {fmt(sel.reduce((s, g) => s + g.min, 0))} min
            {(() => {
              const suma = (lista) => lista.reduce((s, g) => s + g.min, 0);
              const prog = sel.filter((g) => g.origen === "Programación"), porA = sel.filter((g) => g.porAsignar && g.origen !== "Programación"), ant = sel.filter((g) => !g.porAsignar && g.origen !== "Almacén" && g.origen !== "Programación" && g.fecha < fecha);
              const partes = [[porA, "que quedaron por asignar"], [prog, "de Programación"], [ant, `de días anteriores (pendientes desde el ${ui.fmtDate(desde)})`]].filter(([l]) => l.length);
              return partes.length ? <> · Incluye: {partes.map(([l, t]) => `${fmt(suma(l))} min ${t} (${fmt(l.length)} servicios)`).join(" · ")}</> : null;
            })()}</span>
        </div>
        {canEdit && repetidas.sobran.length > 0 && (
          <div className="amg-alert danger" style={{ marginBottom: 10, display: "block" }}>
            <AlertTriangle size={13} /> Hay <b>{fmt(repetidas.sobran.length)}</b> unidades pendientes repetidas (mismo servicio, producto y unidad): suman <b>{fmt(repetidas.min)} min</b> de más a la demanda. Casi siempre es una carga guardada dos veces.
            <div style={{ fontSize: 12, marginTop: 4 }}>{Object.entries(repetidas.porDepto).map(([d, v]) => `${d}: ${fmt(v.n)} unidades (${fmt(v.min)} min)`).join(" · ")}</div>
            <button className="amg-btn" style={{ marginTop: 6 }} onClick={cancelarRepetidas}>Cancelar los duplicados (se conserva la primera copia)</button>
          </div>
        )}
        {ordenesSinEnviar.length > 0 && (
          <div className="amg-alert danger" style={{ marginBottom: 10, display: "block" }}>
            <AlertTriangle size={13} /> {ordenesSinEnviar.length} orden(es) de Programación aún no están en Asignación: {ordenesSinEnviar.slice(0, 6).map((o) => `${o.order_no}${o.service_number ? ` (servicio ${o.service_number})` : ""} · ${ui.fmtDate(o.scheduled_date)}`).join(" · ")}{ordenesSinEnviar.length > 6 ? "…" : ""}.
            {" "}Entra a <b>Programación de servicios</b> y pulsa "Enviar a Asignación" (o el botón naranja de arriba).
          </div>
        )}
        {fueraDeRango.futuros.length > 0 && (
          <div className="amg-alert" style={{ marginBottom: 10, background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)", display: "block" }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}><AlertTriangle size={13} /> Programados para otra fecha (no entran a la asignación del {ui.fmtDate(fecha)}):</div>
            {fueraDeRango.futuros.map((e) => (
              <div key={e.fecha} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 3 }}>
                <b className="amg-mono">{ui.fmtDate(e.fecha)}</b> · {e.servicios.size} servicio(s) ({txtOrigen(e)})
                <button className="amg-btn" style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setFecha(e.fecha)}>Ir a esa fecha</button>
              </div>
            ))}
          </div>
        )}
        {fueraDeRango.antiguos.length > 0 && (
          <div className="amg-alert" style={{ marginBottom: 10, background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <AlertTriangle size={13} /> Hay {fueraDeRango.antiguos.reduce((s, e) => s + e.servicios.size, 0)} servicio(s) de Programación más antiguos que "Pendientes desde" ({ui.fmtDate(desde)}).
            <button className="amg-btn" style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setDesde(fueraDeRango.antiguos[0].fecha)}>Incluirlos</button>
          </div>
        )}
        <div style={{ maxHeight: 360, overflow: "auto" }}>
          <table className="amg-table">
            <thead><tr><th></th><th>Servicio</th><th>Origen</th><th>Cliente</th><th>Ciudad</th><th>Fecha</th><th>Prod.</th><th>Min</th><th>Estado</th></tr></thead>
            <tbody>
              {grupos.map((g) => (
                <tr key={g.servicio} style={excluded.has(g.servicio) ? { opacity: 0.45 } : undefined}>
                  <td><input type="checkbox" checked={!excluded.has(g.servicio)} onChange={() => toggle(g.servicio)} /></td>
                  <td className="amg-mono">{g.servicio}{g.prio && <span style={{ marginLeft: 6 }}><ui.Badge text="P1" color="red" /></span>}</td>
                  <td><ui.Badge text={g.origen} color={g.origen === "Programación" ? "blue" : g.origen === "Almacén" ? "green" : "gray"} />{g.porAsignar && <span style={{ marginLeft: 4 }}><ui.Badge text="Por asignar" color="amber" /></span>}</td>
                  <td>{g.cliente}</td><td>{g.ciudad}</td><td className="amg-mono">{ui.fmtDate(g.fecha)}</td><td className="amg-mono">{g.productos}</td><td className="amg-mono">{fmt(g.min)}</td>
                  <td><ui.Badge text={g.estado} color={g.estado === "Pendiente" ? "amber" : "blue"} /></td>
                </tr>
              ))}
              {grupos.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{modo === "almacen" ? "No hay armados en almacén pendientes para esta fecha." : "No hay servicios pendientes para esta fecha. Sube una base arriba."}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ZoneFixRow({ label, ui, isAdmin, onPick, onSave }) {
  const [z, setZ] = useState(null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(200px,1fr) minmax(220px,1fr) auto", gap: 8, alignItems: "start", marginBottom: 8, fontSize: 12.5 }}>
      <div style={{ paddingTop: 8 }}>{label}</div>
      <ui.ZonaPicker value={z?.id} valueName={z?.name} onPick={(zz) => { setZ(zz); onPick(zz); }} />
      {isAdmin && <button className="amg-btn" disabled={!z} onClick={() => onSave(z)}>Guardar en maestro</button>}
    </div>
  );
}

function TimeFixRow({ label, isAdmin, onApply, onSave }) {
  const [m, setM] = useState("");
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(240px,1fr) 110px auto auto", gap: 8, alignItems: "center", marginBottom: 8, fontSize: 12.5 }}>
      <div>{label}</div>
      <input type="number" min="1" className="amg-input" placeholder="minutos" value={m} onChange={(e) => setM(e.target.value)} />
      <button className="amg-btn" disabled={!m} onClick={() => onApply(m)}>Aplicar</button>
      {isAdmin && <button className="amg-btn" disabled={!m} onClick={() => onSave(m)}>Guardar en maestro</button>}
    </div>
  );
}

/* --------------------------- 2 · Técnicos del día --------------------------- */

// Celda editable que escribe en Personal al salir del campo (no en cada tecla).
function EditCell({ value, type = "text", options, disabled, onCommit, width = 90 }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => { setV(value ?? ""); }, [value]);
  const commit = (nv) => { if (String(nv) !== String(value ?? "")) onCommit(nv); };
  if (options) {
    return <select className="amg-select" style={{ width, padding: "3px 4px", fontSize: 12.5 }} disabled={disabled} value={v} onChange={(e) => { setV(e.target.value); commit(e.target.value); }}>
      <option value="">-</option>{options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
    </select>;
  }
  return <input className="amg-input" style={{ width, padding: "3px 6px", fontSize: 12.5 }} type={type} disabled={disabled} value={v}
    onChange={(e) => setV(e.target.value)} onBlur={() => commit(v)} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} />;
}

function StepTecnicos({ db, persist, addAudit, session, ui, canEdit, techs, regionName, availability, setAvailability, availDirty, setAvailDirty, fecha, selectedPool }) {
  const [q, setQ] = useState("");
  const [dep, setDep] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const techById = Object.fromEntries(db.technicians.map((t) => [t.id, t]));
  const deps = [...new Set(techs.map((t) => t.dep))].sort();
  const rows = techs.filter((t) => (!dep || t.dep === dep) && (!q.trim() || (t.n + t.code).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.dep || "").localeCompare(b.dep || "") || (a.ord ?? 999) - (b.ord ?? 999) || a.n.localeCompare(b.n));

  const commit = (t, field, value, label) => {
    const before = techById[t.id];
    const nv = field === "assignOrder" || field === "capacityMinutes" ? (value === "" ? null : Number(value)) : value;
    let next = { ...db, technicians: db.technicians.map((x) => (x.id === t.id ? { ...x, [field]: nv } : x)) };
    next = addAudit(next, { userId: session.id, action: "Edición de personal (Asignación)", record: t.id, oldValue: `${label}: ${before?.[field] ?? "-"}`, newValue: `${label}: ${nv ?? "-"}` });
    persist(next);
  };
  const setAv = (t, patch) => {
    setAvailability({ ...availability, [t.id]: { state: t.estado, novelty: t.nov, ...(availability[t.id] || {}), ...patch } });
    setAvailDirty(true); setMsg("");
  };
  const saveAv = async () => {
    setError("");
    try {
      await D.saveAvailability(fecha, techs.filter((t) => availability[t.id]).map((t) => ({ technicianId: t.id, state: availability[t.id].state ?? t.estado, novelty: availability[t.id].novelty ?? t.nov })), session.id);
      setAvailDirty(false); setMsg(`Disponibilidad del ${ui.fmtDate(fecha)} guardada.`);
    } catch (e) { setError(`${e.message}. ¿Corriste el SQL de la Fase 2 en Supabase?`); }
  };

  // Demanda vs capacidad por región
  const resumen = useMemo(() => {
    const m = {};
    // dem = todo lo que entra a la asignación. De dónde viene: armados en almacén (solicitudes abiertas que se renuevan cada día), órdenes de Programación,
    // pendientes de días anteriores de la base (no asignados o no realizados) y, el resto, la base de la fecha.
    selectedPool.forEach((s) => {
      const r = s.asig?.region ?? "?"; const g = (m[r] = m[r] || { dem: 0, alm: 0, prog: 0, ant: 0, cap: 0, tec: 0 }); const min = s.tiempoMin || 0; const o = s.asig?.origen;
      g.dem += min;
      if (o === "Almacén") g.alm += min; else if (o === "Programación") g.prog += min; else if (s.date < fecha) g.ant += min;
    });
    techs.filter((t) => t.activo).forEach((t) => { const r = t.reg ?? "?"; m[r] = m[r] || { dem: 0, alm: 0, prog: 0, ant: 0, cap: 0, tec: 0 }; m[r].cap += t.capEff; m[r].tec++; });
    return Object.entries(m).sort((a, b) => Number(a[0]) - Number(b[0]));
  }, [selectedPool, techs, fecha]);

  const TIPOS = ["Técnico junior", "Técnico senior"];
  return (
    <div>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        La matriz está conectada a <b>Personal</b>: orden, capacidad, cargo, ubicación, transporte, pico y placa se guardan en la ficha de cada persona; el coordinador sale del departamento (Maestros → Coordinadores). El <b>estado del día</b> y la <b>novedad</b> solo aplican a la fecha {ui.fmtDate(fecha)}.
        Cargo Senior = Maestro, Junior = Aprendiz. Capacidad del día = capacidad − minutos de novedad (en sede, almacén, descanso o vacaciones no sale a ruta).
      </div>

      {resumen.length > 0 && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          {resumen.map(([r, v]) => (
            <div key={r} className="amg-card" style={{ padding: "8px 12px", fontSize: 12.5, borderColor: v.dem > v.cap ? "var(--red)" : undefined }}>
              <div style={{ fontWeight: 600 }}>{regionName[r] ? `${regionName[r]} (R${r})` : `Región ${r}`}</div>
              <div>Demanda <b className="amg-mono">{fmt(v.dem)}</b> min · Capacidad <b className="amg-mono">{fmt(v.cap)}</b> min · {v.tec} técnicos</div>
              {(v.alm > 0 || v.prog > 0 || v.ant > 0) && (
                <div style={{ fontSize: 11.5, color: "var(--text-dim)" }} title="De dónde viene la demanda. El detalle servicio por servicio está en el paso 1 (Origen y Fecha).">
                  {[[v.dem - v.alm - v.prog - v.ant, `base del ${ui.fmtDate(fecha)}`], [v.alm, "armados en almacén"], [v.prog, "Programación"], [v.ant, "pendientes de días anteriores"]].filter(([n]) => n > 0).map(([n, t]) => `${fmt(n)} min ${t}`).join(" + ")}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 220 }} placeholder="Buscar técnico..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="amg-select" style={{ width: 180 }} value={dep} onChange={(e) => setDep(e.target.value)}><option value="">Todos los departamentos</option>{deps.map((d) => <option key={d}>{d}</option>)}</select>
        <button className="amg-btn primary" disabled={!canEdit || !availDirty} onClick={saveAv}><Save size={14} /> Guardar disponibilidad del día</button>
        {availDirty && <span style={{ fontSize: 12, color: "var(--amber, #b86a00)" }}>Hay cambios de estado sin guardar.</span>}
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table" style={{ fontSize: 12.5 }}>
          <thead><tr>
            <th>Orden</th><th>Técnico</th><th>Depto.</th><th>Cargo</th><th>Tipo de contrato</th><th>Ubicación</th><th>Capacidad base</th><th>Estado del día</th><th>Novedad (min)</th><th>Cap. del día</th><th>Transporte</th><th>Pico y placa</th><th>Coordinador</th><th>Vivienda (zona)</th>
          </tr></thead>
          <tbody>
            {rows.map((t) => {
              const p = techById[t.id];
              return (
                <tr key={t.id} style={!t.activo ? { opacity: 0.6 } : undefined}>
                  <td><EditCell width={56} type="number" value={p.assignOrder} disabled={!canEdit} onCommit={(v) => commit(t, "assignOrder", v, "Orden")} /></td>
                  <td><b>{t.n}</b><div style={{ fontSize: 11, color: "var(--text-faint)" }}>{t.code}{t.reg === null && " · sin región (revisa el departamento)"}</div></td>
                  <td>{t.dep || "-"}</td>
                  <td><EditCell width={120} options={TIPOS} value={p.type} disabled={!canEdit} onCommit={(v) => commit(t, "type", v, "Cargo")} /></td>
                  <td className="amg-contrato" title="Se edita en Personal">{t.contrato ? <ui.Badge text={t.contrato} color={colorContrato(t.contrato)} /> : <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                  <td><EditCell width={110} options={[{ value: "Disponible", label: "Disponible" }, { value: "Sede", label: "En sede" }, { value: "Almacén", label: "Almacén" }]} value={p.operationSite || "Disponible"} disabled={!canEdit} onCommit={(v) => commit(t, "operationSite", v, "Ubicación")} /></td>
                  <td><EditCell width={70} type="number" value={p.capacityMinutes} disabled={!canEdit} onCommit={(v) => commit(t, "capacityMinutes", v, "Capacidad")} /></td>
                  <td>
                    <select className="amg-select" style={{ width: 120, padding: "3px 4px", fontSize: 12.5 }} disabled={!canEdit} value={t.estado} onChange={(e) => setAv(t, { state: e.target.value })}>
                      {D.ESTADOS_DIA.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td><input type="number" min="0" className="amg-input" style={{ width: 70, padding: "3px 6px", fontSize: 12.5 }} disabled={!canEdit} value={t.nov} onChange={(e) => setAv(t, { novelty: e.target.value })} /></td>
                  <td className="amg-mono" style={{ fontWeight: 600, color: t.activo ? "var(--text)" : "var(--red)" }}>{fmt(t.capEff)}</td>
                  <td><EditCell width={110} options={["Moto", "Servicio público", "Bicicleta", "Carro", "Otros"]} value={p.transportMode} disabled={!canEdit} onCommit={(v) => commit(t, "transportMode", v, "Transporte")} /></td>
                  <td><EditCell width={100} options={["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]} value={p.picoPlacaDay} disabled={!canEdit} onCommit={(v) => commit(t, "picoPlacaDay", v, "Pico y placa")} /></td>
                  <td title="Se asigna según el departamento (Maestros → Coordinadores)">{p.coordinator || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                  <td style={{ fontSize: 11.5, maxWidth: 170 }}>
                    {t.homeEstado === "ok" && <span style={{ color: "var(--green)" }}>✓ {t.residence}</span>}
                    {t.homeEstado === "sin" && <span style={{ color: "var(--text-faint)" }}>sin definir (se edita en Personal)</span>}
                    {t.homeEstado === "noZona" && <span style={{ color: "var(--red)" }}>"{t.residence}" no es una zona equivalente</span>}
                    {t.homeEstado === "sinCoord" && <span style={{ color: "var(--amber, #b86a00)" }}>{t.residence}: zona sin coordenadas</span>}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={14} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay técnicos activos de campo (junior o senior) en Personal.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 10, fontSize: 12, color: "var(--text-faint)" }}>{techs.filter((t) => t.activo).length} técnicos disponibles de {techs.length}. Los supervisores y el personal administrativo no entran en la asignación.</div>
    </div>
  );
}

/* ------------------------------- 3 · Asignación ------------------------------- */

const colorContrato = (c) => (c === "Producción" ? "blue" : c === "Temporal" ? "amber" : "gray");
const occClass = (p, rules) => { const r = p.used / (p.cap || 1); return r > 1 + (rules.tolerancia || 0) + 0.001 ? "over" : r < 0.6 ? "low" : ""; };

function StepAsignacion({ db, persist, addAudit, session, ui, canEdit, masters, rules, fecha, techs, selectedPool, regionName, modo, coord, deptos, desde, incluirAsignados, excluded, borradores, recargarBorradores, porRestaurar, setPorRestaurar, recuperar, availFecha, setHayPlan }) {
  const [plan, setPlanRaw] = useState(draft.plan);
  const [locks, setLocksRaw] = useState(draft.locks);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [fd, setFd] = useState("Todos");
  const [confirm, setConfirm] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(null);
  const [mapaOpen, setMapaOpen] = useState(false); // mapa de rutas del plan
  const [sel, setSel] = useState([]); // servicios marcados para moverlos juntos (ids del plan)
  // Concreción de TV del mes: para avisar cuando un panel o centro de entretenimiento le cae a un técnico bajo el promedio. Si no carga, se asigna sin aviso.
  const [concTv, setConcTv] = useState(null); // { promedio, bajos: Map(id técnico), rango, cfg }
  useEffect(() => {
    let alive = true;
    Promise.all([cargarBajaConcrecion({ hoy: ui.todayISO(), services: db.services }), loadTvConfig()])
      .then(([r, cfg]) => { if (alive) setConcTv({ ...r, cfg }); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // Día de ejecución (para pico y placa): por defecto el mismo día de la fecha de la base; se puede cambiar a mano.
  const [ejecRaw, setEjecRaw] = useState(draft.ejec);
  const fechaEjec = ejecRaw && ejecRaw.base === fecha ? ejecRaw.f : fecha;
  const setFechaEjec = (f) => { const v = f ? { base: fecha, f } : null; draft.ejec = v; setEjecRaw(v); };
  const setPlan = (p) => { draft.plan = p; draft.techNames = techs; setPlanRaw(p); };
  const setLocks = (l) => { draft.locks = l; setLocksRaw(l); };

  /* ---- Borrador: autoguardado, versión guardada y recuperación ---- */
  const alcance = B.alcanceDe({ modo, coord, deptos });
  const actual = borradores.find((b) => b.fecha === fecha && b.alcance === alcance);
  const datosBorrador = () => B.extraer(plan, locks, { fecha, modo, coord, deptos, desde, incluirAsignados, excluded: [...excluded], fechaEjec: ejecRaw && ejecRaw.base === fecha ? ejecRaw.f : null });
  const [estadoB, setEstadoB] = useState(null);
  useEffect(() => B.escucharEstado(setEstadoB), []);
  useEffect(() => {
    setHayPlan(!!plan);
    if (!canEdit || !plan || porRestaurar) return;
    const data = datosBorrador(), firma = JSON.stringify(data);
    if (firma === draft.firma) return;
    draft.firma = firma;
    B.autoguardar(fecha, alcance, data, session);
  }, [plan, locks, ejecRaw]);
  const guardarPunto = async () => {
    const data = datosBorrador(); draft.firma = JSON.stringify(data);
    const ok = await B.guardarVersion(fecha, alcance, data, session);
    await recargarBorradores();
    setMsg(ok ? `Versión guardada a las ${horaDe(new Date().toISOString())}. Con "Volver a la versión guardada" regresas a este punto.` : "La versión quedó guardada en este equipo; se subirá a la base cuando se pueda.");
  };
  const volverAVersion = () => {
    if (!actual || !actual.plan_guardado) return;
    if (!window.confirm(`¿Volver a la versión guardada a las ${horaDe(actual.guardado_at)}? Se pierden los cambios hechos después.`)) return;
    recuperar(actual.plan_guardado);
  };

  // Arma el plan con el motor a partir de los servicios seleccionados.
  const construir = async (fijados, ejec) => {
    // Instalaciones de TV aceptadas o indecisas: marcan el servicio y suman minutos. Si el módulo aún no está listo, se asigna normal.
    let tvMap = new Map();
    try {
      tvMap = new Map((await loadOffersByServicio(selectedPool.map((s) => s.servicioExterno))).map((o) => [String(o.servicio), o]));
      // Servicios con panel/centro de TV que nadie ha llamado: el técnico ve "sin gestionar".
      const cfgTv = await loadTvConfig();
      selectedPool.forEach((s) => { const k = String(s.servicioExterno); if (!tvMap.has(k) && esProductoTv(s.asig, cfgTv) && !sinMontajeTv(s.asig)) tvMap.set(k, { estado: "Por llamar" }); });
    } catch (e) { /* sin instalación de TV */ }
    const rows = D.poolToEngineRows(selectedPool, fecha, tvMap, masters);
    // Regiones cambiadas a mano en este paso: se respetan al volver a asignar.
    rows.forEach((r) => { const reg = draft.regiones[r.servicio]; if (reg !== undefined) { r.region = reg; r.regionManual = true; } });
    return E.assign(rows, techs.map((t) => ({ ...t })), { ...rules, M: masters.M, sector: masters.M.sector, fechaEjec: ejec }, fijados);
  };
  const puedeArmar = () => {
    if (!selectedPool.length) { setError("No hay servicios seleccionados. Ve al paso 1 y revisa los pendientes."); return false; }
    if (!techs.some((t) => t.activo)) { setError("No hay técnicos disponibles ese día. Revisa el paso 2."); return false; }
    return true;
  };
  const run = async (keepLocks) => {
    setError(""); setMsg("");
    if (!puedeArmar()) return;
    if (!plan && actual && !window.confirm(`Hay una asignación sin enviar de ${actual.updated_by_name || "otro usuario"} (${horaDe(actual.updated_at)}). Si asignas de nuevo se reemplaza su autoguardado. ¿Continuar?`)) return;
    try {
      const L = keepLocks ? { ...locks } : {};
      if (!keepLocks) setLocks({});
      const P = await construir(L, fechaEjec);
      setSel([]);
      // Con servicios fijados (técnico y apoyo puestos a mano) se recalculan los minutos de cada técnico, incluido el apoyo.
      setPlan(Object.keys(L).length ? E.recompute(P, techs) : P);
    } catch (e) { setError(`El motor falló: ${e.message}`); }
  };
  const restaurar = async (data) => {
    setError(""); setMsg("");
    try {
      if (puedeArmar()) {
        draft.regiones = {};
        (data.servicios || []).filter((x) => x.rm).forEach((x) => { draft.regiones[x.s] = x.r; });
        const ejec = data.fechaEjec ? { base: fecha, f: data.fechaEjec } : null;
        draft.ejec = ejec; setEjecRaw(ejec);
        const r = B.aplicar(await construir({}, data.fechaEjec || fecha), data, techs);
        setLocks(data.locks || {}); setPlan(Object.assign({}, r.plan));
        const notas = [r.nuevos && `${r.nuevos} servicio(s) nuevos quedaron sin asignar`, r.yaNoEstan && `${r.yaNoEstan} ya no están pendientes`, r.sinSuTecnico && `${r.sinSuTecnico} quedaron sin asignar porque su técnico ya no está disponible`].filter(Boolean);
        setMsg(`Asignación recuperada.${notas.length ? ` ${notas.join("; ")}.` : ""}`);
      }
    } catch (e) { setError(`No se pudo recuperar la asignación: ${e.message}`); }
    setPorRestaurar(null);
  };
  const restaurando = useRef(null);
  useEffect(() => {
    if (!porRestaurar || porRestaurar.fecha !== fecha || availFecha !== fecha || restaurando.current === porRestaurar) return;
    restaurando.current = porRestaurar;
    restaurar(porRestaurar);
  }, [porRestaurar, availFecha, fecha]);

  const svcById = (id) => plan.services.find((s) => s.id === id);
  const moveService = (id, to) => {
    if (!to) return;
    const s = svcById(id);
    s.tech = to === "__none" ? null : to;
    const L = { ...locks };
    if (!s.tech) { s.reason = "Quitado manualmente"; delete L[s.servicio]; }
    else { s.reason = null; s.helpers = (s.helpers || []).filter((h) => h !== s.tech); L[s.servicio] = { tech: s.tech, helpers: s.helpers }; }
    setLocks(L);
    setPlan(Object.assign({}, E.recompute(plan, techs)));
  };
  const setHelper = (id, n) => {
    const s = svcById(id);
    s.helpers = n ? [n] : []; s.helperAviso = false;
    // Un apoyo puesto a mano queda fijado junto con el técnico, para que se respete si se vuelve a asignar.
    setLocks({ ...locks, [s.servicio]: { tech: s.tech, helpers: s.helpers } });
    setPlan(Object.assign({}, E.recompute(plan, techs)));
  };
  // Reasignación de varios servicios a la vez (todos los de un técnico): se recalcula una sola vez al final.
  // A mano se puede asignar a los disponibles y también a quienes ese día están en sede o almacén (el motor no les asigna solo).
  const elegible = (t) => t.activo || t.estado === "Sede" || t.estado === "Almacén";
  const moveMany = (ids, to) => {
    if (!to || !ids.length) return;
    const L = { ...locks }; let movidos = 0, omitidos = 0;
    ids.forEach((id) => {
      const s = svcById(id); if (!s) return;
      if (to !== "__none" && !techs.some((t) => elegible(t) && t.reg === s.region && t.n === to)) { omitidos++; return; }
      s.tech = to === "__none" ? null : to;
      if (!s.tech) { s.reason = "Quitado manualmente"; delete L[s.servicio]; }
      else { s.reason = null; s.helpers = (s.helpers || []).filter((h) => h !== s.tech); L[s.servicio] = { tech: s.tech, helpers: s.helpers }; }
      movidos++;
    });
    setLocks(L);
    setPlan(Object.assign({}, E.recompute(plan, techs)));
    setMsg(`${movidos} servicio(s) ${to === "__none" ? "quedaron sin asignar" : `movidos a ${to}`}.${omitidos ? ` ${omitidos} no se movieron porque ese técnico no es de la región del servicio.` : ""}`);
  };
  const alternarSel = (ids, poner) => setSel((a) => (poner ? [...new Set([...a, ...ids])] : a.filter((x) => !ids.includes(x))));
  // Mover (o dejar sin asignar) los servicios marcados, de cualquier técnico, todos juntos.
  const moverSeleccion = (to) => {
    const ids = sel.filter((id) => svcById(id));
    if (!to || !ids.length) return;
    if (!window.confirm(to === "__none" ? `¿Dejar sin asignar los ${ids.length} servicios seleccionados?` : `¿Mover los ${ids.length} servicios seleccionados a ${to}?`)) return;
    moveMany(ids, to); setSel([]);
  };
  const setHelperMany = (ids, n) => {
    if (!ids.length) return;
    const L = { ...locks };
    ids.forEach((id) => {
      const s = svcById(id); if (!s) return;
      s.helpers = n && n !== s.tech ? [n] : []; s.helperAviso = false;
      L[s.servicio] = { tech: s.tech, helpers: s.helpers };
    });
    setLocks(L);
    setPlan(Object.assign({}, E.recompute(plan, techs)));
    setMsg(n ? `Apoyo ${n} puesto en ${ids.length} servicio(s).` : `Apoyo quitado en ${ids.length} servicio(s).`);
  };
  // Motivo con el que se devuelve un servicio sin asignar (ALMACEN, SOBRECARGA o EMPAQUE COLCHONES): lo decide el usuario en el paso 3 y viaja a Carga y al documento de Cambio de técnico.
  const setMotivoDev = (ids, v) => { ids.forEach((id) => { const s = svcById(id); if (s) s.motivoDev = v; }); setPlan(Object.assign({}, plan)); };
  // Cambiar a mano la región que atiende un servicio sin asignar: la lista de técnicos pasa a ser la de esa región.
  const setRegion = (id, v) => {
    const s = svcById(id); if (!s || v === "") return;
    s.region = Number(v); draft.regiones[s.servicio] = s.region;
    s.rows.forEach((r) => { r.region = s.region; r.regionManual = true; });
    setPlan(Object.assign({}, plan));
  };
  const toggleLock = (id) => {
    const s = svcById(id); const L = { ...locks };
    if (L[s.servicio]) delete L[s.servicio]; else L[s.servicio] = { tech: s.tech, helpers: s.helpers };
    setLocks(L);
  };

  const confirmar = async () => {
    const r = D.applyPlanToServices(db.services, plan, techs, fecha);
    let next = { ...db, services: r.services };
    next = addAudit(next, { userId: session.id, action: "Asignación de servicios", record: fecha, oldValue: "-", newValue: `${r.asignados} registros asignados a ${new Set(plan.services.filter((s) => s.tech).map((s) => s.tech)).size} técnicos${r.sinTecnico ? `, ${r.sinTecnico} sin técnico enviados a Carga` : ""}${r.porAsignar ? `, ${r.porAsignar} quedaron por asignar` : ""}${r.detalleSinTecnico.length ? `. Sin técnico: ${r.detalleSinTecnico.join("; ")}` : ""}`.slice(0, 2000) });
    setConfirm(false); setMsg("Guardando la asignación...");
    const ok = await persist(next);
    // Ya está en Carga: el borrador deja de ser necesario.
    if (ok) { draft.firma = JSON.stringify(datosBorrador()); await B.borrar(fecha, alcance); recargarBorradores(); setEstadoB(null); }
    setMsg(ok
      ? `Asignación enviada a Carga: ${r.asignados} registros quedaron "En gestión" con fecha ${ui.fmtDate(fecha)}${r.sinTecnico ? ` y ${r.sinTecnico} quedaron en Carga sin técnico, para asignarlos allá` : ""}.${r.porAsignar ? ` ${r.porAsignar} registros quedaron en Carga → Por asignar: si no se asignan en el día, entran solos a la siguiente asignación.` : ""}`
      : "");
    if (!ok) setError("No se guardó la asignación. Puedes volver a pulsar \"Confirmar y enviar a Carga\": el plan sigue en pantalla.");
  };

  const DIA_LARGO = { LUNES: "lunes", MARTES: "martes", MIERCOLES: "miércoles", JUEVES: "jueves", VIERNES: "viernes", SABADO: "sábado", DOMINGO: "domingo" };
  const ejecCtl = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12, fontSize: 12.5 }}>
      <label className="amg-label" style={{ margin: 0 }}>Día de ejecución (pico y placa)</label>
      <input type="date" className="amg-input" style={{ width: 150 }} value={fechaEjec} disabled={!canEdit} onChange={(e) => setFechaEjec(e.target.value)} />
      <b>{DIA_LARGO[E.deaccent(E.U(E.weekdayName(fechaEjec)))] || ""}</b>
      {ejecRaw && ejecRaw.base === fecha && <button className="amg-btn ghost" onClick={() => setFechaEjec("")}>Volver al automático</button>}
      <span style={{ color: "var(--text-faint)" }}>Por defecto es el mismo día de la fecha de la base ({ui.fmtDate(fecha)}). Los técnicos con pico y placa en moto ese día no reciben servicios en las ciudades con restricción. Si cambias el día, usa "Volver a asignar".</span>
    </div>
  );

  if (!plan) {
    return (
      <div>
        {ejecCtl}
        {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
        <div className="amg-card" style={{ padding: 24, textAlign: "center" }}>
          <div style={{ marginBottom: 12, color: "var(--text-dim)" }}>{selectedPool.length ? `${new Set(selectedPool.map((s) => s.servicioExterno)).size} servicios listos para asignar el ${ui.fmtDate(fecha)} con ${techs.filter((t) => t.activo).length} técnicos disponibles.` : "No hay servicios seleccionados. Ve al paso 1."}</div>
          <button className="amg-btn primary" disabled={!canEdit || !selectedPool.length} onClick={() => run(false)}>Asignar automáticamente</button>
        </div>
      </div>
    );
  }

  const P = plan;
  const asg = P.services.filter((s) => s.tech);
  const minT = P.services.reduce((a, s) => a + s.min, 0), minA = asg.reduce((a, s) => a + s.min, 0);
  const over = P.techs.filter((p) => occClass(p, rules) === "over");
  const tooMany = P.techs.filter((p) => p.svcIds.length + p.help.length > rules.maxServicios);
  const deps = [...new Set(P.services.map((s) => s.depto))].sort();
  const cards = P.techs.filter((p) => (p.svcIds.length || p.help.length) && (fd === "Todos" || p.t.dep === fd)).sort((a, b) => (a.t.dep || "").localeCompare(b.t.dep || "") || (a.t.ord ?? 99) - (b.t.ord ?? 99));
  const UN = P.unassigned.filter((s) => fd === "Todos" || s.depto === fd);
  const summary = D.summaryByTech(P);
  // Servicios con panel o centro de entretenimiento para armar, y su aviso si el técnico está bajo el promedio de concreción. No bloquea nada.
  const serviciosTv = new Set(concTv ? selectedPool.filter((s) => esProductoTv(s.asig, concTv.cfg) && !sinMontajeTv(s.asig)).map((s) => String(s.servicioExterno)) : []);
  const bajaDe = (nombre) => { const t = techs.find((q) => q.n === nombre); return (t && concTv && concTv.bajos.get(t.id)) || null; };
  const avisoTv = (s) => (s.tech && serviciosTv.has(String(s.servicio)) ? bajaDe(s.tech) : null);
  const alertasTv = P.techs.filter((p) => fd === "Todos" || p.t.dep === fd)
    .map((p) => ({ nombre: p.n, dato: bajaDe(p.n), servicios: p.svcIds.map(svcById).filter((s) => s && avisoTv(s)).map((s) => s.servicio) }))
    .filter((a) => a.dato && a.servicios.length);
  const listaBajos = concTv ? [...concTv.bajos].map(([id, d]) => ({ id, nombre: (db.technicians.find((t) => t.id === id) || {}).name || "Técnico retirado", ...d })).sort((a, b) => a.pct - b.pct || a.nombre.localeCompare(b.nombre, "es")) : [];

  // TIPOARMADO del servicio (el mismo del CSV de Asignación): los distintos que traigan sus productos.
  const tipoArmadoDe = (s) => [...new Set(s.rows.map((r) => r.tipoArmado).filter(Boolean))].join(" · ") || "—";
  // Columna "Cliente Prioritario" de la base de Jamar, tal como viene.
  const clientePrioritarioDe = (s) => [...new Set(s.rows.map((r) => r.clientePrioritario).filter(Boolean))].join(" · ") || "—";
  const tvDe = (s) => (s.rows.find((r) => r.tv) || {}).tv || null; // oferta de instalación de TV del servicio, si la hay
  const conTv = P.services.filter((s) => tvLlevaInstalacion(tvDe(s))); // las que llevan instalación (aceptó o indeciso)
  const regiones = regionsOfPlan(P, regionName);
  // Regiones con servicios pero sin ningún técnico disponible, con la causa más probable.
  const sinCobertura = regiones.filter((g) => !techs.some((t) => t.activo && t.reg === g.region)).map((g) => {
    const delaRegion = techs.filter((t) => t.reg === g.region);
    return { ...g, enPersonal: delaRegion.length, sinCap: delaRegion.filter((t) => !t.cap).length, otroEstado: delaRegion.filter((t) => t.cap && t.estado !== "Disponible").length };
  });
  const sinRegion = techs.filter((t) => t.reg === null);
  const descargarPdf = async (g) => {
    setError(""); setPdfBusy(g.region);
    try {
      // Comentario de la confirmación de la gestión preventiva de cada servicio (columna del PDF; si no hay ninguno, el PDF sale como siempre).
      const coment = await cargarComentariosConfirmacion(P.services.map((s) => s.servicio), { desde: fecha, hasta: fecha });
      const blob = await buildRegionPdf({ plan: P, techs, region: g.region, regionName, fecha, comentarioDe: (s) => comentarioConfirmacion(coment, s.servicio, fecha) });
      downloadBlob(blob, `Region_${g.region}_${String(g.nombre).replace(/\s+/g, "_")}_Plan_de_Rutas_${fecha}.pdf`);
    } catch (e) { setError(`No se pudo generar el PDF: ${e.message}`); }
    setPdfBusy(null);
  };
  const descargarResumen = () => { const { wb, name } = buildSummaryWorkbook({ plan: P, techs, fecha }); downloadWorkbook(wb, name); };

  // Resumen en formato de tabla dinámica (departamento → técnico: cuenta de productos y suma de tiempo), como imagen JPG. Lo que quedó sin asignar sale con su motivo (ALMACEN, SOBRECARGA...) o, si no se eligió, como SIN TECNICO.
  const descargarResumenJpg = async () => {
    setError(""); setPdfBusy("jpg");
    try {
      const items = P.services.map((s) => ({ depto: s.depto, tecnico: s.tech || s.motivoDev || "SIN TECNICO", n: s.rows.length, min: s.min }));
      downloadBlob(await pivotJpgBlob(construirPivot(items)), `Resumen_asignacion_${fecha}.jpg`);
    } catch (e) { setError(`No se pudo generar la imagen del resumen: ${e.message}`); }
    setPdfBusy(null);
  };
  const descargarResumenPdf = async () => {
    setError(""); setPdfBusy("resumen");
    try { downloadBlob(await buildSummaryPdf({ plan: P, techs, regionName, fecha }), `Resumen_asignacion_${fecha}.pdf`); }
    catch (e) { setError(`No se pudo generar el PDF del resumen: ${e.message}`); }
    setPdfBusy(null);
  };

  // CSV con las 22 columnas del formato de "CSV Asignacion": todos los productos, con TECNICO y APOYO.
  const exportCSV = () => { const { headers, rows } = buildAssignmentCsv(P, techs); ui.downloadCSV(`asignacion_${fecha}.csv`, headers, rows); };

  // Pico y placa: día de la semana de cada técnico, y si cae justo en el día de ejecución de la ruta.
  const DIAS_CORTO = { LUNES: "Lun", MARTES: "Mar", MIERCOLES: "Mié", JUEVES: "Jue", VIERNES: "Vie", SABADO: "Sáb", DOMINGO: "Dom" };
  const pypDe = (t) => E.deaccent(E.U(t.pyp || ""));
  const pypCorto = (t) => DIAS_CORTO[pypDe(t)] || "";
  const pypHoy = (t) => !!pypDe(t) && pypDe(t) === E.deaccent(E.U(E.weekdayName(fechaEjec)));
  const libreDe = (t) => Math.round(t.capEff - ((P.techs.find((q) => q.n === t.n) || {}).used || 0));

  // Técnicos disponibles para mover o dar apoyo: solo los de la región del servicio, con minutos libres y pico y placa.
  const opcionesTec = (s, excl) => techs.filter((t) => elegible(t) && t.reg === s.region && t.n !== excl).map((t) => ({ t, libre: libreDe(t) })).sort((a, b) => (b.t.activo ? 1 : 0) - (a.t.activo ? 1 : 0) || b.libre - a.libre);
  const etiquetaTec = ({ t, libre }) => (t.activo
    ? `${t.n} · libre ${libre} min${pypCorto(t) ? ` · PyP ${pypCorto(t)}` : ""}${pypHoy(t) ? " ⚠ PyP ese día" : ""}`
    : `${t.n} · ${t.estado === "Sede" ? "en sede" : "almacén"} (asignación manual)${pypHoy(t) ? " ⚠ PyP ese día" : ""}`);
  // Sin carga: disponible para ruta y sin ningún servicio (ni como titular ni como apoyo). Salen primero en la lista, en un grupo aparte y resaltados.
  const sinCarga = (t) => { if (!t.activo) return false; const p = P.techs.find((q) => q.n === t.n); return !p || (!p.svcIds.length && !(p.help || []).length && !p.used); };
  const OpcionesTec = ({ s, excl }) => {
    const todas = opcionesTec(s, excl);
    const libres = todas.filter((o) => sinCarga(o.t)), resto = todas.filter((o) => !sinCarga(o.t));
    const opcion = (o) => <option key={o.t.n} value={o.t.n}>{etiquetaTec(o)}</option>;
    if (!libres.length) return resto.map(opcion);
    return (
      <>
        <optgroup label={`SIN CARGA · capacidad libre (${libres.length})`}>
          {libres.map((o) => <option key={o.t.n} value={o.t.n} style={{ background: "#dff3e6", color: "#0b6b41", fontWeight: 700 }}>🟢 {etiquetaTec(o)}</option>)}
        </optgroup>
        {resto.length > 0 && <optgroup label="Con servicios u otro estado">{resto.map(opcion)}</optgroup>}
      </>
    );
  };

  // Servicios del plan como registros para el mapa de rutas (uno por producto): con su técnico, orden de ruta, zona y coordenadas.
  const registrosMapa = P.services.flatMap((s) => s.rows.map((r) => ({
    _sid: s.id, servicioExterno: s.servicio, technicianId: s.tech || null, tecnico2Nombre: s.tech ? "" : "Sin asignar", rutaOrden: s.orden ?? null,
    clienteNombre: s.cliente || r.cliente || "", ciudadExterna: s.ciudad, departamentoExterno: s.depto, productoExternoNombre: r.producto, tiempoMin: r.tiempo || 0,
    asig: { lat: s.lat ?? r.lat, lng: s.lng ?? r.lng, zona: s.zona, barrio: r.barrio || "", region: s.region, ciudad: s.ciudad, depto: s.depto },
  })));

  const MoveSelCheck = ({ s }) => (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <input type="checkbox" className="amg-sel-servicio" title="Elegir este servicio para moverlo junto con otros" disabled={!canEdit} checked={sel.includes(s.id)} onChange={(e) => alternarSel([s.id], e.target.checked)} />
      <MoveSel s={s} />
    </div>
  );
  const MoveSel = ({ s }) => (
    <select className="amg-select" style={{ width: 190, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit} value="" onChange={(e) => moveService(s.id, e.target.value)}>
      <option value="">Mover a…</option>
      {s.tech && <option value="__none">— Dejar sin asignar</option>}
      <OpcionesTec s={s} excl={s.tech} />
    </select>
  );

  // Encabezados de "Mover a" y "Apoyo" de la tarjeta de un técnico: aplican a todos sus servicios de una vez.
  const MoveAll = ({ p, sv }) => (
    <select className="amg-select" style={{ width: 190, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit || !sv.length} value="" title="Reasigna todos los servicios de este técnico"
      onChange={(e) => { const to = e.target.value; if (to && window.confirm(to === "__none" ? `¿Dejar sin asignar los ${sv.length} servicios de ${p.n}?` : `¿Mover los ${sv.length} servicios de ${p.n} a ${to}?`)) moveMany(sv.map((s) => s.id), to); }}>
      <option value="">Mover todos a…</option>
      <option value="__none">— Dejar todos sin asignar</option>
      {sv[0] && <OpcionesTec s={sv[0]} excl={p.n} />}
    </select>
  );
  const HelperAll = ({ p, sv }) => (
    <select className="amg-select" style={{ width: 190, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit || !sv.length} value="" title="Pone el mismo apoyo en todos los servicios de este técnico"
      onChange={(e) => { const v = e.target.value; if (v && window.confirm(v === "__none" ? `¿Quitar el apoyo de los ${sv.length} servicios de ${p.n}?` : `¿Poner a ${v} como apoyo en los ${sv.length} servicios de ${p.n}?`)) setHelperMany(sv.map((s) => s.id), v === "__none" ? "" : v); }}>
      <option value="">Apoyo a todos…</option>
      <option value="__none">— Quitar apoyo a todos</option>
      {sv[0] && <OpcionesTec s={sv[0]} excl={p.n} />}
    </select>
  );

  return (
    <div>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {ejecCtl}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
        <button className="amg-btn" disabled={!canEdit} onClick={() => run(true)}><RotateCcw size={14} /> Volver a asignar (respeta los fijados)</button>
        <button className="amg-btn" disabled={!canEdit} onClick={() => run(false)}>Reiniciar y quitar fijados</button>
        <ExportMenu busy={pdfBusy !== null ? "Generando..." : ""} items={[
          { header: "Datos" },
          { label: "CSV de asignación", onClick: exportCSV },
          { label: "Resumen en Excel", onClick: descargarResumen },
          { label: "Resumen en tabla dinámica (JPG)", title: "Departamento, técnico, cuenta de productos y suma de tiempo", onClick: descargarResumenJpg },
          { label: "Resumen en PDF", onClick: descargarResumenPdf },
          regiones.length > 0 && { header: "Rutas por técnico (PDF por región)" },
          ...regiones.map((g) => ({ label: `PDF · ${g.nombre} (R${g.region}) · ${g.asignados}/${g.servicios} serv.`, onClick: () => descargarPdf(g) })),
        ]} nota="Los PDF reflejan lo que ves en pantalla, incluidos tus movimientos manuales. Si cambias algo, vuelve a descargarlos." />
        <button className="amg-btn" title="Mapa con la ruta de cada técnico según el plan actual (un color por técnico). Con clic en un punto puedes reasignar sus servicios" onClick={() => setMapaOpen(true)}><MapPin size={14} /> Mapa de rutas</button>
        <button className="amg-btn amg-guardar-version" disabled={!canEdit} title="Marca este punto para poder volver a él. Los cambios además se guardan solos." onClick={guardarPunto}><Save size={14} /> Guardar versión</button>
        <button className="amg-btn amg-volver-version" disabled={!canEdit || !actual || !actual.plan_guardado} title="Deja la asignación como estaba la última vez que pulsaste Guardar versión" onClick={volverAVersion}><RotateCcw size={14} /> Volver a la versión guardada{actual && actual.plan_guardado ? ` (${horaDe(actual.guardado_at)})` : ""}</button>
        <button className="amg-btn primary" disabled={!canEdit} onClick={() => setConfirm(true)}><Save size={14} /> Confirmar y enviar a Carga</button>
      </div>
      {canEdit && estadoB && (
        <div className="amg-autoguardado" style={{ fontSize: 12, marginBottom: 10, color: estadoB.ok ? "var(--text-faint)" : "var(--red)" }}>
          {estadoB.ok ? `✓ Autoguardado a las ${horaDe(estadoB.hora)}` : `No se pudo guardar en la base (${estadoB.error}). Queda copia en este equipo y se sube sola cuando se pueda.`}
        </div>
      )}
      {mapaOpen && (
        <Suspense fallback={null}>
          <MapaRutasModal ui={ui} titulo={`Mapa de rutas · asignación del ${ui.fmtDate(fecha)}`} rows={registrosMapa} regionOf={(s) => s.asig.region} regionLabel={(r) => regionName[r] ? `Región ${r} (${regionName[r]})` : `Región ${r}`}
            techName={(s) => s.technicianId || s.tecnico2Nombre || "Sin asignar"} techOrden={(s) => ((techs.find((t) => t.n === s.technicianId) || {}).ord ?? 9999)} regionInicial=""
            mover={{ puede: canEdit, opciones: (sid) => { const s = svcById(sid); return s ? opcionesTec(s, s.tech).map((o) => ({ value: o.t.n, label: etiquetaTec(o) })) : []; }, onMover: moveService }}
            infoTec={(nombre) => { const t = techs.find((q) => q.n === nombre), p = P.techs.find((q) => q.n === nombre); if (!t || !p) return null; const libre = Math.round(t.capEff - p.used); return { texto: `Usado ${Math.round(p.used)} de ${Math.round(t.capEff)} min · ${libre >= 0 ? `libre ${libre} min` : `sobrecargado ${-libre} min`}`, alerta: libre < 0 }; }}
            onClose={() => setMapaOpen(false)} />
        </Suspense>
      )}

      {sinCobertura.map((g) => (
        <div key={g.region} className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {g.nombre} (R{g.region}): {g.servicios} servicios sin ningún técnico disponible.
          {g.enPersonal === 0 ? " No hay técnicos de esa región en Personal (revisa el departamento de cada persona)." : ` En Personal hay ${g.enPersonal} técnicos de la región: ${g.sinCap} sin capacidad en minutos y ${g.otroEstado} con otro estado ese día (sede, almacén, descanso…). Revisa el paso 2.`}</div>
      ))}
      {sinRegion.length > 0 && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {sinRegion.length} técnico(s) sin región, no reciben servicios: {sinRegion.map((t) => t.n).join(", ")}. Revisa su departamento en Personal.</div>}

      <SobrecargaAsignacion items={SB.itemsDePlan(P)} fecha={fecha} ui={ui} conPlan />

      {concTv && concTv.rango && <AvisoConcrecionTv alertas={alertasTv} lista={listaBajos} promedio={concTv.promedio} rango={concTv.rango} fmtDate={ui.fmtDate} />}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Servicios asignados" value={`${fmt(asg.length)} / ${fmt(P.services.length)}`} sub={`${pct(minA, minT)}% de los minutos`} accent />
        <ui.StatCard label="Sin asignar" value={fmt(P.unassigned.length)} sub={P.unassigned.filter((s) => s.prio).length ? `${P.unassigned.filter((s) => s.prio).length} Prioridad 1` : "ninguna Prioridad 1"} />
        <ui.StatCard label="Técnicos con ruta" value={fmt(P.techs.filter((p) => p.svcIds.length).length)} sub={`${techs.filter((t) => t.activo).length} disponibles`} />
        <ui.StatCard label="Ocupación" value={`${pct(minA, P.techs.filter((p) => p.svcIds.length).reduce((a, p) => a + p.cap, 0))}%`} sub="de técnicos con ruta" />
        <ui.StatCard label="Sobrecargados" value={fmt(over.length + tooMany.length)} sub={`capacidad o más de ${rules.maxServicios} servicios`} />
        {conTv.length > 0 && <ui.StatCard label="Instalaciones de TV" value={fmt(conTv.length)} sub={`${conTv.filter((s) => tvDe(s).estado === "Aceptó").length} aceptadas · ${conTv.filter((s) => tvDe(s).estado === "Indeciso").length} indecisas`} />}
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {["Todos", ...deps].map((d) => <button key={d} className={`amg-btn ${fd === d ? "primary" : ""}`} onClick={() => setFd(d)}>{d}{d !== "Todos" && P.unassigned.some((s) => s.depto === d) ? ` · ${P.unassigned.filter((s) => s.depto === d).length} sin asignar` : ""}</button>)}
      </div>

      {UN.length > 0 && (
        <div className="amg-card" style={{ padding: 14, marginBottom: 14, borderColor: "var(--red)" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
            <div style={{ fontWeight: 600, color: "var(--red)" }}>Sin asignar ({UN.length})</div>
            <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>Se envían a Carga sin técnico. Si se devuelven, elige por qué; si lo dejas vacío, van sin motivo. Con <b>SIN ASIGNAR</b> no se devuelven: quedan en Carga → Por asignar.</span>
            <select className="amg-select" style={{ width: 230, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit} value="" onChange={(e) => { if (e.target.value) setMotivoDev(UN.map((s) => s.id), e.target.value === "__ninguno" ? "" : e.target.value); }}>
              <option value="">Devolver todos por…</option>{D.OPCIONES_DEVOLVER.map((m) => <option key={m} value={m}>Todos por {m}</option>)}<option value="__ninguno">Quitar el motivo a todos</option>
            </select>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="amg-table" style={{ fontSize: 12.5 }}>
              <thead><tr><th>Servicio</th><th>Ciudad / zona</th><th>ID zona</th><th>Productos</th><th>TIPOARMADO</th><th>Cliente prioritario</th><th>Min</th><th>Motivo</th><th>Devolver por</th><th>Región que atiende</th><th>Asignar a<label className="amg-sel-tecnico" style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11.5, fontWeight: 400, marginTop: 3, cursor: "pointer" }}><input type="checkbox" disabled={!canEdit} checked={UN.length > 0 && UN.every((s) => sel.includes(s.id))} onChange={(e) => alternarSel(UN.map((s) => s.id), e.target.checked)} /> Elegir todos</label></th></tr></thead>
              <tbody>{UN.map((s) => (
                <tr key={s.id}>
                  <td className="amg-mono">{s.servicio}{s.prio ? <span style={{ marginLeft: 6 }}><ui.Badge text="P1" color="red" /></span> : null}</td>
                  <td>{s.ciudad} · {s.zona || "sin zona"}</td><td className="amg-mono">{s.idzona ?? "—"}</td>
                  <td style={{ minWidth: 200, maxWidth: 280, whiteSpace: "normal", wordBreak: "break-word" }}>{s.rows.map((r) => r.producto).join(" · ")}</td>
                  <td style={{ whiteSpace: "normal", maxWidth: 140 }}>{tipoArmadoDe(s)}</td>
                  <td style={{ whiteSpace: "normal", maxWidth: 140 }}>{clientePrioritarioDe(s)}</td>
                  <td className="amg-mono">{fmt(s.min)}</td>
                  <td style={{ color: "var(--text-dim)" }}>{s.reason}</td>
                  <td>
                    <select className="amg-select" style={{ width: 215, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit} value={s.motivoDev || ""} onChange={(e) => setMotivoDev([s.id], e.target.value)}>
                      <option value=""></option>{D.OPCIONES_DEVOLVER.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className="amg-select amg-region-atiende" style={{ width: 150, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit} value={s.region ?? ""} title="La lista de técnicos de la derecha es la de esta región" onChange={(e) => setRegion(s.id, e.target.value)}>
                      {(s.region === null || s.region === undefined) && <option value="">Sin región</option>}
                      {Object.keys(regionName).map(Number).sort((a, b) => a - b).map((r) => <option key={r} value={r}>R{r} · {regionName[r]}</option>)}
                    </select>
                  </td>
                  <td><MoveSelCheck s={s} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {cards.map((p) => {
        const sv = p.svcIds.map(svcById).filter(Boolean);
        const oc = occClass(p, rules);
        return (
          <details key={p.n} className="amg-card" style={{ padding: 0, marginBottom: 10 }} open={sv.length <= 6}>
            <summary style={{ padding: "10px 14px", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <b>{p.n}</b>
              <ui.Badge text={p.t.perf} color={p.t.perf === "Maestro" ? "blue" : "gray"} />
              {p.t.contrato && <span className="amg-contrato" title="Tipo de contrato"><ui.Badge text={p.t.contrato} color={colorContrato(p.t.contrato)} /></span>}
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{p.t.dep} · {sv.length} serv. · {fmt(p.used)} / {fmt(p.cap)} min ({pct(p.used, p.cap)}%)</span>
              <span style={{ fontSize: 12, color: "var(--text-dim)" }} title="Suma en línea recta entre paradas, ×1,3 como estimación por vía">≈ {D.kmVia(p.km)} km de ruta</span>
              {pypCorto(p.t) && <span title={pypHoy(p.t) ? `Tiene pico y placa el ${ui.fmtDate(fechaEjec)}, día en que se ejecuta la ruta` : "Día de pico y placa"}><ui.Badge text={`PyP ${pypCorto(p.t)}${pypHoy(p.t) ? " · ese día" : ""}`} color={pypHoy(p.t) ? "red" : "gray"} /></span>}
              <div style={{ flex: "1 1 120px", maxWidth: 220, height: 7, background: "var(--panel-2)", borderRadius: 4 }}>
                <div style={{ width: `${Math.min(100, pct(p.used, p.cap))}%`, height: "100%", borderRadius: 4, background: oc === "over" ? "var(--red)" : oc === "low" ? "var(--text-faint)" : "var(--green)" }} />
              </div>
              {p.geoCruces && p.geoCruces.length > 0 && <span style={{ fontSize: 11.5, color: "var(--red)" }}>⚠ ruta con zonas distantes: {p.geoCruces.join("; ")}</span>}
              {sv.some(avisoTv) && <span className="amg-aviso-tecnico" style={{ fontSize: 11.5, color: "var(--accent)", fontWeight: 700 }}>⚠ {TEXTO_BAJA_CONCRECION} ({pctTv(bajaDe(p.n).pct)})</span>}
            </summary>
            <div style={{ overflowX: "auto", padding: "0 6px 8px" }}>
              <table className="amg-table" style={{ fontSize: 12.5 }}>
                <thead><tr><th>#</th><th>Servicio</th><th>Cliente / dirección</th><th>Zona</th><th>ID zona</th><th>Productos</th><th>TIPOARMADO</th><th>Cliente prioritario</th><th>Min</th><th>Mover a<label className="amg-sel-tecnico" style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11.5, fontWeight: 400, marginTop: 3, cursor: "pointer" }}><input type="checkbox" disabled={!canEdit || !sv.length} checked={sv.length > 0 && sv.every((s) => sel.includes(s.id))} onChange={(e) => alternarSel(sv.map((s) => s.id), e.target.checked)} /> Elegir todos</label><div style={{ marginTop: 3 }}><MoveAll p={p} sv={sv} /></div></th><th>Apoyo<div style={{ marginTop: 3 }}><HelperAll p={p} sv={sv} /></div></th><th></th></tr></thead>
                <tbody>
                  {sv.map((s) => (
                    <tr key={s.id}>
                      <td className="amg-mono">{s.orden}</td>
                      <td className="amg-mono">{s.servicio}<div style={{ display: "flex", gap: 3, marginTop: 2 }}>
                        {s.prio ? <ui.Badge text="P1" color="red" /> : null}{tvDe(s) ? <span title={tvTexto(tvDe(s))}><ui.Badge text={tvDe(s).estado === "Aceptó" ? "TV" : tvDe(s).estado === "Indeciso" ? "TV ?" : "TV ✕"} color={tvDe(s).estado === "Aceptó" ? "green" : tvDe(s).estado === "Indeciso" ? "amber" : "gray"} /></span> : null}{s.needM ? <ui.Badge text="Maestro" color="blue" /> : null}{s.team ? <ui.Badge text="Equipo" color="amber" /> : null}{s.cruce ? <ui.Badge text="Cruce" color="red" /> : null}
                      </div></td>
                      <td>{s.cliente}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{s.direccion} · {s.ciudad}</div></td>
                      <td style={{ maxWidth: 150 }}>{s.zona || <span style={{ color: "var(--red)" }}>sin zona</span>}</td>
                      <td className="amg-mono">{s.idzona ?? "—"}</td>
                      <td style={{ minWidth: 200, maxWidth: 280, whiteSpace: "normal", wordBreak: "break-word" }}>
                        {s.rows.map((r) => r.producto).join(" · ")}
                        {tvDe(s) && <div style={{ fontSize: 11, color: "var(--accent)" }}>{tvTexto(tvDe(s))}{(s.rows.find((r) => r.tvMin) || {}).tvMin ? ` · +${s.rows.find((r) => r.tvMin).tvMin} min` : ""}</div>}
                        {avisoTv(s) && <div className="amg-aviso-servicio" style={{ fontSize: 11, color: "var(--red)", fontWeight: 700 }}>⚠ {TEXTO_BAJA_CONCRECION}</div>}
                      </td>
                      <td style={{ whiteSpace: "normal", maxWidth: 140 }}>{tipoArmadoDe(s)}</td>
                      <td style={{ whiteSpace: "normal", maxWidth: 140 }}>{clientePrioritarioDe(s)}</td>
                      <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{fmt(s.min)}</td>
                      <td><MoveSelCheck s={s} /></td>
                      <td>
                        <select className="amg-select" style={{ width: 190, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit} value={(s.helpers || [])[0] || ""}
                          title={s.need2 ? "Producto de 2 personas" : "Apoyo manual: puedes asignar cualquier técnico disponible"} onChange={(e) => setHelper(s.id, e.target.value)}>
                          <option value="">{s.helperAviso ? "⚠ Sin apoyo" : s.need2 ? "Sin apoyo" : "— Agregar apoyo"}</option>
                          <OpcionesTec s={s} excl={s.tech} />
                        </select>
                      </td>
                      <td><button className="amg-btn ghost" style={{ padding: 4 }} title={locks[s.servicio] ? "Fijado a este técnico (clic para soltar)" : "Fijar a este técnico"} onClick={() => toggleLock(s.id)}>{locks[s.servicio] ? <Lock size={13} color="var(--accent)" /> : <Unlock size={13} color="var(--text-faint)" />}</button></td>
                    </tr>
                  ))}
                  {p.help.map((h) => { const s = svcById(h.id); return s ? (
                    <tr key={"h" + h.id} style={{ background: "var(--panel-2)" }}><td>—</td><td className="amg-mono">{s.servicio}</td><td colSpan={6}>Apoya a <b>{s.tech}</b> · {s.cliente}</td><td className="amg-mono">{fmt(h.min)}</td><td colSpan={3}></td></tr>
                  ) : null; })}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
      {cards.length === 0 && <div className="amg-card" style={{ padding: 20, textAlign: "center", color: "var(--text-faint)" }}>Ningún técnico con ruta en este departamento.</div>}

      <details className="amg-card" style={{ padding: "10px 14px", marginTop: 14 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Resumen por técnico (servicios, movimientos y tiempo)</summary>
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Técnico</th><th>Depto.</th><th>Perfil</th><th>Tipo de contrato</th><th>Servicios</th><th>Productos</th><th>Movimientos (direcciones)</th><th>Minutos</th><th>Capacidad</th><th>Ocupación</th><th>Km ruta aprox.</th><th>Pico y placa</th></tr></thead>
            <tbody>{summary.sort((a, b) => a.dep.localeCompare(b.dep) || b.minutos - a.minutos).map((r) => (
              <tr key={r.n}><td>{r.n}</td><td>{r.dep}</td><td>{r.perf}</td><td>{r.contrato || "-"}</td><td className="amg-mono">{r.servicios}</td><td className="amg-mono">{r.productos}</td><td className="amg-mono">{r.movimientos}</td><td className="amg-mono">{fmt(r.minutos)}</td><td className="amg-mono">{fmt(r.capacidad)}</td><td className="amg-mono">{pct(r.minutos, r.capacidad)}%</td><td className="amg-mono">{r.km}</td><td>{pypCorto(techs.find((t) => t.n === r.n) || {}) || "—"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </details>

      {sel.some((id) => svcById(id)) && (() => {
        const seleccion = sel.map(svcById).filter(Boolean), regSel = [...new Set(seleccion.map((s) => s.region))];
        const variasRegiones = regSel.length > 1;
        return (
          <div className="amg-barra-seleccion" style={{ position: "sticky", bottom: 0, zIndex: 20, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", padding: "10px 14px", marginTop: 12, background: "var(--panel)", border: "1px solid var(--accent)", borderRadius: 8, boxShadow: "0 -4px 14px rgba(0,0,0,0.12)" }}>
            <b>{seleccion.length} servicio{seleccion.length === 1 ? "" : "s"} seleccionado{seleccion.length === 1 ? "" : "s"}</b>
            <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{fmt(seleccion.reduce((a, s) => a + s.min, 0))} min</span>
            <select className="amg-select amg-mover-seleccion" style={{ width: 260 }} disabled={!canEdit} value="" onChange={(e) => moverSeleccion(e.target.value)}>
              <option value="">Mover seleccionados a…</option>
              {seleccion.some((s) => s.tech) && <option value="__none">— Dejar sin asignar</option>}
              {variasRegiones
                ? techs.filter((t) => elegible(t) && regSel.includes(t.reg)).map((t) => ({ t, libre: libreDe(t) })).sort((a, b) => (a.t.reg - b.t.reg) || (b.t.activo ? 1 : 0) - (a.t.activo ? 1 : 0) || b.libre - a.libre).map((o) => <option key={o.t.n} value={o.t.n}>{`R${o.t.reg} · ${etiquetaTec(o)}`}</option>)
                : <OpcionesTec s={seleccion[0]} />}
            </select>
            {variasRegiones && <span style={{ fontSize: 11.5, color: "var(--text-dim)" }}>Hay servicios de varias regiones: solo se mueven a un técnico de su misma región.</span>}
            <button className="amg-btn" onClick={() => setSel([])}>Quitar selección</button>
          </div>
        );
      })()}

      {confirm && (
        <ui.ConfirmModal title="Enviar la asignación a Carga" confirmLabel="Confirmar y enviar" onConfirm={confirmar} onClose={() => setConfirm(false)}
          message={`Se asignarán ${asg.length} servicios a ${new Set(asg.map((s) => s.tech)).size} técnicos para el ${ui.fmtDate(fecha)}. Quedarán en Carga como "En gestión", con su técnico, apoyo y orden de ruta. ${(() => {
            const por = P.unassigned.filter((s) => s.motivoDev === D.SIN_ASIGNAR).length, dev = P.unassigned.filter((s) => s.motivoDev && s.motivoDev !== D.SIN_ASIGNAR).length, sinMotivo = P.unassigned.length - por - dev;
            return [dev ? `${dev} van a Carga como devueltos, con el motivo elegido.` : "", sinMotivo ? `${sinMotivo} van a Carga sin técnico y sin motivo, para asignarlos allá.` : "", por ? `${por} quedan en Carga → Por asignar (no se devuelven); si no se asignan en el día, entran a la siguiente asignación.` : ""].filter(Boolean).join(" ");
          })()}`} />
      )}
    </div>
  );
}

/* --------------------------------- Criterios --------------------------------- */

function StepCriterios({ session, ui, isAdmin, rules, setRules, addAudit, db, persist }) {
  const [f, setF] = useState(rules);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const set = (k, v) => setF({ ...f, [k]: v });
  const num = (k, scale = 1) => (e) => set(k, e.target.value === "" ? "" : Number(e.target.value) / scale);
  const save = async () => {
    setError(""); setMsg("");
    try {
      const clean = { ...f, v: undefined };
      await D.saveRules(clean, session.id);
      setRules(clean);
      persist(addAudit(db, { userId: session.id, action: "Cambio de criterios de asignación", record: "rules", oldValue: "-", newValue: "Actualizados" }));
      setMsg("Criterios guardados para todo el equipo.");
    } catch (e) { setError(`${e.message}. ¿Corriste el SQL de la Fase 2 en Supabase?`); }
  };
  const Field = ({ label, children, hint }) => <div><label className="amg-label">{label}</label>{children}{hint && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>{hint}</div>}</div>;
  const Check2 = ({ k, label }) => <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}><input type="checkbox" disabled={!isAdmin} checked={f[k] !== false && !!f[k]} onChange={(e) => set(k, e.target.checked)} style={{ marginTop: 3 }} /> {label}</label>;
  return (
    <div style={{ maxWidth: 820 }}>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {!isAdmin && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>Solo el administrador puede cambiar los criterios. Estos son los que se están usando.</div>}
      <div className="amg-card" style={{ padding: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Forma de repartir"><select className="amg-select" disabled={!isAdmin} value={f.modo} onChange={(e) => set("modo", e.target.value)}><option value="orden">Por orden de técnico (Orden 1 se llena primero)</option><option value="balance">Balancear entre técnicos disponibles</option></select></Field>
        <Field label="Máximo de servicios por técnico"><input type="number" min="1" max="30" className="amg-input" disabled={!isAdmin} value={f.maxServicios} onChange={num("maxServicios")} /></Field>
        <Field label="Holgura sobre la capacidad (%)" hint="Tope que nunca se pasa en la asignación automática."><input type="number" min="0" max="30" className="amg-input" disabled={!isAdmin} value={Math.round((f.tolerancia || 0) * 100)} onChange={num("tolerancia", 100)} /></Field>
        <Field label="Municipios lejanos a partir de (km)" hint="Más lejos de esto solo va con técnico en moto."><input type="number" min="0" step="5" className="amg-input" disabled={!isAdmin} value={f.kmLejano} onChange={num("kmLejano")} /></Field>
        <Field label="Salto máximo de IDZona en ciudad" hint="1 = solo sectores consecutivos; 2 = puede saltar un sector."><input type="number" min="1" max="10" className="amg-input" disabled={!isAdmin} value={f.saltoIdZona} onChange={num("saltoIdZona")} /></Field>
        <Field label="Diámetro máximo de una ruta en ciudad (km)" hint="Evita mezclar norte y sur."><input type="number" min="2" max="20" step="0.5" className="amg-input" disabled={!isAdmin} value={f.spanUrbano} onChange={num("spanUrbano")} /></Field>
        <div style={{ gridColumn: "1 / -1" }}><Field label="IDZona vecinos adicionales" hint="Formato región:IDZona-IDZona, separados por coma. Ej. 1:76-40, 1:76-41"><input className="amg-input" disabled={!isAdmin} value={f.vecinos ?? ""} onChange={(e) => set("vecinos", e.target.value)} /></Field></div>
        <div style={{ gridColumn: "1 / -1", display: "grid", gap: 10 }}>
          <Check2 k="agruparZonas" label="Agrupar por IDZona y corredores de municipios (todos los departamentos menos Bogotá–Cundinamarca)" />
          <Check2 k="mismoMunicipio" label="Si se apaga la agrupación por IDZona: una ruta no mezcla municipios" />
          <Check2 k="usarVivienda" label="Cercanía a la vivienda: cada técnico arranca su ruta por los servicios más cercanos a su zona de vivienda (se define en Personal)" />
          <Check2 k="geoCUN" label="Bogotá y Cundinamarca: agrupar por corredores y continuidad geográfica antes de asignar" />
          <Check2 k="picoPlaca" label="Aplicar pico y placa a las motos (Medellín, Cartagena, Bucaramanga)" />
          <Check2 k="asistenteTiempoCompleto" label="Productos de 2 personas: el apoyo ocupa el tiempo completo (apagado = el tiempo se divide entre titular y apoyo)" />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="amg-btn primary" disabled={!isAdmin} onClick={save}><Save size={14} /> Guardar criterios</button>
        <button className="amg-btn" disabled={!isAdmin} onClick={() => setF({ ...D.DEFAULT_RULES })}>Restablecer valores por defecto</button>
      </div>
      <div style={{ marginTop: 14, fontSize: 12, color: "var(--text-faint)", lineHeight: 1.6 }}>
        Siempre se cumplen: nadie pasa su capacidad más la holgura ni el máximo de servicios · un servicio va completo a un solo técnico (o a un equipo si no cabe en ninguno) · solo técnicos de la misma región · Prioridad 1 antes que Normal ·
        complejidad Alta o empotrables solo a un técnico Senior (Maestro) · apoyo para productos de 2 personas.
      </div>
    </div>
  );
}
