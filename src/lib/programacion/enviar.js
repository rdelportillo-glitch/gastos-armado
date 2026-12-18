// Pasa órdenes de Programación a Asignación: crea o actualiza sus servicios Pendientes y guarda con la auditoría.
// Lo usan Programación de servicios y Comercial → Leads y cotizaciones, para que programen exactamente igual.
import * as P from "./progData";

// Crea o actualiza los servicios Pendientes de una orden sobre la lista `services` (sin guardar).
async function prepararServicios(o0, services, { db, session, masters, uid }) {
  let order = o0;
  // Orden creada por un cliente: los tiempos se toman del maestro de productos (una sola vez).
  const creador = (db.users || []).find((u) => u.id === order.created_by);
  if (creador && creador.role === "cliente" && (order.products || []).some((p) => !p.verificado)) {
    const v = P.verificarTiempos(order, masters);
    order = await P.updateOrder(order.id, { products: v.products, total_minutes: v.total_minutes, updated_by: session.id, updated_at: new Date().toISOString() });
  }
  const filas = P.ordenAFilas(order, masters);
  if (P.filasSinZona(filas).length) throw new Error(`No se pudo ubicar la zona de ${order.city}${order.neighborhood ? ` · ${order.neighborhood}` : ""}. Edita la orden y elige otro barrio.`);
  if (filas.some((r) => !r.tiempo)) throw new Error("Hay productos sin tiempo de armado. Corrígelos en la orden.");
  return { order, ...P.sincronizarServicios(services, order, filas, session, uid) };
}

// Varias órdenes en un solo guardado. Devuelve cuántas se enviaron y los errores por orden (las que fallan no frenan a las demás).
export async function enviarOrdenes(lista, accion, ctx) {
  const { db, session, persist, addAudit } = ctx;
  let services = db.services, next = { ...db };
  let enviadas = 0; const fallos = [];
  for (const o0 of lista) {
    try {
      const r = await prepararServicios(o0, services, ctx);
      const order = r.order;
      services = r.services;
      next = addAudit({ ...next, services }, { userId: session.id, action: accion, record: order.order_no, oldValue: "-", newValue: `${r.nuevos} nuevos, ${r.actualizados} actualizados${r.cancelados ? `, ${r.cancelados} cancelados` : ""}${r.omitidos ? `, ${r.omitidos} ya en gestión` : ""}` });
      enviadas++;
    } catch (e) { fallos.push(`${o0.order_no}: ${e.message}`); }
  }
  if (enviadas) {
    const ok = await persist(next);
    if (!ok) throw new Error("Las órdenes quedaron guardadas pero no se pudieron enviar a Asignación. Pulsa \"Enviar a Asignación\" en Programación.");
  }
  return { enviadas, fallos };
}

export async function enviarUna(o, accion, ctx) {
  const r = await enviarOrdenes([o], accion, ctx);
  if (r.fallos.length) throw new Error(r.fallos[0].replace(`${o.order_no}: `, ""));
  return r;
}
