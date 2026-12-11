// Técnicos con concreción de instalación de TV por debajo del promedio, para avisar en Asignación (paso 3).
// Concreción del técnico = realizadas ÷ programadas (aceptó o indeciso), la misma de Instalación de TV → Concreción y cobro.
// Se mide sobre el mes en curso, del día 1 hasta ayer (lo de hoy todavía no tiene resultado), así que se actualiza día a día.
// Solo se señala a quien tenga al menos MINIMO_PROGRAMADAS en el mes: con una o dos instalaciones el porcentaje no dice nada.
import { calcConcrecion, loadOffersRange, tecnicosDeHistorico } from "./tvData";

export const MINIMO_PROGRAMADAS = 3;

// Rango del mes en curso hasta ayer; null el día 1 (el mes todavía no tiene días cerrados).
export function rangoDelMes(hoy) {
  const dia = Number(hoy.slice(8, 10));
  return dia > 1 ? { from: `${hoy.slice(0, 8)}01`, to: `${hoy.slice(0, 8)}${String(dia - 1).padStart(2, "0")}` } : null;
}

// ofertas: las del rango, ya con su técnico puesto. Devuelve el promedio del equipo y quiénes están por debajo (Map por id de técnico).
export function tecnicosBajoPromedio(ofertas, minimo = MINIMO_PROGRAMADAS) {
  const conTecnico = ofertas.filter((o) => o.tecnico_id);
  const c = calcConcrecion(conTecnico, { tecnicos: Object.fromEntries(conTecnico.map((o) => [o.tecnico_id, o.tecnico_id])) });
  const promedio = c.total.concrecionTecnico;
  const bajos = new Map(c.porTecnico.filter((g) => g.programadas >= minimo && g.concrecionTecnico < promedio)
    .map((g) => [g.clave, { pct: g.concrecionTecnico, programadas: g.programadas, realizadas: g.realizadas }]));
  return { promedio, bajos };
}

export async function cargarBajaConcrecion({ hoy, services }) {
  const rango = rangoDelMes(hoy);
  if (!rango) return { promedio: 0, bajos: new Map(), rango: null };
  const ofertas = await loadOffersRange(rango);
  // El técnico se busca igual que en el dashboard: el de la oferta, si no el del servicio en Carga y si no el del histórico de asignación.
  const deServicio = {};
  (services || []).forEach((s) => { if (s.technicianId && s.servicioExterno) deServicio[String(s.servicioExterno)] = s.technicianId; });
  const faltan = ofertas.filter((o) => !o.tecnico_id && !o.sin_tecnico && !deServicio[String(o.servicio)]).map((o) => o.servicio);
  const historico = faltan.length ? await tecnicosDeHistorico(faltan).catch(() => ({})) : {};
  const completas = ofertas.map((o) => (o.tecnico_id || o.sin_tecnico ? o : { ...o, tecnico_id: deServicio[String(o.servicio)] || historico[String(o.servicio)] || null }));
  return { ...tecnicosBajoPromedio(completas), rango };
}
