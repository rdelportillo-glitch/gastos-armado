import { useState, useEffect, useMemo, useRef } from "react";
import { AlertTriangle, Ban, Check, Download, FileText, Paperclip, Plus } from "lucide-react";
import * as V from "./lib/ventas";

/* Inventario → Bajas de técnicos.
   Unidades que un técnico tenía en su poder y ya no se pueden vender (se dañaron, se derramaron, se perdieron, se vencieron). La baja se le descuenta de su stock,
   con su motivo y, si hay, la foto de soporte. No se borra: se anula con su motivo y la unidad vuelve a su stock. La base de datos valida todo (sql/106). */

const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtInt = (n) => Math.round(n || 0).toLocaleString("es-CO");

function BajaModal({ db, ui, inv, onClose, onGuardada }) {
  const nombre = (id) => ((db.technicians || []).find((t) => t.id === id) || {}).name?.replace(/_/g, " ") || "-";
  const tecnicos = useMemo(() => [...new Set(inv.filter((r) => r.stock > 0).map((r) => r.technicianId))].map((id) => ({ id, name: nombre(id) })).sort((a, b) => a.name.localeCompare(b.name, "es")), [inv, db.technicians]);
  const hoy = hoyLocal();
  const [id] = useState(() => crypto.randomUUID()); // fijo desde que se abre la ventana: si el guardado se reintenta, no queda dos veces
  const [tecId, setTecId] = useState("");
  const [prodId, setProdId] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [archivo, setArchivo] = useState(null);
  const subido = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const productos = inv.filter((r) => r.technicianId === tecId && r.stock > 0);
  const p = productos.find((r) => r.productId === prodId);
  const cant = Math.floor(Number(cantidad) || 0);
  const problemas = [];
  if (!tecId) problemas.push("Elige el técnico.");
  else if (!p) problemas.push("Elige el producto.");
  else if (cant <= 0) problemas.push("Escribe la cantidad.");
  else if (cant > p.stock) problemas.push(`De ${p.nombre} solo tiene ${fmtInt(p.stock)}.`);
  if (!motivo) problemas.push("Elige el motivo.");
  if (!nota.trim()) problemas.push("Escribe qué pasó.");
  if (!fecha || fecha > hoy) problemas.push("La fecha no puede ser futura.");

  const guardar = async () => {
    setBusy(true); setError("");
    try {
      let soporte = null;
      if (archivo) {
        const clave = `${tecId}|${archivo.name}|${archivo.size}`;
        if (!subido.current || subido.current.clave !== clave) subido.current = { clave, ...(await V.subirSoporteVenta(tecId, archivo)) };
        soporte = subido.current;
      }
      const b = await V.registrarBaja({ id, technician_id: tecId, product_id: prodId, quantity: cant, reason: motivo, notes: nota.trim(), baja_date: fecha, proof_path: soporte ? soporte.path : "", proof_name: soporte ? soporte.nombre : "" });
      onGuardada(b, nombre(tecId));
    } catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <ui.Modal title="Dar de baja inventario de un técnico" onClose={onClose} width={560}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary amg-baja-guardar" disabled={busy || problemas.length > 0} onClick={guardar}>{busy ? "Guardando..." : "Registrar baja"}</button></>}>
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      <label className="amg-label">Técnico *</label>
      <select className="amg-select amg-baja-tecnico" value={tecId} onChange={(e) => { setTecId(e.target.value); setProdId(""); }}>
        <option value="">Elegir...</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      {tecnicos.length === 0 && <div style={{ fontSize: 12, color: "var(--text-faint)", marginTop: 4 }}>Ningún técnico tiene productos en stock.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10, marginTop: 12 }}>
        <div><label className="amg-label">Producto *</label>
          <select className="amg-select amg-baja-producto" value={prodId} disabled={!tecId} onChange={(e) => setProdId(e.target.value)}>
            <option value="">{tecId ? "Elegir..." : "Primero elige el técnico"}</option>{productos.map((r) => <option key={r.productId} value={r.productId}>{r.nombre} · tiene {fmtInt(r.stock)}</option>)}
          </select></div>
        <div><label className="amg-label">Cantidad *</label>
          <input type="number" min="1" className="amg-input amg-baja-cantidad" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
      </div>
      {p && cant > 0 && cant <= p.stock && <div className="amg-baja-queda" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>Hoy tiene <b>{fmtInt(p.stock)}</b>. Después de la baja le quedan <b>{fmtInt(p.stock - cant)}</b>.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
        <div><label className="amg-label">Motivo *</label>
          <select className="amg-select amg-baja-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Elegir...</option>{V.MOTIVOS_BAJA.map((m) => <option key={m}>{m}</option>)}
          </select></div>
        <div><label className="amg-label">Fecha</label>
          <input type="date" className="amg-input" value={fecha} max={hoy} onChange={(e) => e.target.value && setFecha(e.target.value)} /></div>
      </div>
      <div style={{ marginTop: 12 }}><label className="amg-label">¿Qué pasó? *</label>
        <textarea className="amg-input amg-baja-nota" rows={3} style={{ resize: "vertical" }} placeholder="Ej.: se le rompió el envase en la moto" value={nota} onChange={(e) => setNota(e.target.value)} /></div>
      <div style={{ marginTop: 12 }}><label className="amg-label">Soporte (foto o PDF, opcional)</label>
        <div>
          <label className="amg-btn" style={{ cursor: "pointer" }}><Paperclip size={14} /> {archivo ? "Cambiar soporte" : "Adjuntar soporte"}
            <input type="file" className="amg-baja-archivo" accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => { setArchivo(e.target.files[0] || null); e.target.value = ""; }} /></label>
          {archivo && <span style={{ marginLeft: 8, fontSize: 12.5 }}><FileText size={13} /> {archivo.name}</span>}
        </div></div>
      {problemas.length > 0 && <div style={{ marginTop: 12, fontSize: 12.5, color: "var(--red)" }}>Para registrar falta: {problemas[0]}</div>}
    </ui.Modal>
  );
}

export default function BajasTecnico({ db, session, ui, persist, addAudit }) {
  const puede = session.role === "admin" || session.role === "operador";
  const [bajas, setBajas] = useState(null);
  const [inv, setInv] = useState([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [modal, setModal] = useState(false);
  const [anulando, setAnulando] = useState(null);
  const [motivoAnular, setMotivoAnular] = useState("");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ tec: "", estado: "" });

  useEffect(() => {
    let vivo = true;
    Promise.all([V.cargarBajas(), V.inventarioVentas()])
      .then(([b, i]) => { if (vivo) { setBajas(b); setInv(i); } })
      .catch((e) => { if (vivo) { setBajas([]); setError(`No se pudieron cargar las bajas: ${e.message}. Si es la primera vez, falta correr el sql/106 en Supabase.`); } });
    return () => { vivo = false; };
  }, [recarga]);

  const nombre = (id) => ((db.technicians || []).find((t) => t.id === id) || {}).name?.replace(/_/g, " ") || "-";
  const filas = (bajas || []).filter((b) => (!f.tec || b.technicianId === f.tec) && (!f.estado || b.estado === f.estado));
  const tecnicos = useMemo(() => [...new Set((bajas || []).map((b) => b.technicianId))].map((id) => ({ id, name: nombre(id) })).sort((a, b) => a.name.localeCompare(b.name, "es")), [bajas, db.technicians]);
  const unidades = filas.filter((b) => b.estado === "Activa").reduce((s, b) => s + b.cantidad, 0);

  const ver = async (b) => { setError(""); try { window.open(await V.urlSoporteVenta(b.soportePath), "_blank", "noopener"); } catch (e) { setError(`No se pudo abrir el soporte: ${e.message}`); } };
  const anular = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      await V.anularBaja(anulando.id, motivoAnular);
      persist(addAudit(db, { userId: session.id, action: "Baja de inventario anulada", record: anulando.consecutivo, oldValue: `${nombre(anulando.technicianId)} · ${anulando.producto} ×${anulando.cantidad}`, newValue: motivoAnular.trim() }));
      setMsg(`Baja ${anulando.consecutivo} anulada: ${anulando.cantidad === 1 ? "la unidad volvió" : "las unidades volvieron"} al stock de ${nombre(anulando.technicianId)}.`);
      setAnulando(null); setMotivoAnular(""); setRecarga((n) => n + 1);
    } catch (e) { setError(e.message); setAnulando(null); }
    setBusy(false);
  };
  const exportar = () => ui.downloadCSV("bajas_inventario_tecnicos.csv",
    ["Baja", "Fecha", "Técnico", "Producto", "Cantidad", "Motivo", "Qué pasó", "Soporte", "Registró", "Estado", "Motivo de la anulación"],
    filas.map((b) => [b.consecutivo, b.fecha, nombre(b.technicianId), b.producto, b.cantidad, b.motivo, b.nota, b.soportePath ? "Sí" : "No", b.registro, b.estado, b.motivoAnulacion]));

  return (
    <div className="amg-bajas">
      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 12, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <select className="amg-select" style={{ width: 210 }} value={f.tec} onChange={(e) => setF({ ...f, tec: e.target.value })}>
          <option value="">Todos los técnicos</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="amg-select" style={{ width: 140 }} value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todas</option><option>Activa</option><option>Anulada</option></select>
        <span style={{ fontSize: 13 }}><b>{fmtInt(unidades)}</b> {unidades === 1 ? "unidad dada" : "unidades dadas"} de baja</span>
        <button className="amg-btn" style={{ marginLeft: "auto" }} disabled={!filas.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
        {puede && <button className="amg-btn primary amg-baja-nueva" disabled={bajas === null} onClick={() => { setMsg(""); setError(""); setModal(true); }}><Plus size={14} /> Dar de baja</button>}
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table compact" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Baja</th><th>Fecha</th><th>Técnico</th><th>Producto</th><th>Cantidad</th><th>Motivo</th><th>Qué pasó</th><th>Soporte</th><th>Registró</th><th>Estado</th>{puede && <th></th>}</tr></thead>
          <tbody>
            {filas.map((b) => (
              <tr key={b.id} style={{ opacity: b.estado === "Anulada" ? 0.55 : 1 }}>
                <td className="amg-mono" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{b.consecutivo}</td><td>{ui.fmtDate(b.fecha)}</td>
                <td style={{ fontWeight: 600 }}>{nombre(b.technicianId)}</td><td>{b.producto}</td><td className="amg-mono">{fmtInt(b.cantidad)}</td><td>{b.motivo}</td>
                <td style={{ minWidth: 180 }}>{b.nota}{b.estado === "Anulada" && b.motivoAnulacion && <div style={{ color: "var(--red)" }}>Anulada: {b.motivoAnulacion}</div>}</td>
                <td>{b.soportePath ? <button className="amg-btn" onClick={() => ver(b)}><FileText size={13} /> Ver</button> : <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td>{b.registro || "-"}</td>
                <td><ui.Badge text={b.estado} color={b.estado === "Anulada" ? "red" : "green"} /></td>
                {puede && <td>{b.estado === "Activa" && <button className="amg-btn ghost" title="Anular esta baja" onClick={() => { setMotivoAnular(""); setAnulando(b); }}><Ban size={14} /></button>}</td>}
              </tr>
            ))}
            {bajas === null && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Cargando...</td></tr>}
            {bajas !== null && filas.length === 0 && !error && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay bajas registradas.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>La baja se descuenta del stock del técnico: deja de contarle y ya no la puede vender. El stock del almacén no cambia, porque esa unidad ya había salido con la entrega.</div>

      {modal && <BajaModal db={db} ui={ui} inv={inv} onClose={() => setModal(false)} onGuardada={(b, tec) => {
        setModal(false);
        persist(addAudit(db, { userId: session.id, action: "Baja de inventario de técnico", record: b.consecutive, oldValue: "-", newValue: `${tec} · ${b.product_name} ×${b.quantity} · ${b.reason}` }));
        setMsg(`Baja ${b.consecutive} registrada: se le ${b.quantity === 1 ? "descontó 1 unidad" : `descontaron ${b.quantity} unidades`} de ${b.product_name} a ${tec}.`);
        setRecarga((n) => n + 1);
      }} />}
      {anulando && (
        <ui.ConfirmModal title={`Anular la baja ${anulando.consecutivo}`} confirmLabel={busy ? "Anulando..." : "Anular baja"} danger onConfirm={() => !busy && motivoAnular.trim() && anular()} onClose={() => setAnulando(null)}
          message={`La baja no se borra: queda anulada con su motivo y ${anulando.cantidad === 1 ? "la unidad vuelve" : "las unidades vuelven"} al stock de ${nombre(anulando.technicianId)}.`}>
          <label className="amg-label">Motivo de la anulación</label><input className="amg-input" value={motivoAnular} onChange={(e) => setMotivoAnular(e.target.value)} autoFocus />
        </ui.ConfirmModal>
      )}
    </div>
  );
}
