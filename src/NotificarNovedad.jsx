import { useState } from "react";
import { Check, Copy, MessageCircle, Plus, X } from "lucide-react";
import * as N from "./lib/notificacionNovedad";
import { numerosDeTelefono, urlWsp, telefonoWsp } from "./lib/whatsapp";

// Bloque de la ventana de auditoría (causales con novedad): si el técnico no le escribió al cliente, se le envía la notificación desde aquí.
// El estado vive en la ventana (value / onChange) porque se guarda junto con la auditoría.
export const notificacionInicial = (g) => ({
  notifico: "", enviado: false, piezas: [N.piezaVacia()],
  producto: (g.productos || []).filter((x) => !/^\d+$/.test(x)).join(", "),
  telefono: numerosDeTelefono(g.telefono).find((t) => /^3\d{9}$/.test(t)) || "",
});

export default function NotificarNovedad({ g, agente, ui, value: v, onChange }) {
  const [copiado, setCopiado] = useState(false);
  const [errorCopia, setErrorCopia] = useState("");
  const set = (cambios) => onChange({ ...v, ...cambios });
  const setPieza = (i, cambios) => set({ piezas: v.piezas.map((p, j) => (j === i ? { ...p, ...cambios } : p)) });
  const celulares = numerosDeTelefono(g.telefono).filter((t) => /^3\d{9}$/.test(t));
  const lista = v.piezas.some(N.piezaLista);
  const incompleta = v.piezas.some((p) => !N.piezaLista(p) && Object.values(p).some((x) => x.trim()));
  const destino = telefonoWsp(v.telefono);
  const mensaje = N.mensajeNotificacion({ tipo: g.tipo, cliente: g.cliente, agente, producto: v.producto, fecha: ui.fmtDate(g.dia), piezas: v.piezas });
  const copiar = async () => {
    setErrorCopia("");
    try { await navigator.clipboard.writeText(mensaje); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }
    catch (e) { setErrorCopia("No se pudo copiar. Selecciona el texto del mensaje y cópialo."); }
  };
  return (
    <div className="amg-notificar" style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 14, fontSize: 13, lineHeight: 1.6 }}>
      <b>Notificación al cliente</b>
      <div style={{ margin: "4px 0 6px" }}>¿El técnico le escribió al cliente por WhatsApp con la novedad y la línea de servicio?</div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        {[["si", "Sí le escribió"], ["no", "No le escribió"]].map(([val, txt]) => (
          <label key={val} style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="radio" name="tecnico-notifico" checked={v.notifico === val} onChange={() => set({ notifico: val })} /> {txt}</label>
        ))}
      </div>
      {v.notifico === "no" && (
        <div style={{ marginTop: 10 }}>
          <div className="amg-alert warn" style={{ display: "block", marginBottom: 10 }}>
            <b>Pídale autorización:</b> “¿Me autoriza a escribirle a su WhatsApp? Le envío el detalle y la línea de servicio.”<br />
            No prometa un cambio ni una fecha, ni diga “eso vino mal de fábrica”. La línea es solo WhatsApp: no le diga que llame.
          </div>
          <label className="amg-label">Producto</label>
          <input className="amg-input amg-notif-producto" style={{ width: "100%", marginBottom: 8 }} value={v.producto} placeholder="Ej.: cama doble" onChange={(e) => set({ producto: e.target.value })} />
          <label className="amg-label">Piezas con novedad (la pieza y qué tiene son obligatorios)</label>
          {v.piezas.map((p, i) => (
            <div key={i} className="amg-notif-pieza" style={{ display: "grid", gridTemplateColumns: "1.3fr 0.8fr 0.7fr 1.6fr 28px", gap: 6, marginBottom: 6 }}>
              <input className="amg-input" placeholder="Pieza" value={p.pieza} onChange={(e) => setPieza(i, { pieza: e.target.value })} />
              <input className="amg-input" placeholder="N° pieza" value={p.numero} onChange={(e) => setPieza(i, { numero: e.target.value })} />
              <input className="amg-input" placeholder="Cantidad" value={p.cantidad} onChange={(e) => setPieza(i, { cantidad: e.target.value })} />
              <input className="amg-input" placeholder="Qué tiene: rayada, partida, falta..." value={p.detalle} onChange={(e) => setPieza(i, { detalle: e.target.value })} />
              {v.piezas.length > 1 ? <button type="button" className="amg-btn ghost" style={{ padding: 0 }} title="Quitar pieza" onClick={() => set({ piezas: v.piezas.filter((_, j) => j !== i) })}><X size={14} /></button> : <span />}
            </div>
          ))}
          <button type="button" className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 12, marginBottom: 10 }} onClick={() => set({ piezas: [...v.piezas, N.piezaVacia()] })}><Plus size={13} /> Otra pieza</button>
          {incompleta && <div style={{ fontSize: 11.5, color: "var(--red)", marginBottom: 8 }}>Hay una pieza incompleta: no sale en el mensaje hasta que escribas la pieza y qué tiene.</div>}
          {lista && (<>
            <label className="amg-label">Mensaje</label>
            <textarea className="amg-textarea amg-notif-mensaje" rows={11} readOnly value={mensaje} style={{ marginBottom: 8 }} />
            <label className="amg-label">Celular del cliente</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
              {celulares.length > 1
                ? <select className="amg-select amg-notif-telefono" style={{ width: 170 }} value={v.telefono} onChange={(e) => set({ telefono: e.target.value })}>{celulares.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                : <input className="amg-input amg-notif-telefono" style={{ width: 170 }} placeholder="3001234567" value={v.telefono} onChange={(e) => set({ telefono: e.target.value })} />}
              {destino
                ? <a className="amg-btn primary amg-notif-wsp" style={{ textDecoration: "none" }} href={urlWsp(destino, mensaje)} target="_blank" rel="noreferrer" onClick={() => set({ enviado: true })}><MessageCircle size={14} /> Enviar por WhatsApp</a>
                : <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Escribe el celular para abrir WhatsApp.</span>}
              <button type="button" className="amg-btn amg-notif-copiar" onClick={copiar}>{copiado ? <Check size={14} /> : <Copy size={14} />} {copiado ? "Copiado" : "Copiar mensaje"}</button>
            </div>
            {errorCopia && <div style={{ fontSize: 11.5, color: "var(--red)", marginBottom: 6 }}>{errorCopia}</div>}
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" className="amg-notif-enviado" checked={v.enviado} onChange={(e) => set({ enviado: e.target.checked })} /> Ya le envié la notificación</label>
          </>)}
        </div>
      )}
      {v.notifico && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Queda registrado en el comentario cuando guardes la auditoría.</div>}
    </div>
  );
}
