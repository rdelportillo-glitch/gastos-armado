// Informe en PDF del reporte de llamadas y gestiones (Reportes → Operación del día). Sin acceso a la base: recibe lo ya calculado en pantalla.
// Carta horizontal, con encabezado, tarjetas de resumen, tablas, dos gráficas (tendencia y hora del día) y pie con número de página.
import { variacion } from "../tablero/tableroVentas";
import * as H from "./horas";
import * as O from "./objetivo";

const MARRON = [79, 24, 7], TINTA = [60, 50, 40], GRIS = [110, 110, 110], LINEA = [220, 210, 195], FONDO = [247, 242, 233];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const num = (v) => (v || 0).toLocaleString("es-CO", { maximumFractionDigits: 1 });
const pct = (v) => (v === null || v === undefined ? "-" : `${Math.round(v * 100)}%`);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiqueta = (clave) => (clave.length === 7 ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(2, 4)}` : `${clave.slice(8, 10)}/${clave.slice(5, 7)}`);
const cambio = (v) => (v === null || v === undefined ? "sin período anterior" : `${v >= 0 ? "+" : "-"}${Math.round(Math.abs(v) * 100)}%`);
const colorCambio = (v) => (v === null || v === undefined ? GRIS : v >= 0 ? [20, 130, 60] : [190, 50, 50]);

// Eje con pasos "redondos" (1, 2 o 5 por potencia de 10), con 5 intervalos como máximo.
function escala(max) {
  const m = Math.max(max, 1);
  for (const f of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) if (m / f <= 5) return { paso: f, tope: Math.ceil(m / f) * f };
  return { paso: m, tope: m };
}

export async function reporteGestionesPdf(d) {
  const { jsPDF } = await import("jspdf");
  const at = await import("jspdf-autotable");
  const autoTable = [at.default, at.default && at.default.default, at.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight(), M = 32, ANCHO = W - 2 * M, TOPE = PH - 38;
  const { filtros, res, resAnt, procesos, procesosAnt, visibles, usuarios, usuariosAnt, dias, horas, serie, verTmo, tmoDe, tmoTotal, objetivoDias, grupos, hoy, fmtDate } = d;
  const rango = (a, b) => (a === b ? fmtDate(a) : `${fmtDate(a)} al ${fmtDate(b)}`);
  const titulo = (txt, y0) => { const y = y0 + 6; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...MARRON); doc.text(txt, M, y); doc.setDrawColor(...MARRON); doc.setLineWidth(0.8); doc.line(M, y + 4, W - M, y + 4); return y + 16; };
  const nota = (txt, y) => { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS); const l = doc.splitTextToSize(txt, ANCHO); doc.text(l, M, y); return y + l.length * 10 + 2; };
  // Pasa de página si lo que sigue no cabe.
  let y = 0;
  const hay = (alto) => { if (y + alto > TOPE) { doc.addPage(); y = 46; } };
  const tabla = (opts) => {
    autoTable(doc, { margin: { left: M, right: M, top: 46, bottom: 38 }, styles: { fontSize: 8.5, cellPadding: 3, textColor: TINTA, lineColor: LINEA, lineWidth: 0.3 }, headStyles: { fillColor: MARRON, textColor: 255, fontStyle: "bold" }, alternateRowStyles: { fillColor: [252, 250, 245] }, ...opts, startY: y });
    y = doc.lastAutoTable.finalY + 10;
  };
  const colNum = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, { halign: "right" }]));

  /* ---------- Encabezado ---------- */
  doc.setFillColor(...MARRON); doc.rect(0, 0, W, 64, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(255); doc.text("Llamadas y gestiones", M, 33);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(235, 222, 205);
  doc.text(`Período: ${rango(filtros.desde, filtros.hasta)}   |   ${filtros.procesoNombre || "Todos los procesos"}   |   ${filtros.usuario || "Todos los usuarios"}`, M, 50);
  doc.setFontSize(8.5); doc.text(`Generado el ${fmtDate(hoy)}${d.generadoPor ? ` por ${d.generadoPor}` : ""}`, W - M, 33, { align: "right" });
  if (d.previo) doc.text(`Comparado con ${rango(d.previo.desde, d.previo.hasta)}`, W - M, 50, { align: "right" });
  y = 84;

  /* ---------- Tarjetas ---------- */
  const tarjetas = [
    ["Llamadas y gestiones", num(res.total), cambio(variacion(res.total, resAnt.total)), colorCambio(variacion(res.total, resAnt.total))],
    ["Contactabilidad", pct(res.tasa), `${num(res.contestaron)} contestaron, ${num(res.noContestaron)} no`, GRIS],
    ["Servicios gestionados", num(res.servicios), "sin repetir", GRIS],
    ["Promedio por día", res.promedioDia === null ? "-" : num(res.promedioDia), `${res.dias} día(s) con gestiones`, GRIS],
    ["Usuarios que gestionaron", num(res.usuarios), "", GRIS],
  ];
  if (tmoTotal) tarjetas.push(["TMO", H.escribirTmo(tmoTotal.segundosPorLlamada), `${num(tmoTotal.porHora)} llamadas por hora`, GRIS]);
  const gap = 8, tw = (ANCHO - gap * (tarjetas.length - 1)) / tarjetas.length;
  tarjetas.forEach(([lab, val, sub, col], i) => {
    const x = M + i * (tw + gap);
    doc.setFillColor(...FONDO); doc.setDrawColor(...LINEA); doc.setLineWidth(0.5); doc.roundedRect(x, y, tw, 58, 4, 4, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS); doc.text(lab, x + 8, y + 15);
    doc.setFont("helvetica", "bold"); doc.setFontSize(tmoTotal && val.length > 8 ? 13 : 18); doc.setTextColor(...MARRON); doc.text(val, x + 8, y + 36);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...col); doc.text(doc.splitTextToSize(sub, tw - 12), x + 8, y + 49);
  });
  y += 76;

  /* ---------- Por proceso ---------- */
  y = titulo("Por proceso", y);
  const filasProceso = procesos.map((p, i) => ({ p, i })).filter(({ p }) => !filtros.proceso || p.key === filtros.proceso);
  const cuerpoProceso = filasProceso.map(({ p, i }) => ["", p.nombre, num(p.total), num(p.contestaron), num(p.noContestaron), pct(p.tasa), num(p.servicios), cambio(variacion(p.total, procesosAnt[i].total))]);
  if (!filtros.proceso) cuerpoProceso.push(["", "TOTAL", num(res.total), num(res.contestaron), num(res.noContestaron), pct(res.tasa), num(res.servicios), cambio(variacion(res.total, resAnt.total))]);
  tabla({
    head: [["", "Proceso", "Gestiones", "Contestaron", "No contestaron", "Contactabilidad", "Servicios", "Frente al período anterior"]], body: cuerpoProceso,
    columnStyles: { 0: { cellWidth: 14 }, ...Object.fromEntries([2, 3, 4, 5, 6].map((i) => [i, { halign: "right" }])), 7: { halign: "right" } },
    didParseCell: (c) => { if (c.section === "body" && !filtros.proceso && c.row.index === cuerpoProceso.length - 1) c.cell.styles.fontStyle = "bold"; },
    didDrawCell: (c) => { if (c.section === "body" && c.column.index === 0 && filasProceso[c.row.index]) { doc.setFillColor(...rgb(filasProceso[c.row.index].p.color)); doc.rect(c.cell.x + 4, c.cell.y + c.cell.height / 2 - 3.5, 7, 7, "F"); } },
  });
  if (!filtros.proceso || filtros.proceso === "audTv") y = nota("En la auditoría a gestión de TV se cuenta cada llamada desde que se activó el historial (diciembre de 2026). De antes solo se conserva la última llamada de cada servicio.", y + 6) + 6;

  /* ---------- Tendencia ---------- */
  if (serie.length) {
    hay(215); y = titulo(`Tendencia ${serie[0].clave.length === 7 ? "(por mes)" : "(por día)"}`, y);
    const gx = M + 30, gw = ANCHO - 30, gy = y + 8, gh = 120, { tope, paso: pasoY } = escala(Math.max(...serie.map((s) => s.total), 1));
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.4); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    for (let v = 0; v <= tope; v += pasoY) { const yy = gy + gh - (gh * v) / tope; doc.line(gx, yy, gx + gw, yy); doc.text(num(v), gx - 4, yy + 2.5, { align: "right" }); }
    const paso = gw / serie.length, bw = Math.min(26, paso * 0.72), cada = Math.ceil(serie.length / 22);
    serie.forEach((s, i) => {
      const x = gx + i * paso + (paso - bw) / 2; let base = gy + gh;
      visibles.forEach((p) => { const v = s[p.key] || 0; if (!v) return; const h = (v / tope) * gh; doc.setFillColor(...rgb(p.color)); doc.setDrawColor(255); doc.setLineWidth(0.5); doc.rect(x, base - h, bw, h, "FD"); base -= h; });
      if (i % cada === 0) { doc.setTextColor(...GRIS); doc.setFontSize(7); doc.text(etiqueta(s.clave), x + bw / 2, gy + gh + 11, { align: "center" }); }
    });
    // Leyenda
    let lx = gx; const ly = gy + gh + 26; doc.setFontSize(8);
    visibles.forEach((p) => { doc.setFillColor(...rgb(p.color)); doc.rect(lx, ly - 6, 8, 8, "F"); doc.setTextColor(...TINTA); doc.text(p.nombre, lx + 12, ly + 1); lx += doc.getTextWidth(p.nombre) + 30; });
    y = ly + 18;
  }

  /* ---------- Por usuario ---------- */
  if (usuarios.length) {
    hay(90); y = titulo("Por usuario", y);
    const cabU = ["Usuario", ...visibles.map((p) => p.corto), "Total", "Contactabilidad", "Días", "Promedio por día", ...(verTmo ? ["Horas laboradas", "Llamadas por hora", "TMO"] : []), "Frente al período anterior"];
    const cuerpoU = usuarios.map((u) => {
      const x = verTmo ? tmoDe(u.usuario, u.total, u.dias) : null;
      return [u.usuario, ...visibles.map((p) => (u[p.key] ? num(u[p.key]) : "-")), num(u.total), pct(u.tasa), u.dias, num(u.promedioDia), ...(verTmo ? [x ? H.escribirHoras(x.minutos) : "-", x ? num(x.porHora) : "-", x ? H.escribirTmo(x.segundosPorLlamada) : "-"] : []), cambio(variacion(u.total, usuariosAnt.get(u.usuario)))];
    });
    tabla({ head: [cabU], body: cuerpoU, columnStyles: Object.fromEntries(cabU.map((c, i) => [i, i === 0 ? { cellWidth: 100 } : c === "TMO" ? { halign: "right", cellWidth: 66 } : { halign: "right" }])), styles: { fontSize: 8, cellPadding: 2.5, textColor: TINTA, lineColor: LINEA, lineWidth: 0.3 } });
    if (verTmo) y = nota("Horas laboradas = días con gestiones x horas por día de cada persona (Maestros, pestaña Llamadas y gestiones). Llamadas por hora = gestiones / horas laboradas. TMO = horas laboradas / gestiones.", y + 6) + 6;
    else if (filtros.proceso) y = nota("El TMO se calcula sobre toda la jornada: para verlo, deja «Todos los procesos».", y + 6) + 6;
  }

  /* ---------- Objetivo por día ---------- */
  const conDatos = (objetivoDias || []).filter((f) => f.objetivo > 0 || f.dia === hoy);
  if (conDatos.length && !filtros.usuario) {
    hay(90); y = titulo("Objetivo por día: a cuántos clientes había que gestionar y cuándo se cubrieron", y);
    const celdaG = (c, porCargar) => (porCargar ? "por cargar" : c.objetivo ? `${num(c.mismoDia)} de ${num(c.objetivo)}` : "-");
    const cola = (c) => [c.objetivo ? num(c.objetivo) : "-", c.objetivo ? num(c.mismoDia) : "-", pct(O.pctDe(c.mismoDia, c)), c.siguiente ? num(c.siguiente) : "-", c.despues ? num(c.despues) : "-", c.objetivo ? num(c.sin) : "-", pct(O.pctDe(O.cubiertos(c), c))];
    const cuerpoO = conDatos.map((f) => [`${fmtDate(f.dia)}${f.dia === hoy ? " (hoy)" : ""}`, ...grupos.map((g) => celdaG(f.grupos[g.key], g.key === "tv" && !f.baseTv)), ...cola(f)]);
    if (conDatos.length > 1) { const suma = (campo) => conDatos.reduce((s, f) => s + (f[campo] || 0), 0); const t = { objetivo: suma("objetivo"), mismoDia: suma("mismoDia"), siguiente: suma("siguiente"), despues: suma("despues"), sin: suma("sin") }; cuerpoO.push(["TOTAL", ...grupos.map(() => ""), ...cola(t)]); }
    const cabO = ["Fecha", ...grupos.map((g) => g.corto), "Debían", "Ese día", "% ese día", "Al día siguiente", "Después", "Sin gestionar", "% cubierto"];
    tabla({
      head: [cabO], body: cuerpoO, columnStyles: Object.fromEntries(cabO.map((_, i) => [i, i === 0 ? {} : { halign: "right" }])),
      styles: { fontSize: 8, cellPadding: 2.5, textColor: TINTA, lineColor: LINEA, lineWidth: 0.3 },
      didParseCell: (c) => { if (c.section === "body" && conDatos.length > 1 && c.row.index === cuerpoO.length - 1) c.cell.styles.fontStyle = "bold"; },
    });
    y = nota("Se cuentan clientes, no llamadas. «Ese día» = primera gestión el mismo día del objetivo; «Sin gestionar» = clientes a los que nunca se les gestionó.", y + 6) + 6;
  }

  /* ---------- A qué hora se llama ---------- */
  if (horas.length) {
    hay(190); y = titulo("A qué hora se llama", y);
    const gx = M + 30, gw = ANCHO - 30, gy = y + 14, gh = 110, { tope, paso: pasoY } = escala(Math.max(...horas.map((h) => h.total), 1));
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.4); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    for (let v = 0; v <= tope; v += pasoY) { const yy = gy + gh - (gh * v) / tope; doc.line(gx, yy, gx + gw, yy); doc.text(num(v), gx - 4, yy + 2.5, { align: "right" }); }
    const paso = gw / horas.length, bw = Math.min(34, paso * 0.7);
    horas.forEach((h, i) => {
      const x = gx + i * paso + (paso - bw) / 2, alto = (h.total / tope) * gh;
      doc.setFillColor(138, 109, 59); doc.rect(x, gy + gh - alto, bw, alto, "F");
      doc.setTextColor(...TINTA); doc.setFontSize(7.5); doc.text(String(h.total), x + bw / 2, gy + gh - alto - 3, { align: "center" });
      doc.setTextColor(...GRIS); doc.setFontSize(7); doc.text(h.etiqueta, x + bw / 2, gy + gh + 11, { align: "center" });
    });
    y = gy + gh + 22;
  }

  /* ---------- Día por día ---------- */
  if (dias.length) {
    hay(80); y = titulo(`Día por día${filtros.usuario ? ` · ${filtros.usuario}` : ""}`, y);
    const conTmoDia = verTmo && filtros.usuario && d.minutosUsuario;
    const cabD = ["Fecha", ...visibles.map((p) => p.corto), "Total", "Contactabilidad", ...(conTmoDia ? ["Llamadas por hora", "TMO"] : [])];
    const cuerpoD = dias.map((x) => { const t = conTmoDia ? tmoDe(filtros.usuario, x.total, 1) : null; return [fmtDate(x.dia), ...visibles.map((p) => (x[p.key] ? num(x[p.key]) : "-")), num(x.total), pct(x.tasa), ...(conTmoDia ? [t ? num(t.porHora) : "-", t ? H.escribirTmo(t.segundosPorLlamada) : "-"] : [])]; });
    tabla({ head: [cabD], body: cuerpoD, columnStyles: Object.fromEntries(cabD.map((_, i) => [i, i === 0 ? {} : { halign: "right" }])), styles: { fontSize: 8, cellPadding: 2.5, textColor: TINTA, lineColor: LINEA, lineWidth: 0.3 } });
  }
  y = nota("El detalle llamada por llamada (hora, servicio y resultado) está en la exportación a Excel de este mismo reporte.", y);

  /* ---------- Encabezado corrido y pie ---------- */
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (i > 1) { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS); doc.text(`Llamadas y gestiones · ${rango(filtros.desde, filtros.hasta)}`, M, 28); doc.setDrawColor(...LINEA); doc.setLineWidth(0.5); doc.line(M, 33, W - M, 33); }
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text("Plataforma Operativa · Informe de llamadas y gestiones", M, PH - 16);
    doc.text(`Página ${i} de ${n}`, W - M, PH - 16, { align: "right" });
  }
  return doc.output("blob");
}
