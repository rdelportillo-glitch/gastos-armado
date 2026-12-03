// Personal → Exportar: un Excel con todos los datos de cada persona. Los títulos que también existen en la plantilla de importación se llaman igual.
import * as XLSX from "xlsx";

// Fecha "AAAA-MM-DD" → número de serie de Excel (sin líos de zona horaria); vacío si no hay.
const serial = (iso) => {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : "";
};
const siNo = (v) => (v ? "SI" : "NO");
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? "" : Number(v));

// extra: { gasto: id → gasto acumulado, coordinador: persona → nombre, edad: persona → años o "", antiguedad: persona → texto }
const COLUMNAS = [
  ["CODIGO", (t) => t.code], ["NOMBRE COMPLETO", (t) => t.name], ["ESTADO", (t) => t.status], ["CATEGORIA", (t) => t.category || "Técnico de campo"], ["CARGO", (t) => t.type],
  ["DOCUMENTO", (t) => t.document], ["TIPO IDENTIFICACION", (t) => t.idType], ["TELEFONO", (t) => t.phone],
  ["NOMBRE FAMILIAR", (t) => t.familyContactName], ["PARENTESCO", (t) => t.familyContactRelationship], ["TELEFONO FAMILIAR", (t) => t.familyContactPhone],
  ["FECHA NACIMIENTO", (t) => serial(t.birthDate), "fecha"], ["EDAD", (t, x) => x.edad(t)],
  ["FECHA INGRESO", (t) => serial(t.entryDate), "fecha"], ["ANTIGÜEDAD", (t, x) => x.antiguedad(t)], ["FECHA RETIRO", (t) => serial(t.exitDate), "fecha"],
  ["DEPARTAMENTO", (t) => t.department], ["CIUDAD", (t) => t.city], ["VIVIENDA (ZONA)", (t) => t.residence], ["COORDINADOR", (t, x) => x.coordinador(t)],
  ["TIPO DE CONTRATO", (t) => t.contractType], ["MEDIO DE TRANSPORTE", (t) => t.transportMode], ["PLACA", (t) => t.plate], ["DIA PICO Y PLACA", (t) => t.picoPlacaDay],
  ["CAPACIDAD MINUTOS", (t) => num(t.capacityMinutes)], ["UBICACION OPERATIVA", (t) => (t.category === "Administrativo" ? "" : t.operationSite)], ["ORDEN DE RUTAS", (t) => num(t.assignOrder)],
  ["NUMERO DE CUENTA", (t) => t.bankAccount], ["TIPO DE CUENTA", (t) => t.bankAccountType], ["BANCO (CODIGO)", (t) => t.bankCode], ["NOMBRE TITULAR", (t) => t.holderFirstName], ["APELLIDO TITULAR", (t) => t.holderLastName],
  ["USUARIO EXTREME", (t) => t.extremeUser], ["USA APP BIVER", (t) => siNo(t.usaAppBiver)], ["ID APP BIVER", (t) => t.appBiverId], ["PLAN DE DATOS DIRECTO", (t) => siNo(t.planDatosDirecto)],
  ["GASTO ACUMULADO", (t, x) => x.gasto(t), "pesos"], ["COMENTARIOS", (t) => t.notes],
];

export function libroPersonal(personas, extra) {
  const filas = [...personas].sort((a, b) => String(a.code || "").localeCompare(String(b.code || ""), "es", { numeric: true }));
  const aoa = [COLUMNAS.map(([titulo]) => titulo), ...filas.map((t) => COLUMNAS.map(([, valor]) => valor(t, extra) ?? ""))];
  const hoja = XLSX.utils.aoa_to_sheet(aoa);
  // Documentos, teléfonos y cuentas viajan como texto (arriba ya son cadenas); a las fechas y al gasto se les pone formato.
  COLUMNAS.forEach(([, , tipo], c) => {
    if (!tipo) return;
    filas.forEach((_, i) => { const celda = hoja[XLSX.utils.encode_cell({ r: i + 1, c })]; if (celda && celda.t === "n") celda.z = tipo === "fecha" ? "dd/mm/yyyy" : '"$"#,##0'; });
  });
  hoja["!cols"] = COLUMNAS.map(([titulo], c) => ({ wch: Math.min(45, Math.max(titulo.length + 2, ...aoa.slice(1).map((f) => String(f[c]).length + 2), 12)) }));
  hoja["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, aoa.length - 1), c: COLUMNAS.length - 1 } }) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja, "Personal");
  return wb;
}
