// Carga de datos del tablero de ventas y ganancia (Reportes → Clientes y comercial).
import { supabase } from "../supabaseClient";

// Instalaciones de TV realizadas, por fecha del servicio (fecha_prog).
export async function cargarOfertasRealizadas({ desde, hasta }) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("tv_offers").select("*").eq("ejecucion", "Realizada").order("created_at", { ascending: false }).order("id");
    if (desde) q = q.gte("fecha_prog", desde);
    if (hasta) q = q.lte("fecha_prog", hasta);
    const { data, error } = await q.range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Ofertas de las auditorías con descuento, para saber cuánto vale cada servicio auditado.
export async function cargarOfertasDeAuditorias(auditorias) {
  const ids = [...new Set((auditorias || []).filter((a) => a.aplica_descuento && a.offer_id).map((a) => a.offer_id))];
  const out = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from("tv_offers").select("*").in("id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    out.push(...(data || []));
  }
  return out;
}

// Cálculo de la ganancia: costo por defecto, costo por producto y si la comisión se resta aparte (Maestros → Ganancia de ventas).
// Se guarda en la configuración (solo el administrador escribe).
const CLAVE = "ventas_costos";
export async function cargarCostos() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", CLAVE).maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data && data.value) || {};
  return { porDefecto: v.porDefecto ?? "", productos: v.productos || {}, comisionAparte: v.comisionAparte || {} };
}
export async function guardarCostos(costos, userId) {
  const limpio = {
    porDefecto: costos.porDefecto === "" || costos.porDefecto === null || costos.porDefecto === undefined ? null : Number(costos.porDefecto),
    productos: Object.fromEntries(Object.entries(costos.productos || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0).map(([k, v]) => [k, Number(v)])),
    comisionAparte: Object.fromEntries(Object.entries(costos.comisionAparte || {}).filter(([, v]) => v === true || v === false)),
  };
  const { error } = await supabase.from("assignment_settings").upsert({ key: CLAVE, value: limpio, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
