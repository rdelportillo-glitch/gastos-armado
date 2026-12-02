// Guion de la llamada de auditoría de Instalación de TV (sin dependencias). Se le habla al cliente como seguimiento de su servicio, no como auditoría:
// se parte de que el técnico sí hizo la instalación y, si no la hizo, se pregunta por qué no la tomó con nosotros.
// El motivo que da el cliente se guarda como primera línea de los comentarios de la auditoría (no necesita columnas nuevas).

export const MOTIVO_TECNICO = "El técnico no la hizo o no llegó";
const PREFIJO = "Motivo del cliente: ";

export function unirMotivo(motivo, comentarios) {
  const resto = String(comentarios || "").trim();
  return motivo ? `${PREFIJO}${motivo}${resto ? `\n${resto}` : ""}` : resto;
}

export function separarMotivo(texto) {
  const t = String(texto || "");
  if (!t.startsWith(PREFIJO)) return { motivo: "", resto: t };
  const [primera, ...otras] = t.slice(PREFIJO.length).split("\n");
  return { motivo: primera.trim(), resto: otras.join("\n").trim() };
}

// Cuántos clientes dieron cada motivo, del más repetido al menos.
export function contarMotivos(auditorias) {
  const m = new Map();
  (auditorias || []).forEach((a) => {
    const { motivo } = separarMotivo(a.comentarios);
    if (motivo) m.set(motivo, (m.get(motivo) || 0) + 1);
  });
  return [...m.entries()].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n || a.motivo.localeCompare(b.motivo, "es"));
}

// Opciones de motivo: las objeciones de la configuración, la del técnico y "Otra".
export const motivosPosibles = (objeciones) => [...new Set([...(objeciones || []).map((o) => o.objecion).filter(Boolean), MOTIVO_TECNICO, "Otra"])];

export const saludo = ({ cliente, agente, fecha }) =>
  `Buenos días/tardes, ¿hablo con ${cliente || "el titular del servicio"}? Le habla ${agente || "(su nombre)"}, de Biver, empresa encargada del armado de sus muebles Jamar. Le llamo para saber cómo le fue con el servicio de instalación de televisor que le estuvimos realizando${fecha ? ` el ${fecha}` : ""}. ¿Cómo quedó?`;

// Cada rama corresponde a un resultado de la llamada.
export const RAMAS = [
  {
    resultado: "Lo realizó por aparte", boton: "Sí le instalaron",
    preguntas: [
      "¡Qué bueno! ¿El televisor quedó firme, nivelado y funcionando?",
      "¿Se lo instaló el mismo técnico que le armó los muebles? ¿Cómo fue su atención?",
      "Para actualizar nuestro registro, ¿qué día se lo instalaron?",
      "¿Qué valor pagó? ¿Fue en efectivo o por transferencia? Si fue transferencia, ¿a qué nombre la hizo y tiene el comprobante?",
    ],
    cierre: "Muchas gracias por contarnos, que disfrute su televisor.",
    anote: "Escriba en Comentarios el día, el valor, cómo pagó y quién lo instaló. Si lo instaló otra persona (no nuestro técnico), use «No le instalaron».",
  },
  {
    resultado: "No lo realizó", boton: "No le instalaron",
    preguntas: [
      "Entiendo, gracias por contarme. Para mejorar, ¿me puede decir por qué no tomó la instalación con nosotros?",
      "¿Alguien más le instaló el televisor o todavía está pendiente?",
      "¿Qué tendríamos que mejorar para que lo haga con nosotros?",
      "(Si está pendiente) Con gusto le podemos ayudar a programarlo, ¿quiere que lo contactemos?",
    ],
    aviso: "Solo para que lo tenga presente: cuando la instalación del televisor la hace alguien distinto a nuestro equipo, cualquier novedad con el televisor o el producto se debe revisar directamente con esa persona, ya que Biver no podría responder por ese trabajo.",
    cierre: "Muchas gracias por su opinión, nos ayuda a mejorar. Que tenga un buen día.",
    anote: "Elija el motivo y escriba en Comentarios lo que dijo el cliente.",
  },
  {
    resultado: "No contesta", boton: "No contesta",
    preguntas: [],
    anote: "Intente con los otros teléfonos. Anote en Comentarios la hora del intento y vuelva a llamar más tarde.",
  },
];
