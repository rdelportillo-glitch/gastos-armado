// Pago de viáticos por persona y día (a partir del histórico de asignación) y plantilla de pago al banco.
// Regla del viático (la de la consulta de Power Query): por técnico y día, solo cuentan los servicios realizados o que generaron un desplazamiento y que están en un municipio
// con viático "ENVIAR" en Maestros → Viáticos por municipio. Valor = el mayor valor de municipio + (ciudades distintas - 1) x adicional (según el departamento).
// Si el mismo día de trabajo la persona tiene viático y pico y placa, solo se paga el viático; si son días distintos (el viático es del día hábil anterior y el pico y placa del día del pago), se pagan los dos.
import { supabase } from "./supabaseClient";
import { CUMPLE_DEFAULT, completarCumple } from "./cumpleanos";
import { festivosColombia } from "./monitoreos/cronogramaData";
import { CSV_HEADERS } from "./asignacion/outputs";

// Día vencido hábil: el día anterior a la fecha de pago, sin contar domingos ni festivos de Colombia (el lunes se pagan los viáticos del sábado; si ese sábado fue festivo, los del viernes;
// el martes después de un lunes festivo, los del sábado). Los sábados sí cuentan: se trabaja. Si hace falta otro día, se cambia a mano en "Viáticos del día".
const sumarDia = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const festivosPorAnio = new Map();
const esFestivo = (iso) => { const y = Number(iso.slice(0, 4)); if (!festivosPorAnio.has(y)) festivosPorAnio.set(y, festivosColombia(y)); return festivosPorAnio.get(y).has(iso); };
const esNoHabil = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 0 || esFestivo(iso); // domingo o festivo (el sábado sí es hábil)

export function diaHabilAnterior(fecha) {
  let d = sumarDia(fecha, -1);
  for (let i = 0; i < 10 && esNoHabil(d); i++) d = sumarDia(d, -1);
  return d;
}

// Días de cumpleaños que se pagan en una fecha de pago. El bono se paga en día hábil: el de un domingo o un festivo se paga el siguiente día hábil (si son varios días seguidos, todos juntos).
// Si la fecha de pago es domingo o festivo no se paga ninguno ese día. Devuelve los días en orden.
export function diasDeCumpleParaPago(fecha) {
  if (esNoHabil(fecha)) return [];
  const dias = [fecha];
  for (let d = sumarDia(fecha, -1), i = 0; i < 10 && esNoHabil(d); i++, d = sumarDia(d, -1)) dias.unshift(d);
  return dias;
}

export const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

const KEY = "viaticos_config";
export const VIATICOS_DEFAULT = {
  excluidos: [], // ids de personal que no reciben viático (por ejemplo, quien vive en la misma ciudad de trabajo)
  adicionalDefault: 10000, adicionalPorDepto: { CUNDINAMARCA: 20000, ANTIOQUIA: 20000 }, // por cada ciudad adicional el mismo día
  tiposDesplazamiento: ["Desplazamiento", "Diagnóstico"], // causales con estos tipos de pago cuentan como desplazamiento aunque el servicio no se haya realizado
  subViatico: "", subPyp: "", subParteTv: "", // subcategorías de los gastos que se crean al marcar el pago (subParteTv: parte del técnico en instalaciones de TV)
  planesDatos: { valor: 31000, subcategoria: "", personas: [] }, // auxilio mensual de planes de datos: valor, subcategoría del gasto y a quién se le paga (se recuerda cada mes)
  cumpleanos: CUMPLE_DEFAULT, // bono de cumpleaños: matriz por perfil y antigüedad (técnicos) y por cargo (administrativos), y la subcategoría del gasto (Maestros → Bono de cumpleaños)
};

export async function loadViaticosConfig() {
  const { data, error } = await supabase.from("assignment_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data && data.value) || {};
  return { ...VIATICOS_DEFAULT, ...v, cumpleanos: completarCumple(v.cumpleanos) };
}
export async function saveViaticosConfig(cfg, userId) {
  const { error } = await supabase.from("assignment_settings").upsert({ key: KEY, value: cfg, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
export async function loadMunicipiosViatico() {
  const { data, error } = await supabase.from("viatico_municipios").select("*").eq("active", true);
  if (error) throw new Error(error.message);
  return data || [];
}
export async function loadPagosViatico(from, to) {
  const { data, error } = await supabase.from("viatico_pagos").select("*").gte("day", from).lte("day", to);
  if (error) throw new Error(error.message);
  return data || [];
}

// Reglas de ubicación para el viático: Jamar manda algunos servicios con otra ciudad (por ejemplo Puerto Colombia o Barranquilla) aunque la dirección es de un lugar donde se paga viático de otro municipio.
// Si el servicio es del departamento indicado y su dirección o sus señas coinciden con algún patrón, el viático se calcula como si fuera del destino (que debe estar como ENVIAR en Maestros → Viáticos por municipio).
// Punta Marina (vía al mar, kilómetros 64 y 68 de la vía Barranquilla – Cartagena) se paga como SANTA VERONICA. Se agregan reglas nuevas aquí.
// En Bolívar: la urbanización El Doral (Jamar la manda como Cartagena, barrio Manzanillo Mar) se paga como PUNTA CANOA, y las direcciones que digan Pontezuela, como PONTEZUELA.
export const REGLAS_UBICACION_VIATICO = [
  { departamento: "ATLANTICO", destino: "SANTA VERONICA", patrones: [/\bKM\.? ?6[48](?!\d)/, /\bKILOMETRO ?6[48](?!\d)/, /\bPUNTA MARI(?:NA|A)\b/] },
  { departamento: "BOLIVAR", destino: "PUNTA CANOA", patrones: [/\b(?:UB|URB|URBANIZACION|EL)\.? +DORAL\b/] },
  { departamento: "BOLIVAR", destino: "PONTEZUELA", patrones: [/\bPONTE ?ZUELA\b/] },
];
const IDX_SENAS = CSV_HEADERS.indexOf("SEÑAS"); // las señas no son una columna del histórico: salen de la fila guardada del CSV (si el día se cerró con ella)
export function reglaUbicacionViatico(r, dep) {
  const texto = plano(`${r.direccion || ""} ${Array.isArray(r.fila_csv) && IDX_SENAS >= 0 ? r.fila_csv[IDX_SENAS] || "" : ""} ${r.barrio || ""}`);
  return REGLAS_UBICACION_VIATICO.find((x) => x.departamento === dep && x.patrones.some((p) => p.test(texto))) || null;
}

/* ------------------------- Adicionales que solo cierran la visita anterior ------------------------- */
// Un servicio agregado como «Adicional» en Carga, del mismo cliente que ese técnico atendió el día hábil anterior, se armó en esa visita y solo se cerró después:
// no genera otro viático. Se reconoce al cliente por el nombre o, si se escribió distinto, por la misma dirección en la misma ciudad.
const IDX_OBS = CSV_HEADERS.indexOf("OBSERVACION"); // el tipo de solicitud viaja en esta columna de la fila guardada del CSV
const soloLetrasNumeros = (s) => plano(s).replace(/\bNO\b\.?/g, "").replace(/[^A-Z0-9]/g, "");
const esAdicional = (r, porId) => plano(porId.get(r.service_id)?.asig?.tipo || (Array.isArray(r.fila_csv) && IDX_OBS >= 0 ? r.fila_csv[IDX_OBS] : "")) === "ADICIONAL";
const mismoCliente = (a, b) => (!!plano(a.cliente) && plano(a.cliente) === plano(b.cliente))
  || (!!soloLetrasNumeros(a.direccion) && soloLetrasNumeros(a.direccion) === soloLetrasNumeros(b.direccion) && plano(a.ciudad) === plano(b.ciudad));
// ¿El técnico generó viático de esa ciudad? (realizado o desplazamiento).
const contadorDeViatico = (causales, cfg) => {
  const tipoPago = new Map((causales || []).map((c) => [plano(c.name), c.paymentType || ""]));
  const desplaza = new Set((cfg.tiposDesplazamiento || []).map(plano));
  return (r) => r.resultado === "Realizado" || desplaza.has(plano(tipoPago.get(plano(r.causal_auditada || r.causal_extreme)) || ""));
};

// rows: histórico del día; previas: histórico del día hábil anterior; services: servicios de Carga (dicen cuáles son adicionales).
// Devuelve [{ row, visitas: [servicios atendidos ese día anterior] }] de las filas que no deben generar viático.
export function adicionalesDeVisitaAnterior({ rows, previas, services, causales, cfg }) {
  const porId = new Map((services || []).map((s) => [s.id, s]));
  const cuenta = contadorDeViatico(causales, cfg);
  const out = [];
  (rows || []).forEach((r) => {
    if (!r.technician_id || !esAdicional(r, porId)) return;
    const suyas = (previas || []).filter((p) => p.technician_id === r.technician_id);
    const visita = suyas.filter((p) => mismoCliente(p, r));
    // Si el día anterior no generó viático en esa ciudad, el del adicional es el único: se paga.
    if (!visita.length || !suyas.some((p) => plano(p.ciudad) === plano(r.ciudad) && cuenta(p))) return;
    out.push({ row: r, visitas: [...new Set(visita.map((p) => String(p.servicio)))], dia: visita[0].day });
  });
  return out;
}

// Viáticos del día. rows: filas del histórico de ese día. Devuelve una línea por técnico con viático.
export function calcularViaticos({ rows, municipios, causales, cfg }) {
  const enviar = municipios.filter((m) => plano(m.expense_action) === "ENVIAR");
  const valorMun = new Map(enviar.filter((m) => plano(m.kind) !== "BARRIO").map((m) => [`${plano(m.department)}|${plano(m.municipality)}`, Number(m.value) || 0]));
  // Barrios que se pagan como municipio (Maestros → Viáticos por municipio, tipo BARRIO): departamento|barrio → [{ ciudad (municipio al que pertenece, opcional), valor }]
  const valorBarrio = new Map();
  enviar.filter((m) => plano(m.kind) === "BARRIO").forEach((m) => { const k = `${plano(m.department)}|${plano(m.municipality)}`; valorBarrio.set(k, [...(valorBarrio.get(k) || []), { ciudad: plano(m.parent_city), valor: Number(m.value) || 0 }]); });
  const tipoPago = new Map((causales || []).map((c) => [plano(c.name), c.paymentType || ""]));
  const desplaza = new Set((cfg.tiposDesplazamiento || []).map(plano));
  const excluidos = new Set(cfg.excluidos || []);
  const grupos = new Map();
  rows.forEach((r) => {
    if (!r.technician_id || excluidos.has(r.technician_id)) return;
    const causal = r.causal_auditada || r.causal_extreme;
    const cuenta = r.resultado === "Realizado" || desplaza.has(plano(tipoPago.get(plano(causal)) || ""));
    if (!cuenta) return;
    const dep = r.departamento ? plano(r.departamento) : "";
    // Un barrio que se paga como municipio tiene prioridad sobre el municipio del servicio (y cuenta como una ciudad más).
    const ciu = plano(r.ciudad);
    // El municipio al que pertenece el barrio se compara sin exigir el nombre completo: "CARTAGENA" sirve para "CARTAGENA DE INDIAS".
    const mismaCiudad = (p) => !p || ciu === p || ciu.startsWith(`${p} `) || p.startsWith(`${ciu} `);
    let nombreCiudad, valorCiudad;
    // Regla de ubicación (Punta Marina → SANTA VERONICA): manda sobre la ciudad que trae el servicio, siempre que el destino tenga viático ENVIAR (como municipio o como barrio).
    const regla = reglaUbicacionViatico(r, dep);
    const kRegla = regla ? `${dep}|${plano(regla.destino)}` : "";
    const barRegla = regla && !valorMun.has(kRegla) ? (valorBarrio.get(kRegla) || [])[0] : null;
    if (regla && (valorMun.has(kRegla) || barRegla)) {
      nombreCiudad = regla.destino; valorCiudad = valorMun.has(kRegla) ? valorMun.get(kRegla) : barRegla.valor;
    } else {
      const bar = r.barrio ? (valorBarrio.get(`${dep}|${plano(r.barrio)}`) || []).find((x) => mismaCiudad(x.ciudad)) : null;
      const k = `${dep}|${plano(r.ciudad)}`;
      if (!bar && !valorMun.has(k)) return; // municipio sin viático (o que no es ENVIAR)
      nombreCiudad = bar ? r.barrio : r.ciudad; valorCiudad = bar ? bar.valor : valorMun.get(k);
    }
    const g = grupos.get(r.technician_id) || { technicianId: r.technician_id, nombre: r.technician_name || "", day: r.day, departamento: r.departamento || "", ciudades: new Map(), servicios: [] };
    const c = plano(nombreCiudad);
    if (!g.ciudades.has(c)) g.ciudades.set(c, { nombre: nombreCiudad, valor: valorCiudad });
    if (!g.servicios.includes(String(r.servicio))) g.servicios.push(String(r.servicio));
    grupos.set(r.technician_id, g);
  });
  return [...grupos.values()].map((g) => {
    const ciudades = [...g.ciudades.values()];
    const max = Math.max(...ciudades.map((c) => c.valor));
    const adicional = (cfg.adicionalPorDepto && cfg.adicionalPorDepto[plano(g.departamento)]) ?? cfg.adicionalDefault ?? 0;
    const extra = (ciudades.length - 1) * Number(adicional || 0);
    return { kind: "Viático", technicianId: g.technicianId, nombre: g.nombre, day: g.day, departamento: g.departamento, valor: max + extra, detalle: `${ciudades.map((c) => c.nombre).join(", ")} - ${g.servicios.join(" - ")}` };
  });
}

// Líneas a pagar del día: viático por persona y, para quien no tuvo viático, el pico y placa (rowsPyp: salida de calcularPicoPlaca con estado "pyp").
// rowsAlmacen: filas de calcularPicoPlaca del día vencido hábil con estado "almacen" (armó en almacén ese día, que era su día de pico y placa): se pagan al día siguiente de armar.
// La línea usa el día en que armó, así que si ese día ya se pagó por la ruta (misma persona, mismo día, "Pico y placa"), aparece como pagada y no se paga dos veces.
export function lineasDePago({ viaticos, rowsPyp, rowsAlmacen = [], cumple = [] }) {
  // Solo se omite el pico y placa si el viático es DEL MISMO DÍA de trabajo (sería un doble auxilio por el mismo día). El viático que se paga es el del día hábil anterior y el pico y placa es el de la fecha
  // de pago: son días distintos y se pagan los dos.
  const conViatico = new Set(viaticos.map((v) => `${v.technicianId}|${v.day}`));
  const pyp = rowsPyp.filter((r) => r.estado === "pyp" && r.valor && !conViatico.has(`${r.id}|${r.fecha}`))
    .map((r) => ({ kind: "Pico y placa", technicianId: r.id, nombre: r.nombre, day: r.fecha, departamento: r.depto, valor: r.valor, detalle: `Pico y placa ${r.dia} - ${r.ciudadesPyP}` }));
  const alm = rowsAlmacen.filter((r) => r.estado === "almacen" && r.valor && !conViatico.has(`${r.id}|${r.fecha}`) && !pyp.some((p) => p.technicianId === r.id && p.day === r.fecha))
    .map((r) => ({ kind: "Pico y placa", technicianId: r.id, nombre: r.nombre, day: r.fecha, departamento: r.depto, valor: r.valor, detalle: `Pico y placa ${r.dia} - armado en almacén (${r.armadosAlmacen})` }));
  return [...viaticos, ...pyp, ...alm, ...cumple].sort((a, b) => a.departamento.localeCompare(b.departamento, "es") || a.nombre.localeCompare(b.nombre, "es") || a.kind.localeCompare(b.kind));
}

/* ---------------------------- Plantilla de pago al banco ---------------------------- */

export const COLUMNAS_PAGO = ["TIPO DE IDENTIFICACION", "NUMERO IDENTIFICACION", "NOMBRE DEL TITULAR", "APELLIDO DEL TITULAR", "BANCO DESTINO", "TIPO DE CUENTA", "NUMERO CUENTA", "VALOR DEL PAGO"];

// Número si es solo dígitos sin cero a la izquierda; si no, texto (conserva los ceros de una cuenta).
export const numOTexto = (v) => { const t = String(v ?? "").trim(); return t !== "" && /^[1-9]\d{0,14}$/.test(t) ? Number(t) : t; };

// "JUAN_PANIAGUA" → nombre / apellido. Con 4 o más palabras, las dos primeras son el nombre; con 3, una; con 2, una y una.
export function partirNombre(nombre) {
  const p = String(nombre || "").replace(/_/g, " ").trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return [p[0] || "", ""];
  const n = p.length >= 4 ? 2 : 1;
  return [p.slice(0, n).join(" "), p.slice(n).join(" ")];
}
// Ahorros → CA, Corriente → CC, Daviplata → DP (como en la hoja de pagos).
const tipoCuenta = (t) => { const x = plano(t); return x.startsWith("AHORRO") ? "CA" : x.startsWith("CORRIENTE") ? "CC" : x.startsWith("DAVIPLATA") ? "DP" : x === "CA" || x === "CC" || x === "DP" ? x : String(t || ""); };

// Beneficiarios del día: suma de los gastos activos de esa fecha por persona de Personal o por proveedor. incluirEnviados: también los ya enviados al banco.
export function beneficiariosDelDia({ expenses, technicians, suppliers, fecha, incluirEnviados }) {
  const tecs = Object.fromEntries(technicians.map((t) => [t.id, t])), sups = Object.fromEntries((suppliers || []).map((s) => [s.id, s]));
  const m = new Map();
  expenses.filter((e) => e.status === "Activo" && e.date === fecha && (e.technicianId || e.supplierId) && (incluirEnviados || !e.bankSentAt)).forEach((e) => {
    const k = e.technicianId ? `t:${e.technicianId}` : `s:${e.supplierId}`;
    const g = m.get(k) || { key: k, expenses: [], total: 0 };
    g.expenses.push(e); g.total += e.totalValue || 0; m.set(k, g);
  });
  return [...m.values()].map((g) => {
    const esTec = g.key.startsWith("t:"), id = g.key.slice(2);
    let fila, nombre, faltan = [];
    if (esTec) {
      const t = tecs[id] || {};
      const [n1, a1] = partirNombre(t.name);
      nombre = t.name || "(sin ficha)";
      fila = { idType: t.idType, idNumber: t.document, first: t.holderFirstName || n1, last: t.holderLastName || a1, bank: t.bankCode, type: tipoCuenta(t.bankAccountType), account: t.bankAccount };
    } else {
      const s = sups[id] || {};
      nombre = s.name || "(sin ficha)";
      fila = { idType: s.idType, idNumber: s.idNumber, first: s.holderFirstName, last: s.holderLastName, bank: s.bankCode, type: tipoCuenta(s.accountType), account: s.accountNumber };
    }
    if (!fila.idNumber) faltan.push("identificación"); if (!fila.bank) faltan.push("banco"); if (!fila.account) faltan.push("cuenta"); if (!fila.type) faltan.push("tipo de cuenta");
    return { ...g, tipo: esTec ? "Personal" : "Proveedor", nombre, fila, faltan };
  }).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre, "es"));
}
// Número de cuenta: siempre numérico, sin decimales ni separadores (se quitan espacios y guiones). Excel solo guarda 15 dígitos exactos: una cuenta más larga queda como texto para no alterarla.
export const cuentaNumerica = (v) => { const d = String(v ?? "").replace(/\D/g, ""); return d === "" ? "" : d.length <= 15 ? Number(d) : d; };
export const filaPlantilla = (b) => [numOTexto(b.fila.idType), numOTexto(b.fila.idNumber), b.fila.first || "", b.fila.last || "", numOTexto(b.fila.bank), b.fila.type || "", cuentaNumerica(b.fila.account), b.total];
