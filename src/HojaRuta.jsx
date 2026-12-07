// Comercial → Hoja de ruta: se ve como la del plan (frentes × fases), el administrador la edita y cualquiera con acceso la exporta a PDF.
import { useState, useEffect } from "react";
import { Check, AlertTriangle, Pencil, Save, Plus, X, Download } from "lucide-react";
import { cargarHojaRuta, guardarHojaRuta, celdaKey, ESTADOS, estadoDe, resumenEstados, textoResumen } from "./lib/hojaRuta";
import { generarHojaRutaPdf } from "./lib/hojaRutaPdf";
import { hoyLocal } from "./lib/finalizarDia";

const LINEA = "2px dashed var(--accent)";
const COLOR_ESTADO = { Pendiente: "gray", "En curso": "amber", Hecho: "green" };
const FONDO_ESTADO = { "En curso": "rgba(217,141,52,0.14)", Hecho: "rgba(63,157,110,0.14)" };
const CAJA = { border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px", textAlign: "center", fontSize: 12.5, height: "100%", minHeight: 52, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", whiteSpace: "pre-wrap" };

export default function HojaRuta({ db, persist, addAudit, session, ui }) {
  const puedeEditar = session.role === "admin";
  const [datos, setDatos] = useState(null); // { hoja, guardada, actualizada }
  const [borrador, setBorrador] = useState(null); // copia en edición
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { cargarHojaRuta().then(setDatos).catch((e) => setError(`No se pudo cargar la hoja de ruta: ${e.message}`)); }, []);

  if (!datos) return error ? <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div> : <div style={{ color: "var(--text-faint)" }}>Cargando hoja de ruta...</div>;

  const editando = !!borrador;
  const h = borrador || datos.hoja;
  const cambiar = (p) => setBorrador((b) => ({ ...b, ...p }));
  const cambiarEn = (lista, id, p) => cambiar({ [lista]: h[lista].map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const nuevoId = (prefijo) => `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  const editar = () => { setError(""); setMsg(""); setBorrador(JSON.parse(JSON.stringify(datos.hoja))); };
  const cancelar = () => {
    if (JSON.stringify(borrador) !== JSON.stringify(datos.hoja) && !window.confirm("Hay cambios sin guardar. ¿Descartarlos?")) return;
    setBorrador(null); setError("");
  };
  const quitar = (lista, item) => {
    const delItem = (k) => (lista === "fases" ? k.endsWith(`|${item.id}`) : k.startsWith(`${item.id}|`));
    const conTexto = Object.entries(h.celdas).some(([k, v]) => delItem(k) && String(v).trim());
    if (conTexto && !window.confirm(`¿Quitar ${lista === "fases" ? "la fase" : "el frente"} "${item.nombre || "sin nombre"}" y lo que tiene escrito?`)) return;
    cambiar({
      [lista]: h[lista].filter((x) => x.id !== item.id),
      celdas: Object.fromEntries(Object.entries(h.celdas).filter(([k]) => !delItem(k))),
      estados: Object.fromEntries(Object.entries(h.estados).filter(([k]) => !delItem(k))),
      ...(lista === "fases" && h.corte.fase === item.id ? { corte: { ...h.corte, fase: "" } } : {}),
    });
  };

  const guardar = async () => {
    setOcupado(true); setError(""); setMsg("");
    try {
      // Una casilla que quedó vacía pierde su marca.
      const hoja = { ...borrador, estados: Object.fromEntries(Object.entries(borrador.estados).filter(([k, e]) => e !== "Pendiente" && estadoDe(borrador, k))) };
      const actualizada = await guardarHojaRuta(hoja, session.id);
      setDatos({ hoja, guardada: true, actualizada });
      setBorrador(null);
      setMsg("Hoja de ruta guardada.");
      persist(addAudit(db, { userId: session.id, action: "Hoja de ruta comercial actualizada", record: hoja.titulo || "Hoja de ruta", oldValue: textoResumen(datos.hoja), newValue: textoResumen(hoja) }));
    } catch (e) { setError(`No se pudo guardar: ${e.message}`); }
    setOcupado(false);
  };

  const exportar = async () => {
    setOcupado(true); setError(""); setMsg("");
    try { (await generarHojaRutaPdf(datos.hoja, ui.fmtDate(hoyLocal()))).save(`hoja_de_ruta_comercial_${hoyLocal()}.pdf`); }
    catch (e) { setError(`No se pudo generar el PDF: ${e.message}`); }
    setOcupado(false);
  };

  const conCorte = (faseId) => (h.corte.fase === faseId ? { borderRight: LINEA } : {});

  return (
    <div className="amg-hoja-ruta">
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      {!datos.guardada && !editando && <div className="amg-alert" style={{ background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}><AlertTriangle size={14} /> Todavía no hay una hoja de ruta guardada.{puedeEditar ? " Pulsa Editar para armarla." : " La crea el administrador."}</div>}

      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start", marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            {editando ? (
              <>
                <input className="amg-input amg-hr-titulo" style={{ width: "100%", fontWeight: 700, marginBottom: 6 }} placeholder="Título" value={h.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} />
                <input className="amg-input amg-hr-subtitulo" style={{ width: "100%" }} placeholder="Subtítulo (periodo que cubre)" value={h.subtitulo} onChange={(e) => cambiar({ subtitulo: e.target.value })} />
              </>
            ) : (
              <>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{h.titulo}</div>
                {h.subtitulo && <div style={{ fontSize: 12.5, color: "var(--text-dim)" }}>{h.subtitulo}</div>}
              </>
            )}
          </div>
          {editando ? (
            <>
              <button className="amg-btn" disabled={ocupado} onClick={cancelar}>Cancelar</button>
              <button className="amg-btn primary amg-hr-guardar" disabled={ocupado} onClick={guardar}><Save size={14} /> {ocupado ? "Guardando..." : "Guardar"}</button>
            </>
          ) : (
            <>
              {puedeEditar && <button className="amg-btn amg-hr-editar" onClick={editar}><Pencil size={14} /> Editar</button>}
              <button className="amg-btn primary amg-hr-pdf" disabled={ocupado} onClick={exportar}><Download size={14} /> Exportar PDF</button>
            </>
          )}
        </div>

        {!editando && (
          <div className="amg-hr-resumen" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            {["Hecho", "En curso", "Pendiente"].map((e) => <ui.Badge key={e} text={`${e}: ${resumenEstados(h)[e]}`} color={COLOR_ESTADO[e]} />)}
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 150 + h.fases.length * 150, tableLayout: "fixed" }}>
            <colgroup><col style={{ width: 150 }} />{h.fases.map((f) => <col key={f.id} />)}</colgroup>
            <thead>
              <tr>
                <th />
                {h.fases.map((f) => (
                  <th key={f.id} className="amg-hr-fase" style={{ padding: 4, verticalAlign: "stretch", ...conCorte(f.id) }}>
                    <div style={{ ...CAJA, background: "var(--panel-2)" }}>
                      {editando ? (
                        <>
                          <input className="amg-input" style={{ width: "100%", textAlign: "center", fontWeight: 700, marginBottom: 4 }} placeholder="Periodo" value={f.nombre} onChange={(e) => cambiarEn("fases", f.id, { nombre: e.target.value })} />
                          <input className="amg-input" style={{ width: "100%", textAlign: "center" }} placeholder="Etapa" value={f.etapa} onChange={(e) => cambiarEn("fases", f.id, { etapa: e.target.value })} />
                          {h.fases.length > 1 && <button className="amg-btn amg-hr-quitar-fase" style={{ marginTop: 4, padding: "1px 6px", fontSize: 11 }} onClick={() => quitar("fases", f)}><X size={11} /> Quitar fase</button>}
                        </>
                      ) : (
                        <>
                          <div style={{ fontWeight: 700 }}>{f.nombre}</div>
                          <div style={{ fontWeight: 400, color: "var(--text-dim)" }}>{f.etapa}</div>
                        </>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {h.frentes.map((r) => (
                <tr key={r.id} className="amg-hr-frente">
                  <td style={{ padding: 4, fontWeight: 700, fontSize: 12.5, verticalAlign: "middle" }}>
                    {editando ? (
                      <>
                        <input className="amg-input amg-hr-nombre-frente" style={{ width: "100%", fontWeight: 700 }} placeholder="Frente de trabajo" value={r.nombre} onChange={(e) => cambiarEn("frentes", r.id, { nombre: e.target.value })} />
                        {h.frentes.length > 1 && <button className="amg-btn amg-hr-quitar-frente" style={{ marginTop: 4, padding: "1px 6px", fontSize: 11 }} onClick={() => quitar("frentes", r)}><X size={11} /> Quitar frente</button>}
                      </>
                    ) : r.nombre}
                  </td>
                  {h.fases.map((f) => {
                    const k = celdaKey(r.id, f.id);
                    const estado = estadoDe(h, k);
                    return (
                      <td key={f.id} style={{ padding: 4, height: 1, ...conCorte(f.id) }}>
                        {editando ? (
                          <>
                            <textarea className="amg-input amg-hr-celda" data-celda={k} rows={3} style={{ width: "100%", resize: "vertical", textAlign: "center", fontSize: 12.5 }} value={h.celdas[k] || ""} onChange={(e) => cambiar({ celdas: { ...h.celdas, [k]: e.target.value } })} />
                            <select className="amg-select amg-hr-estado" data-estado={k} aria-label="Estado" style={{ width: "100%", marginTop: 3, padding: "2px 4px", fontSize: 11.5, background: FONDO_ESTADO[estado] }} disabled={!estado} value={estado || "Pendiente"} onChange={(e) => cambiar({ estados: { ...h.estados, [k]: e.target.value } })}>
                              {ESTADOS.map((x) => <option key={x} value={x}>{x}</option>)}
                            </select>
                          </>
                        ) : (
                          <div className="amg-hr-casilla" data-celda={k} style={{ ...CAJA, gap: 4, ...(FONDO_ESTADO[estado] ? { background: FONDO_ESTADO[estado] } : {}) }}>
                            <div>{h.celdas[k] || ""}</div>
                            {estado && <ui.Badge text={estado} color={COLOR_ESTADO[estado]} />}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editando ? (
          <div style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <button className="amg-btn amg-hr-mas-frente" onClick={() => cambiar({ frentes: [...h.frentes, { id: nuevoId("r"), nombre: "" }] })}><Plus size={13} /> Frente</button>
            <button className="amg-btn amg-hr-mas-fase" onClick={() => cambiar({ fases: [...h.fases, { id: nuevoId("f"), nombre: "", etapa: "" }] })}><Plus size={13} /> Fase</button>
            <div>
              <label className="amg-label">Línea de decisión después de</label>
              <select className="amg-select amg-hr-corte" style={{ width: 200 }} value={h.corte.fase} onChange={(e) => cambiar({ corte: { ...h.corte, fase: e.target.value } })}>
                <option value="">Sin línea</option>
                {h.fases.map((f) => <option key={f.id} value={f.id}>{f.nombre || "Fase sin nombre"}</option>)}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 260 }}>
              <label className="amg-label">Texto de la línea</label>
              <input className="amg-input amg-hr-corte-texto" style={{ width: "100%" }} value={h.corte.texto} onChange={(e) => cambiar({ corte: { ...h.corte, texto: e.target.value } })} />
            </div>
          </div>
        ) : (
          <>
            {h.corte.fase && h.corte.texto && <div style={{ marginTop: 10, textAlign: "center", fontSize: 12.5, fontWeight: 700 }}><span style={{ color: "var(--accent)" }}>◆</span> {h.corte.texto}</div>}
            {datos.actualizada && <div style={{ marginTop: 10, fontSize: 11.5, color: "var(--text-faint)" }}>Último cambio: {ui.fmtDate(hoyLocal(new Date(datos.actualizada)))}</div>}
          </>
        )}
      </div>
    </div>
  );
}
