// Rutas de cierre del técnico (sin dependencias): preguntas en orden y la causal de Extreme que resulta. El técnico no escoge la causal.
// Fuentes: Manual de calidad (armado), «No armar productos con novedad» y «Definición de causales operativas». Si cambia una regla, se cambia aquí.

export const CONTACTOS_GARANTIA = { celular: "3009108162", whatsapp: "3123683461" };

// Una opción lleva a otra pregunta (ir) o termina en una causal (fin). ir "PRODUCTOS" = sigue producto por producto; ir "LINEA" = depende de si el producto es de dormitorio.
export const NODOS = {
  inicio: { pregunta: "¿Fuiste hasta la dirección del cliente?", opciones: [{ texto: "Sí, fui", ir: "direccion" }, { texto: "No fui", ir: "sinVisita" }] },
  sinVisita: { pregunta: "¿Por qué no fuiste?", opciones: [
    { texto: "Antes de salir, el cliente me confirmó por teléfono que ya está armado", fin: "LLAMADA", nota: "El cliente confirmó por llamada que el producto ya está armado" },
    { texto: "El cliente me dijo por teléfono que no puede o no quiere recibirme", fin: "NO_REALIZADO", nota: "El cliente confirmó por teléfono que no puede atender" },
    { texto: "Lluvia fuerte, peligro o no había forma de llegar", fin: "NO_REALIZADO", nota: "Fuerza mayor" },
    { texto: "Me faltó material o herramienta", fin: "NO_REALIZADO", nota: "Falta de material o herramienta" },
  ] },
  direccion: { pregunta: "¿Encontraste la dirección?", opciones: [{ texto: "Sí, la encontré", ir: "atencion" }, { texto: "No existe, está incompleta o no coincide", fin: "DIRECCION" }] },
  atencion: { pregunta: "¿Te atendió alguien?", opciones: [
    { texto: "Sí, me atendieron", ir: "reside" },
    { texto: "La casa está cerrada o nadie abre", ir: "cerrado" },
    { texto: "Portería o conjunto: esperé más de 15 minutos y no me autorizaron", fin: "ESPERA", nota: "No autorizaron el ingreso" },
    { texto: "Solo hay un menor de edad, sin un adulto responsable", fin: "CONDICION", nota: "Solo hay un menor de edad" },
  ] },
  cerrado: { pregunta: "Llama al cliente y pregunta a los vecinos. ¿Qué pasó?", opciones: [
    { texto: "Me pidió esperarlo y llegó a tiempo", ir: "condiciones" },
    { texto: "Me pidió esperarlo y pasaron más de 15 minutos", fin: "ESPERA", nota: "El cliente pidió esperarlo y no llegó" },
    { texto: "Los vecinos dicen que el cliente no vive ahí", fin: "NO_RESIDE" },
    { texto: "No logré contactarlo", ir: "sinContacto" },
    { texto: "En la casa hay un menor de edad solo", fin: "CONDICION", nota: "Solo hay un menor de edad" },
  ] },
  sinContacto: { pregunta: "Avisa a tu contacto en Jamar para que valide, y espera 15 minutos. ¿Se solucionó?", opciones: [
    { texto: "Sí, ya me atienden", ir: "condiciones" },
    { texto: "No, pasaron los 15 minutos", fin: "CERRADO", nota: "Se gestionó con Jamar para validación, sin solución" },
  ] },
  reside: { pregunta: "¿El cliente vive en esa dirección?", opciones: [{ texto: "Sí", ir: "condiciones" }, { texto: "No, me dicen que no vive ahí", fin: "NO_RESIDE" }] },
  condiciones: { pregunta: "¿Se puede trabajar en el lugar?", opciones: [
    { texto: "Sí, se puede", ir: "quiere" },
    { texto: "No: no hay espacio suficiente", fin: "CONDICION", nota: "Espacio insuficiente" },
    { texto: "No: el lugar es inseguro o de muy difícil acceso", fin: "CONDICION", nota: "Lugar inseguro o de difícil acceso" },
    { texto: "No: hay mascotas que impiden trabajar", fin: "CONDICION", nota: "Mascotas que impiden el trabajo" },
    { texto: "No: no hay un adulto responsable", fin: "CONDICION", nota: "No hay un adulto responsable" },
  ] },
  quiere: { pregunta: "¿El cliente quiere que hagas el servicio?", opciones: [
    { texto: "Sí", ir: "PRODUCTOS" },
    { texto: "No: ya tiene otra solución", fin: "NO_QUISO", nota: "El cliente tiene otra solución para el producto" },
    { texto: "No: no tiene tiempo para recibirlo", fin: "NO_QUISO", nota: "El cliente no tiene tiempo para recibir el servicio" },
    { texto: "No: lo quiere armar después", fin: "NO_QUISO", nota: "El cliente prefiere armar después" },
    { texto: "No: otro motivo", fin: "NO_QUISO" },
  ] },
  producto: { pregunta: "¿Qué pasó con este producto?", opciones: [
    { texto: "Había que armarlo", ir: "novedad" },
    { texto: "Ya estaba armado (por el cliente u otra persona)", ir: "yaArmado" },
    { texto: "El servicio era instalar una pieza", fin: "INSTALACION" },
    { texto: "El servicio era desarmarlo y empacarlo", fin: "DESARMADO" },
    { texto: "El servicio era solo empacarlo (sin desarmar)", fin: "EMPAQUE" },
    { texto: "Al abrir la caja, viene armado de fábrica", fin: "NO_ARMABLE" },
  ] },
  yaArmado: { pregunta: "¿Cómo estaba el armado?", opciones: [
    { texto: "Bien armado: no tuve que hacer nada", fin: "CLIENTE_ARMO" },
    { texto: "Mal armado o incompleto, y lo corregí", fin: "AJUSTE" },
  ] },
  novedad: { pregunta: "Revisa piezas, herrajes, accesorios y luces. ¿Encontraste alguna novedad?", ayuda: "Manchas, golpes, piezas partidas, pandeadas o erradas, melamina despegada, vidrios en mal estado, faltantes, medidas que no encajan, piezas sin guía de perforación o fallas eléctricas.", opciones: [
    { texto: "No, todo está bien", fin: "ARMADO_OK" },
    { texto: "Sí, hay una novedad", ir: "solucion" },
  ] },
  solucion: { pregunta: "¿La puedes solucionar en la casa sin afectar la garantía?", ayuda: "Con tornillos, arandelas, tuercas, puntillas, minifix, chazos, girofix, topes o un ajuste.", opciones: [
    { texto: "Sí, la solucioné", fin: "REPARACION" },
    { texto: "No se puede solucionar aquí", ir: "LINEA" },
  ] },
  dormitorio: { pregunta: "Es de dormitorio: se puede armar con novedad para no dejar al cliente sin dónde dormir. ¿Cómo quedó?", opciones: [
    { texto: "Armado y se puede usar", fin: "ARMADO_NOVEDAD" },
    { texto: "Sin armar: con esta novedad no se puede", fin: "NO_ARMADO" },
  ] },
  otros: { pregunta: "Este producto NO se arma con novedad. ¿Cómo quedó?", ayuda: "Si ya habías empezado: desármalo, empácalo bien y marca la pieza en el manual. Antes de armar a petición del cliente, explícale el proceso de garantía y trata de convencerlo.", opciones: [
    { texto: "Sin armar y empacado", fin: "NO_ARMADO" },
    { texto: "La novedad apareció cuando ya estaba armado por completo", fin: "ARMADO_NOVEDAD" },
    { texto: "Armado porque el cliente insistió", fin: "ARMADO_NOVEDAD", nota: "Se arma a petición del cliente, que insistió después de explicarle la garantía" },
  ] },
};

export const TIPOS_NOVEDAD = ["Pieza partida", "Golpe", "Mancha", "Pieza pandeada", "Pieza errada", "Melamina despegada", "Vidrio en mal estado", "Faltan piezas o herrajes", "Las medidas no encajan", "Sin guías de perforación", "Falla eléctrica", "Daño que causé al armar"];

const obs = (label, requerido = true) => ({ id: "detalle", label, requerido });
const CAMPOS_NOVEDAD = [{ id: "tipos", label: "¿Qué novedad es?", tipo: "varios", opciones: TIPOS_NOVEDAD, requerido: true }, { id: "piezas", label: "Número de cada pieza afectada (como sale en el manual)", requerido: true }, obs("Describe lo que encontraste")];
const GARANTIA = [`Explícale que la garantía la gestiona directamente con Jamar.`, `Déjale el código QR del bot de garantías.`, `Canales: celular ${CONTACTOS_GARANTIA.celular} · WhatsApp ${CONTACTOS_GARANTIA.whatsapp}.`];
const SOLUCION_GARANTIA = "SE CIERRA SERVICIO EN CASA, SOLICITANDO SU RESPECTIVA GARANTIA";

// causal = nombre con el que se cierra en Extreme. hecho = el servicio quedó ejecutado.
export const CAUSALES = {
  ARMADO_OK: { causal: "CAL-TRA ARMADO DE MULTIMUEBLE", hecho: true, solucion: "SE ARMA PRODUCTO SIN NOVEDAD", campos: [obs("Observaciones (por ejemplo, un accesorio que el cliente no quiso)", false), { id: "ipo", label: "Si es importado: número de IPO", requerido: false }], evidencias: ["Foto de las cajas antes de desempacar", "Foto del producto armado", "Foto del formato de satisfacción firmado", "Si es importado: foto del IPO"] },
  INSTALACION: { causal: "INSTALACION PIEZA", hecho: true, solucion: "SE INSTALA LA PIEZA REQUERIDA", campos: [obs("¿Qué pieza instalaste?")], evidencias: ["Foto del trabajo realizado"] },
  DESARMADO: { causal: "DESARMADO DE MULTIMUEBLE", hecho: true, solucion: "SE DESARMA Y SE EMPACA EL PRODUCTO PARA SU RECOGIDA", campos: [obs("Observaciones", false)], evidencias: ["Foto del producto empacado y protegido"] },
  EMPAQUE: { causal: "EMPAQUE", hecho: true, solucion: "SE EMPACA EL PRODUCTO", campos: [obs("Observaciones", false)], evidencias: ["Foto del producto empacado"] },
  CLIENTE_ARMO: { causal: "CLIENTE ARMO EL PRODUCTO", hecho: false, solucion: "PRODUCTO YA ARMADO AL LLEGAR", campos: [obs("¿Quién lo armó? (cliente u otro)")], evidencias: ["Foto de la visita con el producto armado"] },
  AJUSTE: { causal: "AJUSTE DE PRODUCTO", hecho: true, solucion: "SE AJUSTA EL ARMADO", campos: [obs("¿Qué ajuste hiciste?")], evidencias: ["Foto antes del ajuste", "Foto después del ajuste", "Formato de satisfacción firmado"] },
  NO_ARMABLE: { causal: "PRODUCTO NO ARMABLE", hecho: false, solucion: "SE DESEMPACA Y SE UBICA EL PRODUCTO", campos: [obs("Observaciones", false)], evidencias: ["Foto del producto armado de fábrica"], cliente: ["Infórmale que el producto no requiere armado; desempácalo y ubícalo donde te indique."] },
  REPARACION: { causal: "REPARACION MENOR", hecho: true, solucion: "SE REALIZA REPARACION MENOR EN CASA", campos: [obs("¿Qué novedad había y qué hiciste para solucionarla?")], evidencias: ["Foto antes de la reparación", "Foto después de la reparación"] },
  ARMADO_NOVEDAD: { causal: "ARMADO CON NOVEDAD", hecho: true, solucion: SOLUCION_GARANTIA, campos: CAMPOS_NOVEDAD, evidencias: ["Foto de cada pieza con novedad", "Foto del producto armado", "Foto del formato de satisfacción firmado"], cliente: GARANTIA },
  NO_ARMADO: { causal: "NO ARMADO POR NOVEDAD", hecho: false, solucion: SOLUCION_GARANTIA, campos: CAMPOS_NOVEDAD, evidencias: ["Foto de cada pieza con novedad", "Foto del producto empacado"], cliente: ["Deja el producto ordenado y bien empacado.", ...GARANTIA] },
  DIRECCION: { causal: "DIRECCION ERRADA", hecho: false, solucion: "NO SE UBICA LA DIRECCION", campos: [obs("¿Por qué no pudiste ubicarla?")], evidencias: ["Fotos del sector o de la dirección consultada"] },
  LLAMADA: { causal: "CLIENTE ARMA - LLAMADA", hecho: false, solucion: "NO SE REALIZA VISITA: PRODUCTO YA ARMADO", campos: [obs("¿Quién lo armó? (cliente u otro)", false)], evidencias: [] },
  NO_REALIZADO: { causal: "NO REALIZADO", hecho: false, solucion: "NO SE REALIZA EL SERVICIO", campos: [obs("Explica el motivo")], evidencias: [] },
  CERRADO: { causal: "INMUEBLE CERRADO", hecho: false, solucion: "INMUEBLE CERRADO, NADIE ATIENDE", campos: [obs("Observaciones (vecinos, llamadas, con quién hablaste en Jamar)")], evidencias: ["Foto tipo selfie frente al inmueble cerrado"] },
  ESPERA: { causal: "ESPERA PROLONGADA", hecho: false, solucion: "SE CIERRA POR ESPERA PROLONGADA", campos: [{ id: "minutos", label: "¿Cuántos minutos esperaste?", tipo: "numero", min: 15, requerido: true }, obs("Observaciones", false)], evidencias: ["Foto tipo selfie como evidencia de la visita"] },
  NO_RESIDE: { causal: "CLIENTE NO RESIDE", hecho: false, solucion: "CLIENTE NO RESIDE EN LA DIRECCION", campos: [{ id: "atendio", label: "Nombre de quien te atendió o informó", requerido: true }, obs("Observaciones", false)], evidencias: ["Foto de la placa de la casa", "Foto del sector tipo selfie"] },
  NO_QUISO: { causal: "NO QUISO ARMADO", hecho: false, solucion: "CLIENTE NO DESEA EL SERVICIO", campos: [obs("¿Qué dijo el cliente?")], evidencias: ["Foto de la visita"] },
  CONDICION: { causal: "CONDICION NO OPERABLE", hecho: false, solucion: "NO SE REALIZA POR CONDICIONES NO OPERABLES", campos: [obs("Describe la condición que lo impide")], evidencias: ["Fotos del espacio o de la condición"] },
};

const plano = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

// Línea dormitorio (la única que se puede armar con novedad): camas, somieres, literas y dúplex, por el nombre del producto. Un sofá cama es de sala.
export const esDormitorio = (nombre) => { const n = plano(nombre); return !/\bSOFA ?CAMA\b|\bSOFACAMA\b/.test(n) && /\b(CAMA|CAMAS|SOMIER|SOMIERES|SOMMIER|LITERA|LITERAS|DUPLEX|CAMAROTE|BASECAMA)\b/.test(n); };

// El nombre de la causal como está en Maestros → Causales (si no está, el de la definición).
export const nombreCausal = (clave, causales) => {
  const base = CAUSALES[clave].causal, c = (causales || []).find((x) => plano(x.name) === plano(base));
  return c ? c.name : base;
};

// Recorre las respuestas (índice de opción elegida en cada pregunta) y dice en qué va: la pregunta siguiente, de qué producto es, y las causales ya definidas.
// porVisita = una sola causal para todo el servicio (no se llegó a revisar producto por producto).
export function recorrer(respuestas, productos) {
  const n = Math.max(1, productos.length);
  let nodo = "inicio", p = -1, notas = [];
  const resultados = Array(n).fill(null);
  for (const r of respuestas) {
    if (!nodo) break;
    if (r === "todos") { // atajo: todos los productos que faltan se armaron sin novedad
      for (let i = Math.max(0, p); i < n; i++) resultados[i] = { clave: "ARMADO_OK", notas: [] };
      return { nodo: null, producto: null, resultados, porVisita: false, terminado: true };
    }
    const op = NODOS[nodo].opciones[r];
    if (!op) break;
    if (op.nota) notas = [...notas, op.nota];
    if (op.fin) {
      if (p < 0) return { nodo: null, producto: null, resultados: resultados.map(() => ({ clave: op.fin, notas })), porVisita: true, terminado: true };
      resultados[p] = { clave: op.fin, notas }; p++; notas = [];
      nodo = p < n ? "producto" : null;
    } else if (op.ir === "PRODUCTOS") { p = 0; notas = []; nodo = "producto"; }
    else if (op.ir === "LINEA") nodo = esDormitorio((productos[p] || {}).nombre) ? "dormitorio" : "otros";
    else nodo = op.ir;
  }
  return { nodo, producto: p < 0 || !nodo ? null : p, resultados, porVisita: false, terminado: !nodo };
}

// Los bloques de datos por llenar: uno para todo el servicio si la causal salió de la visita; si no, uno por producto.
export function bloquesDe(estado, productos) {
  if (!estado.terminado) return [];
  const todos = productos.length ? productos : [{ nombre: "Servicio", codigo: "", n: 1 }];
  if (estado.porVisita) return [{ ...estado.resultados[0], productos: todos }];
  return todos.map((pr, i) => ({ ...estado.resultados[i], productos: [pr] }));
}

export function faltantes(clave, datos = {}) {
  return CAUSALES[clave].campos.filter((c) => {
    const v = datos[c.id];
    if (c.tipo === "numero") return c.requerido && !(Number(v) >= (c.min || 0));
    if (c.tipo === "varios") return c.requerido && !(v && v.length);
    return c.requerido && !String(v || "").trim();
  });
}

// Solo los datos que pide esa causal (si el técnico volvió atrás, puede quedar escrito algo de otra).
export const datosDe = (clave, datos = {}) => Object.fromEntries(CAUSALES[clave].campos.filter((c) => datos[c.id] !== undefined).map((c) => [c.id, datos[c.id]]));

// El diagnóstico que se escribe en Extreme, armado con las respuestas (en mayúsculas, como se registra allá).
export function diagnosticoDe(bloque, escritos = {}) {
  const datos = datosDe(bloque.clave, escritos);
  const t = (v) => String(v || "").trim();
  const partes = [...(bloque.notas || [])];
  if (datos.tipos && datos.tipos.length) partes.push(`Novedad: ${datos.tipos.join(", ")}`);
  if (t(datos.piezas)) partes.push(`Pieza(s): ${t(datos.piezas)}`);
  if (datos.minutos) partes.push(`Se esperó ${Number(datos.minutos)} minutos`);
  if (t(datos.atendio)) partes.push(`Atendió: ${t(datos.atendio)}`);
  if (t(datos.detalle)) partes.push(t(datos.detalle));
  if (t(datos.ipo)) partes.push(`IPO ${t(datos.ipo)}`);
  if (!partes.length) partes.push(CAUSALES[bloque.clave].solucion);
  return partes.join(". ").toUpperCase();
}

// Lo que se guarda con el cierre del técnico: una entrada por producto, con su causal, diagnóstico y solución.
export function armarCierre({ respuestas, bloques, datos, textos, causales }) {
  return {
    respuestas,
    items: bloques.flatMap((b, i) => b.productos.map((pr) => ({
      codigo: String(pr.codigo || ""), producto: pr.nombre, cantidad: pr.n || 1, clave: b.clave, causal: nombreCausal(b.clave, causales),
      diagnostico: (textos[i] && textos[i].diagnostico) ?? diagnosticoDe(b, datos[i]), solucion: (textos[i] && textos[i].solucion) ?? CAUSALES[b.clave].solucion, datos: datosDe(b.clave, datos[i]),
    }))),
  };
}
