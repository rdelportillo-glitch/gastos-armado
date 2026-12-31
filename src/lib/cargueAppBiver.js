// Cargue a la APP de Biver: arma el archivo de servicios de un día con el formato que recibe la aplicación (template_servicios):
// las 21 columnas de la plantilla y al final LINEA y SUBLINEA del producto y la EMPRESA del servicio, separadas por punto y coma, una fila por producto, en la codificación de Excel en Windows (la Ñ y las tildes salen bien).
import { numerosDeTelefono } from "./whatsapp";
import { supabase } from "./supabaseClient";
import { instalacionesPorServicio, productoTv, minutosTv } from "./tv/tvFilas";
import { CODIGO_INSTTV } from "./tv/tvText";

export const COLUMNAS_APP = ["FECHA SERVICIO", "SERVICIO", "NOMBRE CLIENTE", "DIRECCION", "TELEFONO CLIENTE", "COMENTARIO DIRECCION", "DEPARTAMENTO", "CIUDAD", "BARRIO", "NOMBRE PRODUCTO", "CODIGO PRODUCTO",
  "TIEMPO ARMADO (MINS)", "WHATSAPP CLIENTE", "TECNICO SUGERIDO", "IMAGEN PRODUCTO", "APELLIDO CLIENTE", "DESCRIPCION PRODUCTO", "CEDULA CLIENTE", "LONGITUD", "LATITUD", "PAIS", "LINEA", "SUBLINEA", "EMPRESA"];
export const WHATSAPP_APP = "3013095978"; // va igual en todas las filas

// 2026-12-01 → 1/12/2026
export const fechaApp = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${Number(m[3])}/${m[2]}/${m[1]}` : ""; };
// El punto y coma, las comillas y los saltos de línea romperían el archivo.
const limpio = (v) => String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/;/g, ",").replace(/"/g, "'").trim();

const telefonos = (texto) => numerosDeTelefono(texto).join("-") || String(texto || "").trim();
// Cédula o NIT del cliente (columna CLIENTE de la base de Jamar, o el documento que se escribe en un particular), sin puntos ni espacios.
const documentoDe = (s) => String((s.asig && s.asig.clienteId) || "").trim().replace(/\.0$/, "").replace(/[.,\s]/g, "");
const unidadesDe = (s) => Math.max(1, Math.round(Number(s.quantity) || 1));
const minutosDe = (s) => { const t = Number(s.tiempoMin) || 0; if (t > 0) return Math.round(t / unidadesDe(s)); const a = Number(s.asig && s.asig.tiempo) || 0; return a > 0 ? Math.round(a) : ""; };

// Servicios de la fecha que van a la APP: asignados (en gestión o realizados, ni cancelados ni anulados) a técnicos marcados "Usa la APP Biver" y con su ID.
// pasa(departamento) filtra por departamento / coordinador. Devuelve { items, fuera: { sinApp, sinId, sinTecnico, cancelados } }.
export function serviciosParaApp({ services, technicians, fecha, pasa = () => true }) {
  const tecnico = new Map((technicians || []).map((t) => [t.id, t]));
  const items = [];
  const sinApp = new Map(), sinId = new Map();
  let sinTecnico = 0, cancelados = 0;
  const contar = (m, nombre) => m.set(nombre, (m.get(nombre) || 0) + 1);
  // Si un producto no trae el documento, se toma el de otro registro del mismo servicio.
  const documentos = new Map((services || []).filter((s) => s.servicioExterno && documentoDe(s)).map((s) => [String(s.servicioExterno), documentoDe(s)]));
  (services || []).forEach((s) => {
    if (!s.servicioExterno || s.date !== fecha) return;
    const a = s.asig || {};
    if (a.anulada) return;
    const depto = a.depto || s.departamentoExterno || "";
    if (!pasa(depto)) return;
    if (a.cancelada) { cancelados++; return; }
    const t = s.technicianId ? tecnico.get(s.technicianId) : null;
    if (!t || (s.estadoGestion || "Realizado") === "Pendiente") { sinTecnico++; return; }
    if (!t.usaAppBiver) { contar(sinApp, t.name); return; }
    if (!String(t.appBiverId || "").trim()) { contar(sinId, t.name); return; }
    items.push({
      s, tecnico: t, depto,
      ciudad: a.ciudad || s.ciudadExterna || "", barrio: a.barrio || "", cliente: s.clienteNombre || a.cliente || "", direccion: s.direccion || a.direccion || "",
      cedula: documentoDe(s) || documentos.get(String(s.servicioExterno)) || "",
      telefono: telefonos(a.telefono), senas: a.senas || "", producto: s.productoExternoNombre || a.producto || "", codigo: s.productoExternoCodigo || a.codigo || "", minutos: minutosDe(s),
      linea: a.linea || "", sublinea: a.sublinea || "",
      empresa: a.empresa || "JAMAR", // la misma que muestra la columna Empresa de Carga
    });
  });
  // Por técnico (orden de rutas y nombre) y, dentro de cada uno, en el orden de su ruta.
  const orden = (t) => (t.assignOrder === null || t.assignOrder === undefined || t.assignOrder === "" ? 9999 : Number(t.assignOrder));
  items.sort((x, y) => orden(x.tecnico) - orden(y.tecnico) || x.tecnico.name.localeCompare(y.tecnico.name, "es") || (x.s.rutaOrden ?? 9999) - (y.s.rutaOrden ?? 9999) || String(x.s.servicioExterno).localeCompare(String(y.s.servicioExterno)));
  const lista = (m) => [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "es")).map(([nombre, n]) => ({ nombre, n }));
  return { items, fuera: { sinApp: lista(sinApp), sinId: lista(sinId), sinTecnico, cancelados } };
}

// Debajo de cada servicio con instalación de TV, una fila aparte para el mismo técnico (empresa PARTICULAR, código INSTTV). El número INSTTV
// se asigna cuando la instalación queda Realizada; antes sale con el número del servicio de Jamar.
export function conInstalacionesTv(items, ofertas) {
  const oferta = new Map((ofertas || []).map((o) => [String(o.servicio), o]));
  const itemDe = new Map(items.map((x) => [x.s, x]));
  const instalaciones = instalacionesPorServicio(items.map((x) => x.s), (servicio) => oferta.get(servicio));
  return items.flatMap((x) => {
    const tv = instalaciones.get(String(x.s.servicioExterno));
    if (!tv || itemDe.get(tv.s) !== x) return [x];
    return [x, { ...x, tvId: tv.o.id, servicio: tv.o.numero_insttv || x.s.servicioExterno, producto: productoTv(tv.o), codigo: CODIGO_INSTTV, minutos: minutosTv(tv.o), linea: "", sublinea: "", empresa: "PARTICULAR" }];
  });
}

// Línea y sublínea del maestro de productos, por código (solo productos activos que tengan línea).
export async function lineasDelMaestro(codigos) {
  const lista = [...new Set((codigos || []).map((c) => String(c || "").trim()).filter(Boolean))];
  const m = new Map();
  for (let i = 0; i < lista.length; i += 200) {
    const { data, error } = await supabase.from("assembly_products").select("code,line,subline,active").in("code", lista.slice(i, i + 200));
    if (error) throw new Error(error.message);
    (data || []).filter((p) => p.active !== false && p.line).forEach((p) => m.set(String(p.code).trim(), { linea: p.line, sublinea: p.subline || "" }));
  }
  return m;
}
// Manda el maestro (igual que en Asignación); si el producto no está allí, quedan las de la base cargada.
export const conLinea = (items, maestro) => items.map((x) => ({ ...x, ...(maestro.get(String(x.codigo).trim()) || {}) }));

// Una fila por producto (un registro que agrupa varias unidades sale una vez por unidad).
export function filasApp(items, fecha) {
  return items.flatMap((x) => {
    const fila = [fechaApp(fecha), x.servicio || x.s.servicioExterno, x.cliente, x.direccion, x.telefono, x.senas, x.depto, x.ciudad, x.barrio, x.producto, x.codigo, x.minutos, WHATSAPP_APP, String(x.tecnico.appBiverId).trim(), "", "", "", x.cedula, "", "", "", x.linea, x.sublinea, x.empresa].map(limpio);
    return Array.from({ length: x.tvId ? 1 : unidadesDe(x.s) }, () => fila);
  });
}

export const textoCsv = (filas) => [COLUMNAS_APP, ...filas].map((f) => f.join(";")).join("\r\n") + "\r\n";

// Texto → bytes Windows-1252 (como guarda Excel un CSV en Windows).
const ESPECIALES = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };
export function bytesWindows1252(texto) {
  const out = [];
  for (const c of String(texto).normalize("NFC")) {
    const n = c.codePointAt(0);
    if (n < 0x80 || (n >= 0xa0 && n <= 0xff)) out.push(n);
    else if (ESPECIALES[c] !== undefined) out.push(ESPECIALES[c]);
    else { const base = c.normalize("NFD").replace(/[̀-ͯ]/g, ""); out.push(base.length === 1 && base.charCodeAt(0) < 0x80 ? base.charCodeAt(0) : 0x3f); }
  }
  return new Uint8Array(out);
}
