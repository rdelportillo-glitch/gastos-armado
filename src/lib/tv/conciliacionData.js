// Lectura y escritura de la conciliación de Instalación de TV (sql/89; solo administrador).
import { supabase } from "../supabaseClient";
import { cruzar, filasNuevas, buscarTecnico, esNomina, integrarBanco, normRef } from "./conciliacion";
import { valorBiver } from "./tvCobro";
import { loadOffersRange } from "./tvData";

const falta = (e) => new Error(/banco_(documento|pagador|fecha|archivo)/i.test(e.message) ? "Falta correr el SQL del reporte del banco (sql/92) en Supabase." : /tv_transferencias|tv_conciliaciones|tv_soporte_hashes|schema cache|does not exist/i.test(e.message) ? "Falta correr el SQL de la conciliación (sql/89) en Supabase." : e.message);
const trozos = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

async function todo(tabla, orden) {
  const out = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase.from(tabla).select("*").order(orden);
    if (orden !== "path") q = q.order("id"); // paginación estable
    const { data, error } = await q.range(start, start + 999);
    if (error) throw falta(error);
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

// Lo que debe llegar por una instalación: el valor enviado a Biver; si no lo registraron, la tarifa.
export const huellasDe = (hashes) => new Map((hashes || []).map((h) => [h.path, h.hash]));
export const instalacionDe = (o, huellas) => ({
  id: o.id, fecha: o.fecha_prog, tecnicoId: o.sin_tecnico ? null : o.tecnico_id,
  huella: (huellas && huellas.get(o.soporte_pago_path)) || null,
  nomina: [o.ejecucion_nota, o.comprobante_ref].some(esNomina),
  valor: Number(o.valor_facturado) > 0 ? Number(o.valor_facturado) : valorBiver(o) || 0,
  referencia: o.comprobante_ref || null, oferta: o,
});
export const transferenciaDe = (t) => ({ id: t.id, fecha: t.fecha, valor: Number(t.valor), referencia: t.referencia, tecnicoId: t.tecnico_id, docBanco: normRef(t.banco_documento) || null, fila: t });

// Todo lo necesario para la pantalla. Instalaciones: desde 15 días antes de la primera transferencia.
export async function cargarConciliacion() {
  const [transferencias, enlaces, hashes] = await Promise.all([todo("tv_transferencias", "fecha"), todo("tv_conciliaciones", "created_at"), todo("tv_soporte_hashes", "path")]);
  const vivas = transferencias.filter((t) => !t.anulada).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  let ofertas = [];
  if (vivas.length) {
    const d = new Date(`${vivas[0].fecha}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 15);
    ofertas = await loadOffersRange({ from: d.toISOString().slice(0, 10) });
  }
  return { transferencias: vivas, enlaces, hashes, ofertas };
}

// La observación (o la referencia) de la instalación dice que se descontó por nómina.
export const notaNomina = (o) => [o.ejecucion_nota, o.comprobante_ref].find(esNomina) || null;

// Qué está libre (sin conciliar) y los pares que alguien deshizo.
export function estado({ transferencias, enlaces, ofertas, hashes }) {
  const huellas = huellasDe(hashes);
  const ids = new Set(transferencias.map((t) => t.id));
  const vivos = enlaces.filter((e) => !e.anulada);
  const activos = vivos.filter((e) => e.medio !== "nomina" && ids.has(e.transferencia_id));
  const nomina = vivos.filter((e) => e.medio === "nomina");
  const conT = new Set(activos.map((e) => e.transferencia_id)), conO = new Set([...activos, ...nomina].map((e) => e.offer_id));
  return {
    activos, nomina, conT, conO,
    vetados: new Set(enlaces.filter((e) => e.anulada).map((e) => `${e.medio === "nomina" ? "nomina" : e.transferencia_id}|${e.offer_id}`)),
    libresT: transferencias.filter((t) => !conT.has(t.id) && !t.otro_concepto).map(transferenciaDe),
    libresI: ofertas.filter((o) => o.ejecucion === "Realizada" && !conO.has(o.id)).map((o) => instalacionDe(o, huellas)),
  };
}

export async function enlazar(pares, tipo, userId) {
  if (!pares.length) return;
  const { error } = await supabase.from("tv_conciliaciones").insert(pares.map((p) => ({ transferencia_id: p.transferenciaId, offer_id: p.offerId, medio: "transferencia", tipo, anulada: false, created_by: userId })));
  if (error) throw falta(error);
}

export async function conciliarPorNomina(offerIds, tipo, userId) {
  if (!offerIds.length) return;
  const { error } = await supabase.from("tv_conciliaciones").insert(offerIds.map((id) => ({ transferencia_id: null, offer_id: id, medio: "nomina", tipo, anulada: false, created_by: userId })));
  if (error) throw falta(error);
}

export async function deshacerEnlaces(ids) {
  for (const parte of trozos(ids, 100)) {
    const { error } = await supabase.from("tv_conciliaciones").update({ anulada: true }).in("id", parte);
    if (error) throw falta(error);
  }
}

export async function cambiarTransferencias(ids, patch) {
  for (const parte of trozos(ids, 100)) {
    const { error } = await supabase.from("tv_transferencias").update(patch).in("id", parte);
    if (error) throw falta(error);
  }
}

// Cruza lo que esté libre: primero las transferencias; lo que quede y diga "nómina" en la observación se concilia por nómina.
export async function cruzarPendientes(userId) {
  const datos = await cargarConciliacion();
  const e = estado(datos);
  const pares = cruzar(e.libresT, e.libresI, e.vetados);
  await enlazar(pares, "auto", userId);
  const usadas = new Set(pares.map((p) => p.offerId));
  const nomina = e.libresI.filter((i) => !usadas.has(i.id) && notaNomina(i.oferta) && !e.vetados.has(`nomina|${i.id}`)).map((i) => i.id);
  await conciliarPorNomina(nomina, "auto", userId);
  return { conciliadas: pares.length, nomina: nomina.length };
}

// Guarda las filas nuevas del archivo (las que ya estaban no se repiten) y cruza.
export async function cargarExtracto({ filas, archivo, tecnicos, userId }) {
  const todas = await todo("tv_transferencias", "fecha");
  // El nombre que ya se asignó a mano en un cargue anterior se reutiliza.
  const alias = new Map(todas.filter((t) => t.tecnico_id && !t.anulada).map((t) => [t.usuario.toUpperCase(), t.tecnico_id]));
  const tecnicoDe = (usuario) => alias.get(usuario.toUpperCase()) || buscarTecnico(usuario, tecnicos);
  const nuevas = filasNuevas(filas, todas.filter((t) => !t.anulada), tecnicoDe);
  if (nuevas.length) {
    const { error } = await supabase.from("tv_transferencias").insert(nuevas.map((f) => ({
      fecha: f.fecha, valor: f.valor, usuario: f.usuario, referencia: f.referencia, archivo, anulada: false, otro_concepto: null,
      tecnico_id: tecnicoDe(f.usuario), cargado_por: userId,
    })));
    if (error) throw falta(error);
  }
  const cruce = await cruzarPendientes(userId);
  return { nuevas: nuevas.length, repetidas: filas.length - nuevas.length, ...cruce };
}

// Reporte del banco: completa las transferencias ya cargadas (cédula y documento), guarda solo las que faltaban y cruza.
export async function cargarReporteBanco({ movimientos, archivo, tecnicos, userId }) {
  const todas = await todo("tv_transferencias", "fecha");
  const plan = integrarBanco(movimientos, todas.filter((t) => !t.anulada), tecnicos, archivo);
  for (const parte of trozos(plan.actualizar, 10)) {
    const res = await Promise.all(parte.map((a) => supabase.from("tv_transferencias").update(a.patch).eq("id", a.id)));
    const error = (res.find((r) => r.error) || {}).error;
    if (error) throw falta(error);
  }
  if (plan.insertar.length) {
    const { error } = await supabase.from("tv_transferencias").insert(plan.insertar.map((f) => ({ ...f, anulada: false, otro_concepto: null, cargado_por: userId })));
    if (error) throw falta(error);
  }
  const cruce = await cruzarPendientes(userId);
  return { confirmadas: plan.actualizar.length, nuevas: plan.insertar.length, repetidas: plan.repetidas, sinIdentificar: plan.insertar.filter((f) => !f.tecnico_id).length, ...cruce };
}

// Calcula la huella de los soportes que aún no la tienen. Detecta el MISMO archivo cargado en dos servicios.
export async function calcularHuellas(paths, yaHay, avance) {
  const hay = new Set(yaHay.map((h) => h.path));
  const faltan = [...new Set(paths)].filter((p) => p && !hay.has(p));
  const nuevas = [];
  let fallidas = 0;
  for (const [k, path] of faltan.entries()) {
    if (avance) avance(k + 1, faltan.length);
    const { data, error } = await supabase.storage.from("tv-soportes").download(path);
    if (error || !data) { fallidas++; continue; }
    const digest = await crypto.subtle.digest("SHA-256", await data.arrayBuffer());
    nuevas.push({ path, hash: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") });
  }
  for (const parte of trozos(nuevas, 100)) {
    const { error } = await supabase.from("tv_soporte_hashes").upsert(parte, { onConflict: "path" });
    if (error) throw falta(error);
  }
  return { nuevas, fallidas };
}
