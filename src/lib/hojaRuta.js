// Comercial → Hoja de ruta: frentes de trabajo (filas) × fases (columnas). Se guarda para el equipo en assignment_settings (clave "comercial_hoja_ruta");
// la leen administrador, operador y consulta, y solo la cambia el administrador. El contenido inicial del plan lo carga sql/98: no va en el código,
// porque los archivos publicados de la aplicación se pueden descargar sin usuario.
import { supabase } from "./supabaseClient";

const KEY = "comercial_hoja_ruta";

export const celdaKey = (frenteId, faseId) => `${frenteId}|${faseId}`;

// Estado de cada casilla con texto (sin marca = Pendiente). Una casilla vacía no tiene estado.
export const ESTADOS = ["Pendiente", "En curso", "Hecho"];
export const estadoDe = (hoja, k) => (String(hoja.celdas[k] || "").trim() ? hoja.estados[k] || "Pendiente" : "");
export const resumenEstados = (hoja) => {
  const n = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
  hoja.frentes.forEach((r) => hoja.fases.forEach((f) => { const e = estadoDe(hoja, celdaKey(r.id, f.id)); if (e) n[e] += 1; }));
  return n;
};
export const textoResumen = (hoja) => { const n = resumenEstados(hoja); return ["Hecho", "En curso", "Pendiente"].map((e) => `${e}: ${n[e]}`).join(" · "); };

export const hojaVacia = () => ({
  titulo: "Hoja de ruta comercial", subtitulo: "",
  fases: [{ id: "f1", nombre: "Días 1-30", etapa: "" }, { id: "f2", nombre: "Días 31-60", etapa: "" }, { id: "f3", nombre: "Días 61-90", etapa: "" }],
  frentes: [{ id: "r1", nombre: "" }],
  celdas: {},
  estados: {},
  corte: { fase: "", texto: "" },
});

const normalizar = (v) => {
  const base = hojaVacia();
  return {
    titulo: v.titulo ?? base.titulo, subtitulo: v.subtitulo ?? "",
    fases: Array.isArray(v.fases) && v.fases.length ? v.fases : base.fases,
    frentes: Array.isArray(v.frentes) && v.frentes.length ? v.frentes : base.frentes,
    celdas: v.celdas || {},
    estados: v.estados || {},
    corte: { fase: (v.corte && v.corte.fase) || "", texto: (v.corte && v.corte.texto) || "" },
  };
};

// { hoja, guardada: false si todavía no hay nada en la base, actualizada: fecha del último cambio }
export async function cargarHojaRuta() {
  const { data, error } = await supabase.from("assignment_settings").select("value,updated_at").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !data.value) return { hoja: hojaVacia(), guardada: false, actualizada: null };
  return { hoja: normalizar(data.value), guardada: true, actualizada: data.updated_at || null };
}

export async function guardarHojaRuta(hoja, userId) {
  const actualizada = new Date().toISOString();
  const { error } = await supabase.from("assignment_settings").upsert({ key: KEY, value: hoja, updated_by: userId, updated_at: actualizada }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return actualizada;
}
