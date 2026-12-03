// Gestión preventiva → Cargar confirmaciones de Jamar: marca como Confirmado a quien ya confirmó con Jamar (para no llamarlo dos veces) y,
// si se pide, retira de la asignación a quienes cancelaron.
import { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { Upload, AlertTriangle, Check, Download } from "lucide-react";
import * as P from "./lib/preventiva";
import * as J from "./lib/confirmacionJamar";

const ACCION = { conflicto: "El equipo ya registró otra cosa: no se toca", sinCargar: "Canceló, pero aún no está cargado en esa fecha", retirar: "Canceló", ya: "Ya estaba registrado" };

export default function ImportarConfirmaciones({ ui, db, persist, addAudit, session, onClose, onListo }) {
  const [archivo, setArchivo] = useState(null); // { nombre, filas, sinDatos }
  const [llamadas, setLlamadas] = useState([]);
  const [confirmar, setConfirmar] = useState(true);
  const [retirar, setRetirar] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargarLlamadas = async (filas) => (await Promise.all([...new Set(filas.map((f) => f.fecha))].map((fecha) => P.cargarLlamadas({ fecha })))).flat();

  const analizarCon = (filas, previas) => {
    const porFecha = new Map();
    const listaDe = (fecha) => {
      if (!porFecha.has(fecha)) porFecha.set(fecha, new Map(P.construirLista(db.services, fecha, {}).lista.map((g) => [J.claveServicio(g.servicio), g])));
      return porFecha.get(fecha);
    };
    const porClave = new Map();
    previas.forEach((c) => { const k = `${c.fecha_servicio}|${J.claveServicio(c.servicio)}`; porClave.set(k, [...(porClave.get(k) || []), c]); });
    return J.analizar(filas, { grupoDe: (fecha, s) => listaDe(fecha).get(s) || null, estadoDe: (fecha, s) => P.estadoDe(porClave.get(`${fecha}|${s}`)) });
  };

  const leer = async (file) => {
    setError(""); setHecho(""); setArchivo(null);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const { filas, sinDatos } = J.leerConfirmaciones(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }));
      if (!filas.length) throw new Error("El archivo no trae servicios con fecha.");
      setLlamadas(await cargarLlamadas(filas));
      setArchivo({ nombre: file.name, filas, sinDatos });
    } catch (e) { setError(e.message || String(e)); }
  };

  const analisis = useMemo(() => (archivo ? analizarCon(archivo.filas, llamadas) : []), [archivo, llamadas, db.services]);
  const de = (accion, tipo) => analisis.filter((a) => a.accion === accion && (!tipo || a.tipo === tipo));
  const porConfirmar = de("confirmar"), porRetirar = de("retirar");
  const sinCargarConfirman = porConfirmar.filter((a) => !a.grupo).length;
  const fechas = [...new Set((archivo ? archivo.filas : []).map((f) => f.fecha))].sort();
  const total = (tipo) => analisis.filter((a) => a.tipo === tipo).length;
  const revisar = analisis.filter((a) => a.accion === "conflicto" || a.accion === "sinCargar" || a.accion === "retirar");
  const aplicables = (confirmar ? porConfirmar.length : 0) + (retirar ? porRetirar.length : 0);

  const filaDe = (a, resultado, extra) => {
    const g = a.grupo || {};
    const tec = g.tecnicoId ? ((db.technicians || []).find((t) => t.id === g.tecnicoId) || {}).name : g.tecnicoNombre;
    return { servicio: String(g.servicio || a.servicio), fecha_servicio: a.fecha, resultado, causal: P.CAUSAL_PREVENTIVA[resultado] || null, nueva_fecha: null, nota: null, cliente: g.cliente || null, telefono: g.telefonoTxt || null,
      technician_id: g.tecnicoId || null, technician_name: tec || null, departamento: g.departamento || null, ciudad: g.ciudad || null, productos: (g.productos || []).join(" | ").slice(0, 500) || null,
      alerta: P.RETIRA(resultado), created_by_name: `${J.PREFIJO_JAMAR}${a.origen || "archivo"})`, ...extra };
  };

  const aplicar = async () => {
    setOcupado(true); setError("");
    try {
      // Se vuelve a leer lo registrado por si el equipo gestionó algo mientras se revisaba el archivo.
      const actual = analizarCon(archivo.filas, await cargarLlamadas(archivo.filas));
      const conf = confirmar ? actual.filter((a) => a.accion === "confirmar") : [];
      const ret = retirar ? actual.filter((a) => a.accion === "retirar") : [];
      const nuevos = new Map();
      ret.forEach((a) => P.retirarRegistros(a.grupo.registros, { resultado: "Cancela", nota: "Canceló la cita con Jamar", usuario: session.name }).forEach((s) => nuevos.set(s.id, s)));
      const base = { ...db, services: db.services.map((s) => nuevos.get(s.id) || s) };
      const resumen = `${conf.length} confirmados${ret.length ? ` · ${ret.length} retirados por cancelación` : ""}`;
      const ok = await persist(addAudit(base, { userId: session.id, action: "Gestión preventiva: carga de confirmaciones de Jamar", record: archivo.nombre.slice(0, 120), oldValue: "-", newValue: `${resumen} (servicios del ${fechas.map((f) => ui.fmtDate(f)).join(", ")})` }));
      if (ok === false) throw new Error("No se pudo guardar. Intenta de nuevo.");
      await P.registrarLlamadas([...conf.map((a) => filaDe(a, "Confirmado")), ...ret.map((a) => filaDe(a, "Cancela", { nota: "Canceló la cita con Jamar" }))]);
      setHecho(`Listo: ${resumen}.`);
      setLlamadas(await cargarLlamadas(archivo.filas));
      onListo(fechas[0]);
    } catch (e) { setError(e.message || String(e)); }
    setOcupado(false);
  };

  const exportar = () => ui.downloadCSV(`confirmaciones_jamar_${fechas[0] || ""}.csv`, ["Servicio", "Fecha del servicio", "Respuesta a Jamar", "Intento", "Estado en la plataforma", "Cargado ese día", "Qué hace la carga"],
    analisis.map((a) => [a.servicio, ui.fmtDate(a.fecha), a.resultado, a.intento, a.estado, a.grupo ? "Sí" : "No", a.accion === "confirmar" ? "Marcar como Confirmado" : a.accion === "pendiente" ? "Sigue por llamar" : ACCION[a.accion]]));

  return (
    <ui.Modal title="Cargar confirmaciones de Jamar" onClose={ocupado ? () => {} : onClose} width={820}
      footer={<><button className="amg-btn" disabled={ocupado} onClick={onClose}>Cerrar</button>{archivo && <button className="amg-btn primary amg-jamar-aplicar" disabled={ocupado || !aplicables} onClick={aplicar}>{ocupado ? "Guardando..." : `Aplicar a ${aplicables} servicio(s)`}</button>}</>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>
        Sube el Excel de confirmación (columnas <b>Número de servicio</b>, <b>Fecha programada del servicio</b> y <b>Resultado de la gestión</b>). Se cruza por número de servicio y fecha, y quien ya confirmó queda como <b>Confirmado</b> para no llamarlo otra vez.
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label className="amg-btn" style={{ cursor: "pointer" }}><Upload size={14} /> Elegir archivo<input className="amg-input-jamar" type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) leer(f); }} /></label>
        {archivo && <button className="amg-btn" onClick={exportar}><Download size={14} /> Exportar detalle</button>}
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {hecho && <div className="amg-alert amg-jamar-hecho" style={{ marginTop: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={14} /> {hecho}</div>}
      {archivo && (
        <div style={{ marginTop: 12 }}>
          <div className="amg-jamar-resumen" style={{ fontSize: 13, marginBottom: 10 }}>
            <b>{archivo.filas.length}</b> servicios del <b>{fechas.map((f) => ui.fmtDate(f)).join(", ")}</b>: {total("confirmo")} confirmaron, {total("cancelo")} cancelaron, {total("nocontesto")} no contestaron
            {total("otro") > 0 && `, ${total("otro")} con otra respuesta`}{archivo.sinDatos > 0 && ` · ${archivo.sinDatos} fila(s) sin servicio o fecha`}.
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginBottom: 8 }}>
            <input type="checkbox" className="amg-jamar-confirmar" checked={confirmar} disabled={ocupado} onChange={(e) => setConfirmar(e.target.checked)} />
            <span>Marcar como <b>Confirmado</b> a {porConfirmar.length} servicio(s)
              <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{de("ya", "confirmo").length > 0 && `${de("ya", "confirmo").length} ya estaban confirmados. `}{sinCargarConfirman > 0 && `${sinCargarConfirman} aún no están cargados en esa fecha: quedarán confirmados cuando aparezcan.`}</div>
            </span>
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginBottom: 8 }}>
            <input type="checkbox" className="amg-jamar-retirar" checked={retirar} disabled={ocupado || !porRetirar.length} onChange={(e) => setRetirar(e.target.checked)} />
            <span>También <b>retirar de la asignación</b> a {porRetirar.length} servicio(s) que cancelaron
              <div style={{ fontSize: 11.5, color: retirar ? "var(--red)" : "var(--text-faint)" }}>{retirar ? `Quedan cancelados en Carga con la causal ${P.CAUSAL_PREVENTIVA.Cancela} y se avisa a quienes asignan. Se pueden deshacer uno por uno.` : "Sin marcar, siguen Por llamar."}{de("sinCargar").length > 0 && ` ${de("sinCargar").length} que cancelaron no están cargados en esa fecha.`}</div>
            </span>
          </label>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>Los que no contestaron ({total("nocontesto")}) siguen Por llamar.</div>
          {revisar.length > 0 && (
            <div style={{ maxHeight: 230, overflow: "auto" }}>
              <table className="amg-table compact amg-jamar-tabla" style={{ fontSize: 12 }}>
                <thead><tr><th>Servicio</th><th>Cliente</th><th>Respuesta a Jamar</th><th>En la plataforma</th><th>Observación</th></tr></thead>
                <tbody>{[...revisar].sort((a, b) => (a.accion === "conflicto" ? 0 : 1) - (b.accion === "conflicto" ? 0 : 1)).map((a) => <tr key={`${a.fecha}|${a.servicio}`}><td className="amg-mono">{a.servicio}</td><td>{(a.grupo && a.grupo.cliente) || "-"}</td><td>{a.resultado}</td><td>{a.estado}</td><td style={{ color: a.accion === "conflicto" ? "var(--red)" : undefined }}>{ACCION[a.accion]}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </ui.Modal>
  );
}
