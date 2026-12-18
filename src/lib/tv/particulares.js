// Instalación de TV a clientes particulares (no vienen de Jamar).
// Recorren el mismo camino que cualquier servicio: una orden de Programación (empresa PARTICULAR, número INSTTV-0001) que pasa a Asignación / Carga,
// más su oferta de Instalación de TV ya aceptada, para Ejecución y cobro y Conciliación. El consecutivo y las sincronizaciones están en sql/93.
import { supabase } from "../supabaseClient";
import * as P from "../programacion/progData";
import { rowsToServiceRecords } from "../asignacion/data";
import * as T from "./tvData";
import { valorACobrar } from "./tvCobro";
import { esParticular, unir } from "./tvText";

export const EMPRESA = "PARTICULAR";
export const TIPO_SOLICITUD = "Instalación de Tv";
export const FALTA_SQL = "Falta correr el SQL de instalaciones particulares (sql/93) en Supabase.";

export const nombreProducto = (tvs) => {
  const p = tvs.map((t) => Number(t.pulgadas) || 0);
  return p.length > 1 ? `Instalación de ${p.length} TV (${unir(p.map((x) => `${x}"`))})` : `Instalación de TV${p[0] ? ` ${p[0]}"` : ""}`;
};

// Valor y minutos según las pulgadas y adicionales de cada televisor (los de la configuración; al editar, lo que ya llevaba conserva su valor).
export const precioDe = (cfg, offer, f) => T.calcPrecioTvs({ ...T.cfgEstrato(cfg, f.estrato), acciones: T.accionesDisponibles(cfg, offer) }, f.tvs);

// Formulario → orden de Programación.
export function ordenDe(f, precio) {
  return {
    customer_name: f.cliente.trim(), phone: f.telefono.trim(), customer_document: f.documento.trim() || null,
    department: f.department, city: f.city, neighborhood: f.neighborhood || null, address: f.direccion.trim(), notes: f.senas.trim() || null, customer_report: null,
    scheduled_date: f.fecha, request_type: TIPO_SOLICITUD, company: EMPRESA,
    products: [{ code: "INSTTV", name: nombreProducto(f.tvs), quantity: 1, minutes: precio.minutos, persons: 1, line: "", subline: "" }],
    total_minutes: precio.minutos,
  };
}

// Formulario → datos de la oferta. tiempo_min va en 0: los minutos ya están en el servicio (si no, Asignación los sumaría dos veces).
function datosOferta(f, cfg, offer, precio, region) {
  return {
    fecha_prog: f.fecha, cliente: f.cliente.trim(), telefonos: f.telefono.trim(), direccion: f.direccion.trim(), ciudad: f.city, departamento: f.department,
    region: region ?? null, productos: nombreProducto(f.tvs),
    ...T.camposTvs(T.cfgEstrato(cfg, f.estrato), offer, f.tvs),
    estrato: f.estrato ?? null, // estrato con el que se calculó la tarifa (sql/112)
    valor_total: f.valor === "" || f.valor === null || f.valor === undefined ? precio.total : Number(f.valor),
    forma_pago: f.formaPago || null, descuento_cliente: !!f.descuento, tiempo_min: 0,
  };
}

// Qué falta en el formulario ("" si está completo).
export function faltaEn(f, barrios) {
  const campo = [["cliente", "Nombre del cliente"], ["telefono", "Teléfono"], ["department", "Departamento"], ["city", "Ciudad"], ["direccion", "Dirección"], ["fecha", "Fecha de la instalación"], ["pulgadas", "Pulgadas del TV"], ["formaPago", "Forma de pago"]]
    .find(([k]) => !String((k === "pulgadas" ? f.tvs[0].pulgadas : f[k]) || "").trim());
  if (campo) return `Falta: ${campo[1]}.`;
  const sin = f.tvs.length > 1 ? f.tvs.findIndex((t) => !String(t.pulgadas || "").trim()) : -1;
  if (sin >= 0) return `Falta: Pulgadas del TV ${sin + 1} (o quítalo).`;
  if (!/\d{7,}/.test(f.telefono.replace(/[\s.\-]/g, ""))) return "Escribe un teléfono válido (mínimo 7 dígitos).";
  if (barrios.length > 0 && !f.neighborhood) return "Elige el barrio (la ciudad tiene barrios en el maestro).";
  if (f.tvs.some((t) => !(Number(t.pulgadas) > 0))) return "Las pulgadas deben ser un número mayor que cero.";
  if (f.valor !== "" && f.valor !== null && f.valor !== undefined && !(Number(f.valor) > 0)) return "El valor a cobrar debe ser mayor que cero.";
  return "";
}

// Filas de Asignación de la orden; falla si la dirección no queda ubicada en una zona.
function filasUbicadas(orden, masters) {
  const filas = P.ordenAFilas(orden, masters);
  if (P.filasSinZona(filas).length) throw new Error(`No se pudo ubicar la zona de ${orden.city}${orden.neighborhood ? ` · ${orden.neighborhood}` : ""}. Elige otro barrio o revisa el maestro de zonas.`);
  return filas;
}

export async function siguienteNumero() {
  const { data, error } = await supabase.rpc("tv_siguiente_particular");
  if (error) throw new Error(/tv_siguiente_particular|schema cache|does not exist/i.test(error.message) ? FALTA_SQL : error.message);
  if (!data) throw new Error(FALTA_SQL);
  return String(data);
}

// Crea la orden y la oferta. Devuelve { order, offer, filas } (los servicios los guarda quien llama, con la auditoría).
export async function crearParticular({ f, cfg, masters, session }) {
  const precio = precioDe(cfg, null, f);
  const orden = ordenDe(f, precio);
  // Se valida la zona antes de pedir el número, para no gastar consecutivos.
  filasUbicadas({ ...orden, order_no: "PREVIA", service_number: "INSTTV-0000" }, masters);
  const servicio = await siguienteNumero();
  const order = await P.createOrder({ ...orden, service_number: servicio, photos: [], requester_email: session.email || null, created_by: session.id });
  const filas = filasUbicadas(order, masters);
  const { data: offer, error } = await supabase.from("tv_offers")
    .insert({ servicio, estado: "Aceptó", intentos: 0, gestor_id: session.id, observacion: f.senas.trim() || null, ...datosOferta(f, cfg, null, precio, filas[0] && filas[0].region) })
    .select().single();
  if (error) {
    if (/televisores/i.test(error.message)) error.message = T.FALTA_SQL_TVS;
    // La orden no se borra: se deja cancelada con el motivo.
    await P.updateOrder(order.id, { status: "Cancelada", cancel_reason: `No se pudo crear la instalación: ${error.message}`, updated_by: session.id, updated_at: new Date().toISOString() }).catch(() => {});
    throw new Error(error.message);
  }
  return { order, offer, filas };
}

// Guarda los servicios (con su auditoría) y, si se eligió técnico, los deja en Carga con él.
export async function guardarServiciosParticular({ db, persist, addAudit, session, order, services, tecnicoId, apoyoId, fecha, accion, detalle }) {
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
}

// Instalación nueva completa: orden + oferta + servicio en Asignación. La usan Instalación de TV y Comercial → Leads.
export async function programarParticular({ f, cfg, masters, session, db, persist, addAudit, uid, fmtDate }) {
  const { order, offer, filas } = await crearParticular({ f, cfg, masters, session });
  let aviso = "", extra = "";
  try {
    const services = P.sincronizarServicios(db.services, order, filas, session, uid).services;
    extra = await guardarServiciosParticular({ db, persist, addAudit, session, order, services, tecnicoId: f.tecnicoId || "", apoyoId: f.apoyoId, fecha: f.fecha, accion: "Instalación de TV particular programada",
      detalle: `${order.customer_name} · ${fmtDate(f.fecha)} · ${T.fmtCOP(valorACobrar(offer))}` });
  } catch (e) { aviso = ` ${e.message}`; }
  return { order, offer, extra, aviso };
}

const fechaCorta = (iso) => String(iso || "").split("-").reverse().join("/");

// Guarda los cambios de una instalación. Si cambió la fecha y estaba "No realizada" o "Reprogramada", vuelve a quedar sin resultado (queda anotado).
export async function editarParticular({ order, offer, f, cfg, masters, session }) {
  const precio = precioDe(cfg, offer, f);
  const orden = ordenDe(f, precio);
  const filas = filasUbicadas({ ...order, ...orden }, masters);
  const patch = datosOferta(f, cfg, offer, precio, filas[0] && filas[0].region);
  if (f.fecha !== offer.fecha_prog && ["No realizada", "Reprogramada"].includes(offer.ejecucion)) {
    Object.assign(patch, {
      ejecucion: null, ejecucion_at: null, ejecucion_by: null, ejecucion_nota: null,
      observacion: [offer.observacion, `Reprogramada del ${fechaCorta(offer.fecha_prog)} al ${fechaCorta(f.fecha)} (antes: ${offer.ejecucion}${offer.ejecucion_nota ? `, ${offer.ejecucion_nota}` : ""})`].filter(Boolean).join(" · "),
    });
  }
  const saved = await P.updateOrder(order.id, { ...orden, updated_by: session.id, updated_at: new Date().toISOString() });
  await T.actualizarOferta(offer.id, patch);
  return { order: saved, offer: { ...offer, ...patch }, filas: filasUbicadas(saved, masters) };
}

const vigentes = (services, order) => (services || []).filter((s) => P.esDeOrden(s, order) && !(s.asig && s.asig.cancelada));
const abierto = (s) => s.estadoGestion !== "Realizado" && !s.finalizedAt;

// Lleva los cambios de la orden a su servicio (también si ya está en Carga). Si cambia la fecha, vuelve a Pendiente sin técnico para esa fecha.
export function serviciosActualizados(services, order, filas, session, uid) {
  if (!vigentes(services, order).length) return P.sincronizarServicios(services, order, filas, session, uid).services;
  const rec = rowsToServiceRecords(filas, session)[0];
  const { technicianId, tecnico2Nombre, tecnico3Nombre, rutaOrden, responsibleUserId, estadoGestion, date, fechaProg, asig, ...campos } = rec;
  const mios = new Set(vigentes(services, order).filter(abierto).map((s) => s.id));
  return services.map((s) => {
    if (!mios.has(s.id)) return s;
    const nuevo = { ...s, ...campos, asig: { ...s.asig, ...asig } };
    if (date === s.date) return nuevo;
    return { ...nuevo, date, fechaProg: date, estadoGestion: "Pendiente", technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoExtreme: "", causalExtreme: "", diagnostico: "", causalAuditada: "" };
  });
}

// Anula la instalación: la orden queda cancelada, la oferta "Cancelado" y el servicio sale de Asignación y de la ruta. Nada se borra.
export async function cancelarParticular({ order, offer, motivo, session }) {
  if (offer) await T.actualizarOferta(offer.id, { estado: "Cancelado", tiempo_min: 0, objecion: motivo });
  await P.updateOrder(order.id, { status: "Cancelada", cancel_reason: motivo, updated_by: session.id, updated_at: new Date().toISOString() });
}

// La causal auditada queda CLIENTE CANCELA (como en la cancelación masiva de Jamar) para que no llegue vacía al histórico; el motivo escrito se guarda aparte.
export function serviciosCancelados(services, order, motivo) {
  const hoy = new Date().toISOString().slice(0, 10);
  let n = 0;
  const lista = (services || []).map((s) => {
    if (!P.esDeOrden(s, order) || !s.asig || s.asig.cancelada || !abierto(s)) return s;
    n++;
    return { ...s, causalAuditada: s.causalAuditada || "CLIENTE CANCELA", asig: { ...s.asig, cancelada: true, canceladaMotivo: motivo, canceladaFecha: hoy, canceladaPor: "Instalación de TV" } };
  });
  return { services: lista, cancelados: n };
}

// Estado que se ve en la lista de particulares: manda lo registrado en Ejecución y cobro; si no hay resultado, dónde está el servicio.
export function estadoParticular(order, offer, services) {
  if (order.status === "Cancelada") return { clave: "Cancelada", texto: "Cancelada", color: "gray" };
  if (!offer) return { clave: "Sin enviar", texto: "Sin oferta", color: "red" };
  if (offer.ejecucion === "Realizada") return { clave: "Realizada", texto: "Realizada", color: "green" };
  if (offer.ejecucion === "No realizada") return { clave: "No realizada", texto: "No realizada", color: "red" };
  if (offer.ejecucion === "Reprogramada") return { clave: "No realizada", texto: "Reprogramada", color: "amber" };
  const todos = (services || []).filter((s) => P.esDeOrden(s, order));
  const sv = todos.filter((s) => !(s.asig && s.asig.cancelada));
  if (!sv.length) return todos.length ? { clave: "Sin enviar", texto: "Retirada de la asignación", color: "red" } : { clave: "Sin enviar", texto: "Sin enviar a Asignación", color: "red" };
  if (sv.some((s) => s.estadoGestion === "Realizado" || s.finalizedAt)) return { clave: "En ruta", texto: "Falta registrar el cobro", color: "amber" };
  if (sv.some((s) => s.estadoGestion === "En gestión")) return sv.some((s) => s.technicianId) ? { clave: "En ruta", texto: "Asignada", color: "blue" } : { clave: "Por asignar", texto: "En Carga sin técnico", color: "amber" };
  return { clave: "Por asignar", texto: "Pendiente de asignar", color: "amber" };
}

// Fecha con la que se abre el formulario: la del servicio si ya la movieron más adelante en Asignación o Carga.
export const fechaActual = (services, order, offer) => vigentes(services, order).filter(abierto).reduce((f, s) => (s.date > f ? s.date : f), (offer && offer.fecha_prog) || order.scheduled_date);

export const tecnicoDeServicios = (services, order) => {
  const s = vigentes(services, order).find((x) => x.technicianId);
  return s ? { id: s.technicianId, apoyo: s.tecnico3Nombre || "" } : null;
};

export async function listarParticulares() {
  const ordenes = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase.from("service_orders").select("*").eq("company", EMPRESA).order("created_at", { ascending: false }).range(start, start + 999);
    if (error) throw new Error(error.message);
    ordenes.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const propias = ordenes.filter((o) => esParticular(o.service_number));
  const offers = propias.length ? await T.loadOffersByServicio(propias.map((o) => o.service_number)) : [];
  return { ordenes: propias, ofertas: new Map(offers.map((o) => [String(o.servicio), o])) };
}
