import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Check, AlertTriangle, Phone, PhoneCall, RotateCcw } from "lucide-react";
import * as T from "./lib/tv/tvData";
import * as A from "./lib/auditoriaCancelacion";
import { soloBiver } from "./lib/cierreExtreme";
import { urlLlamada } from "./lib/whatsapp";
import { PROCESOS, TURNOS, INICIO_COLA, colaTv, colaCancela, colaAuditoria, ordenarCola } from "./lib/colaTelefonica";
import { LlamadaModal, AuditoriaTvModal } from "./InstalacionTV";
import { AuditarModal } from "./AuditoriasCancelacion";

/* ============================================================================
   GESTIÓN TELEFÓNICA: una sola cola de llamadas (Instalación de TV, cliente cancela y auditorías de TV). Cada llamada abre la misma ventana, con su
   guion, que tiene en su módulo, y se guarda allá: lo que se resuelve aquí sale de la cola y queda en los módulos de siempre.
============================================================================ */

const COLOR_ESTADO = { "Por llamar": "gray", Rellamar: "amber", "Rellamar ya": "red", "Rellamar más tarde": "blue" };
const restarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fechaHora = (v) => (v && String(v).length > 10 ? new Date(v).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "numeric", minute: "2-digit", hour12: true }) : "");

export default function GestionTelefonica({ db, session, persist, addAudit, ui, onAuditoriaGuardada }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const hoy = ui.todayISO();
  // Desde cuándo entra a la cola (como máximo 90 días atrás, lo que se lee de Instalación de TV).
  const [desde, setDesde] = useState(() => { const tope = restarDias(hoy, 90); return INICIO_COLA > tope ? INICIO_COLA : tope; });
  const [tv, setTv] = useState({ cfg: null, offers: [], error: "" });
  const [cancel, setCancel] = useState({ filas: [], auditorias: [], clientes: new Map(), error: "" });
  const [aud, setAud] = useState({ mapa: new Map(), tecHist: {}, error: "" });
  const [cargando, setCargando] = useState(true);
  const [ahora, setAhora] = useState(() => Date.now());
  const [proceso, setProceso] = useState("");
  const [depto, setDepto] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);
  const [msg, setMsg] = useState("");
  const vuelta = useRef(0); // para ignorar la respuesta de una lectura anterior que llegue tarde
  const datos = useRef(db);
  datos.current = db;

  // Cada proceso se lee por separado: si uno falla, los otros siguen en la cola.
  const leer = useCallback(async () => {
    const turno = ++vuelta.current;
    const vigente = () => turno === vuelta.current;
    const deTv = (async () => {
      try {
        const cfg = await T.loadTvConfig();
        const offers = await T.loadOffers({ since: new Date(Date.now() - 90 * 864e5).toISOString() });
        if (vigente()) setTv({ cfg, offers, error: "" });
        const noHechas = offers.filter((o) => o.ejecucion === "No realizada");
        try {
          const mapa = await T.cargarAuditoriasTv(noHechas.map((o) => o.id));
          const enCarga = new Set((datos.current.services || []).filter((s) => s.technicianId).map((s) => String(s.servicioExterno)));
          const tecHist = await T.tecnicosDeHistorico(noHechas.filter((o) => !o.tecnico_id && !o.sin_tecnico && !enCarga.has(String(o.servicio))).map((o) => o.servicio)).catch(() => ({}));
          if (vigente()) setAud({ mapa, tecHist, error: "" });
        } catch (e) { if (vigente()) setAud({ mapa: new Map(), tecHist: {}, error: e.message }); }
      } catch (e) { if (vigente()) setTv((x) => ({ ...x, error: e.message })); }
    })();
    const deCancel = (async () => {
      try {
        const seAudita = A.causalesAuditables(datos.current.causales).includes(A.CAUSAL_CANCELA); // se puede desmarcar en Maestros → Causales
        const [filas, auditorias] = await Promise.all([seAudita ? A.cargarCancelados({ from: desde, to: hoy }) : Promise.resolve([]), A.cargarAuditorias({ from: desde })]);
        const servicios = [...new Set(filas.map((f) => String(f.servicio)))];
        const clientes = servicios.length ? await A.datosDeClientes(servicios, datos.current.services) : new Map();
        if (vigente()) setCancel({ filas, auditorias, clientes, error: "" });
      } catch (e) { if (vigente()) setCancel({ filas: [], auditorias: [], clientes: new Map(), error: e.message }); }
    })();
    await Promise.all([deTv, deCancel]);
    if (vigente()) { setAhora(Date.now()); setCargando(false); }
  }, [desde, hoy]);

  useEffect(() => { setCargando(true); leer(); }, [leer]);
  // La cola se actualiza sola (lo que atiende otra persona desaparece), pero no mientras hay una llamada abierta.
  useEffect(() => { if (sel) return undefined; const t = setInterval(leer, 60000); return () => clearInterval(t); }, [leer, sel]);

  const usuarios = useMemo(() => Object.fromEntries((db.users || []).map((u) => [u.id, u.name])), [db.users]);
  const offerBy = useMemo(() => new Map(tv.offers.map((o) => [String(o.servicio), o])), [tv.offers]);
  const queueTv = useMemo(() => (tv.cfg ? T.buildQueue(db.services, tv.cfg, new Set(tv.offers.map((o) => String(o.servicio)))) : []), [db.services, tv.cfg, tv.offers]);
  const cancelados = useMemo(() => A.completarCancelados(A.agruparCancelados(soloBiver(cancel.filas, db.technicians).filas), cancel.clientes, cancel.auditorias), [cancel, db.technicians]);
  // Técnico de una instalación: el registrado en la oferta; si no, el del servicio en Carga o el del histórico. "Sin técnico" no se le atribuye a nadie.
  const tecnicoDe = useMemo(() => {
    const deServicio = {};
    (db.services || []).forEach((s) => { if (s.technicianId && s.servicioExterno) deServicio[String(s.servicioExterno)] = s.technicianId; });
    const nombre = Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name]));
    return (o) => { const id = o.sin_tecnico ? null : o.tecnico_id || deServicio[String(o.servicio)] || aud.tecHist[String(o.servicio)] || null; return { id, name: (id && nombre[id]) || "" }; };
  }, [db.services, db.technicians, aud.tecHist]);

  const cola = useMemo(() => ordenarCola([
    ...colaTv({ queue: queueTv, offerBy, hoy, ahora, desde }),
    ...colaCancela(cancelados),
    ...(aud.error ? [] : colaAuditoria({ ofertas: tv.offers, auditorias: aud.mapa, tecnicoDe, desde })),
  ]), [queueTv, offerBy, hoy, ahora, cancelados, tv.offers, aud, tecnicoDe, desde]);

  const deptos = useMemo(() => [...new Set(cola.map((x) => x.departamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [cola]);
  const sinProceso = cola.filter((x) => (!depto || x.departamento === depto) && (!q.trim() || `${x.servicio} ${x.cliente} ${x.telefonos.join(" ")} ${x.ciudad} ${x.tecnico}`.toLowerCase().includes(q.trim().toLowerCase())));
  const lista = sinProceso.filter((x) => !proceso || x.proceso === proceso);
  const n = (p) => sinProceso.filter((x) => x.proceso === p).length;
  const siguiente = lista.find((x) => x.turno !== TURNOS.PROGRAMADA);
  const abrir = (x) => { setMsg(""); setSel(x); };
  const guardado = async (texto) => { setSel(null); setMsg(texto); await leer(); };

  const errores = [
    tv.error && `No se pudo leer Instalación de TV: ${tv.error}`,
    cancel.error && `No se pudieron leer los cancelados por cliente: ${cancel.error}`,
    aud.error && `No se pudieron leer las auditorías de TV: ${aud.error}`,
  ].filter(Boolean);

  return (
    <div className="amg-gestion-tel">
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        Una sola cola de llamadas. Primero <b>Instalación de TV</b>, después <b>Auditoría de TV</b> y por último <b>Cliente cancela</b>. En cada proceso van primero las <b>por llamar</b> (de la fecha más próxima en adelante) y luego las <b>rellamadas</b>.
        Al guardar la llamada sale de la cola y queda registrada en su módulo.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="En cola" value={sinProceso.length} sub={`${sinProceso.filter((x) => x.turno === TURNOS.VENCIDA).length} rellamadas vencidas`} accent />
        {Object.entries(PROCESOS).map(([k, p]) => <ui.StatCard key={k} label={p.nombre} value={n(k)} sub={`${sinProceso.filter((x) => x.proceso === k && x.estado === "Por llamar").length} sin llamar`} />)}
      </div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        {canEdit && <button className="amg-btn primary amg-atender" disabled={!siguiente} onClick={() => abrir(siguiente)}><PhoneCall size={14} /> Atender siguiente</button>}
        <select className="amg-select amg-f-proceso" style={{ width: 200 }} value={proceso} onChange={(e) => setProceso(e.target.value)}>
          <option value="">Todos los procesos</option>{Object.entries(PROCESOS).map(([k, p]) => <option key={k} value={k}>{p.nombre}</option>)}
        </select>
        <select className="amg-select" style={{ width: 200 }} value={depto} onChange={(e) => setDepto(e.target.value)}>
          <option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d}>{d}</option>)}
        </select>
        <input className="amg-input" style={{ width: 230 }} placeholder="Buscar servicio, cliente, teléfono..." value={q} onChange={(e) => setQ(e.target.value)} />
        <label style={{ fontSize: 12.5 }} title="Fecha del armado (TV), del servicio (auditorías) o del cierre en Extreme (cancelaciones) desde la que se muestran">Desde{" "}
          <input type="date" className="amg-input amg-f-desde" style={{ width: 150, display: "inline-block" }} value={desde} onChange={(e) => { if (e.target.value) setDesde(e.target.value); }} />
        </label>
        <button className="amg-btn" onClick={leer}><RotateCcw size={14} /> Actualizar</button>
      </div>
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {errores.map((e) => <div key={e} className="amg-alert danger"><AlertTriangle size={14} /> {e}</div>)}
      {cargando && <div style={{ color: "var(--text-faint)", marginBottom: 8 }}>Cargando...</div>}

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table amg-cola" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Turno</th><th>Proceso</th><th>Fecha</th><th>Servicio</th><th>Cliente y teléfonos</th><th>Ciudad</th><th>Detalle</th><th>Técnico</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {lista.slice(0, 300).map((x, i) => (
              <tr key={x.id} data-proceso={x.proceso}>
                <td className="amg-mono">{i + 1}</td>
                <td><ui.Badge text={PROCESOS[x.proceso].nombre} color={PROCESOS[x.proceso].color} /></td>
                <td style={{ whiteSpace: "nowrap" }}><span className="amg-mono">{x.fecha ? ui.fmtDate(x.fecha) : "-"}</span>
                  <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{{ tv: "Armado", cancela: "Cierre en Extreme", auditoria: "Servicio" }[x.proceso]}</div>
                </td>
                <td className="amg-mono">{x.servicio}</td>
                <td>{x.cliente || <span style={{ color: "var(--text-faint)" }}>sin dato</span>}
                  <div className="amg-mono" style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 11.5 }}>
                    {x.telefonos.length ? x.telefonos.map((t) => <a key={t} href={urlLlamada(t)} style={{ color: "var(--accent)", display: "inline-flex", gap: 3, alignItems: "center" }}><Phone size={11} /> {t}</a>) : <span style={{ color: "var(--text-faint)" }}>sin teléfono</span>}
                  </div>
                </td>
                <td>{x.ciudad}{x.departamento && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{x.departamento}</div>}</td>
                <td style={{ maxWidth: 280, whiteSpace: "normal" }}>{x.detalle || "-"}</td>
                <td>{x.tecnico || <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td>
                  <ui.Badge text={x.estado} color={COLOR_ESTADO[x.estado]} />
                  {x.nota && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{x.nota}</div>}
                  {x.proxima && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{fechaHora(x.proxima)}</div>}
                  {x.intentos > 0 && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{x.intentos} intento(s)</div>}
                </td>
                <td>{canEdit && <button className="amg-btn primary" style={{ padding: "3px 10px", fontSize: 12, whiteSpace: "nowrap" }} onClick={() => abrir(x)}><Phone size={12} /> Llamar</button>}</td>
              </tr>
            ))}
            {!cargando && lista.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>No hay llamadas pendientes{proceso || depto || q ? " con estos filtros" : ""}.</td></tr>}
          </tbody>
        </table>
        {lista.length > 300 && <div style={{ padding: 8, fontSize: 12, color: "var(--text-faint)" }}>Se muestran las primeras 300 de {lista.length}.</div>}
      </div>

      {sel && sel.proceso === "tv" && <LlamadaModal cand={sel.cand} offer={sel.oferta} cfg={tv.cfg} session={session} canEdit={canEdit} ui={ui} usuarios={usuarios} db={db} persist={persist} addAudit={addAudit} onClose={() => setSel(null)} onSaved={guardado} />}
      {sel && sel.proceso === "cancela" && <AuditarModal g={sel.grupo} agente={session.name} ui={ui} onClose={() => setSel(null)} onSaved={async (texto) => { await guardado(texto); if (onAuditoriaGuardada) onAuditoriaGuardada(); }} />}
      {sel && sel.proceso === "auditoria" && <AuditoriaTvModal cfg={tv.cfg} session={session} offer={sel.oferta} auditoria={sel.auditoria} tecnico={sel.tec.name} tecnicoId={sel.tec.id} canEdit={canEdit} ui={ui} onClose={() => setSel(null)} onSaved={() => guardado(`Auditoría guardada: servicio ${sel.servicio}.`)} />}
    </div>
  );
}
