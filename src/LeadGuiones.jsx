import { useState, useEffect } from "react";
import { AlertTriangle, Check, Plus, Save } from "lucide-react";
import { PASOS_GUION, porDefecto, guardarGuiones, cuentasDePago } from "./lib/guiones";

/* Guiones de la conversación y respuestas a objeciones (Comercial → Leads → Guiones). Solo el administrador guarda.
   Las objeciones son también las opciones de «¿Por qué no quiso el servicio?»: se desactivan, no se borran. */

const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };

export default function LeadGuiones({ guiones, datosPago, catalogoSubido, session, db, persist, addAudit, onGuardado }) {
  const esAdmin = session.role === "admin";
  const copia = () => ({ web: guiones.web || "", catalogo: guiones.catalogo || "", cuentas: guiones.cuentas || "", pasos: { ...guiones.pasos }, objeciones: guiones.objeciones.map((o) => ({ ...o })) });
  const [g, setG] = useState(copia);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const automaticas = cuentasDePago(null, datosPago); // las de Instalación de TV → Configuración
  // Si los guiones terminan de cargar con la pestaña ya abierta, se muestran los guardados.
  useEffect(() => { setG(copia()); }, [guiones]);
  const cambiado = JSON.stringify(g) !== JSON.stringify(copia());
  const titulos = g.objeciones.map((o) => o.titulo.trim().toLowerCase()).filter(Boolean);
  const repetido = new Set(titulos).size !== titulos.length;

  const paso = (k, v) => { setG({ ...g, pasos: { ...g.pasos, [k]: v } }); setMsg(""); };
  const obj = (id, cambios) => { setG({ ...g, objeciones: g.objeciones.map((o) => (o.id === id ? { ...o, ...cambios } : o)) }); setMsg(""); };
  const guardar = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      await guardarGuiones(g, session.id);
      persist(addAudit(db, { userId: session.id, action: "Cambio en guiones de leads comerciales", record: "guiones", oldValue: "-", newValue: `${g.objeciones.length} objeciones` }));
      const limpio = { web: g.web.trim(), catalogo: g.catalogo.trim(), cuentas: (g.cuentas || "").trim(), pasos: g.pasos, objeciones: g.objeciones.filter((o) => o.titulo.trim()) };
      setG(limpio); onGuardado(limpio); setMsg("Guiones guardados.");
    } catch (e) { setError(`No se pudieron guardar: ${e.message}`); }
    setBusy(false);
  };

  return (
    <div className="amg-guiones">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 10, ...okBox }}><Check size={15} /> {msg}</div>}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <span style={{ fontSize: 12, color: "var(--text-faint)", flex: "1 1 320px", lineHeight: 1.6 }}>Se completan solos con los datos del cliente: {"{nombre} {asesor} {ciudad} {departamento} {direccion} {recibe} {cuentas} {productos} {valor} {saldo} {pagado} {orden} {fecha} {web} {catalogo} {servicio} {anticipo} {objetivo} {agenda} {tecnico} {estado} {detalle}"}.</span>
        {esAdmin && <button type="button" className="amg-btn primary amg-gu-guardar" disabled={!cambiado || busy || repetido} onClick={guardar}><Save size={13} /> {busy ? "Guardando..." : "Guardar guiones"}</button>}
      </div>
      {repetido && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> Hay dos objeciones con el mismo nombre.</div>}
      <div className="amg-card" style={{ padding: 14, marginBottom: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
        <div><label className="amg-label">Página web ({"{web}"})</label><input className="amg-input amg-gu-web" disabled={!esAdmin} value={g.web} placeholder="https://..." onChange={(e) => { setG({ ...g, web: e.target.value }); setMsg(""); }} />
          {!g.web.trim() && <div style={{ fontSize: 11.5, color: "var(--accent)", marginTop: 3 }}>Sin página web, ese renglón no sale en los mensajes.</div>}</div>
        <div><label className="amg-label">Enlace del catálogo ({"{catalogo}"})</label><input className="amg-input amg-gu-catalogo" disabled={!esAdmin} value={g.catalogo} placeholder={catalogoSubido || "https://..."} onChange={(e) => { setG({ ...g, catalogo: e.target.value }); setMsg(""); }} />
          <div style={{ fontSize: 11.5, color: catalogoSubido || g.catalogo.trim() ? "var(--text-faint)" : "var(--accent)", marginTop: 3 }}>{g.catalogo.trim() ? "Se usa este enlace." : catalogoSubido ? "Vacío = se usa el catálogo PDF cargado en Instalación de TV." : "No hay catálogo cargado: súbelo en Instalación de TV → Configuración o pega un enlace."}</div></div>
      </div>
      <div className="amg-card" style={{ padding: 14, marginBottom: 12 }}>
        <label className="amg-label">Cuentas y llaves para el pago ({"{cuentas}"})</label>
        <textarea className="amg-textarea amg-gu-cuentas" rows={5} disabled={!esAdmin} value={g.cuentas} placeholder={automaticas || "Cuentas y llaves para el pago:\n• Banco · tipo y número de cuenta · titular\n• Llave: ..."} onChange={(e) => { setG({ ...g, cuentas: e.target.value }); setMsg(""); }} />
        <div style={{ fontSize: 11.5, color: g.cuentas.trim() || automaticas ? "var(--text-faint)" : "var(--accent)", marginTop: 3 }}>{g.cuentas.trim() ? "Sale tal como está escrito en los mensajes de confirmación y de cobro." : automaticas ? "Vacío = se usan las que se ven en gris, tomadas de Instalación de TV → Configuración → Datos de pago. Escribe aquí solo si quieres cambiarlas o agregar otras." : "Sin las cuentas, los mensajes de confirmación y de cobro salen sin datos para pagar."}</div>
      </div>
      <div className="amg-card" style={{ padding: 14, marginBottom: 12 }}>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Conversación, del saludo al cierre</div>
        {PASOS_GUION.map((p) => (
          <div key={p.key} style={{ marginBottom: 8 }}>
            <label className="amg-label">{p.titulo}</label>
            <textarea className="amg-textarea" data-guion-edit={p.key} rows={2} disabled={!esAdmin} value={g.pasos[p.key]} onChange={(e) => paso(p.key, e.target.value)} />
            {esAdmin && g.pasos[p.key] !== porDefecto().pasos[p.key] && <button type="button" className="amg-btn ghost" style={{ fontSize: 11, padding: "1px 6px" }} onClick={() => paso(p.key, porDefecto().pasos[p.key])}>Volver al texto original</button>}
          </div>
        ))}
      </div>
      <div className="amg-card" style={{ padding: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8, flexWrap: "wrap" }}>
          <b>Objeciones y cómo responderlas</b>
          {esAdmin && <button type="button" className="amg-btn amg-gu-nueva" onClick={() => { setG({ ...g, objeciones: [...g.objeciones, { id: `o${Date.now().toString(36)}`, titulo: "", texto: "", activo: true }] }); setMsg(""); }}><Plus size={13} /> Nueva objeción</button>}
        </div>
        {g.objeciones.map((o) => (
          <div key={o.id} className="amg-gu-objecion" style={{ borderTop: "1px solid var(--border)", padding: "8px 0", opacity: o.activo === false ? 0.55 : 1 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4, flexWrap: "wrap" }}>
              <input className="amg-input amg-gu-titulo" style={{ width: 280 }} disabled={!esAdmin} placeholder="Nombre de la objeción" value={o.titulo} onChange={(e) => obj(o.id, { titulo: e.target.value })} />
              <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" disabled={!esAdmin} checked={o.activo !== false} onChange={(e) => obj(o.id, { activo: e.target.checked })} /> Activa</label>
            </div>
            <textarea className="amg-textarea amg-gu-texto" rows={2} disabled={!esAdmin} placeholder="Respuesta sugerida" value={o.texto} onChange={(e) => obj(o.id, { texto: e.target.value })} />
          </div>
        ))}
      </div>
    </div>
  );
}
