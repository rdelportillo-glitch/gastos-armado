// Tarifario para cobrar a clientes particulares: valor por línea, sublínea y tamaño (Maestros → Tarifas particulares).
// Programación lo cruza al crear un servicio «Particular». Se guarda en la configuración (solo el administrador escribe);
// cada orden conserva el valor con el que se programó, aunque después cambie el tarifario.
import { supabase } from "./supabaseClient";

const CLAVE = "tarifas_particulares";
export const plano = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toUpperCase();
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();
export const sinValor = (v) => v === "" || v === null || v === undefined || !Number.isFinite(Number(v));
// Tamaños de la lista. Vacío es «Único»; un tamaño escrito antes de la lista se conserva tal cual hasta que se cambie.
export const TAMANOS = ["Único", "Pequeño", "Mediano", "Grande"];
export const tamanoNormal = (s) => (!limpio(s) ? TAMANOS[0] : TAMANOS.find((x) => plano(x) === plano(s)) || limpio(s));
export const esUnico = (s) => tamanoNormal(s) === TAMANOS[0];
const puesto = (s) => { const i = TAMANOS.indexOf(tamanoNormal(s)); return i < 0 ? TAMANOS.length : i; };
const porTamano = (a, b) => puesto(a) - puesto(b) || a.localeCompare(b, "es", { numeric: true });
export const clave = (f) => `${plano(f.linea)}|${plano(f.sublinea)}|${plano(tamanoNormal(f.tamano))}`;
// El siguiente tamaño que le falta a una sublínea (para «+ Tamaño»), o undefined si ya tiene los cuatro.
export const tamanoLibre = (filas, linea, sublinea) => { const usados = new Set(filas.filter((f) => plano(f.linea) === plano(linea) && plano(f.sublinea) === plano(sublinea)).map((f) => tamanoNormal(f.tamano))); return [...TAMANOS.slice(1), TAMANOS[0]].find((x) => !usados.has(x)); };
let consecutivo = 0;
export const nuevaFila = (linea, sublinea, tamano = "", valor = "") => ({ id: `t${Date.now().toString(36)}${(consecutivo++).toString(36)}`, linea: limpio(linea), sublinea: limpio(sublinea), tamano: tamanoNormal(tamano), valor });
export const ordenar = (filas) => [...filas].sort((a, b) => a.linea.localeCompare(b.linea, "es") || a.sublinea.localeCompare(b.sublinea, "es") || porTamano(a.tamano || "", b.tamano || ""));

export async function cargarTarifas() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", CLAVE).maybeSingle();
  if (error) throw new Error(error.message);
  const filas = data && data.value && data.value.filas;
  return { guardado: !!filas, filas: ordenar((filas || []).map((f) => ({ ...f, tamano: tamanoNormal(f.tamano), valor: f.valor ?? "" }))) };
}
export async function guardarTarifas(filas, userId) {
  const value = { filas: ordenar(filas).map((f) => ({ id: f.id, linea: limpio(f.linea), sublinea: limpio(f.sublinea), tamano: tamanoNormal(f.tamano), valor: sinValor(f.valor) ? null : Number(f.valor) })).filter((f) => f.linea && f.sublinea) };
  const { error } = await supabase.from("assignment_settings").upsert({ key: CLAVE, value, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

// Agrega las líneas y sublíneas de Jamar (reglas de Complejidad) que todavía no estén en el tarifario, sin tamaño ni valor.
export function agregarDeJamar(filas, reglas) {
  const ya = new Set(filas.map((f) => `${plano(f.linea)}|${plano(f.sublinea)}`));
  const nuevas = [];
  (reglas || []).forEach((r) => {
    const k = `${plano(r.line)}|${plano(r.subline)}`;
    if (!limpio(r.line) || !limpio(r.subline) || ya.has(k)) return;
    ya.add(k); nuevas.push(nuevaFila(r.line, r.subline));
  });
  return { filas: ordenar([...filas, ...nuevas]), nuevas: nuevas.length };
}

// Ids de las filas repetidas (misma línea, sublínea y tamaño).
export function repetidas(filas) {
  const veces = new Map();
  filas.forEach((f) => veces.set(clave(f), (veces.get(clave(f)) || 0) + 1));
  return new Set(filas.filter((f) => veces.get(clave(f)) > 1).map((f) => f.id));
}

// ------------------------------- Cruce con los productos de una orden -------------------------------
const unicos = (lista) => { const m = new Map(); lista.forEach((x) => { if (!m.has(plano(x))) m.set(plano(x), x); }); return [...m.values()].sort((a, b) => a.localeCompare(b, "es", { numeric: true })); };
export const lineasDe = (filas) => unicos(filas.map((f) => f.linea));
export const sublineasDe = (filas, linea) => unicos(filas.filter((f) => plano(f.linea) === plano(linea)).map((f) => f.sublinea));
const delPar = (filas, linea, sublinea) => filas.filter((f) => plano(f.linea) === plano(linea) && plano(f.sublinea) === plano(sublinea));
export const tamanosDe = (filas, linea, sublinea) => [...new Set(delPar(filas, linea, sublinea).map((f) => tamanoNormal(f.tamano)))].sort(porTamano);

// Lo elegido para un producto: lo guardado en la orden o, si no, la línea y sublínea del producto cuando están en el tarifario.
export function eleccionDe(filas, p) {
  let e = p.tarifa;
  if (!e) {
    const linea = lineasDe(filas).find((l) => plano(l) === plano(p.line)) || "";
    const sublinea = (linea && sublineasDe(filas, linea).find((s) => plano(s) === plano(p.subline))) || "";
    e = { linea, sublinea };
  }
  const tamanos = e.sublinea ? tamanosDe(filas, e.linea, e.sublinea) : [];
  // Con un solo tamaño (o ninguno) no hay nada que preguntar.
  const tamano = e.tamano !== undefined ? (tamanos.length ? tamanoNormal(e.tamano) : e.tamano) : tamanos.length === 1 ? tamanos[0] : undefined;
  const fila = tamano === undefined ? null : delPar(filas, e.linea, e.sublinea).find((f) => plano(tamanoNormal(f.tamano)) === plano(tamanoNormal(tamano))) || null;
  const deTarifa = fila && !sinValor(fila.valor) ? Number(fila.valor) : null;
  // El valor guardado en la orden manda sobre el del tarifario; manual = escrito porque no había tarifa.
  const guardado = !sinValor(e.valor) ? Number(e.valor) : null;
  return { linea: e.linea || "", sublinea: e.sublinea || "", tamano, tamanos, valor: guardado !== null ? guardado : deTarifa, deTarifa, manual: !!e.manual };
}

// Qué falta por elegir en un producto particular (texto para el aviso) o null.
export function faltaEn(filas, p) {
  const e = eleccionDe(filas, p);
  if (!e.linea) return "la línea";
  if (!e.sublinea) return "la sublínea";
  return e.tamano === undefined ? "el tamaño" : null;
}

// Producto como queda guardado en la orden. Si no tenía línea (escrito a mano), toma la elegida para que la asignación conozca su complejidad.
export function productoConTarifa(filas, p) {
  const e = eleccionDe(filas, p);
  const out = { ...p, tarifa: { linea: e.linea, sublinea: e.sublinea, tamano: e.tamano || "", valor: e.valor, ...(e.manual && e.valor !== null ? { manual: true } : {}) } };
  if (e.linea && e.sublinea && plano(e.linea) !== "OTRO" && (!p.line || p.lineaDeTarifa)) { out.line = e.linea; out.subline = e.sublinea; out.lineaDeTarifa = true; }
  return out;
}
export function productoSinTarifa(p) {
  const { tarifa, lineaDeTarifa, ...resto } = p;
  return lineaDeTarifa ? { ...resto, line: "", subline: "" } : resto;
}

// Valor a cobrar de una orden: suma de valor × cantidad. pendientes = productos con tarifa elegida pero sin valor.
export function totalOrden(productos) {
  let total = 0, con = 0, pendientes = 0;
  (productos || []).forEach((p) => {
    if (!p.tarifa) return;
    con++;
    if (sinValor(p.tarifa.valor)) pendientes++;
    else total += Number(p.tarifa.valor) * (Number(p.quantity) || 1);
  });
  return { total, con, pendientes };
}
