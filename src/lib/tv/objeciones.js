// Objeciones de Instalación de TV que salen de leer los comentarios de «Otra» (noviembre de 2026, 257 llamadas) y su clasificación automática.
// Cuando el gestor elige «Otra» y escribe qué dijo el cliente, el comentario se clasifica con estas reglas para que los indicadores muestren la razón real.
// No se cambia lo guardado en cada llamada: la clasificación se calcula al mostrar los indicadores.

const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const OBJ = {
  sinTv: "Aún no tiene el TV (o lo va a cambiar)",
  reprogramar: "Va a reprogramar la visita",
  noEsArmado: "Servicio de desarme, empaque, recogida o garantía",
  yaArmado: "Ya está armado o con el TV instalado",
  sobreBase: "Dejará el TV sobre la base",
  sinDinero: "No cuenta con el dinero",
  molesto: "Molesto por incumplimiento o devolvió el producto",
  gratis: "Le ofrecieron la instalación gratis",
  viviendaNoLista: "La vivienda aún no está lista (mudanza, obra o internet)",
  noAcepta: "No acepta, sin dar motivo",
  productoNovedad: "Producto averiado o que aún no llega",
  noTitular: "No es el titular o no tiene conocimiento",
  loHagoYoMismo: "Lo hago yo mismo", // ya existe en la configuración: aquí solo se usa para clasificar
  tengoQuien: "Ya tengo quien me lo instale", // ya existe en la configuración: aquí solo se usa para clasificar
};

// Objeciones nuevas para la lista del gestor, con la respuesta sugerida (el administrador las puede editar en Maestros → Instalación de TV).
export const NUEVAS_OBJECIONES = [
  { objecion: OBJ.sinTv, respuesta: "Si el televisor llega antes de la visita, el técnico se lo monta ese mismo día. Si prefiere, dejamos anotado su caso y le avisamos antes de la visita. Cuando lo tenga, nos puede escribir o llamar a este número." },
  { objecion: OBJ.reprogramar, respuesta: "Con gusto. Anote la fecha que le queda mejor y avise al coordinador para reprogramar el servicio; el montaje del TV se hace en esa misma visita." },
  { objecion: OBJ.noEsArmado, respuesta: "Este servicio no incluye montaje de TV (es un desarme, empaque, recogida o garantía). Registre el motivo y continúe con el siguiente cliente." },
  { objecion: OBJ.yaArmado, respuesta: "Gracias por avisarnos. Si más adelante necesita el montaje o desmontaje del TV, puede comunicarse a este número y lo coordinamos." },
  { objecion: OBJ.sobreBase, respuesta: "Dejarlo sobre la base es una opción. Si prefiere, el técnico lo deja fijado y nivelado en pocos minutos con el soporte adecuado, así no corre riesgo de caerse." },
  { objecion: OBJ.sinDinero, respuesta: "Entendemos. Puede pagar por transferencia antes de la visita, o si prefiere lo dejamos anotado para cuando lo necesite." },
  { objecion: OBJ.molesto, respuesta: "Lamentamos los inconvenientes. Escale el caso al coordinador y registre el motivo; no insista con la oferta en esta llamada." },
  { objecion: OBJ.gratis, respuesta: "La instalación del TV es un servicio adicional con valor, que no está incluido en el armado. Registre lo que le dijo el vendedor para revisarlo con Jamar y aclare el valor y las condiciones antes de continuar." },
  { objecion: OBJ.viviendaNoLista, respuesta: "Sin problema. Cuando ya esté instalado en la vivienda y tenga el televisor, nos avisa a este número y programamos el montaje." },
  { objecion: OBJ.noAcepta, respuesta: "Pregunte con respeto cuál es la razón y recuerde el beneficio: el técnico ya estará en su casa, con soporte certificado y garantía. Si no acepta, registre lo que dijo." },
  { objecion: OBJ.productoNovedad, respuesta: "Lamentamos la novedad. El montaje del TV se programa cuando el producto esté armado; dejamos anotado su caso." },
  { objecion: OBJ.noTitular, respuesta: "Pida hablar con el titular o el número de contacto correcto y regístrelo." },
];

// Reglas en orden: la primera que coincida decide. Van de lo más específico a lo más general.
const REGLAS = [
  [OBJ.gratis, /(gratuit|gratis|cobraron|cobro 100|cobraron los soportes)/],
  [OBJ.noEsArmado, /(desarme|desarmar|empaque|empacad|empacar|recogida|recoger|garantia|se lo van a llevar|se lo llevaron|van a empacar)/],
  [OBJ.molesto, /(molest|enojad|incumpl|devolv|devuelto|devolucion|desisti|no esta conforme|falta de seriedad|histerico)/],
  [OBJ.sinDinero, /\bno\b[^.]{0,28}(dinero|presupuesto|plata)/],
  [OBJ.reprogramar, /(reprogram|reagend|de viaje|se va de viaje|otra semana|hospitaliz)/],
  [OBJ.sobreBase, /(sobre la base|sobre la mesa|sobre el mueble)/],
  [OBJ.viviendaNoLista, /(mud|apartamento|sin habitar|remodel|parte electrica|internet|no han entregado|vereda)/],
  [OBJ.tengoQuien, /(quien se lo instale|lg le instala|le instala la tv|ya tiene quien)/],
  [OBJ.noTitular, /(no tener conocimiento|no tiene conocimiento|la hija|es la hermana|telefono pertenece|mama de la clienta)/],
  [OBJ.loHagoYoMismo, /(lo (armo|hizo|realiza|hace) (el )?mismo|armo el (mismo|esposo)|no nesecita armado|no necesita armado)/],
  [OBJ.noAcepta, /(no acept|no aceto|no acepto|no desea|no deseo|no queria|no lo queria|no quiere|solamente quiere|no es necesario)/],
  [OBJ.productoNovedad, /(danos|danad|averiad|con novedad|no le han llevado|no le ha llegado el (nuevo )?(producto|mueble|centro|panel)|no le cupo|no cupo|llego con)/],
  [OBJ.sinTv, /((no|aun no|todavia no|ya no)\s+(han |ha |se ha |tienen |tiene |tengo |tenia |cuenta |cuentan |hay |realizado la |le ha llegado )?(aun |todavia )?(con |comprado |compra |de )?(el |la |los |las |un )?(tv|tele|televisor|televisores)\b|va sin (tv|tele|televisor)|no lo tiene en el lugar|no (han |ha )?comprado|van? a cambiar el tv|comprar otro|aun no va instalar|aun no vana? instalar|va a cambiar|todavia no tiene tv|no ha realizado la compra)/],
  [OBJ.yaArmado, /(ya (le |les |lo |los |se )?(arm|instal|hizo|esta(n)? (arm|instal))|ya fue armad|ya armo|armo (el )?producto|lo arm[oa] el mismo|cambio de (la )?(pieza|luces)|instalacion de (la )?pieza|inatalacion de pieza|ya esta la tv instalada|luces led|ya cuadro|panel (ya )?esta armado|esta armado|ya lo hizo|le armaron|armaron)/],
];

// Devuelve el nombre de la objeción que corresponde al comentario o "" si no se reconoce (se queda en «Otra»).
export function clasificarOtra(comentario) {
  const t = sinTildes(comentario);
  if (!t) return "";
  const hit = REGLAS.find(([, re]) => re.test(t));
  return hit ? hit[0] : "";
}
