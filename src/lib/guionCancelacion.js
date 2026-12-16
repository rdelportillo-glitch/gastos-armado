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

// Guiones de las otras dos causales que se auditan (cierres con novedad).
const noContesta = RAMAS.find((r) => r.resultado === "No contesta");
const TONO_NOVEDAD = "El objetivo es comprobar qué pasó con el producto: no dé por hecho que hubo (o no) una novedad ni acuse al técnico; deje que el cliente cuente lo que pasó.";

// Guion de cualquier otra causal marcada "Aplica para auditoría" en Maestros → Causales.
export const guionCausal = (causal) => ({
  tono: "El objetivo es comprobar con el cliente qué pasó: no dé por hecha la causal ni acuse al técnico; deje que el cliente cuente lo que pasó.",
  saludo: ({ cliente, agente, productos, fecha }) =>
    `Buenos días/tardes, ¿hablo con ${cliente || "el titular del servicio"}? Le habla ${agente || "(su nombre)"}, de Biver, empresa encargada del armado de sus muebles Jamar. Le llamo porque el servicio de armado${productos ? ` de ${productos}` : ""} nos aparece cerrado como «${causal}»${fecha ? ` el ${fecha}` : ""}. ¿Me confirma si eso fue lo que pasó?`,
  ramas: [
    {
      resultado: "Causal confirmada", boton: "Sí, eso fue lo que pasó",
      preguntas: ["Gracias por confirmarlo. ¿Nos puede contar un poco más de lo que pasó?", "¿El servicio quedó pendiente de algo?", "¿Le gustaría que lo programemos de nuevo? ¿Qué día y en qué horario le queda mejor?"],
      cierre: "Muchas gracias por su tiempo. Dejamos registrado su caso.",
      anote: "Escriba en Comentarios lo que contó el cliente y, si quiere reprogramar, el día y horario que pidió.",
    },
    {
      resultado: "Causal no confirmada", boton: "No, eso no fue lo que pasó",
      preguntas: ["Le ofrecemos disculpas. ¿El técnico se comunicó con usted o llegó a su domicilio?", "¿Qué le informó?", "¿Qué pasó con su servicio?", "¿Qué día y en qué horario le queda mejor para atenderlo?"],
      cierre: "Vamos a revisar su caso para que el servicio quede atendido. Muchas gracias por contarnos.",
      anote: "Escriba en Comentarios lo que dijo el cliente (es obligatorio). Se genera la alerta.",
    },
    noContesta,
  ],
});

export const GUION_NO_ARMADO = {
  tono: TONO_NOVEDAD,
  saludo: ({ cliente, agente, productos, fecha }) =>
    `Buenos días/tardes, ¿hablo con ${cliente || "el titular del servicio"}? Le habla ${agente || "(su nombre)"}, de Biver, empresa encargada del armado de sus muebles Jamar. Le llamo porque el servicio de armado${productos ? ` de ${productos}` : ""} nos aparece como no armado por una novedad en el producto${fecha ? ` el ${fecha}` : ""}. ¿Me confirma si el técnico fue y no lo pudo armar por un problema del producto?`,
  ramas: [
    {
      resultado: "Novedad confirmada", boton: "Sí, no se pudo armar por el producto",
      preguntas: ["Lamentamos el inconveniente. ¿Qué problema tenía el producto?", "¿El técnico se lo mostró o le explicó qué faltaba o estaba mal?", "¿El técnico le escribió por WhatsApp con el detalle de la novedad y la línea de servicio?", "¿Ya le han dado alguna solución o una fecha?"],
      cierre: "Muchas gracias por contarnos. Dejamos registrada la novedad.",
      anote: "Escriba en Comentarios cuál es la novedad. Si el técnico no le escribió, envíele la notificación desde «Notificación al cliente», más abajo.",
    },
    {
      resultado: "Novedad no confirmada", boton: "No, no había ninguna novedad",
      preguntas: ["Le ofrecemos disculpas. ¿El técnico llegó a su domicilio?", "¿Qué le informó?", "¿El producto quedó armado, sin armar o nadie fue?", "¿Qué día y en qué horario le queda mejor para atenderlo?"],
      cierre: "Vamos a revisar su caso para que el servicio quede atendido. Muchas gracias por contarnos.",
      anote: "Escriba en Comentarios lo que dijo el cliente (es obligatorio).",
    },
    noContesta,
  ],
};

export const GUION_ARMADO_NOVEDAD = {
  tono: TONO_NOVEDAD,
  saludo: ({ cliente, agente, productos, fecha }) =>
    `Buenos días/tardes, ¿hablo con ${cliente || "el titular del servicio"}? Le habla ${agente || "(su nombre)"}, de Biver, empresa encargada del armado de sus muebles Jamar. Le llamo porque el servicio de armado${productos ? ` de ${productos}` : ""} nos aparece como armado con una novedad${fecha ? ` el ${fecha}` : ""}. ¿Me confirma si le armaron el producto y quedó con algún problema?`,
  ramas: [
    {
      resultado: "Novedad confirmada", boton: "Sí, quedó armado con una novedad",
      preguntas: ["Lamentamos el inconveniente. ¿Qué problema quedó en el producto?", "¿Lo puede usar así?", "¿El técnico le escribió por WhatsApp con el detalle de la novedad y la línea de servicio?", "¿Ya le han dado alguna solución o una fecha?"],
      cierre: "Muchas gracias por contarnos. Dejamos registrada la novedad.",
      anote: "Escriba en Comentarios cuál es la novedad. Si el técnico no le escribió, envíele la notificación desde «Notificación al cliente», más abajo.",
    },
    {
      resultado: "Novedad no confirmada", boton: "No es así",
      preguntas: ["Gracias por aclararlo. ¿El producto quedó armado?", "¿Quedó bien o hay algo con lo que no esté conforme?", "¿Qué le informó el técnico?"],
      cierre: "Muchas gracias por su tiempo. Vamos a revisar su caso.",
      anote: "Escriba en Comentarios lo que dijo el cliente (es obligatorio).",
    },
    noContesta,
  ],
};
