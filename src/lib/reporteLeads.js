// Informe de Comercial → Leads y cotizaciones (Reportes → Clientes y comercial). Todo se cuenta por la fecha de la conversación.
import * as G from "./leads";
import { loadOffersByServicio } from "./tv/tvData";

export async function cargarLeadsReporte() {
  const lista = await G.listar();
  // Igual que en Leads y cotizaciones: lo cobrado de la instalación en Instalación de TV se suma al cobro del lead.
  const servicios = lista.map((l) => G.itemTv(l.productos)?.tv.servicio).filter(Boolean);
  const ofertas = servicios.length ? await loadOffersByServicio(servicios).catch(() => []) : [];
  const cobradoDe = new Map(ofertas.map((o) => [String(o.servicio), Number(o.valor_cobrado) || 0]));
  return lista.map((l) => ({ ...l, cobrado_tv: cobradoDe.get(String(G.itemTv(l.productos)?.tv.servicio)) || 0 }));
}

// En qué va cada conversación de venta. Las vacantes y las consultas de Jamar no son venta: no entran aquí.
export const GRUPOS = [
  { key: "efectivas", nombre: "Efectivas", color: "#008a17" },
  { key: "seguimiento", nombre: "En seguimiento", color: "#257de0" },
  { key: "abandonos", nombre: "Abandonadas", color: "#f2a600" },
  { key: "noEfectivas", nombre: "No efectivas", color: "#6a4ce2" },
  { key: "noAtendibles", nombre: "Sin cobertura o no prestamos", color: "#ee7fac" },
];
export const grupoDe = (l) => {
  const e = G.estadoDe(l);
  if (e === G.VACANTE || e === G.CONSULTA) return null;
  if (e === G.ABANDONO) return "abandonos";
  return { Efectiva: "efectivas", "En seguimiento": "seguimiento", "No efectiva": "noEfectivas" }[e] || "noAtendibles";
};

// «¿Por qué escribe?»
export const porQueEscribe = (l) => {
  const e = G.estadoDe(l);
  if (e === G.VACANTE) return "Pregunta por vacantes";
  if (e === G.CONSULTA) return "Consulta su servicio (Jamar)";
  if (l.motivo === G.MOTIVO_FABRICACION) return "Pide fabricación";
  if (l.motivo === G.MOTIVO_SIN_DEPARTAMENTO) return "Departamento sin cobertura";
  if (G.servicioPedido(l.motivo) !== null) return G.MOTIVO_OTRO_SERVICIO;
  return "Quiere un servicio";
};

export const filtrar = (leads, { desde, hasta, canal, departamento }) => (leads || []).filter((l) => !l.anulado
  && (!desde || l.fecha >= desde) && (!hasta || l.fecha <= hasta) && (!canal || l.canal === canal) && (!departamento || l.departamento === departamento));

export function medir(lista) {
  const r = G.resumen(lista);
  return { ...r, gestiones: lista.length, comerciales: r.total, noAtendibles: r.sinCobertura + r.noPrestamos };
}

const p2 = (n) => String(n).padStart(2, "0");
const fecha = (iso) => new Date(`${iso}T12:00:00`);
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
// Día, semana (su lunes) o mes al que pertenece una fecha.
export const claveDe = (f, por) => {
  if (por === "mes") return f.slice(0, 7);
  if (por !== "semana") return f;
  const d = fecha(f); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d);
};

// Un renglón por cada día, semana o mes del rango (también los que no tuvieron nada).
export function porPeriodo(lista, { desde, hasta, por }) {
  const grupos = new Map();
  for (const d = fecha(desde); iso(d) <= hasta; d.setDate(d.getDate() + 1)) grupos.set(claveDe(iso(d), por), []);
  lista.forEach((l) => { const g = grupos.get(claveDe(l.fecha, por)); if (g) g.push(l); });
  return [...grupos.entries()].map(([clave, ls]) => ({ clave, ...medir(ls) }));
}

export function porMotivo(lista) {
  const m = new Map();
  lista.forEach((l) => { const k = porQueEscribe(l); m.set(k, (m.get(k) || 0) + 1); });
  return [...m.entries()].map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

// Por una característica (canal, ciudad, departamento, quién atendió): cuántas hay de cada resultado y cuánto dinero.
export function porCampo(lista, nombreDe) {
  const m = new Map();
  lista.forEach((l) => { const k = nombreDe(l) || "Sin dato"; (m.get(k) || m.set(k, []).get(k)).push(l); });
  return [...m.entries()].map(([nombre, ls]) => ({ nombre, ...medir(ls) })).sort((a, b) => b.gestiones - a.gestiones || a.nombre.localeCompare(b.nombre, "es"));
}
export const atendio = (l) => ((l.gestiones || [])[0] || {}).usuario || "";

// Movimientos anotados en las conversaciones (cada vez que se guarda un cambio, una nota o un recordatorio), por quien los hizo y por la fecha en que se hicieron.
export function movimientos(leads, { desde, hasta }) {
  const m = new Map();
  (leads || []).filter((l) => !l.anulado).forEach((l) => (l.gestiones || []).forEach((g) => {
    const f = g.fecha ? iso(new Date(g.fecha)) : "";
    if (!f || (desde && f < desde) || (hasta && f > hasta)) return;
    const k = g.usuario || "Sin usuario";
    m.set(k, (m.get(k) || 0) + 1);
  }));
  return m;
}

// ------------------------------- Detalle de una tarjeta -------------------------------
// Cada fila es una conversación; suman lo mismo que la tarjeta porque salen de la misma lista.
const filaDe = (l) => ({
  id: l.id, fecha: l.fecha, numero: G.numeroDe(l), cliente: l.nombre || "", ciudad: l.ciudad || "", departamento: l.departamento || "", canal: l.canal || "",
  estado: G.estadoDe(l), motivo: l.motivo || "", productos: G.resumenProductos(l.productos), valor: Number(l.valor_cotizado) || 0, atendio: atendio(l),
});
const recientes = (a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.numero.localeCompare(a.numero);
function sumar(filas, claveDeFila) {
  const m = new Map();
  filas.forEach((x) => { const nombre = claveDeFila(x) || "Sin dato"; const g = m.get(nombre) || { nombre, total: 0, valor: 0 }; g.total++; g.valor += x.valor; m.set(nombre, g); });
  return [...m.values()].sort((a, b) => b.valor - a.valor || b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

// Lo cotizado: en qué quedó cada cotización.
export function detalleCotizado(lista) {
  const filas = G.comerciales(lista).map(filaDe).filter((x) => x.valor > 0).sort(recientes);
  return { filas, total: filas.reduce((s, x) => s + x.valor, 0), porEstado: sumar(filas, (x) => x.estado) };
}

// Sin cobertura o piden algo que no prestamos: por qué y desde dónde.
export function detalleNoAtendibles(lista) {
  const filas = G.comerciales(lista).filter((l) => ["Sin cobertura", "No prestamos el servicio"].includes(l.resultado)).map(filaDe).sort(recientes);
  return { filas, porMotivo: sumar(filas, (x) => (x.motivo ? `${x.estado}: ${x.motivo}` : x.estado)), porCiudad: sumar(filas, (x) => [x.ciudad, x.departamento].filter(Boolean).join(", ")) };
}

// Indicadores del comparativo: [clave, nombre, tipo, ¿que suba es malo?]
export const INDICADORES = [
  ["gestiones", "Gestiones (conversaciones)", "n"], ["efectivas", "Efectivas", "n"], ["seguimiento", "En seguimiento", "n"], ["abandonos", "Abandonadas", "n", true],
  ["noEfectivas", "No efectivas", "n", true], ["sinCobertura", "Sin cobertura", "n", true], ["noPrestamos", "Piden algo que no prestamos", "n", true],
  ["vacantes", "Preguntan por vacantes", "n"], ["consultas", "Consultas de Jamar", "n"], ["efectividad", "Efectividad", "%"],
  ["valorCotizado", "Valor cotizado", "$"], ["valorEfectivo", "Valor efectivo", "$"], ["cobrado", "Valor cobrado", "$"], ["porCobrar", "Por cobrar", "$", true],
];
