// Distribución de una compra de insumos por departamento (Inventario → Compras → Distribuir).
// Cada envío es una salida de inventario sin técnico, con su departamento, ligada a la compra (sql/119).
export const esDistribucion = (m) => m.type === "Entrega" && !m.technicianId && !!m.department;

// Envíos vigentes de una compra.
export const distribucionesDe = (db, compraId) =>
  (db.stockMovements || []).filter((m) => m.relatedMovementId === compraId && m.status !== "Anulado" && esDistribucion(m));

// Por cada gasto de una compra distribuida: unidades y plata de cada departamento; lo que no se ha enviado queda con depto "".
// La plata sale del valor del gasto, así las partes suman exactamente lo que se pagó.
export function repartoPorGasto(db) {
  const movs = db.stockMovements || [];
  const envios = {};
  movs.forEach((m) => {
    if (m.status !== "Anulado" && esDistribucion(m) && m.relatedMovementId) (envios[m.relatedMovementId] = envios[m.relatedMovementId] || []).push(m);
  });
  const gastos = Object.fromEntries((db.expenses || []).map((e) => [e.id, e]));
  const out = {};
  movs.forEach((c) => {
    const e = c.type === "Compra" && c.status !== "Anulado" && envios[c.id] ? gastos[c.relatedExpenseId] : null;
    if (!e || !(c.quantity > 0)) return;
    const unidad = e.totalValue / c.quantity;
    const porDepto = new Map();
    envios[c.id].forEach((m) => porDepto.set(m.department, (porDepto.get(m.department) || 0) + m.quantity));
    const partes = [...porDepto].sort((a, b) => a[0].localeCompare(b[0], "es"))
      .map(([depto, cantidad]) => ({ depto, cantidad, valor: Math.round(cantidad * unidad) }));
    const cantidad = c.quantity - partes.reduce((s, p) => s + p.cantidad, 0);
    const resto = e.totalValue - partes.reduce((s, p) => s + p.valor, 0);
    if (cantidad > 0) partes.push({ depto: "", cantidad, valor: resto });
    else partes[partes.length - 1].valor += resto; // todo enviado: el redondeo va en la última parte
    out[e.id] = partes;
  });
  return out;
}

export const textoReparto = (partes) =>
  "Distribuido: " + partes.filter((p) => p.depto).map((p) => `${p.depto} (${p.cantidad})`).join(", ") +
  (partes.some((p) => !p.depto) ? ` · por distribuir: ${partes.find((p) => !p.depto).cantidad}` : "");
