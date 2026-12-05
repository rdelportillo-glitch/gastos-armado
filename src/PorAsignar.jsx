// Carga → Por asignar: servicios que en el paso 3 de Asignación quedaron como "SIN ASIGNAR". No son devueltos: siguen Pendientes.
// Aquí se asignan durante el día; lo que no se asigne entra solo a la siguiente asignación.
import { useState, useEffect, useMemo } from "react";
import { Check, AlertTriangle, Download, Search, Phone } from "lucide-react";
import * as D from "./lib/asignacion/data";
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

  const exportar = () => ui.downloadCSV(`por_asignar_${hoy}.csv`, ["Quedó por asignar", "Servicio", "Cliente", "Teléfonos", "Dirección", "Ciudad", "Departamento", "Región que atiende", "Productos", "Minutos"],
    filtrados.map((g) => { const r = regionDe(g); const t = telefonosDelGrupo(g); return [ui.fmtDate(g.fecha), g.servicio, g.cliente, t.numeros.join(" - ") || t.otro, g.direccion, g.ciudad, g.depto, r === null || r === undefined ? "" : `R${r} ${nombreRegion[r] || ""}`, g.productos.join(" | "), g.min]; }));

  return (
    <div className="amg-por-asignar">
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>
          Servicios que quedaron como <b>SIN ASIGNAR</b> en Asignación o que se enviaron desde Auditoría / Edición. No son devueltos. Si no se asignan aquí durante el día, entran solos a la siguiente asignación.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Search size={14} /><input className="amg-input" style={{ width: 260 }} placeholder="Servicio, cliente, ciudad o producto" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <span style={{ fontSize: 13 }}><b>{filtrados.length}</b> servicio(s) · {filtrados.reduce((a, g) => a + g.min, 0)} min</span>
          <button className="amg-btn" style={{ marginLeft: "auto" }} disabled={!filtrados.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="amg-table" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Quedó</th><th>Servicio</th><th>Cliente / dirección</th><th>Teléfonos</th><th>Ciudad</th><th>Región que atiende</th><th>Productos</th><th>Min</th><th>Asignar a</th></tr></thead>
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
                  </tr>
                );
              })}
              {filtrados.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay servicios por asignar.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
