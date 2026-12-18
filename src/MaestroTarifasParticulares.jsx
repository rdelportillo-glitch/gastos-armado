import { useState, useEffect, useMemo } from "react";
import { AlertTriangle, Check, Save, Plus, Pencil, Trash2, Download } from "lucide-react";
import * as T from "./lib/tarifas";
import * as maestrosApi from "./lib/maestrosApi";

/* ============================================================================
   MAESTROS → TARIFAS PARTICULARES
   Cuánto se le cobra a un cliente particular por línea, sublínea y tamaño. Arranca con las mismas líneas y sublíneas
   de Jamar (Productos de armado → Complejidad por línea) y se pueden agregar, renombrar y quitar aquí sin tocar las
   de Jamar. Programación lo cruza al crear un servicio Particular. Solo el administrador guarda.
============================================================================ */

const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };
const cop = (v) => `$${Number(v).toLocaleString("es-CO")}`;
const malo = (v) => v !== "" && v !== null && v !== undefined && !(Number.isFinite(Number(v)) && Number(v) >= 0);

export default function MaestroTarifasParticulares({ db, persist, addAudit, session, ui }) {
  const esAdmin = session.role === "admin";
  const [filas, setFilas] = useState(null);
  const [original, setOriginal] = useState("[]");
  const [reglas, setReglas] = useState([]);
  const [q, setQ] = useState("");
  const [lineaQ, setLineaQ] = useState("");
  const [soloSinValor, setSoloSinValor] = useState(false);
  const [modal, setModal] = useState(null); // { tipo: "fila", fila? } | { tipo: "renombrar" }
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.all([T.cargarTarifas(), maestrosApi.fetchAll("assembly_complexity", "line,subline", "id")]).then(([t, r]) => {
      if (!vivo) return;
      setReglas(r);
      setOriginal(JSON.stringify(t.filas));
      if (t.guardado) { setFilas(t.filas); return; }
      // Primera vez: se traen las líneas y sublíneas de Jamar, listas para ponerles valor.
      const x = T.agregarDeJamar(t.filas, r);
      setFilas(x.filas);
      if (x.nuevas) setMsg(`Se trajeron las líneas y sublíneas de Jamar (${x.nuevas}). Pon los valores y pulsa Guardar.`);
    }).catch((e) => { if (vivo) { setError(`No se pudo leer el tarifario: ${e.message}`); setFilas([]); } });
    return () => { vivo = false; };
  }, []);

  const lineas = useMemo(() => T.lineasDe(filas || []), [filas]);
  const dobles = useMemo(() => T.repetidas(filas || []), [filas]);
  if (!filas) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const cambiado = JSON.stringify(filas) !== original;
  const invalido = dobles.size > 0 || filas.some((f) => malo(f.valor));
  const sinPrecio = filas.filter((f) => T.sinValor(f.valor)).length;
  const t = T.plano(q);
  const visibles = filas.filter((f) => (!lineaQ || T.plano(f.linea) === T.plano(lineaQ)) && (!soloSinValor || T.sinValor(f.valor)) && (!t || T.plano(`${f.linea} ${f.sublinea} ${f.tamano}`).includes(t)));

  const aplicar = (nuevas) => { setFilas(nuevas); setMsg(""); setError(""); };
  const editar = (id, campo, v) => aplicar(filas.map((f) => (f.id === id ? { ...f, [campo]: v } : f)));
  const otroTamano = (f) => { const i = filas.findIndex((x) => x.id === f.id); aplicar([...filas.slice(0, i + 1), T.nuevaFila(f.linea, f.sublinea, T.tamanoLibre(filas, f.linea, f.sublinea)), ...filas.slice(i + 1)]); };
  const quitar = (f) => {
    if (!window.confirm(`¿Quitar del tarifario ${f.linea} · ${f.sublinea}${f.tamano ? ` · ${f.tamano}` : ""}${T.sinValor(f.valor) ? "" : ` (${cop(f.valor)})`}?\n\nLas órdenes ya programadas conservan su valor. Se aplica al pulsar Guardar.`)) return;
    aplicar(filas.filter((x) => x.id !== f.id));
  };
  const traerDeJamar = () => {
    const x = T.agregarDeJamar(filas, reglas);
    aplicar(x.filas);
    setMsg(x.nuevas ? `Se agregaron las sublíneas de Jamar que faltaban (${x.nuevas}). Pulsa Guardar.` : "Ya están todas las líneas y sublíneas de Jamar.");
  };
  const guardar = async () => {
    setGuardando(true); setError(""); setMsg("");
    try {
      await T.guardarTarifas(filas, session.id);
      persist(addAudit(db, { userId: session.id, action: "Cambio en tarifas de particulares", record: `${filas.length} tarifas`, oldValue: "-", newValue: `${filas.length - sinPrecio} con valor, ${sinPrecio} sin valor` }));
      const orden = T.ordenar(filas);
      setFilas(orden); setOriginal(JSON.stringify(orden));
      setMsg("Tarifario guardado. Programación ya lo usa en los servicios particulares.");
    } catch (e) { setError(`No se pudo guardar: ${e.message}`); }
    setGuardando(false);
  };

  return (
    <div className="amg-tarifas">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 10, ...okBox }}><Check size={15} /> {msg}</div>}
      <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 12, lineHeight: 1.6 }}>
        Valor por unidad que se le cobra a un cliente particular según línea, sublínea y tamaño. Al programar un servicio <b>Particular</b> se piden esos datos y se cruza el valor.
        Usa <b>Único</b> si la sublínea tiene un solo precio; si cambia según el tamaño, agrega Pequeño, Mediano y Grande con «+ Tamaño». Los cambios aquí no modifican las líneas de Jamar.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <input className="amg-input amg-tar-buscar" style={{ width: 230 }} placeholder="Buscar línea, sublínea o tamaño..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="amg-select amg-tar-linea" style={{ width: 200 }} value={lineaQ} onChange={(e) => setLineaQ(e.target.value)}>
          <option value="">Todas las líneas</option>{lineas.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <label style={{ fontSize: 12.5, display: "flex", gap: 5, alignItems: "center" }}><input type="checkbox" checked={soloSinValor} onChange={(e) => setSoloSinValor(e.target.checked)} /> Solo sin valor ({sinPrecio})</label>
        {esAdmin && <span style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="amg-btn amg-tar-jamar" title="Agrega las líneas y sublíneas de Jamar que falten" onClick={traerDeJamar}><Download size={13} /> Traer de Jamar</button>
          <button type="button" className="amg-btn amg-tar-renombrar" disabled={!filas.length} onClick={() => setModal({ tipo: "renombrar" })}><Pencil size={13} /> Cambiar nombre</button>
          <button type="button" className="amg-btn amg-tar-nueva" onClick={() => setModal({ tipo: "fila" })}><Plus size={13} /> Nueva tarifa</button>
          <button type="button" className="amg-btn primary amg-tar-guardar" disabled={!cambiado || invalido || guardando} onClick={guardar}><Save size={13} /> {guardando ? "Guardando..." : "Guardar"}</button>
        </span>}
      </div>
      {dobles.size > 0 && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> Hay tarifas repetidas (misma línea, sublínea y tamaño), marcadas en rojo. Cambia el tamaño o quita una para poder guardar.</div>}
      {esAdmin && cambiado && !msg && <div style={{ fontSize: 12, color: "var(--accent)", marginBottom: 8 }}>Hay cambios sin guardar.</div>}
      <div className="amg-card" style={{ overflow: "auto", maxHeight: "calc(100vh - 330px)" }}>
        <table className="amg-table compact amg-tab-tarifas">
          <thead><tr><th>Línea</th><th>Sublínea</th><th style={{ width: 180 }}>Tamaño</th><th style={{ width: 160, textAlign: "right" }}>Valor a cobrar</th><th style={{ width: 130 }}></th></tr></thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.id} data-fila={`${f.linea}|${f.sublinea}|${f.tamano}`} style={dobles.has(f.id) ? { background: "rgba(200,60,50,0.1)" } : undefined}>
                <td>{f.linea}</td><td>{f.sublinea}</td>
                <td><SelectTamano className="amg-tar-tamano" disabled={!esAdmin} value={f.tamano} onChange={(v) => editar(f.id, "tamano", v)} /></td>
                <td style={{ textAlign: "right" }}><input type="number" min="0" className="amg-input amg-tar-valor" style={{ width: 130, textAlign: "right", borderColor: malo(f.valor) ? "var(--red)" : undefined }} disabled={!esAdmin} value={f.valor ?? ""} placeholder="Sin valor" onChange={(e) => editar(f.id, "valor", e.target.value)} /></td>
                <td style={{ whiteSpace: "nowrap" }}>{esAdmin && <>
                  <button type="button" className="amg-btn ghost amg-tar-otro" style={{ padding: "2px 6px", fontSize: 11.5 }} title={T.tamanoLibre(filas, f.linea, f.sublinea) ? "Agregar otro tamaño de esta sublínea" : "Ya tiene los cuatro tamaños"} disabled={!T.tamanoLibre(filas, f.linea, f.sublinea)} onClick={() => otroTamano(f)}><Plus size={11} /> Tamaño</button>
                  <button type="button" className="amg-btn ghost amg-tar-editar" style={{ padding: 4 }} title="Editar" onClick={() => setModal({ tipo: "fila", fila: f })}><Pencil size={13} /></button>
                  <button type="button" className="amg-btn ghost amg-tar-quitar" style={{ padding: 4 }} title="Quitar" onClick={() => quitar(f)}><Trash2 size={13} color="var(--red)" /></button>
                </>}</td>
              </tr>
            ))}
            {visibles.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{filas.length ? "Sin resultados con ese filtro." : "El tarifario está vacío."}</td></tr>}
          </tbody>
        </table>
      </div>

      {modal && modal.tipo === "fila" && <FilaModal ui={ui} filas={filas} fila={modal.fila} onClose={() => setModal(null)} onOk={(d) => {
        aplicar(T.ordenar(modal.fila ? filas.map((f) => (f.id === modal.fila.id ? { ...f, ...d } : f)) : [...filas, T.nuevaFila(d.linea, d.sublinea, d.tamano, d.valor)]));
        setModal(null); setQ(""); setSoloSinValor(false); if (lineaQ) setLineaQ(d.linea);
      }} />}
      {modal && modal.tipo === "renombrar" && <RenombrarModal ui={ui} filas={filas} inicial={lineaQ} onClose={() => setModal(null)} onOk={(nuevas) => { aplicar(T.ordenar(nuevas)); setLineaQ(""); setModal(null); }} />}
    </div>
  );
}

// Lista de tamaños. Un tamaño escrito antes de que existiera la lista sigue apareciendo hasta que se cambie.
function SelectTamano({ value, onChange, className, disabled }) {
  const anterior = !T.TAMANOS.includes(value);
  return (
    <select className={`amg-select ${className}`} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>
      {T.TAMANOS.map((x) => <option key={x} value={x}>{x}</option>)}
      {anterior && <option value={value}>{value} (anterior)</option>}
    </select>
  );
}

function FilaModal({ ui, filas, fila, onClose, onOk }) {
  const [f, setF] = useState(() => ({ linea: fila?.linea || "", sublinea: fila?.sublinea || "", tamano: T.tamanoNormal(fila?.tamano), valor: fila?.valor ?? "" }));
  const lineas = T.lineasDe(filas), sublineas = f.linea ? T.sublineasDe(filas, f.linea) : [];
  const repetida = f.linea.trim() && f.sublinea.trim() && filas.some((x) => x.id !== fila?.id && T.clave(x) === T.clave(f));
  const ok = () => {
    // Si el nombre ya existe con otra ortografía, se usa el que está.
    const linea = lineas.find((l) => T.plano(l) === T.plano(f.linea)) || f.linea.trim();
    const sublinea = T.sublineasDe(filas, linea).find((s) => T.plano(s) === T.plano(f.sublinea)) || f.sublinea.trim();
    onOk({ linea, sublinea, tamano: f.tamano, valor: f.valor });
  };
  return (
    <ui.Modal title={fila ? "Editar tarifa" : "Nueva tarifa"} onClose={onClose} width={520}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary amg-tar-aceptar" disabled={!f.linea.trim() || !f.sublinea.trim() || !!repetida || malo(f.valor)} onClick={ok}>{fila ? "Aplicar" : "Agregar"}</button></>}>
      <div style={{ display: "grid", gap: 10 }}>
        <div><label className="amg-label">Línea *</label><input className="amg-input amg-tar-m-linea" list="amg-tar-lineas" value={f.linea} onChange={(e) => setF({ ...f, linea: e.target.value })} placeholder="Elige una o escribe una nueva" />
          <datalist id="amg-tar-lineas">{lineas.map((l) => <option key={l} value={l} />)}</datalist></div>
        <div><label className="amg-label">Sublínea *</label><input className="amg-input amg-tar-m-sublinea" list="amg-tar-sublineas" value={f.sublinea} onChange={(e) => setF({ ...f, sublinea: e.target.value })} placeholder="Elige una o escribe una nueva" />
          <datalist id="amg-tar-sublineas">{sublineas.map((l) => <option key={l} value={l} />)}</datalist></div>
        <div><label className="amg-label">Tamaño</label><SelectTamano className="amg-tar-m-tamano" value={f.tamano} onChange={(v) => setF({ ...f, tamano: v })} /></div>
        <div><label className="amg-label">Valor a cobrar</label><input type="number" min="0" className="amg-input amg-tar-m-valor" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></div>
        {repetida && <div className="amg-alert danger"><AlertTriangle size={14} /> Ya existe esa línea, sublínea y tamaño.</div>}
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Queda aplicado cuando pulses Guardar en el tarifario.</div>
      </div>
    </ui.Modal>
  );
}

// Cambia el nombre de una línea, o de una sublínea dentro de su línea, en todas sus tarifas.
function RenombrarModal({ ui, filas, inicial, onClose, onOk }) {
  const lineas = T.lineasDe(filas);
  const [linea, setLinea] = useState(inicial || "");
  const [sublinea, setSublinea] = useState("");
  const [nombre, setNombre] = useState("");
  const campo = sublinea ? "sublinea" : "linea";
  const toca = (f) => T.plano(f.linea) === T.plano(linea) && (!sublinea || T.plano(f.sublinea) === T.plano(sublinea));
  const n = linea ? filas.filter(toca).length : 0;
  const nuevas = () => filas.map((f) => (toca(f) ? { ...f, [campo]: nombre.trim().replace(/\s+/g, " ") } : f));
  const choca = linea && nombre.trim() && T.repetidas(nuevas()).size > T.repetidas(filas).size;
  return (
    <ui.Modal title="Cambiar nombre de línea o sublínea" onClose={onClose} width={520}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary amg-tar-aceptar" disabled={!linea || !nombre.trim() || !!choca} onClick={() => onOk(nuevas())}>Cambiar en {n} tarifa(s)</button></>}>
      <div style={{ display: "grid", gap: 10 }}>
        <div><label className="amg-label">Línea *</label><select className="amg-select amg-tar-r-linea" value={linea} onChange={(e) => { setLinea(e.target.value); setSublinea(""); }}><option value="">Seleccionar...</option>{lineas.map((l) => <option key={l} value={l}>{l}</option>)}</select></div>
        <div><label className="amg-label">Sublínea (vacío = cambiar el nombre de la línea)</label><select className="amg-select amg-tar-r-sublinea" value={sublinea} disabled={!linea} onChange={(e) => setSublinea(e.target.value)}><option value="">La línea completa</option>{(linea ? T.sublineasDe(filas, linea) : []).map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        <div><label className="amg-label">Nombre nuevo *</label><input className="amg-input amg-tar-r-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
        {choca && <div className="amg-alert danger"><AlertTriangle size={14} /> Con ese nombre quedarían tarifas repetidas.</div>}
      </div>
    </ui.Modal>
  );
}
