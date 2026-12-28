// Tablero de ventas y ganancia de Biver (Reportes → Clientes y comercial). Funciones puras: reciben los datos ya cargados.
//
//  Cuatro fuentes suman a la venta y a la ganancia:
//   1) Productos vendidos en Comercial → Ventas (Full Fresh, etc.): venta = lo cobrado; ganancia = venta − unidades × costo de producción.
//      El costo por unidad incluye producto, envase, etiqueta, transporte y administración. La comisión del técnico va incluida en ese costo
//      o se resta aparte, según cada producto (Maestros → Ganancia de ventas).
//   2) Instalaciones de TV realizadas: venta = lo cobrado al cliente; ganancia = lo que se envía a Biver (valor facturado).
//   3) Descuentos por auditoría de TV (los que no se tumbaron con «No aplica»): venta = valor del servicio auditado; ganancia = el valor del descuento (no tiene costo).
//   4) Servicios particulares de Comercial → Leads y cotizaciones, efectivos, programados (orden no cancelada) y pagados del todo: venta = lo cobrado por el servicio (sin la instalación de TV ni los
//      insumos, que ya suman en sus fuentes); ganancia = un porcentaje de esa venta (Maestros → Ganancia de ventas; 60 % si no se ha configurado).

import { valorACobrar } from "../tv/tvCobro.js";

export const PORCENTAJE_PARTICULARES = 60; // ganancia de Biver sobre lo cobrado en servicios particulares
export const COSTO_DEFECTO = 6500; // costo de producción aproximado de un Full Fresh de 1 L (diluido), comisión incluida
export const COSTO_PURO = 16000; // Full Fresh puro: su comisión NO va en el costo, se resta aparte
export const PRECIO_FULLFRESH = 13000; // precio de venta por litro, según la proyección
export const ESCENARIOS = [200, 500, 1000, 2000]; // unidades de la proyección comercial
export const ESCENARIO_CLAVE = 1000;
export const INCLUIR_TODOS = "todos"; // descuentos validados + por validar
export const INCLUIR_VALIDADOS = "validados"; // solo los que el técnico validó como «Aplica»

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const dia = (s) => String(s || "").slice(0, 10);
export const enRango = (f, desde, hasta) => { const x = dia(f); return !!x && (!desde || x >= desde) && (!hasta || x <= hasta); };

// ------------------------------- Fechas (siempre YYYY-MM-DD, sin zonas horarias) -------------------------------
const aMs = (iso) => { const [y, m, d] = dia(iso).split("-").map(Number); return Date.UTC(y, m - 1, d); };
const deMs = (ms) => new Date(ms).toISOString().slice(0, 10);
export const sumarDias = (iso, n) => deMs(aMs(iso) + n * 864e5);
export const diasEntre = (desde, hasta) => Math.round((aMs(hasta) - aMs(desde)) / 864e5) + 1;
// El período inmediatamente anterior y de la misma duración (para ver la tendencia).
export function periodoAnterior(desde, hasta) {
  const n = diasEntre(desde, hasta);
  return { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) };
}
export function mesVigente(hoy) {
  const [y, m] = dia(hoy).split("-").map(Number);
  const p = (n) => String(n).padStart(2, "0");
  return { desde: `${y}-${p(m)}-01`, hasta: `${y}-${p(m)}-${p(new Date(Date.UTC(y, m, 0)).getUTCDate())}` };
}
export function mesAnterior(hoy) {
  const { desde } = mesVigente(hoy);
  return mesVigente(sumarDias(desde, -1));
}
export function anioVigente(hoy) { const y = dia(hoy).slice(0, 4); return { desde: `${y}-01-01`, hasta: `${y}-12-31` }; }

// Con qué se compara un período: un mes (completo o corrido hasta hoy) contra los mismos días del mes anterior, el año contra las mismas fechas del año pasado
// y cualquier otro rango contra los días inmediatamente anteriores.
export function periodoComparable(desde, hasta) {
  const d = dia(desde), h = dia(hasta);
  if (d.slice(8) === "01" && d.slice(0, 7) === h.slice(0, 7)) {
    const previo = mesAnterior(d);
    if (h === mesVigente(d).hasta) return previo;
    const tope = previo.hasta.slice(8);
    return { desde: previo.desde, hasta: `${previo.desde.slice(0, 8)}${h.slice(8) < tope ? h.slice(8) : tope}` };
  }
  if (d.slice(5) === "01-01" && d.slice(0, 4) === h.slice(0, 4)) {
    const y = Number(d.slice(0, 4)) - 1;
    const tope = mesVigente(`${y}-${h.slice(5, 7)}-01`).hasta.slice(8);
    return { desde: `${y}-01-01`, hasta: `${y}-${h.slice(5, 8)}${h.slice(8) < tope ? h.slice(8) : tope}` };
  }
  return periodoAnterior(d, h);
}

// Días hábiles del período para los promedios: lunes a sábado sin festivos (festivos = Set de fechas), y solo hasta hoy: lo que no ha pasado no baja el promedio.
export function diasHabilesDe(desde, hasta, { festivos = new Set(), hoy = "" } = {}) {
  const fin = hoy && dia(hoy) < dia(hasta) ? dia(hoy) : dia(hasta);
  let n = 0;
  for (let d = dia(desde); d && d <= fin; d = sumarDias(d, 1)) if (new Date(aMs(d)).getUTCDay() !== 0 && !festivos.has(d)) n++;
  return n;
}
export const promedioPorDia = (total, dias) => (dias > 0 ? Math.round(num(total) / dias) : null);

// Variación porcentual frente al período anterior (null cuando no hay con qué comparar).
export const variacion = (actual, previo) => (num(previo) > 0 ? (num(actual) - num(previo)) / num(previo) : null);

// ------------------------------- Costos -------------------------------
// costos: { porDefecto, productos: { [productId]: costo por unidad }, comisionAparte: { [productId]: true | false } }
export const esPuro = (nombre) => /FULL ?FRESH.*\bPURO\b|\bPURO\b.*FULL ?FRESH/.test(String(nombre || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase());
const hayValor = (v) => v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;

// Costo por unidad: el propio del producto; si no tiene, 16.000 para el Full Fresh puro y el costo por defecto para los demás.
export function costoDe(costos, productId, nombre) {
  const c = costos && costos.productos ? costos.productos[productId] : undefined;
  if (hayValor(c)) return Number(c);
  if (esPuro(nombre)) return COSTO_PURO;
  const d = costos && costos.porDefecto;
  return hayValor(d) ? Number(d) : COSTO_DEFECTO;
}

// ¿La comisión del técnico se resta además del costo? Lo configurado; sin configurar, solo en el Full Fresh puro.
export function comisionAparteDe(costos, productId, nombre) {
  const v = costos && costos.comisionAparte ? costos.comisionAparte[productId] : undefined;
  return v === true || v === false ? v : esPuro(nombre);
}

// Ganancia de un renglón vendido: venta − unidades × costo − la comisión pagada en esa venta, si el producto la resta aparte.
export function gananciaItem(costos, i) {
  return num(i.total) - num(i.cantidad) * costoDe(costos, i.productId, i.nombre) - (comisionAparteDe(costos, i.productId, i.nombre) ? num(i.comisionTotal) : 0);
}

// ------------------------------- Fuentes -------------------------------

// Productos vendidos en el módulo de Ventas (solo ventas activas) dentro del rango.
export function productosVendidos(ventas, { desde, hasta, costos }) {
  const m = new Map();
  (ventas || []).filter((v) => v.estado === "Activa" && enRango(v.fecha, desde, hasta)).forEach((v) => {
    (v.items || []).forEach((i) => {
      const costoU = costoDe(costos, i.productId, i.nombre);
      const aparte = comisionAparteDe(costos, i.productId, i.nombre);
      const p = m.get(i.productId) || { productId: i.productId, nombre: i.nombre, unidades: 0, venta: 0, comision: 0, comisionAparte: aparte, comisionRestada: 0, costoUnidad: costoU, costo: 0, ganancia: 0 };
      p.unidades += num(i.cantidad); p.venta += num(i.total); p.comision += num(i.comisionTotal);
      p.costo += num(i.cantidad) * costoU; if (aparte) p.comisionRestada += num(i.comisionTotal);
      p.ganancia = p.venta - p.costo - p.comisionRestada; m.set(i.productId, p);
    });
  });
  return [...m.values()].sort((a, b) => b.venta - a.venta);
}

export const televisoresEn = (o) => (Array.isArray(o && o.televisores) && o.televisores.length > 1 ? o.televisores.length : 1);

// Instalaciones de TV realizadas en el rango (por fecha del servicio).
export const ofertasTv = (ofertas, { desde, hasta }) => (ofertas || []).filter((o) => o.ejecucion === "Realizada" && enRango(o.fecha_prog, desde, hasta));
export function resumenTv(ofertas, rango) {
  const l = ofertasTv(ofertas, rango);
  return { n: l.length, unidades: l.reduce((s, o) => s + televisoresEn(o), 0), venta: l.reduce((s, o) => s + num(o.valor_cobrado), 0), ganancia: l.reduce((s, o) => s + num(o.valor_facturado), 0) };
}

// Descuentos por auditoría que siguen en pie, por fecha de la auditoría.
export function descuentosVigentes(auditorias, { desde, hasta, incluir = INCLUIR_TODOS }) {
  return (auditorias || []).filter((a) => a.aplica_descuento && num(a.valor) > 0 && a.validacion_tecnico !== "No aplica"
    && (incluir === INCLUIR_TODOS || a.validacion_tecnico === "Aplica") && enRango(a.auditado_at, desde, hasta));
}
// Venta de cada auditoría: el valor total del servicio (lo que paga el cliente por la instalación). Si la instalación quedó «Realizada», ese valor ya está
// en la línea de TV y aquí solo suma lo descontado. Sin oferta o sin valor acordado (las copiadas de monitoreos) no se conoce el total: queda el descuento.
export function conValorServicio(auditorias, ofertas) {
  const porId = new Map((ofertas || []).map((o) => [o.id, o]));
  return (auditorias || []).map((a) => {
    const o = porId.get(a.offer_id);
    return { ...a, venta: o && o.ejecucion !== "Realizada" ? valorACobrar(o) : 0, departamento: (o && o.departamento) || "" };
  });
}
const ventaAuditoria = (a) => Math.max(num(a.venta), num(a.valor));

export function resumenDescuentos(auditorias, rango) {
  const l = descuentosVigentes(auditorias, rango);
  return { n: l.length, unidades: l.length, venta: l.reduce((s, a) => s + ventaAuditoria(a), 0), ganancia: l.reduce((s, a) => s + num(a.valor), 0) };
}

// Servicios particulares (la lista sale de serviciosParticulares, en particulares.js): cada uno trae { fecha, venta, tecnico_id }.
export const porcentajeParticulares = (costos) => (hayValor(costos && costos.particularesPct) ? Number(costos.particularesPct) : PORCENTAJE_PARTICULARES);
export const gananciaParticular = (x, costos) => Math.round((num(x.venta) * porcentajeParticulares(costos)) / 100);
export const particularesEn = (lista, { desde, hasta }) => (lista || []).filter((x) => enRango(x.fecha, desde, hasta));
export function resumenParticulares(lista, rango, costos) {
  const l = particularesEn(lista, rango);
  return { n: l.length, venta: l.reduce((s, x) => s + num(x.venta), 0), ganancia: l.reduce((s, x) => s + gananciaParticular(x, costos), 0) };
}

// ------------------------------- Tablero -------------------------------
export function tablero({ ventas, ofertas, auditorias, particulares, costos, desde, hasta, incluir = INCLUIR_TODOS }) {
  const productos = productosVendidos(ventas, { desde, hasta, costos });
  const p = productos.reduce((s, x) => ({ unidades: s.unidades + x.unidades, venta: s.venta + x.venta, ganancia: s.ganancia + x.ganancia, comision: s.comision + x.comision, costo: s.costo + x.costo }), { unidades: 0, venta: 0, ganancia: 0, comision: 0, costo: 0 });
  const tv = resumenTv(ofertas, { desde, hasta });
  const desc = resumenDescuentos(auditorias, { desde, hasta, incluir });
  const part = resumenParticulares(particulares, { desde, hasta }, costos);
  const lineas = [
    { key: "productos", nombre: "Productos vendidos (módulo de Ventas)", unidades: p.unidades, venta: p.venta, ganancia: p.ganancia },
    { key: "tv", nombre: "Instalaciones de TV", unidades: tv.unidades, venta: tv.venta, ganancia: tv.ganancia },
    { key: "descuentos", nombre: "Descuentos por auditoría", unidades: desc.n, venta: desc.venta, ganancia: desc.ganancia },
    { key: "particulares", nombre: "Servicios particulares (Leads y cotizaciones)", unidades: part.n, venta: part.venta, ganancia: part.ganancia },
  ];
  const total = lineas.reduce((s, l) => ({ venta: s.venta + l.venta, ganancia: s.ganancia + l.ganancia }), { venta: 0, ganancia: 0 });
  return { productos, tv, desc, comision: p.comision, costoProductos: p.costo, lineas, total: { ...total, margen: total.venta > 0 ? total.ganancia / total.venta : null } };
}

// Tendencia: por día si el período es de hasta 62 días, y por mes si es más largo. Cada punto trae la venta y la ganancia de cada fuente.
export function serieTiempo({ ventas, ofertas, auditorias, particulares, costos, desde, hasta, incluir = INCLUIR_TODOS }) {
  const porDia = diasEntre(desde, hasta) <= 62;
  const clave = (f) => (porDia ? dia(f) : dia(f).slice(0, 7));
  const puntos = new Map();
  const nuevo = (k) => ({ clave: k, ventaProductos: 0, gananciaProductos: 0, ventaTv: 0, gananciaTv: 0, ventaDescuentos: 0, descuentos: 0, ventaParticulares: 0, gananciaParticulares: 0, unidades: 0, venta: 0, ganancia: 0 });
  if (porDia) for (let d = desde; d <= hasta; d = sumarDias(d, 1)) puntos.set(d, nuevo(d));
  else for (let d = desde.slice(0, 7) + "-01"; d <= hasta; d = sumarDias(d, 31)) { const k = d.slice(0, 7); if (!puntos.has(k)) puntos.set(k, nuevo(k)); d = k + "-01"; }
  const punto = (f) => { const k = clave(f); if (!puntos.has(k)) puntos.set(k, nuevo(k)); return puntos.get(k); };
  (ventas || []).filter((v) => v.estado === "Activa" && enRango(v.fecha, desde, hasta)).forEach((v) => {
    const pt = punto(v.fecha);
    (v.items || []).forEach((i) => { pt.ventaProductos += num(i.total); pt.gananciaProductos += gananciaItem(costos, i); pt.unidades += num(i.cantidad); });
  });
  ofertasTv(ofertas, { desde, hasta }).forEach((o) => { const pt = punto(o.fecha_prog); pt.ventaTv += num(o.valor_cobrado); pt.gananciaTv += num(o.valor_facturado); });
  descuentosVigentes(auditorias, { desde, hasta, incluir }).forEach((a) => { const pt = punto(a.auditado_at); pt.descuentos += num(a.valor); pt.ventaDescuentos += ventaAuditoria(a); });
  particularesEn(particulares, { desde, hasta }).forEach((x) => { const pt = punto(x.fecha); pt.ventaParticulares += num(x.venta); pt.gananciaParticulares += gananciaParticular(x, costos); });
  return [...puntos.values()].sort((a, b) => a.clave.localeCompare(b.clave)).map((x) => ({ ...x, venta: x.ventaProductos + x.ventaTv + x.ventaDescuentos + x.ventaParticulares, ganancia: x.gananciaProductos + x.gananciaTv + x.descuentos + x.gananciaParticulares }));
}

// Por técnico: lo que vendió en productos, las instalaciones de TV que hizo y los descuentos que se le aplicaron.
// nombreDe(id) → nombre del técnico; los descuentos sin técnico en la ficha se agrupan por el nombre que traen.
export function porTecnico({ ventas, ofertas, auditorias, particulares, costos, desde, hasta, incluir = INCLUIR_TODOS, nombreDe = (id) => id }) {
  const m = new Map();
  const g = (k, nombre) => { if (!m.has(k)) m.set(k, { clave: k, nombre: nombre || k, unidades: 0, ventaProductos: 0, gananciaProductos: 0, tvs: 0, ventaTv: 0, gananciaTv: 0, ventaDescuentos: 0, descuentos: 0, particulares: 0, ventaParticulares: 0, gananciaParticulares: 0 }); return m.get(k); };
  (ventas || []).filter((v) => v.estado === "Activa" && enRango(v.fecha, desde, hasta)).forEach((v) => {
    const t = g(v.technicianId, nombreDe(v.technicianId));
    (v.items || []).forEach((i) => { t.unidades += num(i.cantidad); t.ventaProductos += num(i.total); t.gananciaProductos += gananciaItem(costos, i); });
  });
  ofertasTv(ofertas, { desde, hasta }).forEach((o) => { if (!o.tecnico_id) return; const t = g(o.tecnico_id, nombreDe(o.tecnico_id)); t.tvs += televisoresEn(o); t.ventaTv += num(o.valor_cobrado); t.gananciaTv += num(o.valor_facturado); });
  descuentosVigentes(auditorias, { desde, hasta, incluir }).forEach((a) => { const t = a.tecnico_id ? g(a.tecnico_id, nombreDe(a.tecnico_id)) : g(`n:${a.tecnico_nombre || "Sin técnico"}`, a.tecnico_nombre || "Sin técnico"); t.descuentos += num(a.valor); t.ventaDescuentos += ventaAuditoria(a); });
  particularesEn(particulares, { desde, hasta }).forEach((x) => { const t = x.tecnico_id ? g(x.tecnico_id, nombreDe(x.tecnico_id)) : g("n:Sin técnico", "Sin técnico"); t.particulares++; t.ventaParticulares += num(x.venta); t.gananciaParticulares += gananciaParticular(x, costos); });
  return [...m.values()].map((t) => ({ ...t, venta: t.ventaProductos + t.ventaTv + t.ventaDescuentos + t.ventaParticulares, ganancia: t.gananciaProductos + t.gananciaTv + t.descuentos + t.gananciaParticulares })).sort((a, b) => b.ganancia - a.ganancia);
}

// El mismo departamento llega escrito de varias formas (ATLANTICO, Atlántico, Bogotá D.C.): se agrupa sin tildes ni mayúsculas.
const sinDc = (t) => String(t || "").replace(/,?\s*\bD\.?\s?C\b\.?/i, "").replace(/\s+/g, " ").trim();
export const claveDepto = (t) => sinDc(t).normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
export const nombreDepto = (t) => sinDc(t).toLowerCase().split(" ").filter(Boolean).map((p, i) => (i && /^(de|del|la|y)$/.test(p) ? p : p[0].toUpperCase() + p.slice(1))).join(" ") || "Sin departamento";
const tieneTilde = (t) => /[áéíóúñ]/i.test(t);

// Por departamento. Cada movimiento cuenta en el departamento del servicio; las ventas (deptoDeVenta) y los descuentos sin instalación
// registrada (deptoDeTecnico) usan el del técnico cuando no hay otro dato.
export function porDepartamento({ ventas, ofertas, auditorias, particulares, costos, desde, hasta, incluir = INCLUIR_TODOS, deptoDeVenta = () => "", deptoDeTecnico = () => "" }) {
  const m = new Map();
  const g = (texto) => {
    const clave = claveDepto(texto) || "-", nombre = nombreDepto(texto);
    if (!m.has(clave)) m.set(clave, { clave, nombre, unidades: 0, ventaProductos: 0, gananciaProductos: 0, tvs: 0, ventaTv: 0, gananciaTv: 0, ventaDescuentos: 0, descuentos: 0, particulares: 0, ventaParticulares: 0, gananciaParticulares: 0 });
    const d = m.get(clave);
    if (tieneTilde(nombre) && !tieneTilde(d.nombre)) d.nombre = nombre;
    return d;
  };
  (ventas || []).filter((v) => v.estado === "Activa" && enRango(v.fecha, desde, hasta)).forEach((v) => {
    const d = g(deptoDeVenta(v));
    (v.items || []).forEach((i) => { d.unidades += num(i.cantidad); d.ventaProductos += num(i.total); d.gananciaProductos += gananciaItem(costos, i); });
  });
  ofertasTv(ofertas, { desde, hasta }).forEach((o) => { const d = g(o.departamento || deptoDeTecnico(o.tecnico_id)); d.tvs += televisoresEn(o); d.ventaTv += num(o.valor_cobrado); d.gananciaTv += num(o.valor_facturado); });
  descuentosVigentes(auditorias, { desde, hasta, incluir }).forEach((a) => { const d = g(a.departamento || deptoDeTecnico(a.tecnico_id)); d.descuentos += num(a.valor); d.ventaDescuentos += ventaAuditoria(a); });
  particularesEn(particulares, { desde, hasta }).forEach((x) => { const d = g(x.departamento || deptoDeTecnico(x.tecnico_id)); d.particulares++; d.ventaParticulares += num(x.venta); d.gananciaParticulares += gananciaParticular(x, costos); });
  return [...m.values()].map((d) => ({ ...d, venta: d.ventaProductos + d.ventaTv + d.ventaDescuentos + d.ventaParticulares, ganancia: d.gananciaProductos + d.gananciaTv + d.descuentos + d.gananciaParticulares })).sort((a, b) => b.ganancia - a.ganancia);
}

// Proyección comercial por volumen (según la presentación del Full Fresh): facturación y ganancia por escenario de unidades.
export function proyeccion({ precio = PRECIO_FULLFRESH, costo = COSTO_DEFECTO, unidadesReales = 0 }) {
  return ESCENARIOS.map((u) => ({ unidades: u, venta: u * precio, ganancia: u * (precio - costo), alcanzado: num(unidadesReales) >= u, clave: u === ESCENARIO_CLAVE }));
}
