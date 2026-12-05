import { useState, useMemo } from "react";
import { Download, AlertTriangle } from "lucide-react";
import * as A from "./lib/cargueAppBiver";
import { downloadBlob } from "./lib/asignacion/outputs";
import { useZonaCoord } from "./lib/useCoordinadores";

/* ============================================================================
   CARGUE A APP DE BIVER (Reportes)
   Archivo de servicios del día para subir a la APP Biver, con el formato de la aplicación (template_servicios). Salen los servicios de la fecha asignados en Carga
   a técnicos marcados "Usa la APP Biver" en Personal; TECNICO SUGERIDO es su código o ID de la APP. Muestra qué queda por fuera y por qué.
============================================================================ */

export default function ReporteCargueApp({ db, ui }) {
  const [fecha, setFecha] = useState(ui.todayISO());
  const [depto, setDepto] = useState("");
  const [coord, setCoord] = useState("");
  const zona = useZonaCoord(db);

  const deptos = useMemo(() => [...new Set((db.services || []).filter((s) => s.servicioExterno && s.date === fecha).map((s) => (s.asig && s.asig.depto) || s.departamentoExterno).filter(Boolean))].sort(), [db.services, fecha]);
  const coordinadores = useMemo(() => [...new Set(deptos.map((d) => zona.coordDe(d)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [deptos, zona.nombres]);
  const { items, fuera } = useMemo(() => A.serviciosParaApp({ services: db.services, technicians: db.technicians, fecha, pasa: (d) => (!depto || d === depto) && (!coord || zona.coordDe(d) === coord) }), [db.services, db.technicians, fecha, depto, coord, zona.nombres]);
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
        <button className="amg-btn primary" style={{ marginLeft: "auto" }} disabled={!filas.length} onClick={descargar}><Download size={14} /> Descargar archivo para la APP</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Filas del archivo" value={filas.length} sub="una por producto" accent />
        <ui.StatCard label="Servicios" value={servicios} />
        <ui.StatCard label="Técnicos con la APP" value={tecnicos} />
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
        <table className="amg-table amg-cargue-app" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Técnico (ID APP)</th><th>Servicio</th><th>Cliente</th><th>Cédula</th><th>Teléfonos</th><th>Ciudad / barrio</th><th>Producto</th><th>Código</th><th>Min</th></tr></thead>
          <tbody>
            {items.slice(0, 300).map((x) => (
              <tr key={x.s.id}>
                <td>{x.tecnico.name} <span className="amg-mono" style={{ color: "var(--accent)" }}>({x.tecnico.appBiverId})</span></td>
                <td className="amg-mono">{x.s.servicioExterno}</td><td>{x.cliente}</td><td className="amg-mono">{x.cedula || "-"}</td><td className="amg-mono" style={{ fontSize: 11.5 }}>{x.telefono || "-"}</td>
                <td>{x.ciudad}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{x.barrio}</div></td><td>{x.producto}</td><td className="amg-mono">{x.codigo}</td><td className="amg-mono">{x.minutos || "-"}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay servicios de esa fecha asignados a técnicos que usen la APP Biver (marca "Usa la APP Biver" y su ID en Personal).</td></tr>}
          </tbody>
        </table>
        {items.length > 300 && <div style={{ padding: 8, fontSize: 12, color: "var(--text-faint)" }}>Se muestran 300; el archivo trae todos.</div>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>WHATSAPP CLIENTE va con {A.WHATSAPP_APP} en todas las filas. El apoyo no va en el archivo: solo el técnico titular.</div>
    </div>
  );
}
