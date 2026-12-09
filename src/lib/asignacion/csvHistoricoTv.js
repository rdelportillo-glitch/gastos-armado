// CSV del Histórico de asignación: cada instalación de TV es un registro aparte (empresa PARTICULAR, observación y código INSTTV, consecutivo INSTTV-0001),
// tanto las de clientes de Jamar (además del registro original de Jamar) como las de particulares (que ya son un solo registro). No cambia lo guardado.
import { CSV_CARGA_HEADERS } from "./csvCarga";
import { ddmmyyyy } from "./outputs";
import { esParticular, numeroInstTv, CODIGO_INSTTV } from "../tv/tvText";

const EMPRESA = "PARTICULAR";
const VALOR = "VALOR INSTALACION DE TV";
const iValor = () => CSV_CARGA_HEADERS.indexOf(VALOR);
const poner = (fila, cambios) => fila.map((v, i) => (Object.prototype.hasOwnProperty.call(cambios, CSV_CARGA_HEADERS[i]) ? cambios[CSV_CARGA_HEADERS[i]] : v));

// Filas de los registros guardados (rows[i] ↔ filas[i]).
//   · Particulares: salen con número, observación y código INSTTV; si les faltaba el valor (registrado después del cierre) se completa con valorParticular (servicio → valor).
//   · Jamar: si la instalación sale como registro aparte (conRegistroTv), el valor va allá y no en la línea del mueble, para no sumarlo dos veces.
export function filasHistoricoConTv({ rows, filas, conRegistroTv, valorParticular }) {
  return rows.map((r, i) => {
    const servicio = String(r.servicio);
    if (!esParticular(servicio)) return conRegistroTv.has(servicio) ? poner(filas[i], { [VALOR]: "" }) : filas[i];
    const guardado = String(filas[i][iValor()] ?? "").trim();
    const falta = !guardado && r.resultado === "Realizado" ? valorParticular.get(servicio) : "";
    return poner(filas[i], { EMPRESA, SERVICIO: numeroInstTv(servicio), OBSERVACION: CODIGO_INSTTV, "CÓDIGO": CODIGO_INSTTV, ...(falta ? { [VALOR]: falta } : {}) });
  });
}

// Fila del registro de una instalación de TV de un cliente de Jamar (r viene de cargarTvEfectivas).
export function filaCsvDeTv(r, { usuario, regionLabel, coordDe }) {
  const o = {
    EMPRESA, FECHA: ddmmyyyy(r.day), SERVICIO: r.numeroTv || r.servicio, "NOMBRE CLIENTE": r.cliente, "DIRECCIÓN": r.direccion, TELEFONO: r.telefono, DPTO: r.departamento, CIUDAD: r.ciudad, BARRIO: r.barrio,
    PRODUCTO: r.producto, "CÓDIGO": CODIGO_INSTTV, TIEMPO: r.tiempo_min, OBSERVACION: CODIGO_INSTTV, TECNICO: r.technician_name, USUARIO: usuario,
    "ARMADO?": "SI", NOTAS: `Servicio Jamar ${r.servicio}`, [VALOR]: r.valorTv, "Causal auditada": "CAL-TRA ARMADO DE MULTIMUEBLE", "Gestión": "Realizado",
    "Región": regionLabel(r.region), COORDINADOR: coordDe(r.departamento),
  };
  return CSV_CARGA_HEADERS.map((h) => (o[h] === undefined || o[h] === null ? "" : o[h]));
}

// Pone cada registro de TV justo debajo de las líneas de su servicio ese día (si no están, al final de ese día). lista y tv: [{ r, fila }], lista ya ordenada por día descendente.
export function intercalarTv(lista, tv) {
  const out = [...lista];
  tv.forEach((x) => {
    let pos = -1;
    out.forEach((y, i) => { if (y.r.day === x.r.day && String(y.r.servicio) === String(x.r.servicio)) pos = i; });
    if (pos < 0) out.forEach((y, i) => { if (y.r.day >= x.r.day) pos = i; });
    out.splice(pos + 1, 0, x);
  });
  return out;
}
