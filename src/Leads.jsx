import { useState, useEffect, useMemo, useRef } from "react";
import { AlertTriangle, Check, Plus, Download, Pencil, CalendarPlus, MessageCircle, Ban, Wallet, CalendarClock } from "lucide-react";
import * as T from "./lib/tarifas";
import { cargarCausales, CAUSALES_INICIALES } from "./lib/causalesParticulares";
import { cargarCatalogo as cargarPreciosVenta } from "./lib/ventas";
import * as G from "./lib/leads";
import * as D from "./lib/asignacion/data";
import * as P from "./lib/programacion/progData";
import * as maestrosApi from "./lib/maestrosApi";
import { enviarUna } from "./lib/programacion/enviar";
import { cargarGuiones, porDefecto } from "./lib/guiones";
import LeadModal from "./LeadModal";
import { enlaceCatalogo } from "./lib/tv/catalogoPdf";
import LeadGuiones from "./LeadGuiones";
import { enlaceChat, usuarioWsp } from "./lib/whatsapp";
import { OrdenModal } from "./Programacion";
import { FormParticular } from "./InstalacionTVParticulares";
import * as TV from "./lib/tv/tvData";
import { programarParticular } from "./lib/tv/particulares";
import { valorACobrar } from "./lib/tv/tvCobro";
import { esParticular } from "./lib/tv/tvText";
import { reprogramarDejandoElDia, abiertos } from "./lib/asignacion/reprogramar";
import ReprogramarServicio from "./ReprogramarServicio";

/* ============================================================================
   COMERCIAL → LEADS Y COTIZACIONES
   Clientes particulares que preguntan por WhatsApp o redes: desde dónde escriben, qué piden (línea, sublínea y tamaño,
   con el valor del tarifario), en qué terminó y, si aceptan, se programa el servicio desde aquí mismo.
============================================================================ */

const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };
const pct = (v) => (v === null ? "-" : `${(v * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`);
const { cop, hoyLocal, resumenProductos } = G;

// De una consulta de Jamar: el último servicio que se revisó.
const consultado = (l) => { const g = [...(l.gestiones || [])].reverse().find((x) => x.servicio); return g ? `Preguntó por el servicio ${g.servicio}` : "Preguntó por su servicio"; };

export default function Leads({ db, session, persist, addAudit, ui }) {
  const canEdit = session.role === "admin" || session.role === "operador";
  const esAdmin = session.role === "admin";
  const [leads, setLeads] = useState(null);
  const [tarifas, setTarifas] = useState([]);
  const [preciosVenta, setPreciosVenta] = useState([]); // insumos en venta (Comercial → Ventas → Precios y comisiones)
  const insumosVenta = useMemo(() => preciosVenta.filter((x) => x.active).map((x) => ({ id: x.product_id, precio: Number(x.unit_price) || 0, nombre: (db.products || []).find((p) => p.id === x.product_id)?.name }))
    .filter((x) => x.nombre).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), [preciosVenta, db.products]);
  const [causales, setCausales] = useState(CAUSALES_INICIALES); // qué pide el cliente y qué porcentaje de la tarifa paga (Maestros → Causales)
  const [masters, setMasters] = useState(null);
  const [ordenes, setOrdenes] = useState([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState("lista");
  const [form, setForm] = useState(null); // null | { lead?, paso? }
  const [guiones, setGuiones] = useState(porDefecto);
  const [programar, setProgramar] = useState(null); // lead que se está programando
  const [repro, setRepro] = useState(null); // { lead, order, ocupado, error }: servicio que se está reprogramando
  const [programarTv, setProgramarTv] = useState(null); // { lead, order } para crear la instalación de TV
  const [tvCfg, setTvCfg] = useState(TV.TV_CONFIG_DEFAULT);
  const pendienteTv = useRef(null); // instalación de TV que sigue al cerrar la orden de armado
  const porConfirmar = useRef(null); // lead recién programado: falta abrirle el mensaje de confirmación
  const [programarVisita, setProgramarVisita] = useState(null); // { lead, visita }: inspección de diagnóstico que se está programando
  const visitaLista = useRef(null); // lead con la inspección recién programada: se vuelve a abrir en Diagnóstico
  const dbRef = useRef(db); dbRef.current = db; // los pasos encadenados guardan sobre lo más reciente
  const [f, setF] = useState(() => { const h = hoyLocal(); return { desde: `${h.slice(0, 7)}-01`, hasta: h, resultado: "", canal: "", ciudad: "", cobro: "", q: "", anulados: false }; });

  const recargar = async () => {
    try {
      const lista = (await G.listar()).reverse();
      // Lo cobrado de la instalación en Instalación de TV se suma al cobro del lead.
      const servicios = lista.map((l) => G.itemTv(l.productos)?.tv.servicio).filter(Boolean);
      const ofertas = servicios.length ? await TV.loadOffersByServicio(servicios).catch(() => []) : [];
      const cobradoDe = new Map(ofertas.map((o) => [String(o.servicio), Number(o.valor_cobrado) || 0]));
      setLeads(lista.map((l) => ({ ...l, cobrado_tv: cobradoDe.get(String(G.itemTv(l.productos)?.tv.servicio)) || 0 })));
    }
    catch (e) { setError(`${e.message}. ${G.AVISO_SQL}`); setLeads([]); }
  };
  useEffect(() => {
    recargar();
    // Las líneas y precios del tarifario; si todavía no se ha guardado, las líneas de Jamar sin precio.
    cargarPreciosVenta().then(setPreciosVenta).catch((e) => setError(`No se pudieron leer los insumos en venta: ${e.message}`));
    cargarCausales().then(setCausales).catch((e) => setError(`No se pudieron leer las causales de particulares: ${e.message}`));
    Promise.all([T.cargarTarifas(), maestrosApi.fetchAll("assembly_complexity", "line,subline", "id")])
      .then(([t, r]) => setTarifas(t.guardado ? t.filas : T.agregarDeJamar([], r).filas)).catch((e) => setError(`No se pudo leer el tarifario: ${e.message}`));
    cargarGuiones().then(setGuiones).catch((e) => setError(`No se pudieron leer los guiones: ${e.message}`));
    TV.loadTvConfig().then(setTvCfg).catch((e) => setError(`No se pudo leer la tarifa de instalación de TV: ${e.message}`));
    D.loadMasters().then(setMasters).catch((e) => setError(`No se pudieron cargar las zonas: ${e.message}`));
    P.listOrders().then(setOrdenes).catch(() => {});
  }, []);
  const geo = useMemo(() => (masters ? P.listasGeo(masters) : null), [masters]);

  const ciudades = useMemo(() => [...new Set((leads || []).map((l) => l.ciudad).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [leads]);
  const visibles = useMemo(() => {
    const q = T.plano(f.q), digitos = G.soloDigitos(f.q);
    const porCobro = { porCobrar: (l) => G.seCobra(l) && G.saldo(l) > 0, pagados: (l) => G.estadoCobro(l) === "Pagado", tecnico: (l) => G.enManosTecnico(l) > 0 }[f.cobro];
    return (leads || []).filter((l) => (f.anulados || !l.anulado) && (porCobro ? porCobro(l) : (!f.desde || l.fecha >= f.desde) && (!f.hasta || l.fecha <= f.hasta))
      && (!f.resultado || G.estadoDe(l) === f.resultado) && (!f.canal || l.canal === f.canal) && (!f.ciudad || l.ciudad === f.ciudad)
      && (!q || T.plano(`${G.numeroDe(l)} ${l.nombre || ""} ${l.ciudad || ""} ${resumenProductos(l.productos)} ${l.orden_no || ""} ${l.telefono || ""}`).includes(q) || (digitos.length >= 4 && G.soloDigitos(l.telefono).includes(digitos))));
  }, [leads, f]);
  const ind = useMemo(() => G.resumen(visibles), [visibles]);

  if (!leads) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const ordenDe = (l) => (l && l.orden_id ? ordenes.find((o) => o.id === l.orden_id) : null);
  const estadoServicio = (l) => { const o = ordenDe(l); return o ? P.estadoOrden(o, db.services).texto : ""; };
  // Servicio particular ya programado que sigue abierto (la instalación de TV se reprograma en su propio módulo).
  const registrosDe = (o) => (db.services || []).filter((s) => P.esDeOrden(s, o) && abiertos(s));
  const reprogramable = (l) => { const o = ordenDe(l); return o && o.status !== "Cancelada" && !esParticular(o.service_number) && registrosDe(o).length ? o : null; };
  const reprogramar = async ({ fecha, tecnico, motivo }) => {
    const { lead, order } = repro;
    setRepro({ ...repro, ocupado: true, error: "" });
    try {
      const actuales = dbRef.current, hoy = hoyLocal();
      const registros = (actuales.services || []).filter((s) => P.esDeOrden(s, order) && abiertos(s));
      if (!registros.length) throw new Error("Ese servicio ya no está abierto.");
      const ids = new Set(registros.map((s) => s.id));
      const ruta = tecnico ? 1 + (actuales.services || []).reduce((m, s) => (!ids.has(s.id) && s.technicianId === tecnico.id && s.date === fecha && s.estadoGestion === "En gestión" ? Math.max(m, s.rutaOrden || 0) : m), 0) : null;
      const { fotos, movidos } = reprogramarDejandoElDia({ registros, nuevaFecha: fecha, hoy, motivo, userId: session.id, nuevoId: () => crypto.randomUUID(), destino: tecnico ? { tecnico, orden: ruta } : null });
      const services = [...fotos, ...actuales.services.map((s) => movidos.get(s.id) || s)];
      const resumen = `${fotos.length ? "Queda el registro de hoy y se" : "Se"} reprogramó ${order.order_no} para el ${ui.fmtDate(fecha)}${tecnico ? ` con ${tecnico.name.replace(/_/g, " ")}` : ""}. Motivo: ${motivo}`;
      const ok = await persist(addAudit({ ...actuales, services }, { userId: session.id, action: "Servicio reprogramado desde Leads", record: order.order_no, oldValue: ui.fmtDate(order.scheduled_date), newValue: resumen }));
      if (ok === false) throw new Error("No se pudo guardar. Vuelve a intentarlo.");
      setRepro(null); setError("");
      try {
        await P.updateOrder(order.id, { scheduled_date: fecha, updated_by: session.id, updated_at: new Date().toISOString() });
        const actual = await G.leer(lead.id);
        await G.actualizar(lead.id, { gestiones: [...(actual.gestiones || []), { fecha: new Date().toISOString(), usuario: session.name || "", resultado: actual.resultado, nota: resumen }], updated_by: session.id, updated_at: new Date().toISOString() });
        setMsg(`${resumen}.`);
      } catch (e) { setError(`El servicio quedó reprogramado, pero no se pudo actualizar la orden o la cotización: ${e.message}. No lo reprogrames otra vez.`); }
      await recargar(); setOrdenes(await P.listOrders());
    } catch (e) { setRepro((x) => (x ? { ...x, ocupado: false, error: e.message } : x)); }
  };
  const abrir = (lead, paso) => { setForm({ lead, paso }); setMsg(""); setError(""); };
  // Los pagos y el valor acordado se guardan al momento, con su rastro en la auditoría.
  const guardarCobro = async (lead, cambios, detalle) => {
    // Los cambios se aplican sobre lo último guardado, para no pisar un pago que otra persona acaba de registrar.
    const actual = await G.leer(lead.id);
    const out = await G.actualizar(lead.id, { ...cambios(actual), updated_by: session.id, updated_at: new Date().toISOString() });
    persist(addAudit(dbRef.current, { userId: session.id, action: "Cobro de lead comercial", record: G.numeroDe(lead), oldValue: lead.orden_no || "-", newValue: detalle }));
    await recargar();
    return out;
  };

  const guardarLead = async (datos, lead) => {
    const ahora = new Date().toISOString();
    const out = lead ? await G.actualizar(lead.id, { ...datos, updated_by: session.id, updated_at: ahora }) : await G.crear({ ...datos, created_by: session.id });
    await persist(addAudit(dbRef.current, { userId: session.id, action: lead ? "Gestión de lead comercial" : "Lead comercial creado", record: G.numeroDe(out), oldValue: lead ? lead.resultado : "-", newValue: out.resultado }));
    await recargar();
    setMsg(`${G.numeroDe(out)} guardado.`);
    return out;
  };

  const anular = async (l) => {
    const motivo = window.prompt(`Anular ${G.numeroDe(l)} (${l.nombre || l.telefono}). No se borra: queda marcado y deja de contar.\n\nMotivo:`);
    if (motivo === null) return;
    if (!motivo.trim()) { setError("Para anular escribe el motivo."); return; }
    try {
      await G.actualizar(l.id, { anulado: true, anulado_motivo: motivo.trim(), updated_by: session.id, updated_at: new Date().toISOString() });
      persist(addAudit(dbRef.current, { userId: session.id, action: "Lead comercial anulado", record: G.numeroDe(l), oldValue: l.resultado, newValue: motivo.trim() }));
      await recargar(); setMsg(`${G.numeroDe(l)} anulado.`);
    } catch (e) { setError(e.message); }
  };

  // La orden creada queda enlazada al lead y la cotización pasa a efectiva.
  const enlazarOrden = async (lead, o) => {
    const total = T.totalOrden(o.products).total;
    const nota = { fecha: new Date().toISOString(), usuario: session.name || "", resultado: "Efectiva", nota: `Servicio programado: ${o.order_no} para el ${ui.fmtDate(o.scheduled_date)}` };
    const tv = G.itemTv(lead.productos);
    const conTv = total && tv && tv.tv.quiere === "si" ? total + (Number(tv.valor) || 0) : total;
    const out = await G.actualizar(lead.id, { resultado: "Efectiva", motivo: null, orden_id: o.id, orden_no: o.order_no, etapa: "cobro", valor_cotizado: conTv ? conTv + G.valorInsumos(lead.productos) : lead.valor_cotizado, gestiones: [...(lead.gestiones || []), nota], updated_by: session.id, updated_at: new Date().toISOString() });
    await persist(addAudit(dbRef.current, { userId: session.id, action: "Lead comercial programado", record: G.numeroDe(lead), oldValue: lead.resultado, newValue: o.order_no }));
    return out;
  };

  // Con el servicio ya programado se abre la conversación en el cierre, con el mensaje de confirmación y los datos para pagar.
  const confirmar = () => { const lead = porConfirmar.current; porConfirmar.current = null; if (lead) setForm({ lead, paso: "cierre" }); };

  // Qué se programa: el armado (y, después, la instalación de TV si la pidió), o solo la instalación.
  const iniciarProgramacion = (lead) => {
    setMsg(""); setError("");
    if (G.llevaTv(lead.productos, tvCfg.sublineas) && !G.itemTv(lead.productos)) { setForm({ lead, paso: "cotizacion", aviso: "Antes de programar, pregúntale si requiere la instalación del TV y el soporte, y marca Sí o No." }); return; }
    if (!lead.orden_no && (G.paraOrden(lead.productos) || !G.tvPendiente(lead))) setProgramar(lead);
    else if (G.tvPendiente(lead)) setProgramarTv({ lead, order: ordenDe(lead) });
  };

  const inicialTv = ({ lead, order }) => {
    const tv = G.itemTv(lead.productos);
    const sitio = order
      ? { cliente: order.customer_name, telefono: order.phone, department: order.department, city: order.city, neighborhood: order.neighborhood || "", direccion: order.address, fecha: order.scheduled_date }
      : { cliente: lead.nombre || "", telefono: usuarioWsp(lead.telefono) ? "" : lead.telefono || "", direccion: lead.direccion || "", fecha: G.mananaLocal(), ...(geo ? G.ubicacionEnMaestro(geo, lead) : {}) };
    return { ...sitio, senas: `Cotización ${G.numeroDe(lead)}${order ? `. Junto con el armado ${order.order_no}` : ""}${usuarioWsp(lead.telefono) ? `. WhatsApp ${lead.telefono}` : ""}`, tvs: tv.tv.tvs, valor: tv.valor };
  };

  const guardarTv = async (datos) => {
    const { lead } = programarTv;
    const r = await programarParticular({ f: datos, cfg: tvCfg, masters, session, db: dbRef.current, persist, addAudit, uid: ui.uid, fmtDate: ui.fmtDate });
    const numero = r.order.service_number;
    setProgramarTv(null);
    try {
      const actual = await G.leer(lead.id);
      const valor = valorACobrar(r.offer), antes = Number(G.itemTv(actual.productos)?.valor) || 0;
      const productos = actual.productos.map((p) => (p.tv ? { ...p, valor, tv: { ...p.tv, servicio: numero, orden_id: r.order.id } } : p));
      const nota = { fecha: new Date().toISOString(), usuario: session.name || "", resultado: "Efectiva", nota: `Instalación de TV programada: ${numero} para el ${ui.fmtDate(datos.fecha)}` };
      porConfirmar.current = await G.actualizar(lead.id, { productos, valor_cotizado: (Number(actual.valor_cotizado) || 0) - antes + valor, resultado: "Efectiva", motivo: null, etapa: "cobro", ...(actual.orden_no ? {} : { orden_id: r.order.id, orden_no: r.order.order_no }), gestiones: [...(actual.gestiones || []), nota], updated_by: session.id, updated_at: new Date().toISOString() });
      setMsg((m) => `${m} ${numero} programada en Instalación de TV para el ${ui.fmtDate(datos.fecha)}${r.extra}.${r.aviso}`.trim());
    } catch (e) { setError(`La instalación ${numero} quedó creada en Instalación de TV, pero no se pudo marcar el lead: ${e.message}. No la programes otra vez.`); }
    await recargar(); setOrdenes(await P.listOrders());
    confirmar();
  };

  const inicialOrden = (lead) => ({
    customer_name: lead.nombre || "", phone: usuarioWsp(lead.telefono) ? "" : lead.telefono || "", address: lead.direccion || "",
    ...(geo ? G.ubicacionEnMaestro(geo, lead) : {}),
    products: G.productosParaOrden(lead, masters),
    insumos: G.insumosDeOrden(lead),
    customer_report: `Cotización ${G.numeroDe(lead)} (${lead.canal})${G.descuentoDe(lead.productos) ? ` · Con ${G.descuentoDe(lead.productos)} % de descuento` : ""}${usuarioWsp(lead.telefono) ? ` · WhatsApp ${lead.telefono}` : ""}`,
    company: "PARTICULAR",
    scheduled_date: G.mananaLocal(),
  });

  // La inspección de diagnóstico: un servicio particular aparte, sin costo. No cambia el resultado ni es la orden de la venta.
  const visitaDe = (l) => {
    const g = [...(l?.gestiones || [])].reverse().find((x) => x.diagnostico?.orden_id);
    const o = g && ordenes.find((x) => x.id === g.diagnostico.orden_id);
    return o ? { ...o, estado: P.estadoOrden(o, db.services).texto } : null;
  };
  const inicialVisita = ({ lead, visita }) => ({
    ...inicialOrden(lead), products: [G.productoDiagnostico()], insumos: null, scheduled_date: visita.fecha || G.mananaLocal(),
    customer_report: `VISITA DE DIAGNÓSTICO (sin costo): ${visita.para === "medir" ? "medir antes de instalar" : "confirmar la cotización"}. Cotización ${G.numeroDe(lead)}${usuarioWsp(lead.telefono) ? ` · WhatsApp ${lead.telefono}` : ""}`,
  });
  const enlazarVisita = async ({ lead, visita }, o) => {
    const actual = await G.leer(lead.id);
    const nota = { fecha: new Date().toISOString(), usuario: session.name || "", resultado: G.estadoDe(actual), paso: "diagnostico", diagnostico: { ...visita, fecha: o.scheduled_date, orden_no: o.order_no, orden_id: o.id }, nota: `Inspección de diagnóstico programada: ${o.order_no} para el ${ui.fmtDate(o.scheduled_date)}` };
    visitaLista.current = await G.actualizar(lead.id, { etapa: "diagnostico", gestiones: [...(actual.gestiones || []), nota], updated_by: session.id, updated_at: new Date().toISOString() });
    await persist(addAudit(dbRef.current, { userId: session.id, action: "Inspección de diagnóstico programada", record: G.numeroDe(lead), oldValue: "-", newValue: o.order_no }));
  };

  const exportar = async () => {
    const XL = await import("xlsx");
    const libro = XL.utils.book_new();
    const add = (nombre, filas, anchos) => { const h = XL.utils.aoa_to_sheet(filas); h["!cols"] = anchos.map((wch) => ({ wch })); XL.utils.book_append_sheet(libro, h, nombre); };
    add("Gestiones", [["Registro", "Fecha", "Canal", "Cliente", "Teléfono", "Departamento", "Ciudad", "Barrio", "Productos", "Valor cotizado", "Resultado", "Motivo", "Orden", "Estado del servicio", "Valor a cobrar", "Recibido", "Saldo", "Cobro", "Objeciones", "Notas"],
      ...visibles.map((l) => [G.numeroDe(l), l.fecha, l.canal, l.nombre || "", l.telefono, l.departamento || "", l.ciudad || "", l.barrio || "", resumenProductos(l.productos), Number(l.valor_cotizado) || 0, l.anulado ? "Anulado" : G.estadoDe(l), l.motivo || "", l.orden_no || "", estadoServicio(l), G.seCobra(l) ? G.valorCobrar(l) : "", G.cobrado(l), G.seCobra(l) ? G.saldo(l) : "", G.estadoCobro(l), (l.objeciones || []).join(", "), (l.gestiones || []).map((g) => g.nota).filter(Boolean).join(" | ")])],
      [11, 11, 11, 24, 13, 16, 18, 16, 40, 14, 20, 24, 11, 18, 14, 12, 12, 11, 30, 50]);
    add("Pagos", [["Registro", "Orden", "Cliente", "Fecha del pago", "Valor", "Forma", "Recibe", "Entregado a Biver", "Referencia", "Anulado"],
      ...visibles.flatMap((l) => (l.pagos || []).map((p) => [G.numeroDe(l), l.orden_no || "", l.nombre || l.telefono, p.fecha, Number(p.valor) || 0, p.forma, p.recibio, p.recibio === "Técnico" ? (p.entregado ? "SI" : "NO") : "", p.referencia || "", p.anulado ? p.anulado_motivo : ""]))], [11, 11, 26, 13, 12, 18, 10, 16, 20, 24]);
    add("Objeciones", [["Objeción", "Veces", "Terminaron efectivas", "No efectivas"], ...G.porObjecion(G.comerciales(visibles)).map((x) => [x.objecion, x.veces, x.efectivas, x.noEfectivas])], [30, 8, 20, 13]);
    add("Dónde escriben", [["Ciudad", "Contactos", "Efectivas", "Sin cobertura", "Valor efectivo"], ...G.agrupar(G.comerciales(visibles), (l) => [l.ciudad, l.departamento].filter(Boolean).join(", ")).map((x) => [x.nombre, x.total, x.efectivas, x.sinCobertura, x.valor])], [32, 11, 11, 14, 16]);
    add("Qué piden", [["Línea", "Sublínea", "Unidades", "Contactos", "Efectivas", "Valor efectivo"], ...G.porProducto(G.comerciales(visibles)).map((x) => [x.linea, x.sublinea, x.unidades, x.contactos, x.efectivas, x.valor])], [22, 28, 11, 11, 11, 16]);
    add("Por canal", [["Canal", "Contactos", "Efectivas", "Sin cobertura", "Valor efectivo"], ...G.agrupar(G.comerciales(visibles), (l) => l.canal).map((x) => [x.nombre, x.total, x.efectivas, x.sinCobertura, x.valor])], [18, 11, 11, 14, 16]);
    XL.writeFile(libro, `leads_${f.desde || "inicio"}_${f.hasta || "hoy"}.xlsx`);
  };

  const tablaGrupos = (titulo, filas, primera, clase) => (
    <div className={`amg-card ${clase}`} style={{ overflowX: "auto" }}>
      <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>{titulo}</div>
      <table className="amg-table compact">
        <thead><tr><th>{primera}</th><th style={{ textAlign: "right" }}>Contactos</th><th style={{ textAlign: "right" }}>Efectivas</th><th style={{ textAlign: "right" }}>Sin cobertura</th><th style={{ textAlign: "right" }}>Valor efectivo</th></tr></thead>
        <tbody>{filas.map((x) => <tr key={x.nombre}><td>{x.nombre}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.total}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.efectivas}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.sinCobertura}</td><td className="amg-mono" style={{ textAlign: "right" }}>{cop(x.valor)}</td></tr>)}
          {!filas.length && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 14 }}>Sin datos.</td></tr>}</tbody>
      </table>
    </div>
  );
  const productosPedidos = G.porProducto(G.comerciales(visibles));
  const motivos = G.agrupar(visibles.filter((l) => l.resultado === "No efectiva"), (l) => l.motivo);

  return (
    <div className="amg-leads">
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 10, ...okBox }}><Check size={15} /> {msg}</div>}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <label style={{ fontSize: 12.5 }}>Desde <input type="date" className="amg-input amg-l-desde" style={{ width: 140 }} value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label style={{ fontSize: 12.5 }}>Hasta <input type="date" className="amg-input amg-l-hasta" style={{ width: 140 }} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        <select className="amg-select amg-l-resultado" style={{ width: 190 }} value={f.resultado} onChange={(e) => setF({ ...f, resultado: e.target.value })}><option value="">Todos los resultados</option>{G.ESTADOS.map((r) => <option key={r}>{r}</option>)}</select>
        <select className="amg-select amg-l-canal" style={{ width: 150 }} value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}><option value="">Todos los canales</option>{G.CANALES.map((r) => <option key={r}>{r}</option>)}</select>
        <select className="amg-select amg-l-ciudad" style={{ width: 180 }} value={f.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })}><option value="">Todas las ciudades</option>{ciudades.map((r) => <option key={r}>{r}</option>)}</select>
        <select className="amg-select amg-l-cobro" style={{ width: 215 }} title="Los filtros de cobro miran todas las fechas" value={f.cobro} onChange={(e) => setF({ ...f, cobro: e.target.value })}><option value="">Todos los cobros</option><option value="porCobrar">Por cobrar (todas las fechas)</option><option value="pagados">Pagados (todas las fechas)</option><option value="tecnico">Plata en manos del técnico</option></select>
        <input className="amg-input amg-l-buscar" style={{ width: 210 }} placeholder="Buscar cliente, teléfono, orden..." value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button type="button" className="amg-btn amg-l-excel" disabled={!visibles.length} onClick={exportar}><Download size={14} /> Excel</button>
          {canEdit && <button type="button" className="amg-btn primary amg-l-nuevo" onClick={() => abrir(undefined)}><Plus size={14} /> Nueva conversación</button>}
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 10, marginBottom: 12 }}>
        <ui.StatCard label="Contactos" value={ind.total} sub={`${ind.seguimiento} en seguimiento${ind.vacantes || ind.consultas ? ` · ${[ind.vacantes && `${ind.vacantes} por vacantes`, ind.consultas && `${ind.consultas} de Jamar`].filter(Boolean).join(" y ")}, aparte` : ""}`} />
        <ui.StatCard label="Cotizaciones efectivas" value={ind.efectivas} sub={`${pct(ind.efectividad)} de efectividad`} />
        <ui.StatCard label="Abandonos" value={ind.abandonos} sub="Dejaron de responder" />
        <ui.StatCard label="Sin cobertura" value={ind.sinCobertura} sub={ind.noPrestamos ? `${ind.noPrestamos} piden algo que no prestamos` : "No se pudieron atender"} />
        <ui.StatCard label="Valor cotizado" value={cop(ind.valorCotizado)} sub="En los registros filtrados" />
        <ui.StatCard label="Valor efectivo" value={cop(ind.valorEfectivo)} sub="De las cotizaciones efectivas" />
        <ui.StatCard label="Por cobrar" value={cop(ind.porCobrar)} sub={ind.enManosTecnico ? `${cop(ind.enManosTecnico)} en manos del técnico` : "Saldo de lo efectivo"} />
        <ui.StatCard label="Cobrado" value={cop(ind.cobrado)} sub="Pagos registrados" />
      </div>

      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 12 }}>
        <div className={`amg-tab ${tab === "lista" ? "active" : ""}`} onClick={() => setTab("lista")}>Gestiones ({visibles.length})</div>
        <div className={`amg-tab ${tab === "indicadores" ? "active" : ""}`} onClick={() => setTab("indicadores")}>Indicadores</div>
        <div className={`amg-tab ${tab === "guiones" ? "active" : ""}`} onClick={() => setTab("guiones")}>Guiones</div>
        <label style={{ marginLeft: "auto", fontSize: 12, display: "flex", gap: 5, alignItems: "center", color: "var(--text-dim)" }}><input type="checkbox" checked={f.anulados} onChange={(e) => setF({ ...f, anulados: e.target.checked })} /> Ver anulados</label>
      </div>

      {tab === "lista" && (
        <div className="amg-card" style={{ overflow: "auto", maxHeight: "calc(100vh - 400px)", minHeight: 200 }}>
          <table className="amg-table compact amg-tab-leads">
            <thead><tr><th>Registro</th><th>Cliente</th><th>Canal</th><th>Desde</th><th>Pide</th><th style={{ textAlign: "right" }}>Cotizado</th><th>Resultado</th><th>Cobro</th><th></th></tr></thead>
            <tbody>
              {visibles.slice(0, 500).map((l) => (
                <tr key={l.id} data-lead={G.numeroDe(l)} style={l.anulado ? { opacity: 0.5 } : undefined}>
                  <td className="amg-mono" style={{ whiteSpace: "nowrap" }}><b>{G.numeroDe(l)}</b><div style={{ fontSize: 11, color: "var(--text-faint)" }}>{ui.fmtDate(l.fecha)}</div></td>
                  <td>{l.nombre || "-"}<div className="amg-mono" style={{ fontSize: 11, color: "var(--text-faint)" }}>{l.telefono}</div></td>
                  <td>{l.canal}</td>
                  <td>{l.ciudad || "-"}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{[l.barrio, l.departamento].filter(Boolean).join(" · ")}</div></td>
                  <td><ui.HoverText text={resumenProductos(l.productos) || "-"} maxChars={36} /></td>
                  <td className="amg-mono" style={{ textAlign: "right" }}>{Number(l.valor_cotizado) ? cop(l.valor_cotizado) : "-"}</td>
                  <td>{l.anulado ? <ui.Badge text="Anulado" color="gray" /> : <ui.Badge text={G.estadoDe(l)} color={G.COLOR_RESULTADO[G.estadoDe(l)]} />}
                    <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>{l.anulado ? l.anulado_motivo : l.orden_no ? `${l.orden_no}${estadoServicio(l) ? ` · ${estadoServicio(l)}` : ""}` : G.estadoDe(l) === G.ABANDONO ? "Dejó de responder" : G.estadoDe(l) === G.VACANTE ? "Preguntó por trabajo" : G.estadoDe(l) === G.CONSULTA ? consultado(l) : l.motivo || (l.resultado === "En seguimiento" && (l.gestiones || []).some((g) => g.paso) ? `${(l.gestiones || []).filter((g) => g.paso).length} recordatorio(s) enviado(s)` : "")}{!l.anulado && G.itemTv(l.productos)?.tv.servicio ? ` · TV ${G.itemTv(l.productos).tv.servicio}` : ""}</div></td>
                  <td>{G.estadoCobro(l) ? (<><ui.Badge text={G.estadoCobro(l)} color={G.COLOR_COBRO[G.estadoCobro(l)]} />{G.saldo(l) > 0 && <div className="amg-mono" style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Saldo {cop(G.saldo(l))}</div>}</>) : <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {enlaceChat(l.telefono) && <a className="amg-btn ghost amg-l-wsp" style={{ padding: 4 }} title="Abrir el chat de WhatsApp" href={enlaceChat(l.telefono)} target="_blank" rel="noreferrer"><MessageCircle size={14} /></a>}
                    {canEdit && !l.anulado && <button type="button" className="amg-btn ghost amg-l-editar" style={{ padding: 4 }} title="Seguir la conversación" onClick={() => abrir(l)}><Pencil size={14} /></button>}
                    {canEdit && G.seCobra(l) && <button type="button" className="amg-btn ghost amg-l-cobrar" style={{ padding: 4 }} title="Control de cobro" onClick={() => abrir(l, "cobro")}><Wallet size={14} /></button>}
                    {canEdit && !l.anulado && (!l.orden_no || G.tvPendiente(l)) && l.resultado !== "Sin cobertura" && l.resultado !== "No prestamos el servicio" && <button type="button" className="amg-btn ghost amg-l-programar" style={{ padding: "2px 6px", fontSize: 11.5 }} title={l.orden_no ? "Programar la instalación de TV" : "Programar el servicio particular"} disabled={!masters} onClick={() => iniciarProgramacion(l)}><CalendarPlus size={13} /> {l.orden_no ? "Programar TV" : "Programar"}</button>}
                    {canEdit && !l.anulado && reprogramable(l) && <button type="button" className="amg-btn ghost amg-l-reprogramar" style={{ padding: "2px 6px", fontSize: 11.5 }} title="Dejar el registro de hoy y pasar el servicio a otra fecha" onClick={() => { setMsg(""); setError(""); setRepro({ lead: l, order: reprogramable(l) }); }}><CalendarClock size={13} /> Reprogramar</button>}
                    {esAdmin && !l.anulado && !l.orden_no && <button type="button" className="amg-btn ghost amg-l-anular" style={{ padding: 4 }} title="Anular" onClick={() => anular(l)}><Ban size={14} color="var(--red)" /></button>}
                  </td>
                </tr>
              ))}
              {!visibles.length && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>No hay gestiones con esos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "indicadores" && (
        <div style={{ display: "grid", gap: 12 }}>
          {tablaGrupos("Por resultado", G.agrupar(visibles, G.estadoDe), "Resultado", "amg-g-resultado")}
          {tablaGrupos("Dónde nos escriben", G.agrupar(G.comerciales(visibles), (l) => [l.ciudad, l.departamento].filter(Boolean).join(", ")), "Ciudad", "amg-g-ciudad")}
          {tablaGrupos("Por canal", G.agrupar(G.comerciales(visibles), (l) => l.canal), "Canal", "amg-g-canal")}
          <div className="amg-card amg-g-producto" style={{ overflowX: "auto" }}>
            <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Qué productos piden</div>
            <table className="amg-table compact">
              <thead><tr><th>Línea</th><th>Sublínea</th><th style={{ textAlign: "right" }}>Unidades</th><th style={{ textAlign: "right" }}>Contactos</th><th style={{ textAlign: "right" }}>Efectivas</th><th style={{ textAlign: "right" }}>Valor efectivo</th></tr></thead>
              <tbody>{productosPedidos.map((x) => <tr key={`${x.linea}|${x.sublinea}`}><td>{x.linea}</td><td>{x.sublinea}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.unidades}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.contactos}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.efectivas}</td><td className="amg-mono" style={{ textAlign: "right" }}>{cop(x.valor)}</td></tr>)}
                {!productosPedidos.length && <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-faint)", padding: 14 }}>Sin datos.</td></tr>}</tbody>
            </table>
          </div>
          {motivos.length > 0 && tablaGrupos("Por qué no quisieron el servicio", motivos, "Motivo", "amg-g-motivo")}
          <div className="amg-card amg-g-objecion" style={{ overflowX: "auto" }}>
            <div style={{ padding: "12px 14px 0", fontWeight: 600 }}>Objeciones que aparecen</div>
            <table className="amg-table compact">
              <thead><tr><th>Objeción</th><th style={{ textAlign: "right" }}>Veces</th><th style={{ textAlign: "right" }}>Terminaron efectivas</th><th style={{ textAlign: "right" }}>No efectivas</th></tr></thead>
              <tbody>{G.porObjecion(G.comerciales(visibles)).map((x) => <tr key={x.objecion}><td>{x.objecion}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.veces}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.efectivas}</td><td className="amg-mono" style={{ textAlign: "right" }}>{x.noEfectivas}</td></tr>)}
                {!G.porObjecion(G.comerciales(visibles)).length && <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--text-faint)", padding: 14 }}>Sin datos.</td></tr>}</tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "guiones" && <LeadGuiones datosPago={tvCfg.datosPago} catalogoSubido={enlaceCatalogo(tvCfg.catalogo)} guiones={guiones} session={session} db={db} persist={persist} addAudit={addAudit} onGuardado={setGuiones} />}

      {form && <LeadModal ui={ui} session={session} leads={leads} services={db.services} technicians={db.technicians} lead={form.lead} pasoInicial={form.paso} aviso={form.aviso} tarifas={tarifas} causales={causales} insumosVenta={insumosVenta} geo={geo} masters={masters} tvCfg={tvCfg} guiones={guiones} orden={ordenDe(form.lead)} estadoServicio={estadoServicio(form.lead)} visitaOrden={visitaDe(form.lead)} onCobro={guardarCobro} onClose={() => setForm(null)}
        onSave={async (datos, yProgramar, visita) => { const out = await guardarLead(datos, form.lead); setForm(null); setError(""); if (yProgramar) iniciarProgramacion(out); else if (visita) setProgramarVisita({ lead: out, visita }); }} />}

      {programarVisita && masters && <OrdenModal ui={ui} masters={masters} session={session} esCliente={false} order={undefined} ordenes={ordenes} servicios={[]} soloParticular
        inicial={inicialVisita(programarVisita)} onClose={() => { setProgramarVisita(null); const lead = visitaLista.current; visitaLista.current = null; if (lead) setForm({ lead, paso: "diagnostico" }); }}
        enviar={(o, accion) => enviarUna(o, accion, { db: dbRef.current, session, persist, addAudit, masters, uid: ui.uid })}
        onGuardada={(o) => enlazarVisita(programarVisita, o)}
        reload={async () => { await recargar(); setOrdenes(await P.listOrders()); }} setMsg={setMsg} />}

      {repro && <ReprogramarServicio ui={ui} orden={repro.order} registros={registrosDe(repro.order)} technicians={db.technicians} hoy={hoyLocal()} ocupado={repro.ocupado} error={repro.error} onClose={() => setRepro(null)} onGuardar={reprogramar} />}

      {programar && masters && <OrdenModal ui={ui} masters={masters} session={session} esCliente={false} order={undefined} ordenes={ordenes} servicios={[]} soloParticular
        inicial={inicialOrden(programar)} onClose={() => { setProgramar(null); if (pendienteTv.current) { porConfirmar.current = pendienteTv.current.lead; setProgramarTv(pendienteTv.current); pendienteTv.current = null; } else confirmar(); }}
        enviar={(o, accion) => enviarUna(o, accion, { db: dbRef.current, session, persist, addAudit, masters, uid: ui.uid })}
        onGuardada={async (o) => { const out = await enlazarOrden(programar, o); if (G.tvPendiente(out)) pendienteTv.current = { lead: out, order: o }; else porConfirmar.current = out; }}
        reload={async () => { await recargar(); setOrdenes(await P.listOrders()); }} setMsg={setMsg} />}

      {programarTv && masters && <FormParticular ui={ui} cfg={tvCfg} masters={masters} db={db} order={null} offer={null} inicial={inicialTv(programarTv)}
        onClose={() => { setProgramarTv(null); setMsg((m) => `${m} La instalación de TV quedó sin programar: usa «Programar TV».`.trim()); confirmar(); }} onSave={guardarTv} />}
    </div>
  );
}

