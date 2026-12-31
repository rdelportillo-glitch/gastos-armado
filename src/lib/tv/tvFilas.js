// La instalación de TV de un cliente de Jamar no es un registro de Carga: es una fila aparte (PARTICULAR · INSTTV) que acompaña a su servicio.
// Aquí está la regla común para la tabla de Carga, su CSV y el archivo de Cargue a APP.
import { esParticular, textoPulgadas, tvLlevaInstalacion } from "./tvText.js";
import { valorACobrar } from "./tvCobro.js";
import { esFotoReprogramada } from "../asignacion/reprogramar.js";

// servicio → { s, o }: la oferta que lleva instalación y el último registro del servicio al que acompaña (ni cancelado ni reprogramado).
export function instalacionesPorServicio(registros, ofertaDe) {
  const out = new Map();
  (registros || []).forEach((s) => {
    const servicio = String(s.servicioExterno);
    const o = ofertaDe(servicio);
    if (tvLlevaInstalacion(o) && !esParticular(servicio) && !esFotoReprogramada(s) && !(s.asig && s.asig.cancelada)) out.set(servicio, { s, o });
  });
  return out;
}

export const productoTv = (o) => [`Instalación de TV ${textoPulgadas(o)}`.trim(), o.estado === "Indeciso" ? "(por confirmar)" : ""].filter(Boolean).join(" ");
export const minutosTv = (o) => (Number(o.tiempo_min) > 0 ? Number(o.tiempo_min) : 30);
// El valor solo va cuando la instalación quedó Realizada (la misma regla del CSV de Carga).
export const valorTvRealizada = (o) => (o.ejecucion === "Realizada" ? [o.valor_facturado, o.valor_cobrado, valorACobrar(o)].map(Number).find((x) => x > 0) || "" : "");
