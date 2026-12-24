import { useState } from "react";
import { ChevronLeft, Copy, Check, AlertTriangle } from "lucide-react";
import * as C from "./lib/cierre/rutasCierre";

/* ============================================================================
   CIERRE GUIADO (Mi ruta del día)
   El técnico responde preguntas y el sistema define la causal de Extreme (lib/cierre/rutasCierre.js). No la puede escoger:
   si algo quedó mal, vuelve atrás y cambia la respuesta.
============================================================================ */

const botonOpcion = { display: "block", width: "100%", textAlign: "left", padding: "12px 14px", marginBottom: 8, fontSize: 14, whiteSpace: "normal" };

export function CierreGuiado({ grupo, causales, ui, guardando, onGuardar, onClose }) {
  const [respuestas, setRespuestas] = useState([]);
  const [datos, setDatos] = useState({});
  const [textos, setTextos] = useState({});
  const [fotos, setFotos] = useState(false);
  const [intento, setIntento] = useState(false);
  const estado = C.recorrer(respuestas, grupo.productos);
  const bloques = C.bloquesDe(estado, grupo.productos);
  const nodo = estado.nodo ? C.NODOS[estado.nodo] : null;
  const producto = estado.producto === null ? null : grupo.productos[estado.producto];
  const pendientes = bloques.filter((b, i) => C.faltantes(b.clave, datos[i]).length).length;
  const hayEvidencias = bloques.some((b) => C.CAUSALES[b.clave].evidencias.length);

  const responder = (r) => { setRespuestas((x) => [...x, r]); setIntento(false); };
  const atras = () => { setRespuestas((x) => x.slice(0, -1)); setTextos({}); setFotos(false); setIntento(false); }; // lo escrito se conserva
  // Con respuestas ya dadas, un toque fuera de la ventana no las bota sin preguntar.
  const salir = () => { if (!guardando && (!respuestas.length || window.confirm("¿Salir sin cerrar el servicio? Se pierden las respuestas."))) onClose(); };
  const poner = (i, id, v) => { setDatos((d) => ({ ...d, [i]: { ...(d[i] || {}), [id]: v } })); setTextos((t) => ({ ...t, [i]: { ...(t[i] || {}), diagnostico: undefined } })); };
  const guardar = () => {
    if (pendientes || (hayEvidencias && !fotos)) { setIntento(true); return; }
    onGuardar(C.armarCierre({ respuestas, bloques, datos, textos, causales }));
  };

  return (
    <ui.Modal title={`Cerrar servicio ${grupo.servicio}`} width={560} onClose={salir}
      footer={<>
        {respuestas.length > 0 && <button className="amg-btn amg-cierre-atras" disabled={guardando} onClick={atras}><ChevronLeft size={14} /> Atrás</button>}
        <button className="amg-btn" disabled={guardando} onClick={salir}>Cancelar</button>
        {estado.terminado && <button className="amg-btn primary amg-cierre-guardar" disabled={guardando} onClick={guardar}>{guardando ? "Guardando..." : "Cerrar servicio"}</button>}
      </>}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>{grupo.cliente || "-"} · {grupo.ciudad || "-"}</div>

      {nodo && (
        <div className="amg-cierre-pregunta" data-nodo={estado.nodo}>
          {producto && <div style={{ padding: "6px 10px", background: "var(--panel-2)", borderRadius: 6, fontSize: 13, marginBottom: 10 }}>
            Producto {estado.producto + 1} de {grupo.productos.length}: <b>{producto.nombre}</b>{producto.n > 1 ? ` ×${producto.n}` : ""}
          </div>}
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, lineHeight: 1.35 }}>{nodo.pregunta}</div>
          {nodo.ayuda && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10, lineHeight: 1.5 }}>{nodo.ayuda}</div>}
          {estado.nodo === "producto" && grupo.productos.length - estado.producto > 1 && (
            <button className="amg-btn amg-cierre-todos" style={{ ...botonOpcion, borderColor: "var(--green)" }} onClick={() => responder("todos")}><Check size={14} /> Armé {estado.producto === 0 ? "todos los productos" : "los que faltan"} sin ninguna novedad</button>
          )}
          {nodo.opciones.map((o, i) => <button key={`${estado.nodo}-${i}`} className="amg-btn amg-cierre-opcion" style={botonOpcion} onClick={() => responder(i)}>{o.texto}</button>)}
        </div>
      )}

      {estado.terminado && bloques.map((b, i) => {
        const info = C.CAUSALES[b.clave], d = datos[i] || {}, falta = new Set(C.faltantes(b.clave, d).map((c) => c.id));
        return (
          <div key={i} className="amg-cierre-bloque" style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{b.productos.map((p) => `${p.nombre}${p.n > 1 ? ` ×${p.n}` : ""}`).join(", ")}</div>
            <div style={{ margin: "4px 0 10px" }}><span style={{ fontSize: 12 }}>Causal: </span><b className="amg-cierre-causal" style={{ color: info.hecho ? "var(--green)" : "var(--accent)" }}>{C.nombreCausal(b.clave, causales)}</b></div>
            {info.campos.map((c) => (
              <div key={c.id} style={{ marginBottom: 8 }}>
                <label className="amg-label" style={intento && falta.has(c.id) ? { color: "var(--red)" } : undefined}>{c.label}{c.requerido ? " *" : ""}</label>
                {c.tipo === "varios" ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {c.opciones.map((op) => {
                      const on = (d[c.id] || []).includes(op);
                      return <button key={op} type="button" className={`amg-btn amg-cierre-tipo ${on ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12.5 }} onClick={() => poner(i, c.id, on ? d[c.id].filter((x) => x !== op) : [...(d[c.id] || []), op])}>{op}</button>;
                    })}
                  </div>
                ) : c.tipo === "numero" ? (
                  <input type="number" min={c.min || 0} className="amg-input" data-campo={c.id} style={{ width: 120 }} value={d[c.id] || ""} onChange={(e) => poner(i, c.id, e.target.value)} />
                ) : (
                  <textarea className="amg-textarea" data-campo={c.id} rows={c.id === "detalle" ? 2 : 1} value={d[c.id] || ""} onChange={(e) => poner(i, c.id, e.target.value)} />
                )}
              </div>
            ))}
            {(d.tipos || []).includes("Daño que causé al armar") && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> Repórtalo ya a tu coordinador, antes de salir de la casa.</div>}
            {info.cliente && <div style={{ fontSize: 12.5, background: "rgba(217,141,52,0.12)", borderRadius: 6, padding: "8px 10px", marginBottom: 8 }}><b>Con el cliente:</b>{info.cliente.map((t) => <div key={t}>• {t}</div>)}</div>}
            {info.evidencias.length > 0 && <div style={{ fontSize: 12.5, marginBottom: 8 }}><b>Fotos que van en Extreme:</b>{info.evidencias.map((t) => <div key={t}>• {t}</div>)}</div>}
            <label className="amg-label">Diagnóstico (se escribe en Extreme; puedes completarlo)</label>
            <textarea className="amg-textarea amg-cierre-diagnostico" rows={3} value={textos[i]?.diagnostico ?? C.diagnosticoDe(b, d)} onChange={(e) => setTextos((t) => ({ ...t, [i]: { ...(t[i] || {}), diagnostico: e.target.value } }))} />
            <label className="amg-label" style={{ marginTop: 6 }}>Solución</label>
            <textarea className="amg-textarea amg-cierre-solucion" rows={2} value={textos[i]?.solucion ?? info.solucion} onChange={(e) => setTextos((t) => ({ ...t, [i]: { ...(t[i] || {}), solucion: e.target.value } }))} />
          </div>
        );
      })}
      {estado.terminado && hayEvidencias && (
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, color: intento && !fotos ? "var(--red)" : undefined }}>
          <input type="checkbox" className="amg-cierre-fotos" checked={fotos} onChange={(e) => setFotos(e.target.checked)} /> Ya tomé las fotos de la lista
        </label>
      )}
      {estado.terminado && intento && (pendientes > 0 || (hayEvidencias && !fotos)) && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {pendientes > 0 ? "Llena los datos marcados con *." : "Confirma que tomaste las fotos."}</div>}
    </ui.Modal>
  );
}

// Lo que quedó del cierre, para pasarlo a Extreme: causal, diagnóstico y solución de cada producto, con botón para copiar.
export function DatosExtreme({ cierre }) {
  const [copiado, setCopiado] = useState("");
  const copiar = async (clave, texto) => { try { await navigator.clipboard.writeText(texto); setCopiado(clave); setTimeout(() => setCopiado(""), 2000); } catch (e) { setCopiado(""); } };
  // Productos con lo mismo (causal, diagnóstico y solución) se muestran juntos.
  const grupos = new Map();
  (cierre.items || []).forEach((x) => {
    const k = `${x.causal}|${x.diagnostico}|${x.solucion}`, g = grupos.get(k) || { ...x, productos: [] };
    g.productos.push(`${x.producto}${x.cantidad > 1 ? ` ×${x.cantidad}` : ""}`); grupos.set(k, g);
  });
  const fila = (clave, titulo, valor) => (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 4 }}>
      <div style={{ flex: 1 }}><span style={{ color: "var(--text-dim)" }}>{titulo}: </span><b>{valor}</b></div>
      <button className="amg-btn ghost amg-copiar" style={{ padding: "2px 8px", fontSize: 11.5 }} onClick={() => copiar(clave, valor)}>{copiado === clave ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar</>}</button>
    </div>
  );
  return (
    <div className="amg-ruta-extreme" style={{ marginTop: 10, padding: 10, borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--panel-2)" }}>
      <div style={{ fontWeight: 700 }}>Para cerrar en Extreme</div>
      <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>Fuente: ARMADO · Tipo de solución: CASA</div>
      {[...grupos.values()].map((g, i) => (
        <div key={i} style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{g.productos.join(", ")}</div>
          {fila(`c${i}`, "Causal", g.causal)}
          {fila(`d${i}`, "Diagnóstico", g.diagnostico)}
          {fila(`s${i}`, "Solución", g.solucion)}
        </div>
      ))}
    </div>
  );
}
