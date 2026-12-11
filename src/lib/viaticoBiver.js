// Viático Biver de una zona equivalente = kilómetros desde la sede × valor del kilómetro (Maestros → Barrios y zonas equivalentes).
// El valor del kilómetro es uno general (se guarda para todo el equipo en assignment_settings, clave "viatico_biver") y cada zona puede tener el suyo
// (geo_zones.valor_km, sql/101). El viático no se guarda: se calcula, así cambia solo cuando cambia el valor o la distancia.
import { supabase } from "./supabaseClient";

export const VALOR_KM_INICIAL = 2000;
const KEY = "viatico_biver";
const numero = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export async function cargarValorKm() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = numero(data && data.value && data.value.valorKm);
  return v === null ? VALOR_KM_INICIAL : v;
}

export async function guardarValorKm(valorKm, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: KEY, value: { valorKm: Number(valorKm) }, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export const valorKmDe = (zona, general) => numero(zona.valor_km) ?? general;
// null cuando la zona no tiene distancia.
export function viaticoBiver(zona, general) {
  const km = numero(zona.distance_km);
  return km === null ? null : Math.round(km * valorKmDe(zona, general));
}
export const pesosZona = (v) => `$ ${Math.round(v).toLocaleString("es-CO")}`;
