// Composición de la carga por perfil asignable (Maestro / Aprendiz). Sin dependencias, para poder probarlo aparte.
//  · Perfil de un producto: "Maestro" si su línea y sublínea son de complejidad Alta o empotrable; "Aprendiz" en los demás casos (la regla de Asignación).
//  · La línea y la sublínea salen del maestro de productos (por código) y, si no está, de las que trae el registro; la complejidad, del maestro de complejidad.
//    Si no hay regla, vale la complejidad guardada al cargar la base; si tampoco la hay, el registro queda "Sin clasificar" (Asignación lo trata como Aprendiz).
export const PERFILES = ["Maestro", "Aprendiz", "Sin clasificar"];
export const MEDIDAS = { min: "Minutos (tiempo Biver)", jamar: "Minutos (tiempo Jamar)", und: "Unidades" };

const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

export function crearClasificador({ productos = [], complejidad = [], comoAprendiz = false } = {}) {
  const prod = new Map(productos.map((p) => [plano(p.code), p]));
  const reglas = new Map(complejidad.map((c) => [`${plano(c.line)}|${plano(c.subline)}`, c]));
  return (r) => {
    const p = r.codigo ? prod.get(plano(r.codigo)) : null;
    const linea = (p && p.line) || r.linea || "", sublinea = (p && p.subline) || r.sublinea || "";
    const regla = reglas.get(`${plano(linea)}|${plano(sublinea)}`);
    const comp = regla ? regla.complexity || "" : r.complejidad || "";
    const emp = regla ? !!regla.embeddable : !!r.empotrable;
    const perfil = comp || emp ? (comp === "Alta" || emp ? "Maestro" : "Aprendiz") : comoAprendiz ? "Aprendiz" : "Sin clasificar";
    return { perfil, linea, sublinea, complejidad: comp, empotrable: emp, nombre: (p && p.name) || r.producto || "Sin producto" };
  };
}

export const valorDe = (r, medida) => Number(medida === "und" ? r.unidades : medida === "jamar" ? r.jamar : r.usado) || 0;

// Suma de una lista ya clasificada: total, por perfil y porcentaje de cada perfil.
export function componer(lista, medida) {
  const v = { Maestro: 0, Aprendiz: 0, "Sin clasificar": 0 };
  let unidades = 0;
  lista.forEach((r) => { v[r.perfil] += valorDe(r, medida); unidades += r.unidades || 0; });
  const total = v.Maestro + v.Aprendiz + v["Sin clasificar"];
  const pct = (x) => (total ? (x / total) * 100 : 0);
  return { total, v, pctM: pct(v.Maestro), pctA: pct(v.Aprendiz), pctS: pct(v["Sin clasificar"]), unidades, registros: lista.length };
}

// [{ key, items, ...componer }] en el orden en que aparece cada clave.
export function agrupar(lista, clave, medida) {
  const m = new Map();
  lista.forEach((r) => { const k = clave(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.entries()].map(([key, items]) => ({ key, items, ...componer(items, medida) }));
}

const isoMas = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diaSemana = (iso) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

// Clave del período de una fecha: el día, el lunes de su semana o el mes.
export const periodoDe = (iso, por) => (por === "mes" ? iso.slice(0, 7) : por === "semana" ? isoMas(iso, -diaSemana(iso)) : iso);

// El rango inmediatamente anterior, con los mismos días.
export function rangoAnterior(from, to) {
  const dias = Math.round((new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 864e5) + 1;
  return { from: isoMas(from, -dias), to: isoMas(from, -1), dias };
}

// Técnicos de campo ACTIVOS y sus minutos por perfil (senior = Maestro, junior = Aprendiz), por departamento (clave plana).
export function capacidadPorPerfil(technicians, nombreDepto = (d) => d) {
  const m = new Map();
  (technicians || []).forEach((t) => {
    if ((t.category || "Técnico de campo") === "Administrativo" || !/junior|senior/i.test(t.type || "") || (t.status || "Activo") !== "Activo") return;
    const k = plano(nombreDepto(t.department || ""));
    const g = m.get(k) || { maestros: 0, aprendices: 0, minM: 0, minA: 0 };
    const min = Number(t.capacityMinutes) || 0;
    if (/senior/i.test(t.type)) { g.maestros++; g.minM += min; } else { g.aprendices++; g.minA += min; }
    m.set(k, g);
  });
  return m;
}
