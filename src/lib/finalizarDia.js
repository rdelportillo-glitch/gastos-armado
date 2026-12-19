// Cierre del día de Carga (Finalizar día): lo comparten el botón manual y el cierre automático de las 11:59 pm.
// Guarda en el histórico lo que pasó con cada servicio del día, archiva lo realizado y lo cancelado (salen de Carga) y devuelve a Pendientes lo no realizado.
import { supabase } from "./supabaseClient";
import { CSV_CARGA_HEADERS, filasCsvCarga, ordenarComoAsignacion as ordenarCsvCarga } from "./asignacion/csvCarga";
import { cargarValoresTv, sinCierreManual, calcularCierre } from "./asignacion/cierreColumnas";
import { buildSnapshot, saveSnapshot, fetchHistory, loadRegionInfo } from "./asignacion/history";
import { loadCoordinadores, cfgEfectiva, coordinadorDe } from "./coordinadores";
import { esFotoReprogramada, SIN_ASIGNAR_CAUSAL } from "./asignacion/reprogramar";
import { esPorAsignar } from "./asignacion/data";

// Registros activos de Carga (los que se pueden finalizar).
export const activosDeCarga = (services) => (services || []).filter((s) => s.servicioExterno && !s.finalizedAt && ["En gestión", "Realizado"].includes(s.estadoGestion || "Realizado"));

// Registros que siguen en Carga → Por asignar (Pendientes, sin técnico): al cerrar su día quedan en el histórico como SIN ASIGNAR.
export const sinAsignarDeCarga = (services) => (services || []).filter((s) => s.servicioExterno && !s.finalizedAt && esPorAsignar(s));

// Registro de Carga que está En gestión pero sin técnico ni causal (no es una devolución, que ya trae su motivo): al cerrar también es SIN ASIGNAR.
const vacio = (v) => !String(v || "").trim();
export const sinTecnicoNiCausal = (s) => s.estadoGestion === "En gestión" && !s.technicianId && vacio(s.tecnico2Nombre) && vacio(s.causalAuditada) && vacio(s.causalExtreme) && s.estadoExtreme !== "Realizado";

// Cómo se guarda en el histórico lo que se quedó sin asignar: igual que el SIN ASIGNAR que deja una reprogramación.
const comoSinAsignar = (s) => ({ ...s, estadoGestion: "En gestión", technicianId: null, tecnico2Nombre: SIN_ASIGNAR_CAUSAL, tecnico3Nombre: "", rutaOrden: null,
  estadoExtreme: "No realizado", causalExtreme: "", causalAuditada: SIN_ASIGNAR_CAUSAL, diagnostico: s.diagnostico || ["Quedó sin asignar al cierre del día", s.asig && s.asig.motivoSinTecnico].filter(Boolean).join(" · ") });

// Trae causal de Extreme y todavía no tiene causal auditada: no se cierra hasta auditarlo (si no, quedaría en el histórico con la causal auditada vacía).
export const faltaAuditar = (s) => !!String(s.causalExtreme || "").trim() && !String(s.causalAuditada || "").trim();

// Qué pasa con los registros de un día al finalizarlo. dayRows = lo que se cierra; retenidos = lo que se queda en Carga hasta auditarlo.
export function clasificarDia(services, day) {
  const activos = activosDeCarga(services);
  const delDia = activos.filter((s) => s.date === day);
  const cancelada = (s) => !!(s.asig && s.asig.cancelada);
  // Copia repetida que se canceló (Asignación → "Cancelar los duplicados"): no es un servicio real, no se guarda en el histórico (solo se archiva en Carga).
  const esDuplicado = (s) => cancelada(s) && /^duplicad/i.test(String((s.asig && s.asig.canceladaMotivo) || ""));
  const retenido = (s) => faltaAuditar(s) && !esDuplicado(s);
  const retenidos = delDia.filter(retenido);
  const porAsignar = sinAsignarDeCarga(services).filter((s) => s.date === day);
  const sinTecnico = delDia.filter((s) => sinTecnicoNiCausal(s) && !cancelada(s) && !esFotoReprogramada(s));
  const sinAsignar = [...porAsignar, ...sinTecnico]; // lo de Por asignar y lo que está en Carga sin técnico ni causal
  const dayRows = [...delDia.filter((s) => !retenido(s)), ...porAsignar];
  // La "foto" de un servicio reprogramado desde Por asignar: se archiva como No realizado; el servicio ya está pendiente en su fecha nueva.
  const reprogramados = dayRows.filter((s) => esFotoReprogramada(s) && !cancelada(s));
  return {
    activos, dayRows, retenidos, esDuplicado, reprogramados, sinAsignar,
    realizados: dayRows.filter((s) => (s.estadoGestion || "Realizado") === "Realizado" && !cancelada(s)),
    cancelados: dayRows.filter((s) => cancelada(s)), // cancelados (Jamar, preventiva o duplicados): se archivan, no vuelven a pendientes
    noRealizados: dayRows.filter((s) => s.estadoGestion === "En gestión" && !cancelada(s) && !esFotoReprogramada(s) && !sinTecnicoNiCausal(s)),
  };
}

// Un día se puede cerrar en varias tandas (primero lo auditado, después lo que faltaba). Con lo que ya se guardó del día (previas):
// cada registro toma un puesto libre en el orden del CSV, dejando libres los de lo que sigue sin auditar, y no se repiten el valor de la TV
// ni el pago de Desplazamiento, que van una sola vez por servicio.
function sinTvYaGuardada(valorTvDe, previas) {
  const iTv = CSV_CARGA_HEADERS.indexOf("VALOR INSTALACION DE TV");
  const tiene = (r) => !r.anulado && ((r.valor_tv !== null && r.valor_tv !== undefined) || (Array.isArray(r.fila_csv) && String(r.fila_csv[iTv] ?? "") !== ""));
  const ya = new Set(previas.filter(tiene).map((r) => String(r.servicio)));
  return (s) => (ya.has(String(s.servicioExterno)) ? "" : valorTvDe(s));
}

function filasDeLaTanda({ paraHistorico, retenidos, previas, technicians, causales, valorTvDe, regionLabelDe, coordDe }) {
  const techById = Object.fromEntries(technicians.map((t) => [t.id, t]));
  const cierran = new Set(paraHistorico.map((s) => s.id));
  const todos = ordenarCsvCarga([...paraHistorico, ...retenidos], techById);
  const ocupados = new Set(previas.filter((r) => r.csv_orden !== null && r.csv_orden !== undefined).map((r) => Number(r.csv_orden)));
  const libres = [];
  for (let n = 0; libres.length < todos.length; n++) if (!ocupados.has(n)) libres.push(n);
  const puesto = new Map(todos.map((s, i) => [s.id, libres[i]]));
  const ordenados = todos.filter((s) => cierran.has(s.id));
  const filas = filasCsvCarga({ registros: ordenados, technicians, causales, valorTvDe, regionLabelDe, coordDe });
  const col = (h) => CSV_CARGA_HEADERS.indexOf(h);
  const iServ = col("SERVICIO"), iTec = col("TECNICO"), iPago = col("TIPO DE PAGO");
  const esDesplazamiento = (v) => String(v || "").trim().toUpperCase() === "DESPLAZAMIENTO";
  const guardadas = previas.filter((r) => !r.anulado && Array.isArray(r.fila_csv)).map((r) => r.fila_csv);
  const conDesplazamiento = new Set(guardadas.filter((f) => esDesplazamiento(f[iPago])).map((f) => `${f[iServ]}|${f[iTec]}`));
  return new Map(ordenados.map((s, k) => {
    const fila = filas[k].map((v, i) => (i === iPago && esDesplazamiento(v) && conDesplazamiento.has(`${filas[k][iServ]}|${filas[k][iTec]}`) ? "" : v));
    return [s.id, { fila_csv: fila, csv_orden: puesto.get(s.id) }];
  }));
}

// Ejecuta el cierre de un día. Devuelve { ok, realizados, noRealizados, cancelados, retenidos }; ok=false si no se pudo actualizar Carga (el histórico ya quedó guardado y se puede repetir sin duplicar).
// Lo que tiene causal de Extreme sin auditar no se toca (retenidos). Lanza un Error si falla antes (por ejemplo, el histórico). automatico=true lo deja anotado en la auditoría.
export async function finalizarDiaCarga({ db, day, session, persist, addAudit, regionOfService, regionLabel, coordDe, automatico = false }) {
  const { dayRows, retenidos, esDuplicado, realizados, cancelados, noRealizados, reprogramados, sinAsignar } = clasificarDia(db.services, day);
  const resumen = { realizados: realizados.length, noRealizados: noRealizados.length, cancelados: cancelados.length, retenidos: retenidos.length, reprogramados: reprogramados.length, sinAsignar: sinAsignar.length };
  if (!dayRows.length) return { ok: true, ...resumen };
  const idsSinAsignar = new Set(sinAsignar.map((s) => s.id));
  const paraHistorico = dayRows.filter((s) => !esDuplicado(s)).map((s) => (idsSinAsignar.has(s.id) ? comoSinAsignar(s) : s));
  const ids = new Set(dayRows.map((s) => s.id));
  const previas = (await fetchHistory({ from: day, to: day, incluirAnulados: true })).filter((r) => !ids.has(r.service_id));
  const valorTvDe = sinTvYaGuardada(await cargarValoresTv(paraHistorico), previas);
  // Se guarda también la fila completa del CSV de Carga (con su orden), para que el CSV del histórico sea igual al de Carga.
  const extra = filasDeLaTanda({ paraHistorico, retenidos, previas, technicians: db.technicians, causales: db.causales, valorTvDe, regionLabelDe: (s) => regionLabel(regionOfService(s)), coordDe });
  // La causal auditada nunca queda vacía en el histórico: lo que se cierra sin auditar (realizado o no) queda PENDIENTE, en la fila y en su CSV.
  const pendSinCausal = new Set(paraHistorico.filter((s) => vacio(s.causalAuditada)).map((s) => s.id));
  const idxCausalAud = CSV_CARGA_HEADERS.indexOf("Causal auditada");
  const idxArmado = CSV_CARGA_HEADERS.indexOf("ARMADO?");
  const regDe = new Map(paraHistorico.map((s) => [s.id, s]));
  await saveSnapshot(buildSnapshot(paraHistorico, db.technicians, regionOfService, session, valorTvDe).map((r) => {
    const x = { ...r, ...(extra.get(r.service_id) || {}) };
    if (!pendSinCausal.has(r.service_id) || x.tipo === "Armado en almacén") return x;
    // Con la causal PENDIENTE, ARMADO? también dice PENDIENTE (CANCELADOS si es una devolución): se calcula igual que al auditar a mano, no se deja vacío.
    const armado = calcularCierre({ ...regDe.get(r.service_id), causalAuditada: "PENDIENTE" }, "").armado || "PENDIENTE";
    return { ...x, causal_auditada: "PENDIENTE", armado,
      fila_csv: Array.isArray(x.fila_csv) && idxCausalAud >= 0 ? x.fila_csv.map((v, i) => (i === idxCausalAud ? "PENDIENTE" : i === idxArmado ? armado : v)) : x.fila_csv };
  }));
  const now = new Date().toISOString();
  const services = db.services.map((s) => {
    if (!ids.has(s.id)) return s;
    // Lo realizado, lo cancelado y lo reprogramado se archiva; lo demás no realizado vuelve a pendientes.
    if ((s.estadoGestion || "Realizado") === "Realizado" || (s.asig && s.asig.cancelada) || esFotoReprogramada(s)) return { ...s, finalizedAt: now, finalizedBy: session.id };
    const pendiente = { ...s, estadoGestion: "Pendiente", technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoExtreme: "", causalExtreme: "", diagnostico: "", causalAuditada: "", asig: sinCierreManual(s.asig) };
    // Lo que quedó sin asignar sale de Por asignar (si estaba ahí) y entra a la próxima asignación aunque sea anterior a "Pendientes desde".
    if (!idsSinAsignar.has(s.id) || !s.asig) return pendiente;
    const { porAsignar, ...asig } = pendiente.asig;
    return { ...pendiente, asig: { ...asig, sinAsignarCierre: day } };
  });
  const ok = await persist(addAudit({ ...db, services }, { userId: session.id, action: automatico ? "Finalización automática del día (Carga, 11:59 pm)" : "Finalización del día (Carga)", record: day, oldValue: "-",
    newValue: `${realizados.length} realizados archivados en el histórico, ${noRealizados.length} no realizados vuelven a pendientes${cancelados.length ? `, ${cancelados.length} cancelados archivados` : ""}${reprogramados.length ? `, ${reprogramados.length} reprogramados archivados` : ""}${sinAsignar.length ? `, ${sinAsignar.length} sin asignar vuelven a pendientes` : ""}${retenidos.length ? `, ${retenidos.length} sin auditar se quedan en Carga` : ""}` }));
  return { ok, ...resumen };
}

/* ----------------------------- Cierre automático ----------------------------- */

export const HORA_CIERRE = { h: 23, m: 59 }; // 11:59 pm
export const DIAS_RECUPERABLES = 3; // al entrar, se recuperan los días cerrados sin finalizar de los últimos 3 días (cubre un fin de semana)
const KEY = "carga_cierre_auto";

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const hoyLocal = (ahora = new Date()) => iso(ahora);
export const sumarDias = (isoDia, n) => { const d = new Date(`${isoDia}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };

// Días que ya les tocó cerrarse y siguen con registros activos: los anteriores a hoy (hasta DIAS_RECUPERABLES atrás) y el de hoy si ya son las 11:59 pm.
export function diasPorCerrar(services, ahora = new Date()) {
  const hoy = hoyLocal(ahora);
  const pasoLaHora = ahora.getHours() > HORA_CIERRE.h || (ahora.getHours() === HORA_CIERRE.h && ahora.getMinutes() >= HORA_CIERRE.m);
  const desde = sumarDias(hoy, -DIAS_RECUPERABLES);
  const dias = new Set([...activosDeCarga(services), ...sinAsignarDeCarga(services)].map((s) => s.date).filter((d) => d && d >= desde && (d < hoy || (d === hoy && pasoLaHora))));
  return [...dias].sort();
}

// Interruptor del cierre automático (lo cambia el administrador en Carga). Sin configurar = activo.
export async function cargarCierreAuto() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return { activo: !(data && data.value && data.value.activo === false) };
}
export async function guardarCierreAuto(activo, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: KEY, value: { activo: !!activo }, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

// Reserva el cierre de un día para este navegador (así dos personas conectadas no lo ejecutan a la vez). false = otro ya lo hizo o lo está haciendo.
export async function reservarCierre(day) {
  const { data, error } = await supabase.rpc("claim_cierre_dia", { p_day: day });
  if (error) throw new Error(error.message);
  return data === true;
}
export async function terminarCierre(day, ok, detalle) {
  const { error } = await supabase.rpc("finish_cierre_dia", { p_day: day, p_ok: !!ok, p_detail: String(detalle || "").slice(0, 500) });
  if (error) throw new Error(error.message);
}

// Lo que necesita el cierre y vive en pantallas: región de cada servicio y su coordinador (por la región que lo atiende, como en Carga).
export async function contextoCierre(technicians) {
  const info = await loadRegionInfo();
  let ef = null;
  try { const r = await loadCoordinadores(); ef = cfgEfectiva(r.cfg, technicians); } catch (e) { /* sin coordinadores: el CSV sale sin coordinador */ }
  // Mismo rótulo de región que usa la pantalla de Carga para el CSV ("-" cuando no hay región).
  const regionLabel = (r) => (r === null || r === undefined ? "-" : `Región ${r}${info.nameOf[r] ? ` (${info.nameOf[r]})` : ""}`);
  return { regionOfService: info.regionOfService, regionLabel, coordDe: (d, s) => (ef ? coordinadorDe(ef, s ? info.deptoAtiende((s.asig && s.asig.depto) || d, info.regionOfService(s)) : d) || "" : "") };
}
