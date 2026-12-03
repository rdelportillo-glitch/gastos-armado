// Gestión preventiva: archivo de Jamar (ATOM) con lo que cada cliente respondió, para no volver a llamar a quien ya confirmó. Sin dependencias, para probarlo aparte.
// Los datos viajan del Excel directo a la base: no se guardan en el código ni en el repositorio.

const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
export const claveServicio = (s) => String(s ?? "").replace(/\s+/g, "").replace(/\.0+$/, "").replace(/^0+/, "");
export const PREFIJO_JAMAR = "Jamar (";
export const esDeJamar = (llamada) => String((llamada && llamada.created_by_name) || "").startsWith(PREFIJO_JAMAR);

// Número de serie de Excel, "04/12/2026" (día/mes/año) o "2026-12-04" → "2026-12-04"; "" si no es una fecha.
export function fechaIso(v) {
  let y, m, d;
  if (typeof v === "number") { const x = new Date(Math.round((Math.floor(v) - 25569) * 86400000)); y = x.getUTCFullYear(); m = x.getUTCMonth() + 1; d = x.getUTCDate(); }
  else {
    const s = String(v ?? "").trim();
    let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (r) [y, m, d] = [r[1], r[2], r[3]].map(Number);
    else { r = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/); if (!r) return ""; [d, m, y] = [r[1], r[2], r[3]].map(Number); }
  }
  const x = new Date(Date.UTC(y, m - 1, d));
  if (y < 2020 || y > 2100 || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export const tipoRespuesta = (texto) => { const t = plano(texto); return t.startsWith("CONFIRM") ? "confirmo" : t.startsWith("CANCEL") ? "cancelo" : t.startsWith("NO CONTEST") ? "nocontesto" : "otro"; };

const COLUMNAS = {
  origen: ["ORIGEN"], gestion: ["FECHA DE GESTION"], servicio: ["NUMERO DE SERVICIO", "SERVICIO"],
  fecha: ["FECHA PROGRAMADA DEL SERVICIO ARMADO", "FECHA PROGRAMADA DEL SERVICIO", "FECHA PROGRAMADA", "FECHA_PROG"],
  intento: ["NUMERO DE INTENTO DE CONTACTO", "INTENTO"], resultado: ["RESULTADO DE LA GESTION", "RESULTADO"],
};

// aoa: la hoja como arreglo de arreglos (header: 1, raw: true). Las columnas se ubican por su título. Si un servicio se repite en la misma fecha, vale el último intento.
export function leerConfirmaciones(aoa) {
  const cab = ((aoa || [])[0] || []).map(plano);
  const col = Object.fromEntries(Object.entries(COLUMNAS).map(([k, nombres]) => [k, cab.findIndex((h) => nombres.includes(h))]));
  if (col.servicio < 0 || col.fecha < 0 || col.resultado < 0) throw new Error("No encuentro las columnas Número de servicio, Fecha programada del servicio y Resultado de la gestión en la primera hoja.");
  const dato = (r, k) => (col[k] < 0 ? "" : r[col[k]] ?? "");
  const m = new Map();
  let sinDatos = 0;
  aoa.slice(1).forEach((r) => {
    const servicio = claveServicio(dato(r, "servicio")), fecha = fechaIso(dato(r, "fecha"));
    if (!servicio && !String(dato(r, "resultado")).trim()) return;
    if (!servicio || !fecha) { sinDatos++; return; }
    const fila = { servicio, fecha, origen: String(dato(r, "origen")).trim(), gestion: fechaIso(dato(r, "gestion")), intento: Number(dato(r, "intento")) || 1, resultado: String(dato(r, "resultado")).trim() };
    fila.tipo = tipoRespuesta(fila.resultado);
    const k = `${fecha}|${servicio}`, antes = m.get(k);
    if (!antes || fila.intento >= antes.intento) m.set(k, fila);
  });
  return { filas: [...m.values()], sinDatos };
}

// Qué se hace con cada fila. grupoDe(fecha, servicio) → servicio de la lista de ese día (o null) · estadoDe(fecha, servicio) → { estado, ultima }.
//   confirmar: confirmó y está sin gestionar (o no contestó antes) · retirar: canceló y está cargado en la asignación · sinCargar: canceló y todavía no está cargado
//   ya: ya está registrado así · conflicto: el equipo registró otra cosa (no se toca) · pendiente: no contestó u otra respuesta (sigue por llamar)
export function analizar(filas, { grupoDe, estadoDe }) {
  const abierto = (e) => e === "Por llamar" || e === "No contesta";
  return filas.map((f) => {
    const g = grupoDe(f.fecha, f.servicio), e = estadoDe(f.fecha, f.servicio);
    const retirado = !!(g && g.retirado) || ["Cancela", "Cliente arma", "Reprogramado"].includes(e.estado);
    let accion = "pendiente";
    if (f.tipo === "confirmo") accion = retirado ? "conflicto" : abierto(e.estado) ? "confirmar" : "ya";
    else if (f.tipo === "cancelo") accion = retirado ? "ya" : e.estado === "Confirmado" && !esDeJamar(e.ultima) ? "conflicto" : g ? "retirar" : "sinCargar";
    return { ...f, grupo: g || null, estado: e.estado, accion };
  });
}
