// Personal → Importar contactos y nacimiento: desde el Excel de colaboradores se llenan el nombre, parentesco y teléfono del familiar de contacto y la fecha de nacimiento.
import { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { Upload, AlertTriangle, Check, Download } from "lucide-react";
import { leerColaboradores, homologar, cambiosDe } from "./lib/colaboradores";

export default function ImportarContactos({ ui, db, persist, addAudit, session, onClose }) {
  const [filas, setFilas] = useState(null);
  const [elegidos, setElegidos] = useState({}); // fila → id elegido a mano ("" = no importar)
  const [sobrescribir, setSobrescribir] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const leer = async (file) => {
    setError(""); setHecho("");
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const leidas = leerColaboradores(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }));
      if (!leidas.length) throw new Error("El archivo no trae personas.");
      setFilas(leidas); setElegidos({});
    } catch (e) { setError(e.message || String(e)); }
  };

  const personas = useMemo(() => [...db.technicians].sort((a, b) => a.name.localeCompare(b.name, "es")), [db.technicians]);
  const porId = useMemo(() => new Map(db.technicians.map((t) => [t.id, t])), [db.technicians]);
  const auto = useMemo(() => (filas ? homologar(filas, db.technicians) : []), [filas, db.technicians]);

  const analisis = (filas || []).map((f, i) => {
    const manual = Object.prototype.hasOwnProperty.call(elegidos, f.fila);
    const id = manual ? elegidos[f.fila] : auto[i].tecnicoId;
    const t = porId.get(id) || null;
    return { f, t, id: t ? t.id : "", por: manual ? "elegido a mano" : auto[i].por, sugerido: porId.get(auto[i].sugerido), ...(t ? cambiosDe(f, t) : { llena: [], distinto: [] }) };
  });
  const veces = analisis.reduce((m, a) => (a.id ? m.set(a.id, (m.get(a.id) || 0) + 1) : m), new Map());
  const repetidas = [...veces].filter(([, n]) => n > 1).map(([id]) => porId.get(id).name);
  const aplicables = analisis.filter((a) => a.t && veces.get(a.id) === 1 && (a.llena.length || (sobrescribir && a.distinto.length)));
  const sinPersona = analisis.filter((a) => !a.t);
  const conDistintos = analisis.filter((a) => a.t && a.distinto.length);
  const sinFila = filas ? personas.filter((t) => t.status === "Activo" && !veces.has(t.id)) : [];

  const aplicar = async () => {
    setOcupado(true); setError("");
    const cambios = new Map(aplicables.map((a) => [a.id, [...a.llena, ...(sobrescribir ? a.distinto : [])]]));
    const technicians = db.technicians.map((t) => (cambios.has(t.id) ? { ...t, ...Object.fromEntries(cambios.get(t.id).map(([k, , v]) => [k, v])) } : t));
    // En la auditoría solo van el conteo y los nombres de las personas; los teléfonos y familiares no se copian.
    const ok = await persist(addAudit({ ...db, technicians }, { userId: session.id, action: "Importación de contactos de emergencia y nacimiento", record: `${cambios.size} personas`, oldValue: "-", newValue: [...cambios.keys()].map((id) => porId.get(id).name).join(", ").slice(0, 300) }));
    setOcupado(false);
    if (ok === false) return setError("No se pudo guardar. Si es la primera vez, falta correr el SQL del contacto de emergencia (sql/90) en Supabase.");
    setHecho(`Se actualizaron ${cambios.size} persona(s).`);
  };

  const exportar = () => ui.downloadCSV(`homologacion_colaboradores_${ui.todayISO()}.csv`, ["Fila", "Nombre en el archivo", "Cédula", "Nombre en la plataforma", "Código", "Cómo se homologó"],
    analisis.map((a) => [a.f.fila, a.f.nombre, a.f.cedula, a.t ? a.t.name : "", a.t ? a.t.code : "", a.t ? a.por : "Sin coincidencia"]));

  return (
    <ui.Modal title="Importar contactos de emergencia y fecha de nacimiento" onClose={ocupado ? () => {} : onClose} width={940}
      footer={<><button className="amg-btn" disabled={ocupado} onClick={onClose}>Cerrar</button>{filas && <button className="amg-btn primary amg-contactos-aplicar" disabled={ocupado || !aplicables.length} onClick={aplicar}>{ocupado ? "Guardando..." : `Actualizar ${aplicables.length} persona(s)`}</button>}</>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>
        Sube el Excel de colaboradores (columnas <b>Nombre</b>, <b>Cédula</b>, <b>Fecha de nacimiento</b>, <b>Contacto de emergencia</b>, <b>Parentesco</b> y <b>Teléfono de emergencia</b>).
        Cada fila se homologa con una persona de Personal; revisa la lista antes de actualizar. Solo se llena lo que está vacío y no se cambian los nombres de la plataforma.
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label className="amg-btn" style={{ cursor: "pointer" }}><Upload size={14} /> Elegir archivo<input className="amg-input-colaboradores" type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) leer(f); }} /></label>
        {filas && <button className="amg-btn amg-contactos-exportar" onClick={exportar}><Download size={14} /> Exportar homologación</button>}
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {hecho && <div className="amg-alert amg-contactos-hecho" style={{ marginTop: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={14} /> {hecho}</div>}
      {filas && (
        <div style={{ marginTop: 12 }}>
          <div className="amg-contactos-resumen" style={{ fontSize: 13, marginBottom: 8 }}>
            {analisis.length} fila(s): <b>{analisis.length - sinPersona.length}</b> homologadas, <b>{sinPersona.length}</b> sin coincidencia, <b>{aplicables.length}</b> con datos por llenar
            {conDistintos.length > 0 && <>, <span style={{ color: "var(--accent)" }}>{conDistintos.length} con datos distintos a los que ya tienen</span></>}.
          </div>
          {conDistintos.length > 0 && <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, marginBottom: 8 }}><input type="checkbox" className="amg-contactos-sobrescribir" checked={sobrescribir} onChange={(e) => setSobrescribir(e.target.checked)} /> Reemplazar también lo que ya tienen (los datos distintos)</label>}
          {repetidas.length > 0 && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> Elegiste la misma persona en varias filas (no se actualiza): {repetidas.join(", ")}.</div>}
          <div style={{ maxHeight: 360, overflow: "auto" }}>
            <table className="amg-table compact amg-contactos-tabla" style={{ fontSize: 12 }}>
              <thead><tr><th>Nombre en el archivo</th><th>Persona en la plataforma</th><th>Se llena</th><th>Distinto al actual</th></tr></thead>
              <tbody>{[...analisis].sort((a, b) => !!a.t - !!b.t).map((a) => (
                <tr key={a.f.fila}>
                  <td>{a.f.nombre}{a.f.fechaRara && <div style={{ color: "var(--red)", fontSize: 11 }}>fecha de nacimiento no válida</div>}</td>
                  <td>
                    <select className="amg-select" style={{ width: 280 }} value={a.id} disabled={ocupado} onChange={(e) => setElegidos((m) => ({ ...m, [a.f.fila]: e.target.value }))}>
                      <option value="">No importar</option>
                      {personas.map((t) => <option key={t.id} value={t.id}>{t.name}{t.status !== "Activo" ? ` (${t.status})` : ""}</option>)}
                    </select>
                    <div style={{ fontSize: 11, color: !a.t ? "var(--red)" : a.por === "nombre parecido" ? "var(--accent)" : "var(--text-faint)" }}>
                      {a.t ? `por ${a.por}` : a.sugerido ? `Sin coincidencia segura. ¿Es ${a.sugerido.name}?` : "Sin coincidencia"}
                    </div>
                  </td>
                  <td>{a.t ? (a.llena.length ? a.llena.map(([, l]) => l).join(", ") : <span style={{ color: "var(--text-faint)" }}>nada</span>) : ""}</td>
                  <td style={{ color: "var(--accent)", fontSize: 11.5 }}>{a.distinto.map(([k, l, nuevo, actual]) => <div key={k}>{l}: {actual} → {nuevo}</div>)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {sinFila.length > 0 && <div className="amg-contactos-sinfila" style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Activos en la plataforma que no quedaron con ninguna fila ({sinFila.length}): {sinFila.map((t) => t.name).join(", ")}.</div>}
        </div>
      )}
    </ui.Modal>
  );
}
