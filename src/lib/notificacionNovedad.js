// Notificación al cliente de una novedad en el armado (Monitoreos → Auditorías): respaldo para cuando el técnico no le escribió.
// El texto, la línea de servicio y el horario salen del "Protocolo para armadores".
import { CAUSAL_NO_ARMADO } from "./auditoriaCancelacion";

export const LINEA_SERVICIO = "320 809 2820";
export const HORARIO = ["Lunes a viernes: 8:00 a.m. – 6:00 p.m.", "Sábados: 8:00 a.m. – 4:00 p.m.", "Domingos y festivos: 9:00 a.m. – 1:00 p.m."];

export const piezaVacia = () => ({ pieza: "", numero: "", cantidad: "", detalle: "" });
export const piezaLista = (p) => !!p.pieza.trim() && !!p.detalle.trim();
export const lineaPieza = (p) => [p.pieza.trim(), p.numero.trim() && `N° ${p.numero.trim()}`, p.cantidad.trim() && `Cantidad: ${p.cantidad.trim()}`, p.detalle.trim()].filter(Boolean).join(", ");

export function mensajeNotificacion({ tipo, cliente, agente, producto, fecha, piezas }) {
  const mueble = String(producto || "").trim() || "producto";
  const caso = tipo === CAUSAL_NO_ARMADO
    ? `En la visita del ${fecha} no fue posible armar su ${mueble} porque se encontró una novedad en estas piezas:`
    : `Durante el armado de su ${mueble}, el ${fecha}, se encontró una novedad en estas piezas:`;
  return [
    `Hola${cliente ? `, ${cliente}` : ""}. Le escribe ${agente || "el equipo"}, de Biver, la empresa encargada del armado de sus muebles Jamar.`,
    "",
    caso,
    ...piezas.filter(piezaLista).map((p) => `• ${lineaPieza(p)}`),
    "",
    `Para que nuestro equipo de servicio le dé una solución, escríbanos por WhatsApp al ${LINEA_SERVICIO} y reenvíe este mensaje. Si puede, adjunte fotos claras de cada pieza.`,
    "La línea es solo de WhatsApp: no recibe llamadas.",
    "",
    "Horario de atención:",
    ...HORARIO,
  ].join("\n");
}

// Lo que queda escrito en el comentario de la auditoría.
export function resumenNotificacion({ notifico, enviado, piezas }) {
  if (notifico === "si") return "El técnico sí notificó al cliente.";
  if (notifico !== "no") return "";
  if (!enviado) return "El técnico NO notificó al cliente. Notificación pendiente de enviar.";
  const detalle = piezas.filter(piezaLista).map(lineaPieza).join(" | ");
  return `El técnico NO notificó al cliente. Se le envió la notificación por WhatsApp desde auditoría${detalle ? ` (${detalle})` : ""}.`;
}
