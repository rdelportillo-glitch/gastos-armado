// Informe en PDF de Reportes → Leads y cotizaciones. Sin acceso a la base: recibe lo ya calculado en pantalla (solo cifras agregadas, sin datos de clientes).
// A4 horizontal, con encabezado, tarjetas, las dos gráficas, las tablas y pie con número de página.
import { variacion } from "./tablero/tableroVentas";
import * as G from "./leads";
import * as R from "./reporteLeads";

const MARRON = [79, 24, 7], TINTA = [60, 50, 40], GRIS = [110, 110, 110], LINEA = [220, 210, 195], FONDO = [247, 242, 233], VERDE = [20, 130, 60], ROJO = [190, 50, 50];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const num = (v) => Number(v || 0).toLocaleString("es-CO");
const pct = (v) => (v === null || v === undefined ? "-" : `${(v * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`);
const formato = (tipo, v) => (tipo === "$" ? G.cop(v) : tipo === "%" ? pct(v) : num(v));
const corto = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} mil` : String(v));

// Variación frente al período anterior: [texto, color]. malo = que suba es una mala noticia.
function cambio(actual, previo, tipo, malo) {
  const color = (d) => (d === 0 ? GRIS : (d > 0) === !malo ? VERDE : ROJO);
  const signo = (d) => (d > 0 ? "+" : d < 0 ? "-" : "");
  if (tipo === "%") {
    if (actual === null || previo === null) return ["-", GRIS];
    const d = Math.round((actual - previo) * 1000) / 10;
    return [`${signo(d)}${Math.abs(d).toLocaleString("es-CO")} pts`, color(d)];
  }
  const v = variacion(actual, previo);
  return v === null ? [actual ? "antes no hubo" : "-", GRIS] : [`${signo(v)}${pct(Math.abs(v))}`, color(v)];
}

// Eje con pasos "redondos" (1, 2 o 5 por potencia de 10), con 5 intervalos como máximo.
function escala(max) {
  const m = Math.max(max, 1), base = 10 ** Math.floor(Math.log10(m));
  const paso = Math.max(1, [0.2, 0.5, 1, 2].map((f) => f * base).find((p) => m / p <= 5) || 2 * base);
  return { paso, tope: Math.ceil(m / paso) * paso };
}

export async function reporteLeadsPdf({ datos, desde, hasta, previo, canal, departamento, porNombre, etiqueta, hoy, fmtDate }) {
  const { jsPDF } = await import("jspdf");
  const at = await import("jspdf-autotable");
  const autoTable = [at.default, at.default && at.default.default, at.autoTable].find((f) => typeof f === "function");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight(), M = 32, ANCHO = W - 2 * M, TOPE = PH - 38;
  const { act, ant, serie, motivos, motivosAntes, objeciones, canales, ciudades, usuarios, movs, productos } = datos;
  const rango = (a, b) => (a === b ? fmtDate(a) : `${fmtDate(a)} al ${fmtDate(b)}`);
  let y = 0;
  // Pasa de página si lo que sigue no cabe.
  const hay = (alto) => { if (y + alto > TOPE) { doc.addPage(); y = 46; } };
  const titulo = (txt) => { const yy = y + 6; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...MARRON); doc.text(txt, M, yy); doc.setDrawColor(...MARRON); doc.setLineWidth(0.8); doc.line(M, yy + 4, W - M, yy + 4); y = yy + 16; };
  const nota = (txt) => { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS); const l = doc.splitTextToSize(txt, ANCHO); hay(l.length * 10); doc.text(l, M, y); y += l.length * 10 + 4; };
  // Tabla con su título; las columnas desde `texto` en adelante van a la derecha.
  const tabla = (nombre, head, body, { texto = 1, vacio = "Sin datos en este período.", ...opts } = {}) => {
    hay(70); titulo(nombre);
    const derecha = Object.fromEntries(head.map((_, i) => [i, i < texto ? {} : { halign: "right" }]));
    autoTable(doc, { margin: { left: M, right: M, top: 46, bottom: 38 }, styles: { fontSize: 8, cellPadding: 2.5, textColor: TINTA, lineColor: LINEA, lineWidth: 0.3 }, headStyles: { fillColor: MARRON, textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [252, 250, 245] }, columnStyles: derecha, head: [head], body: body.length ? body : [[{ content: vacio, colSpan: head.length }]], startY: y,
      ...opts, didParseCell: (c) => { if (c.section === "head" && c.column.index >= texto) c.cell.styles.halign = "right"; if (opts.didParseCell) opts.didParseCell(c); } });
    y = doc.lastAutoTable.finalY + 12;
  };

  /* ---------- Encabezado ---------- */
  doc.setFillColor(...MARRON); doc.rect(0, 0, W, 64, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(255); doc.text("Leads y cotizaciones", M, 33);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(235, 222, 205);
  doc.text(`Período: ${rango(desde, hasta)}   |   ${canal || "Todos los canales"}   |   ${departamento || "Todos los departamentos"}`, M, 50);
  doc.setFontSize(8.5); doc.text(`Generado el ${fmtDate(hoy)}`, W - M, 33, { align: "right" });
  doc.text(`Comparado con ${rango(previo.desde, previo.hasta)}`, W - M, 50, { align: "right" });
  y = 80;

  /* ---------- Tarjetas ---------- */
  const tarjetas = [
    ["gestiones", "Gestiones", `${num(act.comerciales)} de venta · ${num(act.vacantes)} de vacantes · ${num(act.consultas)} de Jamar`],
    ["efectivas", "Efectivas"], ["efectividad", "Efectividad", "Sobre lo que se podía vender"], ["seguimiento", "En seguimiento"], ["abandonos", "Abandonadas"], ["noEfectivas", "No efectivas"],
    ["noAtendibles", "Sin cobertura o no prestamos", `${num(act.sinCobertura)} sin cobertura · ${num(act.noPrestamos)} no prestamos`],
    ["valorCotizado", "Valor cotizado"], ["valorEfectivo", "Valor efectivo"], ["cobrado", "Valor cobrado"], ["porCobrar", "Por cobrar", act.enManosTecnico ? `${G.cop(act.enManosTecnico)} en manos del técnico` : ""],
  ];
  const gap = 8, porFila = 6, tw = (ANCHO - gap * (porFila - 1)) / porFila, th = 62;
  tarjetas.forEach(([k, lab, sub], i) => {
    const [, , tipo, malo] = R.INDICADORES.find((x) => x[0] === k) || [k, lab, "n", true];
    const x = M + (i % porFila) * (tw + gap), yy = y + Math.floor(i / porFila) * (th + gap);
    doc.setFillColor(...FONDO); doc.setDrawColor(...LINEA); doc.setLineWidth(0.5); doc.roundedRect(x, yy, tw, th, 4, 4, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS); doc.text(lab, x + 8, yy + 13);
    doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(...MARRON); doc.text(formato(tipo, act[k]), x + 8, yy + 31);
    const [t, color] = cambio(act[k], ant[k], tipo, malo);
    doc.setFontSize(8); doc.setTextColor(...color); doc.text(t, x + 8, yy + 43);
    if (sub) { doc.setFont("helvetica", "normal"); doc.setFontSize(6.5); doc.setTextColor(...GRIS); doc.text(doc.splitTextToSize(sub, tw - 12), x + 8, yy + 52); }
  });
  y += Math.ceil(tarjetas.length / porFila) * (th + gap) + 4;

  /* ---------- Gráficas ---------- */
  const gx = M + 40, gw = ANCHO - 40, gh = 98;
  // series: [{ key, nombre, color }]; apiladas = una barra por período con todas; si no, una barra por serie.
  const grafica = (nombre, series, apiladas, rotulo) => {
    hay(gh + 62); titulo(nombre);
    const gy = y + 4;
    const max = Math.max(1, ...serie.map((s) => (apiladas ? series.reduce((t, g) => t + (s[g.key] || 0), 0) : Math.max(...series.map((g) => s[g.key] || 0)))));
    const { tope, paso: pasoY } = escala(max);
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.4); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    for (let v = 0; v <= tope; v += pasoY) { const yy = gy + gh - (gh * v) / tope; doc.line(gx, yy, gx + gw, yy); doc.text(rotulo(v), gx - 4, yy + 2.5, { align: "right" }); }
    const paso = gw / serie.length, ancho = Math.min(apiladas ? 26 : 48, paso * 0.74), cada = Math.ceil(serie.length / 22);
    serie.forEach((s, i) => {
      const x = gx + i * paso + (paso - ancho) / 2;
      let base = gy + gh;
      series.forEach((g, j) => {
        const v = s[g.key] || 0; if (!(v > 0)) return;
        const h = (v / tope) * gh, bw = apiladas ? ancho : ancho / series.length;
        doc.setFillColor(...rgb(g.color));
        doc.rect(apiladas ? x : x + j * bw, (apiladas ? base : gy + gh) - h, bw, h, "F");
        if (apiladas) base -= h;
      });
      if (i % cada === 0) { doc.setTextColor(...GRIS); doc.setFontSize(7); doc.text(etiqueta(s.clave), x + ancho / 2, gy + gh + 11, { align: "center" }); }
    });
    let lx = gx; const ly = gy + gh + 26; doc.setFontSize(8);
    series.forEach((g) => { doc.setFillColor(...rgb(g.color)); doc.rect(lx, ly - 6, 8, 8, "F"); doc.setTextColor(...TINTA); doc.text(g.nombre, lx + 12, ly + 1); lx += doc.getTextWidth(g.nombre) + 30; });
    y = ly + 14;
  };
  grafica(`Gestiones de venta por ${porNombre} y su resultado`, R.GRUPOS, true, num);
  grafica(`Cotizado, efectivo y cobrado por ${porNombre}`, [{ key: "valorCotizado", nombre: "Cotizado", color: "#f2a600" }, { key: "valorEfectivo", nombre: "Efectivo", color: "#257de0" }, { key: "cobrado", nombre: "Cobrado", color: "#008a17" }], false, corto);

  /* ---------- Tablas ---------- */
  tabla(`Detalle por ${porNombre}`, ["Período", "Gestiones", ...R.GRUPOS.map((g) => g.nombre), "Efectividad", "Cotizado", "Efectivo", "Cobrado", "Por cobrar"],
    serie.filter((x) => x.gestiones).map((x) => [etiqueta(x.clave), num(x.gestiones), ...R.GRUPOS.map((g) => (x[g.key] ? num(x[g.key]) : "-")), pct(x.efectividad), G.cop(x.valorCotizado), G.cop(x.valorEfectivo), G.cop(x.cobrado), G.cop(x.porCobrar)]),
    { vacio: "Sin gestiones en este período." });
  const comparativo = R.INDICADORES.map(([k, n, tipo, malo]) => [n, formato(tipo, act[k]), formato(tipo, ant[k]), ...cambio(act[k], ant[k], tipo, malo)]);
  tabla("Comparativo con el período anterior", ["Indicador", "Este período", "Anterior", "Variación"], comparativo.map((f) => f.slice(0, 4)),
    { didParseCell: (c) => { if (c.section === "body" && c.column.index === 3 && comparativo[c.row.index]) c.cell.styles.textColor = comparativo[c.row.index][4]; } });
  tabla("¿Por qué escriben?", ["Motivo", "Gestiones", "Del total", "Anterior"], motivos.map((x) => [x.nombre, num(x.total), pct(x.total / act.gestiones), num(motivosAntes.get(x.nombre) || 0)]), { vacio: "Sin gestiones en este período." });
  tabla("¿Por qué no compran?", ["Objeción o motivo", "Veces", "Terminaron en venta", "No efectivas"], objeciones.map((x) => [x.objecion, num(x.veces), num(x.efectivas), num(x.noEfectivas)]), { vacio: "Sin objeciones anotadas en este período." });
  const campo = (nombre, columna, filas, extra) => tabla(nombre, [columna, "Gestiones", "Efectivas", "Efectividad", "Cotizado", "Efectivo", ...(extra ? [extra.titulo] : [])],
    filas.map((x) => [x.nombre, num(x.gestiones), num(x.efectivas), pct(x.efectividad), G.cop(x.valorCotizado), G.cop(x.valorEfectivo), ...(extra ? [num(extra.valor(x.nombre))] : [])]));
  campo("Por canal", "Canal", canales);
  campo("Por ciudad", "Ciudad", ciudades);
  campo("Por quien atendió", "Usuario", usuarios, { titulo: "Movimientos", valor: (n) => movs.get(n) || 0 });
  tabla("Productos que piden", ["Línea", "Sublínea", "Unidades", "Contactos", "Efectivas", "Valor efectivo"], productos.map((x) => [x.linea, x.sublinea, num(x.unidades), num(x.contactos), num(x.efectivas), G.cop(x.valor)]), { texto: 2, vacio: "Sin productos cotizados en este período." });
  // Detalle de las dos tarjetas que se pueden abrir en pantalla. El PDF se puede enviar: va el número del registro, sin nombre ni teléfono del cliente.
  const cot = R.detalleCotizado(datos.lista);
  tabla("Lo cotizado: en qué quedó", ["Resultado", "Conversaciones", "Cotizado", "Del total"],
    cot.porEstado.length ? [...cot.porEstado.map((g) => [g.nombre, num(g.total), G.cop(g.valor), pct(g.valor / cot.total)]), ["TOTAL", num(cot.filas.length), G.cop(cot.total), "100%"]] : [], { vacio: "No se cotizó nada en este período." });
  if (cot.filas.length) tabla("Detalle de lo cotizado", ["Fecha", "Registro", "Ciudad", "Canal", "Productos", "Resultado", "Atendió", "Cotizado"],
    cot.filas.map((x) => [fmtDate(x.fecha), x.numero, x.ciudad || x.departamento || "-", x.canal || "-", x.productos || "-", x.estado, x.atendio || "-", G.cop(x.valor)]),
    { texto: 7 });
  const no = R.detalleNoAtendibles(datos.lista);
  tabla("Sin cobertura o no prestamos: por qué", ["Motivo", "Conversaciones"], no.porMotivo.map((g) => [g.nombre, num(g.total)]), { vacio: "No hubo en este período." });
  if (no.filas.length) {
    tabla("Sin cobertura o no prestamos: desde dónde", ["Ciudad", "Conversaciones"], no.porCiudad.map((g) => [g.nombre, num(g.total)]));
    tabla("Detalle de sin cobertura o no prestamos", ["Fecha", "Registro", "Ciudad", "Departamento", "Canal", "Resultado", "Motivo", "Atendió"],
      no.filas.map((x) => [fmtDate(x.fecha), x.numero, x.ciudad || "-", x.departamento || "-", x.canal || "-", x.estado, x.motivo || "-", x.atendio || "-"]), { texto: 8 });
  }
  nota("Todo se cuenta por la fecha de la conversación; los registros anulados no cuentan. Las de vacantes y las consultas de Jamar no son venta y no entran en la efectividad, las gráficas ni las ciudades. Cobrado y por cobrar son de las conversaciones del período, aunque el pago se haya recibido después.");

  /* ---------- Encabezado corrido y pie ---------- */
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS);
    if (i > 1) { doc.text(`Leads y cotizaciones · ${rango(desde, hasta)}`, M, 28); doc.setDrawColor(...LINEA); doc.setLineWidth(0.5); doc.line(M, 33, W - M, 33); }
    doc.text("Plataforma Operativa · Informe de leads y cotizaciones", M, PH - 16);
    doc.text(`Página ${i} de ${n}`, W - M, PH - 16, { align: "right" });
  }
  return doc.output("blob");
}
