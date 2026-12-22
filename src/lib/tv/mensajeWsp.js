// Mensajes de WhatsApp al cliente desde la gestión de llamada de Instalación de TV. El administrador los ajusta en Maestros → Instalación de TV.
// {cliente}, {valor}, {fecha}, {cuentas}, {catalogo} y {web} se reemplazan solos; si un dato no existe, se quita todo el renglón que lo usa.
// (Los asteriscos son negrita en WhatsApp. Sin emojis: por enlace a veces llegan dañados.)

export const WEB_BIVER = "https://biver.com.co/";
const LINEA_WEB = "Conozca más en nuestra página web: {web}";
// El mismo aviso de Leads y cotizaciones (aquí de «usted»).
const LINEA_PAGO = "Para su tranquilidad, el pago se hace por transferencia, directamente a la empresa: puede hacerlo ahora o cuando el técnico llegue a su casa. Así no necesita tener efectivo ni entregarle dinero al técnico.";
// Los avisos con los que se publicó antes: si quedaron guardados tal cual, se usa el actual.
const LINEAS_PAGO_ANTERIORES = [
  "Puede pagar ahora o cuando el técnico llegue a su casa. El pago se hace directamente a la empresa: por favor, no le pague al técnico.",
  "Puede pagar por transferencia, ahora o cuando el técnico llegue a su casa. El pago se hace directamente a la empresa: no recibimos efectivo, por favor no le pague al técnico.",
];
const conAvisoActual = (texto) => LINEAS_PAGO_ANTERIORES.reduce((t, antes) => t.split(antes).join(LINEA_PAGO), texto);

// Mensaje de «Indeciso» con el que se publicó: si la configuración guardada todavía lo tiene igual (nadie lo ajustó), se usa el actual.
const INDECISO_ANTERIOR = `Hola {cliente}, le saluda *Biver*, el equipo que arma sus muebles Jamar.

Gracias por su interés en nuestro servicio de instalación de televisor. Cuando nuestro técnico esté en su casa puede resolver sus dudas y decidir con tranquilidad.

*Fecha del servicio:* {fecha}
*Valor de la instalación:* {valor}

Mientras tanto le adjuntamos *nuestro catálogo* de productos y servicios: {catalogo}

Estamos para servirle. WhatsApp Biver: 324 682 8218`;

export const MENSAJES_WSP_DEFAULT = {
  "Aceptó": `Hola {cliente}, le saluda *Biver*, el equipo que arma sus muebles Jamar.

*¡Muchas gracias por aceptar nuestro servicio de instalación de televisor!* Su TV quedará instalado el mismo día de su armado, en una sola visita.

*Fecha del servicio:* {fecha}
*Valor de la instalación:* {valor}

{cuentas}

${LINEA_PAGO}

Le adjuntamos *nuestro catálogo*, por si está interesado en algún producto o servicio adicional: {catalogo}
Conozca más en nuestra página web: {web}

Estamos para servirle. WhatsApp Biver: 324 682 8218`,
  Indeciso: `Hola {cliente}, le saluda *Biver*, el equipo que arma sus muebles Jamar.

Gracias por escucharnos. Sabemos que quiere pensarlo, y *no tiene que decidir ahora*: cuando nuestro técnico esté en su casa puede resolver sus dudas y, si lo desea, dejar su televisor instalado en esa misma visita.

*Fecha del servicio:* {fecha}
*Valor de la instalación:* {valor}

{cuentas}

${LINEA_PAGO}

*Mientras lo piensa, échele un vistazo a nuestro catálogo* y descubra los productos y servicios que tenemos para su hogar: {catalogo}
Conozca más en nuestra página web: {web}

Estamos para servirle. WhatsApp Biver: 324 682 8218`,
  "No aceptó": `Hola {cliente}, le saluda *Biver*, el equipo que arma sus muebles Jamar.

Gracias por atender nuestra llamada. *Si cambia de opinión* sobre la instalación de su televisor, puede contactarnos cuando guste y con gusto le ayudamos.

Le adjuntamos *nuestro catálogo*, por si le interesa algún producto o servicio para su hogar: {catalogo}
Conozca más en nuestra página web: {web}

¡Que tenga un excelente día! WhatsApp Biver: 324 682 8218`,
};

// Agrega el renglón de la página web a un mensaje guardado que todavía no la tiene: debajo del catálogo o al final.
function conWeb(texto) {
  if (/\{web\}|biver\.com\.co/i.test(texto)) return texto;
  const lineas = String(texto).split("\n");
  const i = lineas.findIndex((l) => l.includes("{catalogo}"));
  if (i < 0) return `${texto}\n${LINEA_WEB}`;
  lineas.splice(i + 1, 0, LINEA_WEB);
  return lineas.join("\n");
}

// Agrega las cuentas, las llaves y el aviso de pagar a la empresa a un mensaje de «Aceptó» o «Indeciso» guardado que todavía no los tiene: debajo del valor o la fecha.
function conPago(texto) {
  if (texto.includes("{cuentas}")) return texto;
  const lineas = String(texto).split("\n");
  const despues = lineas.reduce((n, l, i) => (/\{(valor|fecha)\}/.test(l) ? i : n), -1);
  if (despues >= 0) lineas.splice(despues + 1, 0, "", "{cuentas}", "", LINEA_PAGO);
  else {
    const i = lineas.findIndex((l) => l.includes("{catalogo}"));
    lineas.splice(i < 0 ? lineas.length : i, 0, "{cuentas}", "", LINEA_PAGO, "");
  }
  return lineas.join("\n");
}

// yaConWeb / yaConPago: la configuración ya se guardó con la página web o con el pago, así que se respeta tal cual (también si los quitaron).
export function mensajesGuardados(guardados, yaConWeb, yaConPago, yaConPagoIndeciso) {
  const m = { ...MENSAJES_WSP_DEFAULT, ...(guardados || {}) };
  if (guardados && guardados.Indeciso === INDECISO_ANTERIOR) m.Indeciso = MENSAJES_WSP_DEFAULT.Indeciso;
  if (!yaConWeb) Object.keys(MENSAJES_WSP_DEFAULT).forEach((k) => { if (m[k]) m[k] = conWeb(m[k]); });
  if (!yaConPago && m["Aceptó"]) m["Aceptó"] = conPago(m["Aceptó"]);
  if (!yaConPagoIndeciso && m.Indeciso) m.Indeciso = conPago(m.Indeciso);
  ["Aceptó", "Indeciso"].forEach((k) => { if (m[k]) m[k] = conAvisoActual(m[k]); });
  return m;
}

// "MIGUEL ANGEL FERREIRA" → "Miguel Angel Ferreira"
export const nombreCliente = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// datos: { cliente, valor, fecha, cuentas, catalogo } (textos ya formateados). {web} es la página de Biver.
export function mensajeCliente(plantilla, datos) {
  const valores = { web: WEB_BIVER, ...datos, cliente: nombreCliente(datos.cliente) };
  return String(plantilla || "")
    .split("\n")
    .filter((linea) => ![...linea.matchAll(/\{(valor|fecha|cuentas|catalogo|web)\}/g)].some((m) => !valores[m[1]]))
    .join("\n")
    .replace(/\{(cliente|valor|fecha|cuentas|catalogo|web)\}/g, (_, k) => valores[k] || "")
    .replace(/Hola ,/, "Hola,")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
