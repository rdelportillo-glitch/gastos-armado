import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, Copy, Check, AlertTriangle, Camera, ImagePlus, RefreshCw, X, Images } from "lucide-react";
import * as C from "./lib/cierre/rutasCierre";
import * as F from "./lib/cierre/fotosCierre";

/* ============================================================================
   CIERRE GUIADO (Mi ruta del día)
   El técnico responde preguntas y el sistema define la causal (lib/cierre/rutasCierre.js). No la puede escoger: si algo quedó mal, vuelve atrás y cambia la respuesta.
   A medida que avanza se piden las fotos, todas obligatorias: con la cámara (dentro de la página, sin galería), salvo los pantallazos de llamadas y cancelaciones,
   que van desde la galería. Lo que lleva queda guardado en el celular (lib/cierre/fotosCierre.js) para retomarlo.
============================================================================ */

const botonOpcion = { display: "block", width: "100%", textAlign: "left", padding: "12px 14px", marginBottom: 8, fontSize: 14, whiteSpace: "normal" };
const botonCamara = { border: "1px solid #fff", background: "transparent", color: "#fff", borderRadius: 8, padding: "12px 16px", fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" };
const FOTO_IPO = { key: "s.ipo", id: "ipo", producto: null, ...C.FOTOS.ipo };

// La cámara se abre dentro de la página: así no hay forma de escoger una foto de la galería.
function Camara({ titulo, selfie, onFoto, onClose }) {
  const video = useRef(null);
  const [lado, setLado] = useState(selfie ? "user" : "environment");
  const [error, setError] = useState("");
  const [lista, setLista] = useState(false);
  useEffect(() => {
    let vivo = true, flujo = null;
    setLista(false); setError("");
    const medios = navigator.mediaDevices;
    if (!medios || !medios.getUserMedia) { setError("Este navegador no deja usar la cámara. Abre la plataforma en Chrome o Safari."); return undefined; }
    medios.getUserMedia({ video: { facingMode: { ideal: lado }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
        flujo = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      })
      .catch((e) => vivo && setError(e && e.name === "NotAllowedError" ? "Falta el permiso de la cámara: actívalo en el navegador (candado junto a la dirección) y vuelve a intentar." : "No se pudo abrir la cámara. Cierra otras aplicaciones que la estén usando y vuelve a intentar."));
    return () => { vivo = false; if (flujo) flujo.getTracks().forEach((t) => t.stop()); };
  }, [lado]);
  const tomar = () => {
    const v = video.current, c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => b && onFoto(b), "image/jpeg", 0.92);
  };
  return createPortal(
    <div className="amg-camara" style={{ position: "fixed", inset: 0, zIndex: 10000, background: "#000", color: "#fff", display: "flex", flexDirection: "column", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ padding: "10px 14px", fontSize: 14, fontWeight: 600 }}>{titulo}</div>
      {error ? <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", lineHeight: 1.5 }}>{error}</div>
        : <video ref={video} autoPlay playsInline muted onLoadedMetadata={() => setLista(true)} style={{ flex: 1, minHeight: 0, width: "100%", objectFit: "contain" }} />}
      <div style={{ display: "flex", gap: 10, justifyContent: "space-between", alignItems: "center", padding: "12px 14px 18px" }}>
        <button type="button" style={botonCamara} onClick={onClose}><X size={16} /> Cancelar</button>
        <button type="button" className="amg-camara-tomar" disabled={!lista || !!error} onClick={tomar} style={{ ...botonCamara, background: "#fff", color: "#000", fontWeight: 700, opacity: lista && !error ? 1 : 0.4 }}><Camera size={18} /> Tomar foto</button>
        <button type="button" style={botonCamara} onClick={() => setLado((l) => (l === "user" ? "environment" : "user"))}><RefreshCw size={16} /> Girar</button>
      </div>
    </div>, document.body);
}

// La foto como está en el celular; si ya no está ahí (cierre retomado), la que está guardada en la nube.
function Miniatura({ path, onQuitar }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vivo = true, local = "";
    F.leerLocal(path).then(async (b) => {
      if (b) local = URL.createObjectURL(b);
      const u = local || (await F.enlacesDeFotos([path]).then((m) => m.get(path)).catch(() => ""));
      if (vivo) setUrl(u || "");
    });
    return () => { vivo = false; if (local) URL.revokeObjectURL(local); };
  }, [path]);
  return (
    <div className="amg-cierre-mini" style={{ position: "relative", width: 76, height: 76, borderRadius: 6, overflow: "hidden", border: "1px solid var(--border)", background: "var(--panel-2)" }}>
      {url ? <img src={url} alt="Foto tomada" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
      <button type="button" title="Quitar foto" onClick={onQuitar} style={{ position: "absolute", top: 2, right: 2, width: 22, height: 22, borderRadius: 11, border: 0, background: "rgba(0,0,0,0.65)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><X size={13} /></button>
    </div>
  );
}

// Un cierre deshecho se retoma con sus respuestas y sus fotos (no hay que volver a tomarlas).
function desdeCierre(rep) {
  const c = rep && !rep.done && rep.cierre;
  if (!c || c.version !== 2) return null;
  const fotos = {};
  (c.fotos || []).forEach((f) => { (fotos[f.clave] = fotos[f.clave] || []).push({ path: f.path, tomada: f.tomada, subida: true }); });
  return { respuestas: c.respuestas || [], datos: c.escritos || {}, textos: {}, fotos, importado: !!c.importado };
}

export const hayBorrador = (userId, day, servicio, rep) => !!(F.leerBorrador(userId, day, servicio) || desdeCierre(rep));

export function CierreGuiado({ grupo, causales, ui, day, userId, technicianId, previo, guardando, onGuardar, onClose }) {
  // Lo que ya llevaba: el borrador del celular o, si deshizo un cierre, lo que quedó guardado con él.
  const [b, setB] = useState(() => F.leerBorrador(userId, day, grupo.servicio) || desdeCierre(previo) || { respuestas: [], datos: {}, textos: {}, fotos: {}, importado: false });
  const [intento, setIntento] = useState(false);
  const [camara, setCamara] = useState(null);
  const [aviso, setAviso] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const cerrado = useRef(false);
  const { respuestas, datos, textos, fotos, importado } = b;
  useEffect(() => {
    if (cerrado.current) return;
    if (respuestas.length) F.guardarBorrador(userId, day, grupo.servicio, b); else F.borrarBorrador(userId, day, grupo.servicio);
  }, [b]);

  const estado = C.recorrer(respuestas, grupo.productos);
  const bloques = C.bloquesDe(estado, grupo.productos);
  const nodo = estado.nodo ? C.NODOS[estado.nodo] : null;
  const producto = estado.producto === null ? null : grupo.productos[estado.producto];
  const pendientes = bloques.filter((x, i) => C.faltantes(x.clave, datos[i]).length).length;
  const delPaso = estado.fotos ? [...estado.fotos, ...(estado.formato && importado ? [FOTO_IPO] : [])] : [];
  // Todas las fotos que pide el camino recorrido (la de IPO solo si marcó que hay un importado).
  const exigidas = [...estado.todas, ...(importado && estado.todas.some((f) => f.id === "formato") ? [FOTO_IPO] : [])];
  const ocupado = guardando || subiendo;

  const responder = (r) => { setB((x) => ({ ...x, respuestas: [...x.respuestas, r] })); setIntento(false); setAviso(""); };
  const atras = () => { setB((x) => ({ ...x, respuestas: x.respuestas.slice(0, -1), textos: {} })); setIntento(false); setAviso(""); }; // lo escrito y las fotos se conservan
  const continuar = () => { if (C.fotosFaltantes(delPaso, fotos).length) { setIntento(true); return; } responder("f"); };
  const poner = (i, id, v) => setB((x) => ({ ...x, datos: { ...x.datos, [i]: { ...(x.datos[i] || {}), [id]: v } }, textos: { ...x.textos, [i]: { ...(x.textos[i] || {}), diagnostico: undefined } } }));
  const ponerTexto = (i, id, v) => setB((x) => ({ ...x, textos: { ...x.textos, [i]: { ...(x.textos[i] || {}), [id]: v } } }));
  const marcarSubida = (path) => setB((x) => ({ ...x, fotos: Object.fromEntries(Object.entries(x.fotos).map(([k, l]) => [k, l.map((f) => (f.path === path ? { ...f, subida: true } : f))])) }));

  // La foto se guarda en el celular y se sube de una vez; si no hay señal, se sube al cerrar el servicio.
  const agregar = async (slot, origen) => {
    setAviso("");
    try {
      const blob = await F.comprimir(origen);
      const path = F.rutaFoto({ technicianId, day, servicio: grupo.servicio, key: slot.key });
      const enCelular = await F.guardarLocal(path, blob).then(() => true).catch(() => false);
      if (!enCelular) await F.subirFoto(path, blob); // sin dónde guardarla: tiene que subir ya
      setB((x) => ({ ...x, fotos: { ...x.fotos, [slot.key]: [...(x.fotos[slot.key] || []), { path, tomada: new Date().toISOString(), subida: !enCelular }] } }));
      if (enCelular) F.subirFoto(path, blob).then(() => marcarSubida(path)).catch(() => {});
    } catch (e) { setAviso(`No se pudo guardar la foto: ${e.message}`); }
  };
  const quitar = (key, path) => { F.borrarLocal(path); setB((x) => ({ ...x, fotos: { ...x.fotos, [key]: (x.fotos[key] || []).filter((f) => f.path !== path) } })); };

  const guardar = async () => {
    setAviso("");
    if (pendientes) { setIntento(true); return; }
    if (C.fotosFaltantes(exigidas, fotos).length) { setAviso("Falta alguna foto: vuelve atrás hasta el paso donde se pide."); return; }
    setSubiendo(true);
    const porSubir = exigidas.flatMap((s) => (fotos[s.key] || []).filter((f) => !f.subida).map((f) => ({ ...f, key: s.key })));
    try {
      for (const f of porSubir) {
        const blob = await F.leerLocal(f.path);
        if (!blob) { quitar(f.key, f.path); throw new Error("una foto ya no está en el celular; vuelve atrás y tómala de nuevo"); }
        await F.subirFoto(f.path, blob);
        marcarSubida(f.path);
      }
    } catch (e) { setSubiendo(false); setAviso(`No se pudieron subir las fotos (${e.message}). Quedan guardadas en el celular: toca «Cerrar servicio» cuando tengas internet.`); return; }
    cerrado.current = true; // al guardar se cierra la ventana: que no vuelva a escribir el borrador
    const ok = await onGuardar(C.armarCierre({ respuestas, bloques, datos, textos, causales, exigidas, fotos, importado }));
    if (ok) {
      F.borrarBorrador(userId, day, grupo.servicio);
      Object.values(fotos).flat().forEach((f) => F.borrarLocal(f.path));
    }
  };

  const tituloProducto = producto && <div style={{ padding: "6px 10px", background: "var(--panel-2)", borderRadius: 6, fontSize: 13, marginBottom: 10 }}>
    Producto {estado.producto + 1} de {grupo.productos.length}: <b>{producto.nombre}</b>{producto.n > 1 ? ` ×${producto.n}` : ""}
  </div>;
  const recomendaciones = (lista) => lista && <div style={{ fontSize: 12.5, background: "rgba(217,141,52,0.12)", borderRadius: 6, padding: "8px 10px", marginBottom: 10 }}><b>Con el cliente:</b>{lista.map((t) => <div key={t}>• {t}</div>)}</div>;

  return (
    <ui.Modal title={`Cerrar servicio ${grupo.servicio}`} width={560} onClose={() => { if (!ocupado && !camara) onClose(); }}
      footer={<>
        {respuestas.length > 0 && <button className="amg-btn amg-cierre-atras" disabled={ocupado} onClick={atras}><ChevronLeft size={14} /> Atrás</button>}
        <button className="amg-btn amg-cierre-salir" disabled={ocupado} title="Lo que llevas queda guardado en este celular" onClick={onClose}>Salir</button>
        {estado.fotos && <button className="amg-btn primary amg-cierre-continuar" onClick={continuar}>Continuar</button>}
        {estado.terminado && <button className="amg-btn primary amg-cierre-guardar" disabled={ocupado} onClick={guardar}>{subiendo && !guardando ? "Subiendo fotos..." : guardando ? "Guardando..." : "Cerrar servicio"}</button>}
      </>}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>{grupo.cliente || "-"} · {grupo.ciudad || "-"}</div>

      {nodo && (
        <div className="amg-cierre-pregunta" data-nodo={estado.nodo}>
          {respuestas.length === 0 && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10, lineHeight: 1.5 }}>Abre este cierre al llegar y ve respondiendo mientras trabajas: las fotos se piden en el momento. Lo que llevas queda guardado en el celular.</div>}
          {tituloProducto}
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, lineHeight: 1.35 }}>{nodo.pregunta}</div>
          {nodo.ayuda && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10, lineHeight: 1.5 }}>{nodo.ayuda}</div>}
          {estado.nodo === "producto" && grupo.productos.length - estado.producto > 1 && (
            <button className="amg-btn amg-cierre-todos" style={{ ...botonOpcion, borderColor: "var(--green)" }} onClick={() => responder("todos")}><Check size={14} /> Armé {estado.producto === 0 ? "todos los productos" : "los que faltan"} sin ninguna novedad</button>
          )}
          {nodo.opciones.map((o, i) => <button key={`${estado.nodo}-${i}`} className="amg-btn amg-cierre-opcion" style={botonOpcion} onClick={() => responder(i)}>{o.texto}</button>)}
        </div>
      )}

      {estado.fotos && (
        <div className="amg-cierre-fotopaso">
          {tituloProducto}
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>{delPaso.every((f) => f.galeria) ? "Adjunta el pantallazo" : "Toma las fotos"}</div>
          {recomendaciones(estado.consejos)}
          {estado.formato && <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, marginBottom: 10 }}>
            <input type="checkbox" className="amg-cierre-importado" checked={importado} onChange={(e) => setB((x) => ({ ...x, importado: e.target.checked }))} /> Alguno de los productos es importado (tiene IPO)
          </label>}
          {delPaso.map((slot) => {
            const tomadas = fotos[slot.key] || [], falta = intento && !tomadas.length;
            return (
              <div key={slot.key} className="amg-cierre-foto" data-foto={slot.key} style={{ border: `1px solid ${falta ? "var(--red)" : "var(--border)"}`, borderRadius: 8, padding: 10, marginBottom: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{tomadas.length > 0 && <Check size={14} color="var(--green)" />} {slot.titulo} *</div>
                {slot.producto && estado.producto === null && <div style={{ fontSize: 12.5 }}>{slot.producto}</div>}
                {slot.ayuda && <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{slot.ayuda}</div>}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 8 }}>
                  {tomadas.map((f) => <Miniatura key={f.path} path={f.path} onQuitar={() => quitar(slot.key, f.path)} />)}
                  {slot.galeria ? (
                    <label className="amg-btn" style={{ cursor: "pointer", padding: "10px 14px" }}>
                      <ImagePlus size={15} /> {tomadas.length ? "Otro pantallazo" : "Adjuntar de la galería"}
                      <input type="file" accept="image/*" className="amg-cierre-galeria" style={{ display: "none" }} onChange={(e) => { const file = e.target.files && e.target.files[0]; e.target.value = ""; if (file) agregar(slot, file); }} />
                    </label>
                  ) : (
                    <button type="button" className="amg-btn amg-cierre-camara" style={{ padding: "10px 14px" }} onClick={() => setCamara(slot)}><Camera size={15} /> {tomadas.length ? "Otra foto" : "Tomar foto"}</button>
                  )}
                </div>
              </div>
            );
          })}
          {intento && C.fotosFaltantes(delPaso, fotos).length > 0 && <div className="amg-alert danger"><AlertTriangle size={14} /> Todas las fotos son obligatorias.</div>}
        </div>
      )}

      {estado.terminado && bloques.map((x, i) => {
        const info = C.CAUSALES[x.clave], d = datos[i] || {}, falta = new Set(C.faltantes(x.clave, d).map((c) => c.id));
        return (
          <div key={i} className="amg-cierre-bloque" style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{x.productos.map((p) => `${p.nombre}${p.n > 1 ? ` ×${p.n}` : ""}`).join(", ")}</div>
            <div style={{ margin: "4px 0 10px" }}><span style={{ fontSize: 12 }}>Causal: </span><b className="amg-cierre-causal" style={{ color: info.hecho ? "var(--green)" : "var(--accent)" }}>{C.nombreCausal(x.clave, causales)}</b></div>
            {info.campos.map((c) => (
              <div key={c.id} style={{ marginBottom: 8 }}>
                <label className="amg-label" style={intento && falta.has(c.id) ? { color: "var(--red)" } : undefined}>{c.label}{c.requerido ? " *" : ""}</label>
                {c.tipo === "varios" ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {c.opciones.map((op) => {
                      const on = (d[c.id] || []).includes(op);
                      return <button key={op} type="button" className={`amg-btn amg-cierre-tipo ${on ? "primary" : ""}`} style={{ padding: "4px 10px", fontSize: 12.5 }} onClick={() => poner(i, c.id, on ? d[c.id].filter((y) => y !== op) : [...(d[c.id] || []), op])}>{op}</button>;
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
            {recomendaciones(info.cliente)}
            <label className="amg-label">Diagnóstico (puedes completarlo)</label>
            <textarea className="amg-textarea amg-cierre-diagnostico" rows={3} value={textos[i]?.diagnostico ?? C.diagnosticoDe(x, d)} onChange={(e) => ponerTexto(i, "diagnostico", e.target.value)} />
            <label className="amg-label" style={{ marginTop: 6 }}>Solución</label>
            <textarea className="amg-textarea amg-cierre-solucion" rows={2} value={textos[i]?.solucion ?? info.solucion} onChange={(e) => ponerTexto(i, "solucion", e.target.value)} />
          </div>
        );
      })}
      {estado.terminado && intento && pendientes > 0 && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> Llena los datos marcados con *.</div>}
      {aviso && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {aviso}</div>}
      {camara && <Camara titulo={camara.producto ? `${camara.titulo} · ${camara.producto}` : camara.titulo} selfie={camara.selfie} onClose={() => setCamara(null)} onFoto={(blob) => { const slot = camara; setCamara(null); agregar(slot, blob); }} />}
    </ui.Modal>
  );
}

// Las fotos de un cierre, para revisarlas.
export function FotosCierre({ servicio, cierre, ui, onClose }) {
  const [urls, setUrls] = useState(null);
  const [error, setError] = useState("");
  const fotos = (cierre && cierre.fotos) || [];
  useEffect(() => { F.enlacesDeFotos(fotos.map((f) => f.path)).then(setUrls).catch((e) => { setError(e.message); setUrls(new Map()); }); }, [cierre]);
  return (
    <ui.Modal title={`Fotos del servicio ${servicio}`} width={720} onClose={onClose} footer={<button className="amg-btn" onClick={onClose}>Cerrar</button>}>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> No se pudieron cargar las fotos: {error}</div>}
      {!urls && <div style={{ color: "var(--text-faint)" }}>Cargando fotos...</div>}
      <div className="amg-cierre-galeria-ver" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {urls && fotos.map((f) => (
          <a key={f.path} href={urls.get(f.path) || undefined} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "var(--text)", textDecoration: "none" }}>
            <img src={urls.get(f.path) || ""} alt={f.titulo} style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)" }} />
            <div style={{ fontWeight: 600 }}>{f.titulo}</div>
            <div style={{ color: "var(--text-dim)" }}>{[f.producto, f.tomada ? new Date(f.tomada).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }) : "", f.galeria ? "de la galería" : ""].filter(Boolean).join(" · ")}</div>
          </a>
        ))}
      </div>
    </ui.Modal>
  );
}

// Lo que quedó del cierre: causal, diagnóstico y solución de cada producto (con botón para copiar) y sus fotos.
export function ResultadoCierre({ servicio, cierre, ui }) {
  const [copiado, setCopiado] = useState("");
  const [ver, setVer] = useState(false);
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
  const n = (cierre.fotos || []).length;
  return (
    <div className="amg-ruta-cierre" style={{ marginTop: 10, padding: 10, borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--panel-2)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontWeight: 700, flex: 1 }}>Resultado del cierre</span>
        {n > 0 && <button className="amg-btn amg-ver-fotos" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setVer(true)}><Images size={13} /> Ver fotos ({n})</button>}
      </div>
      {[...grupos.values()].map((g, i) => (
        <div key={i} style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{g.productos.join(", ")}</div>
          {fila(`c${i}`, "Causal", g.causal)}
          {fila(`d${i}`, "Diagnóstico", g.diagnostico)}
          {fila(`s${i}`, "Solución", g.solucion)}
        </div>
      ))}
      {ver && <FotosCierre servicio={servicio} cierre={cierre} ui={ui} onClose={() => setVer(false)} />}
    </div>
  );
}
