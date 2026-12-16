// Cálculos del reporte de llamadas y gestiones (Reportes → Operación del día). Sin acceso a la base: recibe las filas ya leídas.
import { diasEntre, sumarDias } from "../tablero/tableroVentas";

// El color va con el proceso (no cambia al filtrar).
export const PROCESOS = [
  { key: "tv", nombre: "Instalación de TV", corto: "Inst. TV", color: "#257de0" },
  { key: "cancela", nombre: "Auditoría: cliente cancela", corto: "Cancelados", color: "#f47230" },
  { key: "noArmado", nombre: "Auditoría: no armado por novedad", corto: "No armado", color: "#00b894" },
  { key: "armadoNovedad", nombre: "Auditoría: armado con novedad", corto: "Armado c/ novedad", color: "#f2a600" },
  { key: "audTv", nombre: "Auditoría a gestión de TV", corto: "Aud. TV", color: "#ee7fac" },
  { key: "otras", nombre: "Auditoría: otras causales", corto: "Otras causales", color: "#8b5cf6", opcional: true }, // solo se muestra si hay
];
export const nombreProceso = (key) => (PROCESOS.find((p) => p.key === key) || {}).nombre || key;
// Las auditorías anteriores a sql/104 no traen causal: eran todas de cliente cancela.
const POR_CAUSAL = { "CLIENTE CANCELA": "cancela", "NO ARMADO POR NOVEDAD": "noArmado", "ARMADO CON NOVEDAD": "armadoNovedad" };

// Fecha y hora de Colombia (UTC-5, sin horario de verano) de una marca de tiempo: una llamada de las 9 p. m. es de ese día, aunque en UTC ya sea el siguiente.
export function momento(ts) {
  const t = Date.parse(ts);
  if (Number.isNaN(t)) return null;
  const iso = new Date(t - 5 * 3600e3).toISOString();
  return { dia: iso.slice(0, 10), hora: Number(iso.slice(11, 13)), hhmm: iso.slice(11, 16) };
}
export const hoyColombia = () => momento(new Date().toISOString()).dia;

// Las tres fuentes en una sola lista de gestiones: { id, proceso, dia, hora, hhmm, usuario, servicio, resultado, contesto }.
export function unificar({ llamadasTv = [], auditorias = [], auditoriasTv = [], nombres = {} }) {
  const out = [];
  const poner = (proceso, id, ts, usuario, servicio, resultado, contesto) => {
    const m = momento(ts);
    if (m) out.push({ id: `${proceso}|${id}`, proceso, ...m, usuario: usuario || "Sin usuario", servicio: String(servicio || ""), resultado, contesto });
  };
  llamadasTv.forEach((c) => poner("tv", c.id, c.called_at, nombres[c.gestor_id], c.servicio, c.decision ? `${c.resultado} → ${c.decision}` : c.resultado, c.resultado === "Contactado"));
  auditorias.forEach((a) => poner(a.causal ? POR_CAUSAL[a.causal] || "otras" : "cancela", a.id, a.created_at, nombres[a.created_by] || a.created_by_name, a.servicio, a.resultado, a.resultado !== "No contesta"));
  auditoriasTv.forEach((a) => poner("audTv", a.id, a.created_at, nombres[a.created_by] || a.created_by_name, a.servicio, a.resultado, a.resultado !== "No contesta"));
  return out;
}

export const filtrar = (lista, { desde, hasta, proceso = "", usuario = "" }) =>
  lista.filter((g) => g.dia >= desde && g.dia <= hasta && (!proceso || g.proceso === proceso) && (!usuario || g.usuario === usuario));

export function resumen(lista) {
  const contestaron = lista.filter((g) => g.contesto).length;
  const dias = new Set(lista.map((g) => g.dia)).size;
  return {
    total: lista.length, contestaron, noContestaron: lista.length - contestaron, tasa: lista.length ? contestaron / lista.length : null,
    servicios: new Set(lista.map((g) => g.servicio)).size, usuarios: new Set(lista.map((g) => g.usuario)).size, dias, promedioDia: dias ? lista.length / dias : null,
  };
}

export function porProceso(lista) {
  return PROCESOS.map((p) => ({ ...p, ...resumen(lista.filter((g) => g.proceso === p.key)) }));
}

const conteos = (lista) => Object.fromEntries(PROCESOS.map((p) => [p.key, lista.filter((g) => g.proceso === p.key).length]));
const agrupar = (lista, clave) => {
  const m = new Map();
  lista.forEach((g) => { const k = clave(g); if (!m.has(k)) m.set(k, []); m.get(k).push(g); });
  return m;
};

export function porUsuario(lista) {
  return [...agrupar(lista, (g) => g.usuario)].map(([usuario, l]) => ({ usuario, ...conteos(l), ...resumen(l) }))
    .sort((a, b) => b.total - a.total || a.usuario.localeCompare(b.usuario, "es"));
}

// Para la gráfica: un punto por día (con los días en cero) o por mes si el período pasa de dos meses.
export function serie(lista, desde, hasta) {
  const n = diasEntre(desde, hasta);
  const porMes = n > 62;
  const clave = (d) => (porMes ? d.slice(0, 7) : d);
  const m = new Map();
  for (let i = 0; i < n; i++) m.set(clave(sumarDias(desde, i)), []);
  lista.forEach((g) => { const l = m.get(clave(g.dia)); if (l) l.push(g); });
  return [...m].map(([k, l]) => ({ clave: k, ...conteos(l), total: l.length }));
}

export function porDia(lista) {
  return [...agrupar(lista, (g) => g.dia)].map(([dia, l]) => ({ dia, ...conteos(l), ...resumen(l) })).sort((a, b) => b.dia.localeCompare(a.dia));
}
export function porDiaUsuario(lista) {
  return [...agrupar(lista, (g) => `${g.dia}|${g.usuario}`)].map(([, l]) => ({ dia: l[0].dia, usuario: l[0].usuario, ...conteos(l), ...resumen(l) }))
    .sort((a, b) => b.dia.localeCompare(a.dia) || a.usuario.localeCompare(b.usuario, "es"));
}

// Gestiones por hora del día, de la primera a la última hora con movimiento.
export function porHora(lista) {
  if (!lista.length) return [];
  const horas = lista.map((g) => g.hora);
  const out = [];
  for (let h = Math.min(...horas); h <= Math.max(...horas); h++) {
    const l = lista.filter((g) => g.hora === h);
    out.push({ hora: h, etiqueta: `${h % 12 || 12} ${h < 12 ? "a. m." : "p. m."}`, total: l.length, contestaron: l.filter((g) => g.contesto).length });
  }
  return out;
}
