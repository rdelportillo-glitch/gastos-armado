// Sugerencia mensual de tarifa de la instalación de TV: en qué departamento conviene bajarles a los estratos 1 y 2 y en cuál subirles a los 4 a 6.
// Solo calcula (sin base de datos ni pantalla). Nunca cambia un precio: lo que sugiere lo aplica el administrador.
import { valorBiver } from "./tvCobro.js";
import { esParticular } from "./tvText.js";

export const MIN_CLIENTES = 25;      // clientes contactados de un grupo para poder opinar
export const DIAS_VENTANA = 90;      // se mira con los últimos 90 días
export const DIAS_MADURA = 3;        // un cliente cuenta cuando su servicio fue hace al menos 3 días (antes todavía no se sabe si compró)
export const INICIO_TARIFA = "2026-12-16"; // desde cuándo rige la primera tarifa por departamento (las reglas que no tienen historial)
const YO_ALTO = 20;                  // % que dice «lo hago yo mismo» desde el que vale la pena bajar
const COMPRA_BAJA = 15;              // % de compra por debajo del cual vale la pena bajar
const VENTAJA_ALTA = 5;              // puntos por encima del estrato 3 desde los que vale la pena subir
const CAIDA = 0.9;                   // si Biver gana menos del 90 % de lo que ganaba, se sugiere devolver el cambio
const MIN_CONTROL = 50;              // clientes de estrato 3 en cada periodo para ajustar por temporada

const NOMBRES = { ANTIOQUIA: "Antioquia", ATLANTICO: "Atlántico", BOLIVAR: "Bolívar", CORDOBA: "Córdoba", MAGDALENA: "Magdalena", SANTANDER: "Santander", SUCRE: "Sucre" };
const EXCLUIDOS = new Set(["CUNDINAMARCA"]); // allí no aplica la tarifa por estrato
export const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fechaCorta = (iso) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;
export function sumarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// Fecha en Colombia (UTC-5, sin horario de verano) de un instante.
export const fechaColombia = (t = Date.now()) => new Date(new Date(t).getTime() - 5 * 36e5).toISOString().slice(0, 10);

/* --------------------------------- Clientes --------------------------------- */

// Los clientes contactados que ya se pueden contar, a partir de las ofertas y de dónde queda cada servicio
// (lugares: Map servicio → { estrato, departamento }). `fecha` es la de la primera llamada: es cuando se le dio el precio.
export function clientesDe(ofertas, lugares, hoy) {
  const corte = sumarDias(hoy, -DIAS_MADURA), out = [];
  (ofertas || []).forEach((o) => {
    if (esParticular(o.servicio) || !["Aceptó", "Indeciso", "No aceptó"].includes(o.estado)) return;
    const lugar = lugares.get(String(o.servicio)) || {};
    const depto = plano(o.departamento || lugar.departamento);
    if (!depto || EXCLUIDOS.has(depto)) return;
    const llamada = o.primera_llamada_at || o.created_at;
    const fecha = llamada ? fechaColombia(llamada) : o.fecha_prog;
    if (!fecha || String(o.fecha_prog || fecha).slice(0, 10) > corte) return;
    const compro = o.ejecucion === "Realizada" && Number(o.valor_cobrado) > 0;
    out.push({
      depto, fecha, estrato: lugar.estrato || null, compro,
      yo: o.estado === "No aceptó" && o.objecion === "Lo hago yo mismo",
      biver: compro ? Number(o.valor_facturado) || valorBiver(o) || 0 : 0,
    });
  });
  return out;
}

const BAJOS = (c) => c.estrato === 1 || c.estrato === 2;
const TRES = (c) => c.estrato === 3;
const ALTOS = (c) => c.estrato >= 4 && c.estrato <= 6;

// Resumen de un grupo de clientes en (desde, hasta]: cuántos, % que compra, % «lo hago yo» y lo que gana Biver por cliente contactado.
function medir(clientes, filtro, desde, hasta) {
  let n = 0, ventas = 0, yo = 0, biver = 0;
  clientes.forEach((c) => {
    if (!filtro(c) || c.fecha <= desde || c.fecha > hasta) return;
    n++; if (c.compro) ventas++; if (c.yo) yo++; biver += c.biver;
  });
  return { n, ventas, compra: n ? (100 * ventas) / n : 0, yo: n ? (100 * yo) / n : 0, porCliente: n ? biver / n : 0 };
}

/* ----------------------------- Historial de cambios ----------------------------- */

const reglaDe = (cfg, depto) => {
  const r = (cfg.tarifaDeptos || {})[depto] || {};
  return { baja: !!r.baja, tope: Math.min(3, Math.max(0, Math.trunc(Number(r.tope) || 0))) };
};
const activo = (campo, v) => (campo === "baja" ? !!v : Number(v) > 0);

// Desde cuándo está como está un lado de la regla, desde cuándo estaba lo anterior, y cuál fue el último cambio.
function vigencia(cfg, depto, campo) {
  const h = (cfg.tarifaHistorial || []).filter((x) => x.depto === depto && x.campo === campo).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const ultimo = h[h.length - 1] || null;
  if (!ultimo) return { desde: activo(campo, reglaDe(cfg, depto)[campo]) ? INICIO_TARIFA : null, previo: null, ultimo };
  const antes = h[h.length - 2];
  return { desde: ultimo.fecha, previo: antes ? antes.fecha : activo(campo, ultimo.de) && ultimo.fecha > INICIO_TARIFA ? INICIO_TARIFA : null, ultimo };
}

// Los cambios de regla entre dos configuraciones, para anotarlos en el historial.
export function cambiosEntre(antes, despues, fecha, quien) {
  const deptos = new Set([...Object.keys(antes.tarifaDeptos || {}), ...Object.keys(despues.tarifaDeptos || {})]);
  const out = [];
  deptos.forEach((depto) => {
    const a = reglaDe(antes, depto), b = reglaDe(despues, depto);
    ["baja", "tope"].forEach((campo) => { if (a[campo] !== b[campo]) out.push({ fecha, depto, campo, de: a[campo], a: b[campo], por: quien || "" }); });
  });
  return out;
}

// La configuración con un lado de la regla cambiado y el cambio anotado.
export function conCambio(cfg, depto, campo, valor, fecha, quien) {
  const nueva = { ...cfg, tarifaDeptos: { ...cfg.tarifaDeptos, [depto]: { ...reglaDe(cfg, depto), [campo]: valor } } };
  return { ...nueva, tarifaHistorial: [...(cfg.tarifaHistorial || []), ...cambiosEntre(cfg, nueva, fecha, quien)] };
}

export function describirCambio(c) {
  if (c.campo === "baja") return c.a ? "Se empezó a bajar a los estratos 1 y 2" : "Se dejó de bajar a los estratos 1 y 2";
  if (!c.a) return "Se dejó de subir a los estratos 4 a 6";
  return `Estratos 4 a 6: ${c.de ? `de hasta +${c.de * 10} %` : "de no subir"} a hasta +${c.a * 10} %`;
}

/* -------------------------------- Sugerencias -------------------------------- */

const pct = (n) => `${Math.round(n)}%`;
const plata = (n) => `$${(Math.round(n / 100) * 100).toLocaleString("es-CO")}`;
const pocos = (m, grupo) => ({ estado: "pocos", razon: `Van ${m.n} de ${MIN_CLIENTES} clientes de ${grupo}. Todavía no alcanza para decidir.`, avance: { van: m.n, de: MIN_CLIENTES } });

// Cómo le fue a un cambio que está activo, comparando lo que gana Biver por cliente contactado antes y después.
function evaluar(clientes, deDepto, filtro, v, hoy) {
  const inicioAntes = [sumarDias(v.desde, -DIAS_VENTANA), v.previo || ""].sort()[1];
  const inicioAhora = [v.desde, sumarDias(hoy, -DIAS_VENTANA)].sort()[1];
  const antes = medir(deDepto, filtro, inicioAntes, v.desde), ahora = medir(deDepto, filtro, inicioAhora, hoy);
  const c0 = medir(clientes, TRES, inicioAntes, v.desde), c1 = medir(clientes, TRES, inicioAhora, hoy);
  let temporada = 1;
  if (c0.n >= MIN_CONTROL && c1.n >= MIN_CONTROL && c0.ventas && c1.ventas) temporada = Math.min(1.6, Math.max(0.6, c1.compra / c0.compra));
  const esperado = antes.porCliente * temporada;
  return { antes, ahora, temporada, razon: esperado > 0 ? ahora.porCliente / esperado : null };
}

function comparacion(e) {
  let t = `Antes compraba el ${pct(e.antes.compra)} y Biver ganaba ${plata(e.antes.porCliente)} por cliente contactado. Ahora compra el ${pct(e.ahora.compra)} y gana ${plata(e.ahora.porCliente)}.`;
  const dif = Math.round((e.temporada - 1) * 100);
  if (dif) t += ` La comparación ya tiene en cuenta que en el estrato 3, que no cambió de precio, se vendió un ${Math.abs(dif)}% ${dif > 0 ? "más" : "menos"}.`;
  return t;
}

function ladoBaja(clientes, deDepto, cfg, depto, hoy) {
  const regla = reglaDe(cfg, depto), v = vigencia(cfg, depto, "baja"), grupo = "estratos 1 y 2";
  const reciente = medir(deDepto, BAJOS, sumarDias(hoy, -DIAS_VENTANA), hoy);
  const datos = { ...reciente };
  if (regla.baja) {
    const e = evaluar(clientes, deDepto, BAJOS, v, hoy);
    if (e.ahora.n < MIN_CLIENTES) return { datos, estado: "prueba", razon: `En prueba desde el ${fechaCorta(v.desde)}. Van ${e.ahora.n} de ${MIN_CLIENTES} clientes para poder decir si funcionó.`, avance: { van: e.ahora.n, de: MIN_CLIENTES } };
    if (e.antes.n < MIN_CLIENTES || e.razon === null) return { datos, estado: "igual", razon: `No hay suficientes ventas de antes del cambio para comparar. Hoy compra el ${pct(e.ahora.compra)}.` };
    if (e.razon < CAIDA) return { datos, estado: "sugerencia", cambio: { campo: "baja", valor: false, etiqueta: "Dejar de bajarles" }, razon: `${comparacion(e)} La rebaja no se está pagando.` };
    if (e.razon >= 1) return { datos, estado: "funciona", razon: `${comparacion(e)} La rebaja se está pagando.` };
    return { datos, estado: "igual", razon: `${comparacion(e)} Va parecido: conviene dejarla un mes más antes de decidir.` };
  }
  if (v.ultimo && sumarDias(v.desde, DIAS_VENTANA) > hoy) return { datos, estado: "espera", razon: `Se quitó la rebaja el ${fechaCorta(v.desde)}. Se vuelve a evaluar desde el ${fechaCorta(sumarDias(v.desde, DIAS_VENTANA))}.` };
  if (reciente.n < MIN_CLIENTES) return { datos, ...pocos(reciente, grupo) };
  if (reciente.yo >= YO_ALTO && reciente.compra < COMPRA_BAJA) return { datos, estado: "sugerencia", cambio: { campo: "baja", valor: true, etiqueta: "Probar bajarles" }, razon: `Compra solo el ${pct(reciente.compra)} y el ${pct(reciente.yo)} dice «lo hago yo mismo». Con un precio más bajo se puede recuperar parte de esos clientes.` };
  if (reciente.compra >= COMPRA_BAJA) return { datos, estado: "igual", razon: `Ya compra el ${pct(reciente.compra)} al precio base. Bajarles sería darle descuento a quien ya nos compra.` };
  return { datos, estado: "igual", razon: `Compra poco (${pct(reciente.compra)}), pero solo el ${pct(reciente.yo)} dice «lo hago yo mismo». No parece que el problema sea el precio.` };
}

function ladoSube(clientes, deDepto, cfg, depto, hoy) {
  const regla = reglaDe(cfg, depto), v = vigencia(cfg, depto, "tope"), grupo = "estratos 4 a 6";
  const desde90 = sumarDias(hoy, -DIAS_VENTANA);
  const reciente = medir(deDepto, ALTOS, desde90, hoy), tres = medir(deDepto, TRES, desde90, hoy);
  const datos = { ...reciente, compra3: tres.compra, n3: tres.n };
  const bajada = v.ultimo && Number(v.ultimo.a) < Number(v.ultimo.de);
  if (bajada && sumarDias(v.desde, DIAS_VENTANA) > hoy) return { datos, estado: "espera", razon: `Se redujo la subida el ${fechaCorta(v.desde)}. Se vuelve a evaluar desde el ${fechaCorta(sumarDias(v.desde, DIAS_VENTANA))}.` };
  if (regla.tope && !bajada) {
    const e = evaluar(clientes, deDepto, ALTOS, v, hoy);
    if (e.ahora.n < MIN_CLIENTES) return { datos, estado: "prueba", razon: `En prueba desde el ${fechaCorta(v.desde)}. Van ${e.ahora.n} de ${MIN_CLIENTES} clientes para poder decir si funcionó.`, avance: { van: e.ahora.n, de: MIN_CLIENTES } };
    if (e.antes.n < MIN_CLIENTES || e.razon === null) return { datos, estado: "igual", razon: `No hay suficientes ventas de antes del cambio para comparar. Hoy compra el ${pct(e.ahora.compra)}.` };
    if (e.razon < CAIDA) {
      const t = regla.tope - 1;
      return { datos, estado: "sugerencia", cambio: { campo: "tope", valor: t, etiqueta: t ? `Reducir la subida a +${t * 10} %` : "Dejar de subirles" }, razon: `${comparacion(e)} La subida está ahuyentando clientes.` };
    }
    if (e.razon < 1) return { datos, estado: "igual", razon: `${comparacion(e)} Va parecido: conviene dejarla un mes más antes de decidir.` };
    const t3 = medir(deDepto, TRES, [v.desde, desde90].sort()[1], hoy);
    if (regla.tope < 3 && t3.n >= MIN_CLIENTES && e.ahora.compra >= t3.compra + VENTAJA_ALTA) return { datos, estado: "sugerencia", cambio: { campo: "tope", valor: regla.tope + 1, etiqueta: `Subir hasta +${(regla.tope + 1) * 10} %` }, razon: `${comparacion(e)} Con el precio nuevo siguen comprando más que el estrato 3 (${pct(t3.compra)}): hay espacio para otro 10%.` };
    return { datos, estado: "funciona", razon: `${comparacion(e)} La subida se está sosteniendo.` };
  }
  if (!regla.tope && v.ultimo && sumarDias(v.desde, DIAS_VENTANA) > hoy) return { datos, estado: "espera", razon: `Se quitó la subida el ${fechaCorta(v.desde)}. Se vuelve a evaluar desde el ${fechaCorta(sumarDias(v.desde, DIAS_VENTANA))}.` };
  if (reciente.n < MIN_CLIENTES) return { datos, ...pocos(reciente, grupo) };
  if (tres.n < MIN_CLIENTES) return { datos, ...pocos(tres, "estrato 3, que es contra el que se compara") };
  if (regla.tope < 3 && reciente.compra >= tres.compra + VENTAJA_ALTA) return { datos, estado: "sugerencia", cambio: { campo: "tope", valor: regla.tope + 1, etiqueta: `${regla.tope ? "Subir" : "Probar subirles"} hasta +${(regla.tope + 1) * 10} %` }, razon: `Compra el ${pct(reciente.compra)} contra el ${pct(tres.compra)} del estrato 3. Hay capacidad de pago para subirles.` };
  if (regla.tope) return { datos, estado: "igual", razon: `Compra el ${pct(reciente.compra)} y el estrato 3 el ${pct(tres.compra)}. Se deja la subida como está.` };
  return { datos, estado: "igual", razon: `Compra el ${pct(reciente.compra)}, parecido al estrato 3 (${pct(tres.compra)}). No hay razón para subirles.` };
}

// Una ficha por departamento, con lo que se sugiere para cada lado. Primero los que tienen sugerencias.
export function sugerencias(clientes, cfg, hoy) {
  const deptos = [...new Set([...Object.keys(NOMBRES), ...clientes.map((c) => c.depto)])].filter((d) => !EXCLUIDOS.has(d));
  return deptos.map((depto) => {
    const deDepto = clientes.filter((c) => c.depto === depto);
    const lados = [{ campo: "baja", titulo: "Estratos 1 y 2", ...ladoBaja(clientes, deDepto, cfg, depto, hoy) }, { campo: "tope", titulo: "Estratos 4 a 6", ...ladoSube(clientes, deDepto, cfg, depto, hoy) }];
    return { depto, nombre: NOMBRES[depto] || depto, regla: reglaDe(cfg, depto), clientes: medir(deDepto, () => true, sumarDias(hoy, -DIAS_VENTANA), hoy).n, lados, pendientes: lados.filter((l) => l.estado === "sugerencia").length };
  }).sort((a, b) => b.pendientes - a.pendientes || b.clientes - a.clientes || a.nombre.localeCompare(b.nombre));
}

// Desde qué fecha hay que traer ofertas: 90 días antes del cambio vigente más antiguo (con un tope de 400 días).
export function desdeParaCargar(cfg, hoy) {
  let min = hoy;
  [...new Set([...Object.keys(NOMBRES), ...Object.keys(cfg.tarifaDeptos || {})])].forEach((d) => {
    ["baja", "tope"].forEach((campo) => { const v = vigencia(cfg, d, campo); if (v.desde && v.desde < min) min = v.desde; });
  });
  return [sumarDias(min, -(DIAS_VENTANA + 15)), sumarDias(hoy, -400)].sort()[1];
}
