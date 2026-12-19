// Qué pide el cliente particular (armado, desarme, ajuste...) y qué porcentaje de la tarifa se le cobra por cada uno.
// Lista aparte de las causales de Jamar y Extreme. Se edita en Maestros → Causales (solo el administrador escribe).
import { supabase } from "./supabaseClient";

const CLAVE = "causales_particulares";
export const CAUSALES_INICIALES = [
  { id: "armado", nombre: "Armado", porcentaje: 100, activo: true },
  { id: "desarme", nombre: "Desarme", porcentaje: 60, activo: true },
  { id: "ajuste", nombre: "Ajuste", porcentaje: 50, activo: true },
];
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();

export const activas = (lista) => (lista || []).filter((c) => c.activo !== false);
// Porcentaje de una causal por su nombre; la que ya no está en la lista (o ninguna) cobra la tarifa completa.
export function porcentajeDe(lista, nombre) {
  const c = (lista || []).find((x) => x.nombre === nombre);
  return c && Number.isFinite(Number(c.porcentaje)) ? Number(c.porcentaje) : 100;
}
export const valorConPorcentaje = (tarifa, porcentaje) => (tarifa === null || tarifa === undefined ? null : Math.round((Number(tarifa) * Number(porcentaje)) / 100));

// Qué impide guardar la lista ("" = nada).
export function problema(lista) {
  const nombres = lista.map((c) => limpio(c.nombre).toUpperCase());
  if (nombres.some((n) => !n)) return "Todas las causales deben tener nombre.";
  if (new Set(nombres).size !== nombres.length) return "Hay causales con el mismo nombre.";
  if (lista.some((c) => String(c.porcentaje).trim() === "" || !(Number(c.porcentaje) > 0))) return "El porcentaje de la tarifa debe ser mayor a cero.";
  if (!activas(lista).length) return "Deja al menos una causal activa.";
  return "";
}

export async function cargarCausales() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", CLAVE).maybeSingle();
  if (error) throw new Error(error.message);
  const lista = data && data.value && data.value.lista;
  return lista && lista.length ? lista : CAUSALES_INICIALES;
}
export async function guardarCausales(lista, userId) {
  const value = { lista: lista.map((c) => ({ id: c.id, nombre: limpio(c.nombre), porcentaje: Number(c.porcentaje), activo: c.activo !== false })) };
  const { error } = await supabase.from("assignment_settings").upsert({ key: CLAVE, value, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return value.lista;
}
