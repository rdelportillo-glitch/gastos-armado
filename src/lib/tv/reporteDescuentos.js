// Reporte de los descuentos que aplican en las auditorías de Instalación de TV (pestaña «Reporte de descuentos»).
// «Aplica» = la auditoría propone un descuento con valor y el técnico no lo tumbó (un «No aplica» validado no cuenta).
// Con incluir = "validados" solo entran los que se validaron con el técnico como «Aplica»; con "todos" también los que siguen por validar.

export const INCLUIR_VALIDADOS = "validados";
export const INCLUIR_TODOS = "todos";

const dia = (a) => String(a.auditado_at || "").slice(0, 10);
const pesos = (n) => `$ ${Math.round(Number(n) || 0).toLocaleString("es-CO")}`;

// contrato: "" (todos), "__sin" (sin contrato definido) o el tipo de contrato; contratoDe(auditoría) lo saca de la ficha del técnico en Personal.
export const SIN_CONTRATO = "__sin";
export function descuentosQueAplican(lista, { desde = "", hasta = "", tecnico = "", incluir = INCLUIR_VALIDADOS, contrato = "", contratoDe = () => "" } = {}) {
  return (lista || []).filter((a) => a.aplica_descuento && Number(a.valor) > 0 && a.validacion_tecnico !== "No aplica"
    && (incluir === INCLUIR_TODOS || a.validacion_tecnico === "Aplica")
    && (!desde || dia(a) >= desde) && (!hasta || dia(a) <= hasta) && (!tecnico || a.tecnico_nombre === tecnico)
    && (!contrato || (contrato === SIN_CONTRATO ? !contratoDe(a) : contratoDe(a) === contrato)));
}

// Por técnico: cantidad y total, de mayor a menor valor.
export function resumenPorTecnico(rows, contratoDe = () => "") {
  const m = new Map();
  (rows || []).forEach((a) => { const k = a.tecnico_nombre || "Sin técnico"; const g = m.get(k) || { tecnico: k, contrato: contratoDe(a), n: 0, total: 0 }; g.n += 1; g.total += Number(a.valor) || 0; m.set(k, g); });
  return [...m.values()].sort((x, y) => y.total - x.total || x.tecnico.localeCompare(y.tecnico, "es"));
}

export const totalDe = (rows) => (rows || []).reduce((s, a) => s + (Number(a.valor) || 0), 0);

export const COLUMNAS_DETALLE = ["Fecha auditoría", "Servicio", "Fecha servicio", "Técnico", "Tipo de contrato", "Cliente", "Origen", "Resultado", "Valor del descuento", "Validación con el técnico", "Justificación", "Validó"];
export const COLUMNAS_RESUMEN = ["Técnico", "Tipo de contrato", "Descuentos", "Total a descontar"];

// filas: arreglos ya formateados en el orden de COLUMNAS_DETALLE (el valor como número para Excel/CSV).
export async function reporteDescuentosPdf({ filas, resumen, total, periodo, tecnico, contrato = "", incluirTxt, generadoPor, hoy }) {
  const { jsPDF } = await import("jspdf");
  const at = await import("jspdf-autotable");
  const autoTable = [at.default, at.default && at.default.default, at.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(0);
  doc.text("Descuentos por auditoría · Instalación de TV", 28, 36);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(90);
  doc.text(`Período (fecha de la auditoría): ${periodo}  |  Técnico: ${tecnico || "todos"}  |  Contrato: ${contrato || "todos"}  |  ${incluirTxt}`, 28, 52);
  doc.text(`Generado el ${hoy}${generadoPor ? ` por ${generadoPor}` : ""}  |  ${filas.length} descuento(s)  |  Total a descontar: ${pesos(total)}`, 28, 65);
  autoTable(doc, {
    startY: 78, margin: { left: 28, right: 28 },
    head: [COLUMNAS_RESUMEN], body: [...resumen.map((r) => [r.tecnico, r.contrato || "-", r.n, pesos(r.total)]), ["TOTAL", "", resumen.reduce((s, r) => s + r.n, 0), pesos(total)]],
    styles: { fontSize: 9, cellPadding: 3 }, headStyles: { fillColor: [79, 24, 7], textColor: 255 },
    columnStyles: { 2: { halign: "right" }, 3: { halign: "right" } },
    didParseCell: (d) => { if (d.section === "body" && d.row.index === resumen.length) d.cell.styles.fontStyle = "bold"; },
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 18, margin: { left: 28, right: 28 },
    head: [COLUMNAS_DETALLE], body: filas.map((f) => f.map((c, i) => (i === 8 ? pesos(c) : c === null || c === undefined ? "" : c))),
    styles: { fontSize: 7.5, cellPadding: 2.5, overflow: "linebreak" }, headStyles: { fillColor: [79, 24, 7], textColor: 255 },
    columnStyles: { 8: { halign: "right" }, 10: { cellWidth: 140 } },
  });
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`Página ${i} de ${n}`, doc.internal.pageSize.getWidth() - 28, doc.internal.pageSize.getHeight() - 14, { align: "right" }); }
  return doc.output("blob");
}
