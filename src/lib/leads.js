// Comercial → Leads y cotizaciones: clientes particulares que escriben por WhatsApp o redes (tabla comercial_leads, sql/114).
import { supabase } from "./supabaseClient";
import { fetchAll } from "./maestrosApi";
import { codigoManual } from "./armados/armadosData";
import { plano, sinValor, esUnico } from "./tarifas";
import { esProductoTv } from "./tv/tvText";
import { usuarioWsp } from "./whatsapp";

// ------------------------------- Instalación de TV dentro de la cotización -------------------------------
// Se guarda como un renglón más de productos, con `tv`: { quiere: "si" | "no", tvs, estrato, servicio (cuando ya se programó) }.
export const TV_LINEA = "INSTALACIÓN DE TV";
export const itemTv = (productos) => (productos || []).find((p) => p.tv) || null;
export const muebles = (productos) => (productos || []).filter((p) => !p.tv && !p.insumo && !p.domicilio);
// Insumos que se venden con la cotización, { insumo: true, productId, nombre, cantidad, valor }, y el cobro del domicilio, { domicilio: true, cantidad: 1, valor }.
export const insumosDe = (productos) => (productos || []).filter((p) => p.insumo);
export const domicilioDe = (productos) => Number((productos || []).find((p) => p.domicilio)?.valor) || 0;
export const valorInsumos = (productos) => valorDeProductos((productos || []).filter((p) => p.insumo || p.domicilio));
export const paraOrden = (productos) => muebles(productos).length > 0 || insumosDe(productos).length > 0; // ¿hay algo que programar en una orden?
// Como se guardan en la orden y en sus servicios (sql/118).
export function insumosDeOrden(lead) {
  const items = insumosDe(lead.productos).map((p) => ({ product_id: p.productId, nombre: p.nombre, cantidad: Number(p.cantidad) || 1, precio: Number(p.valor) || 0 }));
  return items.length ? { items, domicilio: domicilioDe(lead.productos) } : null;
}
const MINUTOS_ENTREGA = 15; // una orden solo de insumos: tiempo de la entrega
export const cotizados = (productos) => (productos || []).filter((p) => !p.tv || p.tv.quiere === "si"); // sin los «no quiere instalación»
export const tvPendiente = (l) => { const t = itemTv(l.productos); return !!t && t.tv.quiere === "si" && !t.tv.servicio; };
// ¿Pide un panel de TV, centro de entretenimiento o mesa flotante? Entonces hay que preguntar por la instalación.
export const llevaTv = (productos, sublineas) => muebles(productos).some((p) => p.linea && esProductoTv({ sublinea: p.sublinea, producto: p.detalle }, sublineas));

export const CANALES = ["WhatsApp", "Instagram", "Facebook", "TikTok", "Google", "Referido", "Llamada", "Otro"];
export const RESULTADOS = ["En seguimiento", "Efectiva", "No efectiva", "Sin cobertura", "No prestamos el servicio"];
// «Abandono» (dejó de responder) se guarda como No efectiva con ese motivo: se ve y se filtra como un resultado aparte.
export const MOTIVO_ABANDONO = "Abandonó la conversación";
export const ABANDONO = "Abandono";
// «Vacante» (pregunta por trabajo) se guarda como No prestamos el servicio con ese motivo. No es un cliente: no entra en las cifras de ventas.
export const MOTIVO_VACANTE = "Pregunta por vacantes";
export const VACANTE = "Vacante";
// «Consulta Jamar»: ya es cliente de Jamar y pregunta por la ruta o la hora de su servicio. Tampoco es una venta.
export const MOTIVO_CONSULTA = "Consulta de servicio Jamar";
export const CONSULTA = "Consulta Jamar";
// Piden fabricar un mueble: no lo hacemos. Se guarda como «No prestamos el servicio» con este motivo (cuenta entre los que piden algo que no prestamos).
export const MOTIVO_FABRICACION = "Pide fabricación";
// Escriben desde un departamento donde no prestamos el servicio: se responde de una vez, sin cotizar. Se guarda como «Sin cobertura» con este motivo.
export const MOTIVO_SIN_DEPARTAMENTO = "No prestamos el servicio en el departamento";
// Piden un trabajo que no tenemos (revisión de gas, fugas...). Se guarda como «No prestamos el servicio» con el motivo «Servicio que no ofrecemos: <lo que pide>».
export const MOTIVO_OTRO_SERVICIO = "Servicio que no ofrecemos";
export const SERVICIOS_QUE_NO_HACEMOS = ["Revisión de instalaciones de gas", "Fugas de gas"]; // sugerencias: se puede escribir cualquier otro
// null si el motivo no es ese; "" si todavía no se ha escrito el servicio.
export const servicioPedido = (motivo) => (String(motivo || "").startsWith(MOTIVO_OTRO_SERVICIO) ? String(motivo).slice(MOTIVO_OTRO_SERVICIO.length).replace(/^: ?/, "") : null);
export const ESTADOS = [...RESULTADOS.slice(0, 3), ABANDONO, ...RESULTADOS.slice(3), VACANTE, CONSULTA];
export const estadoDe = (l) => {
  if (l.resultado === "No efectiva" && l.motivo === MOTIVO_ABANDONO) return ABANDONO;
  if (l.resultado !== "No prestamos el servicio") return l.resultado;
  return l.motivo === MOTIVO_VACANTE ? VACANTE : l.motivo === MOTIVO_CONSULTA ? CONSULTA : l.resultado;
};
export const comerciales = (leads) => leads.filter((l) => ![VACANTE, CONSULTA].includes(estadoDe(l)));
export const COLOR_RESULTADO = { Abandono: "gray", Vacante: "blue", "Consulta Jamar": "blue", "En seguimiento": "amber", Efectiva: "green", "No efectiva": "red", "Sin cobertura": "gray", "No prestamos el servicio": "gray" };
export const COLOR_COBRO = { Pendiente: "red", Abono: "amber", Pagado: "green", "Sin valor": "gray" };
export const OTRA_LINEA = "OTRO"; // lo que piden y no está en las líneas
export const AVISO_SQL = "Falta correr en Supabase el SQL 114 (Leads y cotizaciones).";

export const numeroDe = (l) => `LD-${String(l.numero || 0).padStart(5, "0")}`;
export const soloDigitos = (s) => String(s || "").replace(/\D/g, "");
export const cop = (n) => `$${Math.round(Number(n) || 0).toLocaleString("es-CO")}`;
// Fecha con la que arranca la programación: no se presta el servicio el mismo día (se puede cambiar).
export const mananaLocal = () => { const d = new Date(); d.setDate(d.getDate() + 1); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const hoyLocal = () => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
// «Único» no dice nada al cliente: solo se nombra el tamaño cuando distingue.
export const nombreDe = (p) => (p.insumo ? p.nombre : p.domicilio ? "Domicilio" : p.tv ? `Instalación de TV ${p.detalle || ""}`.trim() : [...(p.linea === OTRA_LINEA ? [p.detalle] : [p.sublinea || p.linea, esUnico(p.tamano) ? "" : p.tamano]), p.causal ? `(${p.causal})` : ""].filter(Boolean).join(" "));
export const resumenProductos = (productos) => cotizados(productos).map((p) => `${(Number(p.cantidad) || 1) > 1 ? `${p.cantidad}x ` : ""}${nombreDe(p)}`).join(" · ");

// ------------------------------- Control de cobro -------------------------------
export const pagosVigentes = (l) => (l.pagos || []).filter((p) => !p.anulado);
export const valorCobrar = (l) => (sinValor(l.valor_cobrar) ? Number(l.valor_cotizado) || 0 : Number(l.valor_cobrar));
// cobrado_tv: lo ya registrado en Instalación de TV → Ejecución y cobro (se consulta, no se guarda en el lead).
export const cobrado = (l) => pagosVigentes(l).reduce((s, p) => s + (Number(p.valor) || 0), Number(l.cobrado_tv) || 0);
export const saldo = (l) => Math.max(0, valorCobrar(l) - cobrado(l));
export const enManosTecnico = (l) => pagosVigentes(l).filter((p) => p.recibio === "Técnico" && !p.entregado).reduce((s, p) => s + (Number(p.valor) || 0), 0);
// Se cobra lo que resultó efectivo (o ya tiene orden o pagos). "" = todavía no hay nada que cobrar.
export const seCobra = (l) => !l.anulado && (l.resultado === "Efectiva" || !!l.orden_no || pagosVigentes(l).length > 0);
export function estadoCobro(l) {
  if (!seCobra(l)) return "";
  const v = valorCobrar(l), p = cobrado(l);
  if (p <= 0) return v > 0 ? "Pendiente" : "Sin valor";
  return p < v ? "Abono" : "Pagado";
}
// Descuento ofrecido sobre el armado: el renglón guarda el valor completo y `desc` (porcentaje); lo que se cobra es el neto.
export const DESCUENTOS = [10, 20];
export const valorNeto = (p) => (sinValor(p.valor) ? null : p.desc ? Math.round((Number(p.valor) * (100 - Number(p.desc))) / 100) : Number(p.valor));
export const descuentoDe = (productos) => Number(muebles(productos).find((p) => p.desc)?.desc) || 0;
export const ahorroDe = (productos) => (productos || []).reduce((s, p) => s + (p.desc && !sinValor(p.valor) ? (Number(p.valor) - valorNeto(p)) * (Number(p.cantidad) || 1) : 0), 0);
export const valorDeProductos = (productos) => (productos || []).reduce((s, p) => s + (valorNeto(p) || 0) * (Number(p.cantidad) || 1), 0);

export const listar = () => fetchAll("comercial_leads", "*", "created_at");
export async function leer(id) {
  const { data, error } = await supabase.from("comercial_leads").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return data;
}
export async function crear(fila) {
  const { data, error } = await supabase.from("comercial_leads").insert(fila).select().single();
  if (error) throw new Error(error.message);
  return data;
}
export async function actualizar(id, cambios) {
  const { data, error } = await supabase.from("comercial_leads").update(cambios).eq("id", id).select().single();
  if (error) throw new Error(error.message);
  return data;
}

// Cómo se reconoce a un cliente: por su usuario de WhatsApp o por los últimos 10 dígitos del teléfono. "" si todavía no alcanza.
const llaveContacto = (v) => {
  const u = usuarioWsp(v);
  if (u) return `@${u.toLowerCase()}`;
  const d = soloDigitos(v).slice(-10);
  return d.length < 7 || String(v).includes("@") ? "" : d;
};
// Otros registros del mismo teléfono o usuario.
export function mismoTelefono(leads, telefono, idActual) {
  const t = llaveContacto(telefono);
  return !t ? [] : leads.filter((l) => l.id !== idActual && !l.anulado && llaveContacto(l.telefono) === t);
}

// ------------------------------- Indicadores -------------------------------
export function resumen(leads) {
  const vigentes = leads.filter((x) => !x.anulado);
  const l = comerciales(vigentes);
  const cuantos = (r) => l.filter((x) => x.resultado === r).length;
  const efectivas = cuantos("Efectiva"), sinCobertura = cuantos("Sin cobertura"), seguimiento = cuantos("En seguimiento"), abandonos = l.filter((x) => estadoDe(x) === ABANDONO).length, noEfectivas = cuantos("No efectiva") - abandonos, noPrestamos = cuantos("No prestamos el servicio");
  // La efectividad se mide sobre lo que se podía vender: sin los que no tienen cobertura ni piden algo que no hacemos.
  const vendibles = l.length - sinCobertura - noPrestamos;
  return {
    total: l.length, vacantes: vigentes.filter((x) => estadoDe(x) === VACANTE).length, consultas: vigentes.filter((x) => estadoDe(x) === CONSULTA).length, abandonos, efectivas, sinCobertura, seguimiento, noEfectivas, noPrestamos,
    efectividad: vendibles > 0 ? efectivas / vendibles : null,
    valorCotizado: l.reduce((s, x) => s + (Number(x.valor_cotizado) || 0), 0),
    valorEfectivo: l.filter((x) => x.resultado === "Efectiva").reduce((s, x) => s + valorCobrar(x), 0),
    porCobrar: l.filter(seCobra).reduce((s, x) => s + saldo(x), 0),
    cobrado: l.reduce((s, x) => s + cobrado(x), 0),
    enManosTecnico: l.reduce((s, x) => s + enManosTecnico(x), 0),
  };
}

// Tabla por una característica del registro (canal, ciudad, resultado...).
export function agrupar(leads, nombreDe) {
  const m = new Map();
  leads.filter((x) => !x.anulado).forEach((x) => {
    const nombre = nombreDe(x) || "Sin dato";
    const g = m.get(plano(nombre)) || { nombre, total: 0, efectivas: 0, sinCobertura: 0, valor: 0 };
    g.total++; if (x.resultado === "Efectiva") { g.efectivas++; g.valor += Number(x.valor_cotizado) || 0; } if (x.resultado === "Sin cobertura") g.sinCobertura++;
    m.set(plano(nombre), g);
  });
  return [...m.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

// Qué productos piden: por línea y sublínea (unidades pedidas, contactos que las piden y cuántas terminaron en venta).
export function porProducto(leads) {
  const m = new Map();
  leads.filter((x) => !x.anulado).forEach((x) => {
    const vistos = new Set();
    cotizados(x.productos).filter((p) => !p.domicilio).forEach((p) => {
      const linea = p.insumo ? "INSUMOS" : p.linea;
      const sublinea = p.insumo ? p.nombre : p.linea === OTRA_LINEA ? p.detalle || "" : p.sublinea || "";
      const k = `${plano(linea)}|${plano(sublinea)}`;
      const g = m.get(k) || { linea: linea || "Sin línea", sublinea: sublinea || "-", unidades: 0, contactos: 0, efectivas: 0, valor: 0 };
      const n = Number(p.cantidad) || 1;
      g.unidades += n;
      if (!vistos.has(k)) { vistos.add(k); g.contactos++; if (x.resultado === "Efectiva") g.efectivas++; }
      if (x.resultado === "Efectiva" && !sinValor(p.valor)) g.valor += valorNeto(p) * n;
      m.set(k, g);
    });
  });
  return [...m.values()].sort((a, b) => b.unidades - a.unidades || a.linea.localeCompare(b.linea, "es"));
}

// Qué objetan y en qué terminan esas conversaciones.
export function porObjecion(leads) {
  const m = new Map();
  leads.filter((x) => !x.anulado).forEach((x) => {
    new Set([...(x.objeciones || []), ...(x.resultado === "No efectiva" && x.motivo && x.motivo !== MOTIVO_ABANDONO ? [x.motivo] : [])]).forEach((o) => {
      const g = m.get(plano(o)) || { objecion: o, veces: 0, efectivas: 0, noEfectivas: 0 };
      g.veces++; if (x.resultado === "Efectiva") g.efectivas++; if (x.resultado === "No efectiva") g.noEfectivas++;
      m.set(plano(o), g);
    });
  });
  return [...m.values()].sort((a, b) => b.veces - a.veces || a.objecion.localeCompare(b.objecion, "es"));
}

// ------------------------------- Programar desde el lead -------------------------------
// Tiempo sugerido: la mediana de los productos del maestro con esa línea y sublínea.
export function minutosSugeridos(masters, linea, sublinea) {
  const M = masters && masters.M;
  if (!M) return 0;
  const t = Object.entries(M.productoLinea || {}).filter(([, v]) => plano(v[0]) === plano(linea) && plano(v[1]) === plano(sublinea))
    .map(([code]) => Number((M.producto[code] || [])[0]) || 0).filter((x) => x > 0).sort((a, b) => a - b);
  return t.length ? Math.round(t[Math.floor(t.length / 2)]) : 0;
}

// Visita de diagnóstico (inspección sin costo antes de instalar): va como servicio particular, sin tarifa (`entrega`).
export const TIPO_DIAGNOSTICO = "Visita de diagnóstico";
const MINUTOS_DIAGNOSTICO = 30;
export const productoDiagnostico = () => ({ code: codigoManual("VISITA DE DIAGNÓSTICO"), name: "VISITA DE DIAGNÓSTICO", manual: true, entrega: true, diagnostico: true, quantity: 1, persons: 1, minutes: MINUTOS_DIAGNOSTICO, line: "", subline: "" });

// Los productos cotizados pasan a la orden con su tarifa. No son códigos del maestro: entran como productos escritos a mano.
export function productosParaOrden(lead, masters) {
  const usados = new Set();
  const lista = muebles(lead.productos).filter((p) => p.linea || p.detalle);
  if (!lista.length && insumosDe(lead.productos).length) {
    return [{ code: codigoManual("ENTREGA DE INSUMOS"), name: "ENTREGA DE INSUMOS", manual: true, entrega: true, quantity: 1, persons: 1, minutes: MINUTOS_ENTREGA, line: "", subline: "" }];
  }
  return lista.map((p) => {
    const otra = p.linea === OTRA_LINEA;
    // En «OTRO» el detalle es el producto; en los demás es un dato adicional (color, referencia).
    const base = nombreDe(p);
    const nombre = [base, otra ? "" : p.detalle].filter(Boolean).join(" - ").trim().toUpperCase();
    let code = codigoManual(nombre);
    for (let i = 2; usados.has(code); i++) code = `${codigoManual(nombre)}-${i}`;
    usados.add(code);
    const valor = valorNeto(p); // con descuento, a la orden pasa lo que se cobra
    return {
      code, name: nombre, manual: true, quantity: Number(p.cantidad) || 1, persons: 1,
      minutes: otra ? 0 : minutosSugeridos(masters, p.linea, p.sublinea),
      line: otra ? "" : p.linea || "", subline: otra ? "" : p.sublinea || "",
      // Sin tamaño ni valor, el formulario lo vuelve a pedir.
      tarifa: { linea: p.linea || "", sublinea: otra ? nombre : p.sublinea || "", ...(p.tamano || otra || valor !== null ? { tamano: p.tamano || "" } : {}), valor, ...(p.manual && valor !== null ? { manual: true } : {}) },
    };
  });
}

// Departamento, ciudad y barrio del lead llevados a como están escritos en el maestro de zonas (vacío si no está: no hay cobertura configurada).
export function ubicacionEnMaestro(geo, lead) {
  const dep = geo.deptos.find((d) => plano(d.name) === plano(lead.departamento));
  if (!dep) return { department: "", city: "", neighborhood: "" };
  const ciudades = geo.ciudades(dep.region), c = plano(lead.ciudad);
  const ciudad = ciudades.find((x) => plano(x) === c) || (c && ciudades.find((x) => plano(x).startsWith(c) || c.startsWith(plano(x)))) || "";
  const barrio = ciudad ? geo.barrios(dep.region, ciudad).find((x) => plano(x) === plano(lead.barrio)) || "" : "";
  return { department: dep.name, city: ciudad, neighborhood: barrio };
}
