// Instalación de TV (servicio adicional): configuración, cola de llamadas, ofertas y bitácora de llamadas.
import { supabase } from "../supabaseClient";
import { fmtCOP, tvTexto, sinMontajeTv, textoPulgadas, detalleTvs } from "./tvText.js";
import { NUEVAS_OBJECIONES, clasificarOtra } from "./objeciones.js";
import { MENSAJES_WSP_DEFAULT, mensajesGuardados } from "./mensajeWsp.js";
import { valorACobrar, televisoresDe, valorEnEstrato } from "./tvCobro.js";
import { esParticular } from "./tvText.js";
import { esMotivoDevolucion } from "../asignacion/devolucion.js";
import { DATOS_PAGO, TEXTO_CUENTA, conCuentaVigente } from "./cuentaComercial.js";
export { fmtCOP, tvTexto, sinMontajeTv, esParticular, textoPulgadas, detalleTvs, televisoresDe };

export const FALTA_SQL_TVS = "Para guardar más de un televisor falta correr el SQL 94 en Supabase.";
const errorOferta = (e) => new Error(/televisores/i.test(e.message) ? FALTA_SQL_TVS : /en_casa/i.test(e.message) ? "Para registrar la gestión del técnico en casa falta correr el SQL 120 en Supabase." : /envio_(quien|monto)/i.test(e.message) ? "Para registrar quién envió y cuánto falta correr el SQL 121 en Supabase." : e.message);

const plain = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

/* ------------------------------ Configuración ------------------------------ */

// Valores de la "Propuesta Instalación TV Biver". El administrador los ajusta en la pestaña Configuración.
export const TV_CONFIG_DEFAULT = {
  umbralPulgadas: 55, valorMenor: 100000, valorMayor: 140000,
  // Tarifa por estrato en cada departamento: "baja" = se les baja a los estratos 1 y 2; "tope" = hasta cuántos pasos de 10 % se les sube a los 4 a 6.
  // El departamento que no está aquí cobra la tarifa base a todos.
  tarifaDeptos: { ATLANTICO: { baja: true, tope: 3 }, ANTIOQUIA: { baja: true, tope: 1 }, BOLIVAR: { baja: false, tope: 3 } },
  // Último mes en que el administrador revisó la sugerencia de tarifa (pestaña Tarifa del mes).
  tarifaRevisada: "2026-12",
  minutosBase: 30, sumarIndeciso: true,
  // Adicionales que el gestor puede ofrecer; el administrador agrega más en Configuración.
  acciones: [
    { key: "desmonte_tv", nombre: "Desmonte del TV anterior", valor: 0, minutos: 10, activo: true },
    { key: "organizar_cables", nombre: "Organizar cables", valor: 0, minutos: 10, activo: true },
    { key: "mover_punto", nombre: "Mover punto eléctrico", valor: 0, minutos: 10, activo: true },
    { key: "soporte_tv", nombre: "Soporte de TV", valor: 0, minutos: 10, activo: true },
  ],
  maxIntentos: 3, horasRellamada: 2,
  // Objetivos sugeridos (el administrador los ajusta en Maestros → Instalación de TV). Se muestran con su % de avance en la agenda y el dashboard.
  //   contactabilidad: clientes contactados ÷ clientes llamados · concrecion: instalaciones realizadas ÷ clientes contactados
  //   recaudoMes: dinero que debe ingresar a Biver por instalaciones en un mes (se compara con el valor enviado a Biver; en rangos distintos se prorratea por días)
  //   concrecion: (aceptaron + indecisos) ÷ total de gestiones · cobro: lo cobrado ÷ lo programado (en Ejecución y cobro)
  objetivos: { contactabilidad: 70, concrecion: 40, cobro: 90, recaudoMes: 3000000 },
  // Panel de TV, centros de entretenimiento y mesa flotante entran a la agenda; "Mesa De Tv" no.
  linea: "ENTRETENIMIENTO", sublineas: ["PANEL DE TV", "CENTRO ENTRETEN", "MESA FLOTANTE"],
  cuenta: TEXTO_CUENTA,
  // WhatsApp al cliente desde la gestión de llamada: mensaje según la respuesta y catálogo en PDF (se sube en Maestros → Instalación de TV).
  mensajesWsp: MENSAJES_WSP_DEFAULT,
  catalogo: null,
  // Datos para que el técnico los copie y los comparta con el cliente que paga por transferencia (los edita el administrador en Configuración).
  datosPago: { ...DATOS_PAGO },
  guion: {
    apertura: "Buenos días/tardes, ¿hablo con {cliente}? Le llamo de parte de Biver, empresa encargada del armado de sus muebles Jamar. Junto con su pedido, vemos que adquirió un panel o centro de entretenimiento, y quería comentarle que contamos con un servicio adicional de instalación de televisor, que no está incluido en el armado.",
    oferta: "El valor es de {valorMenor} para TV hasta {umbral}\" o {valorMayor} para TV mayor de {umbral}\". El técnico llega el mismo día del armado, así todo queda listo en una sola visita.",
    cierre: "¿Le gustaría incluir este servicio? El pago es por transferencia, directamente a la empresa: no recibimos efectivo y no se le paga al técnico.",
  },
  objeciones: [
    { objecion: "Ya tengo quien me lo instale", respuesta: "Nuestro técnico ya estará en su casa ese día. Le ahorra tiempo y una visita adicional, además garantizamos la instalación correcta del soporte." },
    { objecion: "Es muy caro", respuesta: "El valor incluye mano de obra especializada, soporte certificado y prueba de funcionamiento. Es un precio fijo sin sorpresas." },
    { objecion: "Lo hago yo mismo", respuesta: "Claro que puede, pero si prefiere que quede perfectamente nivelado y asegurado, nuestro técnico lo hace en minutos con las herramientas adecuadas." },
    { objecion: "No tengo efectivo", respuesta: "No hay problema, puede hacer la transferencia antes de la visita a nuestra cuenta Davivienda y listo." },
    { objecion: "Déjeme pensarlo", respuesta: "El técnico ya tiene agendada la visita para ese día. Si decide incluirlo después, tendríamos que programar una visita aparte con costo adicional de desplazamiento." },
  ],
};

export async function loadTvConfig() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", "tv_config").maybeSingle();
  if (error) throw new Error(error.message);
  const v = conCuentaVigente((data && data.value) || {});
  // Objeciones nuevas (salen de leer los comentarios de «Otra»): se suman a la lista una sola vez; cuando el administrador guarda la configuración queda marcada y ya puede quitar o cambiar las que quiera.
  const base = v.objeciones && v.objeciones.length ? v.objeciones : TV_CONFIG_DEFAULT.objeciones;
  const objeciones = v.objecionesNuevasV1 ? base : [...base, ...NUEVAS_OBJECIONES.filter((n) => !base.some((b) => plain(b.objecion) === plain(n.objecion)))];
  // Ya no se recibe efectivo: un «Cierre y pago» guardado que todavía lo ofrezca se cambia por el actual (una sola vez; al guardar queda marcado y se respeta).
  const guion = { ...TV_CONFIG_DEFAULT.guion, ...(v.guion || {}) };
  if (!v.sinEfectivo && /efectivo/i.test(guion.cierre)) guion.cierre = TV_CONFIG_DEFAULT.guion.cierre;
  return { ...TV_CONFIG_DEFAULT, ...v, sinEfectivo: true, datosPago: { ...TV_CONFIG_DEFAULT.datosPago, ...(v.datosPago || {}) }, objetivos: { ...TV_CONFIG_DEFAULT.objetivos, ...(v.objetivos || {}) }, guion, mensajesWsp: mensajesGuardados(v.mensajesWsp, v.mensajesWeb, v.mensajesPago, v.mensajesPagoIndeciso), mensajesWeb: true, mensajesPago: true, mensajesPagoIndeciso: true, acciones: v.acciones && v.acciones.length ? v.acciones : TV_CONFIG_DEFAULT.acciones, objeciones };
}

export async function saveTvConfig(cfg, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: "tv_config", value: cfg, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

// Cambia solo lo de la tarifa por departamento (reglas, historial, mes revisado) sobre lo que haya guardado en ese momento, sin tocar el resto de la configuración.
export async function actualizarTarifa(cambiar, userId) {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", "tv_config").maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data && data.value) || {};
  const nueva = cambiar({ ...v, tarifaDeptos: v.tarifaDeptos || TV_CONFIG_DEFAULT.tarifaDeptos });
  await saveTvConfig(nueva, userId);
  return nueva;
}

/* --------------------------------- Precios --------------------------------- */

// Adicionales elegidos en una oferta ({ clave: true }). Las ofertas nuevas guardan la lista completa en `adicionales`
// (con el valor y los minutos de ese momento); las anteriores solo tenían las tres casillas fijas.
export function accionesDeOferta(o) {
  const m = {};
  if (!o) return m;
  if (Array.isArray(o.adicionales) && o.adicionales.length) o.adicionales.forEach((a) => { m[a.key] = true; });
  else { if (o.desmonte_tv) m.desmonte_tv = true; if (o.organizar_cables) m.organizar_cables = true; if (o.mover_punto) m.mover_punto = true; }
  return m;
}

// Adicionales que se pueden marcar: los activos de la configuración, más los que la oferta ya tenía aunque se hayan
// desactivado o quitado después (con el valor que tenían al elegirlos).
export function accionesDisponibles(cfg, offer) {
  const elegidas = accionesDeOferta(offer);
  const snap = (offer && Array.isArray(offer.adicionales)) ? offer.adicionales : [];
  // Lo que la oferta ya llevaba conserva el valor y los minutos con que se eligió, aunque la configuración haya cambiado.
  const activas = cfg.acciones.filter((a) => a.activo !== false || elegidas[a.key]).map((a) => {
    const s = snap.find((x) => x.key === a.key);
    return s ? { ...a, valor: s.valor, minutos: s.minutos } : a;
  });
  return [...activas, ...snap.filter((s) => !cfg.acciones.some((a) => a.key === s.key))];
}

// La misma configuración con las dos tarifas llevadas al estrato del barrio (los adicionales no cambian).
export function cfgEstrato(cfg, estrato) {
  return estrato ? { ...cfg, valorMenor: valorEnEstrato(cfg.valorMenor, estrato), valorMayor: valorEnEstrato(cfg.valorMayor, estrato) } : cfg;
}

// Departamentos donde opera la instalación de TV (para configurarles la tarifa en Maestros).
export const DEPTOS_TV = { ANTIOQUIA: "Antioquia", ATLANTICO: "Atlántico", BOLIVAR: "Bolívar", CORDOBA: "Córdoba", CUNDINAMARCA: "Cundinamarca", MAGDALENA: "Magdalena", SANTANDER: "Santander", SUCRE: "Sucre" };
export function reglaDepto(cfg, departamento) {
  const r = (cfg.tarifaDeptos || {})[plain(departamento)] || {};
  return { baja: !!r.baja, tope: Math.min(3, Math.max(0, Math.trunc(Number(r.tope) || 0))) };
}
// Con qué estrato se le cobra a un cliente cuyo barrio es de `estrato`, según la regla de su departamento. null = tarifa base.
export function estratoQueSeCobra(regla, estrato) {
  if (!estrato || estrato === 3) return estrato || null;
  const e = estrato < 3 ? (regla.baja ? estrato : 3) : Math.min(estrato, 3 + regla.tope);
  return e === 3 ? null : e;
}

// Estrato de una zona equivalente (Maestros → Barrios y zonas equivalentes); null si no lo tiene.
export async function estratoDeZona(zona) {
  if (!zona) return null;
  const { data, error } = await supabase.from("geo_zones").select("estrato").eq("name", zona).limit(1);
  if (error) throw new Error(error.message);
  return (data && data[0] && data[0].estrato) || null;
}

// Valor y minutos de la instalación según pulgadas y acciones adicionales elegidas ({ desmonte_tv: true, ... }).
export function calcPrecio(cfg, pulgadas, acciones = {}) {
  const p = Number(pulgadas) || 0;
  const base = p > 0 ? (p > cfg.umbralPulgadas ? cfg.valorMayor : cfg.valorMenor) : 0;
  const elegidas = cfg.acciones.filter((a) => acciones[a.key]);
  const adicionales = elegidas.reduce((s, a) => s + (Number(a.valor) || 0), 0);
  const minutos = (Number(cfg.minutosBase) || 0) + elegidas.reduce((s, a) => s + (Number(a.minutos) || 0), 0);
  return { base, adicionales, total: base + adicionales, minutos, elegidas: elegidas.map((a) => a.nombre) };
}


/* --------------------------- Varios televisores ---------------------------- */
// Un cliente puede tener más de un televisor: en pantalla es una lista [{ pulgadas, acciones }] y la instalación sigue siendo una sola oferta.

// Lista para el formulario a partir de lo que ya tiene la oferta (al menos un televisor).
export function tvsDeOferta(o) {
  const tvs = televisoresDe(o);
  if (tvs) return tvs.map((t) => ({ pulgadas: t.pulgadas ? String(t.pulgadas) : "", acciones: Object.fromEntries((t.adicionales || []).map((a) => [a.key, true])) }));
  return [{ pulgadas: o && o.pulgadas ? String(o.pulgadas) : "", acciones: accionesDeOferta(o) }];
}

// Posición (desde 1) del primer televisor sin pulgadas cuando son varios; 0 si no falta ninguno.
export const tvSinPulgadas = (lista) => (lista.length > 1 ? lista.findIndex((t) => !(Number(t.pulgadas) > 0)) + 1 : 0);

// Suma de las tarifas y minutos de cada televisor.
export function calcPrecioTvs(cfg, lista) {
  const partes = lista.map((t) => calcPrecio(cfg, t.pulgadas, t.acciones || {}));
  const suma = (k) => partes.reduce((s, p) => s + p[k], 0);
  return { base: suma("base"), adicionales: suma("adicionales"), total: suma("total"), minutos: suma("minutos"), partes };
}

// Columnas de la oferta que salen de los televisores. `televisores` solo se envía cuando son varios (o para limpiar una que los tenía).
export function camposTvs(cfg, offer, lista) {
  const defs = accionesDisponibles(cfg, offer);
  const precio = calcPrecioTvs({ ...cfg, acciones: defs }, lista);
  const detalle = lista.map((t, i) => ({
    pulgadas: Number(t.pulgadas) || null, base: precio.partes[i].base, valor_adicionales: precio.partes[i].adicionales, minutos: precio.partes[i].minutos,
    adicionales: defs.filter((a) => (t.acciones || {})[a.key]).map((a) => ({ key: a.key, nombre: a.nombre, valor: Number(a.valor) || 0, minutos: Number(a.minutos) || 0 })),
  }));
  const tiene = (k) => lista.some((t) => !!(t.acciones || {})[k]);
  return {
    pulgadas: detalle[0].pulgadas, valor_base: precio.base, valor_adicionales: precio.adicionales,
    desmonte_tv: tiene("desmonte_tv"), organizar_cables: tiene("organizar_cables"), mover_punto: tiene("mover_punto"),
    adicionales: [...new Map(detalle.flatMap((t) => t.adicionales).map((a) => [a.key, a])).values()], // cada adicional una vez
    ...(lista.length > 1 || televisoresDe(offer) ? { televisores: lista.length > 1 ? detalle : null } : {}),
  };
}

// Minutos que la instalación suma a la ruta del técnico según cómo quedó la oferta.
export function minutosOferta(cfg, offer, lista, estado) {
  if (estado === "Aceptó") return calcPrecioTvs({ ...cfg, acciones: accionesDisponibles(cfg, offer) }, lista).minutos;
  return estado === "Indeciso" && cfg.sumarIndeciso ? (Number(cfg.minutosBase) || 0) * lista.length : 0;
}

/* ----------------------------- Cola de llamadas ----------------------------- */

// ¿El producto es un panel de TV o centro de entretenimiento? (línea y sublínea de la base de Jamar)
export function esProductoTv(asig, cfg) {
  if (!asig) return false;
  if (plain(asig.linea) !== plain(cfg.linea)) return false;
  const sub = plain(asig.sublinea);
  return cfg.sublineas.some((s) => sub.includes(plain(s)));
}

export const telefonosDe = (txt) => [...new Set(String(txt || "").match(/\d{7,}/g) || [])];

// Servicios con panel/centro de TV cargados en Asignación y todavía no finalizados: una entrada por servicio (cliente).
// No entran los que no son un armado (desarme, empaque, recogida, garantía, cambio de pieza): no hay TV que instalar. Si el servicio ya tiene una oferta (conOferta) se sigue mostrando, para no perder esa gestión.
export function buildQueue(services, cfg, conOferta = new Set(), { cerrados = false } = {}) {
  const m = new Map();
  // En los cerrados manda el día más reciente del servicio.
  const lista = cerrados ? [...(services || [])].sort((a, b) => String(b.date).localeCompare(String(a.date))) : services || [];
  lista.forEach((s) => {
    if (!s.servicioExterno || !s.asig || (cerrados && s.asig.anulada)) return;
    const abierto = !s.finalizedAt && ["Pendiente", "En gestión"].includes(s.estadoGestion);
    if (cerrados ? abierto : !abierto) return;
    // A un cliente particular ya se le preguntó por la instalación al cotizar (Comercial → Leads): no entra a la agenda de llamadas.
    const tv = esProductoTv(s.asig, cfg) && (conOferta.has(String(s.servicioExterno)) || (!sinMontajeTv(s.asig) && plain(s.asig.empresa) !== "PARTICULAR"));
    const g = m.get(s.servicioExterno) || { servicio: s.servicioExterno, cliente: s.clienteNombre || "", telefonos: telefonosDe(s.asig.telefono), telefonoTxt: s.asig.telefono || "",
      direccion: s.direccion || "", ciudad: s.ciudadExterna || "", barrio: s.asig.barrio || "", zona: s.asig.zona || "", departamento: s.departamentoExterno || "", region: s.asig.region ?? null,
      fechaProg: s.date, createdAt: s.createdAt, productos: [], tipoArmado: [], registros: [], retirado: null, tecnicoId: null, tecnicoNombre: "", estadoGestion: s.estadoGestion, hayTv: false };
      if (!g.zona && s.asig.zona) g.zona = s.asig.zona;
      g.registros.push(s.id); // todos los registros del servicio (para retirarlo de la asignación si el cliente cancela o lo arma)
    if (s.asig.preventiva && s.asig.cancelada) g.retirado = s.asig.preventiva; // retirado por gestión preventiva (también desde esta agenda): se sigue mostrando para poder deshacerlo
    // TIPOARMADO de la base de Jamar (ARMADO_OP, EMPAQUE_Y_DESARME...) de los productos de TV del servicio.
    if (tv) { g.hayTv = true; g.productos.push(s.productoExternoNombre || s.asig.producto); const ta = String(s.asig.tipoArmado || "").trim(); if (ta && !g.tipoArmado.includes(ta)) g.tipoArmado.push(ta); }
    if (s.technicianId) { g.tecnicoId = s.technicianId; g.tecnicoNombre = s.tecnico2Nombre || ""; }
    if (s.date < g.fechaProg) g.fechaProg = s.date;
    if (s.createdAt && (!g.createdAt || s.createdAt < g.createdAt)) g.createdAt = s.createdAt;
    m.set(s.servicioExterno, g);
  });
  return [...m.values()].filter((g) => g.hayTv);
}

// La agenda completa: los servicios abiertos y, además, los de días anteriores (al cerrar el día en Carga salen de la cola), para poder
// seguir gestionándolos. Los cerrados sin ninguna gestión se muestran desde `desdeSinGestion`; los que ya tienen gestión, siempre.
export function colaAgenda(services, cfg, offers, desdeSinGestion) {
  const conOferta = new Set((offers || []).map((o) => String(o.servicio)));
  const abiertos = buildQueue(services, cfg, conOferta);
  const vistos = new Set(abiertos.map((g) => String(g.servicio)));
  const cerrados = buildQueue(services, cfg, conOferta, { cerrados: true })
    .filter((g) => !vistos.has(String(g.servicio)) && (conOferta.has(String(g.servicio)) || String(g.fechaProg) >= desdeSinGestion));
  cerrados.forEach((g) => vistos.add(String(g.servicio)));
  // Gestiones cuyo servicio ya no está en Carga: se arman con lo que guardó la gestión.
  const soloOferta = (offers || []).filter((o) => o.fecha_prog && !esParticular(o.servicio) && !vistos.has(String(o.servicio))).map((o) => ({
    servicio: o.servicio, cliente: o.cliente || "", telefonos: telefonosDe(o.telefonos), telefonoTxt: o.telefonos || "", direccion: o.direccion || "", ciudad: o.ciudad || "", barrio: "", zona: "",
    departamento: o.departamento || "", region: o.region ?? null, fechaProg: o.fecha_prog, createdAt: o.created_at, productos: String(o.productos || "").split(" · ").filter(Boolean),
    tipoArmado: [], registros: [], retirado: null, tecnicoId: o.tecnico_id || null, tecnicoNombre: "", hayTv: true,
  }));
  return [...abiertos, ...[...cerrados, ...soloOferta].map((g) => ({ ...g, cerrado: true }))];
}

// Por qué un número de servicio no sale en la agenda (se muestra al buscarlo).
export function porQueNoEsta(services, cfg, numero) {
  const regs = (services || []).filter((s) => String(s.servicioExterno) === String(numero)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!regs.length) return "no está en la base de Carga. Revisa el número; si es un servicio particular, búscalo en la pestaña Particulares.";
  const vivos = regs.filter((s) => s.asig && !s.asig.anulada);
  if (!vivos.length) {
    const anulado = regs.find((s) => s.asig && s.asig.anulada);
    return anulado ? `sus registros están anulados en Carga (${anulado.asig.anulada.motivo || "sin motivo"}).` : "no tiene datos de la asignación.";
  }
  const deTv = vivos.filter((s) => esProductoTv(s.asig, cfg));
  if (!deTv.length) return `su producto no está clasificado como de TV: ${vivos[0].asig.producto || "sin producto"} (línea ${vivos[0].asig.linea || "-"}, sublínea ${vivos[0].asig.sublinea || "-"}).`;
  if (deTv.every((s) => sinMontajeTv(s.asig) || plain(s.asig.empresa) === "PARTICULAR")) return "su producto no lleva montaje de TV o es de un cliente particular.";
  return `es del ${String(deTv[0].date).split("-").reverse().join("/")}: los servicios cerrados sin ninguna gestión solo se muestran 30 días.`;
}

// Cuándo volver a llamar a quien no contesta: en la tarde (desde el mediodía) queda para el día siguiente a las 8:00; en la mañana, unas horas después.
export function proximaPorDefecto(cfg, ahora = new Date()) {
  if (ahora.getHours() < 12) return new Date(ahora.getTime() + cfg.horasRellamada * 3600e3);
  const d = new Date(ahora); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0);
  return d;
}

/* ------------------------------ Ofertas y llamadas ------------------------------ */

const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

export async function loadOffers({ since } = {}) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("tv_offers").select("*").order("created_at", { ascending: false }).order("id");
    if (since) q = q.gte("created_at", since);
    const { data, error } = await q.range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Ofertas de unos servicios, de cualquier estado: en la asignación marcan el servicio, suman tiempo (Aceptó / Indeciso)
// y le muestran al técnico también las gestiones negativas (no contestó, no aceptó).
export async function loadOffersByServicio(servicios) {
  const out = [];
  for (const part of chunk([...new Set(servicios.map(String))], 150)) {
    const { data, error } = await supabase.from("tv_offers").select("*").in("servicio", part);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
  }
  return out;
}

export async function loadCalls({ from, to }) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("tv_calls").select("*").order("called_at", { ascending: false }).order("id");
    if (from) q = q.gte("called_at", `${from}T00:00:00`);
    if (to) q = q.lte("called_at", `${to}T23:59:59.999`);
    const { data, error } = await q.range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function loadCallsOfOffer(offerId) {
  const { data, error } = await supabase.from("tv_calls").select("*").eq("offer_id", offerId).order("called_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

// Estado de la oferta después de una llamada.
export function estadoTrasLlamada(cfg, { resultado, decision, intentos }) {
  if (resultado === "Contactado") return decision || "Rellamar";
  return intentos >= cfg.maxIntentos ? "No contactado" : "Rellamar";
}

// Guarda una llamada: crea/actualiza la oferta del servicio y agrega la llamada a la bitácora.
//   cand: entrada de la cola; offer: oferta existente o null; llamada: { telefono, resultado, decision, objecion, nota, proxima };
//   datos: { tvs: [{ pulgadas, acciones }], valorTotal, formaPago, descuentoCliente } cuando hay decisión de aceptar / indeciso.
export async function registrarLlamada({ cand, offer, cfg, llamada, datos, session }) {
  const intentos = (offer ? offer.intentos : 0) + 1;
  const estado = estadoTrasLlamada(cfg, { resultado: llamada.resultado, decision: llamada.decision, intentos });
  const now = new Date().toISOString();
  const row = {
    servicio: String(cand.servicio), estado, intentos, gestor_id: session.id, updated_at: now,
    primera_llamada_at: (offer && offer.primera_llamada_at) || now,
    proxima_llamada: estado === "Rellamar" || (estado === "Indeciso" && llamada.proxima) ? (llamada.proxima || null) : null,
    objecion: llamada.decision === "No aceptó" ? (llamada.objecion || null) : (offer ? offer.objecion : null),
    observacion: llamada.nota || (offer ? offer.observacion : null),
  };
  // Gestión del técnico en casa del cliente (sql/120): queda con su nombre.
  if (llamada.enCasa) Object.assign(row, { gestion_en_casa: true, tecnico_id: llamada.enCasa.tecnicoId, sin_tecnico: false });
  else if (offer && offer.gestion_en_casa) row.gestion_en_casa = false; // una llamada posterior reemplaza la gestión en casa
  if (!offer) {
    Object.assign(row, {
      fecha_prog: cand.fechaProg || null, cliente: cand.cliente, telefonos: cand.telefonoTxt, direccion: cand.direccion, ciudad: cand.ciudad,
      departamento: cand.departamento, region: cand.region, productos: cand.productos.join(" · "),
      created_at: cand.createdAt || now, // "recibido": cuándo entró el servicio, para medir el tiempo hasta la primera llamada
    });
  }
  if (datos && (estado === "Aceptó" || estado === "Indeciso")) {
    const precio = calcPrecioTvs({ ...cfg, acciones: accionesDisponibles(cfg, offer) }, datos.tvs);
    Object.assign(row, {
      ...camposTvs(cfg, offer, datos.tvs),
      // Estrato con el que se calculó la tarifa (sql/112). No viene cuando la oferta ya tenía valor acordado: esa conserva el suyo.
      ...(datos.estrato === undefined ? {} : { estrato: datos.estrato }),
      valor_total: datos.valorTotal === "" || datos.valorTotal === null || datos.valorTotal === undefined ? precio.total : Number(datos.valorTotal),
      forma_pago: datos.formaPago || null,
      ...(datos.descuentoCliente === undefined ? {} : { descuento_cliente: !!datos.descuentoCliente }),
      tiempo_min: minutosOferta(cfg, offer, datos.tvs, estado),
    });
  }
  // Si el cliente ya no lleva instalación (no aceptó, no se le pudo contactar), no se suman minutos.
  if (estado !== "Aceptó" && estado !== "Indeciso") row.tiempo_min = 0;
  const { data: saved, error } = await supabase.from("tv_offers").upsert(row, { onConflict: "servicio" }).select().single();
  if (error) throw errorOferta(error);
  const { error: e2 } = await supabase.from("tv_calls").insert({
    offer_id: saved.id, servicio: String(cand.servicio), gestor_id: session.id, telefono: llamada.telefono || null, resultado: llamada.resultado,
    decision: llamada.resultado === "Contactado" ? llamada.decision : null, objecion: llamada.objecion || null, nota: llamada.nota || null, proxima_llamada: llamada.proxima || null,
    ...(llamada.enCasa ? { en_casa: true } : {}),
    // Cuánto pagaría quien responde "Lo hago yo mismo" (sql/113).
    ...(llamada.dispuesto ? { dispuesto_respuesta: llamada.dispuesto.respuesta, dispuesto_pagar: llamada.dispuesto.valor } : {}),
  });
  if (e2) throw new Error(`La oferta se guardó pero no la llamada: ${e2.message}`);
  return saved;
}

/* --------------------------- Ejecución y cobro (fase 2) --------------------------- */

// Ofertas cuyo servicio está programado en un rango de fechas (fecha de programación del servicio).
// Técnico que tuvo cada servicio según el histórico de asignación (el último día con técnico, sin contar registros anulados). Sirve de respaldo cuando el servicio ya no tiene técnico
// en Carga: un servicio que no se realizó vuelve a Pendientes y se le quita el técnico, pero el histórico conserva quién lo tuvo. Devuelve { servicio: technician_id }.
export async function tecnicosDeHistorico(servicios) {
  const lista = [...new Set((servicios || []).map((s) => String(s)).filter(Boolean))];
  const mejor = {};
  for (let i = 0; i < lista.length; i += 50) {
    const { data, error } = await supabase.from("assignment_history").select("servicio,day,technician_id").in("servicio", lista.slice(i, i + 50)).not("technician_id", "is", null).eq("anulado", false);
    if (error) throw new Error(error.message);
    (data || []).forEach((r) => { const k = String(r.servicio); if (!mejor[k] || String(r.day) > mejor[k].day) mejor[k] = { day: String(r.day), id: r.technician_id }; });
  }
  return Object.fromEntries(Object.entries(mejor).map(([k, v]) => [k, v.id]));
}

// Servicios que el histórico dejó sin técnico porque se devolvieron en la asignación (SOBRECARGA, ALMACEN...). Devuelve { servicio: motivo } con el del último día.
export async function devolucionesDeHistorico(servicios) {
  const lista = [...new Set((servicios || []).map((s) => String(s)).filter(Boolean))];
  const mejor = {};
  for (let i = 0; i < lista.length; i += 50) {
    const { data, error } = await supabase.from("assignment_history").select("servicio,day,technician_name,causal_auditada").in("servicio", lista.slice(i, i + 50)).is("technician_id", null).eq("anulado", false);
    if (error) throw new Error(error.message);
    (data || []).forEach((r) => {
      const motivo = [r.technician_name, r.causal_auditada].find(esMotivoDevolucion);
      const k = String(r.servicio);
      if (motivo && (!mejor[k] || String(r.day) > mejor[k].day)) mejor[k] = { day: String(r.day), motivo: String(motivo).trim().toUpperCase() };
    });
  }
  return Object.fromEntries(Object.entries(mejor).map(([k, v]) => [k, v.motivo]));
}

export async function loadOffersRange({ from, to }) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("tv_offers").select("*").order("fecha_prog", { ascending: false }).order("id");
    if (from) q = q.gte("fecha_prog", from);
    if (to) q = q.lte("fecha_prog", to);
    const { data, error } = await q.range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Instalaciones donde a Biver le llegó la tarifa completa: de ahí salen las partes por pagar al técnico (Gastos → Pagos).
export async function cargarPartesTv({ desde, hasta }) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase.from("tv_offers").select("*").eq("ejecucion", "Realizada").eq("envio_monto", "Completa")
      .gte("fecha_prog", desde).lt("fecha_prog", hasta).order("fecha_prog").order("id").range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
// Liga cada instalación con el gasto que la paga. Solo cambia la que sigue como se veía (otra persona no la marcó entretanto).
export async function marcarParteTv(instalaciones, gastoId) {
  const hechas = [];
  for (const { id, anterior } of instalaciones) {
    let q = supabase.from("tv_offers").update({ parte_gasto_id: gastoId }).eq("id", id);
    q = anterior ? q.eq("parte_gasto_id", anterior) : q.is("parte_gasto_id", null);
    const { data, error } = await q.select("id");
    if (error || !data || !data.length) {
      await desmarcarParteTv(hechas, gastoId);
      throw new Error(error ? (/parte_gasto_id/.test(error.message) ? "Falta correr el SQL sql/122 en Supabase." : error.message) : "Alguna instalación ya la había marcado otra persona. Se actualizó la lista: revísala y vuelve a intentarlo.");
    }
    hechas.push({ id, anterior });
  }
}
export async function desmarcarParteTv(instalaciones, gastoId) {
  for (const { id, anterior } of instalaciones) await supabase.from("tv_offers").update({ parte_gasto_id: anterior }).eq("id", id).eq("parte_gasto_id", gastoId);
}

// Auditoría de las instalaciones (sql/80): se llama al cliente. En las no realizadas, para saber si el técnico la hizo por aparte; en las realizadas (sql/100),
// para confirmar que quedó bien y que le cobraron lo registrado. El técnico no puede leerla.
export const RESULTADOS_AUDITORIA = ["Lo realizó por aparte", "No lo realizó", "No contesta"];
export const NOVEDADES_REALIZADA = ["Inconforme", "Le cobraron un valor diferente", "No se la instalaron"];
export const RESULTADOS_REALIZADA = ["Conforme", ...NOVEDADES_REALIZADA, "No contesta"];
export const sePuedeAuditar = (o) => o.ejecucion === "Realizada" || o.ejecucion === "No realizada";
export const colorAuditoria = (r) => (!r ? "blue" : r === "Lo realizó por aparte" || NOVEDADES_REALIZADA.includes(r) ? "red" : r === "No contesta" ? "amber" : "green");
// ¿La auditoría es de una instalación realizada? Lo dice su resultado; si no contestaron, la ejecución de la instalación. Las copiadas de monitoreo no.
// Validación del descuento con el técnico (sql/103): "Por validar" (aún no se habló con él), "Aplica" o "No aplica". Vacío si la auditoría no propone descuento.
export const estadoValidacion = (a) => (!a || !a.aplica_descuento ? "" : a.validacion_tecnico === "Aplica" || a.validacion_tecnico === "No aplica" ? a.validacion_tecnico : "Por validar");
// ¿El descuento sigue en pie? Lo propone la auditoría y solo lo tumba un «No aplica» validado con el técnico.
export const descuentoVigente = (a) => !!a && !!a.aplica_descuento && a.validacion_tecnico !== "No aplica";
export const auditoriaDeRealizada = (a, oferta) => {
  if (a.monitoreo_id) return false;
  if (a.resultado && a.resultado !== "No contesta") return RESULTADOS_REALIZADA.includes(a.resultado);
  return !!oferta && oferta.ejecucion === "Realizada";
};
export async function cargarAuditoriasTv(offerIds) {
  const out = new Map();
  for (const part of chunk([...new Set((offerIds || []).filter(Boolean))], 150)) {
    const { data, error } = await supabase.from("tv_auditorias").select("*").in("offer_id", part);
    if (error) throw new Error(error.message);
    (data || []).forEach((a) => out.set(a.offer_id, a));
  }
  return out;
}
// Todas las auditorías (las de instalaciones no realizadas y las copiadas de monitoreos, sql/81), la más reciente primero.
export async function cargarTodasAuditoriasTv() {
  const out = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase.from("tv_auditorias").select("*").order("auditado_at", { ascending: false }).order("id").range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
// auditId: una auditoría que ya existe se corrige por su id (las de monitoreo pueden no tener oferta). tecnico: { id, name } de la instalación.
// llamadaId (sql/105): id nuevo cuando lo que se guarda es una llamada al cliente; la base de datos la anota en el historial. Sin id (corregir datos, validar con el técnico) no cuenta como llamada.
// validacion (sql/103): { decision: "Aplica" | "No aplica" | "", comentario } = lo hablado con el técnico. Si no se envía, no se toca (así la auditoría se guarda aunque el SQL aún no esté).
export async function guardarAuditoriaTv({ offer, auditId, tecnico, resultado, aplicaDescuento, valor, comentarios, validacion, llamadaId }) {
  const datos = { resultado: resultado || null, aplica_descuento: !!aplicaDescuento, valor: aplicaDescuento ? Number(valor) : null, comentarios: String(comentarios || "").trim() || null };
  if (llamadaId) datos.ultima_llamada_id = llamadaId;
  if (validacion) {
    const ok = aplicaDescuento && (validacion.decision === "Aplica" || validacion.decision === "No aplica");
    datos.validacion_tecnico = ok ? validacion.decision : null;
    datos.validacion_comentario = ok ? String(validacion.comentario || "").trim() : null;
  }
  const { error } = auditId
    ? await supabase.from("tv_auditorias").update(datos).eq("id", auditId)
    : await supabase.from("tv_auditorias").upsert({ ...datos, offer_id: offer.id, servicio: String(offer.servicio), tecnico_id: (tecnico && tecnico.id) || null, tecnico_nombre: (tecnico && tecnico.name) || null, fecha_servicio: offer.fecha_prog || null }, { onConflict: "offer_id" });
  if (error) throw new Error(error.message);
}

// Llamadas hechas en una auditoría, de la más antigua a la más reciente (sql/105).
export async function cargarLlamadasAuditoriaTv(auditoriaId) {
  const { data, error } = await supabase.from("tv_auditoria_llamadas").select("id,resultado,comentarios,created_by_name,created_at").eq("auditoria_id", auditoriaId).order("created_at").range(0, 199);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function actualizarOferta(id, patch) {
  const { error } = await supabase.from("tv_offers").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw errorOferta(error);
}

// Registra lo que pasó en campo (lo reporta el técnico; lo registra el operador).
//   datos: { ejecucion: Realizada | No realizada | Reprogramada, tecnicoId, convertidoEnCasa, valorCobrado, valorFacturado, cobroMetodo,
//            comprobanteOk, comprobanteRef, efectivoEntregado, reclamo, nota }
export async function registrarEjecucion({ offer, datos, session, soloTecnico = false }) {
  const now = new Date().toISOString();
  const realizada = datos.ejecucion === "Realizada";
  const patch = {
    ejecucion: datos.ejecucion, tecnico_id: datos.tecnicoId || null, ejecucion_at: now, ejecucion_by: session.id,
    convertido_en_casa: offer.estado === "Indeciso" ? (datos.convertidoEnCasa === null || datos.convertidoEnCasa === undefined ? null : !!datos.convertidoEnCasa) : null,
    valor_cobrado: realizada ? (datos.valorCobrado === "" || datos.valorCobrado === null || datos.valorCobrado === undefined ? null : Number(datos.valorCobrado)) : null,
    valor_facturado: realizada ? (datos.valorFacturado === "" || datos.valorFacturado === null || datos.valorFacturado === undefined ? null : Number(datos.valorFacturado)) : null,
    cobro_metodo: realizada ? (datos.cobroMetodo || null) : null,
    comprobante_ok: realizada && datos.cobroMetodo === "Transferencia" ? !!datos.comprobanteOk : false,
    comprobante_ref: realizada ? (datos.comprobanteRef || null) : null,
    efectivo_entregado: realizada && datos.cobroMetodo === "Efectivo" ? !!datos.efectivoEntregado : false,
    efectivo_entregado_at: realizada && datos.cobroMetodo === "Efectivo" && datos.efectivoEntregado ? ((offer.efectivo_entregado && offer.efectivo_entregado_at) || now) : null,
    reclamo: datos.reclamo ? datos.reclamo : null, ejecucion_nota: datos.nota ? datos.nota : null,
  };
  // Quién transfirió y qué envió (sql/121): lo registra la oficina. Solo se manda si hay algo que guardar o que borrar.
  if (!soloTecnico) [["envio_quien", datos.envioQuien], ["envio_monto", datos.envioMonto]].forEach(([campo, valor]) => {
    const nuevo = realizada ? valor || null : null;
    if (nuevo || offer[campo]) patch[campo] = nuevo;
  });
  // Descuento al cliente (sql/86): lo marca el operador o el administrador.
  if (!soloTecnico && datos.descuentoCliente !== undefined) patch.descuento_cliente = !!datos.descuentoCliente;
  // "Sin técnico" (solo administrador y operador): queda marcado para no atribuir la instalación al técnico del servicio (sql/82).
  if (!soloTecnico) patch.sin_tecnico = !!datos.sinTecnico;
  if (datos.sinTecnico) patch.tecnico_id = null;
  // El técnico (usuario con rol técnico) registra el valor enviado a Biver pero no toca el control del cobro (efectivo entregado, comprobante verificado): eso es del operador (la base de datos también lo impide).
  if (soloTecnico) { delete patch.comprobante_ok; delete patch.efectivo_entregado; delete patch.efectivo_entregado_at; }
  await actualizarOferta(offer.id, patch);
  return { ...offer, ...patch };
}

// Para la sugerencia de tarifa: las ofertas desde una fecha y, de cada servicio, el estrato de su barrio (por la zona que tuvo en Carga o en el Histórico).
export async function cargarDatosTarifa(desde) {
  const ofertas = await loadOffersRange({ from: desde });
  const servicios = [...new Set(ofertas.filter((o) => !esParticular(o.servicio)).map((o) => String(o.servicio)))];
  const sitios = new Map(); // servicio → [{ dia, zona, departamento }]
  const anotar = (servicio, dia, zona, departamento) => { const k = String(servicio); const l = sitios.get(k) || []; l.push({ dia: String(dia || ""), zona: zona || "", departamento: departamento || "" }); sitios.set(k, l); };
  const leer = async (consulta, cada) => {
    for (let start = 0; ; start += 1000) {
      const { data, error } = await consulta().range(start, start + 999);
      if (error) throw new Error(error.message);
      (data || []).forEach(cada);
      if (!data || data.length < 1000) break;
    }
  };
  const partes = chunk(servicios, 100);
  for (let i = 0; i < partes.length; i += 4) {
    await Promise.all(partes.slice(i, i + 4).flatMap((part) => [
      leer(() => supabase.from("services").select("id,servicio_externo,date,departamento_externo,zona:asig->>zona").in("servicio_externo", part).order("id"),
        (r) => anotar(r.servicio_externo, r.date, r.zona ?? (r.asig && r.asig.zona), r.departamento_externo)),
      leer(() => supabase.from("assignment_history").select("id,servicio,day,zona,departamento").in("servicio", part).eq("anulado", false).order("id"),
        (r) => anotar(r.servicio, r.day, r.zona, r.departamento)),
    ]));
  }
  const estratos = new Map();
  for (const part of chunk([...new Set([...sitios.values()].flat().map((x) => x.zona).filter(Boolean))], 100)) {
    const { data, error } = await supabase.from("geo_zones").select("name,estrato").in("name", part);
    if (error) throw new Error(error.message);
    (data || []).forEach((z) => { if (z.estrato) estratos.set(z.name, z.estrato); });
  }
  const lugares = new Map();
  sitios.forEach((lista, servicio) => {
    lista.sort((a, b) => b.dia.localeCompare(a.dia));
    const conEstrato = lista.find((x) => estratos.has(x.zona)), conDepto = lista.find((x) => x.departamento);
    lugares.set(servicio, { estrato: conEstrato ? estratos.get(conEstrato.zona) : null, departamento: conDepto ? conDepto.departamento : "" });
  });
  return { ofertas, lugares };
}

/* ------------------------------ Soporte de pago ------------------------------ */

const SOPORTE_MAX = 5 * 1024 * 1024;
const SOPORTE_TIPOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];

// Las fotos de celular pesan varios MB: se reducen (máx. 1600 px, JPEG) para que quepan y se vean bien. Los PDF no se tocan.
export async function comprimirImagen(file) {
  if (!file.type.startsWith("image/") || file.type === "image/heic") return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala); canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch (e) { return file; }
}

// Sube el soporte de pago de una oferta y lo deja como el vigente (los anteriores quedan guardados, no se borran).
export async function subirSoporte(offer, file, session) {
  if (!file) throw new Error("Elige un archivo.");
  if (!SOPORTE_TIPOS.includes(file.type) && !/\.(jpe?g|png|webp|heic|pdf)$/i.test(file.name)) throw new Error("Solo se aceptan imágenes (JPG, PNG, WEBP, HEIC) o PDF.");
  const listo = await comprimirImagen(file);
  if (listo.size > SOPORTE_MAX) throw new Error("El archivo pesa más de 5 MB. Toma la foto con menor resolución o envía un PDF más liviano.");
  const seguro = listo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_");
  const path = `${offer.id}/${Date.now()}-${seguro}`;
  const { error } = await supabase.storage.from("tv-soportes").upload(path, listo, { contentType: listo.type || undefined, upsert: false });
  if (error) throw new Error(error.message);
  const patch = { soporte_pago_path: path, soporte_pago_nombre: file.name, soporte_pago_at: new Date().toISOString(), soporte_pago_by: session.id };
  await actualizarOferta(offer.id, patch);
  return { ...offer, ...patch };
}

// Enlace temporal (10 minutos) para ver el soporte; el bucket es privado.
export async function urlSoporte(path) {
  const { data, error } = await supabase.storage.from("tv-soportes").createSignedUrl(path, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

// Avance hacia un objetivo: valor ÷ objetivo en %. Color: verde si se cumple, ámbar desde 70 %, rojo por debajo.
export function avanceObjetivo(valor, objetivo) {
  const o = Number(objetivo);
  if (!(o > 0)) return null;
  const pct = (Number(valor) || 0) / o * 100;
  return { pct, color: pct >= 100 ? "var(--green)" : pct >= 70 ? "var(--accent)" : "var(--red)" };
}

// Meta de recaudo de un rango: la meta mensual prorrateada por los días del rango (30 días = el mes completo).
export function metaRecaudo(metaMes, desde, hasta) {
  const dias = Math.max(1, Math.round((new Date(`${hasta}T12:00:00`) - new Date(`${desde}T12:00:00`)) / 864e5) + 1);
  // Un mes calendario completo (del 1 al último día) vale exactamente la meta mensual.
  const ini = new Date(`${desde}T12:00:00`), fin = new Date(`${hasta}T12:00:00`);
  const mesCompleto = ini.getDate() === 1 && ini.getMonth() === fin.getMonth() && ini.getFullYear() === fin.getFullYear() && new Date(fin.getFullYear(), fin.getMonth() + 1, 0).getDate() === fin.getDate();
  return { dias, meta: mesCompleto ? Math.round(Number(metaMes) || 0) : Math.round(((Number(metaMes) || 0) * dias) / 30) };
}

const sum = (list, f) => list.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const pctDe = (a, b) => (b ? (a / b) * 100 : 0);

// Concreción y cobro a partir de las ofertas de un rango.
//   Concreción del gestor  = (aceptaron + indecisos) ÷ total de gestiones (cada oferta es una gestión: un cliente llamado)
//   Concreción del técnico = instalaciones realizadas ÷ instalaciones programadas con él (aceptó + indeciso)
//   Cobro sobre lo programado = valor cobrado de las realizadas ÷ valor acordado de todas las programadas
//   Cumplimiento           = realizadas ÷ (realizadas + no realizadas + reprogramadas)  (meta ≥ 95 %)
export function calcConcrecion(offers, { usuarios = {}, tecnicos = {}, hoy = new Date() } = {}) {
  offers = offers.filter((o) => o.estado !== "Cancelado"); // instalaciones particulares anuladas
  const grupo = (lista) => {
    // A los particulares no se les llama para ofrecerles la instalación: no cuentan como gestiones (concreción del gestor), sí como programadas, ejecución y cobro.
    const gestionadas = lista.filter((o) => !esParticular(o.servicio));
    const contactados = gestionadas.filter((o) => ["Aceptó", "Indeciso", "No aceptó"].includes(o.estado));
    const programadas = lista.filter((o) => o.estado === "Aceptó" || o.estado === "Indeciso");
    const realizadas = programadas.filter((o) => o.ejecucion === "Realizada");
    const noRealizadas = programadas.filter((o) => o.ejecucion === "No realizada");
    const reprogramadas = programadas.filter((o) => o.ejecucion === "Reprogramada");
    const conResultado = realizadas.length + noRealizadas.length + reprogramadas.length;
    const indecisos = programadas.filter((o) => o.estado === "Indeciso");
    const convertidos = indecisos.filter((o) => o.convertido_en_casa === true);

    const cobrado = sum(realizadas, (o) => o.valor_cobrado), esperado = sum(realizadas, valorACobrar); // con el descuento ya restado
    const facturado = sum(realizadas, (o) => o.valor_facturado), sinFacturar = realizadas.filter((o) => !(Number(o.valor_facturado) > 0)).length;
    const valorProgramado = sum(programadas, valorACobrar);
    const aceptaron = gestionadas.filter((o) => o.estado === "Aceptó").length;
    return {
      particulares: programadas.filter((o) => esParticular(o.servicio)).length,
      gestiones: gestionadas.length, facturado, sinFacturar, valorProgramado, cobroSobreProgramado: pctDe(cobrado, valorProgramado),
      contactados: contactados.length, aceptaron, indecisos: indecisos.length, noAceptaron: lista.filter((o) => o.estado === "No aceptó").length,
      programadas: programadas.length, realizadas: realizadas.length, noRealizadas: noRealizadas.length, reprogramadas: reprogramadas.length, pendientes: programadas.length - conResultado,
      convertidos: convertidos.length, concrecionGestor: pctDe(aceptaron + indecisos.length, gestionadas.length), concrecionTecnico: pctDe(realizadas.length, programadas.length),
      cumplimiento: pctDe(realizadas.length, conResultado), conversionCasa: pctDe(convertidos.length, indecisos.length),
      cobrado, esperado, diferencia: cobrado - esperado,
      comprobantesPendientes: realizadas.filter((o) => !o.comprobante_ok).length, reclamos: lista.filter((o) => o.reclamo).length,
    };
  };
  const agrupar = (keyFn, origen = offers) => {
    const m = new Map();
    origen.forEach((o) => { const k = keyFn(o); m.set(k, [...(m.get(k) || []), o]); });
    return [...m.entries()].map(([clave, lista]) => ({ clave, ...grupo(lista) })).sort((a, b) => b.programadas - a.programadas || b.contactados - a.contactados);
  };

  // Señales de alerta: comprobantes sin verificar o sin soporte y diferencias de cobro > 5 %
  const alertas = [];
  offers.filter((o) => o.ejecucion === "Realizada" && !o.comprobante_ok)
    .forEach((o) => alertas.push({ tipo: "Comprobante sin verificar", servicio: o.servicio, tecnico: tecnicos[o.tecnico_id] || "-", valor: o.valor_cobrado, detalle: "Transferencia sin comprobante confirmado" }));
  offers.filter((o) => o.ejecucion === "Realizada" && o.valor_cobrado !== null && valorACobrar(o) && Math.abs(o.valor_cobrado - valorACobrar(o)) / valorACobrar(o) > 0.05)
    .forEach((o) => alertas.push({ tipo: "Diferencia de cobro > 5 %", servicio: o.servicio, tecnico: tecnicos[o.tecnico_id] || "-", valor: o.valor_cobrado, detalle: `Acordado ${fmtCOP(valorACobrar(o))}${o.descuento_cliente ? " (con descuento)" : ""} · cobrado ${fmtCOP(o.valor_cobrado)}` }));
  offers.filter((o) => o.ejecucion === "Realizada" && !o.soporte_pago_path)
    .forEach((o) => alertas.push({ tipo: "Sin soporte de pago", servicio: o.servicio, tecnico: tecnicos[o.tecnico_id] || "-", valor: o.valor_cobrado, detalle: "Falta el comprobante de la transferencia" }));
  offers.filter((o) => (o.estado === "Aceptó" || o.estado === "Indeciso") && !(Number(o.valor_total) > 0))
    .forEach((o) => alertas.push({ tipo: "Programada sin valor a cobrar", servicio: o.servicio, tecnico: tecnicos[o.tecnico_id] || "-", valor: null, detalle: "Falta registrar las pulgadas o el valor: sin eso el recaudo no es real" }));
  offers.filter((o) => o.ejecucion === "Realizada" && (o.valor_cobrado === null || o.valor_cobrado === undefined))
    .forEach((o) => alertas.push({ tipo: "Realizada sin valor cobrado", servicio: o.servicio, tecnico: tecnicos[o.tecnico_id] || "-", valor: null, detalle: "Falta registrar el cobro" }));

  return {
    total: grupo(offers),
    porGestor: agrupar((o) => (o.gestor_id && usuarios[o.gestor_id]) || "Sin gestor", offers.filter((o) => !esParticular(o.servicio))),
    // Por técnico solo cuentan las instalaciones programadas (los que no aceptaron no tienen técnico)
    porTecnico: agrupar((o) => (o.tecnico_id && tecnicos[o.tecnico_id]) || "Sin técnico").filter((g) => g.programadas > 0),
    porDepartamento: agrupar((o) => o.departamento || "Sin departamento"),
    alertas,
  };
}

// Tendencia de la concreción del técnico (realizadas ÷ programadas) por día o por mes de la fecha del servicio.
//   por "dia": los últimos `dias` días hasta hoy · por "mes": los últimos `meses` meses (el actual incluido). Los días futuros no se cuentan: todavía no tienen resultado.
// Devuelve [{ clave, etiqueta, programadas, realizadas, concrecion }] (concrecion es null cuando no hubo instalaciones programadas ese día o mes).
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export function tendenciaConcrecion(offers, { por = "dia", hoy, dias = 30, meses = 6 } = {}) {
  const fin = hoy || new Date().toISOString().slice(0, 10);
  const claves = [];
  if (por === "mes") {
    const [y, m] = fin.split("-").map(Number);
    for (let i = meses - 1; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1); claves.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }
  } else {
    for (let i = dias - 1; i >= 0; i--) { const d = new Date(`${fin}T12:00:00`); d.setDate(d.getDate() - i); claves.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); }
  }
  const acum = new Map(claves.map((k) => [k, { programadas: 0, realizadas: 0 }]));
  (offers || []).forEach((o) => {
    if (o.estado !== "Aceptó" && o.estado !== "Indeciso") return;
    const dia = String(o.fecha_prog || "").slice(0, 10);
    if (!dia || dia > fin) return;
    const a = acum.get(por === "mes" ? dia.slice(0, 7) : dia);
    if (!a) return;
    a.programadas++; if (o.ejecucion === "Realizada") a.realizadas++;
  });
  return claves.map((k) => {
    const a = acum.get(k);
    const etiqueta = por === "mes" ? `${MESES_CORTOS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}` : `${k.slice(8, 10)}/${k.slice(5, 7)}`;
    return { clave: k, etiqueta, programadas: a.programadas, realizadas: a.realizadas, concrecion: a.programadas ? (a.realizadas / a.programadas) * 100 : null };
  });
}

/* ------------------------------- Indicadores ------------------------------- */

// Indicadores a partir de las llamadas y ofertas de un rango. Una oferta cuenta una vez, con su última decisión del rango.
export function calcIndicadores(todas, offers, usuarios = {}) {
  const calls = todas.filter((c) => !c.en_casa); // los indicadores son de llamadas: lo gestionado por el técnico en casa no cuenta
  const offerById = new Map(offers.map((o) => [o.id, o]));
  const porOferta = new Map();
  [...calls].sort((a, b) => String(a.called_at).localeCompare(String(b.called_at))).forEach((c) => {
    const g = porOferta.get(c.offer_id) || { offerId: c.offer_id, llamadas: 0, contactado: false, decision: null, gestores: new Set() };
    g.llamadas++; g.gestores.add(c.gestor_id);
    if (c.resultado === "Contactado") { g.contactado = true; if (c.decision) g.decision = c.decision; }
    porOferta.set(c.offer_id, g);
  });
  const lista = [...porOferta.values()];
  const cuenta = (f) => lista.filter(f).length;
  const llamados = lista.length, contactados = cuenta((g) => g.contactado);
  const aceptados = cuenta((g) => g.decision === "Aceptó"), indecisos = cuenta((g) => g.decision === "Indeciso"), noAcepto = cuenta((g) => g.decision === "No aceptó");
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const valorAceptado = lista.filter((g) => g.decision === "Aceptó").reduce((s, g) => s + valorACobrar(offerById.get(g.offerId)), 0);
  // tiempo hasta la primera llamada (minutos), solo ofertas cuya primera llamada cae en el rango
  const tiempos = lista.map((g) => offerById.get(g.offerId)).filter((o) => o && o.primera_llamada_at && o.created_at)
    .map((o) => (new Date(o.primera_llamada_at) - new Date(o.created_at)) / 60000).filter((m) => m >= 0);
  // La objeción «Otra» se clasifica por lo que escribió el gestor (ver objeciones.js); lo que no se reconoce sigue como «Otra».
  const objeciones = {};
  let otras = 0, clasificadas = 0;
  calls.filter((c) => c.decision === "No aceptó" && c.objecion).forEach((c) => {
    let nombre = c.objecion;
    if (nombre === "Otra") { otras++; const sugerida = clasificarOtra(c.nota); if (sugerida) { nombre = sugerida; clasificadas++; } }
    objeciones[nombre] = (objeciones[nombre] || 0) + 1;
  });

  const agrupar = (keyFn) => {
    const m = new Map();
    lista.forEach((g) => {
      const o = offerById.get(g.offerId) || {};
      const k = keyFn(g, o);
      const x = m.get(k) || { clave: k, llamados: 0, llamadas: 0, contactados: 0, aceptados: 0, indecisos: 0, noAcepto: 0, valor: 0 };
      x.llamados++; x.llamadas += g.llamadas; if (g.contactado) x.contactados++;
      if (g.decision === "Aceptó") { x.aceptados++; x.valor += valorACobrar(o); }
      if (g.decision === "Indeciso") x.indecisos++;
      if (g.decision === "No aceptó") x.noAcepto++;
      m.set(k, x);
    });
    return [...m.values()].map((x) => ({ ...x, contactabilidad: pct(x.contactados, x.llamados), aceptacion: pct(x.aceptados, x.contactados), conversion: pct(x.aceptados, x.llamados) }));
  };
  const porDia = {};
  calls.forEach((c) => { const d = String(c.called_at).slice(0, 10); const x = (porDia[d] = porDia[d] || { dia: d, llamadas: 0, contactos: 0 }); x.llamadas++; if (c.resultado === "Contactado") x.contactos++; });

  return {
    llamados, llamadas: calls.length, contactados, aceptados, indecisos, noAcepto, valorAceptado,
    contactabilidad: pct(contactados, llamados), aceptacion: pct(aceptados, contactados), conversion: pct(aceptados, llamados),
    intentosPromedio: llamados ? calls.length / llamados : 0,
    tiempoPromedioMin: tiempos.length ? tiempos.reduce((a, b) => a + b, 0) / tiempos.length : null,
    pctPrimeraHora: tiempos.length ? (tiempos.filter((m) => m <= 60).length / tiempos.length) * 100 : null,
    objeciones: Object.entries(objeciones).sort((a, b) => b[1] - a[1]), objecionesOtras: otras, objecionesClasificadas: clasificadas,
    porGestor: agrupar((g) => [...g.gestores].map((id) => usuarios[id] || "—").join(" / ")).sort((a, b) => b.llamados - a.llamados),
    porDepartamento: agrupar((g, o) => o.departamento || "Sin departamento").sort((a, b) => b.llamados - a.llamados),
    porDia: Object.values(porDia).sort((a, b) => a.dia.localeCompare(b.dia)),
  };
}
