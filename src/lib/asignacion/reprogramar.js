// Carga → Por asignar → Reprogramar. Del registro salen dos:
//  · el mismo registro (conserva sus enlaces: orden de Programación, almacén, TV particular) pasa a la fecha nueva: Pendiente en Asignación
//    o, si se elige técnico, directo a Carga En gestión;
//  · una "foto" del día queda en Carga SIN ASIGNAR (No realizado): al finalizar el día va al histórico y NO vuelve a Pendientes.
export const SIN_ASIGNAR_CAUSAL = "SIN ASIGNAR";

export const esFotoReprogramada = (s) => !!(s && s.asig && s.asig.reprogramado);

// Registro que sale de Por asignar directo a Carga con técnico. tecnicoOriginal null: Asignación no le puso técnico; así sale en el documento de Cambio de técnico.
export function conTecnico(s, { tecnico, fecha, orden, region }) {
  const { porAsignar, devueltoFecha, ...asig } = s.asig || {};
  return { ...s, technicianId: tecnico.id, tecnico2Nombre: tecnico.name, tecnico3Nombre: "", rutaOrden: orden, estadoGestion: "En gestión", date: fecha, fechaProg: fecha,
    asig: { ...asig, ...(region !== null && region !== undefined ? { region } : {}), tecnicoOriginal: null } };
}

// registros: los de un servicio en Por asignar. dia: fecha con la que queda la foto en Carga. nuevaFecha: fecha en que vuelve a Asignación
// o, si viene destino ({ tecnico, orden, region }), en que queda en Carga con ese técnico.
// Devuelve { fotos, movidos } (movidos: Map id → registro ya cambiado).
export function reprogramar({ registros, dia, nuevaFecha, userId, nuevoId, destino = null, ahora = new Date().toISOString() }) {
  const fechaTexto = `${nuevaFecha.slice(8, 10)}/${nuevaFecha.slice(5, 7)}/${nuevaFecha.slice(0, 4)}`;
  const fotos = [], movidos = new Map();
  registros.forEach((s) => {
    const { porAsignar, devueltoFecha, motivoDevolucion, tecnicoOriginal, ...asig } = s.asig || {};
    const movido = { ...s, date: nuevaFecha, fechaProg: nuevaFecha, asig: { ...asig, reprogramadoDe: dia, reprogramadoEn: ahora, reprogramadoPor: userId } };
    movidos.set(s.id, destino ? conTecnico(movido, { ...destino, fecha: nuevaFecha }) : movido);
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
