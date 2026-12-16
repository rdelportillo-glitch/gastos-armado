// Lectura de las llamadas y auditorías de un rango de días (hora de Colombia).
import { supabase } from "../supabaseClient";

async function leer(tabla, columnas, campo, desde, hasta) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase.from(tabla).select(columnas).gte(campo, `${desde}T00:00:00-05:00`).lte(campo, `${hasta}T23:59:59.999-05:00`)
      .order(campo).order("id").range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function cargarGestiones({ desde, hasta }) {
  const [llamadasTv, auditorias, auditoriasTv] = await Promise.all([
    leer("tv_calls", "id,servicio,called_at,gestor_id,resultado,decision", "called_at", desde, hasta),
    leer("cancel_audits", "id,servicio,created_at,created_by,created_by_name,resultado,causal", "created_at", desde, hasta),
    leer("tv_auditorias", "id,servicio,auditado_at,auditado_por,auditado_por_nombre,resultado", "auditado_at", desde, hasta),
  ]);
  return { llamadasTv, auditorias, auditoriasTv };
}
