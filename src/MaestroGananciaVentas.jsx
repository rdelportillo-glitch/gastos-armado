import { useState, useEffect } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { AlertTriangle, Check, Save } from "lucide-react";
import { cargarCatalogo, guardarPrecio, fmtCOP } from "./lib/ventas";
import { cargarCostos, guardarCostos } from "./lib/tablero/datosTablero";
import * as X from "./lib/tablero/tableroVentas";

/* ============================================================================
   MAESTROS → GANANCIA DE VENTAS
   Con qué se calcula la ganancia de Biver en los productos del módulo de Ventas: precio de venta, comisión del técnico,
   costo por unidad y si esa comisión ya va dentro del costo o se resta aparte. Precio y comisión son los mismos de
   Ventas → Precios y comisiones. Solo el administrador guarda.
============================================================================ */

const pct = (v) => `${(v * 100).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const num = (v) => (v === "" || v === null || v === undefined ? 0 : Number(v));
const malo = (v) => v !== "" && v !== undefined && v !== null && !(Number.isFinite(Number(v)) && Number(v) >= 0);

export default function MaestroGananciaVentas({ db, persist, addAudit, session }) {
  const esAdmin = session.role === "admin";
  const [filas, setFilas] = useState(null); // productos con precio de venta: { id, nombre, precio, comision, active }
  const [original, setOriginal] = useState([]);
  const [cfg, setCfg] = useState({ porDefecto: "", productos: {}, comisionAparte: {}, particularesPct: 60 });
  const [guardada, setGuardada] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.all([cargarCatalogo(), cargarCostos()]).then(([catalogo, costos]) => {
      if (!vivo) return;
      const nombre = new Map((db.products || []).map((p) => [p.id, p.name]));
      const lista = catalogo.map((c) => ({ id: c.product_id, nombre: nombre.get(c.product_id) || "Producto sin nombre", precio: String(Number(c.unit_price) || 0), comision: String(Number(c.commission) || 0), active: !!c.active }))
        .sort((a, b) => Number(b.active) - Number(a.active) || a.nombre.localeCompare(b.nombre, "es"));
      setFilas(lista); setOriginal(lista); setCfg(costos); setGuardada(costos);
    }).catch((e) => { if (vivo) { setError(`No se pudo leer la configuración: ${e.message}`); setFilas([]); } });
    return () => { vivo = false; };
  }, []);

  if (!filas) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const cambiarFila = (id, campo, v) => { setFilas((l) => l.map((f) => (f.id === id ? { ...f, [campo]: v } : f))); setMsg(""); };
  const cambiarCfg = (grupo, id, v) => { setCfg((c) => ({ ...c, [grupo]: { ...c[grupo], [id]: v } })); setMsg(""); };
  const preciosCambiados = filas.filter((f) => { const o = original.find((x) => x.id === f.id); return o && (o.precio !== f.precio || o.comision !== f.comision); });
  const cambiado = preciosCambiados.length > 0 || (guardada && JSON.stringify(cfg) !== JSON.stringify(guardada));
  const pctMalo = !(Number(cfg.particularesPct) >= 0 && Number(cfg.particularesPct) <= 100) || cfg.particularesPct === "";
  const invalido = pctMalo || malo(cfg.porDefecto) || Object.values(cfg.productos).some(malo) || filas.some((f) => malo(f.precio) || malo(f.comision));

  const guardar = async () => {
    setGuardando(true); setError(""); setMsg("");
    try {
      await guardarCostos(cfg, session.id);
      for (const f of preciosCambiados) await guardarPrecio({ productId: f.id, unitPrice: f.precio, commission: f.comision, active: f.active, userId: session.id });
      const detalle = filas.map((f) => `${f.nombre}: precio ${num(f.precio)}, comisión ${num(f.comision)}, costo ${X.costoDe(cfg, f.id, f.nombre)}${X.comisionAparteDe(cfg, f.id, f.nombre) ? " (comisión aparte)" : ""}`).join("; ");
      persist(addAudit(db, { userId: session.id, action: "Cambio en el cálculo de ganancia de ventas", record: `${filas.length} productos`, oldValue: "-", newValue: detalle.slice(0, 480) }));
      setOriginal(filas); setGuardada(cfg); setMsg("Guardado. El tablero de ventas y ganancia ya calcula con estos valores.");
    } catch (e) { setError(`No se pudo guardar: ${e.message}`); }
    setGuardando(false);
  };

  const th = { textAlign: "right" };
  const entrada = { width: 100, textAlign: "right" };
  return (
    <div className="amg-ganancia">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 10, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}

      <div className="amg-card" style={{ padding: 14, marginBottom: 12, fontSize: 12.5, lineHeight: 1.7 }}>
        <b>Cómo se calcula la ganancia de Biver por cada unidad vendida</b><br />
        Comisión <b>incluida en el costo</b>: ganancia = venta − costo.<br />
        Comisión <b>se resta aparte</b>: ganancia = venta − costo − comisión del técnico.
      </div>

      <div className="amg-card amg-gv-particulares" style={{ padding: 14, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12.5 }}>
        <b>Servicios particulares (Leads y cotizaciones)</b> · ganancia de Biver sobre lo cobrado por el servicio
        <input type="number" min="0" max="100" className="amg-input amg-gv-pct" style={{ width: 80, textAlign: "right" }} disabled={!esAdmin} value={cfg.particularesPct ?? ""} onChange={(e) => { setCfg((c) => ({ ...c, particularesPct: e.target.value })); setMsg(""); }} /> %
        {pctMalo && <span style={{ color: "var(--red)" }}>Escribe un porcentaje entre 0 y 100.</span>}
        <span style={{ color: "var(--text-faint)" }}>Cuentan los servicios efectivos, programados (no cancelados) y pagados del todo. La instalación de TV y los insumos que lleve el lead no se repiten aquí: suman en sus fuentes.</span>
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <div style={{ padding: "12px 14px 0", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b>Productos en venta</b>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
            Costo por defecto <input type="number" min="0" className="amg-input amg-costo-defecto" style={entrada} disabled={!esAdmin} value={cfg.porDefecto === null ? "" : cfg.porDefecto} placeholder={String(X.COSTO_DEFECTO)} onChange={(e) => { setCfg({ ...cfg, porDefecto: e.target.value }); setMsg(""); }} />
            {esAdmin && <button type="button" className="amg-btn primary amg-guardar-ganancia" disabled={!cambiado || invalido || guardando} onClick={guardar}><Save size={13} /> {guardando ? "Guardando..." : "Guardar"}</button>}
          </span>
        </div>
        <TablaOrdenable className="amg-table amg-tab-ganancia" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Producto</th><th style={th}>Precio de venta</th><th style={th}>Comisión técnico</th><th style={th}>Costo por unidad</th><th>La comisión</th><th style={th}>Ganancia Biver por unidad</th><th style={th}>Margen</th></tr></thead>
          <tbody>
            {filas.map((f) => {
              const costo = X.costoDe(cfg, f.id, f.nombre), aparte = X.comisionAparteDe(cfg, f.id, f.nombre);
              const ganancia = num(f.precio) - costo - (aparte ? num(f.comision) : 0);
              return (
                <tr key={f.id} data-producto={f.id}>
                  <td>{f.nombre}{!f.active && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-faint)" }}>(fuera de venta)</span>}</td>
                  <td style={th}><input type="number" min="0" className="amg-input amg-gv-precio" style={entrada} disabled={!esAdmin} value={f.precio} onChange={(e) => cambiarFila(f.id, "precio", e.target.value)} /></td>
                  <td style={th}><input type="number" min="0" className="amg-input amg-gv-comision" style={entrada} disabled={!esAdmin} value={f.comision} onChange={(e) => cambiarFila(f.id, "comision", e.target.value)} /></td>
                  <td style={th}><input type="number" min="0" className="amg-input amg-gv-costo" style={entrada} disabled={!esAdmin} value={cfg.productos[f.id] ?? ""} placeholder={String(X.costoDe({ ...cfg, productos: {} }, f.id, f.nombre))} onChange={(e) => cambiarCfg("productos", f.id, e.target.value)} /></td>
                  <td><select className="amg-select amg-gv-modo" style={{ width: 190 }} disabled={!esAdmin} value={aparte ? "aparte" : "incluida"} onChange={(e) => cambiarCfg("comisionAparte", f.id, e.target.value === "aparte")}>
                    <option value="incluida">Incluida en el costo</option><option value="aparte">Se resta aparte</option>
                  </select></td>
                  <td className="amg-mono amg-gv-ganancia" style={{ ...th, fontWeight: 700, color: ganancia < 0 ? "var(--red)" : "inherit" }}>{fmtCOP(ganancia)}</td>
                  <td className="amg-mono" style={th}>{num(f.precio) > 0 ? pct(ganancia / num(f.precio)) : "-"}</td>
                </tr>
              );
            })}
            {filas.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay productos con precio de venta. Se configuran en Ventas → Precios y comisiones.</td></tr>}
          </tbody>
        </TablaOrdenable>
        <div style={{ padding: "8px 14px 12px", fontSize: 11.5, color: "var(--text-faint)", lineHeight: 1.6 }}>
          Precio y comisión son los mismos de Ventas → Precios y comisiones: cambiarlos aquí cambia el precio de venta de los técnicos.
          El costo y el tratamiento de la comisión se aplican a todos los períodos del tablero; la venta y la comisión de cada venta ya hecha no cambian.
          Un costo en blanco toma el valor que se ve en gris.
        </div>
      </div>
    </div>
  );
}
