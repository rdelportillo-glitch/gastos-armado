// Fotos del cierre guiado y el borrador del cierre. Cada foto se guarda primero en el celular (IndexedDB) y se sube a Supabase (bucket cierre-fotos, sql/124):
// sin señal el técnico puede seguir, y se sube antes de cerrar el servicio. El borrador (respuestas, datos y fotos) queda en el celular para retomarlo.
import { supabase } from "../supabaseClient";

export const BUCKET = "cierre-fotos";
const LADO = 1600, CALIDAD = 0.72;

const clave = (userId, day, servicio) => `amg_cierre:${userId}:${day}:${servicio}`;
export function leerBorrador(userId, day, servicio) {
  try { const v = JSON.parse(localStorage.getItem(clave(userId, day, servicio))); return v && v.version === 2 ? v : null; } catch (e) { return null; }
}
export function guardarBorrador(userId, day, servicio, b) {
  try { localStorage.setItem(clave(userId, day, servicio), JSON.stringify({ ...b, version: 2 })); } catch (e) { /* sin almacenamiento: vale mientras la ventana esté abierta */ }
}
export function borrarBorrador(userId, day, servicio) { try { localStorage.removeItem(clave(userId, day, servicio)); } catch (e) { /* nada que borrar */ } }

let base = null;
const abrir = () => base || (base = new Promise((ok, mal) => {
  const r = indexedDB.open("amg-cierre", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("fotos");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { base = null; mal(r.error); };
}));
const operar = async (modo, hacer) => {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction("fotos", modo), r = hacer(t.objectStore("fotos"));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => mal(t.error);
  });
};
export const guardarLocal = (path, blob) => operar("readwrite", (s) => s.put(blob, path));
export const leerLocal = (path) => operar("readonly", (s) => s.get(path)).catch(() => undefined);
export const borrarLocal = (path) => operar("readwrite", (s) => s.delete(path)).catch(() => {});

export const rutaFoto = ({ technicianId, day, servicio, key }) =>
  `${technicianId}/${day}/${String(servicio).replace(/[^A-Za-z0-9_-]+/g, "_")}/${key}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.jpg`;

// Reduce la imagen (lado mayor 1600 px, JPG) para que suba rápido y ocupe poco.
export async function comprimir(origen) {
  const img = await createImageBitmap(origen);
  const k = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo procesar la imagen."))), "image/jpeg", CALIDAD));
}

export async function subirFoto(path, blob) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (!error || /exists|duplicate/i.test(error.message)) return; // ya había subido en un intento anterior
  throw new Error(/bucket not found/i.test(error.message) ? "Falta correr el SQL sql/124 en Supabase." : error.message);
}

export async function enlacesDeFotos(paths) {
  if (!paths.length) return new Map();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error) throw new Error(error.message);
  return new Map((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
}
