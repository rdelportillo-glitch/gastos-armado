// PDF de la hoja de ruta comercial (A4 horizontal): tabla de frentes × fases con la línea de decisión.
import { celdaKey } from "./hojaRuta";

// La letra estándar del PDF no tiene algunos signos: se cambian por su equivalente para que no salgan como basura.
const SIGNOS = { "≥": ">=", "≤": "<=", "→": "->", "←": "<-", "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "…": "...", "•": "·", "−": "-" };
export const paraPdf = (v) => String(v || "").replace(/[≥≤→←“”‘’–—…•−]/g, (c) => SIGNOS[c]).replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, "");

export async function generarHojaRutaPdf(hoja, hoy) {
  const { jsPDF } = await import("jspdf");
  const at = await import("jspdf-autotable");
  const autoTable = [at.default, at.default && at.default.default, at.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight(), margen = 36;
  const AZUL = [47, 111, 208];

  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(20, 20, 20);
  const titulo = doc.splitTextToSize(paraPdf(hoja.titulo), ancho - margen * 2);
  doc.text(titulo, margen, 46);
  let y = 46 + (titulo.length - 1) * 19 + 8;
  if (hoja.subtitulo) {
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(110, 110, 110);
    const sub = doc.splitTextToSize(paraPdf(hoja.subtitulo), ancho - margen * 2);
    doc.text(sub, margen, y + 8);
    y += 8 + sub.length * 12;
  }

  // Columna de la tabla (0 = frentes) después de la cual va la línea de decisión; 0 = sin línea.
  const corte = hoja.fases.findIndex((f) => f.id === hoja.corte.fase) + 1;
  let xCorte = null;
  autoTable(doc, {
    startY: y + 10,
    margin: { left: margen, right: margen, bottom: 52 },
    theme: "grid",
    rowPageBreak: "avoid",
    head: [["", ...hoja.fases.map((f) => paraPdf([f.nombre, f.etapa].filter(Boolean).join("\n")))]],
    body: hoja.frentes.map((r) => [paraPdf(r.nombre), ...hoja.fases.map((f) => paraPdf(hoja.celdas[celdaKey(r.id, f.id)]))]),
    styles: { font: "helvetica", fontSize: hoja.fases.length > 6 ? 8 : 9.5, cellPadding: 8, halign: "center", valign: "middle", textColor: [30, 30, 30], lineColor: [200, 196, 188], lineWidth: 0.8, overflow: "linebreak", minCellHeight: 44 },
    headStyles: { fillColor: [236, 236, 236], textColor: [20, 20, 20], fontStyle: "bold", minCellHeight: 36 },
    columnStyles: { 0: { fontStyle: "bold", halign: "left", cellWidth: 112 } },
    didDrawCell: (d) => {
      if (!corte || d.column.index !== corte) return;
      xCorte = d.cell.x + d.cell.width;
      doc.setDrawColor(...AZUL).setLineWidth(1.8);
      doc.setLineDashPattern([4, 3], 0);
      doc.line(xCorte, d.cell.y, xCorte, d.cell.y + d.cell.height);
      doc.setLineDashPattern([], 0);
    },
  });

  if (corte && xCorte !== null) {
    let yf = doc.lastAutoTable.finalY + 12;
    if (yf > alto - 50) { doc.addPage(); yf = 50; }
    doc.setFillColor(...AZUL);
    doc.triangle(xCorte - 5, yf, xCorte + 5, yf, xCorte, yf - 6, "F");
    doc.triangle(xCorte - 5, yf, xCorte + 5, yf, xCorte, yf + 6, "F");
    if (hoja.corte.texto) {
      doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(20, 20, 20);
      const texto = paraPdf(hoja.corte.texto);
      const w = Math.min(doc.getTextWidth(texto), ancho - margen * 2);
      doc.text(texto, Math.max(margen, Math.min(xCorte - w / 2, ancho - margen - w)), yf + 20, { maxWidth: ancho - margen * 2 });
    }
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(140, 140, 140);
    doc.text(`Biver · Área comercial · Generado el ${hoy}`, margen, alto - 20);
    doc.text(`Página ${i} de ${paginas}`, ancho - margen, alto - 20, { align: "right" });
  }
  return doc;
}
