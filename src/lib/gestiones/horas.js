// Horas laboradas por usuario para el TMO del reporte de llamadas y gestiones. Se configuran en Maestros → Llamadas y gestiones.
import { supabase } from "../supabaseClient";

const CLAVE = "gestiones_horas";

// Valores de arranque por nombre, mientras el administrador no guarde otro para esa persona en el Maestro.
const DE_ARRANQUE = [
  { patron: /^[kc]ath?[ea]?r/, minutos: 330 },
  { patron: /^valer/, minutos: 210 },
];
const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
export function minutosDeArranque(nombre) {
  const r = DE_ARRANQUE.find((x) => x.patron.test(plano(nombre)));
  return r ? r.minutos : 0;
}

// { [id de usuario]: minutos por día }. Lo guardado manda sobre el arranque, incluido el 0 (sin TMO).
export function minutosPorUsuario(usuarios, guardado) {
  const out = {};
  (usuarios || []).forEach((u) => {
    if (u.role === "tecnico" || u.role === "cliente") return;
    out[u.id] = guardado && guardado[u.id] !== undefined ? Number(guardado[u.id]) || 0 : minutosDeArranque(u.name);
  });
  return out;
}

// "5:30" → 330, "5" → 300, "5,5" → 330, "" → 0. null si no se entiende o pasa de 24 horas.
export function leerHoras(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return 0;
  let min;
  const hm = t.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) { if (Number(hm[2]) > 59) return null; min = Number(hm[1]) * 60 + Number(hm[2]); }
  else if (/^\d{1,2}([.,]\d+)?$/.test(t)) min = Math.round(Number(t.replace(",", ".")) * 60);
  else return null;
  return min <= 24 * 60 ? min : null;
}
export const escribirHoras = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

// TMO de un conjunto de gestiones: minutos laborados = días con gestiones × minutos por día.
export function tmo(gestiones, minutosLaborados) {
  if (!gestiones || !minutosLaborados) return null;
  return { minutos: minutosLaborados, porHora: gestiones / (minutosLaborados / 60), segundosPorLlamada: Math.round((minutosLaborados * 60) / gestiones) };
}
export const escribirTmo = (segundos) => `${Math.floor(segundos / 60)} min ${String(segundos % 60).padStart(2, "0")} s`;

export async function cargarHoras() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", CLAVE).maybeSingle();
  if (error) throw new Error(error.message);
  return (data && data.value && data.value.usuarios) || {};
}
export async function guardarHoras(usuarios, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: CLAVE, value: { usuarios }, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
