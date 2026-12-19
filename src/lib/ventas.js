// Comercial → Ventas: venta de productos por los técnicos, con su inventario (entregado − vendido), precios, comisión y consecutivo propio (VEN-000001).
// Las ventas se crean y se anulan solo con funciones de la base de datos (registrar_venta, anular_venta): ahí se fijan el precio y la comisión y se revisa el stock.
import { supabase } from "./supabaseClient";
import { comprimirImagen } from "./tv/tvData";
import { rowToService } from "./mapping";
import { agruparPorServicio } from "./ruta";

export const fmtCOP = (n) => `$${Math.round(Number(n) || 0).toLocaleString("es-CO")}`;
export const TIPOS_DOC = ["CC", "CE", "NIT", "PA", "TI", "PEP", "PPT"];
export const PAGOS = ["Efectivo", "Transferencia"];
export const DIAS_ENTREGA = 15; // cuántos días atrás se siguen mostrando los insumos programados sin venta registrada
export const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
const msg = (e) => String((e && e.message) || e || "Error");

// ------------------------------- Insumos programados por entregar (sql/118) -------------------------------
// Vienen de la cotización: viajan en los servicios de la orden (asig.insumos). Se muestran los servicios ya asignados a un técnico
// cuya venta todavía no está registrada con ese número de servicio. El técnico recibe solo los suyos.
export async function cargarEntregas({ tecnicoId = null, desde }) {
  const filas = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("services").select("*").not("asig->insumos", "is", null).gte("date", desde).order("date", { ascending: true }).range(start, start + 999);
    if (tecnicoId) q = q.eq("technician_id", tecnicoId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    filas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const registros = filas.map(rowToService).filter((s) => s.technicianId && s.asig?.insumos?.items?.length);
  const porServicio = new Map(registros.map((s) => [String(s.servicioExterno), s]));
  const grupos = agruparPorServicio(registros);
  if (!grupos.length) return [];
  const { data: ventas, error } = await supabase.from("sales").select("service_no,status,sale_items(product_id,quantity)").in("service_no", grupos.map((g) => g.servicio)).eq("status", "Activa");
  if (error) throw new Error(error.message);
  const vendidas = new Map(); // servicio|producto → unidades ya registradas
  (ventas || []).forEach((v) => (v.sale_items || []).forEach((i) => { const k = `${v.service_no}|${i.product_id}`; vendidas.set(k, (vendidas.get(k) || 0) + Number(i.quantity)); }));
  return grupos.map((g) => {
    const s = porServicio.get(g.servicio), ins = s.asig.insumos;
    const items = ins.items.map((x) => ({ ...x, cantidad: x.cantidad - (vendidas.get(`${g.servicio}|${x.product_id}`) || 0) })).filter((x) => x.cantidad > 0);
    return { servicio: g.servicio, fecha: s.date, technicianId: s.technicianId, cliente: g.cliente, direccion: g.direccion, barrio: g.barrio, ciudad: g.ciudad, telefonos: g.telefonos, items, domicilio: Number(ins.domicilio) || 0 };
  }).filter((e) => e.items.length).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.servicio.localeCompare(b.servicio));
}

// ------------------------------- Catálogo de venta (precios y comisión) -------------------------------

export async function cargarCatalogo() {
  const { data, error } = await supabase.from("sales_products").select("id,product_id,unit_price,commission,active,updated_at");
  if (error) throw new Error(error.message);
  return data || [];
}

export async function cargarHistorialPrecios() {
  const { data, error } = await supabase.from("sales_price_history").select("product_id,unit_price,commission,active,changed_by,changed_at").order("changed_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data || [];
}

// Crea o actualiza el precio, la comisión y si está en venta (solo el administrador; la base de datos lo exige y guarda el historial).
export async function guardarPrecio({ productId, unitPrice, commission, active, userId }) {
  const fila = { product_id: productId, unit_price: Number(unitPrice) || 0, commission: Number(commission) || 0, active: !!active, updated_by: userId || null, updated_at: new Date().toISOString() };
  const { error } = await supabase.from("sales_products").upsert(fila, { onConflict: "product_id" });
  if (error) throw new Error(error.message);
}

// ------------------------------------------ Inventario ------------------------------------------

// Inventario para vender: por técnico y producto (entregado, vendido y stock). El técnico recibe solo el suyo; con tecnicoId se pide el de uno en particular.
export async function inventarioVentas(tecnicoId = null) {
  const { data, error } = await supabase.rpc("ventas_inventario", { p_tecnico: tecnicoId });
  if (error) throw new Error(error.message);
  return (data || []).map((r) => ({
    technicianId: r.technician_id, productId: r.product_id, nombre: r.product_name, precio: Number(r.unit_price), comision: Number(r.commission), enVenta: !!r.price_active,
    entregado: Number(r.entregado), vendido: Number(r.vendido), baja: Number(r.baja || 0), stock: Number(r.stock),
  }));
}

// ------------------------------- Bajas del inventario de un técnico (sql/106) -------------------------------
// Unidades dañadas, derramadas, perdidas o vencidas: se le descuentan de su stock. Se crean y se anulan solo con funciones de la base de datos.
export const MOTIVOS_BAJA = ["Dañado", "Derramado", "Perdido", "Vencido", "Otro"];

export async function cargarBajas() {
  const out = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase.from("tecnico_bajas").select("*").order("created_at", { ascending: false }).range(start, start + 499);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return out.map((b) => ({
    id: b.id, consecutivo: b.consecutive, fecha: String(b.baja_date).slice(0, 10), technicianId: b.technician_id, productId: b.product_id, producto: b.product_name, cantidad: Number(b.quantity),
    motivo: b.reason, nota: b.notes || "", soportePath: b.proof_path || "", registro: b.created_by_name || "", estado: b.status, motivoAnulacion: b.void_reason || "",
  }));
}

// payload: { id, technician_id, product_id, quantity, reason, notes, baja_date, proof_path?, proof_name? }. El id lo pone la pantalla: repetir el guardado no duplica la baja.
export async function registrarBaja(payload) {
  const { data, error } = await supabase.rpc("registrar_baja_tecnico", { p: payload });
  if (error) throw new Error(msg(error));
  return data;
}

export async function anularBaja(id, motivo) {
  const { data, error } = await supabase.rpc("anular_baja_tecnico", { p_baja: id, p_motivo: motivo });
  if (error) throw new Error(msg(error));
  return data;
}

// ------------------------------------------ Ventas ------------------------------------------

const deFila = (v) => ({
  id: v.id, consecutivo: v.consecutive, fecha: String(v.sale_date).slice(0, 10), technicianId: v.technician_id, origen: v.origin, servicio: v.service_no || "", cliente: v.customer_name,
  tipoDoc: v.doc_type || "", documento: v.doc_number || "", pago: v.payment_method, nota: v.notes || "", total: Number(v.total), comision: Number(v.commission_total),
  estado: v.status, motivoAnulacion: v.void_reason || "", anuladaEn: v.voided_at || "", creadaEn: v.created_at,
  referencia: v.payment_ref || "", soportePath: v.payment_proof_path || "", soporteNombre: v.payment_proof_name || "", soporteEn: v.payment_proof_at || "",
  cobroAnterior: !!v.cobro_anterior, cobroNomina: !!v.cobro_nomina, cobroVerificado: !!v.cobro_verificado,
  items: (v.sale_items || []).map((i) => ({ productId: i.product_id, nombre: i.product_name, cantidad: Number(i.quantity), precio: Number(i.unit_price), comision: Number(i.commission), total: Number(i.line_total), comisionTotal: Number(i.commission_total) })),
});

// Ventas con sus productos, de un rango de fechas (el técnico recibe solo las suyas). Sin límite de 1.000 filas.
export async function cargarVentas({ from, to, documento } = {}) {
  const out = [];
  for (let start = 0; ; start += 500) {
    let q = supabase.from("sales").select("*, sale_items(*)").order("created_at", { ascending: false });
    if (from) q = q.gte("sale_date", from);
    if (to) q = q.lte("sale_date", to);
    if (documento) q = q.ilike("doc_number", `%${documento}%`); // el documento de la venta se guarda sin puntos ni espacios; quien llama confirma la coincidencia exacta
    const { data, error } = await q.range(start, start + 499);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return out.map(deFila);
}

/* ------------------------- Control del cobro (sql/108), el mismo de Instalación de TV ------------------------- */
// Toda venta termina en una transferencia a Biver con su soporte; si el cliente pagó en efectivo, la transferencia la hace el técnico.

export const COBRO = { porTransferir: "Por transferir", porVerificar: "Por verificar", verificado: "Verificado", nomina: "Por nómina", anterior: "Anterior al control" };
export const COBROS = Object.values(COBRO);
export const COLOR_COBRO = { [COBRO.porTransferir]: "red", [COBRO.porVerificar]: "amber", [COBRO.verificado]: "green", [COBRO.nomina]: "blue", [COBRO.anterior]: "gray" };
export function estadoCobro(v) {
  if (v.estado !== "Activa") return "";
  if (v.cobroNomina) return COBRO.nomina;
  if (v.cobroVerificado) return COBRO.verificado;
  if (v.soportePath) return COBRO.porVerificar;
  if (v.cobroAnterior) return COBRO.anterior;
  return COBRO.porTransferir;
}

// Lo que está por transferir, sin importar la fecha de la venta (una deuda del mes pasado sigue siendo deuda). El técnico recibe solo lo suyo.
export async function cargarPorTransferir() {
  const out = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase.from("sales").select("*, sale_items(*)").eq("status", "Activa").is("payment_proof_path", null).order("created_at").range(start, start + 499);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return out.map(deFila).filter((v) => estadoCobro(v) === COBRO.porTransferir);
}

// Adjunta un mismo soporte a una o varias ventas del mismo técnico. subido: { path, nombre } de subirSoporteVenta.
export async function registrarTransferencia(ventas, subido, referencia = null) {
  const { error } = await supabase.rpc("registrar_transferencia_ventas", { p_ventas: ventas.map((v) => v.id), p_path: subido.path, p_nombre: subido.nombre, p_ref: referencia || null });
  if (error) throw new Error(msg(error));
}

// accion: verificar · quitar_verificacion · nomina · quitar_nomina · por_transferir (solo administrador y operador).
export async function controlCobro(id, accion) {
  const { error } = await supabase.rpc("control_cobro_venta", { p_venta: id, p_accion: accion });
  if (error) throw new Error(msg(error));
}

// payload: { technician_id?, sale_date?, origin, service_no, customer_name, doc_type, doc_number, payment_method, notes, items: [{ product_id, quantity }] }
export async function registrarVenta(payload) {
  const { data, error } = await supabase.rpc("registrar_venta", { p: payload });
  if (error) throw new Error(msg(error));
  return data;
}

/* ------------------------- Soporte de la transferencia ------------------------- */

const SOPORTE_MAX = 5 * 1024 * 1024;
const SOPORTE_TIPOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];

// Sube el soporte (foto o PDF del comprobante) a la carpeta del técnico que vende; las fotos se reducen para que quepan. Devuelve { path, nombre }.
export async function subirSoporteVenta(tecnicoId, file) {
  if (!file) throw new Error("Elige el soporte de la transferencia.");
  if (!tecnicoId) throw new Error("Falta el técnico.");
  if (!SOPORTE_TIPOS.includes(file.type) && !/\.(jpe?g|png|webp|heic|pdf)$/i.test(file.name)) throw new Error("Solo se aceptan imágenes (JPG, PNG, WEBP, HEIC) o PDF.");
  const listo = await comprimirImagen(file);
  if (listo.size > SOPORTE_MAX) throw new Error("El archivo pesa más de 5 MB. Toma la foto con menor resolución o envía un PDF más liviano.");
  const seguro = listo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_");
  const path = `${tecnicoId}/${Date.now()}-${seguro}`;
  const { error } = await supabase.storage.from("ventas-soportes").upload(path, listo, { contentType: listo.type || undefined, upsert: false });
  if (error) throw new Error(`No se pudo subir el soporte: ${error.message}`);
  return { path, nombre: file.name };
}

export async function urlSoporteVenta(path) {
  const { data, error } = await supabase.storage.from("ventas-soportes").createSignedUrl(path, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function anularVenta(id, motivo) {
  const { data, error } = await supabase.rpc("anular_venta", { p_venta: id, p_motivo: motivo });
  if (error) throw new Error(msg(error));
  return data;
}

// ------------------------------------------ Cálculo ------------------------------------------

// Resumen de ventas ACTIVAS: por técnico y por producto, y el total.
export function resumirVentas(ventas) {
  const act = ventas.filter((v) => v.estado === "Activa");
  const porTec = new Map(), porProd = new Map();
  const total = { ventas: act.length, unidades: 0, valor: 0, comision: 0 };
  act.forEach((v) => {
    const t = porTec.get(v.technicianId) || { technicianId: v.technicianId, ventas: 0, unidades: 0, valor: 0, comision: 0 };
    t.ventas++; t.valor += v.total; t.comision += v.comision;
    v.items.forEach((i) => {
      t.unidades += i.cantidad; total.unidades += i.cantidad;
      const p = porProd.get(i.productId) || { productId: i.productId, nombre: i.nombre, unidades: 0, valor: 0, comision: 0 };
      p.unidades += i.cantidad; p.valor += i.total; p.comision += i.comisionTotal; porProd.set(i.productId, p);
    });
    total.valor += v.total; total.comision += v.comision;
    porTec.set(v.technicianId, t);
  });
  return { porTec: [...porTec.values()], porProd: [...porProd.values()].sort((a, b) => b.valor - a.valor), total };
}
