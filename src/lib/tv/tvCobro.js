// Valores fijos del cobro de la instalación de TV (sin dependencias). La base de datos aplica las mismas reglas (sql/86).
//   · Precios: $100.000 y $140.000. A Biver se envían $40.000 y $60.000.
//   · Con descuento al cliente (lo marca el operador o el administrador): paga $20.000 menos y a Biver se envían $10.000 menos.
export const DESCUENTO_CLIENTE = 20000;
export const DESCUENTO_BIVER = 10000;
export const VALOR_BIVER = { 100000: 40000, 140000: 60000 };

// Lo que se le cobra al cliente: el valor acordado, menos el descuento si aplica. 0 = sin valor acordado.
export function valorACobrar(o) {
  const v = Number(o && o.valor_total) || 0;
  return v > 0 ? Math.max(0, v - (o.descuento_cliente ? DESCUENTO_CLIENTE : 0)) : 0;
}

// Lo que se envía a Biver. null = el valor acordado no es de los dos precios (por ejemplo, una oferta antigua de $120.000): lo completa el operador.
export function valorBiver(o) {
  if (!o) return null;
  const total = Number(o.valor_total), base = Number(o.valor_base);
  const tarifa = VALOR_BIVER[total] || (total === base + (Number(o.valor_adicionales) || 0) ? VALOR_BIVER[base] : undefined);
  return tarifa ? tarifa - (o.descuento_cliente ? DESCUENTO_BIVER : 0) : null;
}
