// Catálogo en PDF que se comparte con los clientes (bucket público "catalogo", sql/88): quien tenga el enlace puede verlo.
import { supabase } from "../supabaseClient";

const BUCKET = "catalogo";
const MAXIMO = 10 * 1024 * 1024;
export const NOMBRE_DESCARGA = "Catalogo-Biver.pdf";

// Sube el PDF y devuelve lo que se guarda en la configuración. El anterior no se borra (los enlaces ya enviados siguen funcionando).
export async function subirCatalogo(file) {
  if (!file) throw new Error("Elige el archivo del catálogo.");
  if (file.type !== "application/pdf") throw new Error("El catálogo debe ser un archivo PDF.");
  if (file.size > MAXIMO) throw new Error("El catálogo pesa más de 10 MB. Genera una versión más liviana.");
  const path = `${Date.now()}-${NOMBRE_DESCARGA}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
  if (error) throw new Error(/bucket not found/i.test(error.message) ? "Falta correr el SQL del catálogo (sql/88) en Supabase." : error.message);
  return { path, nombre: file.name, subido: new Date().toISOString() };
}

// Enlace corto para enviar al cliente: siempre abre el catálogo vigente (página AbrirCatalogo y sql/115).
const SITIO = "https://biver-operaciones.vercel.app";
export function enlaceCatalogo(catalogo) {
  if (!catalogo || !catalogo.path) return "";
  return `${/\.vercel\.app$/.test(window.location.hostname) ? SITIO : window.location.origin}/catalogo`;
}
export async function catalogoVigente() {
  const { data, error } = await supabase.rpc("catalogo_actual");
  if (error) throw new Error(error.message);
  return urlCatalogo(data ? { path: data } : null);
}

// Enlace público para el cliente; con descargar = true, el navegador lo baja en vez de abrirlo.
export function urlCatalogo(catalogo, descargar = false) {
  if (!catalogo || !catalogo.path) return "";
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(catalogo.path, descargar ? { download: NOMBRE_DESCARGA } : undefined);
  return (data && data.publicUrl) || "";
}
