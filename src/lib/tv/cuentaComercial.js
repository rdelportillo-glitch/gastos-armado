// Cuenta y llave comercial a la que pagan los clientes y transfieren los técnicos (certificación de Davivienda del 15/12/2026).
export const DATOS_PAGO = { banco: "Davivienda (ahorros)", cuenta: "027200120056", llave: "9009381626", titular: "ASC Instalaciones y Servicios SAS" };
export const TEXTO_CUENTA = `Davivienda, cuenta de ahorros ${DATOS_PAGO.cuenta} o llave Bre-B ${DATOS_PAGO.llave} (${DATOS_PAGO.titular})`;

// La cuenta y la llave anteriores, como hayan quedado escritas (con espacios, puntos o guiones).
const CUENTA_ANTERIOR = new RegExp(`(?<!\\d)${"108900083289".split("").join("[\\s.-]*")}(?!\\d)`, "g");
const LLAVE_ANTERIOR = /@?DAVIASCINSTSERV/gi;
const tieneAnterior = (s) => typeof s === "string" && (s.search(CUENTA_ANTERIOR) >= 0 || s.search(LLAVE_ANTERIOR) >= 0);

function cambiarTextos(x) {
  if (typeof x === "string") return x.replace(CUENTA_ANTERIOR, DATOS_PAGO.cuenta).replace(LLAVE_ANTERIOR, DATOS_PAGO.llave);
  if (Array.isArray(x)) return x.map(cambiarTextos);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, cambiarTextos(v)]));
  return x;
}

// La configuración guardada, con la cuenta y la llave anteriores cambiadas por las vigentes dondequiera que aparezcan (guion, mensajes, datos para copiar...).
// Lo que no sea la cuenta o la llave anterior no se toca: si después se escribe otra en Maestros, manda esa.
export function conCuentaVigente(v) {
  if (!v || typeof v !== "object") return v;
  const out = cambiarTextos(v);
  if (tieneAnterior(v.cuenta)) out.cuenta = TEXTO_CUENTA;
  if (v.datosPago && tieneAnterior(v.datosPago.cuenta) && String(v.datosPago.banco || "").trim().toUpperCase() === "DAVIVIENDA") out.datosPago.banco = DATOS_PAGO.banco;
  return out;
}
