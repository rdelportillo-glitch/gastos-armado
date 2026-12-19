// Datos y reglas de negocio del módulo de Asignación (sin pantallas): maestros, técnicos del día,
// lectura de las bases, y conversión entre las filas del motor y los registros de "services".
import * as XLSX from "xlsx";
import { supabase } from "../supabaseClient";
import { fetchAll } from "../maestrosApi";
import * as E from "./engine.js";
import { buildMasters } from "./masters.js";
import { rowToService } from "../mapping";
import { esCambioDeTecnico, sinMarcaDevolucion } from "./cambioTecnico";

export const U = E.U;

// Motivos con los que se devuelve un servicio sin asignar (paso 3 de Asignación). El primero es el predeterminado.
export const MOTIVOS_DEVOLUCION = ["ALMACEN", "SOBRECARGA", "EMPAQUE COLCHONES", "CANCELACION EN PREVENTIVA"];
// "SIN ASIGNAR" no es devolución: el servicio queda Pendiente en la hoja "Por asignar" (Carga) y, si no se asigna en el día, entra solo a la siguiente asignación.
export const SIN_ASIGNAR = "SIN ASIGNAR";
export const OPCIONES_DEVOLVER = [...MOTIVOS_DEVOLUCION, SIN_ASIGNAR];
// La marca solo vale mientras el registro siga Pendiente con la misma fecha en que se dejó (si se reprograma o se vuelve a subir la base, deja de aplicar).
export const esPorAsignar = (s) => !!(s && s.asig && s.asig.porAsignar && s.asig.porAsignar === s.date && s.estadoGestion === "Pendiente" && !s.asig.cancelada && !s.asig.anulada && !s.asig.armadoAlmacen);
export const esArmadoEnAlmacen = (s) => !!(s && s.asig && s.asig.origen === "Almacén");
// Día anterior para "Pendientes desde"; si cae domingo se toma el sábado (para que el lunes entre lo del fin de semana).
export function diaAnterior(iso) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() - 1);
  if (d.getDay() === 0) d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Región que atiende el servicio: si el municipio está en el maestro de barrios en UNA sola región, es esa aunque el departamento sea de otra
// (Caucasia es de Antioquia y se visita desde Córdoba). Se respeta la zona o la región elegidas a mano.
export function regionAtencion(a, masters) {
  const actual = a && a.region !== undefined ? a.region : null;
  if (!a || a.regionManual || a.zonaVia === "manual" || !masters || !masters.idx || !masters.idx.regMunicipio) return actual;
  const r = masters.idx.regMunicipio.get(E.deaccent(U(a.ciudad)));
  return r !== undefined && Number.isFinite(Number(r)) ? Number(r) : actual;
}
// Departamento que atiende (para el filtro por coordinador): el del servicio, salvo que lo atienda la región de otro departamento.
export function deptoAtencion(a, masters) {
  const depto = (a && a.depto) || "";
  const r = regionAtencion(a, masters);
  if (r === null || r === undefined || !masters || !masters.M || masters.M.region[E.deaccent(U(depto))] === r) return depto;
  const ab = (masters.abbreviations || []).find((x) => x.level === "MUNICIPIO" && x.region_id === r);
  return ab ? ab.name : depto;
}

/* ------------------------------ Maestros ------------------------------ */

let mastersPromise = null;
export function invalidateMasters() { mastersPromise = null; }

// Zonas, barrios, productos y complejidad desde Supabase, ya en el formato del motor.
// Se cachea en memoria: son ~13.000 filas y no cambian durante la sesión.
export function loadMasters() {
  if (!mastersPromise) {
    mastersPromise = (async () => {
      const [abbreviations, zones, nbh, products, complexity, cityCodes] = await Promise.all([
        fetchAll("geo_abbreviations", "*", "abbr"),
        fetchAll("geo_zones", "id,name,latitude,longitude,zone_id,cluster,region,compatibility,zone_type,dept_abbr,distance_km,travel_time,active", "id"),
        fetchAll("geo_neighborhoods", "city,neighborhood,region,zone_type,zone_id,active", "id"),
        fetchAll("assembly_products", "code,name,minutes,persons,line,subline,active", "id"),
        fetchAll("assembly_complexity", "line,subline,complexity,embeddable", "id"),
        // Si aún no se corrió el SQL de códigos de municipio, se usa la lista base del código.
        fetchAll("geo_city_codes", "dept_code,city_code,city_name,active", "id").catch(() => []),
      ]);
      const nameById = new Map(zones.map((z) => [z.id, z.name]));
      const neighborhoods = nbh.map((n) => ({ ...n, zoneName: nameById.get(n.zone_id) })).filter((n) => n.zoneName);
      const M = buildMasters({ abbreviations, zones, neighborhoods, products, complexity, cityCodes });
      return { M, idx: E.buildIndex(M), abbreviations, neighborhoods: nbh, counts: { zonas: zones.length, barrios: nbh.length, productos: products.length, complejidad: complexity.length } };
    })().catch((e) => { mastersPromise = null; throw e; });
  }
  return mastersPromise;
}

/* ------------------------------ Criterios ------------------------------ */

export const DEFAULT_RULES = E.DEFAULT_RULES;

export async function loadRules() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", "rules").maybeSingle();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_RULES, ...((data && data.value) || {}) };
}

export async function saveRules(rules, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: "rules", value: rules, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

/* ------------------- Correo del cambio de técnico (Maestros) ------------------- */

// Destinatarios y texto del correo del cambio de técnico. Se guarda en assignment_settings (clave "cambio_tecnico_email"):
// { destinatarios: [{ id, nombre, correo, tipo: "Para" | "CC", activo }], asunto, mensaje }
export const CAMBIO_EMAIL_DEFAULT = {
  destinatarios: [],
  asunto: "Cambio de técnicos {fecha}",
  mensaje: "Buenos días,\n\nAdjunto el cambio de técnicos programado para el {fecha}: {asignados} servicios asignados y {devueltos} devueltos (ALMACEN).\n\nCordial saludo,",
};

export async function loadChangeEmailConfig() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", "cambio_tecnico_email").maybeSingle();
  if (error) throw new Error(error.message);
  return { ...CAMBIO_EMAIL_DEFAULT, ...((data && data.value) || {}) };
}

export async function saveChangeEmailConfig(cfg, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: "cambio_tecnico_email", value: cfg, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

/* --------------------------- Disponibilidad --------------------------- */

// Motivos del Excel de Tablas de Datos (hoja Motivos), más "Sede" y "Almacén".
export const ESTADOS_DIA = [
  "Disponible", "Sede", "Almacén", "Descanso", "Vacaciones", "Permiso", "Incapacidad", "Licencia", "Capacitación",
  "Reunión", "Movido", "Banca", "Accidente", "Avería moto", "Retiro",
];
// Estados que pueden ser parciales: con minutos de novedad menores a la capacidad, el técnico sigue
// disponible por el resto del día. En cualquier otro estado no sale a ruta ese día.
const ESTADOS_PARCIALES = ["Permiso", "Incapacidad", "Licencia", "Capacitación", "Reunión", "Accidente", "Avería moto"];

export async function loadAvailability(date) {
  const { data, error } = await supabase.from("assignment_availability").select("technician_id,state,novelty_minutes").eq("date", date);
  if (error) throw new Error(error.message);
  const m = {};
  (data || []).forEach((r) => { m[r.technician_id] = { state: r.state, novelty: r.novelty_minutes || 0 }; });
  return m;
}

export async function saveAvailability(date, rows, userId) {
  if (!rows.length) return;
  const payload = rows.map((r) => ({ date, technician_id: r.technicianId, state: r.state, novelty_minutes: Math.max(0, Math.round(Number(r.novelty) || 0)), updated_by: userId, updated_at: new Date().toISOString() }));
  const { error } = await supabase.from("assignment_availability").upsert(payload, { onConflict: "date,technician_id" });
  if (error) throw new Error(error.message);
}

/* ------------------------------- Técnicos ------------------------------- */

export const isRouteTech = (t) => t.category !== "Administrativo" && /junior|senior/i.test(t.type || "") && t.status === "Activo";
export const perfilDe = (t) => (/senior/i.test(t.type || "") ? "Maestro" : "Aprendiz");

// Personal + disponibilidad del día → lista de técnicos en el formato del motor.
// La región sale del departamento del técnico (sin importar tildes: "Atlántico" = "ATLANTICO").
// La vivienda es la zona equivalente guardada en Personal; con ella el motor arranca la ruta cerca de su casa.
export function engineTechs(technicians, availability, abbreviations, masters) {
  const regionOf = {};
  (abbreviations || []).filter((a) => a.level === "MUNICIPIO").forEach((a) => { regionOf[E.deaccent(U(a.name))] = a.region_id; });
  const used = new Set();
  return technicians.filter(isRouteTech).map((t) => {
    const av = availability[t.id] || {};
    // Sede y Almacén funcionan igual: el técnico no sale a ruta (capacidad 0) salvo que ese día se cambie su estado.
    const base = t.operationSite === "Sede" ? "Sede" : t.operationSite === "Almacén" ? "Almacén" : "Disponible";
    const estado = av.state || base;
    const nov = Math.max(0, Number(av.novelty) || 0);
    const cap = t.capacityMinutes || 0;
    let capEff = 0;
    if (estado === "Disponible") capEff = Math.max(0, cap - nov);
    else if (ESTADOS_PARCIALES.includes(estado) && nov > 0 && nov < cap) capEff = cap - nov;
    let n = t.name; if (used.has(n)) n = `${t.name} (${t.code})`; used.add(n);
    const perf = perfilDe(t);
    const dept = E.deaccent(U(t.department));
    const zi = masters && t.residence ? masters.idx.zona.get(U(t.residence)) : null;
    const home = zi && zi[0] !== null && zi[0] !== undefined && zi[1] !== null && zi[1] !== undefined ? { lat: Number(zi[0]), lng: Number(zi[1]) } : null;
    return {
      n, id: t.id, code: t.code, dep: dept, reg: regionOf[dept] ?? null, perf, emp: perf === "Maestro",
      residence: t.residence || "", home, homeEstado: !t.residence ? "sin" : (home ? "ok" : (zi ? "sinCoord" : "noZona")),
      cap, capEff, ord: t.assignOrder ?? null, tr: t.transportMode || "", pyp: t.picoPlacaDay || "", com: t.notes || "", tel: t.phone || "",
      usr: t.extremeUser || "", coord: t.coordinator || "", contrato: t.contractType || "", estado, nov, activo: capEff > 0,
    };
  });
}

/* -------------------------------- Bases -------------------------------- */

function sheetRows(wb, prefer, mustHave) {
  const names = prefer ? [prefer, ...wb.SheetNames] : wb.SheetNames;
  for (const n of names) {
    const ws = wb.Sheets[n]; if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
    if (!rows.length) continue;
    if (!mustHave || mustHave.every((k) => k in rows[0])) return rows;
  }
  return null;
}

// kind: "jamar" (hoja Hoja139, columna SERVICIO) o "tugo" (columna evento). Devuelve filas del motor (una por unidad).
export function parseBaseFile(arrayBuffer, kind, masters) {
  const wb = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
  if (kind === "tugo") {
    const rows = sheetRows(wb, null, ["evento"]);
    if (!rows) throw new Error("El archivo no tiene el formato de la Base TUGO (falta la columna \"evento\").");
    return E.enrichTugo(rows, masters.M, masters.idx);
  }
  const rows = sheetRows(wb, "Hoja139", ["SERVICIO"]);
  if (!rows) throw new Error("No encontré una hoja con la columna SERVICIO. Debe ser la Base de Asignación (hoja Hoja139).");
  return E.enrichBase(rows, masters.M, masters.idx);
}

// Aplica una zona equivalente elegida a mano a una fila del motor.
export function applyZoneToRow(r, zoneName, masters) {
  const zi = masters.idx.zona.get(U(zoneName));
  if (!zi) return;
  Object.assign(r, { zona: zoneName, zonaVia: "manual", lat: zi[0], lng: zi[1], idzona: zi[2], cluster: zi[3], zc: zi[5] ?? null, region: zi[4] ?? r.region });
}

// Validaciones de la carga (misma idea que el paso Carga del HTML).
export function validateRows(rows) {
  const groupBy = (list, keyFn) => { const m = new Map(); list.forEach((r) => { const k = keyFn(r); m.set(k, [...(m.get(k) || []), r]); }); return m; };
  return {
    sinZona: [...groupBy(rows.filter((r) => !r.zona), (r) => `${r.depto}|${r.ciudad}|${r.barrio}`).entries()],
    sinTiempo: [...groupBy(rows.filter((r) => !r.tiempo), (r) => r.codigo || r.producto).entries()],
    tiempoJamar: rows.filter((r) => r.tiempoFuente === "JAMAR").length,
    sinComplejidad: rows.filter((r) => !r.complejidad && r.origen === "Base").length,
    sinTelefono: rows.filter((r) => !r.telefono).length,
    sinRegion: rows.filter((r) => r.region === null || r.region === undefined).length,
  };
}

/* ------------------------- Filas ⇄ registros services ------------------------- */

const isoDate = (v) => (v || "").slice(0, 10);

// Una fila de "services" por PRODUCTO (unidad): dos productos iguales de un mismo servicio son dos
// registros, porque cada uno puede tener su propio resultado y causal. `asig.unidad` / `asig.unidades`
// indican "1 de 2".
export function rowsToServiceRecords(rows, session) {
  const total = new Map(), seen = new Map();
  rows.forEach((r) => { const k = `${r.servicio}|${r.codigo}`; total.set(k, (total.get(k) || 0) + 1); });
  return rows.map((r) => {
    const k = `${r.servicio}|${r.codigo}`;
    const unidad = (seen.get(k) || 0) + 1; seen.set(k, unidad);
    const { _k, _i, ...rest } = r;
    return {
      servicioExterno: String(r.servicio), productoExternoCodigo: String(r.codigo || ""), productoExternoNombre: r.producto,
      clienteNombre: r.cliente, direccion: r.direccion, departamentoExterno: r.depto, ciudadExterna: r.ciudad, serviceType: r.tipo || null,
      quantity: 1, date: isoDate(r.fecha), fechaProg: isoDate(r.fecha), tiempoMin: r.tiempo || 0,
      asig: { ...rest, unidad, unidades: total.get(k) }, estadoGestion: "Pendiente", technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null,
      responsibleUserId: session.id,
    };
  });
}

// Registro existente que cubre la unidad `unidad` de un servicio+código (los antiguos podían agrupar varias unidades).
export function existingForUnit(list, unidad) {
  let acc = 0;
  for (const e of [...list].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))) {
    const q = Math.max(1, Math.round(e.quantity || 1));
    if (unidad > acc && unidad <= acc + q) return e;
    acc += q;
  }
  return null;
}

// Entran a la siguiente asignación sin importar "Pendientes desde": lo que está en Por asignar y lo que seguía allí cuando se cerró el día
// (sinAsignarCierre = ese día; deja de valer en cuanto el registro cambia de fecha).
export const entraSiempre = (s) => esPorAsignar(s) || !!(s && s.asig && s.asig.sinAsignarCierre && s.asig.sinAsignarCierre === s.date);

// Servicios pendientes (o ya asignados del mismo día, si se pide) que entran a la asignación de la fecha D.
// modo "servicios" (a domicilio) o "almacen" (armados en almacén, que se asignan aparte y no se limitan por "Pendientes desde").
export function poolServices(services, { fecha, desde, incluirAsignados, modo = "servicios" }) {
  // `cancelada`: servicio de una orden de Programación o de un armado en almacén que se canceló / retiró.
  // `armadoAlmacen`: unidad de un armado en almacén que ya se armó (la solicitud "baja" de Asignación).
  return (services || []).filter((s) => s.asig && !s.asig.cancelada && !s.asig.armadoAlmacen && esArmadoEnAlmacen(s) === (modo === "almacen") && (
    (s.estadoGestion === "Pendiente" && s.date <= fecha && (modo === "almacen" || entraSiempre(s) || !desde || s.date >= desde)) ||
    (incluirAsignados && s.estadoGestion === "En gestión" && s.date === fecha)
  ));
}

// Registros de la base → filas del motor (una por unidad). La fecha del motor es la de la asignación.
// tvMap (opcional): servicio -> oferta de instalación de TV (Aceptó / Indeciso). Esos servicios llevan la marca `tv` en sus
// filas y suman los minutos de la instalación una sola vez por servicio.
// La complejidad y el perfil (Maestro / Aprendiz) se guardaron al subir la base; si después se corrige el maestro de productos
// (línea y sublínea) o el de complejidad, se vuelven a calcular con lo vigente. Si el maestro no tiene la regla, queda lo guardado.
const normLinea = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export function refrescarComplejidad(r, masters) {
  if (!masters || !masters.idx || !masters.M) return r;
  const delProducto = masters.M.productoLinea && masters.M.productoLinea[String(r.codigo || "").trim()];
  const linea = delProducto ? delProducto[0] : r.linea;
  const sublinea = delProducto ? delProducto[1] : r.sublinea;
  const cx = masters.idx.compl.get(normLinea(`${linea || ""}|${sublinea || ""}`));
  if (!cx) return r;
  r.linea = linea; r.sublinea = sublinea;
  r.complejidad = cx[0]; r.empotrable = cx[1] === "Si";
  r.perfil = (r.complejidad === "Alta" || r.empotrable) ? "Maestro" : "Aprendiz";
  return r;
}

export function poolToEngineRows(list, fecha, tvMap, masters) {
  const rows = [];
  const tvListo = new Set();
  list.forEach((s) => {
    const n = Math.max(1, Math.round(s.quantity || 1));
    const oferta = tvMap && tvMap.get(String(s.servicioExterno));
    // `fecha` es la de la asignación (sirve para pico y placa); `fechaBase` conserva la FECHA_PROG que traía la base.
    for (let i = 0; i < n; i++) {
      const r = { ...s.asig, fecha, fechaBase: (s.asig && s.asig.fecha) || s.fechaProg || s.date || fecha, _dbId: s.id };
      refrescarComplejidad(r, masters);
      r.region = regionAtencion(r, masters);
      r.tiempoBase = r.tiempo; // tiempo del producto (maestros), antes de sumar los minutos de instalación de TV
      // Armados en almacén: si la meta de la solicitud es hoy o ya pasó, el servicio pasa a Prioridad 1 (se evalúa al asignar).
      if (r.metaFecha && String(r.metaFecha) <= String(fecha)) r.prioridad = "Prioridad 1";
      if (oferta) {
        r.tv = oferta;
        if (!tvListo.has(String(s.servicioExterno)) && (oferta.estado === "Aceptó" || oferta.estado === "Indeciso") && Number(oferta.tiempo_min) > 0) { r.tiempo = (r.tiempo || 0) + Number(oferta.tiempo_min); r.tvMin = Number(oferta.tiempo_min); tvListo.add(String(s.servicioExterno)); }
      }
      rows.push(r);
    }
  });
  return rows;
}

// Resultado del plan → registros services actualizados (técnico, apoyo, orden y estado En gestión).
export function applyPlanToServices(services, plan, techs, fecha) {
  const byName = new Map(techs.map((t) => [t.n, t]));
  const assigned = new Map(); // dbId -> { tech, helper, orden }
  const motivos = new Map(); // dbId -> ALMACEN | SOBRECARGA | EMPAQUE COLCHONES (de los servicios que quedan sin asignar)
  const seen = new Set();
  const regiones = new Map(); // dbId -> { region, regionManual } con la que se asignó
  const razones = new Map(); // dbId -> por qué quedó sin técnico (lo que dice el motor, o «Quitado manualmente»): se guarda en asig.motivoSinTecnico
  const sinTec = new Map(); // servicio -> la misma razón, para la bitácora
  plan.services.forEach((s) => {
    s.rows.forEach((r) => {
      if (!r._dbId) return;
      seen.add(r._dbId);
      if (r.region !== null && r.region !== undefined) regiones.set(r._dbId, { region: r.region, ...(r.regionManual ? { regionManual: true } : {}) });
      if (!(s.tech && byName.get(s.tech))) motivos.set(r._dbId, OPCIONES_DEVOLVER.includes(s.motivoDev) ? s.motivoDev : ""); // sin motivo elegido: sale sin técnico, no es devolución
      if (!(s.tech && byName.get(s.tech)) && !MOTIVOS_DEVOLUCION.includes(s.motivoDev)) {
        if (s.reason) razones.set(r._dbId, s.reason);
        sinTec.set(s.servicio, s.reason || "sin motivo registrado");
      }
      if (s.tech && byName.get(s.tech)) assigned.set(r._dbId, { tech: byName.get(s.tech), helper: s.helpers && s.helpers[0] ? byName.get(s.helpers[0]) : null, orden: s.orden || null });
    });
  });
  // Lo que quedó sin técnico también se envía a Carga ("En gestión", sin técnico, con la fecha de la asignación) para poder asignarlo allá.
  let asignados = 0, liberados = 0, sinTecnico = 0, porAsignar = 0;
  const next = services.map((original) => {
    if (!seen.has(original.id)) return original;
    // Se guarda la región con la que se trabajó y se quita la marca "por asignar" anterior (se vuelve a poner si sigue sin asignar).
    let s = original;
    if (s.asig) {
      const { porAsignar: marca, sinAsignarCierre, motivoSinTecnico, ...asig } = s.asig;
      const reg = regiones.get(s.id);
      s = { ...s, asig: { ...asig, ...(reg && (reg.region !== asig.region || reg.regionManual) ? reg : {}) } };
    }
    const a = assigned.get(s.id);
    const razon = razones.has(s.id) ? { motivoSinTecnico: razones.get(s.id) } : {};
    if (a) {
      asignados++;
      // Si antes se había devuelto, ya no: quita la marca.
      const { devueltoFecha, ...asigSinMarca } = s.asig || {};
      // tecnicoOriginal: a quién se lo entregó Asignación; sirve para el cambio de técnico de Carga (lo que luego se reasigne allá).
      return { ...s, technicianId: a.tech.id, tecnico2Nombre: a.tech.n, tecnico3Nombre: a.helper ? a.helper.n : "", rutaOrden: a.orden, estadoGestion: "En gestión", date: fecha, fechaProg: fecha, asig: s.asig ? { ...asigSinMarca, tecnicoOriginal: { id: a.tech.id, nombre: a.tech.n } } : s.asig };
    }
    if (motivos.get(s.id) === SIN_ASIGNAR) {
      porAsignar++;
      const { devueltoFecha, motivoDevolucion, tecnicoOriginal, ...limpia } = s.asig || {};
      return { ...s, ...sinMarcaDevolucion(s), technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoGestion: "Pendiente", date: fecha, fechaProg: fecha, asig: { ...limpia, porAsignar: fecha, ...razon } };
    }
    sinTecnico++;
    if (s.estadoGestion === "En gestión" && s.technicianId) liberados++; // estaba asignado y ahora quedó sin técnico
    // Devuelto (ALMACEN, SOBRECARGA o EMPAQUE COLCHONES): en Carga queda con ese motivo como técnico y como causal, cerrado como "No realizado"; si el día se finaliza vuelve a pendientes.
    // devueltoFecha lo marca para el documento de Cambio de técnico.
    const motivo = motivos.get(s.id) || "";
    // Sin motivo ("Devolver por" vacío): queda en Carga sin técnico y sin causal, para asignarlo o auditarlo allá. Si venía de una devolución anterior, se le quitan esas marcas.
    if (!motivo) {
      const { devueltoFecha: marcaAnterior, motivoDevolucion, ...asigLimpia } = s.asig || {};
      return { ...s, ...sinMarcaDevolucion(s), technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoGestion: "En gestión", date: fecha, fechaProg: fecha, asig: s.asig ? { ...asigLimpia, tecnicoOriginal: null, ...razon } : s.asig };
    }
    return { ...s, technicianId: null, tecnico2Nombre: motivo, tecnico3Nombre: "", rutaOrden: null, estadoGestion: "En gestión", estadoExtreme: "No realizado", causalAuditada: motivo,
      diagnostico: s.diagnostico || `Devuelto por ${motivo}`, date: fecha, fechaProg: fecha, asig: { ...(s.asig || {}), devueltoFecha: fecha, tecnicoOriginal: null, motivoDevolucion: motivo } };
  });
  return { services: next, asignados, liberados, sinTecnico, porAsignar, detalleSinTecnico: [...sinTec].map(([servicio, razon]) => `${servicio} (${razon})`) };
}

// Registros de Carga de una fecha cuyo técnico hoy es distinto del que entregó Asignación (reasignados durante la gestión), leídos de la base.
export async function loadCambiosCarga(fecha) {
  const regs = await traerServicios((q) => q.eq("date", fecha).in("estado_gestion", ["En gestión", "Realizado"]).not("asig", "is", null));
  return regs.filter(esCambioDeTecnico);
}

// Lo que ya se envió a Carga para una fecha, leído directo de la base (no de la memoria de este equipo), para que el documento de
// Cambio de técnico junte lo de todos los coordinadores aunque trabajen al mismo tiempo en equipos distintos.
//  - asignados: registros con técnico, "En gestión" o "Realizado", con la fecha de asignación.
//  - devueltos: registros que quedaron sin asignar al enviar esa fecha (siguen Pendientes).
async function traerServicios(filtro) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filtro(supabase.from("services").select("*").order("id")).range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out.map(rowToService).filter((s) => !(s.asig && s.asig.anulada)); // los anulados (administrador) no cuentan en lo enviado ni en los cambios
}
export async function loadEnvioDelDia(fecha) {
  const [asignados, devueltos] = await Promise.all([
    traerServicios((q) => q.eq("date", fecha).in("estado_gestion", ["En gestión", "Realizado"]).not("asig", "is", null).not("technician_id", "is", null)),
    traerServicios((q) => q.in("estado_gestion", ["Pendiente", "En gestión"]).is("technician_id", null).filter("asig->>devueltoFecha", "eq", fecha)),
  ]);
  const enviados = new Set(asignados.map((s) => String(s.servicioExterno)));
  return { asignados, devueltos: devueltos.filter((s) => !enviados.has(String(s.servicioExterno))) };
}

/* --------------------------------- Resumen --------------------------------- */

// Reporte sobre lo ya guardado en Carga: por técnico (y opcionalmente por día) cuántos servicios,
// cuántos movimientos (direcciones distintas el mismo día), productos y minutos de producto.
export function assignmentReport(services, technicians, { from, to, depto, byDay }) {
  const techById = Object.fromEntries(technicians.map((t) => [t.id, t]));
  const groups = new Map();
  (services || []).forEach((s) => {
    if (!s.asig || !s.technicianId || !["En gestión", "Realizado"].includes(s.estadoGestion)) return;
    if ((from && s.date < from) || (to && s.date > to)) return;
    const t = techById[s.technicianId];
    if (!t || (depto && t.department !== depto)) return;
    const key = byDay ? `${s.date}|${s.technicianId}` : s.technicianId;
    const g = groups.get(key) || { date: byDay ? s.date : "", techId: s.technicianId, name: t.name, depto: t.department || "", servicios: new Set(), direcciones: new Set(), productos: 0, minutos: 0, realizados: 0 };
    g.servicios.add(`${s.date}|${s.servicioExterno}`);
    g.direcciones.add(`${s.date}|${U(s.ciudadExterna)}|${U(s.direccion)}`);
    g.productos += s.quantity || 1;
    g.minutos += s.tiempoMin || 0;
    if (s.estadoGestion === "Realizado") g.realizados += s.quantity || 1;
    groups.set(key, g);
  });
  return [...groups.values()].map((g) => ({ ...g, servicios: g.servicios.size, movimientos: g.direcciones.size, direcciones: undefined }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.depto.localeCompare(b.depto) || a.name.localeCompare(b.name));
}

// Servicios, movimientos (direcciones distintas) y minutos por técnico.
// Distancia aproximada de una ruta: suma en línea recta entre paradas consecutivas × 1,3 (factor típico para pasar a distancia por vía).
export const kmVia = (km) => Math.round((km || 0) * 1.3 * 10) / 10;

export function summaryByTech(plan) {
  const byId = new Map(plan.services.map((s) => [s.id, s]));
  return plan.techs.filter((p) => p.svcIds.length || p.help.length).map((p) => {
    const sv = p.svcIds.map((id) => byId.get(id)).filter(Boolean);
    const dirs = new Set(sv.map((s) => `${U(s.ciudad)}|${U(s.direccion)}`));
    return { n: p.n, dep: p.t.dep, perf: p.t.perf, contrato: p.t.contrato || "", servicios: sv.length, productos: sv.reduce((a, s) => a + s.rows.length, 0), movimientos: dirs.size, minutos: p.used, capacidad: p.cap, km: kmVia(p.km) };
  });
}
