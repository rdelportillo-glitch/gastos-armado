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

/* ---------- Reprogramar dejando el registro del día (Comercial → Leads y cotizaciones) ---------- */
// El cliente pide otro día, pero lo de hoy también cuenta: del registro salen dos.
//  · el de hoy es la "foto": sigue con su técnico, que lo cierra con su resultado; al finalizar el día va al histórico y no vuelve a Pendientes;
//  · el mismo registro (conserva el enlace con la orden) pasa a la fecha nueva sin resultado: Pendiente en Asignación o, si se elige técnico, En gestión en Carga.
// Si el registro todavía no tiene técnico (o su día no ha llegado) no hay visita que dejar registrada: solo cambia de fecha.

// Registros de un servicio que se pueden reprogramar: los que siguen abiertos.
export const abiertos = (s) => !!(s && s.asig) && !s.finalizedAt && !s.asig.cancelada && !s.asig.anulada && !s.asig.reprogramado && ["Pendiente", "En gestión"].includes(s.estadoGestion);
export const dejaRegistro = (s, hoy) => s.estadoGestion === "En gestión" && !!s.technicianId && String(s.date) <= hoy;

export function reprogramarDejandoElDia({ registros, nuevaFecha, hoy, userId, nuevoId, destino = null, motivo = "", ahora = new Date().toISOString() }) {
  const fechaTexto = `${nuevaFecha.slice(8, 10)}/${nuevaFecha.slice(5, 7)}/${nuevaFecha.slice(0, 4)}`;
  const nota = `Reprogramado para el ${fechaTexto}${motivo ? `: ${motivo}` : ""}`;
  const fotos = [], movidos = new Map();
  registros.filter(abiertos).forEach((s) => {
    // Lo anotado al auditar o al asignar es de la visita de hoy: el registro nuevo empieza limpio.
    const { notas, solucion, primerPiso, valorPagarTecnico, porAsignar, devueltoFecha, motivoDevolucion, tecnicoOriginal, asignacionDirecta, ...asig } = s.asig;
    const limpio = { ...s, date: nuevaFecha, fechaProg: nuevaFecha, estadoGestion: "Pendiente", technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null,
      estadoExtreme: "", causalExtreme: "", causalAuditada: "", diagnostico: "", asig: { ...asig, reprogramadoDe: s.date, reprogramadoEn: ahora, reprogramadoPor: userId } };
    movidos.set(s.id, destino ? conTecnico(limpio, { ...destino, fecha: nuevaFecha }) : limpio);
    if (!dejaRegistro(s, hoy)) return;
    const { solicitudId, armadoKey, ...asigFoto } = s.asig; // la foto no es otra unidad por armar en el almacén
    fotos.push({ ...s, id: nuevoId(), createdAt: ahora, finalizedAt: null, finalizedBy: null,
      asig: { ...asigFoto, notas: [asigFoto.notas, nota].filter(Boolean).join(" · "), reprogramado: { para: nuevaFecha, en: ahora, por: userId, registro: s.id, motivo } } });
  });
  return { fotos, movidos };
}
