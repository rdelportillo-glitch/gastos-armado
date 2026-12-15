// Textos de la instalación de TV (solo depende de las reglas de cobro, para usarlos también en los PDF de rutas).
import { valorACobrar, televisoresDe } from "./tvCobro.js";

export const fmtCOP = (n) => "$ " + Math.round(Number(n) || 0).toLocaleString("es-CO");

// Instalaciones a clientes particulares (no vienen de Jamar): número de servicio con consecutivo propio, INSTTV-0001 (las primeras se crearon como INSTV-0001).
export const esParticular = (servicio) => /^INSTT?V-\d+$/i.test(String(servicio ?? "").trim());
// Código y observación con que sale en el Histórico cada instalación de TV, y número de un particular escrito con ese prefijo.
export const CODIGO_INSTTV = "INSTTV";
export const numeroInstTv = (servicio) => String(servicio ?? "").trim().replace(/^INSTV-/i, "INSTTV-");

// "a, b y c"
export const unir = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);
const adicionalesDe = (t) => (t.adicionales || []).map((a) => String(a.nombre || "").toLowerCase()).filter(Boolean);

// Tamaño de lo que se instala: 55"  o, con varios televisores, 2 TV: 65" y 43".
export function textoPulgadas(o) {
  const tvs = televisoresDe(o);
  if (!tvs) return o && o.pulgadas ? `${o.pulgadas}"` : "";
  return `${tvs.length} TV: ${unir(tvs.map((t) => `${t.pulgadas}"`))}`;
}

// Con varios televisores, cada uno con sus adicionales: 65" + soporte de tv; 43". "" si es uno solo.
export function detalleTvs(o) {
  const tvs = televisoresDe(o);
  return tvs ? tvs.map((t) => { const ad = adicionalesDe(t); return `${t.pulgadas}"${ad.length ? ` + ${ad.join(", ")}` : ""}`; }).join("; ") : "";
}

function tvTextoBase(o) {
  if (!o) return "";
  const acciones = Array.isArray(o.adicionales) && o.adicionales.length
    ? o.adicionales.map((a) => String(a.nombre || "").toLowerCase()).filter(Boolean)
    : [o.desmonte_tv && "desmonte TV anterior", o.organizar_cables && "organizar cables", o.mover_punto && "mover punto eléctrico"].filter(Boolean);
  const tvs = televisoresDe(o);
  if (o.estado === "Aceptó") {
    return [tvs ? `INSTALAR ${tvs.length} TV (${detalleTvs(o)})` : `INSTALAR TV${o.pulgadas ? ` ${o.pulgadas}"` : ""}`, `cobrar ${fmtCOP(valorACobrar(o))}${o.descuento_cliente ? " (con descuento)" : ""}`,
      o.forma_pago ? `${o.forma_pago.toLowerCase()}${o.forma_pago === "Transferencia" && !o.comprobante_ok ? " (comprobante pendiente)" : ""}` : "",
      !tvs && acciones.length ? `+ ${acciones.join(", ")}` : ""].filter(Boolean).join(" · ");
  }
  if (o.estado === "Indeciso") return `TV INDECISO: conversar en casa${textoPulgadas(o) ? ` (${textoPulgadas(o)})` : ""}${o.valor_total ? ` · ${fmtCOP(valorACobrar(o))}${o.descuento_cliente ? " (con descuento)" : ""}` : ""}`;
  // Gestiones negativas o sin resultado: el técnico también las ve.
  const intentos = Number(o.intentos) || 0;
  const veces = `${intentos} intento${intentos === 1 ? "" : "s"}`;
  if (o.estado === "No aceptó") return `TV: el cliente no aceptó${o.objecion ? ` (${o.objecion})` : ""}`;
  if (o.estado === "Rellamar" || o.estado === "No contactado") return `TV: el cliente no contestó (${veces})`;
  if (o.estado === "Por llamar") return "TV: sin gestionar";
  if (o.estado === "Cancelado") return "TV: instalación cancelada";
  return "";
}

// Cómo se ve la instalación en los PDF de rutas, en la asignación y en la ruta del técnico (lo que el técnico debe saber).
// Si quien gestionó la TV dejó un comentario (Observación de la llamada), va al final con el prefijo "Obs. TV:".
export function tvTexto(o) {
  const t = tvTextoBase(o);
  const obs = String((o && o.observacion) || "").replace(/\s+/g, " ").trim();
  return obs ? `${t ? `${t} · ` : ""}Obs. TV: ${obs}` : t;
}

// ¿Este producto es de los que llevan la instalación de TV (panel de TV, centro de entretenimiento, mesa flotante)? Sirve para poner el aviso de TV en la fila del panel y no en la de otro producto del mismo servicio.
// Mira la sublínea si se conoce (igual que la agenda de Instalación de TV) y, si no, el nombre del producto. Las sublíneas por defecto son las de la configuración de Instalación de TV.
export const TV_SUBLINEAS_DEFECTO = ["PANEL DE TV", "CENTRO ENTRETEN", "MESA FLOTANTE"];
const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const palabras = (s) => plano(s).split(/[^A-Z0-9]+/).filter(Boolean);
export function esProductoTv(r, sublineas = TV_SUBLINEAS_DEFECTO) {
  if (!r) return false;
  const sub = plano(r.sublinea).trim();
  if (sub && sublineas.some((s) => sub.includes(plano(s).trim()))) return true;
  const nombre = palabras(r.producto);
  return sublineas.some((s) => { const w = palabras(s).filter((x) => x !== "DE" && x !== "DEL"); return w.length > 0 && w.every((x) => nombre.some((n) => n.startsWith(x))); });
}

// Servicios que NO son un armado nuevo: desarme, empaque, recogida, garantía y cambio o instalación de pieza (el producto ya estaba armado y el TV ya instalado, o se lo llevan).
// No hay TV que instalar: no deben entrar a la agenda de llamadas de Instalación de TV. Se mira lo que trae la base de Jamar en cada producto (asig):
//   tipoArmado (EMPAQUE_Y_DESARME, ARMADO_GARANTIA) · tipo (OBSERVACION: DESARME, EMPAQUE, INSTALACIÓN DE PIEZA) · reporta (CLIENTE REPORTA: CAMBIO PARCIAL, INST-PIEZA, ...).
export function sinMontajeTv(a) {
  if (!a) return false;
  const ta = plano(a.tipoArmado), ti = plano(a.tipo).trim(), re = plano(a.reporta);
  if (/(EMPAQUE|DESARME|GARANTIA)/.test(ta)) return true;
  if (/^(DESARME|EMPAQUE|INSTALACION DE PIEZA)/.test(ti)) return true;
  return /(DESARME|EMPAQUE|RECOGIDA|GARANTIA|CAMBIO PARCIAL|INST[- .]?PIEZA|INSTALACION DE PIEZA|CAMBIO DE PIEZA|LUCES LED)/.test(re);
}

// Aceptó / Indeciso son las que suman tiempo a la ruta y llevan instalación.
export const tvLlevaInstalacion = (o) => !!o && (o.estado === "Aceptó" || o.estado === "Indeciso");
