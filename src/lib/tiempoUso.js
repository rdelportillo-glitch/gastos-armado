// Tiempo que una herramienta estuvo (o lleva) en manos de un técnico.
import { mesesEntre } from "./cumpleanos";

const partes = (iso) => String(iso || "").slice(0, 10).split("-").map(Number);
const aDia = (iso) => { const [y, m, d] = partes(iso); return y && m && d ? Date.UTC(y, m - 1, d) / 86400000 : null; };

// Días entre dos fechas AAAA-MM-DD (null si falta alguna).
export function diasDeUso(desde, hasta) {
  const a = aDia(desde), b = aDia(hasta);
  return a === null || b === null ? null : Math.max(0, b - a);
}

// "12 días", "3 meses y 5 días", "1 año y 2 meses".
export function tiempoUsoTexto(desde, hasta) {
  const dias = diasDeUso(desde, hasta);
  if (dias === null) return "-";
  const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const meses = mesesEntre(desde, hasta);
  if (!meses) return dias === 0 ? "Menos de 1 día" : pl(dias, "día", "días");
  if (meses >= 12) {
    const a = Math.floor(meses / 12), m = meses % 12;
    return [pl(a, "año", "años"), m ? pl(m, "mes", "meses") : ""].filter(Boolean).join(" y ");
  }
  const [y, m, d] = partes(desde);
  const finDeMes = new Date(Date.UTC(y, m - 1 + meses + 1, 0)).getUTCDate();
  const corte = new Date(Date.UTC(y, m - 1 + meses, Math.min(d, finDeMes))).toISOString().slice(0, 10);
  const resto = diasDeUso(corte, hasta);
  return [pl(meses, "mes", "meses"), resto ? pl(resto, "día", "días") : ""].filter(Boolean).join(" y ");
}

// Historial de una herramienta con el tiempo de uso de cada entrega. Una entrega sin
// fecha de devolución cuenta hasta hoy si es la última; si no, hasta la entrega siguiente.
export function usosDe(historial, hoy) {
  const hist = historial || [];
  return hist.map((h, i) => {
    const enUso = i === hist.length - 1 && !h.to;
    const hasta = h.to || (enUso ? hoy : hist[i + 1]?.from);
    return { ...h, enUso, dias: diasDeUso(h.from, hasta), tiempo: tiempoUsoTexto(h.from, hasta) };
  });
}
