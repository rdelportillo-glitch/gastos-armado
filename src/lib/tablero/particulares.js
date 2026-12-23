// Servicios particulares de Comercial → Leads y cotizaciones para el tablero de ventas y ganancia.
import { estadoCobro, valorCobrar, itemTv, valorInsumos, numeroDe } from "../leads";
import { dia } from "./tableroVentas";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Leads efectivos, programados (con su orden vigente) y cobrados por completo; no hace falta que el servicio ya se haya realizado.
// vigente(orden) → ¿la orden sigue en pie (no cancelada)?; tecnicoDe(orden) → quién lo atiende. La fecha es la de la orden.
export function serviciosParticulares({ leads, ordenes, vigente = (o) => o.status !== "Cancelada", tecnicoDe = () => null }) {
  const porId = new Map((ordenes || []).map((o) => [o.id, o]));
  return (leads || []).filter((l) => !l.anulado && l.resultado === "Efectiva" && estadoCobro(l) === "Pagado").map((l) => {
    const o = porId.get(l.orden_id);
    if (!o || !vigente(o)) return null;
    const tv = itemTv(l.productos), tvValor = tv && tv.tv.quiere === "si" ? num(tv.valor) : 0;
    const venta = Math.max(0, valorCobrar(l) - tvValor - valorInsumos(l.productos));
    return venta > 0 ? { id: l.id, numero: numeroDe(l), orden_no: o.order_no, departamento: o.department || l.departamento || "", fecha: dia(o.scheduled_date), venta, tecnico_id: tecnicoDe(o) || null } : null;
  }).filter(Boolean);
}
