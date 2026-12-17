// Objetivo diario de llamadas. Sin acceso a la base: recibe las filas ya leídas.
// Cada día tiene su propio lote de clientes por gestionar, según el proceso:
//  - Gestión de TV: los clientes con servicio de TV del día hábil siguiente (se llama la víspera). Se conoce cuando está cargada la base de asignación de ese día.
//  - Auditorías de resultados (cliente cancela y demás causales): los cierres de Extreme de ese mismo día. Crece a medida que se cargan los resultados.
//  - Auditoría a gestión de TV: día vencido, las instalaciones no realizadas del día anterior.
// Cada cliente del lote se clasifica por cuándo se le hizo la primera gestión: ese día, al día hábil siguiente, después o nunca.
// Se cuentan clientes, no llamadas. El domingo no cuenta como día hábil.
import { esProductoTv } from "../tv/tvData";
import { sinMontajeTv } from "../tv/tvText";
import { agruparCancelados, causalesAuditables, llaveDe, CAUSAL_CANCELA, CAUSAL_NO_ARMADO, CAUSAL_ARMADO_NOVEDAD } from "../auditoriaCancelacion";
import { soloBiver } from "../cierreExtreme";
import { diasEntre, sumarDias } from "../tablero/tableroVentas";
import { momento } from "./reporteGestiones";

export const INICIO = "2026-12-07";
// Desde cuántos servicios con esa fecha en la base de Jamar se da por cargada la base del día (unos pocos sueltos no son la base).
export const MIN_BASE = 10;

export const GRUPOS = [
  { key: "tv", nombre: "Gestión de TV", corto: "Gestión TV", procesos: ["tv"] },
  { key: "resultados", nombre: "Auditorías de resultados del día", corto: "Aud. resultados", procesos: ["cancela", "noArmado", "armadoNovedad", "otras"] },
  { key: "audTv", nombre: "Auditoría a gestión de TV", corto: "Aud. gestión TV", procesos: ["audTv"] },
];

const PROCESO_DE_CAUSAL = { [CAUSAL_CANCELA]: "cancela", [CAUSAL_NO_ARMADO]: "noArmado", [CAUSAL_ARMADO_NOVEDAD]: "armadoNovedad" };
export const procesoDeCausal = (causal) => (causal ? PROCESO_DE_CAUSAL[causal] || "otras" : "cancela");

const esDomingo = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay() === 0;
export const siguienteHabil = (dia) => { const d = sumarDias(dia, 1); return esDomingo(d) ? sumarDias(d, 1) : d; };
export const anteriorHabil = (dia) => { const d = sumarDias(dia, -1); return esDomingo(d) ? sumarDias(d, -1) : d; };

const diaDe = (ts) => { const m = ts ? momento(ts) : null; return m ? m.dia : ""; };
const menor = (a, b) => (!a ? b : !b || a < b ? a : b);
// Clave → primer día en que aparece.
const primerDia = (filas, clave, campo) => {
  const m = new Map();
  (filas || []).forEach((x) => { const k = clave(x), d = diaDe(x[campo]); if (d) m.set(k, menor(m.get(k), d)); });
  return m;
};

function deTv({ services, ofertas, llamadasTv, cfg }, items, bases) {
  const porServicio = new Map(), enBase = new Map();
  (services || []).forEach((s) => {
    if (!s.servicioExterno || !s.asig || s.asig.anulada || s.asig.reprogramado) return; // reprogramado: es la foto del día, el registro real sigue aparte
    const k = String(s.servicioExterno);
    const deLaBase = String(s.asig.fecha || "").slice(0, 10);
    if (deLaBase && (s.asig.origen || "Base") === "Base") { if (!enBase.has(deLaBase)) enBase.set(deLaBase, new Set()); enBase.get(deLaBase).add(k); }
    const g = porServicio.get(k) || { tv: false, fecha: "", llego: "", cancelado: false };
    if (esProductoTv(s.asig, cfg) && !sinMontajeTv(s.asig)) g.tv = true;
    if (s.asig.cancelada) g.cancelado = true;
    g.fecha = menor(g.fecha, deLaBase || String(s.date || "").slice(0, 10)); // la fecha con la que llegó: reprogramarlo después no lo cambia de lote
    g.llego = menor(g.llego, diaDe(s.createdAt));
    porServicio.set(k, g);
  });
  enBase.forEach((servicios, dia) => { if (servicios.size >= MIN_BASE) bases.add(dia); });
  const primera = primerDia(llamadasTv, (c) => String(c.servicio), "called_at");
  const poner = (k, fecha, llego) => {
    let dia = anteriorHabil(fecha);
    if (llego && llego > dia) dia = llego < fecha ? llego : fecha; // llegó después de la víspera: se puede llamar desde que llegó
    items.push({ proceso: "tv", llave: k, dia, primera: primera.get(k) || "" });
  };
  porServicio.forEach((g, k) => {
    if (!g.tv || !g.fecha || (g.cancelado && !primera.has(k))) return; // cancelado sin que hubiera que llamarlo
    poner(k, g.fecha, g.llego);
  });
  // Clientes a los que se llamó y cuyo servicio ya no está en la base: se ubican por la fecha de su oferta.
  (ofertas || []).forEach((o) => {
    const k = String(o.servicio);
    if (porServicio.has(k) || !primera.has(k) || !o.fecha_prog || /^INSTTV/i.test(k) || o.particular) return;
    poner(k, String(o.fecha_prog).slice(0, 10), "");
  });
}

function deCierres({ cierres, auditorias, causales, technicians }, items, cargas) {
  const lista = causalesAuditables(causales);
  const grupos = agruparCancelados(soloBiver(cierres || [], technicians).filas, lista).filter((g) => lista.includes(g.tipo));
  const primera = primerDia(auditorias, (a) => llaveDe(a.servicio, a.fecha_cierre, a.causal), "created_at");
  grupos.forEach((g) => items.push({ proceso: procesoDeCausal(g.tipo), llave: g.llave, dia: g.dia, primera: primera.get(g.llave) || "" }));
  (cierres || []).forEach((r) => {
    const d = String(r.closed_day || "").slice(0, 10);
    if (d && r.loaded_at && (!cargas.has(d) || Date.parse(r.loaded_at) > Date.parse(cargas.get(d)))) cargas.set(d, r.loaded_at);
  });
}

function deAuditoriaTv({ noRealizadas, auditoriasTv, llamadasAudTv }, items) {
  const primera = primerDia(llamadasAudTv, (c) => String(c.servicio), "created_at");
  const porOferta = new Map((auditoriasTv || []).map((a) => [a.offer_id, diaDe(a.auditado_at)]));
  (noRealizadas || []).forEach((o) => {
    if (!o.fecha_prog) return;
    const k = String(o.servicio);
    items.push({ proceso: "audTv", llave: k, dia: siguienteHabil(String(o.fecha_prog).slice(0, 10)), primera: menor(primera.get(k) || "", porOferta.get(o.id) || "") });
  });
}

export function armar(datos) {
  const items = [], bases = new Set(), cargas = new Map();
  deTv(datos, items, bases);
  deCierres(datos, items, cargas);
  deAuditoriaTv(datos, items);
  return { items, bases, cargas };
}

export const cuentaVacia = () => ({ objetivo: 0, mismoDia: 0, siguiente: 0, despues: 0, sin: 0 });
export function sumar(cuentas) {
  const out = cuentaVacia();
  cuentas.forEach((c) => Object.keys(out).forEach((k) => { out[k] += c[k]; }));
  return out;
}
const casillaDe = (item, hoy) => {
  if (!item.primera || item.primera > hoy) return "sin";
  if (item.primera <= item.dia) return "mismoDia";
  return item.primera <= siguienteHabil(item.dia) ? "siguiente" : "despues";
};

// Un renglón por día, del más reciente al más antiguo. { dia, ...total, grupos: { tv, resultados, audTv }, procesos: { cancela, ... }, baseTv, cargaCierres }
// baseTv: si ya se conoce el objetivo de gestión de TV de ese día. Mientras no, ese proceso no suma al total.
export function porDia(armado, desde, hasta, hoy, proceso = "") {
  const inicio = desde > INICIO ? desde : INICIO, fin = hasta < hoy ? hasta : hoy;
  if (!inicio || !fin || inicio > fin) return [];
  const out = [], porFecha = new Map();
  for (let i = diasEntre(inicio, fin) - 1; i >= 0; i--) {
    const dia = sumarDias(inicio, i);
    const r = { dia, baseTv: dia < hoy || armado.bases.has(siguienteHabil(dia)), cargaCierres: armado.cargas.get(dia) || "", procesos: {} };
    GRUPOS.forEach((g) => g.procesos.forEach((p) => { r.procesos[p] = cuentaVacia(); }));
    out.push(r); porFecha.set(dia, r);
  }
  armado.items.forEach((item) => {
    const r = porFecha.get(item.dia);
    if (!r || (proceso && item.proceso !== proceso) || (item.proceso === "tv" && !r.baseTv)) return;
    const c = r.procesos[item.proceso];
    c.objetivo++; c[casillaDe(item, hoy)]++;
  });
  return out.map((r) => {
    const grupos = Object.fromEntries(GRUPOS.map((g) => [g.key, sumar(g.procesos.map((p) => r.procesos[p]))]));
    return { ...r, grupos, ...sumar(Object.values(grupos)) };
  });
}

export const pctDe = (n, c) => (c && c.objetivo ? n / c.objetivo : null);
export const cubiertos = (c) => c.mismoDia + c.siguiente + c.despues;
