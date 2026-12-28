// Leads → «Consulta su servicio»: el cliente de Jamar pregunta por la ruta o la hora. Busca en los servicios ya cargados; para la causal y el diagnóstico
// de uno que ya pasó, lee además su registro del histórico (no guarda nada).
import { normDoc } from "./cliente";
import { supabase } from "./supabaseClient";

const digitos = (s) => String(s ?? "").replace(/\D/g, "");
const fechaDe = (s) => String(s.date || "").slice(0, 10);
const anulado = (s) => !!(s.asig && (s.asig.anulada || s.asig.cancelada));
const delCliente = (s) => !!(s && s.servicioExterno && s.asig && s.asig.origen !== "Almacén");

// Por la cédula del comprador, el número del servicio o el teléfono que quedó en la base.
function coincide(s, texto) {
  const doc = normDoc(texto), num = digitos(texto);
  if (normDoc(s.asig.clienteId) === doc || normDoc(s.servicioExterno) === doc) return true;
  return num.length >= 10 && digitos(s.asig.telefono).includes(num.slice(-10));
}

// Posición de la visita en la ruta del técnico ese día; null si la ruta no tiene orden.
function enRuta(services, s) {
  if (!s.technicianId || s.rutaOrden == null) return null;
  const orden = new Map();
  services.filter((x) => delCliente(x) && !anulado(x) && x.technicianId === s.technicianId && fechaDe(x) === fechaDe(s))
    .forEach((x) => orden.set(String(x.servicioExterno), Math.min(orden.get(String(x.servicioExterno)) ?? 9999, x.rutaOrden ?? 9999)));
  const lista = [...orden.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  return { n: lista.indexOf(String(s.servicioExterno)) + 1, total: lista.length };
}

// Causales y diagnósticos de unos registros, sin repetir. PENDIENTE no es una causal que se le diga al cliente (es lo que está sin auditar).
const unicos = (lista) => [...new Set(lista.map((x) => String(x || "").replace(/\s*[\r\n]+\s*/g, " ").trim()).filter(Boolean))];
const cierreDe = (registros, causalDe, diagDe) => ({
  causal: unicos(registros.map(causalDe)).filter((c) => c.toUpperCase() !== "PENDIENTE").join(" / "),
  diagnostico: unicos(registros.map(diagDe)).join(" / "),
});

// Lo que dice el mensaje de un servicio que ya pasó: la causal y el diagnóstico; si no tiene ninguno, su estado.
export function detalleCierre({ causal, diagnostico, etiqueta }) {
  const diag = String(diagnostico || "").replace(/[\s.]+$/, "");
  const partes = [causal && `causal «${causal}»`, diag && `diagnóstico: ${diag}`].filter(Boolean);
  return `con ${partes.length ? partes.join(" y ") : `estado «${etiqueta}»`}`;
}

// El histórico es el registro oficial del cierre (ahí quedan las correcciones, y el de lo que volvió a pendientes). El del día consultado; si no hay, el último.
export async function cierreDelHistorico(servicio, fecha) {
  const { data, error } = await supabase.from("assignment_history").select("day,causal_auditada,causal_extreme,diagnostico,anulado").eq("servicio", String(servicio));
  if (error) throw new Error(error.message);
  const vivos = (data || []).filter((r) => !r.anulado);
  const dia = vivos.some((r) => r.day === fecha) ? fecha : vivos.map((r) => r.day).sort().at(-1);
  return cierreDe(vivos.filter((r) => r.day === dia), (r) => r.causal_auditada || r.causal_extreme, (r) => r.diagnostico);
}

// tipo: "programado" (con técnico, hoy o después), "pendiente" (sin técnico todavía) u "otro" (pasado, realizado, cancelado...).
function estadoDelGrupo(registros, fecha, hoy) {
  if (registros.every(anulado)) return { tipo: "otro", etiqueta: "Cancelado" };
  const vivos = registros.filter((s) => !anulado(s));
  const g = vivos.map((s) => s.estadoGestion || "Realizado");
  if (fecha >= hoy && vivos.some((s) => s.estadoGestion === "En gestión" && s.technicianId)) return { tipo: "programado", etiqueta: "Programado" };
  if (fecha >= hoy && g.some((x) => x === "Pendiente" || x === "En gestión")) return { tipo: "pendiente", etiqueta: "Pendiente de asignar técnico" };
  return { tipo: "otro", etiqueta: g[0] === "Pendiente" ? "Pendiente de reprogramar" : g[0] };
}

// Una tarjeta por servicio y día: primero lo que viene (de la fecha más cercana en adelante) y después lo pasado.
export function buscarServicios(services, texto, technicians = [], hoy) {
  if (digitos(texto).length < 5) return [];
  const todos = services || [];
  const claves = new Set(todos.filter((s) => delCliente(s) && coincide(s, texto)).map((s) => `${s.servicioExterno}|${fechaDe(s)}`));
  const grupos = new Map();
  todos.filter(delCliente).forEach((s) => {
    const k = `${s.servicioExterno}|${fechaDe(s)}`;
    if (claves.has(k)) grupos.set(k, [...(grupos.get(k) || []), s]);
  });
  const nombreTec = Object.fromEntries((technicians || []).map((t) => [t.id, t.name]));
  return [...grupos.entries()].map(([clave, registros]) => {
    const fecha = fechaDe(registros[0]);
    const vivos = registros.filter((s) => !anulado(s));
    const base = vivos.find((s) => s.technicianId) || vivos[0] || registros[0], a = base.asig || {};
    const productos = new Map();
    (vivos.length ? vivos : registros).forEach((s) => {
      const n = s.productoExternoNombre || s.asig.producto || "-";
      productos.set(n, (productos.get(n) || 0) + Math.max(1, Math.round(Number(s.quantity) || 1)));
    });
    return {
      clave, servicio: String(base.servicioExterno), fecha, ...estadoDelGrupo(registros, fecha, hoy),
      empresa: a.empresa || "JAMAR", ciudad: base.ciudadExterna || a.ciudad || "", depto: base.departamentoExterno || a.depto || "",
      productos: [...productos.entries()].map(([nombre, n]) => (n > 1 ? `${n}x ${nombre}` : nombre)).join(", "),
      tecnico: nombreTec[base.technicianId] || "", ruta: enRuta(todos, base),
      ...cierreDe(vivos.length ? vivos : registros, (s) => s.causalAuditada || s.causalExtreme, (s) => s.diagnostico),
    };
  }).sort((x, y) => (x.fecha >= hoy) !== (y.fecha >= hoy) ? (x.fecha >= hoy ? -1 : 1) : x.fecha >= hoy ? x.fecha.localeCompare(y.fecha) : y.fecha.localeCompare(x.fecha));
}

// Qué hay cargado de hoy en adelante, por fecha y departamento: si falta el del cliente, todavía no se ha subido su base.
export function cargados(services, hoy) {
  const porFecha = new Map();
  (services || []).filter((s) => delCliente(s) && !anulado(s) && fechaDe(s) >= hoy).forEach((s) => {
    const deptos = porFecha.get(fechaDe(s)) || new Map();
    const d = s.departamentoExterno || s.asig.depto || "SIN DEPARTAMENTO";
    deptos.set(d, (deptos.get(d) || new Set()).add(String(s.servicioExterno)));
    porFecha.set(fechaDe(s), deptos);
  });
  return [...porFecha.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 2)
    .map(([fecha, deptos]) => ({ fecha, deptos: [...deptos.entries()].sort((a, b) => a[0].localeCompare(b[0], "es")).map(([d, set]) => `${d} (${set.size})`).join(", ") }));
}
