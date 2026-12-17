// Lectura de las llamadas y auditorías de un rango de días (hora de Colombia).
import { supabase } from "../supabaseClient";
import * as T from "../tv/tvData";
import { cargarAuditables } from "../auditoriaCancelacion";
import { sumarDias } from "../tablero/tableroVentas";
import { INICIO } from "./objetivo";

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

// Lo necesario para el objetivo diario (lib/gestiones/objetivo.js) desde un día hasta hoy. Se lee más atrás porque lo pendiente de un día viene de lo que pasó antes.
export async function cargarObjetivo({ desde, hoy, causales }) {
  const atras = sumarDias(desde, -90);
  const base = atras > INICIO ? atras : INICIO;
  const previo = sumarDias(base, -60);
  const [cfg, ofertas, llamadasTv, cierres, auditorias, llamadasAudTv] = await Promise.all([
    T.loadTvConfig(),
    T.loadOffers({ since: `${previo}T00:00:00-05:00` }),
    leer("tv_calls", "id,servicio,called_at,resultado,decision,proxima_llamada", "called_at", previo, hoy),
    cargarAuditables({ from: base, to: hoy }, causales),
    leer("cancel_audits", "id,servicio,fecha_cierre,causal,created_at,resultado", "created_at", base, hoy),
    leer("tv_auditoria_llamadas", "id,servicio,created_at", "created_at", base, hoy),
  ]);
  const noRealizadas = ofertas.filter((o) => o.ejecucion === "No realizada");
  const auditoriasTv = [...(await T.cargarAuditoriasTv(noRealizadas.map((o) => o.id))).values()];
  return { cfg, ofertas, llamadasTv, cierres, auditorias, llamadasAudTv, noRealizadas, auditoriasTv };
}

export async function cargarGestiones({ desde, hasta }) {
  const [llamadasTv, auditorias, auditoriasTv] = await Promise.all([
    leer("tv_calls", "id,servicio,called_at,gestor_id,resultado,decision", "called_at", desde, hasta),
    leer("cancel_audits", "id,servicio,created_at,created_by,created_by_name,resultado,causal", "created_at", desde, hasta),
    leer("tv_auditoria_llamadas", "id,servicio,created_at,created_by,created_by_name,resultado", "created_at", desde, hasta),
  ]);
  return { llamadasTv, auditorias, auditoriasTv };
}
