import { useState, useMemo, useEffect } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { Download, AlertTriangle } from "lucide-react";
import * as A from "./lib/cargueAppBiver";
import { downloadBlob } from "./lib/asignacion/outputs";
import { useZonaCoord } from "./lib/useCoordinadores";
import { loadOffersByServicio } from "./lib/tv/tvData";

/* ============================================================================
   CARGUE A APP DE BIVER (Reportes)
   Archivo de servicios del día para subir a la APP Biver, con el formato de la aplicación (template_servicios). Salen los servicios de la fecha asignados en Carga
   a técnicos marcados "Usa la APP Biver" en Personal; TECNICO SUGERIDO es su código o ID de la APP. Muestra qué queda por fuera y por qué.
   Con la lista de chequeo se elige de cuáles de esos técnicos sale el archivo (por ejemplo, los del piloto); la elección se recuerda en este equipo.
============================================================================ */

const CLAVE_ELEGIDOS = "amg_cargue_app_tecnicos"; // ids elegidos; sin nada guardado salen todos
const leerElegidos = () => { try { const v = JSON.parse(localStorage.getItem(CLAVE_ELEGIDOS)); return Array.isArray(v) ? v : null; } catch (e) { return null; } };

export default function ReporteCargueApp({ db, ui }) {
  const [fecha, setFecha] = useState(ui.todayISO());
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const zona = useZonaCoord(db);

  const deptos = useMemo(() => [...new Set((db.services || []).filter((s) => s.servicioExterno && s.date === fecha).map((s) => (s.asig && s.asig.depto) || s.departamentoExterno).filter(Boolean))].sort(), [db.services, fecha]);
  const coordinadores = useMemo(() => [...new Set(deptos.map((d) => zona.coordDe(d)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [deptos, zona.nombres]);
  const { items: deCarga, fuera } = useMemo(() => A.serviciosParaApp({ services: db.services, technicians: db.technicians, fecha, pasa: (d) => (!depto || d === depto) && (!coord || zona.coordDe(d) === coord) }), [db.services, db.technicians, fecha, depto, coord, zona.nombres]);
  // Instalaciones de TV de los servicios del día. Mientras se consultan no se puede descargar, para que el archivo no salga sin ellas.
  const serviciosDia = useMemo(() => [...new Set(deCarga.map((x) => String(x.s.servicioExterno)))].sort().join("|"), [deCarga]);
  const [tv, setTv] = useState({ de: "", ofertas: [], error: "" });
  useEffect(() => {
    if (!serviciosDia) return undefined;
    let vivo = true;
    loadOffersByServicio(serviciosDia.split("|"))
      .then((ofertas) => { if (vivo) setTv({ de: serviciosDia, ofertas, error: "" }); })
      .catch((e) => { if (vivo) setTv({ de: serviciosDia, ofertas: [], error: e.message }); });
    return () => { vivo = false; };
  }, [serviciosDia]);
  const cargandoTv = !!serviciosDia && tv.de !== serviciosDia;
  const delDia = useMemo(() => A.conInstalacionesTv(deCarga, tv.ofertas), [deCarga, tv.ofertas]);
  // elegidos: null = todos (también los que se marquen después en Personal).
  const [elegidos, setElegidos] = useState(leerElegidos);
  const [buscar, setBuscar] = useState("");
  const guardar = (v) => {
    setElegidos(v);
    try { if (v === null) localStorage.removeItem(CLAVE_ELEGIDOS); else localStorage.setItem(CLAVE_ELEGIDOS, JSON.stringify(v)); } catch (e) { /* sin almacenamiento: vale mientras la pantalla esté abierta */ }
  };
  // La lista: los técnicos activos con la APP y su ID (tengan o no servicios ese día), con cuántos productos tienen en la fecha.
  const conApp = useMemo(() => {
    const n = new Map(); delDia.forEach((x) => n.set(x.tecnico.id, (n.get(x.tecnico.id) || 0) + 1));
    return (db.technicians || []).filter((t) => n.has(t.id) || (t.usaAppBiver && String(t.appBiverId || "").trim() && t.status === "Activo"))
      .map((t) => ({ id: t.id, nombre: t.name, productos: n.get(t.id) || 0 }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [db.technicians, delDia]);
  const marcado = (id) => elegidos === null || elegidos.includes(id);
  const alternar = (id) => { const base = elegidos === null ? conApp.map((t) => t.id) : elegidos; guardar(base.includes(id) ? base.filter((x) => x !== id) : [...base, id]); };
  const marcados = conApp.filter((t) => marcado(t.id)).length;
  const sinElegir = conApp.filter((t) => t.productos > 0 && !marcado(t.id));
  const visibles = conApp.filter((t) => t.nombre.toLowerCase().replace(/_/g, " ").includes(buscar.trim().toLowerCase().replace(/_/g, " ")));
  // Línea y sublínea del maestro de productos para los códigos del día; si no carga, salen las que trae la base.
  const [maestro, setMaestro] = useState(() => new Map());
  const codigos = useMemo(() => [...new Set(delDia.map((x) => String(x.codigo).trim()).filter(Boolean))].sort().join("|"), [delDia]);
  useEffect(() => {
    if (!codigos) return undefined;
    let alive = true;
    A.lineasDelMaestro(codigos.split("|")).then((m) => { if (alive) setMaestro(m); }).catch(() => {});
    return () => { alive = false; };
  }, [codigos]);
  const items = useMemo(() => A.conLinea(delDia.filter((x) => marcado(x.tecnico.id)), maestro), [delDia, elegidos, maestro]);
  const filas = useMemo(() => A.filasApp(items, fecha), [items, fecha]);
  const servicios = new Set(items.map((x) => x.s.servicioExterno)).size;
  const tecnicos = new Set(items.map((x) => x.tecnico.id)).size;
  const sinTiempo = items.filter((x) => !x.minutos).length;
  const sinTelefono = items.filter((x) => !x.telefono).length;
  const sinCedula = items.filter((x) => !x.cedula).length;
  const nombres = (l) => l.map((t) => `${t.nombre} (${t.n})`).join(", ");

  const descargar = () => downloadBlob(new Blob([A.bytesWindows1252(A.textoCsv(filas))], { type: "text/csv;charset=windows-1252" }), `template_servicios_${fecha}.csv`);

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <label className="amg-label" style={{ margin: 0 }}>Fecha del servicio</label><input type="date" className="amg-input" style={{ width: 160 }} value={fecha} onChange={(e) => { setFecha(e.target.value); setDepto(""); setCoord(""); }} />
        <select className="amg-select" style={{ width: 220 }} value={depto} onChange={(e) => setDepto(e.target.value)}><option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d}>{d}</option>)}</select>
        <select className="amg-select" style={{ width: 220 }} value={coord} onChange={(e) => setCoord(e.target.value)}><option value="">Todos los coordinadores</option>{coordinadores.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="amg-btn primary" style={{ marginLeft: "auto" }} disabled={!filas.length || cargandoTv} onClick={descargar}><Download size={14} /> {cargandoTv ? "Consultando instalaciones de TV..." : "Descargar archivo para la APP"}</button>
      </div>

      {tv.error && <div className="amg-alert warn" style={{ marginBottom: 14 }}>No se pudieron consultar las instalaciones de TV: el archivo saldría sin ellas. {tv.error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Filas del archivo" value={filas.length} sub="una por producto" accent />
        <ui.StatCard label="Servicios" value={servicios} />
        <ui.StatCard label="Técnicos en el archivo" value={tecnicos} />
      </div>

      <div className="amg-card amg-piloto" style={{ padding: 12, marginBottom: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 8 }}>
          <b style={{ fontSize: 13 }}>Técnicos que salen en el archivo</b>
          <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{marcados} de {conApp.length} elegidos</span>
          <input className="amg-input" style={{ width: 220, marginLeft: "auto" }} placeholder="Buscar técnico..." value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          <button className="amg-btn" onClick={() => guardar(null)}>Marcar todos</button>
          <button className="amg-btn" onClick={() => guardar([])}>Quitar todos</button>
        </div>
        {conApp.length === 0
          ? <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>Ningún técnico activo tiene marcado "Usa la APP Biver" con su ID en Personal.</div>
          : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px,1fr))", gap: "6px 14px", maxHeight: 220, overflowY: "auto" }}>
            {visibles.map((t) => (
              <label key={t.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                <input type="checkbox" checked={marcado(t.id)} onChange={() => alternar(t.id)} />
                <span>{t.nombre} <span style={{ color: "var(--text-faint)" }}>· {t.productos ? `${t.productos} producto${t.productos === 1 ? "" : "s"}` : "sin servicios ese día"}</span></span>
              </label>
            ))}
          </div>}
        {sinElegir.length > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>{sinElegir.length} técnico(s) con servicios ese día no están elegidos: no van en el archivo.</div>}
      </div>

      {(fuera.sinApp.length > 0 || fuera.sinId.length > 0 || fuera.sinTecnico > 0 || sinTiempo > 0 || sinTelefono > 0 || sinCedula > 0) && (
        <div className="amg-alert warn amg-fuera-app" style={{ display: "block", lineHeight: 1.7 }}>
          {fuera.sinId.length > 0 && <div><AlertTriangle size={13} /> <b>Quedan por fuera (usan la APP pero les falta el ID en Personal):</b> {nombres(fuera.sinId)}.</div>}
          {fuera.sinApp.length > 0 && <div><b>Quedan por fuera (no marcados con "Usa la APP Biver"):</b> {nombres(fuera.sinApp)}.</div>}
          {fuera.sinTecnico > 0 && <div><b>{fuera.sinTecnico}</b> producto(s) de la fecha sin técnico: no van en el archivo.</div>}
          {sinTiempo > 0 && <div><b>{sinTiempo}</b> producto(s) del archivo sin tiempo de armado: la columna va vacía.</div>}
          {sinTelefono > 0 && <div><b>{sinTelefono}</b> producto(s) del archivo sin teléfono del cliente.</div>}
          {sinCedula > 0 && <div><b>{sinCedula}</b> producto(s) del archivo sin cédula o documento: la base cargada no lo trae.</div>}
        </div>
      )}
      {fuera.cancelados > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>{fuera.cancelados} producto(s) cancelados de la fecha no se incluyen.</div>}

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <TablaOrdenable paginar={{ datos: items, pagina: 0, porPagina: 300 }} className="amg-table amg-cargue-app" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Técnico (ID APP)</th><th>Servicio</th><th>Cliente</th><th>Cédula</th><th>Teléfonos</th><th>Ciudad / barrio</th><th>Producto</th><th>Código</th><th>Línea</th><th>Sublínea</th><th>Min</th><th>Empresa</th></tr></thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.tvId ? `tv-${x.tvId}` : x.s.id}>
                <td>{x.tecnico.name} <span className="amg-mono" style={{ color: "var(--accent)" }}>({x.tecnico.appBiverId})</span></td>
                <td className="amg-mono">{x.servicio || x.s.servicioExterno}</td><td>{x.cliente}</td><td className="amg-mono">{x.cedula || "-"}</td><td className="amg-mono" style={{ fontSize: 11.5 }}>{x.telefono || "-"}</td>
                <td>{x.ciudad}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{x.barrio}</div></td><td>{x.producto}</td><td className="amg-mono">{x.codigo}</td><td>{x.linea || "-"}</td><td>{x.sublinea || "-"}</td><td className="amg-mono">{x.minutos || "-"}</td><td>{x.empresa}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={12} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>{delDia.length ? "Ninguno de los técnicos elegidos tiene servicios en esa fecha." : 'No hay servicios de esa fecha asignados a técnicos que usen la APP Biver (marca "Usa la APP Biver" y su ID en Personal).'}</td></tr>}
          </tbody>
        </TablaOrdenable>
        {items.length > 300 && <div style={{ padding: 8, fontSize: 12, color: "var(--text-faint)" }}>Se muestran 300; el archivo trae todos.</div>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>WHATSAPP CLIENTE va con {A.WHATSAPP_APP} en todas las filas. El apoyo no va en el archivo: solo el técnico titular.</div>
    </div>
  );
}
