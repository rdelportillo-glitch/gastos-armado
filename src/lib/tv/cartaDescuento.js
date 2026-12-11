// Carta de notificación al técnico de un descuento por auditoría (Instalación de TV → Auditorías) y el mensaje de WhatsApp que la acompaña.
// Es solo notificación: hechos de la auditoría, valor y espacio de recibido.

export const EMPRESA_CARTA = { marca: "BIVER", razon: "ASC Instalaciones y Servicios SAS" };
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : ""; };
export const pesos = (n) => `$ ${Math.round(Number(n) || 0).toLocaleString("es-CO")}`;
export const nombreBonito = (s) => String(s || "").replace(/_/g, " ").replace(/\s+/g, " ").trim();

// Número en letras (0 a 999.999.999), como se escribe el valor en una carta.
const UN = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiún", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DEC = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CEN = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
const hasta999 = (n) => {
  if (n === 100) return "cien";
  const c = Math.floor(n / 100), r = n % 100;
  const resto = r < 30 ? UN[r] : `${DEC[Math.floor(r / 10)]}${r % 10 ? ` y ${UN[r % 10]}` : ""}`;
  return [CEN[c], resto].filter(Boolean).join(" ");
};
export function enLetras(valor) {
  const n = Math.round(Number(valor) || 0);
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
  return [millones ? (millones === 1 ? "un millón" : `${hasta999(millones)} millones`) : "", miles ? (miles === 1 ? "mil" : `${hasta999(miles)} mil`) : "", resto ? hasta999(resto) : ""].filter(Boolean).join(" ");
}
export const valorEnLetras = (v) => { const n = Math.round(Number(v) || 0); return `${enLetras(n)} ${n % 1e6 === 0 && n >= 1e6 ? "de pesos" : n === 1 ? "peso" : "pesos"} m/cte`; };

// Texto del hallazgo propuesto (quien genera la carta puede ajustarlo antes).
const HALLAZGOS = {
  "Lo realizó por aparte": "Según lo informado por el cliente, la instalación del televisor se realizó por aparte, sin registrarse como un servicio de la empresa.",
  "Le cobraron un valor diferente": "Según lo informado por el cliente, el valor que se le cobró por la instalación del televisor es diferente al registrado.",
  "No se la instalaron": "Según lo informado por el cliente, el televisor no se instaló, aunque el servicio figura como realizado.",
  Inconforme: "El cliente manifestó inconformidad con la instalación del televisor.",
};
export function hallazgoSugerido(a) {
  const base = HALLAZGOS[a.resultado] || "En la auditoría del servicio se identificó una novedad que da lugar al descuento.";
  const detalle = String(a.comentarios || "").trim();
  return detalle ? `${base}\n\nObservaciones de la auditoría: ${detalle}` : base;
}

export const mensajeWhatsappCarta = ({ tecnico, servicio, valor }) =>
  `Buen día ${nombreBonito(tecnico)}. Te escribimos de ${EMPRESA_CARTA.marca} para notificarte un descuento de ${pesos(valor)} resultado de la auditoría del servicio ${servicio}. Adjunto encuentras la carta con el detalle. Por favor confirma de recibido.`;

export const nombreArchivoCarta = (servicio, tecnico) => `Notificacion descuento ${servicio} ${nombreBonito(tecnico)}.pdf`.replace(/[\\/:*?"<>|]/g, "");

// Lo común de las cartas: encabezado, párrafos con salto de página, saludo al técnico y, al final, firma y recibido.
async function nuevaCarta(datos) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 64, AW = W - 2 * M;
  doc.setFillColor(58, 35, 23); doc.rect(0, 0, W, 54, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(227, 178, 60); doc.text(EMPRESA_CARTA.marca, M, 34);
  doc.setFontSize(10); doc.setTextColor(255, 255, 255); doc.text(EMPRESA_CARTA.razon, W - M, 33, { align: "right" });
  let y = 96;
  const salto = (alto) => { if (y + alto > H - 60) { doc.addPage(); y = 72; } };
  const parrafo = (texto, { negrita = false, tam = 11, despues = 12, sangria = 0 } = {}) => {
    doc.setFont("helvetica", negrita ? "bold" : "normal"); doc.setFontSize(tam); doc.setTextColor(30);
    doc.splitTextToSize(String(texto), AW - sangria).forEach((l) => { salto(tam * 1.4); doc.text(l, M + sangria, y); y += tam * 1.4; });
    y += despues;
  };
  parrafo(`${datos.ciudad ? `${datos.ciudad}, ` : ""}${fechaLarga(datos.hoy)}`, { despues: 18 });
  parrafo("Señor(a)", { despues: 0 });
  parrafo(nombreBonito(datos.tecnico).toUpperCase(), { negrita: true, despues: 0 });
  if (datos.documento) parrafo(`Documento: ${datos.documento}`, { despues: 0 });
  parrafo(datos.cargo || "Técnico", { despues: 18 });
  const detalle = (titulo, texto) => {
    parrafo(titulo, { negrita: true, despues: 4 });
    String(texto || "").split(/\n+/).filter((l) => l.trim()).forEach((l) => parrafo(l.trim(), { despues: 6 }));
    y += 6;
  };
  const cierre = () => {
    parrafo("Esta comunicación se entrega para su conocimiento. Cualquier inquietud puede comunicarla a su coordinador.");
    salto(112); // "Cordialmente" no se separa de la firma al cambiar de página
    parrafo("Cordialmente,", { despues: 34 });
    doc.setDrawColor(80); doc.line(M, y, M + 220, y); y += 14;
    parrafo(datos.firma || "", { negrita: true, despues: 0 });
    parrafo(`${EMPRESA_CARTA.razon} (${EMPRESA_CARTA.marca})`, { despues: 30 });
    salto(110);
    parrafo("Recibido:", { negrita: true, despues: 26 });
    doc.setDrawColor(80);
    [["Firma", 0], ["Nombre y documento", 240]].forEach(([t, x]) => { doc.line(M + x, y, M + x + 200, y); doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(t, M + x, y + 12); });
    y += 44; doc.setFontSize(11); doc.text("Fecha de recibido: ______________________", M, y);
    return doc.output("blob");
  };
  // Tabla sencilla: columnas = [{ titulo, ancho, derecha }], filas = textos; total = textos de la última fila en negrita. Repite el encabezado al cambiar de página.
  const tabla = (columnas, filas, total) => {
    const tam = 8.5, linea = tam * 1.3, ancho = columnas.reduce((s, c) => s + c.ancho, 0);
    const fila = (celdas, { negrita = false, fondo = null, encabezado = false } = {}) => {
      doc.setFont("helvetica", negrita ? "bold" : "normal"); doc.setFontSize(tam);
      const partes = celdas.map((t, i) => doc.splitTextToSize(String(t ?? ""), columnas[i].ancho - 8));
      const alto = Math.max(1, ...partes.map((p) => p.length)) * linea + 8;
      if (!encabezado && y + alto > H - 60) { doc.addPage(); y = 72; titulos(); doc.setFont("helvetica", negrita ? "bold" : "normal"); }
      if (fondo) { doc.setFillColor(...fondo); doc.rect(M, y, ancho, alto, "F"); }
      doc.setTextColor(30);
      let x = M;
      partes.forEach((p, i) => { const c = columnas[i]; p.forEach((t, j) => doc.text(t, c.derecha ? x + c.ancho - 4 : x + 4, y + 4 + tam + j * linea, c.derecha ? { align: "right" } : undefined)); x += c.ancho; });
      y += alto;
      doc.setDrawColor(200); doc.line(M, y, M + ancho, y);
    };
    const titulos = () => fila(columnas.map((c) => c.titulo), { negrita: true, fondo: [240, 232, 215], encabezado: true });
    salto(60);
    y -= 6;
    titulos();
    filas.forEach((f) => fila(f));
    if (total) fila(total, { negrita: true, fondo: [248, 243, 232] });
    y += 22;
  };
  return { parrafo, detalle, tabla, cierre };
}

// datos: { hoy, ciudad, tecnico, documento, cargo, servicio, cliente, fechaServicio, fechaAuditoria, valor, hallazgo, firma, monitoreo }
export async function cartaDescuentoPdf(datos) {
  const c = await nuevaCarta(datos);
  c.parrafo(`Asunto: Notificación de descuento por auditoría del servicio ${datos.servicio}`, { negrita: true, despues: 16 });
  c.parrafo("Cordial saludo.");
  c.parrafo(`Por medio de la presente le informamos que, como resultado de la auditoría${datos.fechaAuditoria ? ` realizada el ${fechaLarga(datos.fechaAuditoria)}` : ""} al servicio ${datos.servicio}${datos.cliente ? ` del cliente ${datos.cliente}` : ""}${datos.fechaServicio ? `, programado para el ${fechaLarga(datos.fechaServicio)}` : ""}${datos.monitoreo ? ` (monitoreo ${datos.monitoreo})` : ""}, se aplicará un descuento por valor de ${pesos(datos.valor)} (${valorEnLetras(datos.valor)}).`);
  c.detalle("Detalle del hallazgo:", datos.hallazgo);
  return c.cierre();
}

/* ------------------- Carta por instalaciones pendientes por ejecutar (Reportes → Instalación de TV) ------------------- */

export const DETALLE_PENDIENTES = "Las instalaciones relacionadas figuran programadas y a la fecha no tienen resultado registrado en la plataforma.";

export const mensajeWhatsappPendientes = ({ tecnico, servicios, valor }) =>
  `Buen día ${nombreBonito(tecnico)}. Te escribimos de ${EMPRESA_CARTA.marca} para notificarte un descuento de ${pesos(valor)} por ${servicios.length} instalación(es) de TV pendiente(s) por ejecutar (servicio${servicios.length === 1 ? "" : "s"} ${servicios.slice(0, 15).join(", ")}${servicios.length > 15 ? " y otros" : ""}). Adjunto encuentras la carta con el detalle. Por favor confirma de recibido.`;

export const nombreArchivoPendientes = (tecnico, hoy) => `Notificacion descuento instalaciones pendientes ${nombreBonito(tecnico)} ${hoy}.pdf`.replace(/[\\/:*?"<>|]/g, "");

const fechaCorta = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : "-"; };

// datos: { hoy, ciudad, tecnico, documento, cargo, porcentaje, detalle, firma,
//          items: [{ servicio, fecha, situacion, cliente, ciudad, oferta, valor, descuento }] }
export async function cartaPendientesPdf(datos) {
  const items = datos.items || [];
  const valor = items.reduce((s, x) => s + (Number(x.valor) || 0), 0), descuento = items.reduce((s, x) => s + (Number(x.descuento) || 0), 0);
  const c = await nuevaCarta(datos);
  c.parrafo("Asunto: Notificación de descuento por instalaciones de TV pendientes por ejecutar", { negrita: true, despues: 16 });
  c.parrafo("Cordial saludo.");
  c.parrafo(`Por medio de la presente le informamos que, con corte al ${fechaLarga(datos.hoy)}, registra ${items.length} ${items.length === 1 ? "instalación de televisor pendiente" : "instalaciones de televisor pendientes"} por ejecutar. Por este concepto se aplicará un descuento por valor de ${pesos(descuento)} (${valorEnLetras(descuento)}), equivalente al ${datos.porcentaje}% del valor acordado de cada instalación.`);
  c.parrafo("Servicios y ofertas:", { negrita: true, despues: 4 });
  c.tabla(
    [{ titulo: "Servicio", ancho: 54 }, { titulo: "Fecha", ancho: 88 }, { titulo: "Cliente", ancho: 100 }, { titulo: "Oferta", ancho: 118 }, { titulo: "Valor", ancho: 60, derecha: true }, { titulo: `Desc. ${datos.porcentaje}%`, ancho: 64, derecha: true }],
    items.map((x) => [x.servicio, `${fechaCorta(x.fecha)}\n${x.situacion || ""}`, [x.cliente, x.ciudad].filter(Boolean).join("\n"), x.oferta, pesos(x.valor), pesos(x.descuento)]),
    ["Total", "", "", `${items.length} servicio(s)`, pesos(valor), pesos(descuento)],
  );
  if (String(datos.detalle || "").trim()) c.detalle("Detalle:", datos.detalle);
  return c.cierre();
}
