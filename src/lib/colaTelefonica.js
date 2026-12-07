// Gestión telefónica: una sola cola con las llamadas de tres procesos (sin dependencias). No guarda nada: cada llamada se registra en su proceso de siempre.
//  - tv: servicios con panel o centro de TV por ofrecer la instalación (Instalación de TV → Agenda de llamadas).
//  - cancela: servicios que Extreme cerró como CLIENTE CANCELA (Monitoreos → Auditorías); entran al cargar el reporte de Extreme.
//  - auditoria: instalaciones de TV registradas como No realizada en Ejecución y cobro (Instalación de TV → Auditorías).

export const PROCESOS = {
  tv: { nombre: "Instalación de TV", color: "blue" },
  cancela: { nombre: "Cliente cancela", color: "red" },
  auditoria: { nombre: "Auditoría de TV", color: "amber" },
};

// Orden de atención: primero las rellamadas que ya tocan, luego lo que no se ha llamado (por orden de llegada), después los que no contestaron
// y al final las rellamadas programadas para más tarde.
export const TURNOS = { VENCIDA: 0, NUEVA: 1, REINTENTO: 2, PROGRAMADA: 3 };

const ms = (v) => { const t = Date.parse(v || ""); return Number.isNaN(t) ? 0 : t; };
const telefonosDe = (txt) => [...new Set(String(txt || "").match(/\d{7,}/g) || [])];

// queue / offerBy: la cola de la agenda de TV y sus ofertas.
export function colaTv({ queue, offerBy, hoy, ahora }) {
  const out = [];
  (queue || []).forEach((c) => {
    if (c.retirado) return;
    const o = offerBy.get(String(c.servicio)) || null;
    let turno, estado, orden;
    const llegada = c.createdAt || c.fechaProg;
    if (!o) {
      if (String(c.fechaProg || "") < hoy) return; // el día del armado ya pasó: no hay a qué ofrecerle la instalación
      turno = TURNOS.NUEVA; estado = "Por llamar"; orden = ms(llegada);
    } else {
      if (o.ejecucion || !(o.estado === "Rellamar" || (o.estado === "Indeciso" && o.proxima_llamada))) return;
      const prox = ms(o.proxima_llamada);
      if (!prox) { turno = TURNOS.REINTENTO; estado = "Rellamar"; orden = ms(o.updated_at); }
      else { turno = prox <= ahora ? TURNOS.VENCIDA : TURNOS.PROGRAMADA; estado = turno === TURNOS.VENCIDA ? "Rellamar ya" : "Rellamar más tarde"; orden = prox; }
    }
    out.push({
      id: `tv|${c.servicio}`, proceso: "tv", turno, orden, desempate: String(c.fechaProg || ""), estado, llegada, servicio: String(c.servicio), cliente: c.cliente || "", telefonos: c.telefonos || [],
      ciudad: c.ciudad || "", departamento: c.departamento || "", tecnico: c.tecnicoNombre || "", detalle: (c.productos || []).join(" · "), fecha: c.fechaProg || "", intentos: o ? o.intentos || 0 : 0,
      proxima: o ? o.proxima_llamada || "" : "", cand: c, oferta: o,
    });
  });
  return out;
}

// servicios: cancelados ya completados con cliente y estado de auditoría (completarCancelados).
export function colaCancela(servicios) {
  return (servicios || []).filter((g) => g.est.estado === "Por llamar" || g.est.estado === "No contesta").map((g) => {
    const nueva = g.est.estado === "Por llamar";
    const llegada = g.cargado || g.dia;
    return {
      id: `cancela|${g.llave}`, proceso: "cancela", turno: nueva ? TURNOS.NUEVA : TURNOS.REINTENTO, orden: ms(nueva ? llegada : g.est.ultima && g.est.ultima.created_at), desempate: g.dia,
      estado: nueva ? "Por llamar" : "No contesta", llegada, servicio: g.servicio, cliente: g.cliente, telefonos: telefonosDe(g.telefono), ciudad: g.ciudad, departamento: g.departamento,
      tecnico: g.tecnico, detalle: g.productos.join(" · "), fecha: g.dia, intentos: g.est.intentos, proxima: "", grupo: g,
    };
  });
}

// ofertas: las de TV registradas como No realizada; auditorias: Map(offer_id → auditoría); tecnicoDe(oferta) → { id, name }.
export function colaAuditoria({ ofertas, auditorias, tecnicoDe, desde }) {
  const out = [];
  (ofertas || []).forEach((o) => {
    if (o.ejecucion !== "No realizada") return;
    const llegada = o.ejecucion_at || o.fecha_prog || "";
    if (desde && String(llegada).slice(0, 10) < desde) return;
    const a = auditorias.get(o.id) || null;
    if (a && a.resultado !== "No contesta") return; // ya auditada (o copiada de un monitoreo)
    const tec = tecnicoDe(o);
    out.push({
      id: `auditoria|${o.id}`, proceso: "auditoria", turno: a ? TURNOS.REINTENTO : TURNOS.NUEVA, orden: ms(a ? a.auditado_at : llegada), desempate: String(o.fecha_prog || ""),
      estado: a ? "No contesta" : "Por llamar", llegada, servicio: String(o.servicio), cliente: o.cliente || "", telefonos: telefonosDe(o.telefonos), ciudad: o.ciudad || "", departamento: o.departamento || "",
      tecnico: tec.name || "", detalle: o.ejecucion_nota ? `No realizada: ${o.ejecucion_nota}` : "Instalación no realizada", fecha: o.fecha_prog || "", intentos: a ? 1 : 0, proxima: "", oferta: o, auditoria: a, tec,
    });
  });
  return out;
}

export const ordenarCola = (items) => [...items].sort((a, b) => a.turno - b.turno || a.orden - b.orden || a.desempate.localeCompare(b.desempate) || a.servicio.localeCompare(b.servicio));
