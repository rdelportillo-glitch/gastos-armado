// Comercial → Leads: guiones de la conversación por WhatsApp (saludo a cierre) y respuestas a objeciones.
// Las objeciones son también los motivos por los que una cotización no resulta. Se editan en la pestaña Guiones (solo administrador).
import { supabase } from "./supabaseClient";

const CLAVE = "guiones_leads";

// Variables: {nombre} {asesor} {ciudad} {departamento} {direccion} {recibe} {cuentas} {productos} {valor} {orden} {fecha} {saldo} {pagado} {web} {catalogo} {servicio} {anticipo} {objetivo} {agenda}
import { WEB_BIVER } from "./tv/mensajeWsp.js";
// Cuando el cliente deja de responder: se envían en orden y, si no contesta, se cierra como «Abandono».
export const PASOS_SIN_RESPUESTA = [["recordatorio1", "Recordatorio 1", "A las pocas horas"], ["recordatorio2", "Recordatorio 2 · incentivo", "Al día siguiente"], ["inactividad", "Despedida por inactividad", "Si no contesta"]];
// Los mensajes que cierran la conversación llevan la página web y el catálogo.
const RENGLON_WEB = "\nConoce nuestros servicios en nuestra página web: {web}";
const RENGLON_CATALOGO = "\nTe compartimos nuestro catálogo: {catalogo}";
const ENLACES = RENGLON_WEB + RENGLON_CATALOGO;
const DE_CIERRE = ["gracias", "programado", "sinCobertura", "despedida", "inactividad", "fabricacion", "sinDepartamento", "otroServicio"];
// También cuando el texto guardado en la pestaña Guiones es anterior y no los trae.
function conEnlaces(pasos) {
  const out = { ...pasos };
  DE_CIERRE.forEach((k) => {
    if (!out[k].includes("{web}")) out[k] += RENGLON_WEB;
    if (!out[k].includes("{catalogo}")) out[k] += RENGLON_CATALOGO;
  });
  return out;
}
// Contactos de Jamar, para los mensajes que remiten al cliente allá.
const CONTACTO_JAMAR = "\n\nContactos de Jamar:\n📞 Línea nacional: +573009108162\nHorario de llamadas:\n• Lun a vie: 8:00 am a 6:00 pm\n• Sáb: 8:00 am a 1:00 pm\n• Dom y festivos: 9:00 am a 1:00 pm\n\n💬 WhatsApp: +573123683461\nHorario de WhatsApp:\n• Lun a vie: 8:00 am a 7:00 pm\n• Sáb: 8:00 am a 6:00 pm\n• Dom y festivos: servicio al cliente 9:00 am a 12:00 pm · ventas 9:00 am a 3:00 pm";

export const PASOS_GUION = [
  { key: "saludo", titulo: "Saludo", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Gracias por escribirnos. Con gusto te ayudamos con el armado e instalación de tus muebles. ¿Qué necesitas armar?" },
  { key: "ubicacion", titulo: "Pedir la ubicación", texto: "Para confirmar que llegamos hasta donde estás, ¿me indicas la ciudad o municipio, el barrio y la dirección, por favor?" },
  { key: "productos", titulo: "Preguntar qué necesita", texto: "Cuéntame qué muebles son y cuántos. Si puedes, envíame una foto o la referencia y el tamaño, así te doy el valor exacto." },
  { key: "tv", titulo: "Ofrecer instalación de TV y soporte (panel o centro de entretenimiento)", texto: "{nombre}, como vas a armar un panel o centro de entretenimiento, ¿requieres también la instalación del televisor y el soporte? Así te dejo todo en una sola cotización. Si te interesa, dime de cuántas pulgadas es tu TV y si ya tienes el soporte." },
  { key: "cotizacion", titulo: "Enviar la cotización", texto: "{nombre}, esta es tu cotización:\n{productos}\nValor total: {valor}.\n¿Qué día te queda bien para hacer el servicio?" },
  { key: "diagnostico", titulo: "Diagnóstico (inspección gratuita y anticipo del 50 %)", texto: "{nombre}, queremos hacerte una visita de diagnóstico {objetivo}.\n\n🔎 La inspección es totalmente GRATIS: no tiene ningún costo.\n\nPara confirmar tu servicio te pedimos un anticipo del 50 % de lo cotizado:\n• Valor cotizado: {valor}\n• Anticipo (50 %): {anticipo}\n• El saldo lo pagas el día del servicio.\n\n{cuentas}\n\nEl pago se hace por transferencia directamente a la empresa: no recibimos efectivo, por favor no le pagues al técnico. Cuando pagues, envíanos el comprobante por este chat.\n\n{agenda}" },
  { key: "cierre", titulo: "Cierre", texto: "¡Perfecto! Para dejar tu servicio programado confírmame, por favor, el nombre de quien recibe, un número de teléfono de contacto, la dirección completa y la fecha que prefieres." },
  { key: "programado", titulo: "Confirmar la programación", texto: "¡Listo, {nombre}! ✅ Tu servicio quedó programado con éxito.\n\nDatos de tu programación:\n• Orden: {orden}\n• Fecha: {fecha}\n• Recibe: {recibe}\n• Dirección: {direccion}\n{productos}\nValor total: {valor}\n\n{cuentas}\n\nPuedes pagar por transferencia, ahora o cuando el técnico llegue a tu casa. El pago se hace directamente a la empresa: no recibimos efectivo, por favor no le pagues al técnico. Cuando pagues, envíanos el comprobante por este chat.\n\nEl técnico se comunicará contigo antes de llegar. ¡Gracias por confiar en Biver!" + ENLACES },
  { key: "cobro", titulo: "Cobro", texto: "{nombre}, el saldo de tu servicio {orden} es {saldo}.\n\n{cuentas}\n\nPuedes pagar por transferencia, ahora o cuando el técnico llegue a tu casa. El pago se hace directamente a la empresa: no recibimos efectivo, por favor no le pagues al técnico. Cuando pagues, envíanos el comprobante por este chat. ¡Gracias!" },
  { key: "gracias", titulo: "Pago recibido · agradecimiento y catálogo", texto: "{nombre}, ¡recibimos tu pago de {pagado}! 🎉 Muchísimas gracias.\n\nPara nosotros no eres un cliente más: desde hoy haces parte de la familia Biver 🧡 Gracias por abrirnos las puertas de tu hogar.\n\nCon *Biver Home* queremos acompañarte a tener la casa que sueñas: armado, desarme, instalación de TV y más, con gente de confianza. 🏡\n\n✨ Antójate con nuestro catálogo: {catalogo}\n🌐 Conoce más de nosotros: {web}\n\n¿Un familiar o un amigo necesita una mano en casa? Recomiéndanos: en la familia Biver siempre hay espacio para uno más. 🙌\n\nAquí estamos para lo que necesites. ¡Un abrazo!" },
  { key: "sinCobertura", titulo: "Sin cobertura", texto: "Gracias por escribirnos, {nombre}. Por ahora no tenemos cobertura en {ciudad}. Guardamos tus datos para avisarte apenas lleguemos a tu zona." + ENLACES },
  { key: "seguimiento", titulo: "Seguimiento", texto: "Hola {nombre}, soy {asesor} de Biver. ¿Pudiste revisar la cotización de {valor}? Quedo atento para programarte el servicio cuando quieras." },
  { key: "recordatorio1", titulo: "Sin respuesta · recordatorio 1", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Quedamos pendientes de tu respuesta. ¿Te ayudo con la cotización de tu armado?" },
  { key: "recordatorio2", titulo: "Sin respuesta · recordatorio 2 (incentivo)", texto: "{nombre}, todavía puedo apartarte el día y la hora que mejor te queden. Un técnico deja tu mueble armado y asegurado, sin que tengas que preocuparte por piezas ni herramientas. ¿Te programo?" },
  { key: "inactividad", titulo: "Sin respuesta · despedida por inactividad", texto: "{nombre}, como no hemos tenido respuesta, por ahora cerramos esta conversación. Cuando necesites armar o instalar tus muebles, aquí estaremos. ¡Que estés muy bien!\nConoce nuestros servicios en nuestra página web: {web}\nTe compartimos nuestro catálogo: {catalogo}" },
  { key: "vacantes", titulo: "Pregunta por vacantes (trabaja con nosotros)", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Gracias por tu interés en trabajar con nosotros. Las postulaciones las recibimos en nuestra página:\nhttps://biver.com.co/trabaja-con-nosotros\nRegistra allí tus datos y, si tu perfil se ajusta, el equipo te contactará. ¡Muchos éxitos!" },
  { key: "fabricacion", titulo: "Pide fabricación (no la manejamos)", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Gracias por escribirnos. Actualmente no tenemos ni manejamos procesos de fabricación. Lo que sí hacemos es el armado e instalación de muebles: cuando lo necesites, con gusto te ayudamos." + ENLACES },
  { key: "sinDepartamento", titulo: "No prestamos el servicio en su departamento", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Gracias por escribirnos. Actualmente no tenemos ni manejamos cobertura en {departamento}. Guardamos tus datos para avisarte apenas lleguemos a tu zona." + ENLACES },
  { key: "otroServicio", titulo: "No manejamos ese servicio (gas, fugas y otros)", texto: "¡Hola {nombre}! 👋 Soy {asesor}, de Biver. Gracias por escribirnos. Actualmente no manejamos {servicio}. Lo que sí hacemos es el armado e instalación de muebles y la instalación de TV: cuando lo necesites, con gusto te ayudamos." + ENLACES },
  { key: "jamarDato", titulo: "Consulta de servicio · pedir la cédula", texto: "{nombre}, con gusto te ayudo. ¿Me regalas el número de cédula del comprador para validar si tu servicio está asignado con nosotros?" },
  { key: "jamarProgramado", titulo: "Consulta de servicio · programado", texto: "{nombre}, ya validé: tu servicio {servicio} está programado para el {fecha} con nuestro técnico {tecnico}. La hora exacta depende de su recorrido del día; se comunicará contigo antes de llegar." },
  { key: "jamarPendiente", titulo: "Consulta de servicio · sin técnico todavía", texto: "{nombre}, tu servicio {servicio} está registrado para el {fecha}. Todavía estamos organizando las rutas; apenas quede asignado, el técnico se comunicará contigo antes de llegar." },
  { key: "jamarOtro", titulo: "Consulta de servicio · pasado, realizado o cancelado", texto: "{nombre}, el servicio {servicio} aparece con fecha {fecha}, {detalle}. Para reprogramar o aclarar cualquier novedad, por favor comunícate directamente con Jamar." + CONTACTO_JAMAR },
  { key: "jamarNoEsta", titulo: "Consulta de servicio · no está registrado", texto: "{nombre}, no tenemos registrado ese servicio con nosotros. Debe tenerlo otro proveedor de servicio; por favor valida directamente con Jamar." + CONTACTO_JAMAR },
  { key: "despedida", titulo: "Despedida sin venta", texto: "Entendido, {nombre}. Gracias por tu tiempo. Cuando necesites armar o instalar un mueble, aquí estamos para ayudarte. ¡Que estés muy bien!" + ENLACES },
];

export const OBJECIONES_INICIALES = [
  { id: "costoso", titulo: "Le pareció costoso", texto: "Te entiendo, {nombre}. El valor de {valor} es por el armado completo de tu mueble por un técnico, en tu casa. Un mueble mal armado puede dañarse o quedar inseguro, y con nosotros te evitas ese riesgo. ¿Quieres que te deje el día apartado?" },
  { id: "pensar", titulo: "Lo va a pensar", texto: "Claro que sí, {nombre}. ¿Hay algo que te haya quedado con duda: el valor, la fecha o el servicio? Si quieres te escribo mañana y, mientras tanto, te miro la disponibilidad." },
  { id: "propio", titulo: "Lo hará por su cuenta", texto: "¡Está bien! Ten presente que un armado sin experiencia puede tomar varias horas y dejar piezas flojas. Si a mitad de camino necesitas ayuda, escríbenos y te programamos un técnico." },
  { id: "competencia", titulo: "Consiguió a otra persona", texto: "Gracias por contarme, {nombre}. Si me dices qué te ofrecieron, reviso qué podemos hacer. Nosotros trabajamos con técnicos de nuestro equipo y la visita queda registrada con una orden de servicio." },
  { id: "fecha", titulo: "La fecha no le sirve", texto: "No hay problema, {nombre}. Dime qué día y en qué horario te queda mejor y reviso la disponibilidad." },
  { id: "confianza", titulo: "Desconfianza o seguridad", texto: "Es normal preguntar. Antes del servicio te confirmamos la orden y el nombre del técnico que va a tu casa. Somos Biver y estamos para responderte por este mismo chat." },
  { id: "averiguando", titulo: "Solo estaba averiguando", texto: "¡Perfecto, {nombre}! Te dejo la cotización de {valor} por si la necesitas. Cuando quieras programar, me escribes y lo dejamos listo." },
  { id: "norespondio", titulo: "No respondió", texto: "Hola {nombre}, quedé pendiente de tu respuesta. ¿Sigues interesado en el armado? Con gusto te ayudo." },
  { id: "otro", titulo: "Otro motivo", texto: "Gracias por contarme, {nombre}. ¿Qué tendríamos que ajustar para poder ayudarte?" },
];

// Textos anteriores de «cierre» (no pedía el teléfono), «programado», «cobro» (pedía pagarle al técnico) y los que remiten a Jamar (sin sus contactos; «jamarOtro» además decía el estado, no la causal). Si lo guardado es uno de ellos, sin cambios propios, se usa el texto nuevo.
const ANTERIORES = {
  jamarOtro: ["{nombre}, el servicio {servicio} aparece con fecha {fecha} y estado «{estado}». Para reprogramar o aclarar cualquier novedad, por favor comunícate directamente con Jamar.",
    "{nombre}, el servicio {servicio} aparece con fecha {fecha}, {detalle}. Para reprogramar o aclarar cualquier novedad, por favor comunícate directamente con Jamar."],
  jamarNoEsta: "{nombre}, no tenemos registrado ese servicio con nosotros. Debe tenerlo otro proveedor de servicio; por favor valida directamente con Jamar.",
  cierre: "¡Perfecto! Para dejar tu servicio programado confírmame, por favor, el nombre de quien recibe, la dirección completa y la fecha que prefieres.",
  programado: "Listo {nombre}, tu servicio quedó programado con la orden {orden} para el {fecha}, por {valor}. El técnico se comunicará contigo antes de llegar. ¡Gracias por confiar en Biver!",
  cobro: "{nombre}, el saldo de tu servicio {orden} es {saldo}. Puedes pagarlo en efectivo al técnico o por transferencia; si pagas por transferencia, envíanos el comprobante por este chat. ¡Gracias!",
};
// La frase de pago con la que se publicaron (no decía que no se recibe efectivo): si quedó guardada, se usa la actual, aunque el resto del texto tenga cambios propios.
const FRASE_PAGO_ANTERIOR = "Puedes pagar ahora o cuando el técnico llegue a tu casa. El pago se hace directamente a la empresa: por favor no le pagues al técnico.";
const FRASE_PAGO = "Puedes pagar por transferencia, ahora o cuando el técnico llegue a tu casa. El pago se hace directamente a la empresa: no recibimos efectivo, por favor no le pagues al técnico.";
const alDia = (pasos) => Object.fromEntries(Object.entries(pasos).map(([k, v]) => [k, String(v).split(FRASE_PAGO_ANTERIOR).join(FRASE_PAGO)]));
const sinEnlaces = (s) => String(s || "").split("\n").filter((l) => !/\{(web|catalogo)\}/.test(l)).join("\n").trim();
const vigentes = (pasos) => Object.fromEntries(Object.entries(pasos || {}).filter(([k, v]) => ![].concat(ANTERIORES[k] || []).includes(sinEnlaces(v))));

export const porDefecto = () => ({ web: WEB_BIVER, catalogo: "", cuentas: "", pasos: Object.fromEntries(PASOS_GUION.map((p) => [p.key, p.texto])), objeciones: OBJECIONES_INICIALES.map((o) => ({ ...o, activo: true })) });

export async function cargarGuiones() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", CLAVE).maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data && data.value) || {}, base = porDefecto();
  return { web: v.web || WEB_BIVER, catalogo: v.catalogo || "", cuentas: v.cuentas || "", pasos: conEnlaces(alDia({ ...base.pasos, ...vigentes(v.pasos) })), objeciones: v.objeciones && v.objeciones.length ? v.objeciones : base.objeciones };
}
export async function guardarGuiones(g, userId) {
  const value = { web: (g.web || "").trim(), catalogo: (g.catalogo || "").trim(), cuentas: (g.cuentas || "").trim(), pasos: g.pasos, objeciones: g.objeciones.map((o) => ({ id: o.id, titulo: o.titulo.trim(), texto: o.texto, activo: o.activo !== false })).filter((o) => o.titulo) };
  const { error } = await supabase.from("assignment_settings").upsert({ key: CLAVE, value, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

// {cuentas}: lo escrito en Guiones; si está vacío, los datos de pago que ya están en Instalación de TV → Configuración.
export function cuentasDePago(guiones, datosPago) {
  const propias = String((guiones && guiones.cuentas) || "").trim();
  if (propias) return propias;
  const d = datosPago || {};
  const lineas = [d.cuenta && `• Cuenta${d.banco ? ` ${d.banco}` : ""}: ${d.cuenta}`, d.llave && `• Llave: ${d.llave}`].filter(Boolean);
  if (!lineas.length) return "";
  return ["Cuentas y llaves para el pago:", ...lineas, d.titular && `• A nombre de: ${d.titular}`].filter(Boolean).join("\n");
}

// Nombre y apellido de quien atiende, como está en Usuarios. "" si el usuario solo tiene el correo: al cliente no se le manda un correo como nombre.
export function nombreAsesor(nombre) {
  const n = String(nombre || "").replace(/\s+/g, " ").trim();
  if (!n || n.includes("@")) return "";
  if (n !== n.toUpperCase() && n !== n.toLowerCase()) return n; // ya viene bien escrito
  return n.toLowerCase().split(" ").map((p, i) => (i > 0 && ["de", "del", "la", "las", "los", "y"].includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
}

// Pone los datos del cliente en el texto. Lo que no se sabe no deja huecos raros.
export function llenar(texto, datos) {
  // Sin página web, catálogo, cuentas, dirección o quien recibe, no queda el renglón a medias.
  const vacios = ["web", "catalogo", "cuentas", "direccion", "recibe"].filter((k) => k in datos && !datos[k]);
  const util = String(texto || "").split("\n").filter((l) => !vacios.some((k) => l.includes(`{${k}}`))).join("\n");
  return util.replace(/\{(\w+)\}/g, (m, k) => (k in datos ? String(datos[k] ?? "") : m))
    .replace(/[ \t]+([,.!?])/g, "$1").replace(/¡Hola ,/g, "¡Hola,").replace(/ {2,}/g, " ").replace(/^ *,[ ,]*(\p{L})?/gmu, (_, l) => (l || "").toUpperCase()).replace(/^ +/gm, "").trim(); // sin nombre, la frase empieza en mayúscula
}
