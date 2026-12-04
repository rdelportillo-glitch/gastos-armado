// Valores fijos del cobro de la instalación de TV (sin dependencias). La base de datos aplica las mismas reglas (sql/86 y sql/94).
//   · Precios: $100.000 y $140.000. A Biver se envían $40.000 y $60.000.
//   · Con descuento al cliente (lo marca el operador o el administrador): paga $20.000 menos y a Biver se envían $10.000 menos.
//   · Varios televisores del mismo cliente: se suma la tarifa de cada uno (a cobrar y a Biver) y el descuento va por cada televisor.
export const DESCUENTO_CLIENTE = 20000;
export const DESCUENTO_BIVER = 10000;
export const VALOR_BIVER = { 100000: 40000, 140000: 60000 };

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

// Lo que se envía a Biver. null = el valor acordado no es de los precios fijos (por ejemplo, una oferta antigua de $120.000): lo completa el operador.
export function valorBiver(o) {
  if (!o) return null;
  const total = Number(o.valor_total), base = Number(o.valor_base);
  const sinCambios = total === base || total === base + (Number(o.valor_adicionales) || 0); // el valor acordado es el de la tarifa
  const tvs = televisoresDe(o);
  let tarifa;
  if (tvs) {
    const partes = tvs.map((t) => VALOR_BIVER[Number(t.base)]);
    tarifa = sinCambios && partes.every(Boolean) ? partes.reduce((s, x) => s + x, 0) : undefined;
  } else tarifa = VALOR_BIVER[total] || (sinCambios ? VALOR_BIVER[base] : undefined);
  return tarifa ? tarifa - (o.descuento_cliente ? descuentoABiver(o) : 0) : null;
}
