// Valores fijos del cobro de la instalación de TV (sin dependencias). La base de datos aplica las mismas reglas (sql/86 y sql/94).
//   · Precios del estrato 3 (base): $100.000 y $140.000. A Biver se envían $40.000 y $60.000.
//   · Por estrato del barrio, el precio sube o baja un 10 % de la base por cada estrato (sql/112). Sin estrato, la base.
//   · El técnico gana lo mismo en todos los estratos ($60.000 y $80.000): toda la diferencia de precio es de Biver (sql/113).
//     Excepción: en los departamentos de REPARTOS_DEPTO, Biver recibe un porcentaje del precio en todos los estratos (sql/127).
//   · Con descuento al cliente (lo marca el operador o el administrador): paga $20.000 menos y a Biver se envían $10.000 menos.
//   · Lo que se cobre por encima de la tarifa (adicionales) o por debajo (rebaja a mano) se reparte por mitades entre Biver y el técnico (sql/116).
//   · Varios televisores del mismo cliente: se suma la tarifa de cada uno (a cobrar y a Biver) y el descuento va por cada televisor.
export const DESCUENTO_CLIENTE = 20000;
export const DESCUENTO_BIVER = 10000;
export const VALOR_BIVER = { 100000: 40000, 140000: 60000 };

// Departamentos con otro reparto (sql/127): en las instalaciones desde esa fecha, Biver recibe ese porcentaje del precio de la tarifa
// (en todos los estratos) y el técnico el resto. Adicionales, rebajas y descuento se reparten igual que en los demás.
export const REPARTOS_DEPTO = { ATLANTICO: { desde: "2026-12-30", biver: 60 } };
export function porcentajeBiver(departamento, fecha) {
  const r = REPARTOS_DEPTO[String(departamento || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase()];
  return r && String(fecha || "").slice(0, 10) >= r.desde ? r.biver : null;
}

// Un valor de la tarifa base llevado al estrato: 3 = 100 %, 4 = 110 %, 2 = 90 %... Vacío o fuera de 1 a 6 = base.
export function valorEnEstrato(valor, estrato) {
  const e = Number(estrato);
  return Number.isInteger(e) && e >= 1 && e <= 6 ? Math.round((Number(valor) * (7 + e)) / 10) : Number(valor);
}
// Lo de Biver para la tarifa de un televisor: la de su estrato o, si se acordó la base, la de la base. undefined = no es una tarifa fija.
function biverDeTarifa(valor, estrato, pct) {
  const porPct = () => Math.round((valor * pct) / 100);
  for (const [precio, biver] of Object.entries(VALOR_BIVER)) if (valorEnEstrato(precio, estrato) === valor) return pct ? porPct() : valor - (precio - biver);
  return pct && VALOR_BIVER[valor] ? porPct() : VALOR_BIVER[valor];
}
// Cómo se reparte la tarifa de un estrato entre el técnico y Biver (para mostrarla en Maestros).
export function repartoDeEstrato(estrato, pct = null) {
  return Object.keys(VALOR_BIVER).map((p) => { const cobra = valorEnEstrato(p, estrato), biver = biverDeTarifa(cobra, estrato, pct); return { cobra, biver, tecnico: cobra - biver }; });
}

// Lista de televisores de una oferta, solo cuando son dos o más (columna `televisores`); null = un solo TV, en las columnas de siempre.
export const televisoresDe = (o) => (o && Array.isArray(o.televisores) && o.televisores.length > 1 ? o.televisores : null);

// Descuento de la instalación según cuántos televisores tiene.
const cuantosTvs = (o) => (televisoresDe(o) || [o]).length;
export const descuentoAlCliente = (o) => DESCUENTO_CLIENTE * cuantosTvs(o);
export const descuentoABiver = (o) => DESCUENTO_BIVER * cuantosTvs(o);

// Lo que se le cobra al cliente: el valor acordado, menos el descuento si aplica. 0 = sin valor acordado.
export function valorACobrar(o) {
  const v = Number(o && o.valor_total) || 0;
  return v > 0 ? Math.max(0, v - (o.descuento_cliente ? descuentoAlCliente(o) : 0)) : 0;
}

// Lo de Biver antes del descuento: el de la tarifa, más la mitad de lo que se cobre por encima de ella (adicionales) o menos la mitad de lo que se rebaje.
// sobre = lo acordado menos la tarifa. biver = undefined: no sale de la tarifa (la base no es un precio fijo).
function repartoDe(o) {
  const total = Number(o.valor_total), base = Number(o.valor_base);
  const tvs = televisoresDe(o);
  const pct = porcentajeBiver(o.departamento, o.fecha_prog);
  let tarifa;
  if (tvs) {
    const partes = tvs.map((t) => biverDeTarifa(Number(t.base), o.estrato, pct));
    tarifa = partes.every(Boolean) ? partes.reduce((s, x) => s + x, 0) : undefined;
  } else tarifa = biverDeTarifa(base, o.estrato, pct);
  const sobre = tarifa && total > 0 ? total - base : 0;
  // Sin base reconocida (valor escrito sin pulgadas): solo sirve si lo acordado es justo uno de los precios fijos.
  const biver = !(total > 0) ? 0 : tarifa ? tarifa + Math.ceil(sobre / 2) : tvs ? 0 : biverDeTarifa(total, o.estrato, pct);
  return biver > 0 ? { biver, sobre } : { biver: undefined, sobre: 0 };
}

// Lo que se envía a Biver. null = no hay tarifa de la que partir (por ejemplo, una oferta antigua de $120.000): lo completa el operador.
export function valorBiver(o) {
  if (!o) return null;
  const { biver } = repartoDe(o);
  return biver ? biver - (o.descuento_cliente ? descuentoABiver(o) : 0) : null;
}
// Cuando a Biver le llegó la tarifa completa (sql/121), la parte del técnico: lo cobrado menos la ganancia de Biver. null si no aplica o no se puede calcular.
export function parteTecnico(o) {
  if (!o || o.ejecucion !== "Realizada" || o.envio_monto !== "Completa") return null;
  const biver = Number(o.valor_facturado) > 0 ? Number(o.valor_facturado) : valorBiver(o);
  const cobrado = Number(o.valor_cobrado);
  return biver && cobrado > 0 ? Math.max(0, cobrado - biver) : null;
}

// Líneas de Pagos con la parte del técnico: una por técnico y día de instalación. Pagada = su gasto (parte_gasto_id) sigue activo; si se anula, vuelve a pendiente.
// De lo pagado solo se muestra lo del día vencido (desde visibleDesde) y lo que se pagó en esta fecha de pago.
export function lineasParteTv({ ofertas, gastos, tecnicos, fecha, visibleDesde }) {
  const activos = new Map((gastos || []).filter((e) => e.status === "Activo").map((e) => [e.id, e]));
  const personas = new Map((tecnicos || []).map((t) => [t.id, t]));
  const grupos = new Map();
  (ofertas || []).forEach((o) => {
    const valor = parteTecnico(o), dia = String(o.fecha_prog || "").slice(0, 10);
    if (!(valor > 0) || !o.tecnico_id || !dia || dia >= fecha) return;
    const gasto = o.parte_gasto_id ? activos.get(o.parte_gasto_id) : null;
    if (gasto && dia < visibleDesde && gasto.date !== fecha) return;
    const clave = `${dia}|${o.tecnico_id}|${gasto ? gasto.id : ""}`;
    const t = personas.get(o.tecnico_id) || {};
    const l = grupos.get(clave) || { kind: "Parte TV", technicianId: o.tecnico_id, nombre: t.name || "(sin ficha)", departamento: t.department || "", day: dia, valor: 0, gastoId: gasto ? gasto.id : "", instalaciones: [], partes: [] };
    const biver = Number(o.valor_cobrado) - valor;
    l.valor += valor;
    l.instalaciones.push({ id: o.id, anterior: o.parte_gasto_id || null });
    l.partes.push(`servicio ${o.servicio}: cobrado $${Number(o.valor_cobrado).toLocaleString("es-CO")} − Biver $${biver.toLocaleString("es-CO")} = $${valor.toLocaleString("es-CO")}${o.envio_quien ? ` (envió el ${o.envio_quien.toLowerCase()})` : ""}`);
    grupos.set(clave, l);
  });
  return [...grupos.values()].map((l) => ({ ...l, detalle: `Parte de instalación de TV · ${l.partes.join(" · ")}` }));
}

// Lo acordado por encima (+) o por debajo (−) de la tarifa que entró en ese cálculo (para explicarlo en pantalla).
export const sobreTarifa = (o) => (o ? repartoDe(o).sobre : 0);
