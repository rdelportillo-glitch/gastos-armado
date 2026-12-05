// Carga → Por asignar → Reprogramar. Del registro salen dos:
//  · el mismo registro (conserva sus enlaces: orden de Programación, almacén, TV particular) pasa Pendiente a la fecha nueva, en Asignación;
//  · una "foto" del día queda en Carga SIN ASIGNAR (No realizado): al finalizar el día va al histórico y NO vuelve a Pendientes.
export const SIN_ASIGNAR_CAUSAL = "SIN ASIGNAR";

export const esFotoReprogramada = (s) => !!(s && s.asig && s.asig.reprogramado);

// registros: los de un servicio en Por asignar. dia: fecha con la que queda la foto en Carga. nuevaFecha: fecha en que vuelve a Asignación.
// Devuelve { fotos, movidos } (movidos: Map id → registro ya cambiado).
export function reprogramar({ registros, dia, nuevaFecha, userId, nuevoId, ahora = new Date().toISOString() }) {
  const fechaTexto = `${nuevaFecha.slice(8, 10)}/${nuevaFecha.slice(5, 7)}/${nuevaFecha.slice(0, 4)}`;
  const fotos = [], movidos = new Map();
  registros.forEach((s) => {
    const { porAsignar, devueltoFecha, motivoDevolucion, tecnicoOriginal, ...asig } = s.asig || {};
    movidos.set(s.id, { ...s, date: nuevaFecha, fechaProg: nuevaFecha, asig: { ...asig, reprogramadoDe: dia, reprogramadoEn: ahora, reprogramadoPor: userId } });
    // La foto no se enlaza con la solicitud de almacén (no es otra unidad por armar).
    const { solicitudId, armadoKey, ...asigFoto } = asig;
    fotos.push({
      ...s, id: nuevoId(), date: dia, fechaProg: dia, technicianId: null, tecnico2Nombre: SIN_ASIGNAR_CAUSAL, tecnico3Nombre: "", rutaOrden: null,
      estadoGestion: "En gestión", estadoExtreme: "No realizado", causalExtreme: "", causalAuditada: SIN_ASIGNAR_CAUSAL, diagnostico: `Reprogramado para ${fechaTexto}`,
      responsibleUserId: userId, createdAt: ahora, finalizedAt: null, finalizedBy: null,
      asig: { ...asigFoto, reprogramado: { para: nuevaFecha, en: ahora, por: userId, registro: s.id } },
    });
  });
  return { fotos, movidos };
}
