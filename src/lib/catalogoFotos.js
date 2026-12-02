// Fotos de los insumos que aplican para catálogo (bucket privado "insumos-fotos", sql/87).
import { supabase } from "./supabaseClient";
import { comprimirImagen } from "./tv/tvData";

const BUCKET = "insumos-fotos";
export const FOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const FOTO_MAX = 5 * 1024 * 1024;

// Sube la foto (reducida si viene muy grande) y devuelve su ruta. La anterior no se borra.
export async function subirFotoInsumo(productId, file) {
  if (!file) throw new Error("Elige una foto.");
  if (!FOTO_ACCEPT.split(",").includes(file.type)) throw new Error("Solo se aceptan fotos JPG, PNG o WEBP.");
  const lista = await comprimirImagen(file);
  if (lista.size > FOTO_MAX) throw new Error("La foto pesa más de 5 MB. Usa una de menor resolución.");
  const nombre = lista.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_");
  const path = `${productId}/${Date.now()}-${nombre}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, lista, { contentType: lista.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

// Enlaces temporales (1 hora) para mostrar las fotos: Map(ruta → url).
export async function urlsFotos(paths) {
  const unicas = [...new Set((paths || []).filter(Boolean))];
  const out = new Map();
  for (let i = 0; i < unicas.length; i += 100) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unicas.slice(i, i + 100), 3600);
    if (error) throw new Error(error.message);
    (data || []).forEach((d) => { if (d.signedUrl) out.set(d.path, d.signedUrl); });
  }
  return out;
}
