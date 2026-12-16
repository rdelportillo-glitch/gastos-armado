import { useState, useEffect, useMemo } from "react";
import { Plus, Pencil, Ban, Send, AlertTriangle, Save, MessageCircle, Download } from "lucide-react";
import * as X from "./lib/tv/particulares";
import * as T from "./lib/tv/tvData";
import TvLista from "./TvLista";
import { useEstrato, TarifaEstrato, avisoEstrato } from "./TvEstrato";
import { locate } from "./lib/asignacion/engine.js";
import { valorACobrar, descuentoAlCliente, DESCUENTO_CLIENTE } from "./lib/tv/tvCobro";
import * as P from "./lib/programacion/progData";
import { loadMasters, isRouteTech } from "./lib/asignacion/data";
import { telefonoWsp, urlWsp } from "./lib/whatsapp";

/* ============================================================================
   INSTALACIÓN DE TV → PARTICULARES
   Clientes que no vienen de Jamar: se programa la instalación con su propio consecutivo (INSTV-0001) y el servicio entra a Asignación y Carga como cualquier
   otro; la instalación queda aceptada en Ejecución y cobro (el técnico la registra desde su usuario) y entra a Conciliación.
============================================================================ */

const FILTROS = ["Por asignar", "En ruta", "Realizada", "No realizada", "Sin enviar", "Cancelada"];

export default function Particulares({ cfg, db, session, canEdit, ui, persist, addAudit, onMsg, onChanged }) {
  const [datos, setDatos] = useState(null); // { ordenes, ofertas }
  const [masters, setMasters] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("");
  const [form, setForm] = useState(null); // null | {} | { order, offer }
  const [cancelar, setCancelar] = useState(null);
  const [busy, setBusy] = useState("");

  const recargar = async () => {
    try { setDatos(await X.listarParticulares()); setError(""); }
    catch (e) { setDatos((d) => d || { ordenes: [], ofertas: new Map() }); setError(/company|column|relation/i.test(e.message) ? `${e.message}. ${X.FALTA_SQL}` : e.message); }
  };
  useEffect(() => {
    recargar();
    loadMasters().then(setMasters).catch((e) => setError(`No se pudieron cargar las listas de departamentos y barrios: ${e.message}`));
  }, []);

  const tecnicos = useMemo(() => Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name])), [db.technicians]);
  const hoy = ui.todayISO();
  const filas = useMemo(() => ((datos && datos.ordenes) || []).map((o) => {
    const offer = datos.ofertas.get(String(o.service_number)) || null;
    const est = X.estadoParticular(o, offer, db.services);
    const tec = X.tecnicoDeServicios(db.services, o);
    return { order: o, offer, est, fecha: (offer && offer.fecha_prog) || o.scheduled_date, tecnico: tecnicos[(offer && offer.tecnico_id) || (tec && tec.id)] || "", apoyo: (tec && tec.apoyo) || "" };
  }), [datos, db.services, tecnicos]);
  const vis = filas.filter((r) => (!filtro || r.est.clave === filtro)
    && (!q.trim() || `${r.order.service_number} ${r.order.customer_name} ${r.order.phone || ""} ${r.order.customer_document || ""} ${r.order.address} ${r.order.city}`.toLowerCase().includes(q.trim().toLowerCase())));
  const cuenta = (c) => filas.filter((r) => r.est.clave === c).length;

  // Guarda los servicios (con su auditoría) y, si se eligió técnico, los deja en Carga con él.
  const guardarServicios = async ({ order, services, tecnicoId, apoyoId, fecha, accion, detalle }) => {
    let lista = services, extra = "";
    if (tecnicoId) {
      const tech = db.technicians.find((t) => t.id === tecnicoId);
      const helper = apoyoId ? db.technicians.find((t) => t.id === apoyoId) : null;
      const quien = (db.users || []).find((u) => u.id === session.id);
      const r = P.asignarDirecto(lista, order, tech, helper, { fecha, usuario: (quien && quien.name) || session.name || session.id });
      lista = r.services; extra = ` · asignada a ${tech.name}${helper ? ` con apoyo ${helper.name}` : ""}`;
    }
    const ok = await persist(addAudit({ ...db, services: lista }, { userId: session.id, action: accion, record: order.service_number, oldValue: "-", newValue: `${detalle}${extra}` }));
    if (!ok) throw new Error("La instalación quedó registrada pero no se pudo enviar a Asignación. Usa \"Enviar a Asignación\" en la lista.");
    return extra;
  };

  const guardar = async (f) => {
    const editando = !!form.order;
    const tecnicoId = f.tecnicoId || "";
    let r;
    if (editando) r = await X.editarParticular({ order: form.order, offer: form.offer, f, cfg, masters, session });
    else r = await X.crearParticular({ f, cfg, masters, session });
    const { order, offer, filas: motor } = r;
    let aviso = "", extra = "";
    try {
      const services = editando ? X.serviciosActualizados(db.services, order, motor, session, ui.uid) : P.sincronizarServicios(db.services, order, motor, session, ui.uid).services;
      extra = await guardarServicios({ order, services, tecnicoId, apoyoId: f.apoyoId, fecha: f.fecha, accion: editando ? "Instalación de TV particular editada" : "Instalación de TV particular programada",
        detalle: `${order.customer_name} · ${ui.fmtDate(f.fecha)} · ${T.fmtCOP(valorACobrar(offer))}` });
    } catch (e) { aviso = ` ${e.message}`; }
    setForm(null);
    onMsg(`${order.service_number} ${editando ? "actualizada" : "programada"} para el ${ui.fmtDate(f.fecha)}${extra || (aviso ? "" : " · pendiente en Asignación")}.${aviso}`);
    await recargar(); await onChanged();
  };

  const enviar = async (r) => {
    setBusy(r.order.id); setError("");
    try {
      if (!masters) throw new Error("Aún se están cargando las listas. Espera un momento.");
      const orden = { ...r.order, scheduled_date: r.fecha };
      const motor = P.ordenAFilas(orden, masters);
      if (P.filasSinZona(motor).length) throw new Error("No se pudo ubicar la zona. Edita la instalación y elige otro barrio.");
      const s = P.sincronizarServicios(db.services, orden, motor, session, ui.uid);
      await guardarServicios({ order: orden, services: s.services, accion: "Instalación de TV particular enviada a Asignación", detalle: `${s.nuevos} servicio(s)` });
      onMsg(`${r.order.service_number} enviada a Asignación.`);
    } catch (e) { setError(e.message); }
    setBusy("");
  };

  const anular = async (r, motivo) => {
    setError("");
    try {
      await X.cancelarParticular({ order: r.order, offer: r.offer, motivo, session });
      const s = X.serviciosCancelados(db.services, r.order, motivo);
      const ok = await persist(addAudit({ ...db, services: s.services }, { userId: session.id, action: "Instalación de TV particular cancelada", record: r.order.service_number, oldValue: "Programada", newValue: `Cancelada: ${motivo}` }));
      if (!ok) throw new Error("Quedó cancelada, pero no se pudo retirar de Asignación. Vuelve a cargar la página y revisa Carga.");
      onMsg(`${r.order.service_number} cancelada.`);
    } catch (e) { setError(e.message); }
    setCancelar(null);
    await recargar(); await onChanged();
  };

  const wsp = (r) => {
    const tel = String(r.order.phone || "").replace(/[\s.\-]/g, "").match(/3\d{9}/);
    const n = tel && telefonoWsp(tel[0]);
    if (!n || !r.offer) return null;
    const texto = `Buen día ${r.order.customer_name}. Le escribimos de BIVER para confirmar la instalación de ${T.televisoresDe(r.offer) ? `sus ${T.textoPulgadas(r.offer).replace("TV:", "televisores:")}` : `su televisor${r.offer.pulgadas ? ` de ${r.offer.pulgadas}"` : ""}`} (servicio ${r.order.service_number}) el ${ui.fmtDate(r.fecha)} en ${r.order.address}. Valor: ${T.fmtCOP(valorACobrar(r.offer))}${r.offer.forma_pago ? `, pago en ${r.offer.forma_pago.toLowerCase()}` : ""}. ¿Nos confirma que estará disponible? Gracias.`;
    return urlWsp(n, texto);
  };

  const exportar = () => ui.downloadCSV(`instalaciones_tv_particulares_${hoy}.csv`,
    ["Servicio", "Fecha", "Cliente", "Documento", "Teléfono", "Departamento", "Ciudad", "Barrio", "Dirección", "Señas", "Pulgadas", "Adicionales", "Valor a cobrar", "Forma de pago", "Con descuento", "Técnico", "Apoyo", "Estado", "Valor cobrado", "Enviado a Biver", "Motivo cancelación", "Orden"],
    vis.map((r) => { const o = r.order, of = r.offer || {}; return [o.service_number, ui.fmtDate(r.fecha), o.customer_name, o.customer_document || "", o.phone || "", o.department, o.city, o.neighborhood || "", o.address, o.notes || "", T.televisoresDe(of) ? T.textoPulgadas(of) : of.pulgadas || "", T.televisoresDe(of) ? T.detalleTvs(of) : (of.adicionales || []).map((a) => a.nombre).join(", "), r.offer ? valorACobrar(of) : "", of.forma_pago || "", of.descuento_cliente ? "Sí" : "No", r.tecnico, r.apoyo, r.est.texto, of.valor_cobrado ?? "", of.valor_facturado ?? "", o.cancel_reason || "", o.order_no]; }));

  return (
    <div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Particulares activas" value={filas.filter((r) => r.est.clave !== "Cancelada").length} sub="en total" accent />
        <ui.StatCard label="Para hoy" value={filas.filter((r) => r.fecha === hoy && r.est.clave !== "Cancelada").length} sub={ui.fmtDate(hoy)} />
        <ui.StatCard label="Por asignar" value={cuenta("Por asignar")} sub="esperan técnico" />
        <ui.StatCard label="En ruta" value={cuenta("En ruta")} sub="asignadas sin registrar" />
        <ui.StatCard label="Realizadas" value={cuenta("Realizada")} />
      </div>

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 240 }} placeholder="Buscar número, cliente, teléfono..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="amg-select" style={{ width: 180 }} value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Todos los estados</option>{FILTROS.map((f) => <option key={f}>{f}</option>)}</select>
        <button className="amg-btn" disabled={!vis.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
        {canEdit && <button className="amg-btn primary amg-nuevo-particular" style={{ marginLeft: "auto" }} disabled={!masters} onClick={() => setForm({})}><Plus size={14} /> Nueva instalación particular</button>}
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table amg-particulares" style={{ fontSize: 12.5 }}>
          <thead><tr><th>Servicio</th><th>Fecha</th><th>Cliente</th><th>Ubicación</th><th>TV y cobro</th><th>Técnico</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {vis.map((r) => {
              const o = r.order, of = r.offer, cancelada = r.est.clave === "Cancelada", hecha = r.est.clave === "Realizada";
              const enlace = !cancelada && !hecha ? wsp(r) : null;
              return (
                <tr key={o.id} style={cancelada ? { opacity: 0.55 } : undefined}>
                  <td className="amg-mono" style={{ whiteSpace: "nowrap", fontWeight: 700 }}>{o.service_number}<div style={{ fontSize: 10.5, color: "var(--text-faint)", fontWeight: 400 }}>{o.order_no}</div></td>
                  <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(r.fecha)}</td>
                  <td>{o.customer_name}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.phone}{o.customer_document ? ` · ${o.customer_document}` : ""}</div></td>
                  <td>{o.address}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{[o.neighborhood, o.city].filter(Boolean).join(" · ")}</div></td>
                  <td className="amg-mono">{of ? <>{T.textoPulgadas(of) ? `${T.textoPulgadas(of)} · ` : ""}{T.fmtCOP(valorACobrar(of))}<div style={{ fontSize: 11 }}>{of.forma_pago || ""}{of.descuento_cliente ? " · con descuento" : ""}</div></> : "-"}</td>
                  <td>{r.tecnico || <span style={{ color: "var(--text-faint)" }}>sin técnico</span>}{r.apoyo && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>apoyo {r.apoyo}</div>}</td>
                  <td><ui.Badge text={r.est.texto} color={r.est.color} />{cancelada && o.cancel_reason && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3, maxWidth: 220 }}>{o.cancel_reason}</div>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {enlace && <a className="amg-btn ghost" style={{ padding: 4 }} title="Confirmar con el cliente por WhatsApp" href={enlace} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} color="#25a244" /></a>}
                    {canEdit && !cancelada && !hecha && of && <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar, reprogramar o asignar técnico" disabled={!masters} onClick={() => setForm({ order: o, offer: of })}><Pencil size={13} /></button>}
                    {canEdit && r.est.texto === "Sin enviar a Asignación" && <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} disabled={busy === o.id} onClick={() => enviar(r)}><Send size={12} /> Enviar a Asignación</button>}
                    {canEdit && !cancelada && !hecha && <button className="amg-btn ghost" style={{ padding: 4 }} title="Cancelar la instalación" onClick={() => setCancelar(r)}><Ban size={13} color="var(--red)" /></button>}
                  </td>
                </tr>
              );
            })}
            {datos && vis.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>{filas.length ? "Ninguna instalación coincide con los filtros." : "Aún no hay instalaciones particulares. Usa \"Nueva instalación particular\"."}</td></tr>}
            {!datos && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>Cargando...</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Cada instalación entra a Asignación en su fecha (o directo a Carga si eliges técnico). El resultado y el cobro se registran en «Ejecución y cobro». No se borran: se cancelan.</div>

      {form && masters && <FormParticular ui={ui} cfg={cfg} masters={masters} db={db} order={form.order || null} offer={form.offer || null} onClose={() => setForm(null)} onSave={guardar} />}
      {cancelar && <CancelarParticular ui={ui} r={cancelar} onClose={() => setCancelar(null)} onConfirm={(m) => anular(cancelar, m)} />}
    </div>
  );
}

function FormParticular({ ui, cfg, masters, db, order, offer, onClose, onSave }) {
  const geo = useMemo(() => P.listasGeo(masters), [masters]);
  const asignado = order ? X.tecnicoDeServicios(db.services, order) : null;
  const [f, setF] = useState(() => ({
    cliente: order?.customer_name || "", documento: order?.customer_document || "", telefono: order?.phone || "", department: order?.department || "", city: order?.city || "", neighborhood: order?.neighborhood || "",
    direccion: order?.address || "", senas: order?.notes || "", fecha: order ? X.fechaActual(db.services, order, offer) : ui.todayISO(),
    tvs: T.tvsDeOferta(offer), formaPago: offer?.forma_pago || "", descuento: !!offer?.descuento_cliente,
    valor: "", tecnicoId: "", apoyoId: "",
  }));
  // Un valor acordado distinto del calculado se conserva al editar.
  const [valorEd, setValorEd] = useState(() => (offer && Number(offer.valor_total) !== X.precioDe(cfg, offer, { tvs: T.tvsDeOferta(offer), estrato: offer.estrato }).total ? String(offer.valor_total ?? "") : null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const region = (geo.deptos.find((d) => d.name === f.department) || {}).region;
  const ciudades = region != null ? geo.ciudades(region) : [];
  const barrios = region != null && f.city ? geo.barrios(region, f.city) : [];
  const defs = T.accionesDisponibles(cfg, offer);
  // Tarifa según el estrato del barrio. Al editar sin cambiar de barrio se conserva la que se acordó.
  const mismoBarrio = !!order && f.city === (order.city || "") && f.neighborhood === (order.neighborhood || "");
  const zona = f.city ? locate(masters.M, masters.idx, f.department, f.city, f.neighborhood).zona || "" : "";
  const est = useEstrato(zona, mismoBarrio ? offer : null, f.department, cfg);
  const cfgTarifa = T.cfgEstrato(cfg, est.estrato);
  const precio = X.precioDe(cfg, offer, { ...f, estrato: est.estrato });
  const valor = valorEd ?? (precio.total ? String(precio.total) : "");
  const tecnicos = db.technicians.filter(isRouteTech).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const cambiaFecha = !!offer && f.fecha !== offer.fecha_prog;

  const guardar = async () => {
    const datos = { ...f, valor: valorEd === null ? "" : valorEd, estrato: est.estrato };
    const falta = X.faltaEn(datos, barrios);
    if (falta) { setError(falta); return; }
    if (avisoEstrato(est)) { setError(avisoEstrato(est)); return; }
    if (f.apoyoId && f.apoyoId === f.tecnicoId) { setError("El apoyo debe ser otra persona."); return; }
    setBusy(true); setError("");
    try { await onSave(datos); } catch (e) { setError(e.message); setBusy(false); }
  };

  const lbl = (t, req) => <label className="amg-label">{t}{req ? " *" : ""}</label>;
  const campo = (k, t, req, extra) => <div>{lbl(t, req)}<input className={`amg-input amg-p-${k}`} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} {...extra} /></div>;
  return (
    <ui.Modal title={order ? `Editar ${order.service_number}` : "Nueva instalación de TV · cliente particular"} onClose={busy ? () => {} : onClose} width={860}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Cerrar</button><button className="amg-btn primary amg-p-guardar" disabled={busy} onClick={guardar}><Save size={14} /> {busy ? "Guardando..." : order ? "Guardar cambios" : "Programar instalación"}</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        {campo("cliente", "Nombre del cliente", true)}
        {campo("telefono", "Teléfono", true, { inputMode: "tel", placeholder: "Celular o fijo; varios separados por /" })}
        {campo("documento", "Cédula o NIT", false, { placeholder: "Opcional: para Consulta de cliente" })}
        <div>{lbl("Departamento", true)}<select className="amg-select amg-p-department" value={f.department} onChange={(e) => set({ department: e.target.value, city: "", neighborhood: "" })}><option value="">Seleccionar...</option>{geo.deptos.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}</select></div>
        <div>{lbl("Ciudad", true)}<select className="amg-select amg-p-city" value={f.city} disabled={!f.department} onChange={(e) => set({ city: e.target.value, neighborhood: "" })}><option value="">{f.department ? "Seleccionar..." : "Elige primero el departamento"}</option>{ciudades.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
        <div>{lbl("Barrio", barrios.length > 0)}<select className="amg-select amg-p-neighborhood" value={f.neighborhood} disabled={!f.city} onChange={(e) => set({ neighborhood: e.target.value })}><option value="">{!f.city ? "Elige primero la ciudad" : barrios.length ? "Seleccionar..." : "(Esta ciudad no tiene barrios en el maestro)"}</option>{barrios.map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
        <div style={{ gridColumn: "1 / -1" }}>{lbl("Dirección", true)}<input className="amg-input amg-p-direccion" value={f.direccion} onChange={(e) => set({ direccion: e.target.value })} /></div>
        <div style={{ gridColumn: "1 / -1" }}>{lbl("Señas u observaciones")}<input className="amg-input amg-p-senas" value={f.senas} onChange={(e) => set({ senas: e.target.value })} placeholder="Conjunto, torre, referencia, horario..." /></div>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "16px 0 8px", borderTop: "1px solid var(--border)", paddingTop: 12 }}>Instalación</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {campo("fecha", "Fecha de la instalación", true, { type: "date" })}
        <div>{lbl("Valor acordado", true)}<input type="number" min="0" className="amg-input amg-p-valor" value={valor} onChange={(e) => setValorEd(e.target.value)} />
          {valorEd !== null && precio.total > 0 && Number(valorEd) !== precio.total && <div style={{ fontSize: 11, color: "var(--accent)" }}>La tarifa es {T.fmtCOP(precio.total)} · <button className="amg-btn ghost" style={{ padding: "0 4px", fontSize: 11 }} onClick={() => setValorEd(null)}>usar tarifa</button></div>}</div>
        <div>{lbl("Forma de pago", true)}<select className="amg-select amg-p-formaPago" value={f.formaPago} onChange={(e) => set({ formaPago: e.target.value })}><option value="">Seleccionar...</option><option>Efectivo</option><option>Transferencia</option></select></div>
      </div>
      {f.city && <TarifaEstrato est={est} cfg={cfgTarifa} style={{ marginTop: 10 }} />}
      <div style={{ marginTop: 10 }}>
        <TvLista lista={f.tvs} cfg={cfgTarifa} defs={defs} clasePulgadas="amg-p-pulgadas" onChange={(tvs) => set({ tvs })} />
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10, fontSize: 12.5 }}>
        <label style={{ display: "flex", gap: 5, alignItems: "center" }}><input type="checkbox" checked={f.descuento} onChange={(e) => set({ descuento: e.target.checked })} /> Aplica descuento ({T.fmtCOP(descuentoAlCliente({ televisores: f.tvs }))}{f.tvs.length > 1 ? `: ${T.fmtCOP(DESCUENTO_CLIENTE)} por televisor` : ""})</label>
      </div>
      <div className="amg-p-resumen" style={{ fontSize: 12.5, marginTop: 8 }}>Se cobra al cliente: <b>{Number(valor) > 0 ? T.fmtCOP(valorACobrar({ valor_total: Number(valor), descuento_cliente: f.descuento, televisores: f.tvs })) : "-"}</b> · tiempo en la ruta: <b>{precio.minutos} min</b></div>

      <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "16px 0 8px", borderTop: "1px solid var(--border)", paddingTop: 12 }}>Técnico (opcional)</div>
      {asignado && <div style={{ fontSize: 12.5, marginBottom: 8 }}>Asignada a <b>{(db.technicians.find((t) => t.id === asignado.id) || {}).name}</b>{asignado.apoyo ? ` con apoyo ${asignado.apoyo}` : ""}.{cambiaFecha ? " Al cambiar la fecha queda sin técnico: elígelo aquí o déjala para Asignación." : ""}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        <div>{lbl("Técnico")}<select className="amg-select amg-p-tecnico" value={f.tecnicoId} onChange={(e) => set({ tecnicoId: e.target.value, apoyoId: e.target.value ? f.apoyoId : "" })}><option value="">{asignado && !cambiaFecha ? "Sin cambiar" : "Dejar para Asignación"}</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div>{lbl("Apoyo")}<select className="amg-select" value={f.apoyoId} disabled={!f.tecnicoId} onChange={(e) => set({ apoyoId: e.target.value })}><option value="">Sin apoyo</option>{tecnicos.filter((t) => t.id !== f.tecnicoId).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

function CancelarParticular({ ui, r, onClose, onConfirm }) {
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <ui.Modal title={`Cancelar ${r.order.service_number}`} onClose={busy ? () => {} : onClose} width={480}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Volver</button><button className="amg-btn primary amg-p-anular" disabled={busy || !motivo.trim()} onClick={() => { setBusy(true); onConfirm(motivo.trim()); }}><Ban size={14} /> Cancelar instalación</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>{r.order.customer_name} · {ui.fmtDate(r.fecha)}. Sale de Asignación, de la ruta y de Ejecución y cobro. El registro se conserva.</div>
      <label className="amg-label">Motivo *</label>
      <input className="amg-input amg-p-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </ui.Modal>
  );
}
