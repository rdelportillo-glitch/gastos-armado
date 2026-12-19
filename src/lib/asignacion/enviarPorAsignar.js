// Carga → Auditoría / Edición: enviar registros a la pestaña "Por asignar". Quedan igual que los que salen como SIN ASIGNAR del paso 3 de Asignación:
// Pendientes, sin técnico, sin apoyo y sin orden de ruta, con la fecha que tenían; si no se asignan, entran solos a la siguiente asignación.
import { sinMarcaDevolucion } from "./cambioTecnico";

// Por qué un registro de Carga no se puede enviar ("" = sí se puede).
export function motivoNoVaAPorAsignar(s) {
  const a = s.asig;
  if (!a || !a.servicio) return "no vino de Asignación";
  if (a.reprogramado) return "ya se reprogramó";
  if (a.cancelada || a.anulada || a.motivoDevolucion === "CANCELACION EN PREVENTIVA") return "está cancelado";
  if (a.armadoAlmacen || s.estadoGestion === "Realizado") return "ya está realizado";
  if (s.finalizedAt || s.estadoGestion !== "En gestión") return "no está En gestión";
  // Las marcas de una devolución (ALMACEN, SOBRECARGA...) se quitan solas; un resultado de Extreme o una causal auditada no se borran.
  const limpio = { ...s, ...sinMarcaDevolucion(s) };
  if (limpio.estadoExtreme || limpio.causalExtreme || limpio.causalAuditada) return "ya tiene resultado de Extreme o causal auditada";
  return "";
}

// Motivo que queda guardado cuando una persona le quita el técnico desde Carga.
export const QUITADO_EN_CARGA = "Se le quitó el técnico en Carga";
export function aPorAsignar(s) {
  const { porAsignar, devueltoFecha, motivoDevolucion, tecnicoOriginal, ...limpia } = s.asig;
  return { ...s, ...sinMarcaDevolucion(s), technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoGestion: "Pendiente", fechaProg: s.date, asig: { ...limpia, porAsignar: s.date, ...(s.technicianId ? { motivoSinTecnico: QUITADO_EN_CARGA } : {}) } };
}
