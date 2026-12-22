import { useState, useEffect, useMemo, Fragment } from "react";
import { Check, AlertTriangle, Plus, Paperclip, Download, Eye, Pencil, Ban, Send, X, RotateCcw, UserPlus, Upload } from "lucide-react";
import * as D from "./lib/asignacion/data";
import * as P from "./lib/programacion/progData";
import * as Envio from "./lib/programacion/enviar";
import { esParticular } from "./lib/tv/tvText";
import * as maestrosApi from "./lib/maestrosApi";
import * as T from "./lib/tarifas";
import ProductoManual from "./ProductoManual";
import CargaMasivaModal from "./CargaMasivaModal";
import { ordenParaProgramacion } from "./lib/cargaMasiva";
import { CSV_HEADERS, ddmmyyyy, numOrText } from "./lib/asignacion/outputs";

/* ============================================================================
   PROGRAMACIÓN DE SERVICIOS
   Reemplaza el formulario "Servicios Particulares": se programa una orden con el cliente, la ubicación (desde el
   maestro de barrios y zonas), los productos (desde el maestro de productos), la fecha y el tipo de solicitud.
   El consecutivo de la orden (PS-000001...) lo genera la base de datos. Al guardar, cada producto queda como servicio
   Pendiente y entra solo a la Asignación de esa fecha.
============================================================================ */

const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };
const fmt = (n) => Math.round(n || 0).toLocaleString("es-CO");
const pesos = (n) => `$${fmt(n)}`;

export default function ProgramacionModule({ db, session, persist, addAudit, ui }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const esCliente = session.role === "cliente"; // Jamar y otros clientes: solo crean solicitudes "Ruta Critica" y ven las suyas
  const canCreate = canEdit || esCliente;
  const [orders, setOrders] = useState([]);
  const [masters, setMasters] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState(null); // null | { order? }
  const [detail, setDetail] = useState(null);
  const [cancelar, setCancelar] = useState(null);
  const [reabrir, setReabrir] = useState(null);
  const [asignar, setAsignar] = useState(null);
  const [masivo, setMasivo] = useState(false); // carga masiva de servicios desde la plantilla
  const [busyId, setBusyId] = useState(null);
  const [f, setF] = useState({ q: "", desde: "", hasta: "", tipo: "", estado: "" });
  const [seg, setSeg] = useState(() => new Map()); // seguimiento de las órdenes del cliente (Jamar): estado real y resultado
  const recargarSeg = () => { if (esCliente) P.cargarSeguimiento().then(setSeg).catch(() => {}); };

  const recargar = async () => {
    setLoading(true); setError("");
    recargarSeg();
    try { setOrders((await P.listOrders()).reverse()); }
    catch (e) { setError(`${e.message}. Si es la primera vez, falta correr en Supabase el SQL de Programación (sql/25).`); }
    setLoading(false);
  };
  useEffect(() => {
    recargar();
    (esCliente ? P.cargarGeoCliente() : D.loadMasters()).then(setMasters).catch((e) => setError(`No se pudieron cargar las listas: ${e.message}`));
    // El cliente ve el avance de sus órdenes sin recargar la página: se actualiza cada minuto.
    if (!esCliente) return undefined;
    const t = setInterval(() => { if (!document.hidden) { recargarSeg(); P.listOrders().then((o) => setOrders(o.reverse())).catch(() => {}); } }, 60000);
    return () => clearInterval(t);
  }, []);

  const usuarios = useMemo(() => Object.fromEntries((db.users || []).map((u) => [u.id, u.name])), [db.users]);
  const usuariosRol = useMemo(() => Object.fromEntries((db.users || []).map((u) => [u.id, u.role])), [db.users]);
  const tecnicos = useMemo(() => Object.fromEntries((db.technicians || []).map((t) => [t.id, t.name])), [db.technicians]);
  const serviciosDe = (o) => (db.services || []).filter((s) => P.esDeOrden(s, o) && !(s.asig && s.asig.cancelada));
  const tecnicosDe = (o) => [...new Set(serviciosDe(o).map((s) => (s.technicianId ? tecnicos[s.technicianId] : s.tecnico2Nombre)).filter(Boolean))];

  const rows = useMemo(() => orders.filter((o) => {
    const est = P.estadoOrden(o, db.services).texto;
    const q = f.q.trim().toLowerCase();
    return (!q || `${o.order_no} ${o.service_number || ""} ${o.customer_name} ${o.phone || ""} ${o.address} ${o.city}`.toLowerCase().includes(q))
      && (!f.desde || o.scheduled_date >= f.desde) && (!f.hasta || o.scheduled_date <= f.hasta)
      && (!f.tipo || o.request_type === f.tipo) && (!f.estado || est === f.estado);
  }), [orders, db.services, f]);

  const hoy = ui.todayISO();
  const estados = ["Pendiente de asignar", "En gestión", "Realizada", "Sin enviar a Asignación", "Cancelada"];
  const stat = (t) => orders.filter((o) => P.estadoOrden(o, db.services).texto === t).length;

  // Pasa las órdenes a Asignación (lib/programacion/enviar.js, el mismo camino que usa Comercial → Leads).
  const contextoEnvio = () => ({ db, session, persist, addAudit, masters, uid: ui.uid });
  const enviarOrdenes = (lista, accion) => Envio.enviarOrdenes(lista, accion, contextoEnvio());
  const enviarAAsignacion = (o, accion) => Envio.enviarUna(o, accion, contextoEnvio());

  // Carga masiva: cada servicio de la plantilla se crea como una orden (PS-...) y todas se envían juntas a Asignación, igual que al programar una por una.
  const cargarMasivo = async (listos) => {
    const creadas = [], fallos = [];
    for (const g of listos) {
      try { creadas.push(await P.createOrder(ordenParaProgramacion(g, session))); } catch (e) { fallos.push(`${g.servicio}: ${e.message}`); }
    }
    let enviadas = 0;
    if (creadas.length) {
      try { const r = await enviarOrdenes(creadas, "Programación de servicio creada (carga masiva)"); enviadas = r.enviadas; r.fallos.forEach((x) => fallos.push(x)); }
      catch (e) { fallos.push(e.message); }
    }
    await recargar();
    if (!creadas.length) throw new Error(`No se creó ninguna orden. ${fallos.slice(0, 3).join(" · ")}${fallos.some((x) => /company/i.test(x)) ? " Falta correr el SQL sql/51 (empresa de la orden) en Supabase." : ""}`);
    return `${creadas.length} orden(es) creadas y ${enviadas} enviadas a Asignación.${fallos.length ? ` Con problemas (${fallos.length}): ${fallos.slice(0, 4).join(" · ")}${fallos.length > 4 ? " · ..." : ""}. Las que no se enviaron se reenvían con \"Enviar a Asignación\" en la lista.` : ""}`;
  };

  const reenviar = async (o) => {
    setBusyId(o.id); setError(""); setMsg("");
    try { await enviarAAsignacion(o, "Programación de servicio enviada a Asignación"); setMsg(`${o.order_no} enviada a Asignación.`); }
    catch (e) { setError(e.message); }
    setBusyId(null);
  };

  // Reabrir una orden cancelada o realizada: sus servicios vuelven a Pendiente y entran a Asignación en la fecha elegida.
  const reabrirOrden = async (o, { motivo, fecha }) => {
    setError(""); setMsg("");
    const eraCancelada = o.status === "Cancelada";
    try {
      const patch = { updated_by: session.id, updated_at: new Date().toISOString() };
      if (eraCancelada) patch.status = "Programada";
      if (fecha !== o.scheduled_date) patch.scheduled_date = fecha;
      if (Object.keys(patch).length > 2) await P.updateOrder(o.id, patch);
      const r = P.reabrirServicios(db.services, o, { fecha, motivo, usuario: usuarios[session.id] || session.id, motivoCancelacion: eraCancelada ? o.cancel_reason || "" : undefined });
      const next = addAudit({ ...db, services: r.services }, { userId: session.id, action: eraCancelada ? "Reapertura de servicio cancelado" : "Reapertura de servicio realizado", record: o.order_no, oldValue: eraCancelada ? "Cancelada" : "Realizada", newValue: `Reabierta para ${fecha}: ${motivo} (${r.reabiertos} servicio(s) a Pendiente)` });
      const ok = await persist(next);
      if (!ok) throw new Error("No se pudieron guardar los servicios. Vuelve a intentarlo.");
      setMsg(`${o.order_no} reabierta: ${r.reabiertos} servicio(s) quedaron Pendientes en Asignación para el ${ui.fmtDate(fecha)}.${r.reabiertos === 0 ? " Si la orden no tiene servicios, usa \"Enviar a Asignación\"." : ""}`);
      await recargar();
    } catch (e) { setError(e.message); }
    setReabrir(null);
  };

  // Enviar a Carga con técnico: los servicios de la orden quedan "En gestión" con el técnico (y apoyo) elegidos, sin pasar por el motor de Asignación.
  const asignarOrden = async (o, { tecnicoId, apoyoId, fecha }) => {
    setError(""); setMsg("");
    try {
      const tech = db.technicians.find((t) => t.id === tecnicoId);
      const helper = apoyoId ? db.technicians.find((t) => t.id === apoyoId) : null;
      if (!tech) throw new Error("Elige el técnico.");
      let order = o, services = db.services, creados = 0;
      if (fecha !== o.scheduled_date) order = await P.updateOrder(o.id, { scheduled_date: fecha, updated_by: session.id, updated_at: new Date().toISOString() });
      if (P.estadoOrden(o, db.services).texto === "Sin enviar a Asignación") {
        if (!masters) throw new Error("Aún se están cargando las listas. Espera un momento y vuelve a intentarlo.");
        const r = await prepararServicios(order, services);
        order = r.order; services = r.services; creados = r.nuevos;
      }
      const r2 = P.asignarDirecto(services, order, tech, helper, { fecha, usuario: usuarios[session.id] || session.id });
      if (!r2.asignados) throw new Error("La orden no tiene servicios pendientes o en gestión para asignar.");
      const next = addAudit({ ...db, services: r2.services }, { userId: session.id, action: "Envío a Carga con técnico desde Programación", record: order.order_no, oldValue: "-", newValue: `${r2.asignados} servicio(s) a ${tech.name}${helper ? ` con apoyo ${helper.name}` : ""} para ${fecha}${creados ? ` (${creados} creados)` : ""}` });
      const ok = await persist(next);
      if (!ok) throw new Error("No se pudo guardar la asignación. Vuelve a intentarlo.");
      setMsg(`${order.order_no}: ${r2.asignados} servicio(s) enviados a Carga "En gestión" con ${tech.name}${helper ? ` y apoyo ${helper.name}` : ""} para el ${ui.fmtDate(fecha)}.`);
      await recargar();
    } catch (e) { setError(e.message); }
    setAsignar(null);
  };

  // Solicitudes de clientes (o envíos que fallaron) que aún no están en Asignación.
  const sinEnviar = orders.filter((o) => o.status !== "Cancelada" && P.estadoOrden(o, db.services).texto === "Sin enviar a Asignación");
  const enviarTodas = async () => {
    setBusyId("todas"); setError(""); setMsg("");
    try {
      const r = await enviarOrdenes(sinEnviar, "Programación de servicio enviada a Asignación");
      if (r.enviadas) setMsg(`${r.enviadas} orden(es) enviadas a Asignación.`);
      if (r.fallos.length) setError(r.fallos.join(" · "));
    } catch (e) { setError(e.message); }
    await recargar(); setBusyId(null);
  };

  const cancelarOrden = async (o, motivo) => {
    setError(""); setMsg("");
    const sv = serviciosDe(o);
    if (sv.some((s) => s.estadoGestion !== "Pendiente")) { setError("Esta orden ya está en gestión o realizada: no se puede cancelar. Si hace falta, devuélvela a Asignación desde Carga."); setCancelar(null); return; }
    try {
      await P.updateOrder(o.id, { status: "Cancelada", cancel_reason: motivo, updated_by: session.id, updated_at: new Date().toISOString() });
      const r = P.cancelarServicios(db.services, o);
      let next = addAudit({ ...db, services: r.services }, { userId: session.id, action: "Cancelación de servicio programado", record: o.order_no, oldValue: "Programada", newValue: `Cancelada: ${motivo}` });
      await persist(next);
      setMsg(`${o.order_no} cancelada.`); await recargar();
    } catch (e) { setError(e.message); }
    setCancelar(null);
  };

  // CSV con las mismas columnas y en el mismo orden que el CSV del paso 3 de Asignación (una fila por producto, una por unidad); al final
  // se agregan los datos propios de la orden. TECNICO, APOYO, zona y demás salen de los servicios de la orden si ya fue enviada a Asignación.
  const exportar = () => {
    const out = [];
    [...rows].sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)) || String(a.order_no).localeCompare(String(b.order_no))).forEach((o) => {
      const estado = esCliente ? ((seg.get(o.id) && seg.get(o.id).estado) || o.status) : P.estadoOrden(o, db.services).texto;
      const extra = [o.order_no, o.request_type, estado, usuarios[o.created_by] || "", String(o.created_at).slice(0, 16).replace("T", " ")];
      const svc = serviciosDe(o).slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const productos = (o.products || []).length ? o.products : [{ code: "", name: "", quantity: 1, minutes: o.total_minutes }];
      productos.forEach((p) => {
        const mios = svc.filter((s) => String(s.productoExternoCodigo || "") === String(p.code || ""));
        const unidades = Math.max(1, Math.round(Number(p.quantity) || 1));
        for (let i = 0; i < unidades; i++) {
          const s = mios[i] || mios[0] || null; // el servicio de esa unidad (si ya está en Asignación)
          const a = (s && s.asig) || {};
          const tecnico = s ? (s.technicianId ? tecnicos[s.technicianId] : s.tecnico2Nombre) || "" : "";
          out.push([
            a.empresa || P.empresaDeTipo(o.request_type, o.company), ddmmyyyy(a.fechaBase || o.scheduled_date), numOrText(P.servicioDe(o)), o.customer_name, o.address, o.phone || "", o.notes || "", o.department, o.city, o.neighborhood || "",
            p.name, p.code, p.minutes || "", a.tipo || "", o.customer_report || "", numOrText(a.usuarioOriginal), tecnico, (s && s.tecnico3Nombre) || "", a.agencia || "", numOrText(a.clienteId), a.zona || "", a.tipoArmado || "",
            ...extra,
          ]);
        }
      });
    });
    ui.downloadCSV(`programacion_${hoy}.csv`, [...CSV_HEADERS, "Orden de servicio", "Tipo de solicitud", "Estado", "Creada por", "Creada"], out);
  };

  return (
    <div>
      {msg && <div className="amg-alert" style={okBox}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}

      {canEdit && sinEnviar.length > 0 && (
        <div className="amg-alert" style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}>
          <AlertTriangle size={14} /> {sinEnviar.length} orden(es) sin enviar a Asignación (solicitudes de clientes o envíos que fallaron). Revísalas y envíalas para que entren a la asignación de su fecha.
          <button className="amg-btn primary" disabled={!masters || busyId === "todas"} onClick={enviarTodas}><Send size={13} /> {busyId === "todas" ? "Enviando..." : `Enviar ${sinEnviar.length} a Asignación`}</button>
        </div>
      )}

      {!esCliente && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
        <ui.StatCard label="Órdenes programadas" value={fmt(orders.filter((o) => o.status !== "Cancelada").length)} sub="en total" accent />
        <ui.StatCard label="Pendientes de asignar" value={fmt(stat("Pendiente de asignar"))} sub="esperan técnico" />
        <ui.StatCard label="En gestión" value={fmt(stat("En gestión"))} sub="ya asignadas" />
        <ui.StatCard label="Para hoy" value={fmt(orders.filter((o) => o.status !== "Cancelada" && o.scheduled_date === hoy).length)} sub={ui.fmtDate(hoy)} />
      </div>}

      {esCliente && <div className="amg-alert" style={{ marginBottom: 12, background: "var(--panel-2)" }}>Aquí registras tus solicitudes de servicio de <b>Ruta Crítica</b> y consultas las que has enviado. Cada solicitud recibe un número de orden (PS-000001...) y queda a cargo de Biver para su programación.</div>}

      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <input className="amg-input" style={{ width: 220 }} placeholder="Buscar orden, cliente, teléfono..." value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>Programadas desde <input type="date" className="amg-input" style={{ width: 150 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>hasta <input type="date" className="amg-input" style={{ width: 150 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        {!esCliente && <select className="amg-select" style={{ width: 170 }} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}><option value="">Todos los tipos</option>{P.TIPOS_SOLICITUD.map((t) => <option key={t}>{t}</option>)}</select>}
        {!esCliente && <select className="amg-select" style={{ width: 190 }} value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos los estados</option>{estados.map((t) => <option key={t}>{t}</option>)}</select>}
        <button className="amg-btn" onClick={exportar}><Download size={14} /> Exportar CSV</button>
        {!esCliente && <button className="amg-btn" style={{ marginLeft: "auto" }} disabled={!canCreate || !masters} title="Programa muchos servicios de una vez con una plantilla de Excel (Jamar, Tugo, particulares...)" onClick={() => setMasivo(true)}><Upload size={14} /> Carga masiva</button>}
        <button className="amg-btn primary" style={esCliente ? { marginLeft: "auto" } : undefined} disabled={!canCreate || !masters} onClick={() => setForm({})}><Plus size={14} /> {esCliente ? "Nueva solicitud (Ruta Crítica)" : "Programar servicio"}</button>
      </div>

      <div className="amg-card" style={{ overflow: "auto", maxHeight: "calc(100vh - 360px)" }}>
        <table className="amg-table compact">
          <thead><tr><th>Orden</th><th>Programada</th><th>Cliente</th><th>Ubicación</th><th>Productos</th>{!esCliente && <th>Min</th>}{!esCliente && <th>Tipo</th>}<th>Estado</th>{!esCliente && <th>Técnico</th>}<th></th></tr></thead>
          <tbody>
            {rows.slice(0, 300).map((o) => {
              const sg = esCliente ? seg.get(o.id) : null;
              const est = esCliente ? (sg ? { texto: sg.estado, color: P.COLOR_SEGUIMIENTO[sg.estado] || "gray" } : { texto: o.status === "Cancelada" ? "Cancelada" : "Programada", color: o.status === "Cancelada" ? "gray" : "green" }) : P.estadoOrden(o, db.services);
              const particularTv = esParticular(o.service_number); // se edita y cancela en Instalación de TV → Particulares, para que no se descuadre con la instalación
              return (
                <tr key={o.id} style={o.status === "Cancelada" ? { opacity: 0.55 } : undefined}>
                  <td className="amg-mono" style={{ whiteSpace: "nowrap" }}><b>{o.order_no}</b>{o.service_number && <div style={{ fontSize: 10.5, color: "var(--text-faint)" }} title="Número de servicio">Serv. {o.service_number}</div>}{(usuariosRol[o.created_by] === "cliente") && <span style={{ marginLeft: 6 }}><ui.Badge text="Cliente" color="blue" /></span>}</td>
                  <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(o.scheduled_date)}</td>
                  <td>{o.customer_name}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.phone}</div></td>
                  <td><ui.HoverText text={`${o.city}${o.neighborhood ? ` · ${o.neighborhood}` : ""} — ${o.address}`} maxChars={34} /><div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.department}</div></td>
                  <td><ui.HoverText text={(o.products || []).map((p) => `${p.quantity > 1 ? `${p.quantity}x ` : ""}${p.name}`).join(" · ")} maxChars={34} /></td>
                  {!esCliente && <td className="amg-mono">{fmt(o.total_minutes)}</td>}
                  {!esCliente && <td><ui.Badge text={o.request_type} color={o.request_type === "Ruta Critica" ? "red" : o.request_type === "Instalación de Tv" ? "blue" : "gray"} />{T.totalOrden(o.products).total > 0 && <div className="amg-mono amg-lista-cobro" style={{ fontSize: 11.5, marginTop: 3 }} title="Valor a cobrar al cliente">{pesos(T.totalOrden(o.products).total)}</div>}</td>}
                  <td><ui.Badge text={est.texto} color={est.color} />{sg && sg.detalle && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 3, maxWidth: 260, lineHeight: 1.3 }}>{sg.detalle}</div>}</td>
                  {!esCliente && <td style={{ fontSize: 12 }}>{tecnicosDe(o).join(", ") || "-"}</td>}
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="amg-btn ghost" style={{ padding: 4 }} title="Ver detalle" onClick={() => { setDetail(o); recargarSeg(); }}><Eye size={13} /></button>
                    {particularTv && <span style={{ fontSize: 11, color: "var(--text-faint)", marginRight: 4 }} title="Se edita, reprograma o cancela en Instalación de TV → Particulares">Instalación de TV</span>}
                    {canEdit && !particularTv && o.status !== "Cancelada" && <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar" onClick={() => setForm({ order: o })}><Pencil size={13} /></button>}
                    {canEdit && est.texto === "Sin enviar a Asignación" && <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} disabled={busyId === o.id} title="Crea los servicios pendientes de esta orden en Asignación" onClick={() => reenviar(o)}><Send size={12} /> Enviar a Asignación</button>}
                    {canEdit && P.puedeAsignarDirecto(o, db.services) && <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} disabled={!masters} title="Envía los servicios a Carga ya con técnico (sin pasar por el motor de Asignación)" onClick={() => setAsignar(o)}><UserPlus size={12} /> Enviar a Carga y asignar</button>}
                    {canEdit && !particularTv && P.puedeReabrir(o, db.services) && <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} title="Reabre la orden: sus servicios vuelven a Pendiente en Asignación" onClick={() => setReabrir(o)}><RotateCcw size={12} /> Reabrir</button>}
                    {canEdit && !particularTv && o.status !== "Cancelada" && <button className="amg-btn ghost" style={{ padding: 4 }} title="Cancelar la orden" onClick={() => setCancelar(o)}><Ban size={13} color="var(--red)" /></button>}
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{orders.length ? "Ninguna orden coincide con los filtros." : "Aún no hay servicios programados. Usa \"Programar servicio\"."}</td></tr>}
            {loading && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Cargando...</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-faint)" }}>{rows.length} orden(es){rows.length > 300 ? " (se muestran las 300 más recientes; usa los filtros)" : ""}. Las órdenes no se borran: se cancelan. Los servicios programados aparecen solos en Asignación, en el paso 1, para su fecha.</div>

      {form && masters && (
        <OrdenModal ui={ui} masters={masters} session={session} esCliente={esCliente} ordenes={orders} order={form.order || null} servicios={form.order ? serviciosDe(form.order) : []}
          onClose={() => setForm(null)} enviar={enviarAAsignacion} reload={recargar} setMsg={setMsg} />
      )}
      {masivo && <CargaMasivaModal ui={ui} modulo="programacion" existentes={new Set(orders.filter((o) => o.status !== "Cancelada" && o.service_number).map((o) => String(o.service_number).trim().toLowerCase()))} tecnicos={[]} onConfirm={cargarMasivo} onClose={() => setMasivo(false)} />}
      {detail && <DetalleModal ui={ui} esCliente={esCliente} seguimiento={seg.get(detail.id)} order={detail} servicios={serviciosDe(detail)} tecnicos={tecnicosDe(detail)} creador={usuarios[detail.created_by]} onClose={() => setDetail(null)} />}
      {cancelar && <CancelarModal ui={ui} order={cancelar} onConfirm={(m) => cancelarOrden(cancelar, m)} onClose={() => setCancelar(null)} />}
      {reabrir && <ReabrirModal ui={ui} order={reabrir} hoy={hoy} onConfirm={(v) => reabrirOrden(reabrir, v)} onClose={() => setReabrir(null)} />}
      {asignar && <AsignarModal ui={ui} order={asignar} hoy={hoy} technicians={db.technicians} servicios={serviciosDe(asignar)} onConfirm={(v) => asignarOrden(asignar, v)} onClose={() => setAsignar(null)} />}
    </div>
  );
}

/* ----------------------------- Buscador de producto (maestro) ----------------------------- */

export function ProductoPicker({ onPick, esCliente }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setRes([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => {
      // El cliente busca con una función que no devuelve precios; el equipo consulta el maestro directamente.
      const buscar = esCliente
        ? P.buscarProductos(q)
        : maestrosApi.listPage("assembly_products", { select: "code,name,minutes,persons,line,subline", search: q, searchCols: ["code", "name"], filters: { active: true }, orderBy: "name", pageSize: 12 }).then((r) => r.rows);
      buscar.then((rows) => { if (alive) setRes(rows); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open]);
  return (
    <div style={{ position: "relative" }}>
      <input className="amg-input" value={q} placeholder="Busca el producto por código o nombre (mín. 2 letras) y elígelo de la lista..." onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && res.length > 0 && (
        <div className="amg-searchselect-panel" style={{ position: "absolute", left: 0, right: 0, zIndex: 30, maxHeight: 280, overflow: "auto" }}>
          {res.map((p) => (
            <div key={p.code} className="amg-searchselect-opt" onClick={() => { onPick(p); setQ(""); setOpen(false); setRes([]); }}>
              <div>{p.name}</div><div style={{ fontSize: 11, color: "var(--text-faint)" }}>{p.code}{esCliente ? "" : ` · ${p.minutes ? `${p.minutes} min` : "sin tiempo"} · ${p.persons === 2 ? "2 personas" : "1 persona"}`}{p.line ? ` · ${p.line}${p.subline ? ` / ${p.subline}` : ""}` : ""}</div>
            </div>
          ))}
        </div>
      )}
      {open && q.trim().length >= 2 && res.length === 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 3 }}>Sin resultados en el maestro de productos.</div>}
    </div>
  );
}

/* ----------------------------------- Formulario ----------------------------------- */

// Línea, sublínea y tamaño de un producto particular, con el valor que les corresponde en el tarifario.
function FilaTarifa({ tarifas, p, columnas, onElegir }) {
  const e = T.eleccionDe(tarifas, p);
  const sel = { fontSize: 12, padding: "3px 6px" };
  const sinTarifa = e.tamano !== undefined && !!e.sublinea && e.deTarifa === null;
  // Lo ya guardado en la orden se sigue viendo aunque el tarifario haya cambiado de nombre o se haya quitado.
  const con = (lista, v) => (v && !lista.includes(v) ? [...lista, v] : lista);
  const lineas = con(T.lineasDe(tarifas), e.linea), sublineas = con(e.linea ? T.sublineasDe(tarifas, e.linea) : [], e.sublinea);
  const tamanos = e.tamano ? con(e.tamanos, e.tamano) : e.tamanos;
  return (
    <tr className="amg-fila-tarifa" data-codigo={p.code}>
      <td></td>
      <td colSpan={columnas - 1}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select className="amg-select amg-t-linea" style={{ ...sel, width: 180 }} value={e.linea} onChange={(ev) => onElegir({ linea: ev.target.value, sublinea: "" })}>
            <option value="">Línea *</option>{lineas.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <select className="amg-select amg-t-sublinea" style={{ ...sel, width: 190 }} value={e.sublinea} disabled={!e.linea} onChange={(ev) => onElegir({ linea: e.linea, sublinea: ev.target.value })}>
            <option value="">Sublínea *</option>{sublineas.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          {tamanos.length > 1 && <select className="amg-select amg-t-tamano" style={{ ...sel, width: 150 }} value={e.tamano === undefined ? "__" : e.tamano} onChange={(ev) => onElegir(ev.target.value === "__" ? { linea: e.linea, sublinea: e.sublinea } : { linea: e.linea, sublinea: e.sublinea, tamano: ev.target.value })}>
            <option value="__">Tamaño *</option>{tamanos.map((x) => <option key={x} value={x}>{x || "Sin tamaño"}</option>)}
          </select>}
          {tamanos.length === 1 && tamanos[0] && <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{tamanos[0]}</span>}
          {e.sublinea && e.tamano !== undefined && (sinTarifa
            ? <span style={{ fontSize: 12, display: "flex", gap: 6, alignItems: "center" }}><span style={{ color: "var(--red)" }}>Sin tarifa</span>
                <input type="number" min="0" className="amg-input amg-t-manual" style={{ width: 120 }} placeholder="Valor c/u" value={e.valor ?? ""} onChange={(ev) => onElegir({ linea: e.linea, sublinea: e.sublinea, tamano: e.tamano, valor: ev.target.value === "" ? null : Math.max(0, Number(ev.target.value)), manual: true })} /></span>
            : <span className="amg-mono amg-t-valor" style={{ fontSize: 12.5, fontWeight: 700 }}>{pesos(e.valor)} c/u</span>)}
        </div>
      </td>
    </tr>
  );
}

// Insumos que se entregan con la orden (se cotizan en Comercial → Leads) y lo que se cobra en total.
function InsumosOrden({ insumos, servicio = 0 }) {
  if (!insumos?.items?.length) return null;
  const suma = insumos.items.reduce((s, x) => s + (Number(x.precio) || 0) * (Number(x.cantidad) || 1), 0) + (Number(insumos.domicilio) || 0);
  return (
    <div className="amg-ord-insumos" style={{ fontSize: 12.5, margin: "8px 0", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8 }}>
      <b>Insumos para entregar:</b> {insumos.items.map((x) => `${x.cantidad} x ${x.nombre} (${pesos(x.precio)} c/u)`).join(" · ")}{Number(insumos.domicilio) > 0 ? ` · Domicilio ${pesos(insumos.domicilio)}` : ""}
      <div>Total a cobrar al cliente{servicio > 0 ? " (servicio e insumos)" : ""}: <b>{pesos(suma + servicio)}</b></div>
    </div>
  );
}

// inicial: datos con los que arranca una orden nueva; soloParticular fija el tipo; onGuardada(o) avisa la orden creada (Comercial → Leads).
export function OrdenModal({ ui, masters, session, esCliente, order, ordenes, servicios, onClose, enviar, reload, setMsg, inicial, soloParticular, onGuardada }) {
  const geo = useMemo(() => P.listasGeo(masters), [masters]);
  const editando = !!order;
  const [f, setF] = useState(() => ({
    customer_name: order?.customer_name || inicial?.customer_name || "", phone: order?.phone || inicial?.phone || "", department: order?.department || inicial?.department || "", city: order?.city || inicial?.city || "", neighborhood: order?.neighborhood || inicial?.neighborhood || "",
    address: order?.address || inicial?.address || "", notes: order?.notes || "", customer_report: order?.customer_report || inicial?.customer_report || "", service_number: order?.service_number || "",
    scheduled_date: order?.scheduled_date || inicial?.scheduled_date || ui.todayISO(), request_type: esCliente ? "Ruta Critica" : order?.request_type || "Particular",
  }));
  const [products, setProducts] = useState(() => (order?.products || inicial?.products || []).map((p) => ({ ...p })));
  const [nuevas, setNuevas] = useState([]); // fotos por subir
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Tarifario de particulares (Maestros): en un servicio Particular cada producto pide línea, sublínea y tamaño, y cruza el valor a cobrar.
  const [tarifas, setTarifas] = useState(null);
  useEffect(() => { if (!esCliente) T.cargarTarifas().then((x) => setTarifas(x.filas)).catch((e) => setError(`No se pudo leer el tarifario de particulares: ${e.message}`)); }, []);
  const particular = !esCliente && f.request_type === "Particular";
  const conTarifa = particular && !!tarifas && tarifas.length > 0;
  const cobro = conTarifa ? T.totalOrden(products.filter((p) => !p.entrega).map((p) => T.productoConTarifa(tarifas, p))) : null; // la entrega de insumos no lleva tarifa
  const insumos = order ? order.insumos : inicial?.insumos;
  // Desde Comercial → Leads (soloParticular) el valor ya viene de la cotización: no se vuelve a pedir ni se muestra el cruce de tarifa. Solo se pide lo que llegue sin valor.
  const desdeLead = !!soloParticular;
  const yaCotizado = (p) => desdeLead && !!tarifas && T.eleccionDe(tarifas, p).valor !== null;

  const region = (geo.deptos.find((d) => d.name === f.department) || {}).region;
  const ciudades = region != null ? geo.ciudades(region) : [];
  const barrios = region != null && f.city ? geo.barrios(region, f.city) : [];
  const total = products.reduce((s, p) => s + (Number(p.minutes) || 0) * (Number(p.quantity) || 1), 0);
  const bloqueada = editando && servicios.some((s) => s.estadoGestion !== "Pendiente");

  const addProduct = (p) => setProducts((l) => (l.some((x) => x.code === p.code) ? l.map((x) => (x.code === p.code ? { ...x, quantity: (Number(x.quantity) || 1) + 1 } : x)) : [...l, { code: p.code, name: p.name, minutes: p.minutes || 0, quantity: 1, persons: p.persons || 1, line: p.line || "", subline: p.subline || "" }]));
  const setProd = (code, patch) => setProducts((l) => l.map((x) => (x.code === code ? { ...x, ...patch } : x)));
  const elegir = (code, tarifa) => setProd(code, { tarifa }); // al cambiar la elección, el valor vuelve a salir del tarifario

  const guardar = async () => {
    setError("");
    const falta = [["customer_name", "Nombre del cliente"], ["phone", "Teléfono"], ["department", "Departamento"], ["city", "Ciudad"], ["address", "Dirección"], ["scheduled_date", "Fecha de programación"], ["request_type", "Tipo de solicitud"]].find(([k]) => !String(f[k] || "").trim());
    if (falta) { setError(`Falta: ${falta[1]}`); return; }
    const critica = esCliente || f.request_type === "Ruta Critica";
    if (critica && !f.service_number.trim()) { setError("Falta el número de servicio (obligatorio en Ruta Crítica)."); return; }
    const repetida = f.service_number.trim() && (ordenes || []).find((x) => x.id !== order?.id && x.status !== "Cancelada" && String(x.service_number || "").trim().toLowerCase() === f.service_number.trim().toLowerCase());
    if (repetida) { setError(`Ya existe la orden ${repetida.order_no} con el número de servicio ${f.service_number.trim()}.`); return; }
    if (barrios.length > 0 && !f.neighborhood) { setError("Elige el barrio (la ciudad tiene barrios en el maestro)."); return; }
    if (products.length === 0) { setError("Agrega al menos un producto."); return; }
    if (!esCliente && products.some((p) => !(Number(p.minutes) > 0))) { setError("Todos los productos deben tener tiempo de armado (minutos)."); return; }
    if (particular && !tarifas) { setError("Todavía no se ha leído el tarifario de particulares. Espera un momento y vuelve a intentar."); return; }
    if (conTarifa) {
      const sinElegir = products.find((p) => !p.entrega && !yaCotizado(p) && T.faltaEn(tarifas, p));
      if (sinElegir) { setError(`Falta ${T.faltaEn(tarifas, sinElegir)} del producto «${sinElegir.name}» para cruzar la tarifa.`); return; }
    }
    // Solo los servicios particulares llevan tarifa; si la orden cambia de tipo, se le quita.
    const conValor = (p) => (p.entrega ? p : conTarifa ? T.productoConTarifa(tarifas, p) : particular ? p : T.productoSinTarifa(p));
    setBusy(true);
    try {
      const base = { ...f, ...(!editando && inicial?.insumos ? { insumos: inicial.insumos } : {}), service_number: f.service_number.trim() || null, request_type: esCliente ? "Ruta Critica" : f.request_type, customer_name: f.customer_name.trim(), phone: f.phone.trim(), address: f.address.trim(), neighborhood: f.neighborhood || null, notes: f.notes.trim() || null, customer_report: f.customer_report.trim() || null,
        products: products.map(conValor).map((p) => ({ ...p, minutes: Number(p.minutes) || 0, quantity: Math.max(1, Number(p.quantity) || 1) })), total_minutes: Math.round(total) };
      // El equipo valida que la dirección se ubique en una zona antes de crear el número de orden (el cliente no tiene los maestros de zonas).
      if (!esCliente) {
        const previa = P.ordenAFilas({ ...base, order_no: order?.order_no || "PREVIA" }, masters);
        if (P.filasSinZona(previa).length) throw new Error(`No se pudo ubicar la zona de ${f.city}${f.neighborhood ? ` · ${f.neighborhood}` : ""}. Elige otro barrio o revisa el maestro de zonas.`);
      }
      // Las fotos se suben antes de guardar la orden (en una carpeta temporal si es nueva) y quedan registradas en ella.
      const carpeta = editando ? order.order_no : `nuevas/${crypto.randomUUID()}`;
      const subidas = [], fallos = [];
      for (const file of nuevas) { try { subidas.push(await P.subirFoto(carpeta, file)); } catch (e) { fallos.push(e.message); } }
      const photos = [...(order?.photos || []), ...subidas];
      let o;
      if (editando) o = await P.updateOrder(order.id, { ...base, photos, updated_by: session.id, updated_at: new Date().toISOString() });
      else o = await P.createOrder({ ...base, photos, requester_email: session.email || null, created_by: session.id, ...(inicial?.company ? { company: inicial.company } : {}) });
      let aviso = "";
      if (!editando && onGuardada) { try { await onGuardada(o); } catch (e) { aviso = `La orden quedó creada, pero no se pudo marcar el lead: ${e.message}`; } }
      if (!esCliente) { try { await enviar(o, editando ? "Programación de servicio editada" : "Programación de servicio creada"); } catch (e) { aviso = `${aviso} ${e.message}`.trim(); } }
      await reload();
      setMsg(`${esCliente ? "Solicitud registrada" : editando ? "Orden actualizada" : "Servicio programado"}: ${o.order_no}.${fallos.length ? ` Algunas fotos no se subieron: ${fallos.join(" ")}` : ""}${aviso ? ` ${aviso}` : ""}`);
      onClose();
    } catch (e) { setError(e.message); setBusy(false); }
  };

  const lbl = (t, req) => <label className="amg-label">{t}{req ? " *" : ""}</label>;
  return (
    <ui.Modal title={editando ? `Editar ${order.order_no}` : esCliente ? "Nueva solicitud · Ruta Crítica" : "Programar servicio"} onClose={onClose} width={860}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={busy || bloqueada} onClick={guardar}>{busy ? "Guardando..." : editando ? "Guardar cambios" : esCliente ? "Enviar solicitud" : "Programar"}</button></>}>
      {bloqueada && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> Esta orden ya está en gestión o realizada en Asignación: no se puede editar.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div>{lbl("Orden de servicio")}<div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--text-faint)" }}>{order ? order.order_no : "Se genera sola al programar (PS-000001...)"}</div></div>
        {!desdeLead && <div>{lbl("Número de servicio", esCliente || f.request_type === "Ruta Critica")}<input className="amg-input amg-mono" value={f.service_number} onChange={(e) => setF({ ...f, service_number: e.target.value })} placeholder="El de Jamar / Extreme, ej. 5263760" /></div>}
        <div>{lbl("Fecha de programación", true)}<input type="date" className="amg-input" value={f.scheduled_date} onChange={(e) => setF({ ...f, scheduled_date: e.target.value })} /></div>
        <div>{lbl("Nombre del cliente", true)}<input className="amg-input" value={f.customer_name} onChange={(e) => setF({ ...f, customer_name: e.target.value })} /></div>
        <div>{lbl("Teléfono", true)}<input className="amg-input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <div>{lbl("Departamento", true)}
          <select className="amg-select" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value, city: "", neighborhood: "" })}>
            <option value="">Seleccionar...</option>{geo.deptos.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
          </select></div>
        <div>{lbl("Ciudad", true)}
          <select className="amg-select" value={f.city} disabled={!f.department} onChange={(e) => setF({ ...f, city: e.target.value, neighborhood: "" })}>
            <option value="">{f.department ? "Seleccionar..." : "Elige primero el departamento"}</option>{ciudades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select></div>
        <div>{lbl("Barrio", barrios.length > 0)}
          <select className="amg-select" value={f.neighborhood} disabled={!f.city} onChange={(e) => setF({ ...f, neighborhood: e.target.value })}>
            <option value="">{!f.city ? "Elige primero la ciudad" : barrios.length ? "Seleccionar..." : "(Esta ciudad no tiene barrios en el maestro)"}</option>{barrios.map((b) => <option key={b} value={b}>{b}</option>)}
          </select></div>
        <div>{lbl("Tipo de solicitud", true)}
          <select className="amg-select" value={esCliente ? "Ruta Critica" : f.request_type} disabled={esCliente || soloParticular} onChange={(e) => setF({ ...f, request_type: e.target.value })}>{(esCliente ? ["Ruta Critica"] : P.TIPOS_SOLICITUD).map((t) => <option key={t}>{t}</option>)}</select></div>
        <div style={{ gridColumn: "1 / -1" }}>{lbl("Dirección", true)}<input className="amg-input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        <div style={{ gridColumn: "1 / -1" }}>{lbl("Señas")}<input className="amg-input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Conjunto, torre, referencia..." /></div>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "16px 0 8px", borderTop: "1px solid var(--border)", paddingTop: 12 }}>Productos (del maestro) *</div>
      <ProductoPicker onPick={addProduct} esCliente={esCliente} />
      {!esCliente && <ProductoManual onAdd={addProduct} />}
      {products.length > 0 && (
        <table className="amg-table compact" style={{ marginTop: 8 }}>
          <thead><tr><th>Código</th><th>Producto</th><th>Cant.</th>{!esCliente && <th>Min c/u</th>}<th></th></tr></thead>
          <tbody>{products.map((p) => (
            <Fragment key={p.code}>
            <tr>
              <td className="amg-mono">{p.code}</td><td>{p.name}{!esCliente && p.persons === 2 && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-faint)" }}>· 2 personas</span>}</td>
              <td><input type="number" min="1" className="amg-input" style={{ width: 64 }} value={p.quantity} onChange={(e) => setProd(p.code, { quantity: e.target.value })} /></td>
              {!esCliente && <td><input type="number" min="1" className="amg-input" style={{ width: 80 }} value={p.minutes} onChange={(e) => setProd(p.code, { minutes: e.target.value })} /></td>}
              <td><button className="amg-btn ghost" style={{ padding: 4 }} title="Quitar" onClick={() => setProducts((l) => l.filter((x) => x.code !== p.code))}><X size={13} /></button></td>
            </tr>
            {conTarifa && !p.entrega && !yaCotizado(p) && <FilaTarifa tarifas={tarifas} p={p} columnas={5} onElegir={(t) => elegir(p.code, t)} />}
            </Fragment>
          ))}</tbody>
        </table>
      )}
      {!esCliente && <InsumosOrden insumos={insumos} servicio={cobro?.total || 0} />}
      {!esCliente && <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>Tiempo total de armado: <b>{fmt(total)} min</b>. El tiempo sale del maestro de productos; puedes ajustarlo si esta orden lo requiere.</div>}
      {particular && tarifas && !tarifas.length && <div style={{ fontSize: 12, color: "var(--accent)", marginTop: 6 }}>El tarifario de particulares está vacío: configúralo en Maestros → Tarifas particulares para que aquí salga el valor a cobrar.</div>}
      {cobro && !desdeLead && products.length > 0 && <div className="amg-cobro-total" style={{ fontSize: 14, marginTop: 8 }}>Valor a cobrar al cliente: <b>{pesos(cobro.total)}</b>{cobro.pendientes > 0 && <span style={{ fontSize: 12, color: "var(--red)", marginLeft: 8 }}>Falta el valor de {cobro.pendientes} producto(s): no está en el tarifario.</span>}</div>}

      <div style={{ marginTop: 14 }}>{lbl("Cliente reporta")}<textarea className="amg-textarea" rows={2} value={f.customer_report} onChange={(e) => setF({ ...f, customer_report: e.target.value })} placeholder="Ej. Armado del producto, desarme y empaque, jornada AM..." /></div>

      <div style={{ marginTop: 12 }}>{lbl("Fotos o PDF de la solicitud")}
        {(order?.photos || []).length > 0 && <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 4 }}>Ya adjuntas: {order.photos.map((x) => x.name).join(", ")}</div>}
        <label className="amg-btn" style={{ cursor: "pointer" }}><Paperclip size={14} /> {nuevas.length ? `${nuevas.length} archivo(s) por subir` : "Adjuntar archivos"}
          <input type="file" multiple accept="image/*,.pdf" style={{ display: "none" }} onChange={(e) => { setNuevas([...nuevas, ...Array.from(e.target.files)]); e.target.value = ""; }} /></label>
        {nuevas.length > 0 && <span style={{ marginLeft: 8, fontSize: 12 }}>{nuevas.map((x) => x.name).join(", ")} <button className="amg-btn ghost" style={{ padding: 2 }} onClick={() => setNuevas([])}>Quitar</button></span>}
        <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Imágenes o PDF, hasta 10 MB cada uno.</div>
      </div>
      {error && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {error}</div>}
    </ui.Modal>
  );
}

/* ----------------------------------- Detalle y cancelación ----------------------------------- */

function DetalleModal({ ui, esCliente, seguimiento, order: o, servicios, tecnicos, creador, onClose }) {
  const [error, setError] = useState("");
  const abrir = async (ph) => {
    const w = window.open("", "_blank");
    try { const url = await P.urlFoto(ph.path); if (w) w.location.href = url; else window.location.href = url; }
    catch (e) { if (w) w.close(); setError(e.message); }
  };
  const fila = (t, v) => <div><div className="amg-label">{t}</div><div style={{ fontSize: 13 }}>{v || "-"}</div></div>;
  return (
    <ui.Modal title={`Orden ${o.order_no}`} onClose={onClose} width={760} footer={<button className="amg-btn" onClick={onClose}>Cerrar</button>}>
      {o.status === "Cancelada" && <div className="amg-alert danger" style={{ marginBottom: 12 }}><Ban size={14} /> Cancelada{o.cancel_reason ? `: ${o.cancel_reason}` : ""}</div>}
      {esCliente && seguimiento && seguimiento.detalle && <div className="amg-alert" style={{ marginBottom: 12, background: "var(--panel-2)" }}><b>{seguimiento.estado}:</b>&nbsp;{seguimiento.detalle}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
        {fila("Número de servicio", o.service_number)}{fila("Fecha de programación", ui.fmtDate(o.scheduled_date))}{fila("Tipo de solicitud", o.request_type)}{fila("Estado", esCliente ? (seguimiento ? seguimiento.estado : o.status) : P.estadoOrden(o, servicios).texto)}
        {fila("Cliente", o.customer_name)}{fila("Teléfono", o.phone)}{esCliente ? <div /> : fila("Técnico", tecnicos.join(", "))}
        {fila("Departamento", o.department)}{fila("Ciudad", o.city)}{fila("Barrio", o.neighborhood)}
      </div>
      <div style={{ marginBottom: 12 }}>{fila("Dirección", o.address)}</div>
      <div style={{ marginBottom: 12 }}>{fila("Señas", o.notes)}</div>
      <div style={{ marginBottom: 12 }}>{fila("Cliente reporta", o.customer_report)}</div>
      <table className="amg-table compact">
        <thead><tr><th>Código</th><th>Producto</th><th>Cant.</th>{!esCliente && <th>Min c/u</th>}{!esCliente && T.totalOrden(o.products).con > 0 && <><th>Tarifa (línea · sublínea · tamaño)</th><th style={{ textAlign: "right" }}>Valor c/u</th></>}</tr></thead>
        <tbody>{(o.products || []).map((p) => <tr key={p.code}><td className="amg-mono">{p.code}</td><td>{p.name}</td><td className="amg-mono">{p.quantity}</td>{!esCliente && <td className="amg-mono">{p.minutes}</td>}{!esCliente && T.totalOrden(o.products).con > 0 && <><td>{p.tarifa ? [p.tarifa.linea, p.tarifa.sublinea, p.tarifa.tamano].filter(Boolean).join(" · ") : "-"}</td><td className="amg-mono" style={{ textAlign: "right" }}>{p.tarifa && !T.sinValor(p.tarifa.valor) ? pesos(p.tarifa.valor) : "-"}{p.tarifa && p.tarifa.manual ? " (manual)" : ""}</td></>}</tr>)}</tbody>
      </table>
      {!esCliente && T.totalOrden(o.products).con > 0 && <div className="amg-det-cobro" style={{ fontSize: 13, margin: "6px 0" }}>Valor a cobrar al cliente: <b>{pesos(T.totalOrden(o.products).total)}</b>{T.totalOrden(o.products).pendientes > 0 ? ` (falta el valor de ${T.totalOrden(o.products).pendientes} producto(s))` : ""}</div>}
      {!esCliente && <InsumosOrden insumos={o.insumos} servicio={T.totalOrden(o.products).total} />}
      {!esCliente && <div style={{ fontSize: 12.5, margin: "6px 0 12px" }}>Tiempo total: <b>{fmt(o.total_minutes)} min</b></div>}
      {(o.photos || []).length > 0 && <div style={{ marginBottom: 12 }}><div className="amg-label">Fotos / PDF adjuntos</div>
        {o.photos.map((ph) => <button key={ph.path} className="amg-btn ghost" style={{ marginRight: 6, fontSize: 12 }} onClick={() => abrir(ph)}><Paperclip size={12} /> {ph.name}</button>)}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Creada por {creador || "-"} el {String(o.created_at).slice(0, 16).replace("T", " ")}{o.requester_email ? ` · ${o.requester_email}` : ""}</div>
    </ui.Modal>
  );
}

// Reabrir una orden cancelada o realizada. Nada se borra: el resultado, el técnico y la cancelación quedan guardados en el historial del servicio.
function ReabrirModal({ ui, order, hoy, onConfirm, onClose }) {
  const [motivo, setMotivo] = useState("");
  const [fecha, setFecha] = useState(order.scheduled_date >= hoy ? order.scheduled_date : hoy);
  const [busy, setBusy] = useState(false);
  const cancelada = order.status === "Cancelada";
  return (
    <ui.Modal title={`Reabrir ${order.order_no}`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Volver</button><button className="amg-btn primary" disabled={!motivo.trim() || !fecha || busy} onClick={() => { setBusy(true); onConfirm({ motivo: motivo.trim(), fecha }); }}>{busy ? "Reabriendo..." : "Reabrir la orden"}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.6 }}>
        {cancelada
          ? <>La orden vuelve a estar programada y sus servicios quedan <b>Pendientes</b> en Asignación (paso 1) para la fecha elegida.</>
          : <>La orden ya está realizada. Sus servicios vuelven a <b>Pendiente</b>, sin técnico y sin resultado, y entran a Asignación (paso 1) para la fecha elegida. El técnico y el resultado anteriores quedan guardados en el historial del servicio.</>}
      </div>
      <label className="amg-label">Nueva fecha de programación *</label>
      <input type="date" className="amg-input" style={{ width: 170, marginBottom: 10 }} value={fecha} onChange={(e) => setFecha(e.target.value)} />
      <label className="amg-label">Motivo de la reapertura *</label>
      <textarea className="amg-textarea" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </ui.Modal>
  );
}

// Enviar a Carga con técnico (y apoyo opcional) desde Programación.
function AsignarModal({ ui, order, hoy, technicians, servicios, onConfirm, onClose }) {
  const [tecnicoId, setTecnicoId] = useState("");
  const [apoyoId, setApoyoId] = useState("");
  const [fecha, setFecha] = useState(order.scheduled_date >= hoy ? order.scheduled_date : hoy);
  const [busy, setBusy] = useState(false);
  const plano = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toUpperCase();
  const DIAS = ["DOMINGO", "LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO"];
  const lista = useMemo(() => technicians.filter(D.isRouteTech).sort((a, b) => (plano(a.department) === plano(order.department) ? 0 : 1) - (plano(b.department) === plano(order.department) ? 0 : 1) || a.name.localeCompare(b.name, "es")), [technicians, order.department]);
  const tec = technicians.find((t) => t.id === tecnicoId);
  const dia = fecha ? DIAS[new Date(`${fecha}T12:00:00`).getDay()] : "";
  const otroDepto = tec && plano(tec.department) !== plano(order.department);
  const conPyP = tec && tec.picoPlacaDay && plano(tec.picoPlacaDay) === dia;
  const yaEnGestion = servicios.some((s) => s.estadoGestion === "En gestión");
  const etiqueta = (t) => `${t.name} · ${t.department || "sin departamento"}${plano(t.department) === plano(order.department) ? "" : " (otro dpto.)"}`;
  return (
    <ui.Modal title={`Enviar a Carga y asignar · ${order.order_no}`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Volver</button><button className="amg-btn primary" disabled={!tecnicoId || !fecha || busy} onClick={() => { setBusy(true); onConfirm({ tecnicoId, apoyoId, fecha }); }}>{busy ? "Enviando..." : "Enviar a Carga"}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.6 }}>
        Los servicios de la orden ({order.city}{order.neighborhood ? ` · ${order.neighborhood}` : ""}, {order.department}) quedan en Carga como <b>En gestión</b> con el técnico elegido, <b>sin pasar por el motor de Asignación</b>. Aparecen en el Cambio de técnico de esa fecha.
        {yaEnGestion && <div style={{ color: "var(--amber, #b86a00)" }}>Esta orden ya tiene servicios en gestión: se reasignan al técnico que elijas.</div>}
      </div>
      <label className="amg-label">Técnico *</label>
      <select className="amg-select" style={{ marginBottom: 10 }} value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
        <option value="">Seleccionar...</option>{lista.map((t) => <option key={t.id} value={t.id}>{etiqueta(t)}</option>)}
      </select>
      <label className="amg-label">Apoyo (opcional)</label>
      <select className="amg-select" style={{ marginBottom: 10 }} value={apoyoId} onChange={(e) => setApoyoId(e.target.value)}>
        <option value="">Sin apoyo</option>{lista.filter((t) => t.id !== tecnicoId).map((t) => <option key={t.id} value={t.id}>{etiqueta(t)}</option>)}
      </select>
      <label className="amg-label">Fecha de la ruta *</label>
      <input type="date" className="amg-input" style={{ width: 170, marginBottom: 6 }} value={fecha} onChange={(e) => setFecha(e.target.value)} />
      {fecha !== order.scheduled_date && <div style={{ fontSize: 12, color: "var(--text-faint)" }}>La orden pasará de {ui.fmtDate(order.scheduled_date)} a {ui.fmtDate(fecha)}.</div>}
      {otroDepto && <div className="amg-alert" style={{ marginTop: 8, background: "var(--panel-2)" }}><AlertTriangle size={14} /> {tec.name} es de {tec.department || "otro departamento"} y la orden es de {order.department}. Se puede asignar igual.</div>}
      {conPyP && <div className="amg-alert" style={{ marginTop: 8, background: "var(--panel-2)" }}><AlertTriangle size={14} /> {tec.name} tiene pico y placa ese día ({dia.toLowerCase()}).</div>}
    </ui.Modal>
  );
}

function CancelarModal({ ui, order, onConfirm, onClose }) {
  const [motivo, setMotivo] = useState("");
  return (
    <ui.Modal title={`Cancelar ${order.order_no}`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Volver</button><button className="amg-btn primary" disabled={!motivo.trim()} onClick={() => onConfirm(motivo.trim())}>Cancelar la orden</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>La orden dejará de aparecer en Asignación. No se borra: queda registrada como cancelada.</div>
      <label className="amg-label">Motivo *</label>
      <textarea className="amg-textarea" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </ui.Modal>
  );
}
