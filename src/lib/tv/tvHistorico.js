// Instalaciones de TV efectivas (ejecución "Realizada") como registros del Histórico de asignación, para que sus minutos sumen en productividad.
// No se copian a la tabla del histórico: se arman al consultar, desde Instalación de TV, así siempre coinciden con lo que allí se registre o corrija
// (y no se mezclan con los productos de armado en los demás reportes ni en el CSV de Carga).
//   · Minutos: los de la oferta (30 de la instalación más los adicionales que lleve).
//   · Técnico: el de la instalación; si no quedó, el que tuvo el servicio en el histórico. "Sin técnico" no suma a nadie. En pareja, los minutos son del titular.
//   · Día: el del servicio en el histórico; si el servicio no está en el histórico, su fecha programada (solo días ya pasados).
import { supabase } from "../supabaseClient";
import { esParticular } from "./tvText";
import { valorACobrar } from "./tvCobro";

export const TIPO_TV = "Instalación de TV";
export const MINUTOS_TV = 30;
const dos = (n) => String(n).padStart(2, "0");
const diaLocal = (v) => { if (!v) return ""; const d = new Date(v); return isNaN(d) ? String(v).slice(0, 10) : `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };

// Registro del histórico al que corresponde la instalación: { dia, base } (base puede no existir). null = todavía no pasa al histórico.
export function ubicarInstalacion(oferta, filas, hoy) {
  const prog = String(oferta.fecha_prog || "").slice(0, 10);
  const registrada = diaLocal(oferta.ejecucion_at) || prog;
  const orden = [...(filas || [])].sort((a, b) => String(b.day).localeCompare(String(a.day)));
  const base = orden.find((r) => r.day === prog && r.resultado === "Realizado")
    || orden.find((r) => r.resultado === "Realizado" && (!registrada || r.day <= registrada))
    || orden.find((r) => r.day === prog);
  if (base) return { dia: base.day, base };
  const dia = prog && (!registrada || prog <= registrada) ? prog : registrada;
  return dia && dia < hoy ? { dia, base: null } : null;
}

export function filaTv(oferta, { dia, base }, technicians) {
  if (oferta.sin_tecnico) return null;
  const id = oferta.tecnico_id || (base && base.technician_id) || null;
  if (!id) return null;
  const t = (technicians || []).find((x) => x.id === id);
  const b = base || {};
  const varios = Array.isArray(oferta.televisores) && oferta.televisores.length > 1 ? [`${oferta.televisores.length} TV`] : [];
  const extras = [...varios, ...(Array.isArray(oferta.adicionales) ? oferta.adicionales : []).map((a) => a.nombre).filter(Boolean)];
  return {
    id: `tv-${oferta.id}`, esTv: true, origenId: b.id || null, day: dia, service_id: null, servicio: String(oferta.servicio),
    codigo: null, producto: `${TIPO_TV}${extras.length ? ` (${extras.join(", ")})` : ""}`, quantity: 1, tiempo_min: Number(oferta.tiempo_min) > 0 ? Number(oferta.tiempo_min) : MINUTOS_TV,
    technician_id: id, technician_name: t ? t.name : b.technician_name || null, helper_name: null,
    region: b.region ?? oferta.region ?? null, departamento: b.departamento || oferta.departamento || null, ciudad: b.ciudad || oferta.ciudad || null, barrio: b.barrio || null,
    direccion: b.direccion || oferta.direccion || null, cliente: b.cliente || oferta.cliente || null, ruta_orden: b.ruta_orden ?? null,
    tipo: TIPO_TV, resultado: "Realizado", causal_auditada: null, causal_extreme: null, anulado: false,
  };
}

// Ofertas con la instalación Realizada, registradas desde from.
async function ofertasRealizadas(from) {
  const ofertas = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from("tv_offers").select("*").eq("ejecucion", "Realizada").order("id");
    if (from) q = q.gte("ejecucion_at", `${from}T00:00:00`); // se registra el mismo día de la instalación o después
    const { data, error } = await q.range(start, start + 999);
    if (error) throw new Error(error.message);
    ofertas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return ofertas;
}

// CSV del histórico, columna VALOR INSTALACION DE TV. El valor se guarda al cerrar el día, así que una instalación marcada Realizada después quedaba sin valor.
// Aquí se calcula lo que falta (no cambia lo guardado). historico: TODAS las filas de esos servicios. Devuelve Map(id de la fila → valor): una sola fila por servicio, la del
// producto de TV el día de la instalación. Si el servicio ya tiene valor en alguna fila, no se agrega nada.
export function valoresTvFaltantes({ historico, ofertas, esTv, tieneValor, hoy = diaLocal(new Date()) }) {
  const porServicio = new Map();
  (historico || []).filter((r) => !r.anulado).forEach((r) => { const k = String(r.servicio); porServicio.set(k, [...(porServicio.get(k) || []), r]); });
  const faltan = new Map();
  (ofertas || []).forEach((o) => {
    const filas = porServicio.get(String(o.servicio));
    if (!filas || filas.some(tieneValor)) return;
    const valor = [o.valor_facturado, o.valor_cobrado, valorACobrar(o)].map(Number).find((x) => x > 0);
    const u = valor ? ubicarInstalacion(o, filas, hoy) : null;
    if (!u || !u.base) return;
    const delDia = filas.filter((r) => r.day === u.dia);
    const destino = delDia.find((r) => r.resultado === "Realizado" && esTv(r)) || delDia.find(esTv) || u.base;
    faltan.set(destino.id, valor);
  });
  return faltan;
}

// Lee las ofertas realizadas y el histórico de los servicios pedidos, y devuelve los valores que faltan (ver valoresTvFaltantes).
export async function cargarValoresTvFaltantes({ servicios, from, esTv, tieneValor }) {
  const pedidos = new Set((servicios || []).map(String));
  const ofertas = (await ofertasRealizadas(from)).filter((o) => pedidos.has(String(o.servicio)));
  const claves = [...new Set(ofertas.map((o) => String(o.servicio)))];
  const historico = [];
  for (let i = 0; i < claves.length; i += 50) {
    const { data, error } = await supabase.from("assignment_history").select("id,day,service_id,servicio,producto,resultado,anulado,valor_tv,fila_csv").in("servicio", claves.slice(i, i + 50));
    if (error) throw new Error(error.message);
    historico.push(...(data || []));
  }
  return valoresTvFaltantes({ historico, ofertas, esTv, tieneValor });
}

// Filas de TV entre from y to (AAAA-MM-DD).
export async function cargarTvEfectivas({ from, to, technicians, hoy = diaLocal(new Date()) }) {
  const ofertas = await ofertasRealizadas(from);
  // Las particulares (INSTV-) ya entran al histórico con su servicio y sus minutos: aquí se contarían dos veces.
  const utiles = ofertas.filter((o) => !o.sin_tecnico && !esParticular(o.servicio));
  const servicios = [...new Set(utiles.map((o) => String(o.servicio)))];
  const porServicio = new Map();
  for (let i = 0; i < servicios.length; i += 50) {
    const { data, error } = await supabase.from("assignment_history")
      .select("id,day,servicio,technician_id,technician_name,resultado,region,departamento,ciudad,barrio,direccion,cliente,ruta_orden,anulado")
      .in("servicio", servicios.slice(i, i + 50)).eq("anulado", false).order("id");
    if (error) throw new Error(error.message);
    (data || []).forEach((r) => { const k = String(r.servicio); porServicio.set(k, [...(porServicio.get(k) || []), r]); });
  }
  return utiles.map((o) => { const u = ubicarInstalacion(o, porServicio.get(String(o.servicio)), hoy); return u ? filaTv(o, u, technicians) : null; })
    .filter((r) => r && (!from || r.day >= from) && (!to || r.day <= to));
}
