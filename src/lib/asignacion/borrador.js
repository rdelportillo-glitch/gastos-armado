// Borradores del paso 3 de Asignación (SQL 91). Se guarda solo lo que se decidió, no una copia de los datos:
// una fila por fecha y alcance que cada autoguardado reemplaza, con copia inmediata en el equipo por si se va el internet.
import { supabase } from "../supabaseClient";
import * as E from "./engine.js";

const TABLA = "assignment_drafts";
const PREFIJO = "amg_borrador_asig:";

export const alcanceDe = ({ modo, coord, deptos }) => `${modo}|${coord}|${[...(deptos || [])].sort().join(",")}`;
export const textoAlcance = (d) => [d.modo === "almacen" ? "Armados en almacén" : "Servicios a domicilio", d.coord && d.coord !== "Todos" ? (d.coord === "__sin_coordinador" ? "sin coordinador" : d.coord) : "", (d.deptos || []).length ? d.deptos.join(", ") : "todos los departamentos"].filter(Boolean).join(" · ");
export const resumenDe = (d) => ({ total: (d.servicios || []).length, conTecnico: (d.servicios || []).filter((x) => x.t).length });

/* ------------------------------ Plan ⇄ borrador ------------------------------ */

export function extraer(plan, locks, contexto) {
  return {
    v: 1, ...contexto, locks,
    servicios: plan.services.map((s) => ({
      s: String(s.servicio), r: s.region ?? null, rm: s.rows.some((r) => r.regionManual) || undefined,
      t: s.tech || null, h: s.helpers && s.helpers.length ? s.helpers : undefined, m: s.motivoDev || undefined, o: s.tech ? s.orden : undefined,
      eq: s.team || undefined, sh: s.shares || undefined, ha: s.helperAviso || undefined, cr: s.cruce || undefined, rs: s.tech ? undefined : s.reason || undefined,
    })),
  };
}

// Pone sobre un plan recién armado (con los servicios de hoy) las decisiones guardadas. Lo que ya no está se ignora; lo nuevo queda sin asignar.
export function aplicar(plan, data, techs) {
  const clave = (s, r) => `${s}|${r ?? "X"}`;
  const porClave = new Map((data.servicios || []).map((x) => [clave(x.s, x.r), x]));
  const usados = new Set();
  const disponible = (nombre, region) => techs.some((t) => t.n === nombre && t.reg === region && (t.activo || t.estado === "Sede" || t.estado === "Almacén"));
  let nuevos = 0, sinSuTecnico = 0;
  const orden = new Map();
  plan.services.forEach((s) => {
    const g = porClave.get(clave(s.servicio, s.region)) || (data.servicios || []).find((x) => x.s === String(s.servicio) && !usados.has(x));
    if (!g) {
      nuevos++;
      Object.assign(s, { tech: null, helpers: [], team: false, shares: undefined, helperAviso: false, cruce: false, motivoDev: undefined, orden: null, reason: "Nuevo desde que se guardó: asígnalo" });
      return;
    }
    usados.add(g);
    const sigue = g.t && disponible(g.t, s.region);
    if (g.t && !sigue) sinSuTecnico++;
    Object.assign(s, {
      tech: sigue ? g.t : null, helpers: sigue ? (g.h || []).filter((h) => disponible(h, s.region)) : [], team: !!g.eq, shares: g.sh, helperAviso: !!g.ha, cruce: !!g.cr,
      motivoDev: g.m, orden: null, reason: sigue ? null : g.t ? `${g.t} ya no está disponible` : g.rs || "Quitado manualmente",
    });
    if (sigue && g.o) orden.set(s.id, g.o);
  });
  E.recompute(plan, techs);
  // El orden de ruta queda como estaba guardado.
  const porId = new Map(plan.services.map((s) => [s.id, s]));
  plan.techs.forEach((p) => {
    p.svcIds.sort((a, b) => (orden.get(a) ?? 999) - (orden.get(b) ?? 999));
    p.svcIds.forEach((id, i) => { porId.get(id).orden = i + 1; });
  });
  return { plan, nuevos, sinSuTecnico, yaNoEstan: (data.servicios || []).length - usados.size };
}

/* ------------------------------ Copia en el equipo ------------------------------ */

const llave = (fecha, alcance) => `${PREFIJO}${fecha}|${alcance}`;
const leerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const ponerLocal = (fila) => { try { localStorage.setItem(llave(fila.fecha, fila.alcance), JSON.stringify(fila)); } catch (e) { /* sin almacenamiento: queda solo la base */ } };
const quitarLocal = (fecha, alcance) => { try { localStorage.removeItem(llave(fecha, alcance)); } catch (e) { /* nada */ } };
const locales = () => {
  try { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIJO)).map(leerLocal).filter(Boolean); } catch (e) { return []; }
};

/* ------------------------------ Base de datos ------------------------------ */

let oyente = () => {};
export const escucharEstado = (fn) => { oyente = fn; return () => { oyente = () => {}; }; };

// Las escrituras van en fila para que una anterior nunca pise a una más nueva.
let cola = Promise.resolve();
const enFila = (fn) => { cola = cola.then(fn, fn); return cola; };

function subir(fecha, alcance) {
  return enFila(async () => {
    const fila = leerLocal(llave(fecha, alcance));
    if (!fila || !fila.pendiente) return true;
    // La versión guardada solo se envía si se guardó desde este equipo y aún no ha subido (para no pisar una más nueva de otro).
    const { pendiente, versionPendiente, plan_guardado, guardado_at, ...resto } = fila;
    const datos = versionPendiente ? { ...resto, plan_guardado, guardado_at } : resto;
    const payload = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined && v !== null));
    try {
      const { error } = await supabase.from(TABLA).upsert(payload, { onConflict: "fecha,alcance" });
      if (error) throw new Error(error.message);
    } catch (e) { oyente({ ok: false, error: e.message }); return false; }
    const ahora = leerLocal(llave(fecha, alcance));
    if (ahora && ahora.updated_at === fila.updated_at) ponerLocal({ ...ahora, pendiente: false, versionPendiente: false });
    oyente({ ok: true, hora: fila.updated_at });
    return true;
  });
}
export const subirPendientes = () => Promise.all(locales().filter((f) => f.pendiente).map((f) => subir(f.fecha, f.alcance)));

let espera = null;
function escribir(fecha, alcance, cambios, usuario, ya) {
  const antes = leerLocal(llave(fecha, alcance)) || { fecha, alcance };
  ponerLocal({ ...antes, ...cambios, versionPendiente: antes.versionPendiente || !!cambios.plan_guardado, updated_at: new Date().toISOString(), updated_by: usuario.id, updated_by_name: usuario.name || "", pendiente: true }); // en el equipo, de inmediato
  clearTimeout(espera);
  if (ya) return subir(fecha, alcance);
  espera = setTimeout(() => subir(fecha, alcance), 1200);
  return Promise.resolve(true);
}
export const autoguardar = (fecha, alcance, data, usuario) => escribir(fecha, alcance, { plan_auto: data }, usuario, false);
export const guardarVersion = (fecha, alcance, data, usuario) => escribir(fecha, alcance, { plan_auto: data, plan_guardado: data, guardado_at: new Date().toISOString() }, usuario, true);

export function borrar(fecha, alcance) {
  clearTimeout(espera);
  quitarLocal(fecha, alcance);
  return enFila(async () => {
    const { error } = await supabase.from(TABLA).delete().eq("fecha", fecha).eq("alcance", alcance);
    if (error) oyente({ ok: false, error: error.message });
  });
}

// Borradores desde una fecha: lo de la base más lo que haya en este equipo sin subir.
export async function listar(desde) {
  await cola;
  let remotas = null, error = "";
  try {
    const r = await supabase.from(TABLA).select("*").gte("fecha", desde);
    if (r.error) throw new Error(r.error.message);
    remotas = r.data || [];
  } catch (e) { error = e.message; }
  const m = new Map((remotas || []).map((f) => [`${f.fecha}|${f.alcance}`, f]));
  locales().filter((f) => f.fecha >= desde).forEach((f) => {
    const k = `${f.fecha}|${f.alcance}`, r = m.get(k);
    // Copia ya subida que ya no está en la base: otra persona la envió a Carga o la descartó.
    if (!f.pendiente && remotas && !r) { quitarLocal(f.fecha, f.alcance); return; }
    if (!r) m.set(k, f);
    else if (f.pendiente && String(f.updated_at) > String(r.updated_at)) {
      const { plan_guardado, guardado_at, ...resto } = f;
      m.set(k, { ...r, ...resto, ...(f.versionPendiente ? { plan_guardado, guardado_at } : {}) });
    }
  });
  const filas = [...m.values()].filter((f) => f.plan_auto || f.plan_guardado).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return { filas, error };
}

// Limpieza: los borradores de más de 7 días ya no sirven.
export async function limpiarViejos(hoy) {
  const d = new Date(hoy + "T12:00:00"); d.setDate(d.getDate() - 7);
  const limite = d.toISOString().slice(0, 10);
  locales().filter((f) => f.fecha < limite).forEach((f) => quitarLocal(f.fecha, f.alcance));
  try { await supabase.from(TABLA).delete().lt("fecha", limite); } catch (e) { /* se limpia otro día */ }
}
