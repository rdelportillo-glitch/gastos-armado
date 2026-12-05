// Carga → Por asignar: servicios que en el paso 3 de Asignación quedaron como "SIN ASIGNAR". No son devueltos: siguen Pendientes.
// Aquí se asignan durante el día; lo que no se asigne entra solo a la siguiente asignación. También se pueden reprogramar a otra fecha (lib/asignacion/reprogramar.js).
import { useState, useEffect, useMemo } from "react";
import { Check, AlertTriangle, Download, Search, Phone, CalendarClock } from "lucide-react";
import * as D from "./lib/asignacion/data";
import { reprogramar } from "./lib/asignacion/reprogramar";
import { hoyLocal, sumarDias } from "./lib/finalizarDia";
import { numerosDeTelefono, urlLlamada } from "./lib/whatsapp";

// Teléfonos del cliente de un grupo (de todos sus productos, sin repetir). Si el texto no trae un número reconocible, se muestra tal como viene.
function telefonosDelGrupo(g) {
  const texto = g.registros.map((s) => (s.asig && s.asig.telefono) || "").filter(Boolean).join(" / ");
  const numeros = numerosDeTelefono(texto);
  return { numeros, otro: numeros.length ? "" : ((g.registros.find((s) => s.asig && s.asig.telefono) || {}).asig || {}).telefono || "" };
}

// Servicios "por asignar" agrupados (un servicio puede traer varios productos).
export function gruposPorAsignar(services) {
  const m = new Map();
  (services || []).filter(D.esPorAsignar).forEach((s) => {
    const k = `${s.date}|${s.servicioExterno}`;
    const g = m.get(k) || { clave: k, servicio: s.servicioExterno, fecha: s.date, cliente: s.clienteNombre || "", direccion: s.direccion || "", ciudad: s.ciudadExterna || "", depto: s.departamentoExterno || (s.asig && s.asig.depto) || "", registros: [], productos: [], min: 0 };
    g.registros.push(s); g.productos.push(s.productoExternoNombre || "-"); g.min += s.tiempoMin || 0;
    m.set(k, g);
  });
  return [...m.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.depto.localeCompare(b.depto, "es") || a.ciudad.localeCompare(b.ciudad, "es") || String(a.servicio).localeCompare(String(b.servicio)));
}

export default function PorAsignar({ db, persist, addAudit, session, ui }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const [masters, setMasters] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [repro, setRepro] = useState(null); // { g, dia (con el que queda en Carga), fecha (nueva) }
  useEffect(() => { D.loadMasters().then(setMasters).catch((e) => setError(`No se pudieron cargar los maestros: ${e.message}`)); }, []);

  const techs = useMemo(() => (masters ? D.engineTechs(db.technicians, {}, masters.abbreviations, masters).sort((a, b) => a.n.localeCompare(b.n, "es")) : []), [db.technicians, masters]);
  const nombreRegion = useMemo(() => {
    const m = {};
    ((masters && masters.abbreviations) || []).filter((a) => a.level === "MUNICIPIO").forEach((a) => { m[a.region_id] = a.name; });
    return m;
  }, [masters]);

  const grupos = useMemo(() => gruposPorAsignar(db.services), [db.services]);
  const regionDe = (g) => D.regionAtencion({ ...(g.registros[0].asig || {}), ciudad: g.registros[0].asig.ciudad || g.ciudad }, masters);
  const plano = (v) => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  const filtrados = grupos.filter((g) => !q.trim() || plano([g.servicio, g.cliente, g.ciudad, g.depto, ...g.productos].join(" ")).includes(plano(q.trim())));
  const hoy = ui.todayISO();

  const asignar = async (g, tecnicoId) => {
    const t = (db.technicians || []).find((x) => x.id === tecnicoId);
    if (!t) return;
    // La fecha es la que se estaba asignando; si ya pasó, hoy.
    const fecha = g.fecha >= hoy ? g.fecha : hoy;
    if (!window.confirm(`¿Asignar el servicio ${g.servicio} a ${t.name} para el ${ui.fmtDate(fecha)}?`)) return;
    setOcupado(true); setError(""); setMsg("");
    const ids = new Set(g.registros.map((s) => s.id));
    const ruta = 1 + (db.services || []).reduce((m, s) => (s.technicianId === t.id && s.date === fecha && s.estadoGestion === "En gestión" ? Math.max(m, s.rutaOrden || 0) : m), 0);
    const region = regionDe(g);
    const services = db.services.map((s) => {
      if (!ids.has(s.id)) return s;
      const { porAsignar, devueltoFecha, ...asig } = s.asig || {};
      // tecnicoOriginal null: Asignación no le puso técnico; así sale en el documento de Cambio de técnico.
      return { ...s, technicianId: t.id, tecnico2Nombre: t.name, tecnico3Nombre: "", rutaOrden: ruta, estadoGestion: "En gestión", date: fecha, fechaProg: fecha, asig: { ...asig, ...(region !== null && region !== undefined ? { region } : {}), tecnicoOriginal: null } };
    });
    const ok = await persist(addAudit({ ...db, services }, { userId: session.id, action: "Asignación desde Por asignar (Carga)", record: String(g.servicio), oldValue: `Por asignar del ${g.fecha}`, newValue: `Técnico ${t.name} para el ${fecha} (${ids.size} registros)` }));
    if (ok === false) setError("No se pudo guardar. Vuelve a intentarlo.");
    else setMsg(`Servicio ${g.servicio} asignado a ${t.name} para el ${ui.fmtDate(fecha)}. Ya está en Auditoría / Edición.`);
    setOcupado(false);
  };

  // Reprogramar: queda en Carga (de hoy, o de la fecha que se estaba asignando) como SIN ASIGNAR y el registro pasa a Asignación en la fecha nueva.
  const abrirRepro = (g) => {
    const dia = g.fecha >= hoyLocal() ? g.fecha : hoyLocal();
    let fecha = sumarDias(dia, 1);
    if (new Date(`${fecha}T12:00:00`).getDay() === 0) fecha = sumarDias(fecha, 1);
    setError(""); setMsg(""); setRepro({ g, dia, fecha });
  };
  const confirmarRepro = async () => {
    const { g, dia, fecha } = repro;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha <= dia) { setError(`Elige una fecha posterior al ${ui.fmtDate(dia)}.`); return; }
    // Se leen de nuevo: otra persona pudo asignarlo mientras la ventana estaba abierta.
    const ids = new Set(g.registros.map((s) => s.id));
    const vigentes = (db.services || []).filter((s) => ids.has(s.id) && D.esPorAsignar(s));
    if (!vigentes.length) { setRepro(null); setError(`El servicio ${g.servicio} ya no está por asignar.`); return; }
    setOcupado(true); setError("");
    const { fotos, movidos } = reprogramar({ registros: vigentes, dia, nuevaFecha: fecha, userId: session.id, nuevoId: () => crypto.randomUUID() });
    const services = [...fotos, ...db.services.map((s) => movidos.get(s.id) || s)];
    const ok = await persist(addAudit({ ...db, services }, { userId: session.id, action: "Reprogramación desde Por asignar (Carga)", record: String(g.servicio), oldValue: `Por asignar del ${g.fecha}`, newValue: `En Carga del ${dia} como SIN ASIGNAR y pendiente en Asignación para el ${fecha} (${vigentes.length} registros)` }));
    if (ok === false) setError("No se pudo guardar. Vuelve a intentarlo.");
    else { setRepro(null); setMsg(`Servicio ${g.servicio} reprogramado: quedó en Carga del ${ui.fmtDate(dia)} como SIN ASIGNAR y pendiente en Asignación para el ${ui.fmtDate(fecha)}.`); }
    setOcupado(false);
  };

  const exportar = () => ui.downloadCSV(`por_asignar_${hoy}.csv`, ["Quedó por asignar", "Servicio", "Cliente", "Teléfonos", "Dirección", "Ciudad", "Departamento", "Región que atiende", "Productos", "Minutos"],
    filtrados.map((g) => { const r = regionDe(g); const t = telefonosDelGrupo(g); return [ui.fmtDate(g.fecha), g.servicio, g.cliente, t.numeros.join(" - ") || t.otro, g.direccion, g.ciudad, g.depto, r === null || r === undefined ? "" : `R${r} ${nombreRegion[r] || ""}`, g.productos.join(" | "), g.min]; }));

  return (
    <div className="amg-por-asignar">
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>
          Servicios que quedaron como <b>SIN ASIGNAR</b> en Asignación o que se enviaron desde Auditoría / Edición. No son devueltos. Si no se asignan aquí durante el día, entran solos a la siguiente asignación. Con <b>Reprogramar</b> queda en Carga como SIN ASIGNAR y vuelve a Asignación en la fecha que elijas.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Search size={14} /><input className="amg-input" style={{ width: 260 }} placeholder="Servicio, cliente, ciudad o producto" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <span style={{ fontSize: 13 }}><b>{filtrados.length}</b> servicio(s) · {filtrados.reduce((a, g) => a + g.min, 0)} min</span>
          <button className="amg-btn" style={{ marginLeft: "auto" }} disabled={!filtrados.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Quedó</th><th>Servicio</th><th>Cliente / dirección</th><th>Teléfonos</th><th>Ciudad</th><th>Región que atiende</th><th>Productos</th><th>Min</th><th>Asignar a</th><th /></tr></thead>
            <tbody>
              {filtrados.map((g) => {
                const region = regionDe(g);
                const delaRegion = techs.filter((t) => t.reg === region);
                const opciones = delaRegion.length ? delaRegion : techs;
                const tel = telefonosDelGrupo(g);
                return (
                  <tr key={g.clave}>
                    <td className="amg-mono">{ui.fmtDate(g.fecha)}{g.fecha < hoy && <div style={{ marginTop: 2 }}><ui.Badge text="De un día anterior" color="amber" /></div>}</td>
                    <td className="amg-mono">{g.servicio}</td>
                    <td>{g.cliente}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.direccion}</div></td>
                    <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>
                      {tel.numeros.map((n) => <div key={n}><a href={urlLlamada(n)} title="Llamar" style={{ color: "var(--accent)", display: "inline-flex", gap: 3, alignItems: "center" }}><Phone size={11} /> {n}</a></div>)}
                      {!tel.numeros.length && (tel.otro || "-")}
                    </td>
                    <td>{g.ciudad}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{g.depto}</div></td>
                    <td>{region === null || region === undefined ? "—" : `R${region} · ${nombreRegion[region] || ""}`}</td>
                    <td style={{ minWidth: 200, maxWidth: 300, whiteSpace: "normal" }}>{g.productos.join(" · ")}</td>
                    <td className="amg-mono">{g.min}</td>
                    <td>
                      <select className="amg-select amg-por-asignar-tec" style={{ width: 220, padding: "3px 4px", fontSize: 12 }} disabled={!canEdit || ocupado || !masters} value="" onChange={(e) => e.target.value && asignar(g, e.target.value)}>
                        <option value="">Asignar a…</option>
                        {opciones.map((t) => <option key={t.id} value={t.id}>{t.n}</option>)}
                      </select>
                      {masters && !delaRegion.length && <div style={{ fontSize: 11, color: "var(--red)" }}>No hay técnicos de esa región: se muestran todos.</div>}
                    </td>
                    <td><button className="amg-btn amg-por-asignar-repro" style={{ padding: "3px 8px", fontSize: 11.5, whiteSpace: "nowrap" }} disabled={!canEdit || ocupado} title="Pasarlo a otra fecha" onClick={() => abrirRepro(g)}><CalendarClock size={12} /> Reprogramar</button></td>
                  </tr>
                );
              })}
              {filtrados.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay servicios por asignar.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {repro && (
        <ui.Modal title={`Reprogramar el servicio ${repro.g.servicio}`} width={520} onClose={ocupado ? () => {} : () => setRepro(null)}
          footer={<><button className="amg-btn" disabled={ocupado} onClick={() => setRepro(null)}>Cancelar</button><button className="amg-btn primary amg-repro-confirmar" disabled={ocupado || !repro.fecha || repro.fecha <= repro.dia} onClick={confirmarRepro}><Check size={14} /> {ocupado ? "Reprogramando..." : "Reprogramar"}</button></>}>
          <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>
            <div style={{ marginBottom: 10 }}><b>{repro.g.cliente || "-"}</b> · {repro.g.ciudad} · {repro.g.registros.length} producto(s): {repro.g.productos.join(" · ")}</div>
            <label className="amg-label">Nueva fecha</label>
            <input type="date" className="amg-input amg-repro-fecha" style={{ width: 170 }} min={sumarDias(repro.dia, 1)} value={repro.fecha} onChange={(e) => setRepro({ ...repro, fecha: e.target.value })} />
            <div className="amg-card" style={{ padding: 12, marginTop: 12 }}>
              <div>En <b>Carga del {ui.fmtDate(repro.dia)}</b> queda como <b>SIN ASIGNAR</b> (No realizado). Al finalizar el día pasa al histórico y no vuelve a Pendientes.</div>
              <div>En <b>Asignación</b> queda Pendiente{repro.fecha > repro.dia ? <> para el <b>{ui.fmtDate(repro.fecha)}</b></> : null}; no aparece antes de esa fecha.</div>
            </div>
            {repro.fecha && repro.fecha <= repro.dia && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> Elige una fecha posterior al {ui.fmtDate(repro.dia)}.</div>}
            {error && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {error}</div>}
          </div>
        </ui.Modal>
      )}
    </div>
  );
}
