// Trabajos en los que se gasta vinipel (la base de la tasa de uso): desarmes, empaques y garantías. Un armado normal no cuenta.
//  · Desarme / Empaque: trabajo realizado cuya causal, tipo de servicio, "Cliente reporta" o TIPOARMADO lo dice.
//  · Garantía: la visita que llega como garantía y se realizó, o el producto que queda en garantía (NO ARMADO POR NOVEDAD o ARMADO CON NOVEDAD).
// Cada registro cuenta una sola vez. `realizado` es la regla general de trabajo hecho (trabajoCuenta en App.jsx).
const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
const CAUSALES_GARANTIA = new Set(["NO ARMADO POR NOVEDAD", "ARMADO CON NOVEDAD"]);

export function tipoTrabajoVinipel(s, realizado) {
  const a = s.asig || {};
  if (a.anulada) return null;
  const causal = plano(s.causalAuditada || s.causalExtreme);
  if (realizado) {
    if (causal === "DESARMADO DE MULTIMUEBLE") return "Desarme";
    if (causal === "EMPAQUE") return "Empaque";
    const textos = [s.observacionTrabajo, s.serviceType, a.tipo, a.reporta, a.tipoArmado].map(plano);
    for (const t of textos) { // en orden: lo más específico del registro primero (TIPOARMADO puede decir EMPAQUE_Y_DESARME)
      if (t.includes("DESARM")) return "Desarme";
      if (t.includes("EMPAQUE")) return "Empaque";
    }
    if (textos.some((t) => t.includes("GARANTIA"))) return "Garantía";
  }
  // Producto que queda en garantía: cuenta aunque no se haya podido armar. "N.A.N" es la marca de los registros antiguos.
  if (CAUSALES_GARANTIA.has(causal) || plano(s.observacionTrabajo) === "N.A.N") return "Garantía";
  return null;
}

// Unidades por tipo de una lista de registros: { desarmes, empaques, garantias, total }.
export function contarTrabajosVinipel(lista, esRealizado) {
  const r = { desarmes: 0, empaques: 0, garantias: 0, total: 0 };
  const campo = { Desarme: "desarmes", Empaque: "empaques", "Garantía": "garantias" };
  lista.forEach((s) => {
    const t = tipoTrabajoVinipel(s, esRealizado(s));
    if (!t) return;
    const q = Number(s.quantity) || 1;
    r[campo[t]] += q; r.total += q;
  });
  return r;
}
