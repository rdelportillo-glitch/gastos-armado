// Guion de apoyo de Monitoreos → Auditorías: llamar a los clientes de los servicios que aparecen cancelados para confirmar quién canceló
// y recuperar el servicio (que no quede incumplido por una cancelación que era responsabilidad del técnico y no del cliente).
// Cada rama corresponde a un resultado de la auditoría.

export const TONO = "El objetivo es que el servicio quede atendido: no dé por hecho quién canceló ni acuse al técnico; deje que el cliente cuente lo que pasó.";

export const saludo = ({ cliente, agente, productos, fecha }) =>
  `Buenos días/tardes, ¿hablo con ${cliente || "el titular del servicio"}? Le habla ${agente || "(su nombre)"}, de Biver, empresa encargada del armado de sus muebles Jamar. Le llamo porque el servicio de armado${productos ? ` de ${productos}` : ""} nos aparece como cancelado${fecha ? ` el ${fecha}` : ""} y queremos asegurarnos de que no se quede sin atender. ¿Me confirma si usted pidió cancelarlo?`;

export const RAMAS = [
  {
    resultado: "Cliente canceló", boton: "Sí, yo lo cancelé",
    preguntas: [
      "Entiendo, gracias por confirmarlo. ¿Nos puede contar por qué lo canceló?",
      "¿Tuvo algún inconveniente con el horario, la atención o el producto?",
      "¿Le gustaría que lo programemos de nuevo? ¿Qué día y en qué horario le queda mejor?",
    ],
    cierre: "Muchas gracias por su tiempo. Si necesita el servicio más adelante, con gusto le ayudamos.",
    anote: "Escriba en Comentarios el motivo y, si quiere reprogramar, el día y horario que pidió.",
  },
  {
    resultado: "Técnico canceló", boton: "No, yo no lo cancelé",
    preguntas: [
      "Le ofrecemos disculpas por el inconveniente. ¿El técnico se comunicó con usted o llegó a su domicilio?",
      "¿Qué le informó?",
      "¿Usted tenía disponibilidad para recibirlo ese día?",
      "¿Qué día y en qué horario le queda mejor para atenderlo?",
    ],
    cierre: "Vamos a gestionar su caso para que el servicio quede atendido. Muchas gracias por contarnos.",
    anote: "Escriba en Comentarios lo que dijo el cliente y la fecha que prefiere (es obligatorio). Se genera la alerta: avise para que se reprograme.",
  },
  {
    resultado: "No contesta", boton: "No contesta",
    preguntas: [],
    anote: "Intente con los otros teléfonos o por WhatsApp. Anote en Comentarios la hora del intento y vuelva a llamar más tarde.",
  },
];
