// Subida de un archivo elegido en el celular (foto o PDF), a prueba de cortes momentáneos.
import { supabase } from "./supabaseClient";
import { esFallaPasajera } from "./api";

export const SIN_CONEXION = "la conexión del celular falló. Revisa la señal (o cambia entre datos y wifi) y vuelve a intentarlo; lo que llenaste sigue en pantalla.";
export const SIN_LECTURA = "el celular no dejó leer el archivo. Vuelve a elegirlo; si es una foto guardada en la nube, toma una captura de pantalla del comprobante y adjunta esa.";

export async function subirArchivo(bucket, path, file, { esperas = [1500, 4000] } = {}) {
  // Se copia a memoria antes de enviarlo: en Android, un archivo de la galería o de la nube puede quedar ilegible al momento del envío y el navegador solo dice «Failed to fetch».
  let copia;
  try { copia = new Blob([await file.arrayBuffer()], { type: file.type }); } catch (e) { throw new Error(SIN_LECTURA); }
  for (let intento = 0; ; intento++) {
    const { error } = await supabase.storage.from(bucket).upload(path, copia, { contentType: file.type || undefined, upsert: false });
    if (!error) return;
    // En un reintento, «ya existe» quiere decir que el envío anterior sí llegó y lo que se perdió fue la respuesta.
    if (intento > 0 && /already exists|duplicate/i.test(error.message)) return;
    if (!esFallaPasajera(error)) throw new Error(error.message);
    if (intento >= esperas.length) throw new Error(SIN_CONEXION);
    await new Promise((s) => setTimeout(s, esperas[intento]));
  }
}
