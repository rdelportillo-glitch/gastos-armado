// Monitoreos → Auditorías: servicios que Extreme cerró como "CLIENTE CANCELA" (tabla cierre_extreme, se llena al cargar el reporte de Extreme en Carga)
// y las llamadas para confirmar quién canceló (cancel_audits, sql/84). No tiene nada que ver con la gestión preventiva.
// En la pantalla de Auditorías también entran los cierres NO ARMADO POR NOVEDAD y ARMADO CON NOVEDAD (sql/104), para confirmar la novedad con el cliente.
import { supabase } from "./supabaseClient";
import { plano } from "./cierreExtreme";
import { CSV_CARGA_HEADERS } from "./asignacion/csvCarga";

export const FUE_TECNICO = "Técnico canceló";
export const NOVEDAD_SI = "Novedad confirmada";
export const NOVEDAD_NO = "Novedad no confirmada";
// Respuestas de las demás causales que se marquen "Aplica para auditoría" en Maestros → Causales (sql/107).
export const CAUSAL_SI = "Causal confirmada";
export const CAUSAL_NO = "Causal no confirmada";
// Respuestas que generan alerta de auditoría: el cliente desmiente lo que reportó el técnico (que el cliente canceló, que hubo una novedad o la causal del cierre).
export const RESULTADOS_ALERTA = [FUE_TECNICO, NOVEDAD_NO, CAUSAL_NO];
export const CAUSAL_CANCELA = "CLIENTE CANCELA";
export const CAUSAL_NO_ARMADO = "NO ARMADO POR NOVEDAD";
export const CAUSAL_ARMADO_NOVEDAD = "ARMADO CON NOVEDAD";
export const CAUSALES = [CAUSAL_CANCELA, CAUSAL_NO_ARMADO, CAUSAL_ARMADO_NOVEDAD];
// Causales que se auditan: las marcadas en Maestros → Causales. Las tres de siempre se auditan mientras no se desmarquen allá.
export function causalesAuditables(maestro) {
  const porNombre = new Map((maestro || []).map((c) => [plano(c.name), c]));
  const base = CAUSALES.filter((c) => (porNombre.get(c) || {}).aplicaAuditoria !== false);
  const otras = [...porNombre].filter(([k, c]) => c.aplicaAuditoria === true && !CAUSALES.includes(k)).map(([k]) => k).sort((a, b) => a.localeCompare(b, "es"));
  return [...base, ...otras];
}
// Qué causal auditada es la de un cierre de Extreme: primero por nombre exacto y, para las tres de siempre, también si la contiene.
export const causalDe = (causal, lista = CAUSALES) => { const p = plano(causal); return lista.find((c) => c === p) || CAUSALES.find((c) => p.includes(c)) || null; };
export const DIAS_ALERTA = 30; // las alertas sin leer se muestran hasta este número de días
export const esCancelaCliente = (causal) => plano(causal).includes("CLIENTE CANCELA");

async function leerTodo(armar) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await armar().range(start, start + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Filas del reporte de Extreme con una causal, por el día del cierre.
async function cargarPorCausal(causal, { from, to }, lista = CAUSALES, nombre = causal) {
  // Se busca por el nombre del maestro y por su versión sin tildes, por si Extreme la trae de la otra forma.
  const variantes = [...new Set([String(nombre).trim().toLowerCase(), causal.toLowerCase()])];
  const porId = new Map();
  for (const v of variantes) {
    const filas = await leerTodo(() => {
      let q = supabase.from("cierre_extreme").select("servicio,codigo,clave,unidad,closed_day,closed_hour,technician_id,tecnico,coordinador,departamento,municipio,estado,causal,loaded_at").ilike("causal", `%${v}%`).order("closed_day", { ascending: false }).order("id");
      if (from) q = q.gte("closed_day", from);
      if (to) q = q.lte("closed_day", to);
      return q;
    });
    filas.forEach((r) => porId.set(`${r.clave}|${r.unidad}`, r));
  }
  return [...porId.values()].filter((r) => causalDe(r.causal, lista) === causal);
}
// Solo cliente cancela (cola de Gestión telefónica).
export const cargarCancelados = (rango) => cargarPorCausal(CAUSAL_CANCELA, rango);
// Todas las causales que se auditan (pantalla de Monitoreos → Auditorías).
export async function cargarAuditables(rango, maestro) {
  const lista = causalesAuditables(maestro);
  const nombres = new Map((maestro || []).map((c) => [plano(c.name), c.name]));
  return (await Promise.all(lista.map((c) => cargarPorCausal(c, rango, lista, nombres.get(c) || c)))).flat();
}

// Un mismo servicio puede tener el mismo día una cancelación y una novedad: cada causal se audita por aparte.
export const llaveDe = (servicio, dia, causal) => `${servicio}|${String(dia || "").slice(0, 10)}${causal && causal !== CAUSAL_CANCELA ? `|${causal}` : ""}`;

// Una auditoría por servicio y día de cierre (el reporte trae una fila por producto).
export function agruparCancelados(filas, lista = CAUSALES) {
  const m = new Map();
  (filas || []).forEach((r) => {
    const tipo = causalDe(r.causal, lista) || CAUSAL_CANCELA;
    const k = llaveDe(r.servicio, r.closed_day, tipo);
    const g = m.get(k) || { llave: k, tipo, servicio: String(r.servicio), dia: String(r.closed_day || "").slice(0, 10), hora: null, technician_id: null, tecnico: "", coordinador: "", departamento: "", ciudad: "", causal: r.causal, codigos: [], unidades: 0 };
    g.unidades++;
    if (r.loaded_at && (!g.cargado || r.loaded_at < g.cargado)) g.cargado = r.loaded_at; // cuándo entró con el reporte de Extreme
    if (r.codigo && !g.codigos.includes(String(r.codigo))) g.codigos.push(String(r.codigo));
    g.technician_id = g.technician_id || r.technician_id || null;
    g.tecnico = g.tecnico || r.tecnico || "";
    g.coordinador = g.coordinador || r.coordinador || "";
    g.departamento = g.departamento || r.departamento || "";
    g.ciudad = g.ciudad || r.municipio || "";
    if (r.closed_hour !== null && r.closed_hour !== undefined) g.hora = g.hora === null ? r.closed_hour : Math.max(g.hora, r.closed_hour);
    m.set(k, g);
  });
  return [...m.values()];
}

const datoVacio = () => ({ cliente: "", telefono: "", direccion: "", barrio: "", ciudad: "", departamento: "", diagnostico: "", productos: {}, tiposArmado: [], diaTipo: "" });
const agregarTipo = (d, v) => { const t = String(v || "").trim(); if (t && !d.tiposArmado.includes(t)) d.tiposArmado.push(t); };
const completar = (d, nuevo) => { Object.keys(nuevo).forEach((k) => { if (!d[k] && nuevo[k]) d[k] = nuevo[k]; }); };

// Cliente, teléfono, dirección, nombres de producto y TIPOARMADO (el reporte guardado no los trae): primero lo que está en Carga y, para lo que falte, el Histórico de asignación.
// Devuelve Map(servicio → { cliente, telefono, direccion, barrio, ciudad, departamento, diagnostico, productos: { codigo: nombre }, tiposArmado }).
export async function datosDeClientes(servicios, enCarga) {
  const pedidos = new Set((servicios || []).map(String));
  const out = new Map([...pedidos].map((s) => [s, datoVacio()]));
  (enCarga || []).forEach((s) => {
    const k = String(s.servicioExterno || "");
    if (!pedidos.has(k) || (s.asig && s.asig.anulada)) return;
    const a = s.asig || {}, d = out.get(k);
    completar(d, { cliente: s.clienteNombre || a.cliente, telefono: a.telefono, direccion: s.direccion || a.direccion, barrio: a.barrio, ciudad: s.ciudadExterna || a.ciudad, departamento: s.departamentoExterno || a.depto, diagnostico: s.diagnostico });
    if (s.productoExternoCodigo && s.productoExternoNombre) d.productos[String(s.productoExternoCodigo)] = s.productoExternoNombre;
    agregarTipo(d, a.tipoArmado);
  });
  const faltan = [...pedidos].filter((k) => { const d = out.get(k); return !d.cliente || !d.telefono || !Object.keys(d.productos).length || !d.tiposArmado.length; });
  const iTel = CSV_CARGA_HEADERS.indexOf("TELEFONO"), iTipo = CSV_CARGA_HEADERS.indexOf("TIPOARMADO");
  for (let i = 0; i < faltan.length; i += 100) {
    const filas = await leerTodo(() => supabase.from("assignment_history").select("id,day,servicio,codigo,producto,cliente,direccion,ciudad,barrio,departamento,diagnostico,fila_csv").in("servicio", faltan.slice(i, i + 100)).order("day", { ascending: false }).order("id"));
    filas.forEach((h) => {
      const d = out.get(String(h.servicio));
      if (!d) return;
      completar(d, { cliente: h.cliente, telefono: Array.isArray(h.fila_csv) && iTel >= 0 ? String(h.fila_csv[iTel] || "") : "", direccion: h.direccion, barrio: h.barrio, ciudad: h.ciudad, departamento: h.departamento, diagnostico: h.diagnostico });
      if (h.codigo && h.producto && !d.productos[String(h.codigo)]) d.productos[String(h.codigo)] = h.producto;
      // Si en Carga no está, vale el del día más reciente del histórico que lo traiga (sin mezclarlo con visitas anteriores).
      const tipo = Array.isArray(h.fila_csv) && iTipo >= 0 ? String(h.fila_csv[iTipo] || "").trim() : "";
      if (tipo && (d.diaTipo ? d.diaTipo === h.day : !d.tiposArmado.length)) { d.diaTipo = h.day; agregarTipo(d, tipo); }
    });
  }
  return out;
}

/* ------------------------------ Auditorías ------------------------------ */

export async function cargarAuditorias({ from }) {
  return leerTodo(() => {
    let q = supabase.from("cancel_audits").select("*").order("created_at", { ascending: false }).order("id");
    if (from) q = q.gte("fecha_cierre", from);
    return q;
  });
}

const porFecha = (a, b) => String(a.created_at).localeCompare(String(b.created_at));

// Cada servicio cancelado con los datos del cliente, los nombres de sus productos y cómo va su auditoría.
export function completarCancelados(grupos, clientes, auditorias) {
  const porLlave = new Map();
  (auditorias || []).forEach((x) => { const k = llaveDe(x.servicio, x.fecha_cierre, x.causal); if (!porLlave.has(k)) porLlave.set(k, []); porLlave.get(k).push(x); });
  return grupos.map((g) => {
    const c = clientes.get(g.servicio) || { productos: {} };
    const productos = g.codigos.map((x) => c.productos[x] || x);
    return { ...g, cliente: c.cliente || "", telefono: c.telefono || "", direccion: c.direccion || "", barrio: c.barrio || "", ciudad: g.ciudad || c.ciudad || "", departamento: g.departamento || c.departamento || "", diagnostico: c.diagnostico || "", productos, tipoArmado: (c.tiposArmado || []).join(" · "), est: estadoAuditoria(porLlave.get(g.llave)) };
  });
}

// Estado de un servicio según sus llamadas: manda la última respuesta concluyente (un "No contesta" posterior no la borra).
export function estadoAuditoria(lista) {
  const ord = [...(lista || [])].sort(porFecha);
  const concluyentes = ord.filter((x) => x.resultado !== "No contesta");
  const ultima = concluyentes.length ? concluyentes[concluyentes.length - 1] : ord[ord.length - 1] || null;
  return { estado: ultima ? ultima.resultado : "Por llamar", intentos: ord.filter((x) => x.resultado === "No contesta").length, ultima, historial: ord };
}

export async function registrarAuditoria(fila) {
  const { data, error } = await supabase.from("cancel_audits").insert(fila).select().single();
  if (error) throw new Error(error.message);
  return data;
}

// Alertas: los servicios cuya última respuesta concluyente es que canceló el técnico o que el cliente no confirma la novedad (si luego se corrige, la alerta desaparece).
// Se decide por el resultado y no por la columna "alerta", que la base de datos solo marca para "Técnico canceló" (sql/84).
export function alertasVigentes(auditorias) {
  const m = new Map();
  (auditorias || []).forEach((a) => { const k = llaveDe(a.servicio, a.fecha_cierre, a.causal); if (!m.has(k)) m.set(k, []); m.get(k).push(a); });
  const out = [];
  m.forEach((lista) => { const { ultima, estado } = estadoAuditoria(lista); if (RESULTADOS_ALERTA.includes(estado)) out.push(ultima); });
  return out.sort((a, b) => porFecha(b, a));
}

export async function cargarAlertas({ userId }) {
  const desde = new Date(Date.now() - DIAS_ALERTA * 864e5).toISOString();
  const recientes = await supabase.from("cancel_audits").select("*").in("resultado", RESULTADOS_ALERTA).gte("created_at", desde).order("created_at", { ascending: false }).range(0, 199);
  if (recientes.error) throw new Error(recientes.error.message);
  const servicios = [...new Set((recientes.data || []).map((a) => String(a.servicio)))];
  if (!servicios.length) return [];
  const [todas, leidas] = await Promise.all([
    leerTodo(() => supabase.from("cancel_audits").select("*").in("servicio", servicios).order("created_at").order("id")),
    supabase.from("cancel_audit_alert_reads").select("audit_id").eq("user_id", userId).range(0, 999),
  ]);
  const vistas = new Set(((leidas && leidas.data) || []).map((r) => r.audit_id));
  return alertasVigentes(todas).filter((a) => String(a.created_at) >= desde).map((a) => ({ ...a, leida: vistas.has(a.id) }));
}

export async function marcarAlertas(ids, userId) {
  if (!ids.length) return;
  const { error } = await supabase.from("cancel_audit_alert_reads").upsert(ids.map((id) => ({ audit_id: id, user_id: userId })), { onConflict: "audit_id,user_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}
