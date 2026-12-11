// Viáticos por distancia de una zona equivalente (Maestros → Barrios y zonas equivalentes). Los dos se calculan como kilómetros desde la sede × valor del kilómetro:
//   Viático Biver   : valor general (inicia en 2.000) o el propio de la zona (geo_zones.valor_km, sql/101).
//   Viático Técnico : valor general (inicia en 1.400). Es el que antes venía fijo en el Excel como "Valor por distancia".
// Los valores generales se guardan para todo el equipo en assignment_settings, clave "viatico_biver". Los viáticos no se guardan: se calculan, así cambian solos con el valor o la distancia.
import { supabase } from "./supabaseClient";

export const VALORES_KM_INICIALES = { biver: 2000, tecnico: 1400 };
const KEY = "viatico_biver";
const numero = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export async function cargarValoresKm() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data && data.value) || {};
  return { biver: numero(v.valorKm) ?? VALORES_KM_INICIALES.biver, tecnico: numero(v.valorKmTecnico) ?? VALORES_KM_INICIALES.tecnico };
}

export async function guardarValoresKm({ biver, tecnico }, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: KEY, value: { valorKm: Number(biver), valorKmTecnico: Number(tecnico) }, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

// null cuando la zona no tiene distancia.
const porDistancia = (zona, valor) => {
  const km = numero(zona.distance_km);
  return km === null ? null : Math.round(km * valor);
};
export const valorKmDe = (zona, general) => numero(zona.valor_km) ?? general;
export const viaticoBiver = (zona, general) => porDistancia(zona, valorKmDe(zona, general));
export const viaticoTecnico = (zona, general) => porDistancia(zona, general);
export const pesosZona = (v) => `$ ${Math.round(v).toLocaleString("es-CO")}`;
