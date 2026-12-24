// CSV de Carga: encabezados, orden de las filas y construcción de cada fila. Lo usan el "Exportar CSV" de Carga y el cierre del día (se guarda la fila en el
// histórico), de modo que el CSV del Histórico de asignación sea el mismo, con las mismas columnas y en el mismo orden.
import { CSV_HEADERS, filaCsvDeRegistro, ddmmyyyy, numOrText } from "./outputs";
import { CIERRE_HEADERS, calcularCierre, cierreAFila, noAplicaMalCerrado } from "./cierreColumnas";
import { tecnicoOMotivo } from "./devolucion";

const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();

// Las 18 primeras de Asignación (hasta APOYO), usuarios de Extreme, columnas de cierre, causal auditada, diagnóstico, tipo de pago, lo demás de Asignación y lo propio de Carga.
export const CSV_CARGA_HEADERS = [...CSV_HEADERS.slice(0, 18), "USUARIO", "USUARIO2", ...CIERRE_HEADERS, "Causal auditada", "Diagnóstico Extreme", "TIPO DE PAGO", ...CSV_HEADERS.slice(18),
  "Gestión", "Estado Extreme", "Causal Extreme", "Región", "ID zona", "COORDINADOR"];

// Una devolución sin técnico (ALMACEN, SOBRECARGA, EMPAQUE COLCHONES) lleva el motivo como técnico.
const nombreTecnico = (s, techById) => tecnicoOMotivo((techById[s.technicianId] && techById[s.technicianId].name) || s.tecnico2Nombre || "", s.causalAuditada);
const deptoDe = (s) => String((s.asig && s.asig.depto) || s.departamentoExterno || "");

// Orden de Asignación: lo que tiene técnico primero, por departamento, orden del técnico en Personal, nombre, orden de ruta y servicio.
export function ordenarComoAsignacion(lista, techById) {
  const tec = (s) => nombreTecnico(s, techById);
  const ordTec = (s) => (techById[s.technicianId] && techById[s.technicianId].assignOrder) ?? 9999;
  return [...lista].sort((a, b) => (!!tec(a) !== !!tec(b) ? (tec(a) ? -1 : 1) : 0) || deptoDe(a).localeCompare(deptoDe(b)) || ordTec(a) - ordTec(b) || tec(a).localeCompare(tec(b))
    || (a.rutaOrden || 0) - (b.rutaOrden || 0) || String(a.servicioExterno).localeCompare(String(b.servicioExterno)));
}

// Filas del CSV de Carga para registros YA ordenados (el tipo de pago "Desplazamiento" va una sola vez por servicio y técnico, en el primero).
// regionLabelDe(registro) y coordDe(departamento, registro) los da quien llama; valorTvDe(registro) es la función de cargarValoresTv.
export function filasCsvCarga({ registros, technicians, causales, valorTvDe, regionLabelDe, coordDe }) {
  const techById = Object.fromEntries(technicians.map((t) => [t.id, t]));
  const extremeDe = (nombre) => { const t = nombre ? technicians.find((x) => plano(x.name) === plano(nombre)) : null; return (t && t.extremeUser) || ""; };
  const pagoPorCausal = new Map((causales || []).map((c) => [plano(c.name), c.paymentType || ""]));
  const desplazamientoYa = new Set();
  const tipoPagoDe = (s) => {
    const tipo = pagoPorCausal.get(plano(s.causalAuditada || s.causalExtreme || "")) || "";
    if (plano(tipo) !== "DESPLAZAMIENTO") return tipo;
    const clave = `${s.servicioExterno}|${nombreTecnico(s, techById)}`;
    if (desplazamientoYa.has(clave)) return "";
    desplazamientoYa.add(clave);
    return tipo;
  };
  return registros.map((s) => {
    const base = filaCsvDeRegistro(s, nombreTecnico(s, techById));
    return [...base.slice(0, 18), (techById[s.technicianId] && techById[s.technicianId].extremeUser) || extremeDe(s.tecnico2Nombre), extremeDe(s.tecnico3Nombre),
      ...cierreAFila(calcularCierre(s, valorTvDe ? valorTvDe(s) : "")), s.causalAuditada || "", s.diagnostico || "", tipoPagoDe(s),
      ...base.slice(18), s.estadoGestion || "Realizado", s.estadoExtreme || "", s.causalExtreme || "", regionLabelDe(s), (s.asig && s.asig.idzona) ?? "", coordDe(deptoDe(s), s)];
  });
}

// Fila equivalente para días cerrados ANTES de que el histórico guardara la fila completa: se arma con lo que sí se guardó (lo demás queda vacío).
export function filaDesdeHistorico(r, { technicians, regionLabel, coordDe, empresaDe }) {
  const extremeDe = (nombre) => { const t = nombre ? technicians.find((x) => x.id === r.technician_id || plano(x.name) === plano(nombre)) : null; return (t && t.extremeUser) || ""; };
  const apoyo = r.helper_name ? technicians.find((x) => plano(x.name) === plano(r.helper_name)) : null;
  const o = {
    EMPRESA: empresaDe ? empresaDe(r) : "", FECHA: ddmmyyyy(r.day), SERVICIO: numOrText(r.servicio), "NOMBRE CLIENTE": r.cliente, "DIRECCIÓN": r.direccion, DPTO: r.departamento, CIUDAD: r.ciudad, BARRIO: r.barrio,
    PRODUCTO: r.producto, "CÓDIGO": r.codigo, TIEMPO: r.tiempo_min, OBSERVACION: r.tipo, TECNICO: r.technician_name, APOYO: r.helper_name,
    USUARIO: extremeDe(r.technician_name), USUARIO2: (apoyo && apoyo.extremeUser) || "",
    "ARMADO?": r.armado, CAUSALES: r.causales, SUBCAUSALES: r.subcausales, NOTAS: r.notas, GARANTIA: r.garantia, SOLUCION: r.solucion, AUDITORIA: r.auditoria,
    "PRIMER PISO": r.primer_piso, "VALOR INSTALACION DE TV": r.valor_tv, "Causal auditada": r.causal_auditada, "Diagnóstico Extreme": r.diagnostico,
    "Nombre Equivalente": r.zona, "Gestión": r.resultado === "Realizado" ? "Realizado" : "En gestión", "Estado Extreme": r.estado_extreme, "Causal Extreme": r.causal_extreme,
    "Región": regionLabel(r.region), COORDINADOR: coordDe(r.departamento),
  };
  return CSV_CARGA_HEADERS.map((h) => (o[h] === undefined || o[h] === null ? "" : o[h]));
}

// Para días cerrados antes de que el histórico guardara la fila completa: el registro de Carga (services) sigue existiendo archivado, así que se reconstruye la fila
// con él (empresa, teléfono, señas, tipo de solicitud, cliente reporta, agencia...) y se le superponen los datos que el histórico guardó al cerrar (técnico, apoyo, resultado,
// causales, diagnóstico y columnas de cierre), porque lo no realizado volvió a pendientes y perdió esos datos en el registro.
export function registroDeHistorico(r, s) {
  const a = { ...(s.asig || {}) };
  if (r.notas) a.notas = r.notas;
  if (r.solucion) a.solucion = r.solucion;
  if (r.primer_piso) a.primerPiso = r.primer_piso;
  return {
    ...s, technicianId: r.technician_id || null, tecnico2Nombre: r.technician_name || s.tecnico2Nombre || "", tecnico3Nombre: r.helper_name || "", rutaOrden: r.ruta_orden ?? s.rutaOrden,
    estadoGestion: r.resultado === "Realizado" ? "Realizado" : "En gestión", estadoExtreme: r.estado_extreme || "", causalExtreme: r.causal_extreme || "",
    causalAuditada: r.causal_auditada || "", diagnostico: r.diagnostico || "", asig: a, _region: r.region, _valorTv: r.valor_tv ?? "",
  };
}

// PENDIENTE que nadie auditó (la pone la plataforma sobre lo que estaba sin auditar): no es un SERVICIO MAL CERRADO. antes = el registro antes del cambio.
const pendienteSinAuditar = (r, antes) => plano(r.causal_auditada) === "PENDIENTE" && !!antes && ["", "PENDIENTE"].includes(plano(antes.causal_auditada)) && !antes.auditoria;

// Columnas de cierre (ARMADO?, CAUSALES, SUBCAUSALES, GARANTIA, AUDITORIA) de un registro del histórico, recalculadas con su causal, diagnóstico y notas.
export function camposCierreDeHistorico(r, antes) {
  const rec = { causalAuditada: r.causal_auditada, causalExtreme: r.causal_extreme, diagnostico: r.diagnostico, tecnico2Nombre: r.technician_name, asig: { notas: r.notas, solucion: r.solucion, primerPiso: r.primer_piso } };
  const x = calcularCierre(rec, r.valor_tv ?? "");
  return { armado: x.armado || null, causales: x.causales || null, subcausales: x.subcausales || null, garantia: x.garantia || null, auditoria: pendienteSinAuditar(r, antes) ? null : x.auditoria || null };
}

// La fila guardada del CSV con otro número de servicio (cuando se corrige el número en el histórico).
export function filaCsvConServicio(fila, numero) {
  const i = CSV_CARGA_HEADERS.indexOf("SERVICIO");
  return Array.isArray(fila) ? fila.map((v, k) => (k === i ? numOrText(numero) : v)) : fila;
}

// Pone en la fila guardada del CSV (fila_csv) lo que se editó del registro, por nombre de columna. antes = el registro antes de editar.
export function parcharFilaCsv(fila, r, antes, { technicians, causales }) {
  if (!Array.isArray(fila)) return fila;
  const f = [...fila];
  const poner = (h, v) => { const i = CSV_CARGA_HEADERS.indexOf(h); if (i >= 0) f[i] = v === undefined || v === null ? "" : v; };
  const tec = technicians.find((x) => x.id === r.technician_id) || technicians.find((x) => plano(x.name) === plano(r.technician_name));
  const apoyo = r.helper_name ? technicians.find((x) => plano(x.name) === plano(r.helper_name)) : null;
  poner("TECNICO", r.technician_name); poner("APOYO", r.helper_name); poner("USUARIO", tec ? tec.extremeUser : ""); poner("USUARIO2", apoyo ? apoyo.extremeUser : "");
  poner("NOMBRE CLIENTE", r.cliente); poner("DIRECCIÓN", r.direccion); poner("CIUDAD", r.ciudad); poner("BARRIO", r.barrio);
  const rec = { causalAuditada: r.causal_auditada, causalExtreme: r.causal_extreme, diagnostico: r.diagnostico, tecnico2Nombre: r.technician_name, asig: { notas: r.notas, solucion: r.solucion, primerPiso: r.primer_piso } };
  // Las filas guardadas sin la columna valor_tv conservan el valor de TV que ya traía su CSV.
  const cierre = cierreAFila(calcularCierre(rec, r.valor_tv ?? f[CSV_CARGA_HEADERS.indexOf("VALOR INSTALACION DE TV")] ?? ""));
  CIERRE_HEADERS.forEach((h, k) => poner(h, cierre[k]));
  if (pendienteSinAuditar(r, antes)) poner("AUDITORIA", "");
  poner("Causal auditada", r.causal_auditada); poner("Diagnóstico Extreme", r.diagnostico); poner("Causal Extreme", r.causal_extreme); poner("Estado Extreme", r.estado_extreme);
  poner("Gestión", r.resultado === "Realizado" ? "Realizado" : "En gestión");
  // El tipo de pago solo se recalcula si cambió la causal (el "Desplazamiento" de un servicio con varios productos va en uno solo y no se puede rehacer desde un registro suelto).
  const causalAntes = plano(antes.causal_auditada || antes.causal_extreme), causalAhora = plano(r.causal_auditada || r.causal_extreme);
  if (causalAntes !== causalAhora) {
    const pago = new Map((causales || []).map((x) => [plano(x.name), x.paymentType || ""]));
    poner("TIPO DE PAGO", pago.get(causalAhora) || "");
  }
  return f;
}

// Fila con la columna FECHA puesta en el día dado. En Carga y en lo guardado, FECHA es la FECHA_PROG que traía la base y no cambia al reprogramar: en el histórico y en los
// reportes cada registro debe salir con el día en que fue (ej. pendiente el 05 y realizado el 06).
export function conFechaDelDia(fila, dia) {
  if (!dia) return fila;
  const i = CSV_CARGA_HEADERS.indexOf("FECHA");
  return fila.map((v, k) => (k === i ? ddmmyyyy(dia) : v));
}

// En el histórico la causal es la AUDITADA y nunca va vacía: lo que nadie auditó dice PENDIENTE. Los armados en almacén traen la suya.
export const causalDelHistorico = (r) => String(r.causal_auditada || "").trim() || (r.tipo === "Armado en almacén" ? "" : "PENDIENTE");

// Lo mismo en la fila del CSV de los registros guardados sin causal (no se modifica lo guardado: se completa al leer). ARMADO? dice entonces PENDIENTE.
function conCausalPendiente(fila, r) {
  const iCa = CSV_CARGA_HEADERS.indexOf("Causal auditada"), iArm = CSV_CARGA_HEADERS.indexOf("ARMADO?");
  const causal = causalDelHistorico(r);
  if (!causal || String(fila[iCa] || "").trim() || String(r.causal_auditada || "").trim()) return fila;
  return fila.map((v, i) => (i === iCa ? causal : i === iArm && v !== "CANCELADOS" ? "PENDIENTE" : v));
}

// Filas del CSV de Carga de filas del histórico: la guardada al finalizar el día (fila_csv) o, en días anteriores, la reconstruida con el registro archivado de Carga y lo que guardó el histórico.
export function filasCsvDeHistorico({ rows, services, technicians, causales, regionLabel, coordDe, empresaDe }) {
  // Los casos de preventiva no son SERVICIO MAL CERRADO, tampoco en las filas guardadas antes de esta regla (no se modifica lo guardado: se corrige al leer).
  const iAud = CSV_CARGA_HEADERS.indexOf("AUDITORIA"), iCa = CSV_CARGA_HEADERS.indexOf("Causal auditada"), iCe = CSV_CARGA_HEADERS.indexOf("Causal Extreme"), iTec = CSV_CARGA_HEADERS.indexOf("TECNICO");
  const sinMalCerradoQueNoAplica = (fila) => (plano(fila[iAud]) === "SERVICIO MAL CERRADO" && noAplicaMalCerrado(fila[iCa], fila[iCe], fila[iTec]) ? fila.map((v, i) => (i === iAud ? "" : v)) : fila);
  const svcById = new Map((services || []).map((s) => [s.id, s]));
  const recs = rows.filter((r) => !Array.isArray(r.fila_csv)).map((r) => { const s = svcById.get(r.service_id); return s ? { r, rec: registroDeHistorico(r, s) } : null; }).filter(Boolean);
  const filas = filasCsvCarga({ registros: recs.map((x) => x.rec), technicians, causales, valorTvDe: (s) => s._valorTv, regionLabelDe: (s) => regionLabel(s._region), coordDe });
  const reconstruida = new Map(recs.map((x, i) => [x.r.id, filas[i]]));
  const ctx = { technicians, regionLabel, coordDe, empresaDe };
  return rows.map((r) => conFechaDelDia(conCausalPendiente(sinMalCerradoQueNoAplica(Array.isArray(r.fila_csv) ? r.fila_csv : reconstruida.get(r.id) || filaDesdeHistorico(r, ctx)), r), r.day));
}
