import { Fragment, useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from "react";
import TablaOrdenable from "./TablaOrdenable";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  FilePlus2, History, HardHat, FolderTree, Package,
  UserCog, BarChart3, Settings, LogOut, Menu, Search, X, Pencil, Check,
  AlertTriangle, ChevronDown, ChevronRight, Paperclip, Filter, Download,
  Wrench, Ban, RotateCcw, Plus, ShieldAlert, CircleDot, Upload, FileDown,
  ListChecks, Gauge, Boxes, PackagePlus, PackageMinus, Database, MapPin, Tv, Eye, EyeOff, MessageCircle, Phone, Building2, Wallet, ShoppingCart, UserSearch, UserMinus, Route, PhoneCall, FileText,
} from "lucide-react";
import { inferirLineas } from "./lib/asignacion/lineaInfer";
import { loadCoordinadores, saveCoordinadores, coordinadorDe, aplicarCoordinadores, sugerirAsignaciones, llaveDepto, COORDINADORES_DEFAULT } from "./lib/coordinadores";
import AsignacionModule from "./Asignacion";
import DisciplinariosModule from "./Disciplinarios";
import PantallaCarga from "./Cargando";
import MonitoreosModule from "./Monitoreos";
import MonitoreosDash from "./MonitoreosDash";
import MonitoreosConfig from "./MonitoreosConfig";
import MonitoreosCronograma from "./MonitoreosCronograma";
import HistoricoModule from "./Historico";
import TableroVentas from "./TableroVentas";
import ReporteLeads from "./ReporteLeads";
import ReporteGestiones from "./ReporteGestiones";
import BajasTecnico from "./BajasTecnico";
import AvanceCierresPorHora from "./AvanceCierresPorHora";
import MaestroHorasGestion from "./MaestroHorasGestion";
import MaestroGananciaVentas from "./MaestroGananciaVentas";
import MaestroTarifasParticulares from "./MaestroTarifasParticulares";
import MaestroCausalesParticulares from "./MaestroCausalesParticulares";
import Leads from "./Leads";
import InstalacionTVModule, { ReporteInstalacionTV, ReporteDescuentosTv, TVConfiguracion } from "./InstalacionTV";
import ProgramacionModule, { ProductoPicker } from "./Programacion";
import ArmadosModule from "./Armados";
import CambioTecnicoCargaModal from "./CambioTecnicoCargaModal";
import GestionPreventivaModule from "./GestionPreventiva";
import CierreAutomaticoCarga from "./CierreAutomaticoCarga";
import { finalizarDiaCarga, clasificarDia, activosDeCarga, faltaAuditar, cargarCierreAuto, guardarCierreAuto, hoyLocal } from "./lib/finalizarDia";
import { useAvisosPreventiva, CampanaAvisos, EmergenteAviso, FranjaAvisos } from "./AlertasPreventiva";
import AuditoriasCancelacion from "./AuditoriasCancelacion";
import GestionTelefonica from "./GestionTelefonica";
import { useAlertasAuditoria, CampanaAuditoria, EmergenteAuditoria, FranjaAuditoria } from "./AlertasAuditoria";
const MapaRutasModal = lazy(() => import("./MapaRutas")); // el mapa (Leaflet) se descarga solo al abrirlo
import { CSV_CARGA_HEADERS, filasCsvCarga, ordenarComoAsignacion as ordenarCsvCarga } from "./lib/asignacion/csvCarga";
import ProductoManual from "./ProductoManual";
import CancelarMasivoModal, { CAUSAL_CANCELA } from "./CancelarMasivoModal";
import CambiosRegistros from "./CambiosRegistros";
import RutaTecnico from "./RutaTecnico";
import ReporteZonasSinCoord from "./ReporteZonasSinCoord";
import ReporteResumenRutas from "./ReporteResumenRutas";
import ReporteCapacidad from "./ReporteCapacidad";
import ReporteCierreExtreme from "./ReporteCierreExtreme";
import ReporteCsat from "./ReporteCsat";
import ReporteQuejas from "./ReporteQuejas";
import ReporteGarantias from "./ReporteGarantias";
import ReporteMalCerrado from "./ReporteMalCerrado";
import ReporteCargueApp from "./ReporteCargueApp";
import ReportesPanel, { gruposDe } from "./ReportesPanel";
import ExportMenu from "./ExportMenu";
import { cargarComentariosConfirmacion, comentarioConfirmacion } from "./lib/preventiva";
import ReporteProductividad from "./ReporteProductividad";
import ReporteDimensionamiento from "./ReporteDimensionamiento";
import ReporteDiferenciaTiempos from "./ReporteDiferenciaTiempos";
import ReporteDimensionamientoMinutos from "./ReporteDimensionamientoMinutos";
import ReportePerfilCarga from "./ReportePerfilCarga";
import * as Prod from "./lib/productividad";
import { tiempoJamarDe, tiempoJamarTotal } from "./lib/tiempoJamar";
import ReporteTecnicoIntegral from "./ReporteTecnicoIntegral";
import Ventas from "./Ventas";
import HojaRuta from "./HojaRuta";
import Clientes from "./Clientes";
import { inventarioVentas, cargarEntregas, DIAS_ENTREGA, cargarCatalogo as cargarCatalogoVenta, guardarPrecio as guardarPrecioVenta, fmtCOP as fmtCOPVenta } from "./lib/ventas";
import { estadoVenta } from "./lib/ventaListo";
import { tecnicoVeProductos } from "./lib/productosArmado";
import ProductosArmadoTecnico from "./ProductosArmadoTecnico";
import CatalogoCliente from "./CatalogoCliente";
import { filasDeEncuestas, guardarCierres } from "./lib/cierreExtreme";
import MaestroCumpleanos from "./MaestroCumpleanos";
import { CARGOS_ADMINISTRATIVOS, esCumple, edadA, mesesEntre, antiguedadTexto } from "./lib/cumpleanos";
import { usosDe } from "./lib/tiempoUso";
import CargaMasivaModal from "./CargaMasivaModal";
import ImportarPersonalModal from "./ImportarPersonalModal";
import ImportarContactos from "./ImportarContactos";
import { PARENTESCOS } from "./lib/colaboradores";
import { libroPersonal } from "./lib/exportarPersonal";
import AsignacionCsvModal from "./AsignacionCsvModal";
import MiDesempeno from "./MiDesempeno";
import { aplicarAsignacionCsv } from "./lib/asignacionCsv";
import { registrosParaCarga, numerosEnCarga, anularPendientesReprogramados } from "./lib/cargaMasiva";
import { cargarReportes as cargarReportesRuta, enlaceMapa as enlaceMapaRuta } from "./lib/ruta";
import { FotosCierre } from "./CierreGuiado";
import ProveedoresModule from "./Proveedores";
import PermisosRoles from "./PermisosRoles";
import { ReporteInformeJamar, MaestroInformeJamar } from "./InformeJamar";
import { loadPermisos, tieneAcceso } from "./lib/permisosRoles";
import PagosModule from "./Pagos";
import ImportarBancarios from "./ImportarBancarios";
import { ViaticosConfigPanel } from "./ViaticosPago";
import { asigConOriginal, sinMarcaDevolucion } from "./lib/asignacion/cambioTecnico";
import PorAsignar, { gruposPorAsignar } from "./PorAsignar";
import { esFotoReprogramada } from "./lib/asignacion/reprogramar";
import { motivoNoVaAPorAsignar, aPorAsignar, QUITADO_EN_CARGA } from "./lib/asignacion/enviarPorAsignar";
import { telefonoWsp, mensajeServicio, urlWsp, numerosDeTelefono, urlLlamada } from "./lib/whatsapp";
import { useZonaCoord, SIN_COORD } from "./lib/useCoordinadores";
import { deptoPorRegion } from "./lib/coordinadores";
import ValorKmPanel from "./ValorKmPanel";
import { cargarValoresKm, viaticoBiver, viaticoTecnico, pesosZona, VALORES_KM_INICIALES } from "./lib/viaticoBiver";
import ArmadosInforme from "./ArmadosInforme";
import { buildSnapshot, saveSnapshot, fetchHistory, aggregateHistory, loadRegionInfo } from "./lib/asignacion/history";
import { empresaDeFila } from "./lib/quejas";
import { historiaDeServicios, planHistoricoExtreme, aplicarPlanHistorico, tieneReporteExtreme, DIAS_HISTORICO_EXTREME } from "./lib/extremeHistorico";
import { CIERRE_HEADERS, calcularCierre, cierreAFila, cargarValoresTv, sinCierreManual, patchAuditoriaManual, gestionDeCausal } from "./lib/asignacion/cierreColumnas";
import { buildHistorialPdf } from "./lib/historialPdf";
import { construirPivot, pivotJpgBlob } from "./lib/resumenPivot";
import { planDesdeCarga, buildRegionsPdf, buildSummaryPdf, downloadBlob, CSV_HEADERS as ASIG_CSV_HEADERS, filaCsvDeRegistro } from "./lib/asignacion/outputs";
import { loadOffersByServicio, loadTvConfig, esProductoTv, sinMontajeTv, tvTexto } from "./lib/tv/tvData";
import { esParticular, textoPulgadas, tvLlevaInstalacion, CODIGO_INSTTV } from "./lib/tv/tvText";
import { instalacionesPorServicio } from "./lib/tv/tvFilas";
import { filasCargaConTv } from "./lib/asignacion/csvHistoricoTv";
import { loadChangeEmailConfig, saveChangeEmailConfig, CAMBIO_EMAIL_DEFAULT, loadMasters as loadAsignacionMasters, loadRules as loadAsignacionRules, DEFAULT_RULES as DEFAULT_ASIG_RULES } from "./lib/asignacion/data";
import { listasGeo } from "./lib/programacion/progData";
import { loadAuxilio, saveAuxilio, valorAuxilio, ciudadConPyP, AUXILIO_DEFAULT, CONTRATOS, plano as planoAux, cargarArmadosAlmacen } from "./lib/auxilioMovilidad";
import { calcularPicoPlaca } from "./lib/picoPlaca";
import { plantillaZonasBarrios, plantillaDistancias, plantillaProductos, plantillaAlmacenes, descargarPlantilla, parseAlmacenes, almacenesSinZona } from "./lib/maestrosPlantillas";

import { supabase } from "./lib/supabaseClient";
import * as api from "./lib/api";
import { subirFotoInsumo, urlsFotos, FOTO_ACCEPT } from "./lib/catalogoFotos";
import { contarTrabajosVinipel } from "./lib/vinipel";
import { esDistribucion, distribucionesDe, repartoPorGasto, textoReparto } from "./lib/distribucion";
import * as maestrosApi from "./lib/maestrosApi";
import { readWorkbook as readMaestroWorkbook, parseZonasBarrios, parseProductos, compararProductos } from "./lib/maestrosParsers";
import { DEPARTAMENTOS_CO, CITIES_BY_DEPARTMENT } from "./lib/colombiaData";
import * as XLSX from "xlsx";

/* ============================================================================
   CONSTANTES Y UTILIDADES
============================================================================ */

const MESES_ES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const MESES_LARGO = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

const uid = () => crypto.randomUUID();
const pad2 = (n) => String(n).padStart(2, "0");
const todayISO = () => new Date().toISOString().slice(0, 10);
// Opción «Sin técnico» de Carga (agregar / editar servicio y reasignar varios): el registro queda en Carga sin técnico ni apoyo.
const SIN_TECNICO_OPC = "__ninguno";
const sumarDiasISO = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
// Fecha y hora (hora local, a. m. / p. m.) de un instante guardado, por ejemplo el registro de un gasto o cuando se envió al banco.
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "");
const monthKey = (dateStr) => (dateStr || "").slice(0, 7);
const yearOf = (dateStr) => (dateStr || "").slice(0, 4);
const fmtCOP = (n) => "$ " + Math.round(n || 0).toLocaleString("es-CO");
const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString("es-CO");
// Texto corto con "…" (el texto completo se ve con el cursor, en el atributo title).
const recortar = (s, n) => { const t = String(s || ""); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
// Minutos como "1.234 min (20 h 34 min)".
const fmtTiempo = (min) => { const m = Math.round(Number(min) || 0); const h = Math.floor(m / 60); return `${fmtNum(m)} min${h ? ` (${h} h ${m % 60} min)` : ""}`; };
const fmtDate = (d) => {
  if (!d) return "-";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
};
const monthLabel = (key) => {
  const [y, m] = key.split("-");
  return `${MESES_ES[parseInt(m, 10) - 1]} ${y.slice(2)}`;
};
const last12MonthKeys = () => {
  const arr = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    arr.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }
  return arr;
};
const currentYearMonths = () => {
  const y = new Date().getFullYear();
  return Array.from({ length: 12 }, (_, i) => `${y}-${pad2(i + 1)}`);
};

// Columnas con el código de Extreme del técnico. Los de 3 y 4 dígitos llevan dos ceros adelante (783 → 00783, 7713 → 007713), los de 5 uno (44444 → 044444), y lo que
// empieza en 0 va como ="007713": escrito a secas, Excel lo lee como número al abrir el CSV y le quita los ceros. Las cédulas y demás usuarios largos quedan igual.
const COLUMNAS_CODIGO_TECNICO = new Set(["USUARIO ORIGINAL", "USUARIO", "USUARIO2"]);
function codigoTecnicoCsv(v) {
  let t = String(v ?? "").trim();
  if (/^[1-9]\d{2,3}$/.test(t)) t = `00${t}`;
  else if (/^[1-9]\d{4}$/.test(t)) t = `0${t}`;
  return /^0\d+$/.test(t) ? `="${t}"` : t;
}

function downloadCSV(filename, headers, rows) {
  const esc = (v) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const conCodigo = headers.map((h) => COLUMNAS_CODIGO_TECNICO.has(h));
  const celda = (v, i) => esc(conCodigo[i] ? codigoTecnicoCsv(v) : v);
  const lines = [headers.map(esc).join(";"), ...rows.map((r) => r.map(celda).join(";"))];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Búsqueda de Carga: coincide por número de servicio (contiene) o por nombre del cliente (todas las palabras escritas, en cualquier orden, sin importar mayúsculas ni tildes).
const sinTildesMin = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
function coincideBusqueda(s, q) {
  const t = String(q || "").trim();
  if (!t) return true;
  if (String(s.servicioExterno || "").includes(t)) return true;
  const palabras = sinTildesMin(t).split(" ").filter(Boolean);
  if (!palabras.length) return true;
  const nombre = sinTildesMin(`${s.clienteNombre || ""} ${(s.asig && s.asig.cliente) || ""}`);
  return palabras.every((w) => nombre.includes(w));
}

const CHART_COLORS = ["#D98D34", "#4C7EC9", "#3F9D6E", "#A9744F", "#D9534F", "#4FB8AE", "#E0B84B", "#6B5D4D"];

/* ---- Inventario de insumos ----
   Un "insumo con inventario" es un insumo del catálogo marcado "Controla
   inventario" (clave "p:<id>") o, para lo que ya existía, una subcategoría
   completa con esa marca (clave "s:<id>"). Cada movimiento de stock cuenta en
   exactamente uno: en el insumo si el insumo del movimiento lleva inventario,
   y si no, en su subcategoría. */

function movementItemKeyFn(db) {
  const prods = Object.fromEntries((db.products || []).map((p) => [p.id, p]));
  return (m) => (m.productId && prods[m.productId]?.trackStock ? `p:${m.productId}` : `s:${m.subcategoryId}`);
}

function inventoryItems(db, includeInactive = false) {
  const subById = Object.fromEntries(db.subcategories.map((s) => [s.id, s]));
  const items = [];
  db.products.filter((p) => p.trackStock && (includeInactive || p.active)).forEach((p) => {
    items.push({ key: `p:${p.id}`, label: p.name, sublabel: subById[p.subcategoryId]?.name || "", subcategoryId: p.subcategoryId, productId: p.id });
  });
  db.subcategories.filter((s) => s.trackStock && (includeInactive || s.active)).forEach((s) => {
    items.push({ key: `s:${s.id}`, label: s.name, sublabel: "Subcategoría completa", subcategoryId: s.id, productId: null });
  });
  return items.sort((a, b) => a.label.localeCompare(b.label, "es"));
}

function stockOfItem(db, itemKey, excludeMovementId) {
  const keyOf = movementItemKeyFn(db);
  let total = 0;
  (db.stockMovements || []).forEach((m) => {
    if (m.status === "Anulado" || m.id === excludeMovementId || keyOf(m) !== itemKey) return;
    total += m.type === "Compra" ? m.quantity : m.type === "Entrega" ? -m.quantity : 0;
  });
  return total;
}

// Nombre con que se muestra el insumo de un movimiento (el insumo si lleva
// inventario por sí mismo; si no, su subcategoría).
function movementItemLabel(db, m) {
  const prod = m.productId ? db.products.find((p) => p.id === m.productId) : null;
  if (prod && prod.trackStock) return prod.name;
  return db.subcategories.find((s) => s.id === m.subcategoryId)?.name || "-";
}

// Consecutivo de cada compra (COM-0001) y entrega (ENT-0001).
function nextMovementConsecutive(movements, type) {
  const prefix = type === "Compra" ? "COM" : "ENT";
  const nums = (movements || [])
    .filter((m) => m.type === type && (m.consecutive || "").startsWith(prefix + "-"))
    .map((m) => parseInt(m.consecutive.slice(4), 10))
    .filter((n) => !isNaN(n));
  return `${prefix}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, "0")}`;
}

// Entregas activas valorizadas: cantidad × costo promedio ponderado de las
// compras activas del mismo insumo. Sirve para repartir el costo por técnico
// sin crear gastos nuevos (la compra sigue siendo el gasto general).
function valuedDeliveries(db) {
  const keyOf = movementItemKeyFn(db);
  const acc = {};
  (db.stockMovements || []).forEach((m) => {
    if (m.status === "Anulado" || m.type !== "Compra" || m.unitCost === null || m.unitCost === undefined) return;
    const a = acc[keyOf(m)] || (acc[keyOf(m)] = { qty: 0, cost: 0 });
    a.qty += m.quantity; a.cost += m.quantity * m.unitCost;
  });
  return (db.stockMovements || [])
    .filter((m) => m.status !== "Anulado" && m.type === "Entrega" && m.technicianId)
    .map((m) => {
      const a = acc[keyOf(m)];
      const unit = a && a.qty > 0 ? a.cost / a.qty : 0;
      return { ...m, itemKey: keyOf(m), valuedUnit: unit, value: m.quantity * unit };
    });
}

// Costo por técnico = gastos directos + insumos entregados (valorizados).
function costByTechnician(db, activeExpenses) {
  const m = {};
  const row = (id) => m[id] || (m[id] = { directo: 0, insumos: 0 });
  activeExpenses.filter((e) => e.technicianId).forEach((e) => { row(e.technicianId).directo += e.totalValue; });
  valuedDeliveries(db).forEach((d) => { row(d.technicianId).insumos += d.value; });
  return m;
}

/* ============================================================================
   IMPORTACIÓN MASIVA DE GASTOS
============================================================================ */

const IMPORT_TEMPLATE_HEADERS = ["Fecha (AAAA-MM-DD)", "Técnico", "Categoría", "Subcategoría", "Concepto", "Cantidad", "Valor unitario", "Observación"];

function downloadImportTemplate(db) {
  const t1 = db.technicians.find((t) => t.status === "Activo");
  const sample = [
    [todayISO(), t1?.name || "Nombre del técnico", "Insumos", "Vinipel", "Rollo Vinipel 300m", "2", "18000", "Reposición semanal"],
    [todayISO(), t1?.name || "Nombre del técnico", "Beneficios empleados", "Bono de cumpleaños", "Bono cumpleaños", "1", "80000", ""],
  ];
  downloadCSV("plantilla_importacion_gastos.csv", IMPORT_TEMPLATE_HEADERS, sample);
}

function parseDelimitedText(text) {
  const firstLine = (text.split(/\r?\n/)[0] || "");
  const delim = firstLine.includes(";") ? ";" : ",";
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const parseLine = (line) => {
    const out = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
        else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === delim) { out.push(cur); cur = ""; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  return lines.map(parseLine);
}

function normalize(s) { return (s || "").toString().trim().toLowerCase(); }

function buildImportRows(text, db) {
  const rows = parseDelimitedText(text);
  if (rows.length === 0) return [];
  const dataRows = rows.slice(1); // omitir encabezado
  return dataRows.map((cols, idx) => {
    const [fecha, tecnicoStr, catStr, subStr, concepto, cantidadStr, valorStr, observacion] = cols;
    const errors = [];
    let date = (fecha || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("Fecha inválida (use AAAA-MM-DD)");

    const tech = db.technicians.find((t) => normalize(t.name) === normalize(tecnicoStr));
    if (!tech) errors.push(`Técnico "${tecnicoStr}" no encontrado`);
    else if (tech.status !== "Activo") errors.push(`Técnico "${tecnicoStr}" está ${tech.status.toLowerCase()}`);

    const cat = db.categories.find((c) => normalize(c.name) === normalize(catStr));
    if (!cat) errors.push(`Categoría "${catStr}" no encontrada`);

    const sub = cat ? db.subcategories.find((s) => s.categoryId === cat.id && normalize(s.name) === normalize(subStr)) : null;
    if (cat && !sub) errors.push(`Subcategoría "${subStr}" no encontrada en "${catStr}"`);

    const cantidad = parseFloat(cantidadStr);
    if (!cantidad || cantidad <= 0) errors.push("Cantidad inválida");
    const valorUnitario = parseFloat(valorStr);
    if (isNaN(valorUnitario) || valorUnitario < 0) errors.push("Valor unitario inválido");

    let duplicado = false;
    if (tech && sub && !isNaN(cantidad) && !isNaN(valorUnitario) && date) {
      duplicado = db.expenses.some((e) =>
        e.status === "Activo" && e.date === date && e.technicianId === tech.id && e.subcategoryId === sub.id && e.totalValue === cantidad * valorUnitario
      );
    }

    return {
      rowNumber: idx + 2, raw: cols,
      date, technicianId: tech?.id, categoryId: cat?.id, subcategoryId: sub?.id,
      concepto: (concepto || "").trim() || sub?.name || "", cantidad, valorUnitario,
      observacion: (observacion || "").trim(),
      errors, duplicado,
    };
  });
}

function ImportGastosModal({ db, persist, addAudit, session, onClose }) {
  const [parsedRows, setParsedRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [fileError, setFileError] = useState("");
  const [done, setDone] = useState(0);

  const handleFile = (file) => {
    setFileError("");
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = buildImportRows(String(reader.result), db);
        setParsedRows(rows);
      } catch (e) {
        setFileError("No se pudo leer el archivo. Verifica que sea un CSV válido.");
      }
    };
    reader.onerror = () => setFileError("No se pudo leer el archivo.");
    reader.readAsText(file, "utf-8");
  };

  const validRows = (parsedRows || []).filter((r) => r.errors.length === 0 && (includeDuplicates || !r.duplicado));
  const errorRows = (parsedRows || []).filter((r) => r.errors.length > 0);
  const dupRows = (parsedRows || []).filter((r) => r.errors.length === 0 && r.duplicado);

  const confirmImport = () => {
    const newExpenses = validRows.map((r) => ({
      id: uid("e"), date: r.date, technicianId: r.technicianId, categoryId: r.categoryId, subcategoryId: r.subcategoryId,
      productId: null, conceptManual: r.concepto, quantity: r.cantidad, unitValue: r.valorUnitario, totalValue: r.cantidad * r.valorUnitario,
      observation: r.observacion, responsibleUserId: session.id, status: "Activo",
      annulReason: "", annulUserId: "", annulDate: "", createdAt: new Date().toISOString(),
    }));
    let next = { ...db, expenses: [...newExpenses, ...db.expenses] };
    next = addAudit(next, { userId: session.id, action: "Importación masiva de gastos", record: fileName, oldValue: "-", newValue: `${newExpenses.length} registros importados` });
    persist(next);
    setDone(newExpenses.length);
    setParsedRows(null);
  };

  return (
    <Modal title="Importar gastos en masa" onClose={onClose} width={760}
      footer={parsedRows ? (
        <>
          <button className="amg-btn" onClick={() => { setParsedRows(null); setFileName(""); }}>Elegir otro archivo</button>
          <button className="amg-btn primary" disabled={validRows.length === 0} onClick={confirmImport}>Importar {validRows.length} registro{validRows.length === 1 ? "" : "s"}</button>
        </>
      ) : (
        <button className="amg-btn" onClick={onClose}>Cerrar</button>
      )}>
      {done > 0 && !parsedRows && (
        <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}>
          <Check size={15} /> Se importaron {done} gastos correctamente. Puedes verlos en el Historial.
        </div>
      )}

      {!parsedRows && (
        <div>
          <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.6 }}>
            Sube un archivo CSV con las columnas: <b>Fecha, Técnico, Categoría, Subcategoría, Concepto, Cantidad, Valor unitario, Observación</b>.
            El nombre del técnico, la categoría y la subcategoría deben coincidir con los ya existentes en la plataforma.
            Antes de importar se validan errores y posibles duplicados.
          </div>
          <button className="amg-btn" style={{ marginBottom: 16 }} onClick={() => downloadImportTemplate(db)}>
            <FileDown size={14} /> Descargar plantilla de ejemplo
          </button>
          <div>
            <label className="amg-btn primary" style={{ cursor: "pointer", width: "fit-content" }}>
              <Upload size={14} /> Seleccionar archivo CSV
              <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
            </label>
          </div>
          {fileError && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {fileError}</div>}
        </div>
      )}

      {parsedRows && (
        <div>
          <div style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 12.5 }}>
            <span style={{ color: "var(--green)" }}>{validRows.length} válidos</span>
            <span style={{ color: "var(--red)" }}>{errorRows.length} con error</span>
            <span style={{ color: "var(--accent)" }}>{dupRows.length} posibles duplicados</span>
          </div>
          {dupRows.length > 0 && (
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5, marginBottom: 10, cursor: "pointer" }}>
              <input type="checkbox" checked={includeDuplicates} onChange={(e) => setIncludeDuplicates(e.target.checked)} />
              Incluir posibles duplicados en la importación
            </label>
          )}
          <div style={{ maxHeight: 340, overflowY: "auto" }} className="amg-scroll">
            <table className="amg-table">
              <thead><tr><th>Fila</th><th>Fecha</th><th>Técnico</th><th>Categoría / Subcategoría</th><th>Cant.</th><th>V. unitario</th><th>Estado</th></tr></thead>
              <tbody>
                {parsedRows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="amg-mono">{r.rowNumber}</td>
                    <td className="amg-mono">{r.date || r.raw[0]}</td>
                    <td>{r.raw[1]}</td>
                    <td>{r.raw[2]} / {r.raw[3]}</td>
                    <td className="amg-mono">{r.raw[5]}</td>
                    <td className="amg-mono">{r.raw[6]}</td>
                    <td>
                      {r.errors.length > 0 ? <Badge text="Error" color="red" /> : r.duplicado ? <Badge text="Duplicado" color="amber" /> : <Badge text="OK" color="green" />}
                      {r.errors.length > 0 && <div style={{ fontSize: 10.5, color: "var(--red)", marginTop: 2 }}>{r.errors.join(" · ")}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ============================================================================
   IMPORTACIÓN MASIVA DE ENTREGAS DE INVENTARIO
============================================================================ */

const IMPORT_ENTREGAS_HEADERS = ["Fecha (DD/MM/AAAA)", "Técnico", "Insumo", "Cantidad", "Observación"];

// Acepta DD/MM/AAAA (o con "-") y lo convierte al formato interno AAAA-MM-DD.
// Devuelve null si la fecha no es válida.
function parseFechaDiaMesAnio(str) {
  const m = (str || "").trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!m) return null;
  const day = parseInt(m[1], 10), month = parseInt(m[2], 10), year = m[3];
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function downloadImportEntregasTemplate(db) {
  const t1 = db.technicians.find((t) => t.status === "Activo");
  const item1 = inventoryItems(db)[0];
  const sample = [
    [fmtDate(todayISO()), t1?.name || "Nombre del técnico", item1?.label || "Vinipel", "2", "Reposición semanal"],
  ];
  downloadCSV("plantilla_importacion_entregas.csv", IMPORT_ENTREGAS_HEADERS, sample);
}

function buildImportEntregasRows(text, db) {
  const rows = parseDelimitedText(text);
  if (rows.length === 0) return [];
  const dataRows = rows.slice(1); // omitir encabezado
  const usadoPorInsumo = {}; // clave del insumo -> cantidad ya comprometida por filas previas válidas de este archivo
  const items = inventoryItems(db);
  const keyOf = movementItemKeyFn(db);
  return dataRows.map((cols, idx) => {
    const [fecha, tecnicoStr, insumoStr, cantidadStr, observacion] = cols;
    const errors = [];
    const date = parseFechaDiaMesAnio(fecha);
    if (!date) errors.push("Fecha inválida (use DD/MM/AAAA)");

    const tech = db.technicians.find((t) => normalize(t.name) === normalize(tecnicoStr));
    if (!tech) errors.push(`Técnico "${tecnicoStr}" no encontrado`);
    else if (tech.status !== "Activo") errors.push(`Técnico "${tecnicoStr}" está ${tech.status.toLowerCase()}`);

    const item = items.find((i) => normalize(i.label) === normalize(insumoStr));
    if (!item) errors.push(`Insumo "${insumoStr}" no encontrado o no controla inventario`);

    const cantidad = parseFloat(cantidadStr);
    if (!cantidad || cantidad <= 0) errors.push("Cantidad inválida");

    if (item && cantidad > 0) {
      const yaUsado = usadoPorInsumo[item.key] || 0;
      const disponible = stockOfItem(db, item.key) - yaUsado;
      if (cantidad > disponible) errors.push(`Supera el stock disponible de "${item.label}" (${disponible})`);
      else usadoPorInsumo[item.key] = yaUsado + cantidad;
    }

    let duplicado = false;
    if (tech && item && cantidad > 0 && date && errors.length === 0) {
      duplicado = (db.stockMovements || []).some((m) =>
        m.type === "Entrega" && m.status !== "Anulado" && m.date === date && m.technicianId === tech.id && keyOf(m) === item.key && m.quantity === cantidad
      );
    }

    return {
      rowNumber: idx + 2, raw: cols,
      date, technicianId: tech?.id, subcategoryId: item?.subcategoryId, productId: item?.productId || null, cantidad,
      observacion: (observacion || "").trim(),
      errors, duplicado,
    };
  });
}

function ImportEntregasModal({ db, persist, addAudit, session, onClose }) {
  const L = useLookups(db);
  const [parsedRows, setParsedRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [fileError, setFileError] = useState("");
  const [done, setDone] = useState(0);

  const handleFile = (file) => {
    setFileError("");
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = buildImportEntregasRows(String(reader.result), db);
        setParsedRows(rows);
      } catch (e) {
        setFileError("No se pudo leer el archivo. Verifica que sea un CSV válido.");
      }
    };
    reader.onerror = () => setFileError("No se pudo leer el archivo.");
    reader.readAsText(file, "utf-8");
  };

  const validRows = (parsedRows || []).filter((r) => r.errors.length === 0 && (includeDuplicates || !r.duplicado));
  const errorRows = (parsedRows || []).filter((r) => r.errors.length > 0);
  const dupRows = (parsedRows || []).filter((r) => r.errors.length === 0 && r.duplicado);

  const confirmImport = () => {
    // Cada entrega importada recibe su consecutivo, uno tras otro.
    let acumulados = [...(db.stockMovements || [])];
    const newMovs = validRows.map((r) => {
      const mov = {
        id: uid("stk"), type: "Entrega", date: r.date, subcategoryId: r.subcategoryId, productId: r.productId || null,
        quantity: r.cantidad, technicianId: r.technicianId, unitCost: null, supplier: "",
        observation: r.observacion, responsibleUserId: session.id, createdAt: new Date().toISOString(),
        status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: null,
        consecutive: nextMovementConsecutive(acumulados, "Entrega"),
      };
      acumulados = [mov, ...acumulados];
      return mov;
    });
    let next = { ...db, stockMovements: [...newMovs, ...(db.stockMovements || [])] };
    next = addAudit(next, { userId: session.id, action: "Importación masiva de entregas", record: fileName, oldValue: "-", newValue: `${newMovs.length} registros importados` });
    persist(next);
    setDone(newMovs.length);
    setParsedRows(null);
  };

  return (
    <Modal title="Importar entregas en masa" onClose={onClose} width={760}
      footer={parsedRows ? (
        <>
          <button className="amg-btn" onClick={() => { setParsedRows(null); setFileName(""); }}>Elegir otro archivo</button>
          <button className="amg-btn primary" disabled={validRows.length === 0} onClick={confirmImport}>Importar {validRows.length} registro{validRows.length === 1 ? "" : "s"}</button>
        </>
      ) : (
        <button className="amg-btn" onClick={onClose}>Cerrar</button>
      )}>
      {done > 0 && !parsedRows && (
        <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}>
          <Check size={15} /> Se importaron {done} entregas correctamente. Puedes verlas en el historial.
        </div>
      )}

      {!parsedRows && (
        <div>
          <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.6 }}>
            Sube un archivo CSV con las columnas: <b>Fecha, Técnico, Insumo, Cantidad, Observación</b>.
            El nombre del técnico y del insumo (un insumo o subcategoría que "Controla inventario") deben coincidir con los ya existentes en la plataforma.
            Antes de importar se valida que no se supere el stock disponible y se detectan posibles duplicados.
          </div>
          <button className="amg-btn" style={{ marginBottom: 16 }} onClick={() => downloadImportEntregasTemplate(db)}>
            <FileDown size={14} /> Descargar plantilla de ejemplo
          </button>
          <div>
            <label className="amg-btn primary" style={{ cursor: "pointer", width: "fit-content" }}>
              <Upload size={14} /> Seleccionar archivo CSV
              <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
            </label>
          </div>
          {fileError && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {fileError}</div>}
        </div>
      )}

      {parsedRows && (
        <div>
          <div style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 12.5 }}>
            <span style={{ color: "var(--green)" }}>{validRows.length} válidos</span>
            <span style={{ color: "var(--red)" }}>{errorRows.length} con error</span>
            <span style={{ color: "var(--accent)" }}>{dupRows.length} posibles duplicados</span>
          </div>
          {dupRows.length > 0 && (
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5, marginBottom: 10, cursor: "pointer" }}>
              <input type="checkbox" checked={includeDuplicates} onChange={(e) => setIncludeDuplicates(e.target.checked)} />
              Incluir posibles duplicados en la importación
            </label>
          )}
          <div style={{ maxHeight: 340, overflowY: "auto" }} className="amg-scroll">
            <table className="amg-table">
              <thead><tr><th>Fila</th><th>Fecha</th><th>Técnico</th><th>Insumo</th><th>Cantidad</th><th>Estado</th></tr></thead>
              <tbody>
                {parsedRows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="amg-mono">{r.rowNumber}</td>
                    <td className="amg-mono">{r.raw[0]}</td>
                    <td>{r.raw[1]}</td>
                    <td>{r.raw[2]}</td>
                    <td className="amg-mono">{r.raw[3]}</td>
                    <td>
                      {r.errors.length > 0 ? <Badge text="Error" color="red" /> : r.duplicado ? <Badge text="Duplicado" color="amber" /> : <Badge text="OK" color="green" />}
                      {r.errors.length > 0 && <div style={{ fontSize: 10.5, color: "var(--red)", marginTop: 2 }}>{r.errors.join(" · ")}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ============================================================================
   ESTILOS
============================================================================ */

const GlobalStyles = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');

    .amg-app {
      --bg: #F3ECDF;
      --panel: #FFFFFF;
      --panel-2: #F7F1E4;
      --border: #E3D8C4;
      --text: #2E2620;
      --text-dim: #6B5D4D;
      --text-faint: #9C8C74;
      --accent: #D98D34;
      --accent-dim: rgba(217,141,52,0.15);
      --blue: #4C7EC9;
      --green: #3F9D6E;
      --red: #D9534F;
      --sidebar-bg: #2E2620;
      --sidebar-text: #F3ECDF;
      --sidebar-text-dim: #D9CBB0;
      --sidebar-text-faint: #A99677;
      --sidebar-border: #453A30;
      --sidebar-hover: #3A3129;
      font-family: 'IBM Plex Sans', sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      width: 100%;
      display: flex;
      -webkit-font-smoothing: antialiased;
    }
    .amg-app * { box-sizing: border-box; }
    .amg-mono { font-family: 'IBM Plex Mono', monospace; }

    .amg-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
    .amg-scroll::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
    .amg-scroll::-webkit-scrollbar-track { background: transparent; }

    .amg-sidebar {
      width: 236px; flex-shrink: 0; background: var(--sidebar-bg); border-right: 1px solid var(--sidebar-border);
      display: flex; flex-direction: column; position: fixed; top: 0; left: 0; bottom: 0; z-index: 40;
      transition: transform .2s ease;
      --text: var(--sidebar-text); --text-dim: var(--sidebar-text-dim); --text-faint: var(--sidebar-text-faint);
      --border: var(--sidebar-border); --panel-2: var(--sidebar-hover);
    }
    .amg-sidebar.closed { transform: translateX(-100%); }
    @media (min-width: 900px) { .amg-sidebar.closed { transform: none; } }
    /* En computador el menú se puede ocultar con el botón de la barra superior. */
    @media (min-width: 900px) { .amg-sidebar.oculto, .amg-sidebar.closed.oculto { transform: translateX(-100%); visibility: hidden; } }
    .amg-menu-btn { display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; padding: 4px; margin: 0 0 0 -4px; cursor: pointer; color: inherit; border-radius: 4px; }
    .amg-menu-btn:hover { background: var(--panel-2); }

    .amg-nav-item {
      display: flex; align-items: center; gap: 10px; padding: 10px 16px; color: var(--text-dim);
      cursor: pointer; font-size: 13.5px; font-weight: 500; border-left: 2px solid transparent;
      transition: background .12s, color .12s;
    }
    .amg-nav-item:hover { background: var(--panel-2); color: var(--text); }
    .amg-nav-item.active { color: var(--accent); background: var(--accent-dim); border-left: 2px solid var(--accent); }

    .amg-main { flex: 1; min-width: 0; margin-left: 0; }
    @media (min-width: 900px) { .amg-main { margin-left: 236px; } .amg-main.sin-menu { margin-left: 0; } }

    .amg-topbar {
      height: 56px; border-bottom: 1px solid var(--border); display: flex; align-items: center;
      justify-content: space-between; padding: 0 20px; position: sticky; top: 0; background: rgba(243,236,223,0.9);
      backdrop-filter: blur(6px); z-index: 30;
    }
    .amg-content { padding: 20px; max-width: 1400px; }
    /* Pantallas con muchas columnas (Carga, Asignación, Histórico) usan todo el ancho disponible. */
    .amg-content.wide { max-width: none; }

    .amg-card { background: var(--panel); border: 1px solid var(--border); border-radius: 6px; }
    .amg-btn {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 6px;
      font-size: 13px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: var(--panel-2);
      color: var(--text); white-space: nowrap;
    }
    .amg-btn:hover { border-color: var(--text-faint); }
    .amg-btn.primary { background: var(--accent); border-color: var(--accent); color: #FFFFFF; }
    .amg-btn.primary:hover { filter: brightness(1.08); }
    .amg-btn.danger { background: transparent; border-color: var(--red); color: var(--red); }
    .amg-btn.ghost { background: transparent; border-color: transparent; }
    .amg-btn:disabled { opacity: 0.4; cursor: not-allowed; }

    .amg-input, .amg-select, .amg-textarea {
      width: 100%; background: var(--panel-2); border: 1px solid var(--border); color: var(--text);
      border-radius: 6px; padding: 8px 10px; font-size: 13.5px; font-family: inherit;
    }
    .amg-input:focus, .amg-select:focus, .amg-textarea:focus { outline: none; border-color: var(--accent); }
    .amg-label { font-size: 12px; color: var(--text-dim); margin-bottom: 4px; display: block; font-weight: 500; }

    .amg-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .amg-table th {
      text-align: left; padding: 8px 10px; color: var(--text-faint); font-weight: 600; font-size: 11.5px;
      border-bottom: 1px solid var(--border); cursor: pointer; user-select: none; white-space: nowrap;
    }
    th[data-ordenable] { cursor: pointer; user-select: none; }
    th[data-ordenable]:hover { color: var(--accent); }
    th[data-ordenable]::after { content: "⇅"; margin-left: 4px; font-size: 0.9em; opacity: 0.35; }
    th[data-orden] { color: var(--accent); }
    th[data-orden="asc"]::after { content: "▲"; opacity: 1; }
    th[data-orden="desc"]::after { content: "▼"; opacity: 1; }
    .amg-table td { padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    .amg-table tr:hover td { background: var(--panel-2); }
    .amg-table.compact { font-size: 12px; }
    .amg-table.compact th { padding: 6px 6px; font-size: 11px; position: sticky; top: 0; z-index: 1; background: var(--panel); }
    .amg-table.compact td { padding: 6px 6px; }
    /* Tablas de muchas columnas (Técnico integral): encabezados y textos bajan de línea para que quepan sin barra horizontal. */
    .amg-table.compact.ajustada th { white-space: normal; padding: 6px 4px; line-height: 1.25; }
    .amg-table.compact.ajustada td { padding: 6px 4px; }

    .amg-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 20px; font-size: 11px; font-weight: 600; }
    .amg-badge.green { background: rgba(63,157,110,0.15); color: var(--green); }
    .amg-badge.red { background: rgba(217,83,79,0.15); color: var(--red); }
    .amg-badge.gray { background: rgba(107,93,77,0.15); color: var(--text-dim); }
    .amg-badge.amber { background: var(--accent-dim); color: var(--accent); }
    .amg-badge.blue { background: rgba(76,126,201,0.15); color: var(--blue); }

    .amg-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
    .amg-modal { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; max-width: 560px; width: 100%; max-height: 90vh; display: flex; flex-direction: column; }
    .amg-modal-head { padding: 16px 20px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
    .amg-modal-body { padding: 20px; overflow-y: auto; }
    .amg-modal-foot { padding: 14px 20px; border-top: 1px solid var(--border); display: flex; justify-content: flex-end; gap: 8px; }

    .amg-kpi-value { font-family: 'IBM Plex Mono', monospace; font-size: 22px; font-weight: 600; }
    .amg-alert { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 6px; font-size: 13px; margin-bottom: 10px; }
    .amg-alert.warn { background: rgba(217,141,52,0.1); border: 1px solid rgba(217,141,52,0.3); color: var(--accent); }
    .amg-alert.danger { background: rgba(217,83,79,0.1); border: 1px solid rgba(217,83,79,0.3); color: var(--red); }

    .amg-searchselect { position: relative; }
    .amg-searchselect-panel {
      position: absolute; top: calc(100% + 4px); left: 0; right: 0; background: var(--panel-2);
      border: 1px solid var(--border); border-radius: 6px; z-index: 50; max-height: 320px; overflow-y: auto;
      box-shadow: 0 8px 24px rgba(46,38,32,0.15);
    }
    .amg-searchselect-opt { padding: 11px 12px; font-size: 13.5px; cursor: pointer; }
    .amg-searchselect-opt:hover { background: var(--panel); color: var(--accent); }

    .amg-tab { padding: 8px 4px; margin-right: 20px; color: var(--text-dim); font-size: 13px; font-weight: 600; cursor: pointer; border-bottom: 2px solid transparent; }
    .amg-tab.active { color: var(--text); border-bottom: 2px solid var(--accent); }
  `}</style>
);

/* ============================================================================
   PRIMITIVOS DE UI
============================================================================ */

function Badge({ text, color = "gray" }) {
  return <span className={`amg-badge ${color}`}>{text}</span>;
}

// Texto largo recortado a los primeros caracteres; al pasar el mouse aparece el
// texto completo en un recuadro flotante (posición fija, para que no lo corte
// el scroll de la tabla), por encima de la fila si hay espacio.
function HoverText({ text, maxChars = 48, width = 440 }) {
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  if (!text) return <span style={{ color: "var(--text-faint)" }}>-</span>;
  const truncated = text.length > maxChars;
  const short = truncated ? text.slice(0, maxChars).trimEnd() + "…" : text;
  const show = () => {
    if (!truncated || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const w = Math.min(width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
    const above = r.top > 200;
    setPos({ left, w, top: above ? undefined : r.bottom + 6, bottom: above ? window.innerHeight - r.top + 6 : undefined });
  };
  return (
    <span ref={ref} onMouseEnter={show} onMouseLeave={() => setPos(null)} style={{ cursor: truncated ? "help" : "default", whiteSpace: "nowrap" }}>
      {short}
      {pos && (
        <span style={{
          position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.w, zIndex: 300, pointerEvents: "none",
          background: "var(--panel)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "10px 12px",
          boxShadow: "0 8px 24px rgba(46,38,32,0.25)", fontSize: 12.5, lineHeight: 1.5, whiteSpace: "pre-wrap", maxHeight: "60vh", overflow: "hidden",
        }}>{text}</span>
      )}
    </span>
  );
}

function statusColor(status) {
  if (status === "Activo" || status === "Disponible") return "green";
  if (status === "Inactivo" || status === "En reparación") return "gray";
  if (status === "Retirado" || status === "Dañado" || status === "Perdido" || status === "Anulado" || status === "Dado de baja") return "red";
  if (status === "Asignado") return "blue";
  return "gray";
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div className="amg-card" style={{ padding: "14px 16px" }}>
      <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 6 }}>{label}</div>
      <div className="amg-kpi-value" style={{ color: accent ? "var(--accent)" : "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

// Ventanas abiertas, de la más antigua a la más reciente: Esc cierra solo la de encima.
const modalStack = [];

function Modal({ title, onClose, children, footer, width }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const token = {};
    modalStack.push(token);
    const onKey = (e) => {
      if (e.key !== "Escape" || modalStack[modalStack.length - 1] !== token) return;
      e.stopPropagation();
      if (onCloseRef.current) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = modalStack.indexOf(token);
      if (i >= 0) modalStack.splice(i, 1);
    };
  }, []);
  return (
    <div className="amg-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="amg-modal" style={width ? { maxWidth: width } : {}}>
        <div className="amg-modal-head">
          <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
          <X size={18} style={{ cursor: "pointer", color: "var(--text-dim)" }} onClick={onClose} />
        </div>
        <div className="amg-modal-body amg-scroll">{children}</div>
        {footer && <div className="amg-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

function SearchSelect({ options, value, onChange, placeholder = "Seleccionar...", disabled, onOpenChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => { if (onOpenChange) onOpenChange(open); }, [open]);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) => (o.label + " " + (o.sublabel || "")).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="amg-searchselect" ref={ref}>
      <button type="button" className="amg-select" disabled={disabled}
        style={{ textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: disabled ? "not-allowed" : "pointer" }}
        onClick={() => setOpen((o) => !o)}>
        <span style={{ color: selected ? "var(--text)" : "var(--text-faint)" }}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={14} />
      </button>
      {open && !disabled && (
        <div className="amg-searchselect-panel">
          <div style={{ padding: 6, borderBottom: "1px solid var(--border)" }}>
            <input autoFocus className="amg-input" placeholder="Buscar..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {filtered.length === 0 && <div style={{ padding: 10, fontSize: 13, color: "var(--text-faint)" }}>Sin resultados</div>}
          {filtered.map((o) => (
            <div key={o.value} className="amg-searchselect-opt" onClick={() => { onChange(o.value); setOpen(false); setQ(""); }}>
              <div>{o.label}</div>
              {o.sublabel && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{o.sublabel}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmModal({ title, message, confirmLabel = "Confirmar", danger, onConfirm, onClose, children }) {
  return (
    <Modal title={title} onClose={onClose} width={440}
      footer={<>
        <button className="amg-btn" onClick={onClose}>Cancelar</button>
        <button className={`amg-btn ${danger ? "danger" : "primary"}`} onClick={onConfirm}>{confirmLabel}</button>
      </>}>
      <div style={{ fontSize: 13.5, color: "var(--text-dim)", marginBottom: children ? 12 : 0 }}>{message}</div>
      {children}
    </Modal>
  );
}

function SortableTh({ label, field, sort, setSort }) {
  const active = sort.field === field;
  return (
    <th onClick={() => setSort({ field, dir: active && sort.dir === "asc" ? "desc" : "asc" })}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: active ? "var(--accent)" : undefined }}>
        {label} {active && (sort.dir === "asc" ? "▲" : "▼")}
      </span>
    </th>
  );
}

/* ============================================================================
   APP RAÍZ
============================================================================ */

// Piezas de interfaz que usa el módulo de Asignación (que vive en su propio archivo).
const ASIGNACION_UI = { Badge, Modal, ConfirmModal, StatCard, HoverText, ZonaPicker, SearchSelect, fmtDate, downloadCSV, todayISO, uid };

const EXTERNAS = { cliente: ["programacion", "armados", "armadosinforme"], tecnico: ["miruta", "midesempeno", "armados", "instalaciontv", "ventas", "catalogocliente", "productosarmado"] };

const NAV_ITEMS = [
  { key: "registrar", label: "Registrar gasto", icon: FilePlus2, roles: ["admin", "operador"] },
  { key: "historial", label: "Historial de gastos", icon: History, roles: ["admin", "operador", "consulta"] },
  { key: "proveedores", label: "Proveedores", icon: Building2, roles: ["admin", "operador"] },
  { key: "pagos", label: "Pagos", icon: Wallet, roles: ["admin", "operador"] },
  { key: "tecnicos", label: "Personal", icon: HardHat, roles: ["admin", "operador", "consulta"] },
  { key: "programacion", label: "Programación de servicios", icon: ListChecks, roles: ["admin", "operador", "consulta", "cliente"] },
  { key: "miruta", label: "Mi ruta del día", icon: MapPin, roles: ["admin", "operador", "consulta", "tecnico"] },
  // Los indicadores del propio técnico (reporte Técnico integral), su posición y el detalle de sus quejas, cierres fuera de horario, garantías y monitoreos. El administrador lo ve para elegir un técnico y ver lo mismo que él ve.
  { key: "midesempeno", label: "Mi desempeño", icon: BarChart3, roles: ["tecnico"] },
  { key: "armados", label: "Armados en almacén", icon: PackagePlus, roles: ["admin", "operador", "consulta", "cliente", "tecnico"] },
  // En el menú solo lo tiene el cliente; el equipo interno lo abre desde Reportes.
  { key: "armadosinforme", label: "Informe de armados en almacén", icon: BarChart3, roles: ["cliente"], soloRol: "cliente" },
  { key: "asignacion", label: "Asignación de servicios", icon: MapPin, roles: ["admin", "operador", "consulta"] },
  { key: "preventiva", label: "Gestión preventiva", icon: Phone, roles: ["admin", "operador", "consulta"] },
  { key: "historico", label: "Histórico de asignación", icon: History, roles: ["admin", "operador", "consulta"] },
  // Comercial: clientes particulares que preguntan por WhatsApp o redes; desde aquí se cotiza y se programa.
  { key: "leads", label: "Leads y cotizaciones", icon: MessageCircle, roles: ["admin", "operador", "consulta"] },
  { key: "instalaciontv", label: "Instalación de TV", icon: Tv, roles: ["admin", "operador", "consulta", "tecnico"] },
  { key: "ventas", label: "Ventas", icon: ShoppingCart, roles: ["admin", "operador", "consulta", "tecnico"] },
  // Catálogo en PDF (el que sube el administrador en Maestros → Instalación de TV) para ver, descargar y mandar al cliente por WhatsApp.
  { key: "catalogocliente", label: "Catálogo", icon: FileText, roles: ["admin", "operador", "consulta", "tecnico"] },
  // Comercial: frentes × fases del plan comercial; la edita el administrador y se exporta a PDF.
  { key: "hojaruta", label: "Hoja de ruta", icon: Route, roles: ["admin", "operador", "consulta"] },
  // Catálogo de Productos de armado en solo lectura: lo ve el técnico con contrato Producción (lo decide la base de datos, sql/68).
  { key: "productosarmado", label: "Productos de armado", icon: Package, roles: ["tecnico"] },
  // Una sola cola de llamadas: instalación de TV, cliente cancela y auditorías de TV.
  { key: "gestiontelefonica", label: "Gestión telefónica", icon: PhoneCall, roles: ["admin", "operador", "consulta"] },
  { key: "clientes", label: "Consulta de cliente", icon: UserSearch, roles: ["admin", "operador", "consulta"] },
  { key: "inventario", label: "Inventario", icon: Boxes, roles: ["admin", "operador", "consulta"] },
  { key: "categorias", label: "Categorías y subcategorías", icon: FolderTree, roles: ["admin", "operador", "consulta"] },
  { key: "productos", label: "Insumos / elementos", icon: Package, roles: ["admin", "operador", "consulta"] },
  { key: "usuarios", label: "Usuarios", icon: UserCog, roles: ["admin"] },
  { key: "carga", label: "Carga", icon: Upload, roles: ["admin", "operador"] },
  { key: "disciplinarios", label: "Procesos disciplinarios", icon: ShieldAlert, roles: ["admin", "operador"] },
  { key: "monitoreodigital", label: "Monitoreo digital", icon: Eye, roles: ["admin", "operador", "consulta"] },
  { key: "monitoreopresencial", label: "Monitoreo presencial", icon: MapPin, roles: ["admin", "operador", "consulta"] },
  { key: "monitoreocronograma", label: "Cronograma de monitoreos", icon: ListChecks, roles: ["admin", "operador", "consulta"] },
  { key: "monitoreosdash", label: "Dashboard de monitoreos", icon: BarChart3, roles: ["admin", "operador", "consulta"] },
  { key: "auditoriacancel", label: "Auditorías", icon: Phone, roles: ["admin", "operador", "consulta"] },
  { key: "maestros", label: "Maestros", icon: Database, roles: ["admin"] },
  { key: "reportes", label: "Reportes", icon: BarChart3, roles: ["admin", "operador", "consulta"] },
  { key: "configuracion", label: "Configuración", icon: Settings, roles: ["admin"] },
];

// Agrupación del menú lateral. Si se agrega un módulo a NAV_ITEMS sin ponerlo
// aquí, aparece al final bajo "Otros" para que nunca quede fuera del menú.
const NAV_GROUPS = [
  { label: "Resumen", keys: ["reportes", "armadosinforme", "monitoreosdash"] },
  { label: "Monitoreos", keys: ["monitoreodigital", "monitoreopresencial", "monitoreocronograma", "auditoriacancel"] },
  { label: "Gastos", keys: ["registrar", "historial", "proveedores", "pagos"] },
  { label: "Asignación", keys: ["programacion", "asignacion", "preventiva", "historico"] },
  { label: "Comercial", keys: ["leads", "instalaciontv", "ventas", "catalogocliente", "hojaruta"] },
  { label: "Operación", keys: ["gestiontelefonica", "miruta", "midesempeno", "armados", "productosarmado", "tecnicos", "carga", "clientes", "disciplinarios"] },
  { label: "Inventario", keys: ["inventario", "productos"] },
  { label: "Administración", keys: ["categorias", "maestros", "usuarios", "configuracion"] },
];

// Último módulo abierto: al recargar la página se vuelve a él (si el rol aún tiene acceso). Se guarda solo en este navegador.
const VISTA_KEY = "amg_ultima_vista";
// Pantalla de entrada: Carga; quien no la tiene (consulta) entra a Reportes.
const VISTA_INICIAL = "carga";
const leerVista = () => { try { return localStorage.getItem(VISTA_KEY) || VISTA_INICIAL; } catch (e) { return VISTA_INICIAL; } };
// Menú lateral oculto en computador (preferencia de este navegador).
const MENU_KEY = "amg_menu_oculto";
const leerMenuOculto = () => { try { return localStorage.getItem(MENU_KEY) === "1"; } catch (e) { return false; } };
const guardarMenuOculto = (v) => { try { localStorage.setItem(MENU_KEY, v ? "1" : "0"); } catch (e) { /* sin almacenamiento: no se recuerda */ } };
const guardarVista = (v) => { try { localStorage.setItem(VISTA_KEY, v === "tecnico-perfil" ? "tecnicos" : v); } catch (e) { /* sin almacenamiento: no se recuerda */ } };

export default function App() {
  const [db, setDb] = useState(null);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [viewState, setViewRaw] = useState(leerVista);
  const setView = (v) => { setViewRaw(v); guardarVista(v); };
  // Permisos por rol (Maestros → Permisos por rol): lo que se configuró sobre los módulos por defecto de cada rol.
  const [permisos, setPermisos] = useState({ roles: {} });
  useEffect(() => { if (session) loadPermisos().then(setPermisos).catch(() => {}); }, [session && session.id]);
  // Ventas: el técnico la ve solo si tiene en su inventario productos para vender (lo que se le entregó en Inventario y está en venta).
  const [tecnicoVende, setTecnicoVende] = useState(false);
  useEffect(() => {
    if (!session || session.role !== "tecnico") { setTecnicoVende(false); return; }
    // Ve Ventas si tiene inventario para vender o insumos programados por entregar.
    const d = new Date(); d.setDate(d.getDate() - DIAS_ENTREGA);
    Promise.all([inventarioVentas().catch(() => []), cargarEntregas({ tecnicoId: session.technicianId, desde: d.toISOString().slice(0, 10) }).catch(() => [])])
      .then(([i, e]) => setTecnicoVende(i.length > 0 || e.length > 0));
  }, [session && session.id]);
  // Productos de armado (solo lectura): el técnico lo ve únicamente si su ficha de Personal tiene contrato Producción.
  const [tecnicoProduccion, setTecnicoProduccion] = useState(false);
  useEffect(() => { if (session && session.role === "tecnico") tecnicoVeProductos().then(setTecnicoProduccion).catch(() => setTecnicoProduccion(false)); else setTecnicoProduccion(false); }, [session && session.id]);
  // Avisos de la gestión preventiva (cancela / cliente arma / reprograma) para quienes asignan: campana, emergente y franja en Asignación y Carga.
  const avisosPrev = useAvisosPreventiva(session, hoyLocal(), db && db.services);
  // Alertas de las auditorías de cancelación (fue el técnico, no el cliente): van aparte de las de la gestión preventiva.
  const alertasAud = useAlertasAuditoria(session);
  const itemsPermitidos = session ? NAV_ITEMS.filter((n) => tieneAcceso(permisos, session.role, n) && !(n.key === "ventas" && session.role === "tecnico" && !tecnicoVende) && !(n.key === "productosarmado" && session.role === "tecnico" && !tecnicoProduccion)) : [];
  // Los roles externos solo tienen sus módulos, sin importar a qué pantalla intenten ir:
  // cliente → Programación, Armados en almacén e informe; técnico → Armados en almacén e Instalación de TV (los que el administrador les deje).
  const externasBase = session ? EXTERNAS[session.role] : null;
  const externasOk = externasBase ? externasBase.filter((k) => itemsPermitidos.some((n) => n.key === k)) : null;
  const externas = externasBase ? (externasOk.length ? externasOk : [externasBase[0]]) : null;
  // Un módulo recordado al que el rol ya no tiene acceso (o que ya no existe) se reemplaza por el primero que sí puede ver.
  const vistaPermitida = (k) => (k === "tecnico-perfil" ? itemsPermitidos.some((n) => n.key === "tecnicos") : itemsPermitidos.some((n) => n.key === k));
  const vistaDeEntrada = () => [VISTA_INICIAL, "reportes"].find(vistaPermitida) || (itemsPermitidos[0] ? itemsPermitidos[0].key : VISTA_INICIAL);
  const view = externas ? (externas.includes(viewState) ? viewState : externas[0]) : (session && !vistaPermitida(viewState) ? vistaDeEntrada() : viewState);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOculto, setMenuOculto] = useState(leerMenuOculto);
  // En el celular el botón abre el menú encima de la pantalla; en computador lo oculta o lo muestra.
  const alternarMenu = () => {
    if (!window.matchMedia("(min-width: 900px)").matches) { setSidebarOpen(true); return; }
    setSidebarOpen(false);
    setMenuOculto(!menuOculto);
    guardarMenuOculto(!menuOculto);
  };
  // Las categorías del menú arrancan contraídas: aquí queda en false la que la persona abre.
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [selectedTechId, setSelectedTechId] = useState(null);
  const [monPrefill, setMonPrefill] = useState(null); // desde el cronograma: abre el formulario de monitoreo con el técnico y el auditor elegidos
  const [loadError, setLoadError] = useState("");
  const [reintentando, setReintentando] = useState(false);
  const [intentoCarga, setIntentoCarga] = useState(0);
  const dbRef = useRef(null);
  // Refresco automático: lo que otras personas guardan aparece solo, sin recargar la página.
  const persistando = useRef(0);        // guardados en curso
  const persistVer = useRef(0);         // sube con cada guardado propio: un refresco que empezó antes se descarta
  const refrescando = useRef(false);
  const ultimaTecla = useRef(0);
  const ultimoRefresco = useRef(0);
  const [actualizadoEn, setActualizadoEn] = useState(null);

  // Restaurar sesión existente al abrir la app
  useEffect(() => {
    (async () => {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      if (authSession) {
        const profile = await api.getCurrentSessionProfile();
        if (profile && profile.active) setSession(profile);
      }
      setLoading(false);
    })();
  }, []);

  // Cargar todos los datos cuando hay una sesión activa
  useEffect(() => {
    if (!session) { setDb(null); dbRef.current = null; return; }
    let vigente = true; // si se cierra sesión mientras se reintenta, esta carga ya no escribe nada
    (async () => {
      setLoading(true);
      setLoadError("");
      setReintentando(false);
      try {
        const loaded = await api.loadAll({ alReintentar: () => { if (vigente) setReintentando(true); } });
        if (!vigente) return;
        setDb(loaded);
        dbRef.current = loaded;
      } catch (e) {
        if (vigente) setLoadError(e.message || String(e));
      } finally {
        if (vigente) setLoading(false);
      }
    })();
    return () => { vigente = false; };
  }, [session, intentoCarga]);

  // Devuelve true si se guardó y false si no (en ese caso ya avisó y revirtió el cambio en pantalla).
  const persist = useCallback(async (next) => {
    const prev = dbRef.current;
    persistando.current++; persistVer.current++;
    setDb(next);
    dbRef.current = next;
    // Errores pasajeros de sesión o de conexión (por ejemplo "JWT issued at future", que sale cuando el reloj
    // del servidor de autenticación y el de la base de datos difieren unos segundos): se espera, se renueva la
    // sesión y se reintenta. Guardar de nuevo es seguro: el guardado es por diferencias y por id.
    const transitorio = (e) => /JWT issued at future|PGRST303|JWT expired|PGRST301|Failed to fetch|NetworkError/i.test(`${e?.message || ""} ${e?.code || ""}`);
    try {
      for (let intento = 0; ; intento++) {
        try {
          await api.syncDiff(prev, next, session);
          return true;
        } catch (e) {
          if (intento >= 3 || !transitorio(e)) throw e;
          await new Promise((r) => setTimeout(r, 1500 * (intento + 1)));
          try { await supabase.auth.refreshSession(); } catch (_) { /* si no se puede renovar, el siguiente intento lo dirá */ }
        }
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Error guardando en Supabase:", e);
      alert("No se pudo guardar el cambio en la base de datos:\n" + (e.message || e) + (/JWT issued at future/i.test(e?.message || "") ? "\n\nEs un desajuste momentáneo de reloj del servidor. Espera unos segundos y vuelve a intentarlo; si se repite, cierra sesión y entra de nuevo." : "") + (/row-level security/i.test(e?.message || "") ? "\n\nTu rol no tiene permiso para esta acción en la base de datos. Avisa al administrador (no es un error tuyo): hay que ajustar los permisos en Supabase." : ""));
      setDb(prev);
      dbRef.current = prev;
      return false;
    } finally {
      persistando.current--; persistVer.current++;
    }
  }, [session]);

  const reloadAll = useCallback(async () => {
    const loaded = await api.loadAll();
    setDb(loaded);
    dbRef.current = loaded;
  }, []);

  // Vuelve a leer lo que cambia entre varias personas. No interrumpe a quien está editando (ventana abierta o escribiendo) ni pisa un guardado en curso:
  // si la persona guardó algo mientras se leía, esa lectura se descarta y se intenta de nuevo en el siguiente ciclo.
  const refrescar = useCallback(async ({ manual = false } = {}) => {
    if (!session || refrescando.current || persistando.current > 0 || !dbRef.current) return;
    if (!manual) {
      if (document.hidden) return;
      if (modalStack.length > 0) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && Date.now() - ultimaTecla.current < 20000) return;
    }
    refrescando.current = true;
    const ver = persistVer.current;
    try {
      const v = await api.loadVolatile();
      if (persistando.current > 0 || persistVer.current !== ver || !dbRef.current) return;
      const cur = dbRef.current;
      const cambios = {};
      for (const k of ["services", "expenses", "stockMovements", "technicians"]) if (JSON.stringify(cur[k]) !== JSON.stringify(v[k])) cambios[k] = v[k];
      if (Object.keys(cambios).length) { const next = { ...cur, ...cambios }; dbRef.current = next; setDb(next); }
      ultimoRefresco.current = Date.now();
      setActualizadoEn(new Date());
    } catch (e) { /* sin conexión o sesión vencida: se intenta de nuevo en el siguiente ciclo */ }
    finally { refrescando.current = false; }
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    const alTeclear = () => { ultimaTecla.current = Date.now(); };
    const alVolver = () => { if (!document.hidden && Date.now() - ultimoRefresco.current > 10000) refrescar(); };
    const t = setInterval(() => refrescar(), 60000);
    document.addEventListener("keydown", alTeclear, true);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => { clearInterval(t); document.removeEventListener("keydown", alTeclear, true); document.removeEventListener("visibilitychange", alVolver); window.removeEventListener("focus", alVolver); };
  }, [session, refrescar]);

  // Para cerrar un día hay que partir de lo que hay AHORA en la base. A diferencia de refrescar, aquí nunca se sigue con lo que había en pantalla:
  // si no se puede leer, falla y no se cierra (una pantalla atrasada dejaba en el histórico como PENDIENTE lo que otra persona ya había auditado).
  const datosFrescos = useCallback(async () => {
    for (let intento = 0; intento < 10; intento++) {
      if (persistando.current > 0) { await new Promise((r) => setTimeout(r, 1500)); continue; }
      const ver = persistVer.current;
      let v;
      try { v = await api.loadVolatile(); } catch (e) { throw new Error(`No se pudieron leer los datos actualizados (${e.message || e}). No se cerró nada`); }
      if (persistando.current > 0 || persistVer.current !== ver || !dbRef.current) continue; // se guardó algo mientras se leía: se vuelve a leer
      persistVer.current++; // un refresco que empezó antes ya no puede pisar esta lectura
      const next = { ...dbRef.current, ...v };
      dbRef.current = next; setDb(next);
      ultimoRefresco.current = Date.now(); setActualizadoEn(new Date());
      return next;
    }
    throw new Error("No se pudieron leer los datos actualizados. No se cerró nada");
  }, []);

  const addAudit = useCallback((db_, entry) => {
    return {
      ...db_,
      auditLog: [{ id: uid("log"), userId: session?.id, date: todayISO(), time: new Date().toTimeString().slice(0, 5), ...entry }, ...db_.auditLog],
    };
  }, [session]);

  const handleLogout = async () => {
    await api.signOut();
    setSession(null);
    setView(VISTA_INICIAL);
    setCollapsedGroups({});
  };

  if (loading) {
    return (
      <div className="amg-app" style={{ alignItems: "center", justifyContent: "center", width: "100%" }}>
        <GlobalStyles />
        <PantallaCarga reintentando={reintentando} />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="amg-app" style={{ width: "100%" }}>
        <GlobalStyles />
        <LoginScreen onLogin={setSession} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="amg-app" style={{ alignItems: "center", justifyContent: "center", width: "100%", flexDirection: "column", gap: 10 }}>
        <GlobalStyles />
        {api.esFallaPasajera(loadError) ? (
          <div className="amg-error-carga" style={{ maxWidth: 480, textAlign: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>La base de datos está tardando en responder</div>
            <div style={{ fontSize: 13.5, color: "var(--text-dim)" }}>Lo intentamos varias veces y no contestó. Espera un momento y pulsa Reintentar; no tienes que cerrar sesión.</div>
            <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Detalle: {loadError}</div>
          </div>
        ) : (
          <div className="amg-error-carga" style={{ color: "var(--red)", fontSize: 13.5, maxWidth: 480, textAlign: "center" }}>
            No se pudieron cargar los datos desde Supabase: {loadError}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="amg-btn primary" onClick={() => { setLoadError(""); setLoading(true); setIntentoCarga((n) => n + 1); }}>Reintentar</button>
          <button className="amg-btn" onClick={handleLogout}>Cerrar sesión</button>
        </div>
      </div>
    );
  }

  if (!db) {
    return (
      <div className="amg-app" style={{ alignItems: "center", justifyContent: "center", width: "100%" }}>
        <GlobalStyles />
        <PantallaCarga />
      </div>
    );
  }

  const navAllowed = itemsPermitidos;
  const agrupados = new Set(NAV_GROUPS.flatMap((g) => g.keys));
  const navGroups = [
    ...NAV_GROUPS.map((g) => ({ label: g.label, items: g.keys.map((k) => navAllowed.find((n) => n.key === k)).filter(Boolean) })),
    { label: "Otros", items: navAllowed.filter((n) => !agrupados.has(n.key)) },
  ].filter((g) => g.items.length > 0);
  const isNavActive = (n) => view === n.key || (n.key === "tecnicos" && view === "tecnico-perfil");
  const goToTech = (id) => { setSelectedTechId(id); setView("tecnico-perfil"); };

  return (
    <div className="amg-app" style={{ width: "100%" }}>
      <GlobalStyles />

      {sidebarOpen && <div onClick={() => setSidebarOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 39 }} />}

      <div className={`amg-sidebar ${sidebarOpen ? "" : "closed"} ${menuOculto ? "oculto" : ""}`}>
        <div style={{ padding: "18px 16px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <HardHat size={17} color="#FFFFFF" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.1 }}>Gastos Armado</div>
              <div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>Control operativo</div>
            </div>
          </div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "10px 0" }} className="amg-scroll">
          {navGroups.map((g) => {
            const collapsed = collapsedGroups[g.label] !== false;
            // Con el grupo plegado se sigue mostrando la opción activa, para no perder dónde estás.
            const visibles = collapsed ? g.items.filter(isNavActive) : g.items;
            return (
              <div key={g.label}>
                <div onClick={() => setCollapsedGroups((c) => ({ ...c, [g.label]: !collapsed }))}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px 5px", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.7, textTransform: "uppercase", color: "var(--text-faint)", cursor: "pointer", userSelect: "none" }}>
                  <span>{g.label}</span>
                  {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                </div>
                {visibles.map((n) => (
                  <div key={n.key} className={`amg-nav-item ${isNavActive(n) ? "active" : ""}`}
                    onClick={() => { setView(n.key); setSidebarOpen(false); }}>
                    <n.icon size={16} /> {n.label}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <div style={{ padding: 14, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{session.name}</div>
          <div style={{ fontSize: 11, color: "var(--text-faint)", marginBottom: 8, textTransform: "capitalize" }}>{session.role}</div>
          <button className="amg-btn" style={{ width: "100%", justifyContent: "center" }} onClick={handleLogout}>
            <LogOut size={14} /> Cerrar sesión
          </button>
        </div>
      </div>

      <div className={`amg-main ${menuOculto ? "sin-menu" : ""}`}>
        <div className="amg-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" className="amg-menu-btn" title={menuOculto ? "Mostrar el menú" : "Ocultar el menú"} aria-label={menuOculto ? "Mostrar el menú" : "Ocultar el menú"} onClick={alternarMenu}><Menu size={20} /></button>
            <div style={{ fontWeight: 600, fontSize: 14.5 }}>
              {NAV_ITEMS.find((n) => n.key === view)?.label || (view === "tecnico-perfil" ? "Perfil de persona" : "")}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <CampanaAvisos av={avisosPrev} ui={ASIGNACION_UI} onIr={setView} />
            <CampanaAuditoria al={alertasAud} ui={ASIGNACION_UI} onIr={setView} />
            <button className="amg-btn ghost" style={{ padding: "2px 8px", fontSize: 11.5, color: "var(--text-faint)" }} title="Los datos se actualizan solos cada minuto. Pulsa para actualizar ahora." onClick={() => refrescar({ manual: true })}>
              <RotateCcw size={12} /> {actualizadoEn ? `Actualizado ${actualizadoEn.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true })}` : "Actualizar"}
            </button>
            <div style={{ fontSize: 12, color: "var(--text-faint)" }} className="amg-mono">{fmtDate(todayISO())}</div>
          </div>
        </div>

        <EmergenteAviso av={avisosPrev} ui={ASIGNACION_UI} onIr={setView} />
        <EmergenteAuditoria al={alertasAud} ui={ASIGNACION_UI} onIr={setView} />
        <CierreAutomaticoCarga session={session} getDb={() => dbRef.current} getFresh={datosFrescos} persist={persist} addAudit={addAudit} puedeCorrer={() => modalStack.length === 0 && persistando.current === 0} ui={ASIGNACION_UI} />
        <div className={`amg-content ${["carga", "programacion", "asignacion", "preventiva", "historico", "instalaciontv", "ventas", "clientes", "armados", "armadosinforme", "disciplinarios", "monitoreodigital", "monitoreopresencial", "monitoreocronograma", "monitoreosdash", "auditoriacancel", "gestiontelefonica", "historial"].includes(view) ? "wide" : ""}`}>
          {["asignacion", "carga", "preventiva"].includes(view) && <FranjaAvisos av={avisosPrev} ui={ASIGNACION_UI} onIr={setView} />}
          {["asignacion", "carga", "auditoriacancel"].includes(view) && <FranjaAuditoria al={alertasAud} ui={ASIGNACION_UI} onIr={setView} enModulo={view === "auditoriacancel"} />}
          {view === "auditoriacancel" && <AuditoriasCancelacion db={db} session={session} ui={ASIGNACION_UI} onGuardado={alertasAud.recargar} />}
          {view === "gestiontelefonica" && <GestionTelefonica db={db} session={session} persist={persist} addAudit={addAudit} ui={ASIGNACION_UI} onAuditoriaGuardada={alertasAud.recargar} />}
          {view === "registrar" && <RegistrarGasto db={db} persist={persist} addAudit={addAudit} session={session} onGoInventario={() => setView("inventario")} />}
          {view === "pagos" && <PagosModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "proveedores" && <ProveedoresModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "historial" && <Historial db={db} persist={persist} addAudit={addAudit} session={session} onGoTech={goToTech} />}
          {view === "tecnicos" && <Tecnicos db={db} persist={persist} addAudit={addAudit} session={session} onOpenProfile={goToTech} />}
          {view === "inventario" && <Inventario db={db} persist={persist} addAudit={addAudit} session={session} />}
          {view === "tecnico-perfil" && <TecnicoPerfil db={db} techId={selectedTechId} onBack={() => setView("tecnicos")} />}
          {view === "categorias" && <Categorias db={db} persist={persist} session={session} />}
          {view === "productos" && <Productos db={db} persist={persist} addAudit={addAudit} session={session} onGoTech={goToTech} />}
          {view === "usuarios" && <UsuariosView db={db} persist={persist} addAudit={addAudit} reloadAll={reloadAll} session={session} />}
          {view === "maestros" && <Maestros db={db} persist={persist} addAudit={addAudit} session={session} permisos={permisos} setPermisos={setPermisos} />}
          {view === "programacion" && <ProgramacionModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "leads" && <Leads db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "armados" && <ArmadosModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "armadosinforme" && <ArmadosInforme db={db} session={session} ui={ASIGNACION_UI} />}
          {view === "asignacion" && <AsignacionModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "preventiva" && <GestionPreventivaModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "historico" && <HistoricoModule db={db} ui={ASIGNACION_UI} session={session} persist={persist} addAudit={addAudit} />}
          {view === "miruta" && <RutaTecnico db={db} session={session} ui={ASIGNACION_UI} />}
          {view === "midesempeno" && <MiDesempeno db={db} session={session} ui={ASIGNACION_UI} />}
          {view === "instalaciontv" && <InstalacionTVModule db={db} session={session} persist={persist} addAudit={addAudit} ui={ASIGNACION_UI} />}
          {view === "ventas" && <Ventas db={db} session={session} persist={persist} addAudit={addAudit} ui={ASIGNACION_UI} />}
          {view === "hojaruta" && <HojaRuta db={db} session={session} persist={persist} addAudit={addAudit} ui={ASIGNACION_UI} />}
          {view === "catalogocliente" && <CatalogoCliente />}
          {view === "productosarmado" && <ProductosArmadoTecnico />}
          {view === "clientes" && <Clientes db={db} ui={ASIGNACION_UI} />}
          {view === "monitoreodigital" && <MonitoreosModule canal="Digital" db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} prefill={monPrefill} onPrefillUsed={() => setMonPrefill(null)} />}
          {view === "monitoreopresencial" && <MonitoreosModule canal="Presencial" db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} prefill={monPrefill} onPrefillUsed={() => setMonPrefill(null)} />}
          {view === "monitoreocronograma" && <MonitoreosCronograma db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} onRegistrar={(canal, technicianId, auditorPersonId) => { setMonPrefill({ canal, technicianId, auditorPersonId }); setView(canal === "Digital" ? "monitoreodigital" : "monitoreopresencial"); }} />}
          {view === "monitoreosdash" && <MonitoreosDash db={db} ui={ASIGNACION_UI} />}
          {view === "disciplinarios" && <DisciplinariosModule db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
          {view === "carga" && <CargaModule db={db} persist={persist} addAudit={addAudit} session={session} onGoTech={goToTech} datosFrescos={datosFrescos} />}
          {view === "reportes" && <Reportes db={db} session={session} />}
          {view === "configuracion" && <Configuracion db={db} session={session} />}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   LOGIN
============================================================================ */

function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [verClave, setVerClave] = useState(false); // muestra u oculta la contraseña mientras se escribe

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.signIn(email.trim(), password);
      const profile = await api.getCurrentSessionProfile();
      if (!profile) {
        setError("Tu cuenta no tiene un perfil asociado. Contacta a un administrador.");
        await api.signOut();
      } else if (!profile.active) {
        setError("Tu usuario está inactivo. Contacta a un administrador.");
        await api.signOut();
      } else {
        onLogin(profile);
      }
    } catch (err) {
      setError(err.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : (err.message || "No se pudo iniciar sesión."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ width: "100%", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 26 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <HardHat size={22} color="#FFFFFF" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>Plataforma Operativa</div>
            <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>Biver · Control de la operación</div>
          </div>
        </div>
        <form className="amg-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }} onSubmit={submit}>
          {error && <div className="amg-alert danger"><AlertTriangle size={14} style={{ marginTop: 1 }} /> {error}</div>}
          <div>
            <label className="amg-label">Correo electrónico</label>
            <input type="email" required className="amg-input" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          <div>
            <label className="amg-label">Contraseña</label>
            <div style={{ position: "relative" }}>
              <input type={verClave ? "text" : "password"} required className="amg-input" style={{ paddingRight: 38 }} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" className="amg-btn ghost" aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"} title={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                onClick={() => setVerClave((v) => !v)} style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", padding: 6, border: "none", background: "transparent" }}>
                {verClave ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <button className="amg-btn primary" style={{ justifyContent: "center", marginTop: 4 }} disabled={busy} type="submit">
            {busy ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>
        <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 14, textAlign: "center" }}>
          ¿No tienes cuenta? Pide a un administrador que te cree un usuario desde el módulo Usuarios.
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   HELPERS DE DATOS COMPARTIDOS ENTRE VISTAS
============================================================================ */

function useLookups(db) {
  return useMemo(() => {
    const techById = Object.fromEntries(db.technicians.map((t) => [t.id, t]));
    const catById = Object.fromEntries(db.categories.map((c) => [c.id, c]));
    const subById = Object.fromEntries(db.subcategories.map((s) => [s.id, s]));
    const prodById = Object.fromEntries(db.products.map((p) => [p.id, p]));
    const userById = Object.fromEntries(db.users.map((u) => [u.id, u]));
    const supById = Object.fromEntries((db.suppliers || []).map((s) => [s.id, s]));
    return { techById, catById, subById, prodById, userById, supById };
  }, [db]);
}

function conceptOf(exp, L) {
  if (exp.productId && L.prodById[exp.productId]) return L.prodById[exp.productId].name;
  return exp.conceptManual || "-";
}

function applyDimFilters(expenses, f, technicians) {
  return expenses.filter((e) => {
    if (f.technicianId && e.technicianId !== f.technicianId) return false;
    if (f.supplierId && e.supplierId !== f.supplierId) return false;
    if (f.categoryId && e.categoryId !== f.categoryId) return false;
    if (f.subcategoryId && e.subcategoryId !== f.subcategoryId) return false;
    if (f.techStatus || f.department) {
      const t = technicians.find((tt) => tt.id === e.technicianId);
      if (!t) return false;
      if (f.techStatus && t.status !== f.techStatus) return false;
      if (f.department && t.department !== f.department) return false;
    }
    return true;
  });
}

// Fecha local (AAAA-MM-DD) de un instante guardado en UTC (por ejemplo, cuándo se envió al banco).
const fechaLocalDe = (iso) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// f.dateBy === "banco": las fechas (desde, hasta, año y mes) se aplican a la fecha en que el gasto se envió al banco (los que no se han enviado no salen cuando hay fechas); si no, a la fecha del gasto.
function applyAllFilters(expenses, f, technicians) {
  const porBanco = f.dateBy === "banco";
  const hayFecha = !!(f.dateFrom || f.dateTo || f.year || f.month);
  return applyDimFilters(expenses, f, technicians).filter((e) => {
    const fecha = porBanco ? fechaLocalDe(e.bankSentAt) : e.date;
    if (hayFecha && !fecha) return false;
    if (f.dateFrom && fecha < f.dateFrom) return false;
    if (f.dateTo && fecha > f.dateTo) return false;
    if (f.year && yearOf(fecha) !== f.year) return false;
    if (f.month && fecha.slice(5, 7) !== f.month) return false;
    return true;
  });
}

const EMPTY_FILTERS = { dateFrom: "", dateTo: "", year: "", month: "", technicianId: "", supplierId: "", categoryId: "", subcategoryId: "", techStatus: "", department: "" };

function FiltersBar({ filters, setFilters, db, showTechStatus = true, porBanco = false, emptyFilters = null, recientes = null }) {
  const techOpts = db.technicians.map((t) => ({ value: t.id, label: t.name, sublabel: `${t.code} · ${t.status}` }));
  const catOpts = db.categories.map((c) => ({ value: c.id, label: c.name }));
  const subOpts = db.subcategories.filter((s) => !filters.categoryId || s.categoryId === filters.categoryId).map((s) => ({ value: s.id, label: s.name }));
  const deptoOpts = Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort();
  return (
    <div className="amg-card" style={{ padding: 14, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, color: "var(--text-dim)", fontSize: 12, fontWeight: 600 }}>
        <Filter size={13} /> Filtros
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px,1fr))", gap: 10 }}>
        {porBanco && (
          <div><label className="amg-label">Filtrar fechas por</label>
            <select className="amg-select" value={filters.dateBy || "gasto"} title="Las fechas (desde, hasta, año y mes) se aplican a la fecha en que el gasto se envió al banco o a la fecha del gasto. Con la del banco, los gastos que aún no se han enviado no salen cuando hay fechas elegidas." onChange={(e) => setFilters({ ...filters, dateBy: e.target.value })}>
              <option value="banco">Enviado al banco</option><option value="gasto">Fecha del gasto</option>
            </select></div>
        )}
        <div><label className="amg-label">Fecha desde</label><input type="date" className="amg-input" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} /></div>
        <div><label className="amg-label">Fecha hasta</label><input type="date" className="amg-input" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} /></div>
        <div><label className="amg-label">Año</label>
          <select className="amg-select" value={filters.year} onChange={(e) => setFilters({ ...filters, year: e.target.value })}>
            <option value="">Todos</option>
            {[0, 1, 2].map((i) => { const y = new Date().getFullYear() - i; return <option key={y} value={String(y)}>{y}</option>; })}
          </select>
        </div>
        <div><label className="amg-label">Mes</label>
          <select className="amg-select" value={filters.month} onChange={(e) => setFilters({ ...filters, month: e.target.value })}>
            <option value="">Todos</option>
            {MESES_LARGO.map((m, i) => <option key={m} value={pad2(i + 1)}>{m}</option>)}
          </select>
        </div>
        <div><label className="amg-label">Técnico</label><SearchSelect options={[{ value: "", label: "Todos" }, ...techOpts]} value={filters.technicianId} onChange={(v) => setFilters({ ...filters, technicianId: v })} placeholder="Todos" /></div>
        {(db.suppliers || []).length > 0 && <div><label className="amg-label">Proveedor</label><SearchSelect options={[{ value: "", label: "Todos" }, ...(db.suppliers || []).map((s) => ({ value: s.id, label: s.name, sublabel: s.idNumber || "" }))]} value={filters.supplierId || ""} onChange={(v) => setFilters({ ...filters, supplierId: v })} placeholder="Todos" /></div>}
        <div><label className="amg-label">Departamento</label>
          <select className="amg-select" value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value })}>
            <option value="">Todos</option>{deptoOpts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div><label className="amg-label">Categoría</label><SearchSelect options={[{ value: "", label: "Todas" }, ...catOpts]} value={filters.categoryId} onChange={(v) => setFilters({ ...filters, categoryId: v, subcategoryId: "" })} placeholder="Todas" /></div>
        <div><label className="amg-label">Subcategoría</label><SearchSelect options={[{ value: "", label: "Todas" }, ...subOpts]} value={filters.subcategoryId} onChange={(v) => setFilters({ ...filters, subcategoryId: v })} placeholder="Todas" /></div>
        {showTechStatus && (
          <div><label className="amg-label">Estado técnico</label>
            <select className="amg-select" value={filters.techStatus} onChange={(e) => setFilters({ ...filters, techStatus: e.target.value })}>
              <option value="">Todos</option><option value="Activo">Activo</option><option value="Inactivo">Inactivo</option><option value="Retirado">Retirado</option>
            </select>
          </div>
        )}
      </div>
      <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="amg-btn ghost" onClick={() => setFilters(emptyFilters || EMPTY_FILTERS)}>Limpiar filtros</button>
        {recientes && <button className="amg-btn ghost" title="Vuelve a los últimos 3 días (hoy y los 2 anteriores), que es lo que se ve al abrir" onClick={() => setFilters(recientes())}>Últimos 3 días</button>}
      </div>
    </div>
  );
}

/* ============================================================================
   DASHBOARD
============================================================================ */

function ChartPanel({ title, children }) {
  return (
    <div className="amg-card" style={{ padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );
}

/* ============================================================================
   REGISTRAR GASTO
============================================================================ */

// Fecha propuesta para un gasto nuevo: si el pago de HOY ya se envió al banco (Pagos → Plantilla de pago → «marcar como enviados»), un gasto con fecha de hoy se quedaría sin pagar,
// así que se propone mañana. La usan Registrar gasto y las compras (insumos y herramientas), que también crean gastos. ultimoEnvioHoy = cuándo se envió (vacío si no se ha enviado).
function useFechaPago(db) {
  const hoy = todayISO();
  const ultimoEnvioHoy = useMemo(() => (db.expenses || []).filter((e) => e.status === "Activo" && e.date === hoy && e.bankSentAt).map((e) => e.bankSentAt).sort().pop() || "", [db.expenses, hoy]);
  return { hoy, ultimoEnvioHoy, fechaSugerida: ultimoEnvioHoy ? sumarDiasISO(hoy, 1) : hoy };
}
const textoEnvioBanco = (ultimoEnvioHoy) => fmtDateTime(ultimoEnvioHoy).replace(/^[^,]*,\s*/, "");

const PRESUPUESTOS = ["Operaciones", "Comercial"];

function RegistrarGasto({ db, persist, addAudit, session, onGoInventario }) {
  const L = useLookups(db);
  const { hoy, ultimoEnvioHoy, fechaSugerida } = useFechaPago(db);
  const blank = { date: fechaSugerida, payee: "personal", technicianId: "", supplierId: "", categoryId: "", subcategoryId: "", productId: "", conceptManual: "", manualMode: false, quantity: 1, unitValue: "", observation: "", attachment: "", budget: "" };
  const [form, setForm] = useState(blank);
  const [fechaTocada, setFechaTocada] = useState(false); // si la persona cambia la fecha a mano, ya no se toca
  useEffect(() => { if (!fechaTocada) setForm((f) => (f.date === fechaSugerida ? f : { ...f, date: fechaSugerida })); }, [fechaSugerida, fechaTocada]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [includeRetired, setIncludeRetired] = useState(false);
  const [saved, setSaved] = useState(false);

  const techOptions = db.technicians.filter((t) => includeRetired || t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: `${t.code} · ${t.status}` }));
  const supplierOptions = (db.suppliers || []).filter((s) => s.status === "Activo").map((s) => ({ value: s.id, label: s.name, sublabel: s.idNumber || "Proveedor" }));
  const catOptions = db.categories.filter((c) => c.active).map((c) => ({ value: c.id, label: c.name }));
  const subOptions = db.subcategories.filter((s) => s.active && s.categoryId === form.categoryId).map((s) => ({ value: s.id, label: `${s.name}${s.trackStock ? " · controla inventario" : ""} (${nombreTipoSub(s.tipo)})` }));
  const prodOptions = db.products.filter((p) => p.active && p.subcategoryId === form.subcategoryId).map((p) => ({ value: p.id, label: `${p.name}${p.trackStock ? " · controla inventario" : ""}` }));

  const total =(parseFloat(form.quantity) || 0) * (parseFloat(form.unitValue) || 0);
  const aProveedor = form.payee === "proveedor"; // se paga a un proveedor (módulo Proveedores) y no a una persona de Personal
  const selectedTech = aProveedor ? null : db.technicians.find((t) => t.id === form.technicianId);
  const selectedSupplier = aProveedor ? (db.suppliers || []).find((s) => s.id === form.supplierId) : null;
  const selectedSub = db.subcategories.find((s) => s.id === form.subcategoryId);
  const selectedProd = db.products.find((p) => p.id === form.productId);
  const bloqueadoPorInventario = !!selectedSub?.trackStock || !!selectedProd?.trackStock;
  const nombreBloqueado = selectedProd?.trackStock ? selectedProd.name : selectedSub?.name;

  const yaRecibioActivo = useMemo(() => {
    if (aProveedor || !selectedSub || selectedSub.tipo !== "activo" || !form.technicianId) return false;
    return db.expenses.some((e) => e.status === "Activo" && e.technicianId === form.technicianId && e.subcategoryId === selectedSub.id);
  }, [selectedSub, form.technicianId, db.expenses, aProveedor]);

  const canSave = !bloqueadoPorInventario && form.budget && (aProveedor ? form.supplierId : form.technicianId) && form.categoryId && form.subcategoryId && (form.productId || form.conceptManual.trim()) && form.quantity && form.unitValue && (!selectedTech || selectedTech.status === "Activo" || includeRetired);

  const reset = (keepDims) => {
    setForm(keepDims ? { ...blank, payee: form.payee, technicianId: form.technicianId, supplierId: form.supplierId, categoryId: form.categoryId, subcategoryId: form.subcategoryId, date: form.date } : blank);
    setSaved(false);
  };

  const doSave = (again) => {
    const exp = {
      id: uid("e"), date: form.date, technicianId: aProveedor ? null : form.technicianId, supplierId: aProveedor ? form.supplierId : null, categoryId: form.categoryId,
      subcategoryId: form.subcategoryId, productId: form.productId || null,
      conceptManual: form.productId ? "" : form.conceptManual.trim(),
      quantity: parseFloat(form.quantity), unitValue: parseFloat(form.unitValue), totalValue: total,
      observation: form.observation, responsibleUserId: session.id, status: "Activo",
      annulReason: "", annulUserId: "", annulDate: "", createdAt: new Date().toISOString(),
      attachmentName: form.attachment || "", budget: form.budget,
    };
    let next = { ...db, expenses: [exp, ...db.expenses] };
    next = addAudit(next, { userId: session.id, action: "Registro de gasto", record: exp.id, oldValue: "-", newValue: fmtCOP(exp.totalValue) });
    persist(next);
    setShowConfirm(false);
    reset(again);
    setSaved(true);
  };

  return (
    <div style={{ maxWidth: 640 }}>
      {saved && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> Gasto registrado correctamente.</div>}

      {selectedTech && selectedTech.status !== "Activo" && (
        <div className="amg-alert danger"><ShieldAlert size={15} style={{ marginTop: 1 }} /> El técnico está {selectedTech.status.toLowerCase()}. Solo un administrador puede autorizar este registro.
          {session.role === "admin" && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", fontSize: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={includeRetired} onChange={(e) => setIncludeRetired(e.target.checked)} /> Autorizar
            </label>
          )}
        </div>
      )}
      {yaRecibioActivo && (
        <div className="amg-alert warn"><AlertTriangle size={15} style={{ marginTop: 1 }} /> Este técnico ya ha recibido "{selectedSub.name}" anteriormente.</div>
      )}
      {bloqueadoPorInventario && (
        <div className="amg-alert warn">
          <Boxes size={15} style={{ marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            "{nombreBloqueado}" controla inventario: la compra y la entrega a un técnico se registran por separado en el módulo Inventario, no aquí.
          </div>
          <button className="amg-btn" style={{ flexShrink: 0 }} onClick={onGoInventario}>Ir a Inventario</button>
        </div>
      )}

      <div className="amg-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={form.date} onChange={(e) => { setFechaTocada(true); setForm({ ...form, date: e.target.value }); }} />
            {ultimoEnvioHoy && form.date === fechaSugerida && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: 4 }}>El pago de hoy ya se envió al banco ({fmtDateTime(ultimoEnvioHoy).replace(/^[^,]*,\s*/, "")}): la fecha propuesta es mañana para que este gasto entre en el siguiente pago. Puedes cambiarla.</div>}
            {ultimoEnvioHoy && form.date === hoy && <div style={{ fontSize: 11.5, color: "var(--red)", marginTop: 4 }}>El pago de hoy ya se envió al banco: un gasto con fecha de hoy queda sin pagar hasta que se vuelva a enviar.</div>}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
              <label className="amg-label" style={{ margin: 0 }}>Pagar a</label>
              <div style={{ display: "flex", gap: 4, marginLeft: "auto" }}>
                <button type="button" className={`amg-btn ${!aProveedor ? "primary" : ""}`} style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setForm({ ...form, payee: "personal" })}>Personal</button>
                <button type="button" className={`amg-btn ${aProveedor ? "primary" : ""}`} style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setForm({ ...form, payee: "proveedor" })}>Proveedor</button>
              </div>
            </div>
            {aProveedor
              ? <SearchSelect options={supplierOptions} value={form.supplierId} onChange={(v) => setForm({ ...form, supplierId: v })} placeholder={supplierOptions.length ? "Buscar proveedor..." : "No hay proveedores activos (módulo Proveedores)"} />
              : <SearchSelect options={techOptions} value={form.technicianId} onChange={(v) => setForm({ ...form, technicianId: v })} placeholder="Buscar persona de Personal..." />}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
          <div><label className="amg-label">Presupuesto</label>
            <select className="amg-select amg-presupuesto" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })}>
              <option value="">Seleccionar</option>{PRESUPUESTOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div><label className="amg-label">Categoría</label><SearchSelect options={catOptions} value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v, subcategoryId: "", productId: "" })} placeholder="Seleccionar categoría" /></div>
          <div><label className="amg-label">Subcategoría</label><SearchSelect options={subOptions} value={form.subcategoryId} onChange={(v) => setForm({ ...form, subcategoryId: v, productId: "" })} placeholder="Seleccionar subcategoría" disabled={!form.categoryId} /></div>
        </div>
        <div>
          <label className="amg-label">Insumo / concepto</label>
          {!form.manualMode ? (
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ flex: 1 }}><SearchSelect options={prodOptions} value={form.productId} onChange={(v) => setForm({ ...form, productId: v })} placeholder="Seleccionar insumo" disabled={!form.subcategoryId} /></div>
              <button type="button" className="amg-btn" onClick={() => setForm({ ...form, manualMode: true, productId: "" })}>Concepto manual</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <input className="amg-input" placeholder="Escribir concepto manual" value={form.conceptManual} onChange={(e) => setForm({ ...form, conceptManual: e.target.value })} />
              <button type="button" className="amg-btn" onClick={() => setForm({ ...form, manualMode: false, conceptManual: "" })}>Usar lista</button>
            </div>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
          <div><label className="amg-label">Cantidad</label><input type="number" min="0" className="amg-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
          <div><label className="amg-label">Valor unitario (COP)</label><input type="number" min="0" className="amg-input" value={form.unitValue} onChange={(e) => setForm({ ...form, unitValue: e.target.value })} /></div>
          <div><label className="amg-label">Valor total</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--accent)", fontWeight: 600 }}>{fmtCOP(total)}</div></div>
        </div>
        <div><label className="amg-label">Observación (opcional)</label><textarea className="amg-textarea" rows={2} value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} /></div>
        <div>
          <label className="amg-label">Soporte (foto, factura, recibo o PDF)</label>
          <label className="amg-btn" style={{ cursor: "pointer", width: "fit-content" }}>
            <Paperclip size={14} /> {form.attachment || "Adjuntar archivo"}
            <input type="file" style={{ display: "none" }} onChange={(e) => setForm({ ...form, attachment: e.target.files[0]?.name || "" })} />
          </label>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Responsable del registro: <b style={{ color: "var(--text-dim)" }}>{session.name}</b></div>

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
          <button className="amg-btn" onClick={() => reset(false)}>Cancelar</button>
          <button className="amg-btn primary" disabled={!canSave} onClick={() => setShowConfirm(true)}>Guardar gasto</button>
        </div>
      </div>

      {showConfirm && (
        <ConfirmModal title="Confirmar registro de gasto" confirmLabel="Guardar" onConfirm={() => doSave(false)} onClose={() => setShowConfirm(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
            <Row k="Fecha" v={fmtDate(form.date)} />
            <Row k={aProveedor ? "Proveedor" : "Personal"} v={aProveedor ? selectedSupplier?.name : selectedTech?.name} />
            <Row k="Presupuesto" v={form.budget} />
            <Row k="Categoría" v={L.catById[form.categoryId]?.name} />
            <Row k="Subcategoría" v={L.subById[form.subcategoryId]?.name} />
            <Row k="Concepto" v={selectedProd?.name || form.conceptManual} />
            <Row k="Cantidad × valor" v={`${form.quantity} × ${fmtCOP(form.unitValue)}`} />
            <Row k="Total" v={<b style={{ color: "var(--accent)" }}>{fmtCOP(total)}</b>} />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button className="amg-btn" style={{ flex: 1, justifyContent: "center" }} onClick={() => doSave(true)}>Guardar y registrar otro</button>
          </div>
        </ConfirmModal>
      )}
    </div>
  );
}

function Row({ k, v }) {
  return <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "var(--text-faint)" }}>{k}</span><span>{v}</span></div>;
}

/* ============================================================================
   HISTORIAL
============================================================================ */

// Edición de un gasto (solo administrador, desde el Historial). Cada cambio queda en auditoría con el valor anterior y el nuevo.
function EditarGastoModal({ db, expense: e0, session, persist, addAudit, onClose, onSaved }) {
  const L = useLookups(db);
  const tienePagador = !!(e0.technicianId || e0.supplierId); // los gastos del banco no tienen persona ni proveedor
  const [f, setF] = useState({ date: e0.date, payee: e0.supplierId ? "proveedor" : "personal", technicianId: e0.technicianId || "", supplierId: e0.supplierId || "", categoryId: e0.categoryId, subcategoryId: e0.subcategoryId,
    productId: e0.productId || "", conceptManual: e0.conceptManual || "", manualMode: !e0.productId, quantity: e0.quantity, unitValue: e0.unitValue, observation: e0.observation || "", budget: e0.budget || "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const aProveedor = f.payee === "proveedor";
  const techOptions = db.technicians.filter((t) => t.status === "Activo" || t.id === e0.technicianId).map((t) => ({ value: t.id, label: t.name, sublabel: t.code + " · " + t.status }));
  const supplierOptions = (db.suppliers || []).filter((s) => s.status === "Activo" || s.id === e0.supplierId).map((s) => ({ value: s.id, label: s.name, sublabel: s.idNumber || "Proveedor" }));
  const catOptions = db.categories.filter((c) => c.active || c.id === e0.categoryId).map((c) => ({ value: c.id, label: c.name }));
  const subOptions = db.subcategories.filter((s) => (s.active || s.id === e0.subcategoryId) && s.categoryId === f.categoryId).map((s) => ({ value: s.id, label: s.name + (s.trackStock ? " · controla inventario" : "") + " (" + nombreTipoSub(s.tipo) + ")" }));
  const prodOptions = db.products.filter((p) => (p.active || p.id === e0.productId) && p.subcategoryId === f.subcategoryId).map((p) => ({ value: p.id, label: p.name + (p.trackStock ? " · controla inventario" : "") }));
  const selSub = db.subcategories.find((s) => s.id === f.subcategoryId), selProd = db.products.find((p) => p.id === f.productId);
  const bloqueado = (!!selSub?.trackStock && f.subcategoryId !== e0.subcategoryId) || (!!selProd?.trackStock && f.productId !== e0.productId);
  const total = (parseFloat(f.quantity) || 0) * (parseFloat(f.unitValue) || 0);
  const canSave = !busy && !bloqueado && f.date && f.categoryId && f.subcategoryId && (f.productId || f.conceptManual.trim()) && parseFloat(f.quantity) > 0 && f.unitValue !== "" && parseFloat(f.unitValue) >= 0
    && (!tienePagador || (aProveedor ? f.supplierId : f.technicianId));

  const guardar = async () => {
    setError("");
    const nombrePagador = (x) => (x.supplierId ? (L.supById[x.supplierId]?.name || "Proveedor") : x.technicianId ? (L.techById[x.technicianId]?.name || "-") : "-");
    const nuevo = { ...e0, date: f.date, technicianId: tienePagador ? (aProveedor ? null : f.technicianId) : null, supplierId: tienePagador ? (aProveedor ? f.supplierId : null) : null,
      categoryId: f.categoryId, subcategoryId: f.subcategoryId, productId: f.productId || null, conceptManual: f.productId ? "" : f.conceptManual.trim(),
      quantity: parseFloat(f.quantity), unitValue: parseFloat(f.unitValue), totalValue: total, observation: f.observation, budget: f.budget };
    const cambios = [];
    const dif = (campo, a, b) => { if (String(a ?? "") !== String(b ?? "")) cambios.push(campo + ": " + (a === "" || a === null || a === undefined ? "-" : a) + " → " + (b === "" || b === null || b === undefined ? "-" : b)); };
    dif("fecha", e0.date, nuevo.date); dif("pagado a", nombrePagador(e0), nombrePagador(nuevo));
    dif("categoría", L.catById[e0.categoryId]?.name, L.catById[nuevo.categoryId]?.name); dif("subcategoría", L.subById[e0.subcategoryId]?.name, L.subById[nuevo.subcategoryId]?.name);
    dif("concepto", conceptOf(e0, L), conceptOf(nuevo, L)); dif("cantidad", e0.quantity, nuevo.quantity); dif("valor unitario", fmtCOP(e0.unitValue), fmtCOP(nuevo.unitValue)); dif("observación", e0.observation || "", nuevo.observation || ""); dif("presupuesto", e0.budget || "", nuevo.budget);
    if (!cambios.length) { onClose(); return; }
    setBusy(true);
    const next = addAudit({ ...db, expenses: db.expenses.map((e) => (e.id === e0.id ? nuevo : e)) }, { userId: session.id, action: "Edición de gasto", record: e0.id, oldValue: fmtCOP(e0.totalValue), newValue: (fmtCOP(nuevo.totalValue) + " — " + cambios.join(" · ")).slice(0, 900) });
    const ok = await persist(next);
    setBusy(false);
    if (ok === false) { setError("No se pudo guardar el cambio. Revisa tu conexión e inténtalo de nuevo."); return; }
    onSaved("Gasto actualizado (" + cambios.length + " cambio" + (cambios.length === 1 ? "" : "s") + "). Quedó registrado en auditoría.");
  };

  return (
    <Modal title="Editar gasto" onClose={busy ? () => {} : onClose} width={640}
      footer={<><button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!canSave} onClick={guardar}>{busy ? "Guardando..." : "Guardar cambios"}</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {e0.bankSentAt && <div className="amg-alert warn"><AlertTriangle size={14} /> Este gasto ya se marcó como enviado al banco: cambiarlo aquí no corrige un pago que ya se hizo.</div>}
        {e0.bankMovementId && <div className="amg-alert warn"><AlertTriangle size={14} /> Viene de un movimiento del banco: si cambias el valor, ya no coincidirá con el extracto.</div>}
        {bloqueado && <div className="amg-alert warn"><Boxes size={14} /> Esa subcategoría o insumo controla inventario: la compra y la entrega se registran en Inventario.</div>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={f.date} onChange={(e) => set({ date: e.target.value })} /></div>
          <div>
            {tienePagador ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <label className="amg-label" style={{ margin: 0 }}>Pagado a</label>
                  <div style={{ display: "flex", gap: 4, marginLeft: "auto" }}>
                    <button type="button" className={"amg-btn " + (!aProveedor ? "primary" : "")} style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => set({ payee: "personal" })}>Personal</button>
                    <button type="button" className={"amg-btn " + (aProveedor ? "primary" : "")} style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => set({ payee: "proveedor" })}>Proveedor</button>
                  </div>
                </div>
                {aProveedor ? <SearchSelect options={supplierOptions} value={f.supplierId} onChange={(v) => set({ supplierId: v })} placeholder="Buscar proveedor..." />
                  : <SearchSelect options={techOptions} value={f.technicianId} onChange={(v) => set({ technicianId: v })} placeholder="Buscar persona de Personal..." />}
              </>
            ) : (<><label className="amg-label">Pagado a</label><div className="amg-input" style={{ background: "var(--panel)", color: "var(--text-dim)" }}>{e0.bankMovementId ? "Banco (costo financiero)" : "Sin persona ni proveedor"}</div></>)}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div><label className="amg-label">Presupuesto</label>
            <select className="amg-select amg-presupuesto" value={f.budget} onChange={(e) => set({ budget: e.target.value })}>
              <option value="">{e0.budget ? "Seleccionar" : "Sin presupuesto"}</option>{PRESUPUESTOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div><label className="amg-label">Categoría</label><SearchSelect options={catOptions} value={f.categoryId} onChange={(v) => set({ categoryId: v, subcategoryId: "", productId: "" })} placeholder="Seleccionar categoría" /></div>
          <div><label className="amg-label">Subcategoría</label><SearchSelect options={subOptions} value={f.subcategoryId} onChange={(v) => set({ subcategoryId: v, productId: "" })} placeholder="Seleccionar subcategoría" disabled={!f.categoryId} /></div>
        </div>
        <div>
          <label className="amg-label">Insumo / concepto</label>
          {!f.manualMode ? (
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ flex: 1 }}><SearchSelect options={prodOptions} value={f.productId} onChange={(v) => set({ productId: v })} placeholder="Seleccionar insumo" disabled={!f.subcategoryId} /></div>
              <button type="button" className="amg-btn" onClick={() => set({ manualMode: true, productId: "" })}>Concepto manual</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <input className="amg-input" placeholder="Escribir concepto manual" value={f.conceptManual} onChange={(e) => set({ conceptManual: e.target.value })} />
              <button type="button" className="amg-btn" onClick={() => set({ manualMode: false, conceptManual: "" })}>Usar lista</button>
            </div>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div><label className="amg-label">Cantidad</label><input type="number" min="0" className="amg-input" value={f.quantity} onChange={(e) => set({ quantity: e.target.value })} /></div>
          <div><label className="amg-label">Valor unitario (COP)</label><input type="number" min="0" step="any" className="amg-input" value={f.unitValue} onChange={(e) => set({ unitValue: e.target.value })} /></div>
          <div><label className="amg-label">Valor total</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--accent)", fontWeight: 600 }}>{fmtCOP(total)}</div></div>
        </div>
        <div><label className="amg-label">Observación</label><textarea className="amg-textarea" rows={2} value={f.observation} onChange={(e) => set({ observation: e.target.value })} /></div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Registrado por {L.userById[e0.responsibleUserId]?.name || "-"}. Solo el administrador edita gastos; el valor anterior y el nuevo quedan en auditoría.</div>
        {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      </div>
    </Modal>
  );
}

// En el Historial de gastos las fechas se aplican, por defecto, a la fecha en que se envió al banco. Limpiar filtros quita todas las fechas (se ve todo el historial).
const FILTROS_HISTORIAL = { ...EMPTY_FILTERS, dateBy: "banco" };
// Al abrir, solo los últimos 3 días (hoy y los 2 anteriores). Se calcula al abrir la pantalla, no al cargar la aplicación, para que "hoy" sea el de ese momento.
function filtrosHistorialRecientes() {
  const hoy = todayISO();
  const d = new Date(`${hoy}T12:00:00`); d.setDate(d.getDate() - 2);
  const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { ...FILTROS_HISTORIAL, dateFrom: desde, dateTo: hoy };
}

// Fecha y hora que, si no caben en una línea, se parten entre las dos (nunca en mitad de la hora).
const fechaYHora = (iso) => fmtDateTime(iso).split(", ").map((t, i, l) => <Fragment key={i}>{i ? " " : ""}<span style={{ whiteSpace: "nowrap" }}>{t}{i < l.length - 1 ? "," : ""}</span></Fragment>);
function Historial({ db, persist, addAudit, session, onGoTech }) {
  const L = useLookups(db);
  const [filters, setFilters] = useState(filtrosHistorialRecientes);
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState("");
  const [usuario, setUsuario] = useState("");
  const [sort, setSort] = useState({ field: "date", dir: "desc" });
  const [annulTarget, setAnnulTarget] = useState(null);
  const [annulReason, setAnnulReason] = useState("");
  const [reactTarget, setReactTarget] = useState(null); // gasto anulado que el administrador va a reactivar
  const [importOpen, setImportOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [editTarget, setEditTarget] = useState(null); // gasto que el administrador está editando
  const [editMsg, setEditMsg] = useState("");
  const [pdfError, setPdfError] = useState("");
  const canImport = session.role === "admin" || session.role === "operador";

  // Para cada gasto de compra de stock: a qué técnicos se ha entregado ese insumo.
  const entregadoA = useMemo(() => {
    const keyOf = movementItemKeyFn(db);
    const porInsumo = {};
    (db.stockMovements || []).forEach((m) => {
      if (m.status === "Anulado" || m.type !== "Entrega" || !m.technicianId) return;
      const k = keyOf(m);
      porInsumo[k] = porInsumo[k] || {};
      porInsumo[k][m.technicianId] = (porInsumo[k][m.technicianId] || 0) + m.quantity;
    });
    const out = {};
    (db.stockMovements || []).forEach((m) => {
      if (m.type !== "Compra" || !m.relatedExpenseId) return;
      out[m.relatedExpenseId] = Object.entries(porInsumo[keyOf(m)] || {})
        .map(([id, qty]) => ({ name: L.techById[id]?.name || "-", qty })).sort((a, b) => b.qty - a.qty);
    });
    return out;
  }, [db.stockMovements, db.products, L]);
  // Compras de insumos repartidas por departamento, y la compra que se está distribuyendo.
  const reparto = useMemo(() => repartoPorGasto(db), [db.stockMovements, db.expenses]);
  const [distribuir, setDistribuir] = useState(null);

  // Con las fechas por «Enviado al banco», los gastos que aún no se envían no salen: se avisa cuántos hay en ese rango (por su fecha de gasto) para que no parezca que faltan.
  const sinEnviarOcultos = useMemo(() => {
    if (filters.dateBy !== "banco" || !(filters.dateFrom || filters.dateTo || filters.year || filters.month)) return 0;
    return applyAllFilters(db.expenses, { ...filters, dateBy: "gasto" }, db.technicians).filter((e) => !e.bankSentAt && e.status === "Activo").length;
  }, [db.expenses, db.technicians, filters]);
  const rows = useMemo(() => {
    let r = applyAllFilters(db.expenses, filters, db.technicians);
    if (estado) r = r.filter((e) => e.status === estado);
    // El usuario se cruza por NOMBRE con el responsable del registro Y con la persona o proveedor a quien se pagó ("Pagado a"): VICTOR_BANQUEZ de Personal es el usuario Victor Banquez.
    // Sin tildes ni mayúsculas, y el guion bajo cuenta como espacio.
    const clave = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[_\s]+/g, " ").trim().toLowerCase();
    if (usuario) {
      const u = clave(usuario);
      r = r.filter((e) => {
        const resp = clave(L.userById[e.responsibleUserId]?.name), pago = clave(e.technicianId ? L.techById[e.technicianId]?.name : e.supplierId ? L.supById[e.supplierId]?.name : "");
        return usuario === "__sin" ? !resp : resp === u || pago === u;
      });
    }
    if (q.trim()) {
      const qq = q.toLowerCase();
      r = r.filter((e) => (L.techById[e.technicianId]?.name || "").toLowerCase().includes(qq) || (L.supById[e.supplierId]?.name || "").toLowerCase().includes(qq) || conceptOf(e, L).toLowerCase().includes(qq) || (e.observation || "").toLowerCase().includes(qq));
    }
    r = [...r].sort((a, b) => {
      let av, bv;
      if (sort.field === "tecnico") { av = L.techById[a.technicianId]?.name || L.supById[a.supplierId]?.name || ""; bv = L.techById[b.technicianId]?.name || L.supById[b.supplierId]?.name || ""; }
      else if (sort.field === "total") { av = a.totalValue; bv = b.totalValue; }
      else { av = a[sort.field]; bv = b[sort.field]; }
      if (av < bv) return sort.dir === "asc" ? -1 : 1;
      if (av > bv) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
    return r;
  }, [db.expenses, filters, estado, usuario, q, sort, L, db.technicians]);

  const linkedMovementOf = (e) => (db.stockMovements || []).find((sm) => sm.relatedExpenseId === e.id && sm.status === "Activo");
  // Un gasto vinculado a una compra de inventario solo lo puede anular un admin,
  // porque anularlo también anula el movimiento de stock (y eso requiere permiso de admin).
  const canAnnul = (e) => linkedMovementOf(e) ? session.role === "admin" : session.role === "admin" || (session.role === "operador" && e.responsibleUserId === session.id && e.status === "Activo");

  const confirmAnnul = () => {
    if (!annulReason.trim()) return;
    let next = { ...db, expenses: db.expenses.map((e) => e.id === annulTarget.id ? { ...e, status: "Anulado", annulReason, annulUserId: session.id, annulDate: todayISO() } : e) };
    next = addAudit(next, { userId: session.id, action: "Anulación de movimiento", record: annulTarget.id, oldValue: "Activo", newValue: `Anulado: ${annulReason}` });
    const linkedMov = linkedMovementOf(annulTarget);
    if (linkedMov) {
      next = { ...next, stockMovements: next.stockMovements.map((sm) => sm.id === linkedMov.id
        ? { ...sm, status: "Anulado", annulReason: `Anulado automáticamente: gasto vinculado anulado (${annulReason})`, annulUserId: session.id, annulDate: todayISO() } : sm) };
      next = addAudit(next, { userId: session.id, action: "Anulación automática de compra de inventario vinculada", record: linkedMov.id, oldValue: "Activo", newValue: `Anulado por anulación de gasto ${annulTarget.id}` });
      // Los envíos a departamentos de esa compra se anulan con ella, para que el stock no quede descuadrado.
      const envios = distribucionesDe(db, linkedMov.id);
      if (envios.length) {
        const ids = new Set(envios.map((x) => x.id));
        next = { ...next, stockMovements: next.stockMovements.map((sm) => (ids.has(sm.id) ? { ...sm, status: "Anulado", annulReason: `Anulado automáticamente: gasto de la compra anulado (${annulReason})`, annulUserId: session.id, annulDate: todayISO() } : sm)) };
        envios.forEach((x) => { next = addAudit(next, { userId: session.id, action: "Anulación automática de envío a departamento", record: x.id, oldValue: "Activo", newValue: `Anulado por anulación de gasto ${annulTarget.id}` }); });
      }
    }
    persist(next);
    setAnnulTarget(null); setAnnulReason("");
  };

  // Reactivar un gasto anulado (solo administrador). Si la anulación fue en pareja con una compra de inventario (anulando una se anula la otra de forma automática), se reactivan las dos.
  const automatica = (t) => String(t || "").startsWith("Anulado automáticamente");
  const compraVinculadaAnulada = (e) => (db.stockMovements || []).filter((sm) => sm.relatedExpenseId === e.id && sm.status === "Anulado" && (automatica(sm.annulReason) || automatica(e.annulReason)));
  // Otro gasto activo de lo mismo (misma persona, fecha, valor y subcategoría): al reactivar quedaría repetido.
  const posiblesDuplicados = (e) => db.expenses.filter((x) => x.id !== e.id && x.status === "Activo" && x.date === e.date && (x.technicianId || "") === (e.technicianId || "") && (x.supplierId || "") === (e.supplierId || "") && x.subcategoryId === e.subcategoryId && Number(x.totalValue) === Number(e.totalValue));
  const confirmReactivar = () => {
    const e = reactTarget;
    let next = { ...db, expenses: db.expenses.map((x) => (x.id === e.id ? { ...x, status: "Activo", annulReason: "", annulUserId: "", annulDate: "" } : x)) };
    next = addAudit(next, { userId: session.id, action: "Reactivación de movimiento", record: e.id, oldValue: `Anulado${e.annulReason ? `: ${e.annulReason}` : ""}`, newValue: "Activo" });
    const compras = compraVinculadaAnulada(e);
    if (compras.length) {
      const ids = new Set(compras.map((c) => c.id));
      // Vuelven también los envíos a departamentos que se anularon solos junto con la compra.
      (db.stockMovements || []).forEach((sm) => { if (ids.has(sm.relatedMovementId) && esDistribucion(sm) && sm.status === "Anulado" && /^Anulad[oa] automáticamente/.test(sm.annulReason || "")) ids.add(sm.id); });
      next = { ...next, stockMovements: next.stockMovements.map((sm) => (ids.has(sm.id) ? { ...sm, status: "Activo", annulReason: "", annulUserId: "", annulDate: "" } : sm)) };
      compras.forEach((c) => { next = addAudit(next, { userId: session.id, action: "Reactivación automática de compra de inventario vinculada", record: c.id, oldValue: "Anulado", newValue: `Activo por reactivación del gasto ${e.id}` }); });
    }
    persist(next);
    setReactTarget(null);
  };

  // Los números van como número con coma decimal (el CSV usa ";" como separador): Excel en español los reconoce como numéricos y se pueden sumar; "2260.6" lo leía como texto.
  const exportCSV = () => {
    const num = (n) => (n === null || n === undefined || n === "" ? "" : String(Math.round(Number(n) * 100) / 100).replace(".", ","));
    // Departamento: el de la persona de Personal; los proveedores, los gastos del banco y las compras de stock no tienen departamento y salen como "Todos".
    const deptoDe = (e) => (e.technicianId ? (L.techById[e.technicianId]?.department || "Sin departamento") : "Todos");
    downloadCSV("historial_gastos.csv",
      ["Fecha", "Registrado (fecha y hora)", "Enviado al banco (fecha y hora)", "Pagado a", "Tipo", "Departamento", "Categoría", "Subcategoría", "Concepto", "Cantidad", "Valor unitario", "Valor total", "Responsable", "Estado", "Observación", "Presupuesto"],
      // Una compra distribuida sale en una fila por departamento (más lo que quede sin distribuir): la suma sigue siendo el valor del gasto.
      rows.flatMap((e) => (reparto[e.id] || [null]).map((p) => [fmtDate(e.date), fmtDateTime(e.createdAt), fmtDateTime(e.bankSentAt), e.technicianId ? L.techById[e.technicianId]?.name : e.supplierId ? (L.supById[e.supplierId]?.name || "Proveedor") : e.bankMovementId ? "Banco" : "Compra de stock", e.technicianId ? "Personal" : e.supplierId ? "Proveedor" : e.bankMovementId ? "Banco" : "Compra de stock", (p && p.depto) || deptoDe(e), L.catById[e.categoryId]?.name, L.subById[e.subcategoryId]?.name, conceptOf(e, L) + (p ? (p.depto ? " · enviado a " + p.depto : " · sin distribuir") : ""), num(p ? p.cantidad : e.quantity), num(e.unitValue), num(p ? p.valor : e.totalValue), L.userById[e.responsibleUserId]?.name, e.status, e.observation, e.budget]))
    );
  };

  const totalRows = rows.reduce((s, e) => s + (e.status === "Activo" ? e.totalValue : 0), 0);

  // PDF con lo que se ve en pantalla: los mismos filtros (de la barra de filtros, el buscador, el estado y el usuario) y el mismo orden.
  const exportPDF = async () => {
    setPdfBusy(true); setPdfError("");
    try {
      const filtros = [];
      if (filters.dateFrom || filters.dateTo || filters.year || filters.month) filtros.push(filters.dateBy === "banco" ? "Fechas: enviado al banco" : "Fechas: fecha del gasto");
      if (filters.dateFrom) filtros.push("Desde: " + fmtDate(filters.dateFrom));
      if (filters.dateTo) filtros.push("Hasta: " + fmtDate(filters.dateTo));
      if (filters.year) filtros.push("Año: " + filters.year);
      if (filters.month) filtros.push("Mes: " + MESES_LARGO[Number(filters.month) - 1]);
      if (filters.technicianId) filtros.push("Técnico: " + (L.techById[filters.technicianId]?.name || "-"));
      if (filters.supplierId) filtros.push("Proveedor: " + (L.supById[filters.supplierId]?.name || "-"));
      if (filters.department) filtros.push("Departamento: " + filters.department);
      if (filters.categoryId) filtros.push("Categoría: " + (L.catById[filters.categoryId]?.name || "-"));
      if (filters.subcategoryId) filtros.push("Subcategoría: " + (L.subById[filters.subcategoryId]?.name || "-"));
      if (filters.techStatus) filtros.push("Estado del técnico: " + filters.techStatus);
      if (estado) filtros.push("Estado: " + estado);
      if (usuario) filtros.push("Usuario: " + (usuario === "__sin" ? "sin usuario" : usuario));
      if (q.trim()) filtros.push("Búsqueda: \"" + q.trim() + "\"");
      // El PDF va ordenado alfabéticamente por "Pagado a" (y por fecha dentro de cada nombre), sin importar el orden de la tabla en pantalla.
      const pagadoA = (e) => (e.technicianId ? (L.techById[e.technicianId]?.name || "-") : e.supplierId ? (L.supById[e.supplierId]?.name || "Proveedor") : e.bankMovementId ? "Banco" : "Compra de stock");
      // Los gastos del banco (comisiones, IVA, gravamen) no van en el PDF; el CSV sí los trae.
      const sinBanco = rows.filter((e) => !e.bankMovementId);
      const delBanco = rows.length - sinBanco.length;
      if (!sinBanco.length) { setPdfError("No hay gastos para el PDF: los del banco se excluyen."); setPdfBusy(false); return; }
      if (delBanco) filtros.push("Sin los gastos del banco (" + delBanco + ")");
      const totalPdf = sinBanco.reduce((s, e) => s + (e.status === "Activo" ? e.totalValue : 0), 0);
      const ordenadas = [...sinBanco].sort((x, y) => pagadoA(x).localeCompare(pagadoA(y), "es", { sensitivity: "base" }) || String(x.date).localeCompare(String(y.date)));
      const body = ordenadas.map((e) => [fmtDate(e.date),
        pagadoA(e),
        e.technicianId ? "Personal" : e.supplierId ? "Proveedor" : e.bankMovementId ? "Banco" : "Stock",
        (L.catById[e.categoryId]?.name || "-") + " › " + (L.subById[e.subcategoryId]?.name || "-"), conceptOf(e, L),
        String(e.quantity ?? ""), fmtCOP(e.unitValue), fmtCOP(e.totalValue), L.userById[e.responsibleUserId]?.name || "-", e.status,
        e.status === "Anulado" ? ("Anulado: " + (e.annulReason || "") + (e.observation ? " · " + e.observation : "")) : (e.observation || "")]);
      const blob = await buildHistorialPdf({
        head: ["Fecha", "Pagado a", "Tipo", "Categoría › subcategoría", "Concepto", "Cant.", "V. unitario", "Total", "Responsable", "Estado", "Observación"], body, filtros,
        resumen: { total: fmtCOP(totalPdf), activos: sinBanco.filter((e) => e.status === "Activo").length, anulados: sinBanco.filter((e) => e.status === "Anulado").length },
        generadoPor: session.name, fecha: fmtDate(todayISO()) });
      downloadBlob(blob, "Historial_de_gastos_" + todayISO() + ".pdf");
    } catch (e) { setPdfError("No se pudo generar el PDF: " + e.message); }
    setPdfBusy(false);
  };

  return (
    <div>
      <FiltersBar filters={filters} setFilters={setFilters} db={db} porBanco emptyFilters={FILTROS_HISTORIAL} recientes={filtrosHistorialRecientes} />
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 200px" }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input" style={{ paddingLeft: 28 }} placeholder="Buscar técnico, concepto u observación..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="amg-select" style={{ width: 150 }} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option><option value="Activo">Activo</option><option value="Anulado">Anulado</option>
        </select>
        <select className="amg-select" style={{ width: 180 }} value={usuario} title="Filtra por el usuario que registró el gasto o por la persona (o proveedor) a quien se pagó, con el mismo nombre" onChange={(e) => setUsuario(e.target.value)}>
          <option value="">Todos los usuarios</option>
          {[...new Set((db.users || []).map((u) => String(u.name || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")).map((n) => <option key={n} value={n}>{n}</option>)}
          {(db.expenses || []).some((e) => !L.userById[e.responsibleUserId]) && <option value="__sin">(Sin usuario)</option>}
        </select>
        <ExportMenu busy={pdfBusy ? "Generando..." : ""} items={[{ label: "CSV", onClick: exportCSV }, { label: "PDF", title: "PDF con los gastos que se ven según los filtros seleccionados", disabled: rows.length === 0, onClick: exportPDF }]} />
        {canImport && <button className="amg-btn" onClick={() => downloadImportTemplate(db)}><FileDown size={14} /> Plantilla</button>}
        {canImport && <button className="amg-btn primary" onClick={() => setImportOpen(true)}><Upload size={14} /> Importar gastos</button>}
      </div>

      {sinEnviarOcultos > 0 && <div className="amg-alert warn" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> Hay {sinEnviarOcultos} gasto{sinEnviarOcultos === 1 ? "" : "s"} activo{sinEnviarOcultos === 1 ? "" : "s"} sin enviar al banco, con fecha de gasto en este rango, que no se muestra{sinEnviarOcultos === 1 ? "" : "n"} porque las fechas van por «Enviado al banco». Cambia «Filtrar fechas por» a «Fecha del gasto» para verlo{sinEnviarOcultos === 1 ? "" : "s"}.</div>}
      {pdfError && <div className="amg-alert danger"><AlertTriangle size={14} /> {pdfError}</div>}
      {editMsg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {editMsg}</div>}
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table compact amg-historial">
          <thead><tr>
            <SortableTh label="Fecha" field="date" sort={sort} setSort={setSort} />
            <SortableTh label="Registrado" field="createdAt" sort={sort} setSort={setSort} />
            <th title="Fecha y hora en que se marcó como enviado al banco (Pagos → Plantilla de pago)">Enviado al banco</th>
            <SortableTh label="Pagado a" field="tecnico" sort={sort} setSort={setSort} />
            <th>Categoría</th><th>Subcategoría</th><th>Concepto</th>
            <th>Cant.</th><th>V. unitario</th>
            <SortableTh label="Total" field="total" sort={sort} setSort={setSort} />
            <th>Responsable</th><th>Estado</th><th></th>
          </tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="amg-mono">{fmtDate(e.date)}</td>
                <td className="amg-mono" style={{ fontSize: 11.5 }}>{e.createdAt ? fechaYHora(e.createdAt) : "-"}</td>
                <td className="amg-mono" style={{ fontSize: 11.5 }}>{e.bankSentAt ? fechaYHora(e.bankSentAt) : <span style={{ color: "var(--text-faint)" }}>{e.bankMovementId || e.status === "Anulado" ? "-" : "Sin enviar"}</span>}</td>
                <td>{e.technicianId
                  ? <span style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => onGoTech(e.technicianId)}>{L.techById[e.technicianId]?.name}</span>
                  : e.supplierId
                  ? <span title="Proveedor">{L.supById[e.supplierId]?.name || "Proveedor"} <Badge text="Proveedor" color="blue" /></span>
                  : <div>
                      <span style={{ color: "var(--text-faint)", fontStyle: "italic" }}>{e.bankMovementId ? "Banco (costo financiero)" : "Compra de stock"}</span>
                      {(entregadoA[e.id] || []).length > 0 && (
                        <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }} title={entregadoA[e.id].map((x) => `${x.name}: ${x.qty}`).join("\n")}>
                          Entregado a: {entregadoA[e.id].slice(0, 2).map((x) => `${x.name} (${x.qty})`).join(", ")}{entregadoA[e.id].length > 2 ? ` y ${entregadoA[e.id].length - 2} más` : ""}
                        </div>
                      )}
                    </div>}</td>
                <td>{L.catById[e.categoryId]?.name}</td>
                <td>{L.subById[e.subcategoryId]?.name}</td>
                <td>{conceptOf(e, L)}
                  {reparto[e.id] && <div className="amg-reparto" style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>{textoReparto(reparto[e.id])}</div>}</td>
                <td className="amg-mono">{e.quantity}</td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{fmtCOP(e.unitValue)}</td>
                <td className="amg-mono" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{fmtCOP(e.totalValue)}</td>
                <td>{L.userById[e.responsibleUserId]?.name}</td>
                <td><Badge text={e.status} color={statusColor(e.status)} />{e.status === "Anulado" && <div style={{ fontSize: 10, color: "var(--text-faint)" }}>{e.annulReason}</div>}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {session.role === "admin" && e.status === "Activo" && (linkedMovementOf(e)
                    ? <button className="amg-btn ghost" style={{ padding: 4, opacity: 0.35 }} title="Gasto de una compra de inventario: se corrige en Inventario" disabled><Pencil size={14} /></button>
                    : <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar este gasto (solo administrador)" onClick={() => { setEditMsg(""); setEditTarget(e); }}><Pencil size={14} /></button>)}
                  {canAnnul(e) && e.status === "Activo" && <button className="amg-btn ghost" style={{ padding: 4 }} title="Anular" onClick={() => setAnnulTarget(e)}><Ban size={14} color="var(--red)" /></button>}
                  {session.role === "admin" && e.status === "Activo" && linkedMovementOf(e)?.type === "Compra" && <button className="amg-btn amg-distribuir" style={{ padding: "2px 8px", fontSize: 11, marginLeft: 4 }} title="Distribuir esta compra por departamentos" onClick={() => setDistribuir(linkedMovementOf(e).id)}>Distribuir</button>}
                  {session.role === "admin" && e.status === "Anulado" && <button className="amg-btn ghost" style={{ padding: 4 }} title="Reactivar este gasto (solo administrador)" onClick={() => setReactTarget(e)}><RotateCcw size={14} color="var(--green)" /></button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={12} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin resultados para los filtros aplicados.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-dim)" }}>{rows.length} movimientos · Total activo: <b className="amg-mono" style={{ color: "var(--accent)" }}>{fmtCOP(totalRows)}</b></div>

      {distribuir && <DistribuirCompraModal db={db} compraId={distribuir} persist={persist} addAudit={addAudit} session={session} onClose={() => setDistribuir(null)} />}

      {annulTarget && (
        <ConfirmModal title="Anular movimiento" confirmLabel="Anular" danger onConfirm={confirmAnnul} onClose={() => { setAnnulTarget(null); setAnnulReason(""); }}
          message="El movimiento original se conserva; solo cambia su estado. Esta acción queda registrada en auditoría.">
          <label className="amg-label">Motivo de anulación (obligatorio)</label>
          <textarea className="amg-textarea" rows={2} value={annulReason} onChange={(e) => setAnnulReason(e.target.value)} autoFocus />
        </ConfirmModal>
      )}

      {reactTarget && (
        <ConfirmModal title="Reactivar movimiento" confirmLabel="Reactivar" onConfirm={confirmReactivar} onClose={() => setReactTarget(null)}
          message={`Vas a reactivar este gasto (${conceptOf(reactTarget, L)} · ${fmtCOP(reactTarget.totalValue)}). Vuelve a estado Activo y a contar en los totales y en la Planilla de pago. Queda registrado en auditoría.`}>
          {reactTarget.annulReason && <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 8 }}>Motivo con el que se anuló: {reactTarget.annulReason}</div>}
          {compraVinculadaAnulada(reactTarget).length > 0 && <div className="amg-alert" style={{ marginBottom: 8 }}>También se reactiva la compra de inventario vinculada (el stock vuelve a sumar esa compra).</div>}
          {reactTarget.bankSentAt && <div className="amg-alert" style={{ marginBottom: 8 }}>Este gasto ya se había marcado como enviado al banco: revisa que no se pague dos veces.</div>}
          {posiblesDuplicados(reactTarget).length > 0 && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> Ya hay {posiblesDuplicados(reactTarget).length} gasto(s) activo(s) con la misma persona, fecha, subcategoría y valor. Si reactivas este, quedaría repetido.</div>}
        </ConfirmModal>
      )}

      {importOpen && (
        <ImportGastosModal db={db} persist={persist} addAudit={addAudit} session={session} onClose={() => setImportOpen(false)} />
      )}

      {editTarget && (
        <EditarGastoModal db={db} expense={editTarget} session={session} persist={persist} addAudit={addAudit} onClose={() => setEditTarget(null)} onSaved={(m) => { setEditTarget(null); setEditMsg(m); }} />
      )}
    </div>
  );
}

/* ============================================================================
   TÉCNICOS
============================================================================ */

const TIPOS_TECNICO_CAMPO = ["Técnico junior", "Técnico senior", "Supervisor de campo"];
const TIPOS_ADMINISTRATIVO = CARGOS_ADMINISTRATIVOS; // los mismos cargos de la matriz del bono de cumpleaños (Maestros)
const CATEGORIAS_PERSONAL = ["Técnico de campo", "Administrativo"];
const TIPOS_CONTRATO = ["Biver", "Producción", "Temporal"];
const DIAS_PICO_PLACA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
const MEDIOS_TRANSPORTE = ["Moto", "Servicio público", "Bicicleta", "Carro", "Otros"];
const TIPOS_CUENTA_BANCARIA = ["Ahorros", "Corriente", "Daviplata"];

function nextPersonCode(technicians, category) {
  const prefix = category === "Administrativo" ? "ADM" : "TEC";
  const nums = (technicians || [])
    .filter((t) => (t.code || "").startsWith(prefix + "-"))
    .map((t) => parseInt(t.code.slice(prefix.length + 1), 10))
    .filter((n) => !isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${pad2(next)}`;
}

// Situación de una persona frente a la APP Biver según Personal. Al cargue de la APP solo salen las que están en "usa" (marcadas y con ID).
const estadoAppBiver = (t) => {
  const conId = !!String(t.appBiverId || "").trim();
  if (t.usaAppBiver) return conId ? "usa" : "sinId";
  return conId ? "sinMarca" : "no";
};
const FILTROS_APP_BIVER = [
  ["tiene", "Tienen o usan la App", (e) => e !== "no"],
  ["usa", "Usan la App", (e) => e === "usa"],
  ["sinId", "Usan la App, falta el ID", (e) => e === "sinId"],
  ["sinMarca", "Con ID, sin marcar que la usan", (e) => e === "sinMarca"],
  ["no", "No tienen la App", (e) => e === "no"],
];

function Tecnicos({ db, persist, addAudit, session, onOpenProfile }) {
  const [q, setQ] = useState("");
  const [app, setApp] = useState(""); // filtro por la APP Biver (FILTROS_APP_BIVER)
  const [status, setStatus] = useState("Activo"); // por defecto solo los activos; "Todos los estados" muestra también inactivos y retirados
  const [depto, setDepto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [contrato, setContrato] = useState(""); // "" = todos; "-" = fichas sin contrato
  const [editing, setEditing] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [sort, setSort] = useState({ field: "department", dir: "asc" });
  const canEdit = session.role === "admin" || session.role === "operador";
  const canChangeStatus = session.role === "admin";
  const [importarBancos, setImportarBancos] = useState(false); // importar datos bancarios desde la hoja de pagos (solo administrador)
  const [coordCfg, setCoordCfg] = useState(null); // coordinadores por departamento (Maestros): llenan el campo Coordinador
  useEffect(() => { loadCoordinadores().then((r) => setCoordCfg(r.cfg)).catch(() => {}); }, []);

  const gastoPorTecnico = useMemo(() => {
    const m = {};
    db.expenses.filter((e) => e.status === "Activo").forEach((e) => { m[e.technicianId] = (m[e.technicianId] || 0) + e.totalValue; });
    return m;
  }, [db.expenses]);

  const departamentos = useMemo(() => Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort(), [db.technicians]);

  // Con los demás filtros aplicados: de aquí salen las cantidades que muestra el filtro de la APP.
  const sinFiltroApp = db.technicians.filter((t) =>
    (!status || t.status === status) &&
    (!depto || t.department === depto) &&
    (!categoria || (t.category || "Técnico de campo") === categoria) &&
    (!contrato || (t.contractType || "-") === contrato) &&
    (!q.trim() || (t.name + t.code + t.city + (t.department || "")).toLowerCase().includes(q.toLowerCase()))
  );
  const pasaApp = (FILTROS_APP_BIVER.find(([k]) => k === app) || [])[2];
  const rows = sinFiltroApp.filter((t) => !pasaApp || pasaApp(estadoAppBiver(t))).sort((a, b) => {
    const val = (t) => sort.field === "gasto" ? (gastoPorTecnico[t.id] || 0) : sort.field === "appBiver" ? FILTROS_APP_BIVER.findIndex(([k]) => k === estadoAppBiver(t)) : (t[sort.field] || "");
    const av = val(a), bv = val(b);
    let cmp = typeof av === "number" ? av - bv : String(av).localeCompare(String(bv), "es");
    if (cmp === 0) cmp = (a.code || "").localeCompare(b.code || "", "es"); // desempate estable por código
    return sort.dir === "asc" ? cmp : -cmp;
  });

  const saveTech = (data0) => {
    // El coordinador sale del departamento (Maestros → Coordinadores); si el departamento no está configurado se conserva el valor actual.
    const data = { ...data0, coordinator: (data0.category !== "Administrativo" && coordinadorDe(coordCfg, data0.department)) || data0.coordinator };
    let next;
    if (data.id) {
      const before = db.technicians.find((t) => t.id === data.id);
      next = { ...db, technicians: db.technicians.map((t) => t.id === data.id ? data : t) };
      next = addAudit(next, { userId: session.id, action: "Edición de personal", record: data.id, oldValue: before.status, newValue: data.status });
    } else {
      const nt = { ...data, id: uid("t"), code: nextPersonCode(db.technicians, data.category) };
      next = { ...db, technicians: [nt, ...db.technicians] };
      next = addAudit(next, { userId: session.id, action: "Creación de personal", record: nt.id, oldValue: "-", newValue: `${nt.code} — ${nt.name}` });
    }
    persist(next);
    setEditing(null);
  };

  const [importarPersonas, setImportarPersonas] = useState(false); // creación de personal en masa desde Excel
  const [importarContactos, setImportarContactos] = useState(false); // contacto de emergencia y fecha de nacimiento desde el Excel de colaboradores
  const listasPersonal = { categorias: CATEGORIAS_PERSONAL, cargosCampo: TIPOS_TECNICO_CAMPO, cargosAdmin: TIPOS_ADMINISTRATIVO, contratos: TIPOS_CONTRATO, transportes: MEDIOS_TRANSPORTE, dias: DIAS_PICO_PLACA, cuentas: TIPOS_CUENTA_BANCARIA };
  // Crea las personas ya validadas: cada una con su código consecutivo, activa y con el coordinador de su departamento.
  const crearPersonas = async (personas) => {
    let technicians = db.technicians;
    const nuevas = personas.map((p) => {
      const coordinator = (p.category !== "Administrativo" && coordinadorDe(coordCfg, p.department)) || "";
      const nt = { ...p, id: uid("t"), code: nextPersonCode(technicians, p.category), status: "Activo", exitDate: "", zone: "", coordinator };
      technicians = [nt, ...technicians];
      return nt;
    });
    const ok = await persist(addAudit({ ...db, technicians }, { userId: session.id, action: "Creación de personal (importación)", record: `${nuevas.length} personas`, oldValue: "-", newValue: nuevas.map((t) => `${t.code} ${t.name}`).join(", ").slice(0, 480) }));
    if (ok === false) throw new Error("No se pudieron guardar las personas. Revisa tu conexión e inténtalo de nuevo.");
    return `${nuevas.length} persona(s) creadas: ${nuevas.slice(0, 8).map((t) => `${t.code} ${t.name}`).join(", ")}${nuevas.length > 8 ? "..." : ""}.`;
  };

  // Todo el personal (todos los estados) con todos sus datos. Lleva información sensible: solo administrador y queda en la auditoría.
  const exportarPersonal = () => {
    const hoy = todayISO();
    XLSX.writeFile(libroPersonal(db.technicians, {
      gasto: (t) => gastoPorTecnico[t.id] || 0,
      coordinador: (t) => (t.category === "Administrativo" ? "" : coordinadorDe(coordCfg, t.department) || t.coordinator || ""),
      edad: (t) => (t.birthDate ? edadA(t.birthDate, hoy) : ""),
      antiguedad: (t) => (t.entryDate ? antiguedadTexto(mesesEntre(t.entryDate, t.status === "Retirado" && t.exitDate ? t.exitDate : hoy)) : ""),
    }), `personal_${hoy}.xlsx`);
    persist(addAudit(db, { userId: session.id, action: "Exportación de datos de personal", record: `${db.technicians.length} personas`, oldValue: "-", newValue: "Excel" }));
  };

  const changeStatus = (tech, newStatus) => {
    const next0 = { ...db, technicians: db.technicians.map((t) => t.id === tech.id ? { ...t, status: newStatus, exitDate: newStatus === "Retirado" ? todayISO() : (newStatus === "Activo" && tech.status === "Retirado" ? "" : t.exitDate) } : t) };
    const next = addAudit(next0, { userId: session.id, action: `Cambio de estado de personal`, record: tech.id, oldValue: tech.status, newValue: newStatus });
    persist(next);
    setConfirmAction(null);
  };

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 220px" }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input" style={{ paddingLeft: 28 }} placeholder="Buscar por nombre, código, ciudad o departamento..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="amg-select" style={{ width: 170 }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todas las categorías</option>{CATEGORIAS_PERSONAL.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="amg-select" style={{ width: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos los estados</option><option value="Activo">Activo</option><option value="Inactivo">Inactivo</option><option value="Retirado">Retirado</option>
        </select>
        <select className="amg-select" style={{ width: 180 }} value={depto} onChange={(e) => setDepto(e.target.value)}>
          <option value="">Todos los departamentos</option>{departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select className="amg-select amg-filtro-contrato-personal" style={{ width: 190 }} value={contrato} onChange={(e) => setContrato(e.target.value)} title="Tipo de contrato de la ficha">
          <option value="">Todos los contratos</option>{TIPOS_CONTRATO.map((c) => <option key={c} value={c}>{c}</option>)}<option value="-">Sin contrato</option>
        </select>
        <select className="amg-select amg-filtro-app" style={{ width: 250 }} value={app} onChange={(e) => setApp(e.target.value)} title="Según la marca «Usa la APP Biver» y el ID de la APP de cada ficha">
          <option value="">APP Biver: todos</option>{FILTROS_APP_BIVER.map(([k, nombre, pasa]) => <option key={k} value={k}>{nombre} ({sinFiltroApp.filter((t) => pasa(estadoAppBiver(t))).length})</option>)}
        </select>
        {canChangeStatus && <button className="amg-btn amg-exportar-personal" title="Descarga un Excel con todos los datos de todo el personal (activos, inactivos y retirados)" onClick={exportarPersonal}><Download size={14} /> Exportar personal</button>}
        {canChangeStatus && <button className="amg-btn" title="Llena banco, tipo y número de cuenta, identificación y titular desde la hoja de pagos" onClick={() => setImportarBancos(true)}><Upload size={14} /> Importar datos bancarios</button>}
        {canEdit && <button className="amg-btn" title="Crear varias personas desde un Excel (descarga la plantilla con ejemplos)" onClick={() => setImportarPersonas(true)}><Upload size={14} /> Importar personas</button>}
        {canEdit && <button className="amg-btn amg-importar-contactos" title="Llena el familiar de contacto (nombre, parentesco y teléfono) y la fecha de nacimiento desde el Excel de colaboradores" onClick={() => setImportarContactos(true)}><Upload size={14} /> Importar contactos</button>}
        {canEdit && <button className="amg-btn primary" onClick={() => setEditing({})}><Plus size={14} /> Nueva persona</button>}
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr>
            <SortableTh label="Código" field="code" sort={sort} setSort={setSort} />
            <SortableTh label="Nombre" field="name" sort={sort} setSort={setSort} />
            <SortableTh label="Categoría" field="category" sort={sort} setSort={setSort} />
            <SortableTh label="Departamento" field="department" sort={sort} setSort={setSort} />
            <SortableTh label="Ciudad" field="city" sort={sort} setSort={setSort} />
            <SortableTh label="Cargo" field="type" sort={sort} setSort={setSort} />
            <SortableTh label="Tipo de contrato" field="contractType" sort={sort} setSort={setSort} />
            <SortableTh label="Estado" field="status" sort={sort} setSort={setSort} />
            <SortableTh label="APP Biver" field="appBiver" sort={sort} setSort={setSort} />
            <SortableTh label="Gasto acumulado" field="gasto" sort={sort} setSort={setSort} />
            <th></th>
          </tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="amg-mono">{t.code}</td>
                <td><span style={{ cursor: "pointer", color: "var(--accent)", fontWeight: 500 }} onClick={() => onOpenProfile(t.id)}>{t.name}</span>{t.status === "Activo" && esCumple(t.birthDate, todayISO()) && <span style={{ marginLeft: 6 }} title="Hoy está de cumpleaños"><Badge text="Cumple hoy" color="green" /></span>}</td>
                <td><Badge text={t.category || "Técnico de campo"} color={t.category === "Administrativo" ? "blue" : "amber"} /></td>
                <td>{t.department || "-"}</td><td>{t.city}</td><td>{t.type}</td>
                <td className="amg-col-contrato">{t.contractType ? <Badge text={t.contractType} color={t.contractType === "Producción" ? "blue" : t.contractType === "Temporal" ? "amber" : "gray"} /> : <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
                <td><Badge text={t.status} color={statusColor(t.status)} /></td>
                <td className="amg-col-app" style={{ whiteSpace: "nowrap" }}>
                  {estadoAppBiver(t) === "usa" && <Badge text={`Usa · ${t.appBiverId}`} color="green" />}
                  {estadoAppBiver(t) === "sinId" && <Badge text="Usa · falta ID" color="amber" />}
                  {estadoAppBiver(t) === "sinMarca" && <Badge text={`ID ${t.appBiverId} · sin marcar`} color="blue" />}
                  {estadoAppBiver(t) === "no" && <span style={{ color: "var(--text-faint)" }}>-</span>}
                </td>
                <td className="amg-mono">{fmtCOP(gastoPorTecnico[t.id] || 0)}</td>
                <td style={{ display: "flex", gap: 4 }}>
                  {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setEditing(t)}><Pencil size={14} /></button>}
                  {canChangeStatus && t.status === "Activo" && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setConfirmAction({ tech: t, to: "Inactivo" })}><CircleDot size={14} color="var(--text-dim)" /></button>}
                  {canChangeStatus && t.status === "Inactivo" && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setConfirmAction({ tech: t, to: "Activo" })}><RotateCcw size={14} color="var(--green)" /></button>}
                  {canChangeStatus && t.status === "Retirado" && <button className="amg-btn ghost" style={{ padding: 4 }} title="Reactivar (vuelve a Activo y se limpia la fecha de retiro)" onClick={() => setConfirmAction({ tech: t, to: "Activo" })}><RotateCcw size={14} color="var(--green)" /></button>}
                  {canChangeStatus && t.status !== "Retirado" && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setConfirmAction({ tech: t, to: "Retirado" })}><Ban size={14} color="var(--red)" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {importarBancos && <ImportarBancarios ui={ASIGNACION_UI} db={db} persist={persist} addAudit={addAudit} session={session} onClose={() => setImportarBancos(false)} />}
      {importarPersonas && <ImportarPersonalModal ui={ASIGNACION_UI} listas={listasPersonal} existentes={db.technicians} onConfirm={crearPersonas} onClose={() => setImportarPersonas(false)} />}
      {importarContactos && <ImportarContactos ui={ASIGNACION_UI} db={db} persist={persist} addAudit={addAudit} session={session} onClose={() => setImportarContactos(false)} />}
      {editing !== null && <TecnicoFormModal tech={editing} technicians={db.technicians} coordCfg={coordCfg} onClose={() => setEditing(null)} onSave={saveTech} />}
      {confirmAction && (
        <ConfirmModal title={`Cambiar estado a "${confirmAction.to}"`} message={`¿Confirmas cambiar el estado de ${confirmAction.tech.name} a ${confirmAction.to}? El historial de gastos se conserva.`}
          confirmLabel="Confirmar" danger={confirmAction.to === "Retirado"} onConfirm={() => changeStatus(confirmAction.tech, confirmAction.to)} onClose={() => setConfirmAction(null)} />
      )}
    </div>
  );
}

function TecnicoFormModal({ tech, technicians, coordCfg, onClose, onSave }) {
  const [f, setF] = useState({
    id: tech.id || null, code: tech.code || "", name: tech.name || "", document: tech.document || "",
    phone: tech.phone || "", department: tech.department || "", city: tech.city || "", entryDate: tech.entryDate || todayISO(),
    status: tech.status || "Activo", exitDate: tech.exitDate || "",
    category: tech.category || "Técnico de campo", type: tech.type || TIPOS_TECNICO_CAMPO[0], notes: tech.notes || "",
    plate: tech.plate || "", contractType: tech.contractType || "", picoPlacaDay: tech.picoPlacaDay || "",
    transportMode: tech.transportMode || "", capacityMinutes: tech.capacityMinutes ?? "", residence: tech.residence || "",
    bankAccount: tech.bankAccount || "", bankAccountType: tech.bankAccountType || "", extremeUser: tech.extremeUser || "",
    idType: tech.idType || "", bankCode: tech.bankCode || "", holderFirstName: tech.holderFirstName || "", holderLastName: tech.holderLastName || "",
    assignOrder: tech.assignOrder ?? "", coordinator: tech.coordinator || "", operationSite: tech.operationSite || "Disponible",
    familyContactPhone: tech.familyContactPhone || "", familyContactName: tech.familyContactName || "", familyContactRelationship: tech.familyContactRelationship || "", birthDate: tech.birthDate || "", planDatosDirecto: !!tech.planDatosDirecto,
    usaAppBiver: !!tech.usaAppBiver, appBiverId: tech.appBiverId || "",
  });
  const optSelect = (value, onChange, options) => (
    <select className="amg-select" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Seleccionar...</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
  const tipoOptions = f.category === "Administrativo" ? TIPOS_ADMINISTRATIVO : TIPOS_TECNICO_CAMPO;
  // Si el cargo actual no está en la lista vigente para la categoría (ej. viene de datos
  // antiguos, como "Instalador"), se conserva como primera opción para no perder el dato.
  const tipoOptionsShown = f.type && !tipoOptions.includes(f.type) ? [f.type, ...tipoOptions] : tipoOptions;
  const ciudadesDepto = CITIES_BY_DEPARTMENT[f.department] || [];

  const setCategoria = (category) => {
    const opts = category === "Administrativo" ? TIPOS_ADMINISTRATIVO : TIPOS_TECNICO_CAMPO;
    setF({ ...f, category, type: opts.includes(f.type) ? f.type : opts[0] });
  };

  return (
    <Modal title={tech.id ? "Editar persona" : "Nueva persona"} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!f.name} onClick={() => onSave(f)}>Guardar</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><label className="amg-label">Código interno</label>
          <div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--text-faint)" }}>{f.code || "Se genera automáticamente al guardar"}</div>
        </div>
        <div><label className="amg-label">Categoría</label>
          <select className="amg-select" value={f.category} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS_PERSONAL.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div><label className="amg-label">Nombre completo</label><input className="amg-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="amg-label">Documento</label><input className="amg-input" value={f.document} onChange={(e) => setF({ ...f, document: e.target.value })} /></div>
        <div><label className="amg-label">Teléfono</label><input className="amg-input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <div><label className="amg-label">Nombre del familiar o contacto</label><input className="amg-input amg-familiar-nombre" placeholder="A quién llamar en una emergencia" value={f.familyContactName} onChange={(e) => setF({ ...f, familyContactName: e.target.value })} /></div>
        <div><label className="amg-label">Parentesco</label>
          <input className="amg-input amg-familiar-parentesco" list="amg-parentescos" placeholder="Madre, esposa, hermano..." value={f.familyContactRelationship} onChange={(e) => setF({ ...f, familyContactRelationship: e.target.value })} />
          <datalist id="amg-parentescos">{PARENTESCOS.map((p) => <option key={p} value={p} />)}</datalist>
        </div>
        <div><label className="amg-label">Teléfono de familiar o contacto</label><input className="amg-input" inputMode="tel" placeholder="Número de un familiar o contacto de emergencia" value={f.familyContactPhone} onChange={(e) => setF({ ...f, familyContactPhone: e.target.value })} /></div>
        <div><label className="amg-label">Fecha de ingreso</label><input type="date" className="amg-input" value={f.entryDate} onChange={(e) => setF({ ...f, entryDate: e.target.value })} /></div>
        <div><label className="amg-label">Fecha de nacimiento</label><input type="date" className="amg-input" value={f.birthDate} onChange={(e) => setF({ ...f, birthDate: e.target.value })} /></div>
        <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "var(--text-dim)", marginTop: -4 }}>
          Antigüedad: <b>{antiguedadTexto(mesesEntre(f.entryDate, todayISO()))}</b>
          {f.birthDate ? <> · Edad: <b>{edadA(f.birthDate, todayISO())} años</b>{esCumple(f.birthDate, todayISO()) ? <b style={{ color: "var(--accent)" }}> · ¡Hoy está de cumpleaños!</b> : null}</> : " · Sin fecha de nacimiento (el bono de cumpleaños necesita esta fecha)"}
        </div>
        <div><label className="amg-label">Departamento</label>
          <input className="amg-input" list="amg-departamentos" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value, city: "" })} placeholder="Ej. Atlántico" />
          <datalist id="amg-departamentos">{DEPARTAMENTOS_CO.map((d) => <option key={d} value={d} />)}</datalist>
        </div>
        <div><label className="amg-label">Ciudad</label>
          <input className="amg-input" list="amg-ciudades" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder={f.department ? "Selecciona o escribe una ciudad" : "Elige primero el departamento"} />
          <datalist id="amg-ciudades">{ciudadesDepto.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div><label className="amg-label">{f.category === "Administrativo" ? "Cargo" : "Cargo (nivel)"}</label>
          <select className="amg-select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {tipoOptionsShown.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
      </div>
      <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "18px 0 10px", borderTop: "1px solid var(--border)", paddingTop: 14 }}>Datos adicionales</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><label className="amg-label">Tipo de contrato</label>{optSelect(f.contractType, (v) => setF({ ...f, contractType: v }), TIPOS_CONTRATO)}</div>
        <div><label className="amg-label">Medio de transporte</label>{optSelect(f.transportMode, (v) => setF({ ...f, transportMode: v }), MEDIOS_TRANSPORTE)}</div>
        <div><label className="amg-label">Placa</label><input className="amg-input" value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value.toUpperCase() })} /></div>
        <div><label className="amg-label">Día de pico y placa</label>{optSelect(f.picoPlacaDay, (v) => setF({ ...f, picoPlacaDay: v }), DIAS_PICO_PLACA)}</div>
        <div><label className="amg-label">Capacidad (minutos)</label><input type="number" min="0" className="amg-input" value={f.capacityMinutes} onChange={(e) => setF({ ...f, capacityMinutes: e.target.value })} /></div>
        <div><label className="amg-label">Vivienda (zona equivalente)</label>
          <ZonaPicker value={f.residence} valueName={f.residence} placeholder="Busca la zona (barrio o municipio) donde vive..."
            onPick={(z) => setF({ ...f, residence: z.name })} onClear={() => setF({ ...f, residence: "" })} />
          <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>La asignación usa esta zona para dar al técnico los servicios más cercanos a su casa.</div>
        </div>
        <div><label className="amg-label">Número de cuenta bancaria</label><input className="amg-input" value={f.bankAccount} onChange={(e) => setF({ ...f, bankAccount: e.target.value })} /></div>
        <div><label className="amg-label">Tipo de cuenta bancaria</label>{optSelect(f.bankAccountType, (v) => setF({ ...f, bankAccountType: v }), TIPOS_CUENTA_BANCARIA)}</div>
        <div><label className="amg-label">Banco destino (código)</label><input className="amg-input amg-mono" value={f.bankCode} onChange={(e) => setF({ ...f, bankCode: e.target.value })} placeholder="Como en la plantilla de pagos" /></div>
        <div><label className="amg-label">Tipo de identificación</label><input className="amg-input" value={f.idType} onChange={(e) => setF({ ...f, idType: e.target.value })} placeholder="1, 2, 3... (número de identificación = Documento)" /></div>
        <div><label className="amg-label">Nombre del titular de la cuenta</label><input className="amg-input" value={f.holderFirstName} onChange={(e) => setF({ ...f, holderFirstName: e.target.value })} placeholder="Si es distinto al de la persona" /></div>
        <div><label className="amg-label">Apellido del titular</label><input className="amg-input" value={f.holderLastName} onChange={(e) => setF({ ...f, holderLastName: e.target.value })} /></div>
        <div><label className="amg-label">Usuario Extreme</label><input className="amg-input" value={f.extremeUser} onChange={(e) => setF({ ...f, extremeUser: e.target.value })} /></div>
        <div />
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, alignSelf: "end", paddingBottom: 8 }}>
          <input type="checkbox" checked={f.usaAppBiver} onChange={(e) => setF({ ...f, usaAppBiver: e.target.checked })} /> Usa la APP Biver
        </label>
        <div><label className="amg-label">Código o ID de la APP Biver</label><input className="amg-input amg-mono" value={f.appBiverId} onChange={(e) => setF({ ...f, appBiverId: e.target.value })} /></div>
        <label style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "center", fontSize: 13 }} title="No aparecerá en el botón Planes de datos del módulo de Pagos">
          <input type="checkbox" checked={f.planDatosDirecto} onChange={(e) => setF({ ...f, planDatosDirecto: e.target.checked })} /> La empresa le paga el plan de datos directamente
        </label>
      </div>
      {f.category !== "Administrativo" && (
        <>
          <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "18px 0 10px", borderTop: "1px solid var(--border)", paddingTop: 14 }}>Asignación de servicios</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div><label className="amg-label">Ubicación operativa</label>
              <select className="amg-select" value={f.operationSite} onChange={(e) => setF({ ...f, operationSite: e.target.value })}>
                <option value="Disponible">Disponible para ruta</option><option value="Sede">En sede (no sale a ruta)</option><option value="Almacén">En almacén (no sale a ruta)</option>
              </select>
            </div>
            <div><label className="amg-label">Orden de llenado de rutas</label><input type="number" min="1" className="amg-input" value={f.assignOrder} onChange={(e) => setF({ ...f, assignOrder: e.target.value })} placeholder="1 = primero en recibir servicios" /></div>
            <div><label className="amg-label">Coordinador</label>
              <div className="amg-input" style={{ background: "var(--panel)", color: "var(--text-dim)" }}>{coordinadorDe(coordCfg, f.department) || f.coordinator || "Sin coordinador"}</div>
              <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Se asigna solo según el departamento (Maestros → Coordinadores).</div>
            </div>
          </div>
        </>
      )}
      <div style={{ marginTop: 12 }}><label className="amg-label">Comentarios</label><textarea className="amg-textarea" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
    </Modal>
  );
}

// Insumos que tiene una persona según los registros: lo entregado (Inventario → Entregas, sin anuladas) menos lo que vendió en Ventas. El consumo en los trabajos no se registra.
function InventarioPersona({ db, techId }) {
  const [vendidos, setVendidos] = useState(new Map());
  const [bajas, setBajas] = useState(new Map());
  const [errorVentas, setErrorVentas] = useState("");
  useEffect(() => {
    let alive = true;
    setVendidos(new Map()); setBajas(new Map()); setErrorVentas("");
    inventarioVentas(techId)
      .then((l) => { if (alive) { const suyos = l.filter((r) => r.technicianId === techId); setVendidos(new Map(suyos.map((r) => [`p:${r.productId}`, r.vendido]))); setBajas(new Map(suyos.map((r) => [`p:${r.productId}`, r.baja]))); } })
      .catch((e) => { if (alive) setErrorVentas(e.message); });
    return () => { alive = false; };
  }, [techId]);

  const keyOf = movementItemKeyFn(db);
  const porInsumo = new Map();
  (db.stockMovements || []).filter((m) => m.type === "Entrega" && m.status !== "Anulado" && m.technicianId === techId).forEach((m) => {
    const k = keyOf(m);
    const f = porInsumo.get(k) || { key: k, nombre: movementItemLabel(db, m), sub: db.subcategories.find((s) => s.id === m.subcategoryId)?.name || "-", entregado: 0, entregas: 0, ultima: null };
    f.entregado += m.quantity; f.entregas++;
    if (!f.ultima || m.date > f.ultima.date) f.ultima = m;
    porInsumo.set(k, f);
  });
  const filas = [...porInsumo.values()].map((f) => { const vendido = vendidos.get(f.key) || 0, baja = bajas.get(f.key) || 0; return { ...f, vendido, baja, saldo: f.entregado - vendido - baja }; })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const hayVentas = filas.some((f) => f.vendido > 0);
  const hayBajas = filas.some((f) => f.baja > 0);

  return (
    <div className="amg-card amg-inventario-persona" style={{ padding: 14, marginBottom: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Insumos en inventario</div>
      {errorVentas && <div className="amg-alert warn" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> No se pudo consultar lo vendido ({errorVentas}): el saldo no descuenta las ventas.</div>}
      {filas.length === 0 ? <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>No tiene entregas de insumos registradas.</div> : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table className="amg-table">
              <thead><tr><th>Insumo</th><th>Subcategoría</th><th>Entregado</th>{hayVentas && <th>Vendido</th>}{hayBajas && <th>De baja</th>}<th>En inventario</th><th>Última entrega</th></tr></thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.key}>
                    <td>{f.nombre}</td><td>{f.sub}</td>
                    <td className="amg-mono">{f.entregado}</td>
                    {hayVentas && <td className="amg-mono">{f.vendido || "-"}</td>}
                    {hayBajas && <td className="amg-mono">{f.baja || "-"}</td>}
                    <td className="amg-mono" style={{ fontWeight: 700, color: f.saldo > 0 ? undefined : "var(--text-faint)" }}>{f.saldo}</td>
                    <td><span className="amg-mono">{fmtDate(f.ultima.date)}</span> <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{f.ultima.consecutive || ""} · {f.ultima.quantity} und.{f.entregas > 1 ? ` · ${f.entregas} entregas` : ""}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>En inventario = lo entregado (sin entregas anuladas) menos lo vendido en Ventas y menos lo dado de baja (Inventario → Bajas de técnicos). El consumo en los trabajos no se registra, así que no se descuenta.</div>
        </>
      )}
    </div>
  );
}

function TecnicoPerfil({ db, techId, onBack }) {
  const L = useLookups(db);
  const tech = db.technicians.find((t) => t.id === techId);
  if (!tech) return <div>Técnico no encontrado. <button className="amg-btn" onClick={onBack}>Volver</button></div>;

  const expenses = db.expenses.filter((e) => e.technicianId === techId && e.status === "Activo").sort((a, b) => b.date.localeCompare(a.date));
  const now = new Date();
  const curMonthKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  const gastoMes = expenses.filter((e) => monthKey(e.date) === curMonthKey).reduce((s, e) => s + e.totalValue, 0);
  const gastoAnio = expenses.filter((e) => yearOf(e.date) === String(now.getFullYear())).reduce((s, e) => s + e.totalValue, 0);
  const gastoTotal = expenses.reduce((s, e) => s + e.totalValue, 0);

  const evol = useMemo(() => {
    const keys = last12MonthKeys();
    const m = Object.fromEntries(keys.map((k) => [k, 0]));
    expenses.forEach((e) => { const k = monthKey(e.date); if (k in m) m[k] += e.totalValue; });
    return keys.map((k) => ({ mes: monthLabel(k), valor: m[k] }));
  }, [expenses]);

  const porCategoria = useMemo(() => {
    const m = {};
    expenses.forEach((e) => { m[e.categoryId] = (m[e.categoryId] || 0) + e.totalValue; });
    return Object.entries(m).map(([id, val]) => ({ name: L.catById[id]?.name || id, value: val }));
  }, [expenses, L]);

  const herramientas = db.assets.filter((a) => a.technicianId === techId);
  const insumos = expenses.filter((e) => L.subById[e.subcategoryId]?.tipo === "consumible");
  const auxilios = expenses.filter((e) => L.catById[e.categoryId]?.name === "Transporte y movilidad" || L.catById[e.categoryId]?.name === "Comunicaciones");

  const vinipelSub = db.subcategories.find((s) => normalize(s.name) === "vinipel");
  const rollosVinipel = vinipelSub ? (db.stockMovements || []).filter((m) => m.type === "Entrega" && m.status !== "Anulado" && m.technicianId === techId && m.subcategoryId === vinipelSub.id).reduce((s, m) => s + m.quantity, 0) : 0;
  const trabajosVinipel = contarTrabajosVinipel((db.services || []).filter((s) => s.technicianId === techId), trabajoCuenta);
  const tasaVinipel = trabajosVinipel.total > 0 ? rollosVinipel / trabajosVinipel.total : null;

  return (
    <div>
      <button className="amg-btn" style={{ marginBottom: 14 }} onClick={onBack}>← Volver a técnicos</button>
      <div className="amg-card" style={{ padding: 18, marginBottom: 16, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{tech.name}</div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>{tech.code} · {tech.category || "Técnico de campo"} · {tech.city}{tech.department ? `, ${tech.department}` : ""} · {tech.type} · Ingreso {fmtDate(tech.entryDate)} ({antiguedadTexto(mesesEntre(tech.entryDate, todayISO()))}){tech.birthDate ? ` · Nacimiento ${fmtDate(tech.birthDate)}` : ""}</div>
          {(tech.familyContactName || tech.familyContactPhone) && <div className="amg-perfil-contacto" style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 2 }}>Contacto de emergencia: {[`${tech.familyContactName || "sin nombre"}${tech.familyContactRelationship ? ` (${tech.familyContactRelationship})` : ""}`, tech.familyContactPhone].filter(Boolean).join(" · ")}</div>}
        </div>
        <Badge text={tech.status} color={statusColor(tech.status)} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px,1fr))", gap: 12, marginBottom: 16 }}>
        <StatCard label="Gasto acumulado total" value={fmtCOP(gastoTotal)} accent />
        <StatCard label="Gasto del mes" value={fmtCOP(gastoMes)} />
        <StatCard label="Gasto del año" value={fmtCOP(gastoAnio)} />
        <StatCard label="Último gasto registrado" value={expenses[0] ? fmtDate(expenses[0].date) : "-"} sub={expenses[0] ? fmtCOP(expenses[0].totalValue) : ""} />
        {vinipelSub && (rollosVinipel > 0 || trabajosVinipel.total > 0) && (
          <StatCard label="Tasa de uso de vinipel" value={tasaVinipel === null ? "—" : `${tasaVinipel.toFixed(2)} rollos/trabajo`} sub={`${rollosVinipel} rollos · ${trabajosVinipel.total} desarmes, empaques y garantías`} />
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px,1fr))", gap: 14, marginBottom: 16 }}>
        <ChartPanel title="Gasto mensual del técnico (12 meses)">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={evol}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="mes" tick={{ fill: "#6B5D4D", fontSize: 10 }} /><YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => (v / 1000).toFixed(0) + "k"} />
              <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={{ background: "#F7F1E4", border: "1px solid #E3D8C4" }} /><Bar dataKey="valor" fill="#D98D34" radius={[3, 3, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="Distribución de gastos por categoría">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart><Pie data={porCategoria} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={(e) => e.name}>
              {porCategoria.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Pie><Tooltip formatter={(v) => fmtCOP(v)} contentStyle={{ background: "#F7F1E4", border: "1px solid #E3D8C4" }} /></PieChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>

      <InventarioPersona key={techId} db={db} techId={techId} />

      {herramientas.length > 0 && (
        <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Herramientas asignadas</div>
          <table className="amg-table"><thead><tr><th>Código</th><th>Tipo</th><th>Marca/Modelo</th><th>Entrega</th><th>Estado</th></tr></thead>
            <tbody>{herramientas.map((a) => <tr key={a.id}><td className="amg-mono">{a.code}</td><td>{a.type}</td><td>{a.brand} {a.model}</td><td>{fmtDate(a.deliveryDate)}</td><td><Badge text={a.status} color={statusColor(a.status)} /></td></tr>)}</tbody>
          </table>
        </div>
      )}

      <div className="amg-card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Historial cronológico de gastos</div>
        <div style={{ overflowX: "auto" }}>
          <table className="amg-table"><thead><tr><th>Fecha</th><th>Categoría</th><th>Subcategoría</th><th>Concepto</th><th>Cant.</th><th>Valor</th><th>Responsable</th></tr></thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}><td className="amg-mono">{fmtDate(e.date)}</td><td>{L.catById[e.categoryId]?.name}</td><td>{L.subById[e.subcategoryId]?.name}</td><td>{conceptOf(e, L)}</td><td className="amg-mono">{e.quantity}</td><td className="amg-mono">{fmtCOP(e.totalValue)}</td><td>{L.userById[e.responsibleUserId]?.name}</td></tr>
              ))}
              {expenses.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Sin movimientos registrados.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {insumos.length > 0 || auxilios.length > 0 ? (
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10 }}>
          Insumos entregados: {insumos.length} movimientos · Auxilios recibidos: {auxilios.length} movimientos
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================================
   TRABAJOS REALIZADOS (un producto trabajado por un técnico; para calcular
   tasas de uso de insumos, p. ej. vinipel)
============================================================================ */

// Un registro antiguo (sin Observación clasificada) sigue contando igual que
// siempre. Uno nuevo cuenta según la regla del negocio: Desarme/Empaque solo
// si quedó armado; N.A.N (no armado por novedad) siempre cuenta.
function trabajoCuenta(s) {
  if (s.asig && s.asig.anulada) return false; // registro anulado por el administrador
  // Un servicio cargado en Asignación solo cuenta cuando ya está realizado (los antiguos son "Realizado").
  if (s.estadoGestion && s.estadoGestion !== "Realizado") return false;
  if (s.asig && s.estadoExtreme === "No realizado") return false; // gestión cerrada por la auditoría de la causal, pero el trabajo no se hizo
  if (!s.observacionTrabajo) return true;
  if (s.observacionTrabajo === "N.A.N") return true;
  if (s.observacionTrabajo === "Desarme" || s.observacionTrabajo === "Empaque") return s.armado === "SI";
  return true;
}

/* ============================================================================
   MAESTROS (tablas de apoyo editables; por ahora solo Causales)
============================================================================ */

const cleanCausalName = (s) => (s || "").trim().replace(/\s+/g, " ").toUpperCase();

function Maestros({ db, persist, addAudit, session, permisos, setPermisos }) {
  const [tabla, setTabla] = useState("causales");
  const TABLAS = [
    { key: "causales", label: "Causales" },
    { key: "zonas", label: "Barrios y zonas equivalentes" },
    { key: "productos", label: "Productos de armado" },
    { key: "coordinadores", label: "Coordinadores" },
    { key: "almacenes", label: "Almacenes" },
    { key: "tv", label: "Instalación de TV" },
    { key: "auxilio", label: "Auxilio de movilidad" },
    { key: "viaticos", label: "Viáticos por municipio" },
    { key: "cumpleanos", label: "Bono de cumpleaños" },
    { key: "monitoreos", label: "Monitoreos" },
    { key: "cambio", label: "Cambio de técnico" },
    { key: "informejamar", label: "Informe de cierre" },
    { key: "gestiones", label: "Llamadas y gestiones" },
    { key: "ganancia", label: "Ganancia de ventas" },
    { key: "tarifas", label: "Tarifas particulares" },
    { key: "permisos", label: "Permisos por rol" },
  ];
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap" }}>
        {TABLAS.map((t) => <div key={t.key} className={`amg-tab ${tabla === t.key ? "active" : ""}`} onClick={() => setTabla(t.key)}>{t.label}</div>)}
      </div>
      {tabla === "gestiones" && <MaestroHorasGestion db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "ganancia" && <MaestroGananciaVentas db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "tarifas" && <MaestroTarifasParticulares db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
      {tabla === "coordinadores" && <MaestroCoordinadores db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "almacenes" && <MaestroAlmacenes db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "tv" && <TVConfiguracion db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
      {tabla === "monitoreos" && <MonitoreosConfig db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
      {tabla === "auxilio" && <MaestroAuxilioMovilidad db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "permisos" && <PermisosRoles items={NAV_ITEMS} groups={NAV_GROUPS} externas={EXTERNAS} config={permisos} onSaved={setPermisos} db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "viaticos" && <MaestroViaticos db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "cumpleanos" && <MaestroCumpleanos db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "cambio" && <MaestroCambioTecnico db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "informejamar" && <MaestroInformeJamar db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
      {tabla === "causales" && <MaestroCausalesParticulares db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "causales" && <MaestroCausales db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "zonas" && <MaestroZonasBarrios db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tabla === "productos" && <MaestroProductosArmado db={db} persist={persist} addAudit={addAudit} session={session} />}
    </div>
  );
}

// Matriz del auxilio de movilidad por pico y placa: valor por día según el departamento donde se trabajó y el tipo de contrato.
// La usa el reporte de Pico y placa (Reportes) para calcular cuánto se paga.
function MaestroAuxilioMovilidad({ db, persist, addAudit, session }) {
  const isAdmin = session.role === "admin";
  const [cfg, setCfg] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [nuevoDepto, setNuevoDepto] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { loadAuxilio().then(setCfg).catch((e) => { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); setCfg(AUXILIO_DEFAULT); }); }, []);
  // Ciudades que se pueden elegir por departamento: la lista de Colombia + las que ya llegaron en servicios y en Personal (sin repetir).
  const ciudadesPorDepto = useMemo(() => {
    const m = new Map(); // depto plano -> Map(ciudad plana -> nombre)
    const poner = (dep, c) => {
      if (!dep || !c) return;
      const k = planoAux(dep); const mm = m.get(k) || new Map();
      const kc = planoAux(c);
      if (!mm.has(kc)) mm.set(kc, String(c).trim());
      m.set(k, mm);
    };
    Object.entries(CITIES_BY_DEPARTMENT).forEach(([d, cs]) => cs.forEach((c) => poner(d, c)));
    db.technicians.forEach((t) => poner(t.department, t.city));
    (db.services || []).forEach((s) => poner(s.departamentoExterno, s.ciudadExterna));
    return m;
  }, [db.technicians, db.services]);
  if (!cfg) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const matriz = cfg.matriz || {};
  const filas = Object.keys(matriz);
  const nombreDe = (k) => DEPARTAMENTOS_CO.find((d) => planoAux(d) === k) || k;
  const cambiar = (nueva) => { setCfg({ ...cfg, matriz: nueva }); setDirty(true); setMsg(""); setError(""); };
  const setValor = (dep, contrato, v) => cambiar({ ...matriz, [dep]: { ...matriz[dep], [planoAux(contrato)]: v === "" ? "" : Number(v) } });
  const todos = (dep, v) => cambiar({ ...matriz, [dep]: Object.fromEntries(CONTRATOS.map((c) => [planoAux(c), v === "" ? "" : Number(v)])) });
  const quitar = (dep) => {
    const { [dep]: _x, ...resto } = matriz;
    const { [dep]: _y, ...restoPyP } = cfg.pyp || {};
    setCfg({ ...cfg, matriz: resto, pyp: restoPyP }); setDirty(true); setMsg(""); setError("");
  };
  const agregar = () => {
    const k = planoAux(nuevoDepto);
    if (!nuevoDepto || matriz[k]) return;
    setCfg({ ...cfg, matriz: { ...matriz, [k]: {} }, pyp: { ...pyp, [k]: pyp[k] || { modo: "solo", ciudades: [] } } });
    setDirty(true); setMsg(""); setError(""); setNuevoDepto("");
  };
  // Ciudades con pico y placa de cada departamento.
  const pyp = cfg.pyp || {};
  const setPyP = (dep, parte) => { setCfg({ ...cfg, pyp: { ...pyp, [dep]: { modo: "solo", ciudades: [], ...(pyp[dep] || {}), ...parte } } }); setDirty(true); setMsg(""); setError(""); };
  const ciudadesDe = (dep) => Array.from((ciudadesPorDepto.get(dep) || new Map()).values()).sort((a, b) => a.localeCompare(b, "es"));
  const setAlmacen = (v) => { setCfg({ ...cfg, almacen: v === "" ? "" : Number(v) }); setDirty(true); setMsg(""); setError(""); };
  const guardar = async () => {
    setError("");
    try {
      const limpia = Object.fromEntries(Object.entries(matriz).map(([d, fila]) => [d, Object.fromEntries(Object.entries(fila).filter(([, v]) => v !== "" && v !== null && v !== undefined))]));
      const nuevo = { ...cfg, matriz: limpia, pyp };
      await saveAuxilio(nuevo, session.id);
      setCfg(nuevo); setDirty(false); setMsg("Matriz guardada para todo el equipo.");
      persist(addAudit(db, { userId: session.id, action: "Cambio de la matriz de auxilio de movilidad", record: "auxilio_movilidad", oldValue: "-", newValue: `${Object.keys(limpia).length} departamentos` }));
    } catch (e) { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); }
  };
  const disponibles = DEPARTAMENTOS_CO.filter((d) => !matriz[planoAux(d)]);

  return (
    <div style={{ maxWidth: 820 }}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        Valor del <b>auxilio de movilidad</b> que se paga por cada día de pico y placa, según el <b>departamento donde se trabajó</b> y el <b>tipo de contrato</b> del técnico (Personal). El reporte <b>Reportes → Pico y placa por día</b> usa esta matriz para calcular cuánto se paga. Una celda vacía significa que no hay valor configurado.
      </div>
      {msg && <div className="amg-alert" style={{ marginBottom: 12, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={14} /> {msg}</div>}
      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}</div>}
      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 12 }}>
        <table className="amg-table">
          <thead><tr><th>Departamento</th>{CONTRATOS.map((c) => <th key={c}>{c} ($)</th>)}<th>Mismo valor para todos ($)</th><th></th></tr></thead>
          <tbody>
            {filas.map((dep) => (
              <tr key={dep}>
                <td><b>{nombreDe(dep)}</b></td>
                {CONTRATOS.map((c) => (
                  <td key={c}><input type="number" min="0" className="amg-input amg-mono" style={{ width: 120 }} disabled={!isAdmin} value={matriz[dep][planoAux(c)] ?? ""} onChange={(e) => setValor(dep, c, e.target.value)} placeholder="-" /></td>
                ))}
                <td><input type="number" min="0" className="amg-input amg-mono" style={{ width: 120 }} disabled={!isAdmin} placeholder="Aplicar a todos" onChange={(e) => { if (e.target.value !== "") { todos(dep, e.target.value); e.target.value = ""; } }} /></td>
                <td>{isAdmin && <button className="amg-btn ghost" style={{ padding: 4 }} title="Quitar este departamento de la matriz" onClick={() => quitar(dep)}><X size={13} /></button>}</td>
              </tr>
            ))}
            {filas.length === 0 && <tr><td colSpan={CONTRATOS.length + 3} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Aún no hay departamentos. Agrega el primero abajo.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 13 }}>Armado en almacén en día de pico y placa</b>
        <input type="number" min="0" className="amg-input amg-mono" style={{ width: 130 }} disabled={!isAdmin} value={cfg.almacen ?? ""} onChange={(e) => setAlmacen(e.target.value)} placeholder="20000" /> $
        <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Valor fijo por día (sin importar el departamento ni el contrato) para quien arma en almacén un día que es su pico y placa. Se paga al día siguiente de armar. Si ese día también tuvo ruta en una ciudad con pico y placa, se paga el mayor de los dos.</span>
      </div>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", margin: "18px 0 8px", lineHeight: 1.6 }}>
        <b>Ciudades con pico y placa</b> de cada departamento. El reporte solo cuenta (y paga) a quien trabajó en una de estas ciudades. Elige <b>"Solo estas ciudades"</b> o <b>"Todas menos estas"</b> (ej. Atlántico: todas menos Barranquilla, así Soledad y los demás municipios sí cuentan). Separa las ciudades con coma.
      </div>
      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 12 }}>
        <table className="amg-table">
          <thead><tr><th>Departamento</th><th>Regla</th><th>Ciudades</th></tr></thead>
          <tbody>
            {filas.map((dep) => (
              <tr key={dep}>
                <td><b>{nombreDe(dep)}</b></td>
                <td><select className="amg-select" style={{ width: 190 }} disabled={!isAdmin} value={(pyp[dep] && pyp[dep].modo) || "solo"} onChange={(e) => setPyP(dep, { modo: e.target.value })}><option value="solo">Solo estas ciudades</option><option value="todas_menos">Todas menos estas</option></select></td>
                <td style={{ minWidth: 300 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    {((pyp[dep] && pyp[dep].ciudades) || []).map((c) => (
                      <span key={c} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 12, background: "var(--bg-elev, rgba(127,127,127,0.12))", border: "1px solid var(--border)", fontSize: 12.5 }}>
                        {c}{isAdmin && <button className="amg-btn ghost" style={{ padding: 0, lineHeight: 1 }} title="Quitar" onClick={() => setPyP(dep, { ciudades: pyp[dep].ciudades.filter((x) => x !== c) })}><X size={12} /></button>}
                      </span>
                    ))}
                    {((pyp[dep] && pyp[dep].ciudades) || []).length === 0 && <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{(pyp[dep] && pyp[dep].modo) === "todas_menos" ? "Ninguna exceptuada" : "Ninguna ciudad con pico y placa"}</span>}
                    {isAdmin && (
                      <select className="amg-select" style={{ width: 200 }} value="" onChange={(e) => { if (e.target.value) setPyP(dep, { ciudades: [...((pyp[dep] && pyp[dep].ciudades) || []), e.target.value] }); }}>
                        <option value="">{(pyp[dep] && pyp[dep].modo) === "todas_menos" ? "+ Ciudad sin pico y placa..." : "+ Ciudad con pico y placa..."}</option>
                        {ciudadesDe(dep).filter((c) => !((pyp[dep] && pyp[dep].ciudades) || []).some((x) => planoAux(x) === planoAux(c))).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isAdmin && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
          <select className="amg-select" style={{ width: 240 }} value={nuevoDepto} onChange={(e) => setNuevoDepto(e.target.value)}><option value="">Agregar otro departamento...</option>{disponibles.map((d) => <option key={d} value={d}>{d}</option>)}</select>
          <button className="amg-btn" disabled={!nuevoDepto} onClick={agregar}><Plus size={14} /> Agregar departamento</button>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="amg-btn primary" disabled={!isAdmin || !dirty} onClick={guardar}><Check size={14} /> Guardar matriz</button>
        <button className="amg-btn" disabled={!isAdmin} onClick={() => { setCfg(AUXILIO_DEFAULT); setDirty(true); setMsg(""); }}>Restablecer los valores iniciales</button>
        {dirty && <span style={{ fontSize: 12, color: "var(--accent)" }}>Hay cambios sin guardar.</span>}
        {!isAdmin && <span style={{ fontSize: 12, color: "var(--text-faint)" }}>Solo el administrador puede modificar la matriz.</span>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10 }}>Valores iniciales: Antioquia $30.000 (Biver y Temporal) y $70.000 (Producción); Bolívar $30.000 y Santander $50.000 para todos los contratos; Atlántico por definir.</div>
    </div>
  );
}

// Almacenes donde se arman productos (Armados en almacén). Cada almacén pertenece a un cliente (ej. JAMAR): los usuarios de ese cliente
// solo ven sus almacenes y sus solicitudes. Se pueden crear a mano o cargar desde Excel (Nombre, Ciudad, Departamento, Contacto, Teléfono).
function MaestroAlmacenes({ db, persist, addAudit, session }) {
  const [reloadSignal, setReloadSignal] = useState(0);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const common = { db, persist, addAudit, session, reloadSignal };
  // Departamento, ciudad y barrio salen del maestro de zonas: así las unidades pendientes de las solicitudes entran a Asignación bien ubicadas.
  const [geo, setGeo] = useState(null);
  useEffect(() => { loadAsignacionMasters().then((m) => setGeo(listasGeo(m))).catch(() => {}); }, []);
  const regionDe = (f) => (geo && (geo.deptos.find((d) => d.name === f.department) || {}).region);
  const fields = [
    { key: "client", label: "Cliente (empresa)", required: true, upper: true }, { key: "name", label: "Nombre del almacén", required: true, upper: true },
    { key: "department", label: "Departamento (del maestro de zonas)", type: "select", resets: ["city", "neighborhood"], options: () => (geo ? geo.deptos.map((d) => d.name) : []) },
    { key: "city", label: "Ciudad", type: "select", resets: ["neighborhood"], options: (f) => (geo && regionDe(f) != null ? geo.ciudades(regionDe(f)) : []) },
    { key: "neighborhood", label: "Barrio (si la ciudad tiene barrios)", type: "select", options: (f) => (geo && regionDe(f) != null && f.city ? geo.barrios(regionDe(f), f.city) : []) },
    { key: "address", label: "Dirección del almacén" },
    { key: "contact_name", label: "Administrador / contacto" }, { key: "contact_phone", label: "Teléfono del contacto" },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activo" },
  ];
  const importar = async (file) => {
    if (!file) return;
    setBusy(true); setError(""); setMsg("");
    try {
      const { filas } = parseAlmacenes(await file.arrayBuffer());
      if (!filas.length) throw new Error("No encontré almacenes: el archivo necesita una columna NOMBRE (o ALMACEN).");
      await maestrosApi.upsertInBatches("warehouses", filas, "client,name");
      persist(addAudit(db, { userId: session.id, action: "Importación de almacenes", record: "warehouses", oldValue: "-", newValue: `${filas.length} almacenes` }));
      // Los que no coinciden con el maestro de zonas se cargan igual, pero sus unidades no podrían entrar a Asignación hasta corregirlos.
      const sinZona = geo ? almacenesSinZona(filas, geo) : [];
      setMsg(`${filas.length} almacén(es) cargados o actualizados.${sinZona.length ? ` Atención: ${sinZona.length} tienen un departamento, ciudad o barrio que no coincide con el maestro de zonas (${sinZona.slice(0, 5).map((w) => w.name).join(", ")}${sinZona.length > 5 ? "…" : ""}); corrígelos con el lápiz para que entren a Asignación.` : ""}`);
      setReloadSignal((n) => n + 1);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: "var(--text-faint)", maxWidth: 680 }}>Almacenes donde se arman productos. Cada uno pertenece a un cliente; los usuarios de ese cliente solo ven sus almacenes y sus solicitudes.</div>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="amg-btn" onClick={() => descargarPlantilla(plantillaAlmacenes(), "Plantilla_Almacenes.xlsx")}><Download size={14} /> Plantilla de muestra</button>
          <label className="amg-btn" style={{ cursor: busy ? "wait" : "pointer" }}><Upload size={14} /> {busy ? "Cargando..." : "Importar desde Excel"}
            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={(e) => { importar(e.target.files[0]); e.target.value = ""; }} /></label>
        </span>
      </div>
      {msg && <div className="amg-alert" style={{ marginBottom: 12, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={14} /> {msg}</div>}
      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}</div>}
      <MaestroLista {...common} key="almacenes" entity="almacén" table="warehouses" orderBy="name" hasActive newLabel="Nuevo almacén" defaults={{ client: "JAMAR" }}
        searchCols={["name", "city", "client"]} searchPlaceholder="Buscar almacén, ciudad o cliente..." fields={fields} rowLabel={(r) => `${r.client} · ${r.name}`}
        filtersDef={[{ key: "active", label: "Todos los estados", options: [{ value: "true", label: "Activos" }, { value: "false", label: "Inactivos" }] }]}
        columns={[{ label: "Cliente", key: "client" }, { label: "Almacén", key: "name" }, { label: "Departamento", key: "department" }, { label: "Ciudad", key: "city" }, { label: "Barrio", key: "neighborhood" }, { label: "Contacto", key: "contact_name" }, { label: "Teléfono", key: "contact_phone", mono: true }]} />
    </div>
  );
}

// Coordinadores responsables por departamento. Al guardar, el campo Coordinador de Personal se llena solo (allá es de solo lectura).
function MaestroCoordinadores({ db, persist, addAudit, session }) {
  const [cfg, setCfg] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoDepto, setNuevoDepto] = useState("");
  const [quitar, setQuitar] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = session.role === "admin";

  useEffect(() => {
    loadCoordinadores().then(({ guardado, cfg: c }) => {
      if (!guardado) { // primera vez: se sugiere lo que ya está en Personal; no se guarda hasta pulsar Guardar
        const sug = sugerirAsignaciones(db.technicians, c);
        setCfg({ ...c, asignaciones: sug }); setDirty(sug.length > 0);
      } else setCfg(c);
    }).catch((e) => { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); setCfg(COORDINADORES_DEFAULT); });
  }, []);
  if (!cfg) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const change = (next) => { setCfg(next); setDirty(true); setMsg(""); setError(""); };
  const campo = db.technicians.filter((t) => (t.category || "Técnico de campo") !== "Administrativo");
  // Filas: departamentos con personas en Personal + los que ya estén configurados.
  const filas = (() => {
    const m = new Map();
    campo.forEach((t) => { if (!t.department) return; const k = llaveDepto(t.department); const e = m.get(k) || { k, nombre: t.department, personas: [] }; e.personas.push(t); m.set(k, e); });
    (cfg.asignaciones || []).forEach((a) => { const k = llaveDepto(a.depto); if (!m.has(k)) m.set(k, { k, nombre: a.depto, personas: [] }); });
    return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  })();
  const coordDeFila = (f) => { const a = (cfg.asignaciones || []).find((x) => llaveDepto(x.depto) === f.k); return a ? a.coordinadorId : ""; };
  const activos = (cfg.coordinadores || []).filter((c) => c.activo !== false);
  const setAsignacion = (f, id) => {
    const resto = (cfg.asignaciones || []).filter((x) => llaveDepto(x.depto) !== f.k);
    change({ ...cfg, asignaciones: [...resto, { depto: f.nombre, coordinadorId: id }] });
  };

  const agregarCoord = () => {
    const nombre = nuevoNombre.trim().replace(/\s+/g, " ").toUpperCase();
    if (!nombre) return;
    if ((cfg.coordinadores || []).some((c) => llaveDepto(c.nombre) === llaveDepto(nombre))) { setError("Ese coordinador ya está en la lista."); return; }
    change({ ...cfg, coordinadores: [...(cfg.coordinadores || []), { id: uid("coord"), nombre, activo: true }] });
    setNuevoNombre("");
  };
  const quitarCoord = (c) => {
    change({ ...cfg, coordinadores: cfg.coordinadores.filter((x) => x.id !== c.id), asignaciones: (cfg.asignaciones || []).map((a) => (a.coordinadorId === c.id ? { ...a, coordinadorId: "" } : a)) });
    setQuitar(null);
  };
  const agregarDepto = () => {
    if (!nuevoDepto) return;
    if (!filas.some((f) => f.k === llaveDepto(nuevoDepto))) change({ ...cfg, asignaciones: [...(cfg.asignaciones || []), { depto: nuevoDepto, coordinadorId: "" }] });
    setNuevoDepto("");
  };

  const guardar = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      await saveCoordinadores(cfg, session.id);
      const { technicians, cambios } = aplicarCoordinadores(db.technicians, cfg);
      let next = { ...db, technicians };
      next = addAudit(next, { userId: session.id, action: "Configuración de coordinadores por departamento", record: "coordinadores", oldValue: "-", newValue: `${(cfg.asignaciones || []).filter((a) => a.coordinadorId).length} departamentos con coordinador · ${cambios} personas actualizadas en Personal` });
      const ok = await persist(next);
      if (ok === false) setError("La configuración quedó guardada, pero no se pudo actualizar Personal. Pulsa Guardar otra vez.");
      else { setDirty(false); setMsg(`Guardado para todo el equipo. ${cambios ? `Se actualizó el coordinador de ${cambios} persona(s) en Personal.` : "Personal ya estaba al día."}`); }
    } catch (e) { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); }
    setBusy(false);
  };

  const usadoPor = (c) => (cfg.asignaciones || []).filter((a) => a.coordinadorId === c.id).length;
  const disponiblesDepto = DEPARTAMENTOS_CO.filter((d) => !filas.some((f) => f.k === llaveDepto(d)));

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        Define qué coordinador responde por cada departamento. Al guardar, el campo <b>Coordinador</b> de cada persona de campo en <b>Personal</b> se llena solo según su departamento y allá queda de solo lectura. Lo usan los reportes de avance de auditoría por coordinador.
      </div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}</div>}
      {msg && <div className="amg-alert" style={{ marginBottom: 12, background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={14} /> {msg}</div>}

      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Coordinadores</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {(cfg.coordinadores || []).map((c) => (
            <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", border: "1px solid var(--border)", borderRadius: 16, fontSize: 13 }}>
              {c.nombre} <span style={{ color: "var(--text-faint)", fontSize: 11.5 }}>{usadoPor(c)} depto.</span>
              {isAdmin && <button className="amg-btn ghost" style={{ padding: 2 }} title="Quitar de la lista" onClick={() => (usadoPor(c) ? setQuitar(c) : quitarCoord(c))}><X size={12} /></button>}
            </span>
          ))}
          {(cfg.coordinadores || []).length === 0 && <span style={{ color: "var(--text-faint)", fontSize: 13 }}>Aún no hay coordinadores.</span>}
        </div>
        {isAdmin && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input className="amg-input" style={{ width: 260 }} placeholder="Nombre del coordinador" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && agregarCoord()} />
            <button className="amg-btn" onClick={agregarCoord}><Plus size={14} /> Agregar coordinador</button>
          </div>
        )}
      </div>

      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 14 }}>
        <table className="amg-table">
          <thead><tr><th>Departamento</th><th>Personas</th><th>Coordinador responsable</th><th>En Personal</th></tr></thead>
          <tbody>
            {filas.map((f) => {
              const id = coordDeFila(f);
              const nombre = (cfg.coordinadores || []).find((c) => c.id === id)?.nombre || "";
              const pend = nombre ? f.personas.filter((t) => (t.coordinator || "") !== nombre).length : 0;
              return (
                <tr key={f.k}>
                  <td>{f.nombre}</td>
                  <td className="amg-mono">{f.personas.length}</td>
                  <td>
                    <select className="amg-select" style={{ width: 240 }} disabled={!isAdmin} value={id} onChange={(e) => setAsignacion(f, e.target.value)}>
                      <option value="">— Sin coordinador</option>
                      {activos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                  </td>
                  <td style={{ fontSize: 12, color: pend ? "var(--accent)" : "var(--text-faint)" }}>{!nombre ? "-" : pend ? `${pend} por actualizar al guardar` : f.personas.length ? "Al día" : "-"}</td>
                </tr>
              );
            })}
            {filas.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay departamentos todavía. Agrega el primero abajo.</td></tr>}
          </tbody>
        </table>
      </div>

      {isAdmin && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
          <select className="amg-select" style={{ width: 240 }} value={nuevoDepto} onChange={(e) => setNuevoDepto(e.target.value)}>
            <option value="">Agregar otro departamento...</option>
            {disponiblesDepto.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <button className="amg-btn" disabled={!nuevoDepto} onClick={agregarDepto}><Plus size={14} /> Agregar departamento</button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="amg-btn primary" disabled={!isAdmin || !dirty || busy} onClick={guardar}><Check size={14} /> {busy ? "Guardando..." : "Guardar y actualizar Personal"}</button>
        {dirty && <span style={{ fontSize: 12, color: "var(--accent)" }}>Hay cambios sin guardar.</span>}
        {!isAdmin && <span style={{ fontSize: 12, color: "var(--text-faint)" }}>Solo el administrador puede modificar esta tabla.</span>}
      </div>

      {quitar && (
        <ConfirmModal title="Quitar coordinador" message={`${quitar.nombre} está asignado a ${usadoPor(quitar)} departamento(s). Si lo quitas, esos departamentos quedarán sin coordinador en esta tabla (las personas conservan el último valor hasta que asignes otro). ¿Quitarlo?`}
          confirmLabel="Quitar" danger onConfirm={() => quitarCoord(quitar)} onClose={() => setQuitar(null)} />
      )}
    </div>
  );
}

// Destinatarios y texto del correo del "Cambio de técnico" (paso 3 de Asignación). Se guarda para todo el equipo.
function MaestroCambioTecnico({ db, persist, addAudit, session }) {
  const [cfg, setCfg] = useState(null);
  const [nuevo, setNuevo] = useState({ nombre: "", correo: "", tipo: "Para" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { loadChangeEmailConfig().then(setCfg).catch((e) => { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); setCfg(CAMBIO_EMAIL_DEFAULT); }); }, []);
  if (!cfg) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const valido = (c) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(c || "").trim());
  const change = (next) => { setCfg(next); setDirty(true); setMsg(""); };
  const setDest = (id, patch) => change({ ...cfg, destinatarios: cfg.destinatarios.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const agregar = () => {
    const correo = nuevo.correo.trim().toLowerCase();
    if (!valido(correo)) { setError("Escribe un correo válido."); return; }
    if (cfg.destinatarios.some((d) => d.correo.toLowerCase() === correo)) { setError("Ese correo ya está en la lista."); return; }
    setError("");
    change({ ...cfg, destinatarios: [...cfg.destinatarios, { id: uid("dst"), nombre: nuevo.nombre.trim(), correo, tipo: nuevo.tipo, activo: true }] });
    setNuevo({ nombre: "", correo: "", tipo: nuevo.tipo });
  };
  const guardar = async () => {
    const malos = cfg.destinatarios.filter((d) => !valido(d.correo));
    if (malos.length) { setError(`Hay correos inválidos: ${malos.map((d) => d.correo || "(vacío)").join(", ")}`); return; }
    setError("");
    try {
      await saveChangeEmailConfig(cfg, session.id);
      persist(addAudit(db, { userId: session.id, action: "Cambio de destinatarios (Cambio de técnico)", record: "cambio_tecnico_email", oldValue: "-", newValue: `${cfg.destinatarios.filter((d) => d.activo !== false).length} destinatarios activos` }));
      setDirty(false); setMsg("Guardado para todo el equipo.");
    } catch (e) { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); }
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12, lineHeight: 1.6 }}>
        Personas a las que se envía el Excel de <b>Cambio de técnico</b>. En el paso 3 de Asignación, el botón "Cambio de técnico" descarga el Excel y abre el correo ya redactado con estos destinatarios; solo adjuntas el archivo.
      </div>
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}

      <div className="amg-card" style={{ overflowX: "auto", marginBottom: 12 }}>
        <table className="amg-table">
          <thead><tr><th>Nombre</th><th>Correo</th><th>Envío</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {cfg.destinatarios.map((d) => (
              <tr key={d.id} style={d.activo === false ? { opacity: 0.55 } : undefined}>
                <td><input className="amg-input" style={{ padding: "4px 6px" }} value={d.nombre} onChange={(e) => setDest(d.id, { nombre: e.target.value })} /></td>
                <td><input className="amg-input" style={{ padding: "4px 6px", borderColor: valido(d.correo) ? undefined : "var(--red)" }} value={d.correo} onChange={(e) => setDest(d.id, { correo: e.target.value })} /></td>
                <td><select className="amg-select" style={{ width: 90 }} value={d.tipo || "Para"} onChange={(e) => setDest(d.id, { tipo: e.target.value })}><option>Para</option><option>CC</option></select></td>
                <td><Badge text={d.activo === false ? "Inactivo" : "Activo"} color={d.activo === false ? "gray" : "green"} /></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title={d.activo === false ? "Reactivar" : "Inactivar (deja de recibir el correo)"} onClick={() => setDest(d.id, { activo: d.activo === false })}>{d.activo === false ? <RotateCcw size={13} color="var(--green)" /> : <Ban size={13} color="var(--red)" />}</button>
                  <button className="amg-btn ghost" style={{ padding: 4, fontSize: 11 }} title="Quitar de la lista" onClick={() => change({ ...cfg, destinatarios: cfg.destinatarios.filter((x) => x.id !== d.id) })}>Quitar</button>
                </td>
              </tr>
            ))}
            {cfg.destinatarios.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>Aún no hay destinatarios. Agrega el primero abajo.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input className="amg-input" style={{ width: 200 }} placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
        <input className="amg-input" style={{ width: 260 }} placeholder="correo@empresa.com" value={nuevo.correo} onChange={(e) => setNuevo({ ...nuevo, correo: e.target.value })} onKeyDown={(e) => e.key === "Enter" && agregar()} />
        <select className="amg-select" style={{ width: 90 }} value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value })}><option>Para</option><option>CC</option></select>
        <button className="amg-btn" onClick={agregar}><Plus size={14} /> Agregar</button>
      </div>

      <div className="amg-card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Texto del correo</div>
        <label className="amg-label">Asunto</label>
        <input className="amg-input" value={cfg.asunto} onChange={(e) => change({ ...cfg, asunto: e.target.value })} style={{ marginBottom: 10 }} />
        <label className="amg-label">Mensaje</label>
        <textarea className="amg-textarea" rows={6} value={cfg.mensaje} onChange={(e) => change({ ...cfg, mensaje: e.target.value })} />
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Se reemplazan solos: <code>{"{fecha}"}</code> (fecha programada), <code>{"{asignados}"}</code> (servicios asignados) y <code>{"{devueltos}"}</code> (servicios devueltos). Antes de abrir el correo se puede editar el texto.</div>
      </div>

      <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
        <button className="amg-btn primary" disabled={!dirty} onClick={guardar}><Check size={14} /> Guardar</button>
        {dirty && <span style={{ fontSize: 12, color: "var(--accent)" }}>Hay cambios sin guardar.</span>}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
   Maestros de Asignación (zonas, barrios, productos de armado, complejidad).
   Son tablas grandes: se consultan por páginas directamente en Supabase.
---------------------------------------------------------------------------- */

const SQL_ASIGNACION_AVISO = "Si es la primera vez, falta correr en Supabase el SQL de Asignación (archivos sql/14 y sql/15).";

function buildMaestroPayload(fields, f) {
  const o = {};
  fields.forEach((fd) => {
    if (fd.soloVista) return; // se muestra en el formulario pero no es una columna: no se guarda
    let v = fd.computed ? fd.computed(f) : (fd.showIf && !fd.showIf(f) ? null : f[fd.key]); // `computed`: campo que se calcula solo a partir de los demás; `showIf`: campo que solo aplica en ciertos casos (si no aplica, se guarda vacío)
    if (fd.type === "number") v = v === "" || v === null || v === undefined ? null : Number(v);
    else if (fd.type === "check") v = !!v;
    else { v = (v ?? "").toString().trim(); if (fd.upper) v = v.toUpperCase(); if (v === "") v = null; }
    o[fd.key] = v;
  });
  return o;
}

// Buscador de zona equivalente que consulta Supabase mientras se escribe (son más de 4.000).
function ZonaPicker({ value, valueName, onPick, onClear, placeholder }) {
  const [q, setQ] = useState(valueName || "");
  const [res, setRes] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setRes([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => {
      maestrosApi.listPage("geo_zones", { select: "id,name,region,zone_type", search: q, searchCols: ["name"], pageSize: 12 })
        .then((r) => { if (alive) setRes(r.rows); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open]);
  return (
    <div style={{ position: "relative" }}>
      <input className="amg-input" value={q} placeholder={placeholder || "Escribe para buscar la zona (mín. 2 letras)..."} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {value && (
        <div style={{ fontSize: 11, color: "var(--green)", marginTop: 2 }}>
          Zona elegida ✓ {onClear && <span style={{ color: "var(--red)", cursor: "pointer", marginLeft: 8 }} onClick={() => { setQ(""); onClear(); }}>Quitar</span>}
        </div>
      )}
      {open && res.length > 0 && (
        <div className="amg-searchselect-panel" style={{ position: "absolute", left: 0, right: 0, zIndex: 20 }}>
          {res.map((z) => (
            <div key={z.id} className="amg-searchselect-opt" onClick={() => { setQ(z.name); setOpen(false); onPick(z); }}>
              <div>{z.name}</div><div style={{ fontSize: 11, color: "var(--text-faint)" }}>Región {z.region ?? "-"} · {z.zone_type || "-"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MaestroFormModal({ title, fields, initial, locked, onSave, onClose }) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const payload = buildMaestroPayload(fields, f);
    const falta = fields.find((fd) => fd.required && (payload[fd.key] === null || payload[fd.key] === ""));
    if (falta) { setErr(`Falta: ${falta.label}`); return; }
    setBusy(true); setErr("");
    try { await onSave(payload); } catch (e) { setErr(/duplicate|unique/i.test(e.message) ? "Ya existe un registro con esos datos." : e.message); setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} width={640}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={busy} onClick={submit}>{busy ? "Guardando..." : "Guardar"}</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {fields.map((fd) => (
          (fd.showIf && !fd.showIf(f)) ? null : <div key={fd.key} style={fd.wide ? { gridColumn: "1 / -1" } : undefined}>
            <label className="amg-label">{fd.label}{fd.required ? " *" : ""}</label>
            {fd.type === "select" ? (
              // `options` puede ser una función de lo ya escrito en el formulario (listas dependientes); `resets` limpia campos que dependen de este.
              <select className="amg-select" value={f[fd.key] ?? ""} onChange={(e) => setF({ ...f, [fd.key]: e.target.value, ...Object.fromEntries((fd.resets || []).map((k) => [k, ""])) })}>
                <option value="">Seleccionar...</option>
                {(typeof fd.options === "function" ? fd.options(f) : fd.options).map((o) => <option key={o} value={o}>{o}</option>)}
                {f[fd.key] && !(typeof fd.options === "function" ? fd.options(f) : fd.options).map(String).includes(String(f[fd.key])) && <option value={f[fd.key]}>{f[fd.key]} (no está en el maestro)</option>}
              </select>
            ) : fd.type === "check" ? (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, paddingTop: 6 }}>
                <input type="checkbox" checked={!!f[fd.key]} onChange={(e) => setF({ ...f, [fd.key]: e.target.checked })} /> {fd.checkLabel || "Sí"}
              </label>
            ) : fd.type === "zone" ? (
              <ZonaPicker value={f[fd.key]} valueName={f.zoneName} onPick={(z) => setF({ ...f, [fd.key]: z.id, zoneName: z.name, region: f.region ?? z.region, zone_type: f.zone_type || z.zone_type })} />
            ) : (
              <input className="amg-input" type={fd.type === "number" ? "number" : "text"} step={fd.type === "number" ? "any" : undefined}
                disabled={(locked && fd.lockedOnEdit) || !!fd.computed} style={fd.computed ? { background: "var(--panel)", color: "var(--text-dim)" } : undefined}
                value={fd.computed ? (fd.computed(f) ?? "") : (f[fd.key] ?? "")} onChange={(e) => setF({ ...f, [fd.key]: e.target.value })} />
            )}
          </div>
        ))}
      </div>
      {err && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {err}</div>}
    </Modal>
  );
}

// Lista paginada de una tabla de maestros: búsqueda, filtros, crear, editar y activar/inactivar.
// Valor del viático por departamento y municipio (Maestros → Viáticos por municipio). La lista inicial viene del SQL 43; se edita aquí.
function MaestroViaticos({ db, persist, addAudit, session }) {
  const common = { db, persist, addAudit, session };
  const DEPARTAMENTOS = ["ANTIOQUIA", "ATLANTICO", "BOLIVAR", "CORDOBA", "CUNDINAMARCA", "MAGDALENA", "SANTANDER", "SUCRE", "TOLIMA"];
  const fields = [
    { key: "department", label: "Departamento", required: true, upper: true },
    { key: "kind", label: "Tipo", type: "select", options: ["MUNICIPIO", "BARRIO"], required: true },
    { key: "municipality", label: "Municipio o barrio", required: true, upper: true },
    { key: "parent_city", label: "Municipio al que pertenece el barrio (opcional)", upper: true, wide: true, showIf: (f) => f.kind === "BARRIO" },
    { key: "expense_action", label: "Gasto viático", type: "select", options: ["ENVIAR", "NO ENVIAR"] },
    { key: "value", label: "Valor del viático (COP)", type: "number", required: true },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activo" },
  ];
  return (
    <div>
      <ViaticosConfigPanel db={db} session={session} ui={ASIGNACION_UI} />
      <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 12 }}>
        Valor del viático que se envía según el departamento y el municipio. Edita el valor con el lápiz; los municipios no se borran, se anulan.
        Para un <b>barrio que se paga como municipio</b> (ej. Punta Canoa) usa "Nuevo municipio o barrio", elige el tipo <b>BARRIO</b> y escribe el barrio como lo trae la base; si lo llenas, el municipio al que pertenece limita el pago a ese municipio.
        El viático del barrio tiene prioridad sobre el del municipio y cuenta como una ciudad más para el adicional por ciudad.
        Si es la primera vez y la lista sale vacía, falta correr el SQL de viáticos (sql/43) en Supabase; para los barrios, el sql/55.
      </div>
      <MaestroLista {...common} key="viaticos" entity="viático" table="viatico_municipios" orderBy="department" thenBy="municipality" hasActive newLabel="Nuevo municipio o barrio" defaults={{ expense_action: "ENVIAR", value: 0, kind: "MUNICIPIO" }}
        exportar={{ archivo: "viaticos_por_municipio", hoja: "Viáticos", headers: ["Departamento", "Municipio o barrio", "Tipo", "Municipio al que pertenece el barrio", "Gasto viático", "Valor del viático", "Estado"],
          fila: (r) => [r.department, r.municipality, r.kind === "BARRIO" ? "BARRIO" : "MUNICIPIO", r.parent_city || "", r.expense_action || "", Number(r.value) || 0, r.active === false ? "Inactivo" : "Activo"] }}
        searchCols={["department", "municipality"]} searchPlaceholder="Buscar departamento, municipio o barrio..." fields={fields} rowLabel={(r) => `${r.department} · ${r.municipality}${r.kind === "BARRIO" ? " (barrio)" : ""}`}
        filtersDef={[{ key: "department", label: "Todos los departamentos", options: DEPARTAMENTOS.map((d) => ({ value: d, label: d })) }, { key: "kind", label: "Municipios y barrios", options: [{ value: "MUNICIPIO", label: "Solo municipios" }, { value: "BARRIO", label: "Solo barrios" }] }]}
        columns={[{ label: "Departamento", key: "department" }, { label: "Municipio o barrio", key: "municipality" },
          { label: "Tipo", render: (r) => (r.kind === "BARRIO" ? <span><Badge text="Barrio" color="blue" />{r.parent_city ? <span style={{ fontSize: 11, color: "var(--text-faint)", marginLeft: 6 }}>de {r.parent_city}</span> : null}</span> : "Municipio") },
          { label: "Gasto viático", key: "expense_action" },
          { label: "Valor", render: (r) => <span className="amg-mono" style={{ fontWeight: 600 }}>{fmtCOP(Number(r.value) || 0)}</span> }]} />
    </div>
  );
}

function MaestroLista({ entity, table, select = "*", pk = "id", columns, searchCols, searchPlaceholder, orderBy, ascending = true, thenBy, filtersDef = [], fields, hasActive, newLabel, rowLabel, rowActions, defaults, reloadSignal, exportar, db, persist, addAudit, session }) {
  const PAGE = 50;
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [qDeb, setQDeb] = useState("");
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [tick, setTick] = useState(0);
  const [exportando, setExportando] = useState("");
  const filtersKey = JSON.stringify(filters);

  // exportar: { archivo, hoja, headers, fila } → descarga TODOS los registros que cumplen la búsqueda y los filtros (no solo la página que se ve).
  const descargar = async (formato) => {
    setExportando("Exportando..."); setError("");
    try {
      const todo = [];
      for (let p = 0; ; p++) {
        const r = await maestrosApi.listPage(table, { select, search: q, searchCols, filters, orderBy, ascending, thenBy, page: p, pageSize: 1000 });
        todo.push(...r.rows);
        if (r.rows.length < 1000) break;
      }
      const filas = todo.map(exportar.fila);
      if (formato === "csv") downloadCSV(`${exportar.archivo}.csv`, exportar.headers, filas);
      else {
        const libro = XLSX.utils.book_new();
        const hoja = XLSX.utils.aoa_to_sheet([exportar.headers, ...filas]);
        hoja["!cols"] = exportar.headers.map((h, i) => ({ wch: Math.min(45, Math.max(h.length, ...filas.map((f) => String(f[i] ?? "").length)) + 2) }));
        XLSX.utils.book_append_sheet(libro, hoja, exportar.hoja);
        XLSX.writeFile(libro, `${exportar.archivo}.xlsx`);
      }
    } catch (e) { setError(e.message); }
    setExportando("");
  };

  useEffect(() => { const t = setTimeout(() => { setQDeb(q); setPage(0); }, 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    maestrosApi.listPage(table, { select, search: qDeb, searchCols, filters, orderBy, ascending, thenBy, page, pageSize: PAGE })
      .then((r) => { if (alive) { setRows(r.rows); setCount(r.count); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [table, select, qDeb, filtersKey, page, tick, reloadSignal]);

  const audit = (action, record, oldV, newV) => persist(addAudit(db, { userId: session.id, action, record: String(record), oldValue: oldV, newValue: newV }));

  const save = async (payload) => {
    const existing = modal && modal[pk] ? modal : null;
    if (existing) {
      await maestrosApi.updateRow(table, existing[pk], payload, pk);
      audit(`Edición de ${entity}`, existing[pk], rowLabel(existing), rowLabel({ ...existing, ...payload }));
    } else {
      const created = await maestrosApi.insertRow(table, payload);
      audit(`Creación de ${entity}`, created[pk], "-", rowLabel(created));
    }
    setModal(null); setTick((t) => t + 1);
  };

  const changeActive = async (row, active) => {
    try {
      await maestrosApi.updateRow(table, row[pk], { active }, pk);
      audit(active ? `Reactivación de ${entity}` : `Inactivación de ${entity}`, row[pk], rowLabel(row), active ? "Activo" : "Inactivo");
      setTick((t) => t + 1);
    } catch (e) { setError(e.message); }
    setConfirmAction(null);
  };

  const initialFor = (row) => {
    const base = { ...(row || {}) };
    if (row && row.zone) base.zoneName = row.zone.name;
    if (!row && hasActive) base.active = true;
    if (!row && defaults) Object.assign(base, defaults);
    return base;
  };

  const desde = count === 0 ? 0 : page * PAGE + 1;
  const hasta = Math.min(count, page * PAGE + rows.length);

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 240px" }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input" style={{ paddingLeft: 28 }} placeholder={searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filtersDef.map((fd) => (
          <select key={fd.key} className="amg-select" style={{ width: fd.width || 170 }} value={filters[fd.key] ?? ""} onChange={(e) => { setFilters({ ...filters, [fd.key]: e.target.value, ...Object.fromEntries((fd.resets || []).map((k) => [k, ""])) }); setPage(0); }}>
            <option value="">{fd.label}</option>{(typeof fd.options === "function" ? fd.options(filters) : fd.options).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
        <button className="amg-btn primary" onClick={() => setModal({})}><Plus size={14} /> {newLabel}</button>
        {exportar && <ExportMenu busy={exportando} nota="Descarga todos los registros que cumplen la búsqueda y los filtros." items={[{ label: "Excel", onClick: () => descargar("xlsx") }, { label: "CSV", onClick: () => descargar("csv") }]} />}
      </div>

      {error && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {error}. {SQL_ASIGNACION_AVISO}</div>}

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr>{columns.map((c) => <th key={c.label}>{c.label}</th>)}{hasActive && <th>Estado</th>}<th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[pk]} style={hasActive && r.active === false ? { opacity: 0.6 } : undefined}>
                {columns.map((c) => <td key={c.label} className={c.mono ? "amg-mono" : ""}>{c.render ? c.render(r) : (r[c.key] ?? "-")}</td>)}
                {hasActive && <td><Badge text={r.active === false ? "Inactivo" : "Activo"} color={r.active === false ? "gray" : "green"} /></td>}
                <td style={{ display: "flex", gap: 4 }}>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar" onClick={() => setModal(r)}><Pencil size={13} /></button>
                  {rowActions && rowActions(r, { reload: () => setTick((t) => t + 1), setError, audit })}
                  {hasActive && (
                    <button className="amg-btn ghost" style={{ padding: 4 }} title={r.active === false ? "Reactivar" : "Inactivar"} onClick={() => setConfirmAction({ row: r, to: r.active === false })}>
                      {r.active === false ? <RotateCcw size={13} color="var(--green)" /> : <Ban size={13} color="var(--red)" />}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && !error && <tr><td colSpan={columns.length + 2} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin registros. Si aún no has cargado los datos, usa "Importar desde Excel".</td></tr>}
            {loading && <tr><td colSpan={columns.length + 2} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Cargando...</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 12.5, color: "var(--text-dim)", flexWrap: "wrap", gap: 8 }}>
        <span>Mostrando {desde}–{hasta} de {count.toLocaleString("es-CO")}. Los registros no se eliminan: se inactivan o se editan.</span>
        <span style={{ display: "flex", gap: 6 }}>
          <button className="amg-btn" disabled={page === 0} onClick={() => setPage(page - 1)}>← Anterior</button>
          <button className="amg-btn" disabled={hasta >= count} onClick={() => setPage(page + 1)}>Siguiente →</button>
        </span>
      </div>

      {modal !== null && (
        <MaestroFormModal title={modal[pk] ? `Editar ${entity}` : newLabel} fields={fields} initial={initialFor(modal[pk] ? modal : null)} locked={!!modal[pk]} onSave={save} onClose={() => setModal(null)} />
      )}
      {confirmAction && (
        <ConfirmModal title={confirmAction.to ? "Reactivar" : "Inactivar"} message={`¿${confirmAction.to ? "Reactivar" : "Inactivar"} "${rowLabel(confirmAction.row)}"? No se borra nada: deja de usarse en la asignación mientras esté inactivo.`}
          confirmLabel="Confirmar" danger={!confirmAction.to} onConfirm={() => changeActive(confirmAction.row, confirmAction.to)} onClose={() => setConfirmAction(null)} />
      )}
    </div>
  );
}

// Importación única (o de actualización) desde los Excel de Asignación. Primero analiza y muestra el
// resumen; solo escribe en la base de datos cuando se confirma. No borra nada: crea y actualiza.
function ImportMaestrosModal({ kind, onClose, onDone }) {
  const [files, setFiles] = useState({});
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");
  const [result, setResult] = useState(null);
  const isGeo = kind === "geo";
  const rep = parsed?.report;

  const analyze = async () => {
    setBusy(true); setError(""); setParsed(null);
    try {
      const wb = readMaestroWorkbook(await files.main.arrayBuffer());
      if (isGeo) setParsed(parseZonasBarrios(wb, files.dist ? readMaestroWorkbook(await files.dist.arrayBuffer()) : null));
      else {
        const leido = parseProductos(wb);
        // Se compara con el maestro para mostrar qué va a cambiar antes de escribir nada.
        const existentes = leido.products.length ? await maestrosApi.fetchAll("assembly_products", "code,name,code2,price_single,price_pair,minutes,supplier,persons", "code") : [];
        setParsed({ ...leido, comparacion: compararProductos(leido.products, existentes) });
      }
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const run = async () => {
    setBusy(true); setError("");
    try {
      const res = isGeo ? await maestrosApi.importGeo(parsed, setStep) : await maestrosApi.importAssembly(parsed, setStep);
      setResult(res); onDone(res);
    } catch (e) { setError(`${e.message}. ${SQL_ASIGNACION_AVISO}`); }
    setBusy(false);
  };
  const Lista = ({ titulo, items }) => items && items.length > 0 && (
    <details style={{ marginTop: 8, fontSize: 12.5 }}>
      <summary style={{ cursor: "pointer" }}>{titulo} ({items.length})</summary>
      <div style={{ maxHeight: 160, overflowY: "auto", color: "var(--text-dim)", marginTop: 4 }}>{items.slice(0, 200).map((x, i) => <div key={i}>{x}</div>)}{items.length > 200 && <div>... y {items.length - 200} más</div>}</div>
    </details>
  );

  return (
    <Modal title={isGeo ? "Importar barrios y zonas desde Excel" : "Importar productos de armado desde Excel"} onClose={busy ? () => {} : onClose} width={680}
      footer={result ? <button className="amg-btn primary" onClick={onClose}>Cerrar</button> : <>
        <button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button>
        {!parsed && <button className="amg-btn" disabled={busy || !files.main} onClick={analyze}>{busy ? "Analizando..." : "Analizar archivo"}</button>}
        {parsed && <button className="amg-btn primary" disabled={busy} onClick={run}><Upload size={14} /> {busy ? "Importando..." : "Importar a la base de datos"}</button>}
      </>}>
      {!result && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {isGeo ? (<>
              <button className="amg-btn" onClick={() => descargarPlantilla(plantillaZonasBarrios(), "Plantilla_Barrios_Zonas_Equivalentes.xlsx")}><Download size={14} /> Plantilla de barrios y zonas</button>
              <button className="amg-btn" onClick={() => descargarPlantilla(plantillaDistancias(), "Plantilla_Distancias_Municipios.xlsx")}><Download size={14} /> Plantilla de distancias</button>
            </>) : <button className="amg-btn" onClick={() => descargarPlantilla(plantillaProductos(), "Plantilla_Productos_Complejidad.xlsx")}><Download size={14} /> Descargar plantilla de muestra</button>}
            <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Trae los encabezados que espera la importación, ejemplos y una hoja de instrucciones.</span>
          </div>
          <div>
            <label className="amg-label">{isGeo ? "Archivo \"Barrios - Zonas Equivalentes\" (hojas Barrios, Zonas Equivalentes y Abreviatura) *" : "Archivo de productos (columnas CÓDIGO y PRODUCTO; las demás son opcionales y solo se actualiza lo que traiga) *"}</label>
            <input type="file" accept=".xlsx,.xls" disabled={busy} onChange={(e) => { setFiles({ ...files, main: e.target.files[0] }); setParsed(null); }} />
          </div>
          {isGeo && (
            <div>
              <label className="amg-label">Archivo "Distancias y Tiempo Pueblos o Municipios" (opcional; se une a las zonas de tipo municipio)</label>
              <input type="file" accept=".xlsx,.xls" disabled={busy} onChange={(e) => { setFiles({ ...files, dist: e.target.files[0] }); setParsed(null); }} />
            </div>
          )}
        </div>
      )}
      {rep && !result && (
        <div className="amg-card" style={{ padding: 12, marginTop: 14, fontSize: 13 }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Resumen del archivo</div>
          {isGeo ? (<>
            <div>Zonas equivalentes: <b>{rep.zonas.toLocaleString("es-CO")}</b> ({rep.zonasSinCoordenadas} sin coordenadas, {rep.zonasRepetidas} repetidas que se omiten)</div>
            <div>Barrios: <b>{rep.barrios.toLocaleString("es-CO")}</b> ({rep.barriosRepetidos} repetidos exactos que se omiten; los de igual nombre en regiones distintas se conservan todos)</div>
            <div>Municipios con distancia/tiempo unidos a su zona: <b>{rep.distancias}</b></div>
            <Lista titulo="Distancias que no encontraron su municipio (revísalas manualmente)" items={rep.distanciasSinZona} />
            <Lista titulo="Barrios cuya zona no existe en la hoja de zonas (no se importan)" items={rep.barriosSinZona} />
            <Lista titulo="Barrios con la misma llave pero otra zona (queda la primera)" items={rep.barriosEnConflicto} />
          </>) : (<>
            <div className="amg-imp-productos">Productos: <b>{rep.productos.toLocaleString("es-CO")}</b>{rep.productosRepetidos > 0 && ` (${rep.productosRepetidos} repetidos que se omiten)`}</div>
            {rep.productos > 0 && (<>
              <div className="amg-imp-nuevos">Nuevos: <b>{parsed.comparacion.nuevos.length.toLocaleString("es-CO")}</b>{parsed.comparacion.nuevosSinTiempo > 0 && ` (${parsed.comparacion.nuevosSinTiempo.toLocaleString("es-CO")} sin tiempo: no se pueden asignar hasta que lo tengan)`}</div>
              <div className="amg-imp-cambios">Ya existen y cambian: <b>{parsed.comparacion.conCambios.toLocaleString("es-CO")}</b>{parsed.comparacion.conCambios > 0 && ` (${Object.entries(parsed.comparacion.porCampo).map(([campo, n]) => `${campo} ${n.toLocaleString("es-CO")}`).join(", ")})`} · quedan igual: <b>{parsed.comparacion.sinCambios.toLocaleString("es-CO")}</b></div>
              <div className="amg-imp-columnas" style={{ marginTop: 8 }}>Se actualiza solo: <b>{rep.columnas.join(", ")}</b>.</div>
              <div className="amg-imp-intactos">No se toca: <b>{[...rep.columnasAusentes, "línea", "sublínea", "manuales", "activo/inactivo"].join(", ")}</b>. Una celda vacía tampoco cambia nada.</div>
              <Lista titulo="Cambios en productos que ya existen" items={parsed.comparacion.cambios} />
              <Lista titulo="Productos nuevos" items={parsed.comparacion.nuevos} />
              <Lista titulo="Códigos repetidos con datos distintos (revísalos)" items={rep.productosDistintos} />
            </>)}
            <div>Reglas de complejidad por línea/sublínea: <b>{rep.complejidad}</b></div>
            <Lista titulo="Complejidades inválidas (no se importan)" items={rep.complejidadInvalida} />
          </>)}
          <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-faint)" }}>Importar crea lo nuevo y actualiza lo que ya existe; no borra nada.</div>
        </div>
      )}
      {busy && step && <div style={{ marginTop: 12, fontSize: 13, color: "var(--text-dim)" }}>{step}</div>}
      {result && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> Importación terminada: {Object.entries(result).map(([k, v]) => `${v.toLocaleString("es-CO")} ${k}`).join(" · ")}.</div>}
      {error && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {error}</div>}
    </Modal>
  );
}

const REGIONES_OPT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: n, label: `Región ${n}` }));

// Estrato de un barrio (sql/109). Con porcentaje viene del censo DANE 2018 (qué parte de sus viviendas está en ese estrato); sin porcentaje, se puso a mano.
function CeldaEstrato({ z }) {
  if (!z || z.estrato === null || z.estrato === undefined) return "-";
  const pct = z.estrato_pct === null || z.estrato_pct === undefined ? null : Number(z.estrato_pct);
  const mixto = pct !== null && pct < 50;
  return (
    <span className="amg-estrato" style={{ whiteSpace: "nowrap" }} title={pct === null ? "Puesto a mano" : `Estrato predominante según el DANE (Censo 2018): ${pct} % de las viviendas del barrio.${mixto ? " Es un barrio mixto: conviene revisarlo." : ""}`}>
      <b className="amg-mono">{z.estrato}</b>{mixto && <span style={{ marginLeft: 6 }}><Badge text="Mixto" color="amber" /></span>}
    </span>
  );
}

function MaestroZonasBarrios({ db, persist, addAudit, session }) {
  const [sub, setSub] = useState("zonas");
  const [importOpen, setImportOpen] = useState(false);
  const [reloadSignal, setReloadSignal] = useState(0);
  const common = { db, persist, addAudit, session, reloadSignal };
  const [valoresKm, setValoresKm] = useState(VALORES_KM_INICIALES); // valor general del kilómetro: Viático Biver y Viático Técnico
  const valorKm = valoresKm.biver, valorKmTec = valoresKm.tecnico;
  useEffect(() => { cargarValoresKm().then(setValoresKm).catch(() => {}); }, []);
  const SUBS = [{ key: "zonas", label: "Zonas equivalentes" }, { key: "barrios", label: "Barrios" }, { key: "deptos", label: "Departamentos y regiones" }, { key: "codigos", label: "Códigos de municipio" }];
  const codigoFields = [
    { key: "dept_code", label: "Código de departamento (como viene en la base)", required: true, upper: true },
    { key: "city_code", label: "Código de municipio (columna CIUDAD)", required: true, upper: true },
    { key: "city_name", label: "Nombre del municipio", required: true, upper: true, wide: true },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activo" },
  ];

  const zonaFields = [
    { key: "name", label: "Zona equivalente", required: true, wide: true, upper: true },
    { key: "zone_type", label: "Tipo", type: "select", options: ["MUNICIPIO", "BARRIO"], required: true },
    { key: "region", label: "Región", type: "number", required: true },
    { key: "estrato", label: "Estrato", type: "select", options: ["1", "2", "3", "4", "5", "6"], showIf: (f) => f.zone_type !== "MUNICIPIO" },
    { key: "zone_id", label: "IDZona (sector)", type: "number" }, { key: "cluster", label: "Cluster", type: "number" },
    { key: "head", label: "Cabecera" }, { key: "dept_abbr", label: "Abreviatura del departamento", upper: true },
    { key: "compatibility", label: "Z.Compatibilidad", type: "number" }, { key: "danger", label: "Peligrosidad" },
    { key: "latitude", label: "Latitud", type: "number" }, { key: "longitude", label: "Longitud", type: "number" },
    { key: "distance_km", label: "Distancia desde la sede (km)", type: "number" }, { key: "travel_time", label: "Tiempo de desplazamiento (min)", type: "number" },
    { key: "valor_km", label: `Valor del kilómetro Biver ($) · vacío = ${pesosZona(valorKm)}`, type: "number" },
    { key: "viatico_biver", label: "Viático Biver (Km × valor del kilómetro)", soloVista: true, computed: (f) => { const v = viaticoBiver(f, valorKm); return v === null ? "Falta la distancia (km)" : pesosZona(v); } },
    { key: "viatico_tecnico", label: `Viático Técnico (Km × ${pesosZona(valorKmTec)})`, soloVista: true, computed: (f) => { const v = viaticoTecnico(f, valorKmTec); return v === null ? "Falta la distancia (km)" : pesosZona(v); } },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activa" },
  ];
  const barrioFields = [
    { key: "city", label: "Ciudad / municipio", required: true, upper: true }, { key: "neighborhood", label: "Barrio", required: true, upper: true },
    { key: "zone_id", label: "Zona equivalente", type: "zone", required: true, wide: true },
    { key: "region", label: "Región", type: "number", required: true }, { key: "zone_type", label: "Tipo", type: "select", options: ["MUNICIPIO", "BARRIO"] },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activo" },
  ];
  const deptoFields = [
    { key: "abbr", label: "Abreviatura", required: true, upper: true, lockedOnEdit: true }, { key: "name", label: "Nombre", required: true, upper: true },
    { key: "region_id", label: "Región", type: "number", required: true }, { key: "level", label: "A nivel de", type: "select", options: ["MUNICIPIO", "BARRIO"], required: true },
    { key: "dept_abbr", label: "Abreviatura del departamento", upper: true },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {SUBS.map((s) => <button key={s.key} className={`amg-btn ${sub === s.key ? "primary" : ""}`} onClick={() => setSub(s.key)}>{s.label}</button>)}
        </div>
        <button className="amg-btn" onClick={() => setImportOpen(true)}><Upload size={14} /> Importar desde Excel</button>
      </div>
      <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 12 }}>
        La zona equivalente agrupa barrios y municipios para armar rutas. Cada barrio apunta a una zona; las zonas de tipo municipio guardan además la distancia y el tiempo desde la sede.
      </div>
      {sub === "zonas" && <ValorKmPanel valores={valoresKm} puedeEditar={session.role === "admin"} userId={session.id}
        onGuardado={(nuevos, antes) => { const txt = (v) => `Biver ${pesosZona(v.biver)} · Técnico ${pesosZona(v.tecnico)}`; setValoresKm(nuevos); persist(addAudit(db, { userId: session.id, action: "Cambio del valor del kilómetro (viáticos)", record: "viatico_biver", oldValue: txt(antes), newValue: txt(nuevos) })); }} />}
      {sub === "zonas" && (
        <MaestroLista {...common} key="zonas" entity="zona equivalente" table="geo_zones" orderBy="name" hasActive newLabel="Nueva zona"
          searchCols={["name", "head"]} searchPlaceholder="Buscar zona..." fields={zonaFields} rowLabel={(r) => r.name}
          exportar={{ archivo: "zonas_equivalentes", hoja: "Zonas equivalentes",
            headers: ["Zona equivalente", "Tipo", "Estrato", "% de viviendas en ese estrato", "Región", "IDZona", "Cluster", "Cabecera", "Abreviatura depto.", "Compatibilidad", "Peligrosidad", "Latitud", "Longitud", "Km", "Tiempo (min)", "Viático Biver", "Viático Técnico", "Estado"],
            fila: (r) => [r.name, r.zone_type, r.estrato, r.estrato_pct, r.region, r.zone_id, r.cluster, r.head, r.dept_abbr, r.compatibility, r.danger, r.latitude, r.longitude, r.distance_km, r.travel_time, viaticoBiver(r, valorKm), viaticoTecnico(r, valorKmTec), r.active === false ? "Inactivo" : "Activo"].map((v) => v ?? "") }}
          filtersDef={[{ key: "region", label: "Todas las regiones", options: REGIONES_OPT }, { key: "zone_type", label: "Todos los tipos", options: [{ value: "MUNICIPIO", label: "Municipio" }, { value: "BARRIO", label: "Barrio" }] },
            { key: "estrato", label: "Todos los estratos", options: [...[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `Estrato ${n}` })), { value: "__null__", label: "Sin estrato" }] }]}
          columns={[
            { label: "Zona equivalente", key: "name" }, { label: "Tipo", key: "zone_type" }, { label: "Estrato", render: (r) => <CeldaEstrato z={r} /> }, { label: "Región", key: "region", mono: true }, { label: "IDZona", key: "zone_id", mono: true },
            { label: "Compat.", key: "compatibility", mono: true }, { label: "Km", key: "distance_km", mono: true },
            { label: "Viático Biver", mono: true, render: (r) => { const v = viaticoBiver(r, valorKm), propio = r.valor_km !== null && r.valor_km !== undefined; return v === null ? "-" : <b style={{ whiteSpace: "nowrap" }} title={propio ? `Con el valor propio de esta zona: ${pesosZona(r.valor_km)} por km` : undefined}>{pesosZona(v)}{propio ? " *" : ""}</b>; } },
            { label: "Viático Técnico", mono: true, render: (r) => { const v = viaticoTecnico(r, valorKmTec); return v === null ? "-" : <b style={{ whiteSpace: "nowrap" }}>{pesosZona(v)}</b>; } },
            { label: "Min", key: "travel_time", mono: true },
            { label: "Coordenadas", render: (r) => (r.latitude !== null && r.longitude !== null ? <span className="amg-mono" style={{ fontSize: 11.5 }}>{Number(r.latitude).toFixed(4)}, {Number(r.longitude).toFixed(4)}</span> : <span style={{ color: "var(--text-faint)" }}>sin coordenadas</span>) },
          ]} />
      )}
      {sub === "barrios" && (
        <MaestroLista {...common} key="barrios" entity="barrio" table="geo_neighborhoods" select="*,zone:geo_zones(name,estrato,estrato_pct)" orderBy="city" hasActive newLabel="Nuevo barrio"
          searchCols={["city", "neighborhood"]} searchPlaceholder="Buscar ciudad o barrio..." fields={barrioFields} rowLabel={(r) => `${r.city} · ${r.neighborhood}`}
          filtersDef={[{ key: "region", label: "Todas las regiones", options: REGIONES_OPT }]}
          columns={[{ label: "Ciudad", key: "city" }, { label: "Barrio", key: "neighborhood" }, { label: "Zona equivalente", render: (r) => r.zone?.name || "-" }, { label: "Estrato", render: (r) => <CeldaEstrato z={r.zone} /> }, { label: "Región", key: "region", mono: true }, { label: "Tipo", key: "zone_type" }]} />
      )}
      {sub === "deptos" && (
        <MaestroLista {...common} key="deptos" entity="departamento/región" table="geo_abbreviations" pk="abbr" orderBy="region_id" newLabel="Nueva abreviatura"
          searchCols={["abbr", "name"]} searchPlaceholder="Buscar..." fields={deptoFields} rowLabel={(r) => `${r.abbr} · ${r.name}`}
          columns={[{ label: "Abreviatura", key: "abbr", mono: true }, { label: "Nombre", key: "name" }, { label: "Región", key: "region_id", mono: true }, { label: "A nivel de", key: "level" }, { label: "Depto.", key: "dept_abbr" }]} />
      )}
      {sub === "codigos" && (
        <div>
          <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 10 }}>
            La base de Jamar trae algunos municipios solo como código (ej. departamento AN + ciudad BA = Barbosa). Aquí se define a qué municipio corresponde cada código; si aparece uno nuevo, agrégalo y vuelve a subir la base.
          </div>
          <MaestroLista {...common} key="codigos" entity="código de municipio" table="geo_city_codes" orderBy="dept_code" hasActive newLabel="Nuevo código"
            searchCols={["dept_code", "city_code", "city_name"]} searchPlaceholder="Buscar código o municipio..." fields={codigoFields} rowLabel={(r) => `${r.dept_code}|${r.city_code} → ${r.city_name}`}
            columns={[{ label: "Departamento", key: "dept_code", mono: true }, { label: "Código municipio", key: "city_code", mono: true }, { label: "Municipio", key: "city_name" }]} />
        </div>
      )}
      {importOpen && (
        <ImportMaestrosModal kind="geo" onClose={() => setImportOpen(false)}
          onDone={(res) => { setReloadSignal((n) => n + 1); persist(addAudit(db, { userId: session.id, action: "Importación de barrios y zonas", record: "geo", oldValue: "-", newValue: `${res.zones} zonas · ${res.neighborhoods} barrios` })); }} />
      )}
    </div>
  );
}

function MaestroProductosArmado({ db, persist, addAudit, session }) {
  const [sub, setSub] = useState("productos");
  const [importOpen, setImportOpen] = useState(false);
  const [reloadSignal, setReloadSignal] = useState(0);
  const [reglas, setReglas] = useState([]); // línea/sublínea de la tabla de Complejidad: alimenta los filtros
  const [aviso, setAviso] = useState(null); // { ok, text } de las acciones de manual y de completar línea
  const [busyCode, setBusyCode] = useState(null);
  const [completando, setCompletando] = useState(false);
  const common = { db, persist, addAudit, session, reloadSignal };
  useEffect(() => {
    let alive = true;
    maestrosApi.fetchAll("assembly_complexity", "line,subline", "id").then((r) => { if (alive) setReglas(r); }).catch(() => {});
    return () => { alive = false; };
  }, [reloadSignal]);
  const lineasOpt = useMemo(() => [...new Set(reglas.map((r) => r.line))].sort((a, b) => a.localeCompare(b)).map((l) => ({ value: l, label: l })), [reglas]);
  const sublineasOpt = (f) => [...new Set(reglas.filter((r) => !f.line || r.line === f.line).map((r) => r.subline))].sort((a, b) => a.localeCompare(b)).map((l) => ({ value: l, label: l }));

  const [archivos, setArchivos] = useState(null); // producto cuyo listado de archivos se está viendo
  const [sugerencias, setSugerencias] = useState(null); // { lista, sin } para revisar antes de guardar
  const subirManual = async (r, file, ctx) => {
    if (!file) return;
    setBusyCode(r.code); setAviso(null);
    try {
      await maestrosApi.subirManual(r, file, session.id);
      ctx.audit("Archivo adjuntado a producto", r.code, "-", file.name);
      setAviso({ ok: true, text: `Archivo adjuntado a ${r.code} · ${r.name}.` });
      ctx.reload();
    } catch (e) { setAviso({ ok: false, text: e.message }); }
    setBusyCode(null);
  };

  // Completa línea y sublínea de los productos que no la tienen: 1) con lo que ya traen los servicios cargados (misma ortografía de Complejidad)
  // y 2) deduciéndola del nombre del producto, con la misma lógica de los que ya la tienen (se muestra para revisar antes de guardar).
  const completarLineas = async () => {
    setCompletando(true); setAviso(null);
    try {
      const plain = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toUpperCase();
      const canon = new Map(reglas.map((r) => [`${plain(r.line)}|${plain(r.subline)}`, r]));
      const prods = await maestrosApi.fetchAll("assembly_products", "code,name,line,subline", "id");
      const faltan = new Set(prods.filter((p) => !p.line).map((p) => p.code));
      const porCodigo = new Map();
      (db.services || []).forEach((s) => {
        const a = s.asig; if (!a || !a.codigo || !a.linea) return;
        const c = String(a.codigo);
        if (!faltan.has(c) || porCodigo.has(c)) return;
        const k = canon.get(`${plain(a.linea)}|${plain(a.sublinea)}`);
        porCodigo.set(c, { line: k ? k.line : a.linea, subline: k ? k.subline : a.sublinea || null });
      });
      const lista = [...porCodigo.entries()];
      for (let i = 0; i < lista.length; i += 20) await Promise.all(lista.slice(i, i + 20).map(([code, v]) => maestrosApi.updateRow("assembly_products", code, v, "code")));
      // Sugerencias por nombre para los que siguen sin línea.
      const act = prods.map((p) => (porCodigo.has(p.code) ? { ...p, ...porCodigo.get(p.code) } : p));
      const sin = act.filter((p) => !p.line);
      const sug = inferirLineas(act.filter((p) => p.line), sin, reglas);
      setAviso({ ok: true, text: `${lista.length} producto(s) completados con lo que traen los servicios. ${sug.length ? `Para ${sug.length} más hay una sugerencia por el nombre: revísala y aplícala.` : `Quedan ${sin.length} sin línea y no hay con qué deducirlos por el nombre.`}` });
      if (lista.length) setReloadSignal((n) => n + 1);
      if (sug.length) setSugerencias({ lista: sug, sin: sin.length - sug.length });
    } catch (e) { setAviso({ ok: false, text: `No se pudo completar: ${e.message}` }); }
    setCompletando(false);
  };
  const aplicarSugerencias = async (sel) => {
    await maestrosApi.upsertInBatches("assembly_products", sel.map((s) => ({ code: s.code, name: s.name, line: s.line, subline: s.subline })), "code");
    persist(addAudit(db, { userId: session.id, action: "Línea y sublínea de productos deducidas por el nombre", record: "assembly", oldValue: "-", newValue: `${sel.length} productos` }));
    setSugerencias(null); setReloadSignal((n) => n + 1);
    setAviso({ ok: true, text: `Línea y sublínea guardadas en ${sel.length} producto(s).` });
  };
  const productoFields = [
    { key: "code", label: "Código", required: true, lockedOnEdit: true }, { key: "name", label: "Producto", required: true, upper: true },
    // Línea y sublínea se eligen de las reglas de Complejidad (listas desplegables dependientes).
    { key: "line", label: "Línea", type: "select", resets: ["subline"], options: () => lineasOpt.map((o) => o.value) },
    { key: "subline", label: "Sublínea", type: "select", options: (f) => sublineasOpt({ line: f.line }).map((o) => o.value) },
    { key: "minutes", label: "Tiempo de armado (min)", type: "number" }, { key: "persons", label: "Personas para armarlo (1 o 2)", type: "number", required: true },
    // El precio entre dos se calcula solo: 50 % del individual (no lo llena el usuario).
    { key: "price_single", label: "Precio armado individual ($)", type: "number" },
    { key: "price_pair", label: "Precio armado entre dos ($) · 50 % del individual", type: "number", computed: (f) => (f.price_single === "" || f.price_single === null || f.price_single === undefined ? null : Math.round(Number(f.price_single) / 2)) },
    { key: "supplier", label: "Proveedor" },
    { key: "active", label: "Estado", type: "check", checkLabel: "Activo" },
  ];
  const compFields = [
    { key: "line", label: "Línea", required: true }, { key: "subline", label: "Sublínea", required: true },
    { key: "complexity", label: "Complejidad", type: "select", options: ["Baja", "Media", "Alta"], required: true },
    { key: "embeddable", label: "Empotrable", type: "check", checkLabel: "Es empotrable" },
  ];
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 6 }}>
          <button className={`amg-btn ${sub === "productos" ? "primary" : ""}`} onClick={() => setSub("productos")}>Productos</button>
          <button className={`amg-btn ${sub === "complejidad" ? "primary" : ""}`} onClick={() => setSub("complejidad")}>Complejidad por línea</button>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {sub === "productos" && <button className="amg-btn" disabled={completando} title="Rellena la línea y sublínea de los productos que no la tienen: con lo que traen los servicios y deduciéndola del nombre (con revisión antes de guardar)" onClick={completarLineas}>{completando ? "Completando..." : "Completar línea y sublínea"}</button>}
          <button className="amg-btn" onClick={() => setImportOpen(true)}><Upload size={14} /> Importar desde Excel</button>
        </div>
      </div>
      <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 12 }}>
        Aquí se configura el tiempo de armado de cada producto y si se arma entre 2 personas. La complejidad (y si es empotrable) se define por línea y sublínea: los de complejidad Alta o empotrables los toma un técnico senior.
        {sub === "productos" && " A cada producto se le pueden adjuntar uno o varios archivos (manual, instructivo): el clip adjunta y la columna Manual los muestra, para ver o descargar."}
      </div>
      {aviso && <div className={`amg-alert ${aviso.ok ? "" : "danger"}`} style={aviso.ok ? { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)", marginBottom: 12 } : { marginBottom: 12 }}>{aviso.ok ? <Check size={14} /> : <AlertTriangle size={14} />} {aviso.text}</div>}
      {sub === "productos" && (
        <MaestroLista {...common} key="productos" entity="producto de armado" table="assembly_products" orderBy="updated_at" ascending={false} thenBy="name" hasActive newLabel="Nuevo producto"
          searchCols={["code", "name"]} searchPlaceholder="Buscar por código o producto..." fields={productoFields} rowLabel={(r) => `${r.code} · ${r.name}`}
          exportar={{ archivo: "productos_de_armado", hoja: "Productos de armado",
            headers: ["Código", "Producto", "Línea", "Sublínea", "Tiempo de armado (min)", "Personas", "Armado individual", "Armado entre dos", "Proveedor", "Manual", "Estado", "Actualizado"],
            fila: (r) => [r.code, r.name, r.line, r.subline, r.minutes, r.persons, r.price_single, r.price_pair, r.supplier, r.manual_path ? "Sí" : "No", r.active === false ? "Inactivo" : "Activo",
              r.updated_at ? new Date(r.updated_at).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" }) : ""].map((v) => v ?? "") }}
          filtersDef={[
            { key: "line", label: "Todas las líneas", width: 180, options: lineasOpt, resets: ["subline"] },
            { key: "subline", label: "Todas las sublíneas", width: 190, options: sublineasOpt },
            { key: "persons", label: "Todas las personas", options: [{ value: 1, label: "1 persona" }, { value: 2, label: "2 personas" }] },
            { key: "manual_path", label: "Manual: todos", width: 150, options: [{ value: "__notnull__", label: "Con manual" }, { value: "__null__", label: "Sin manual" }] },
            { key: "active", label: "Todos los estados", options: [{ value: "true", label: "Activos" }, { value: "false", label: "Inactivos" }] },
          ]}
          rowActions={(r, ctx) => (<>
            <label className="amg-btn ghost" style={{ padding: 4, cursor: busyCode === r.code ? "wait" : "pointer", opacity: busyCode === r.code ? 0.5 : 1 }} title="Adjuntar un archivo (manual o instructivo); los anteriores se conservan">
              <Paperclip size={13} color={r.manual_path ? "var(--green)" : undefined} />
              <input type="file" accept={maestrosApi.MANUAL_ACCEPT} disabled={busyCode === r.code} style={{ display: "none" }} onChange={(e) => { subirManual(r, e.target.files[0], ctx); e.target.value = ""; }} />
            </label>
            {r.manual_path && <button className="amg-btn ghost" style={{ padding: 4 }} title="Ver o descargar los archivos adjuntos" onClick={() => setArchivos(r)}><Eye size={13} color="var(--accent)" /></button>}
          </>)}
          columns={[{ label: "Código", key: "code", mono: true }, { label: "Producto", key: "name" }, { label: "Línea", key: "line" }, { label: "Sublínea", key: "subline" },
            { label: "Min", key: "minutes", mono: true }, { label: "Personas", key: "persons", mono: true },
            { label: "Armado individual", render: (r) => (r.price_single !== null ? fmtCOP(r.price_single) : "-"), mono: true }, { label: "Armado entre dos", render: (r) => (r.price_pair !== null ? fmtCOP(r.price_pair) : "-"), mono: true },
            { label: "Manual", render: (r) => (r.manual_path
              ? <button className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11.5 }} title={`${r.manual_name || "Archivo"} · clic para ver o descargar los archivos adjuntos`} onClick={() => setArchivos(r)}><Paperclip size={11} /> Ver archivos</button>
              : <span style={{ color: "var(--text-faint)" }}>-</span>) },
            { label: "Actualizado", render: (r) => (r.updated_at ? new Date(r.updated_at).toLocaleString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"), mono: true }]} />
      )}
      {sub === "complejidad" && (
        <MaestroLista {...common} key="complejidad" entity="complejidad de línea" table="assembly_complexity" orderBy="line" newLabel="Nueva regla"
          searchCols={["line", "subline"]} searchPlaceholder="Buscar línea o sublínea..." fields={compFields} rowLabel={(r) => `${r.line} · ${r.subline}: ${r.complexity}${r.embeddable ? " (empotrable)" : ""}`}
          filtersDef={[{ key: "complexity", label: "Toda complejidad", options: ["Baja", "Media", "Alta"].map((c) => ({ value: c, label: c })) }]}
          columns={[{ label: "Línea", key: "line" }, { label: "Sublínea", key: "subline" }, { label: "Complejidad", render: (r) => <Badge text={r.complexity} color={r.complexity === "Alta" ? "red" : r.complexity === "Media" ? "amber" : "gray"} /> }, { label: "Empotrable", render: (r) => (r.embeddable ? "Sí" : "No") }]} />
      )}
      {archivos && <ArchivosProductoModal product={archivos} busy={busyCode === archivos.code} onUpload={(file) => subirManual(archivos, file, { audit: (...a) => persist(addAudit(db, { userId: session.id, action: a[0], record: String(a[1]), oldValue: a[2], newValue: a[3] })), reload: () => setReloadSignal((n) => n + 1) })} onClose={() => setArchivos(null)} />}
      {sugerencias && <SugerenciasLineaModal data={sugerencias} onApply={aplicarSugerencias} onClose={() => setSugerencias(null)} />}
      {importOpen && (
        <ImportMaestrosModal kind="assembly" onClose={() => setImportOpen(false)}
          onDone={(res) => { setReloadSignal((n) => n + 1); persist(addAudit(db, { userId: session.id, action: "Importación de productos de armado", record: "assembly", oldValue: "-", newValue: `${res.products} productos · ${res.complexity} reglas de complejidad` })); }} />
      )}
    </div>
  );
}

// Archivos adjuntos de un producto (manuales, instructivos): ver en otra pestaña, descargar y adjuntar más. No se borra nada.
function ArchivosProductoModal({ product, busy, onUpload, onClose }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    if (!busy) maestrosApi.listarManuales(product.code).then((r) => { if (alive) { setLista(r); setError(""); } }).catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [product.code, busy]);

  const abrir = async (f) => {
    const w = window.open("", "_blank"); // se abre antes del await para que el navegador no bloquee la ventana
    try { const url = await maestrosApi.urlManual(f.path); if (w) w.location.href = url; else window.location.href = url; }
    catch (e) { if (w) w.close(); setError(`No se pudo abrir el archivo: ${e.message}`); }
  };
  const descargar = async (f) => {
    try {
      const a = document.createElement("a");
      a.href = await maestrosApi.urlManual(f.path, f.nombre); a.download = f.nombre; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { setError(`No se pudo descargar el archivo: ${e.message}`); }
  };
  const peso = (b) => (b == null ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

  return (
    <Modal title={`Archivos adjuntos · ${product.code}`} onClose={onClose} width={680}
      footer={<><button className="amg-btn" onClick={onClose}>Cerrar</button>
        <label className="amg-btn primary" style={{ cursor: busy ? "wait" : "pointer", opacity: busy ? 0.6 : 1 }}><Upload size={14} /> {busy ? "Subiendo..." : "Adjuntar otro archivo"}
          <input type="file" accept={maestrosApi.MANUAL_ACCEPT} disabled={busy} style={{ display: "none" }} onChange={(e) => { onUpload(e.target.files[0]); e.target.value = ""; }} /></label></>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}><b>{product.name}</b></div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}
      {lista === null && !error && <div style={{ color: "var(--text-faint)" }}>Cargando...</div>}
      {lista && lista.length === 0 && <div style={{ color: "var(--text-faint)" }}>Este producto aún no tiene archivos adjuntos.</div>}
      {lista && lista.length > 0 && (
        <table className="amg-table">
          <thead><tr><th>Archivo</th><th>Fecha</th><th>Tamaño</th><th></th></tr></thead>
          <tbody>{lista.map((f, i) => (
            <tr key={f.path}>
              <td>{f.nombre}{i === 0 && lista.length > 1 && <span style={{ marginLeft: 6 }}><Badge text="Último" color="green" /></span>}</td>
              <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{f.fecha ? fmtDate(String(f.fecha).slice(0, 10)) : "-"}</td>
              <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{peso(f.size)}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button className="amg-btn ghost" style={{ padding: "2px 8px", fontSize: 12 }} title="Abrir en otra pestaña" onClick={() => abrir(f)}><Eye size={13} /> Ver</button>
                <button className="amg-btn ghost" style={{ padding: "2px 8px", fontSize: 12 }} title="Descargar al computador" onClick={() => descargar(f)}><Download size={13} /> Descargar</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10 }}>PDF, imágenes, Word, PowerPoint, Excel o MP4, hasta 20 MB cada uno. Los archivos no se eliminan: si adjuntas uno nuevo, el anterior sigue en la lista.</div>
    </Modal>
  );
}

// Revisión de las líneas/sublíneas deducidas por el nombre del producto, antes de guardarlas.
function SugerenciasLineaModal({ data, onApply, onClose }) {
  const [sel, setSel] = useState(() => new Set(data.lista.map((s) => s.code)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lista = useMemo(() => [...data.lista].sort((a, b) => a.line.localeCompare(b.line) || String(a.subline).localeCompare(String(b.subline)) || a.name.localeCompare(b.name)), [data]);
  const alta = data.lista.filter((s) => s.confianza === "Alta").length;
  const toggle = (c) => setSel((p) => { const n = new Set(p); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const aplicar = async () => {
    setBusy(true); setError("");
    try { await onApply(data.lista.filter((s) => sel.has(s.code))); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Modal title="Línea y sublínea deducidas por el nombre" onClose={onClose} width={980}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={busy || sel.size === 0} onClick={aplicar}>{busy ? "Guardando..." : `Guardar ${sel.size} sugerencia(s)`}</button></>}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10, lineHeight: 1.6 }}>
        Se deducen igual que en los productos que ya tienen línea: por cómo empieza el nombre ("PANEL DE TV ..." → Entretenimiento / Panel De Tv) o porque el nombre contiene la sublínea. Revisa y desmarca las que no sean correctas; no se guarda nada hasta que confirmes.
        {data.sin > 0 && ` ${data.sin} producto(s) siguen sin sugerencia y quedan vacíos.`}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <button className="amg-btn" onClick={() => setSel(new Set(data.lista.map((s) => s.code)))}>Marcar todas ({data.lista.length})</button>
        <button className="amg-btn" onClick={() => setSel(new Set(data.lista.filter((s) => s.confianza === "Alta").map((s) => s.code)))}>Solo confianza alta ({alta})</button>
        <button className="amg-btn" onClick={() => setSel(new Set())}>Desmarcar todas</button>
      </div>
      {error && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {error}</div>}
      <div style={{ maxHeight: "50vh", overflow: "auto" }}>
        <table className="amg-table compact">
          <thead><tr><th></th><th>Código</th><th>Producto</th><th>Línea</th><th>Sublínea</th><th>Confianza</th><th>Por qué</th></tr></thead>
          <tbody>{lista.map((s) => (
            <tr key={s.code} style={sel.has(s.code) ? undefined : { opacity: 0.45 }}>
              <td><input type="checkbox" checked={sel.has(s.code)} onChange={() => toggle(s.code)} /></td>
              <td className="amg-mono">{s.code}</td><td>{s.name}</td><td>{s.line}</td><td>{s.subline || "-"}</td>
              <td><Badge text={s.confianza} color={s.confianza === "Alta" ? "green" : "amber"} /></td>
              <td style={{ color: "var(--text-faint)" }}>{s.regla}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Modal>
  );
}

function MaestroCausales({ db, persist, addAudit, session }) {
  const [modal, setModal] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [estado, setEstado] = useState("");
  const [q, setQ] = useState("");
  const causales = db.causales || [];

  // Regla de productividad de cada causal (Reporte de productividad): se guarda para todo el equipo en assignment_settings; sin elegir, rige la predeterminada.
  const [cfgProd, setCfgProd] = useState({ config: Prod.CONFIG_DEFAULT, reglas: {} });
  const [errorProd, setErrorProd] = useState("");
  useEffect(() => { Prod.cargarCfg().then(setCfgProd).catch(() => { /* sin configuración guardada: rigen las predeterminadas */ }); }, []);
  const cambiarProd = async (c, regla) => {
    setErrorProd("");
    const nuevo = { ...cfgProd, reglas: { ...cfgProd.reglas, [Prod.plano(c.name)]: regla } };
    try { await Prod.guardarCfg(nuevo, session.id); setCfgProd(nuevo); } catch (e) { setErrorProd(e.message); }
  };

  // Tipos de pago configurables (No Pago, Tarifa...): la lista se guarda para todo el equipo en assignment_settings; la asignación a cada causal, en la causal.
  const TIPOS_PAGO_BASE = ["No Pago", "Tarifa", "Desplazamiento", "Diagnóstico"];
  const [tiposPago, setTiposPago] = useState(TIPOS_PAGO_BASE);
  const [nuevoTipo, setNuevoTipo] = useState("");
  const [errorTipos, setErrorTipos] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from("assignment_settings").select("value").eq("key", "tipos_pago_causal").maybeSingle();
        if (data && Array.isArray(data.value) && data.value.length) setTiposPago(data.value);
      } catch (e) { /* sin configuración guardada: se usa la lista base */ }
    })();
  }, []);
  const guardarTipos = async (lista) => {
    setErrorTipos("");
    const { error } = await supabase.from("assignment_settings").upsert({ key: "tipos_pago_causal", value: lista, updated_by: session.id, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) { setErrorTipos(error.message); return; }
    setTiposPago(lista);
  };
  const agregarTipo = () => {
    const t = nuevoTipo.trim();
    if (!t) return;
    if (tiposPago.some((x) => normalize(x) === normalize(t))) { setErrorTipos("Ese tipo de pago ya existe."); return; }
    guardarTipos([...tiposPago, t]); setNuevoTipo("");
  };
  const quitarTipo = (t) => {
    const enUso = causales.filter((c) => c.paymentType === t).length;
    if (enUso && !window.confirm(`"${t}" está puesto en ${enUso} causal(es). Se quita de la lista, pero esas causales lo conservan hasta que les elijas otro. ¿Quitarlo?`)) return;
    guardarTipos(tiposPago.filter((x) => x !== t));
  };
  const cambiarGestion = (c, v) => {
    let next = { ...db, causales: causales.map((x) => (x.id === c.id ? { ...x, gestion: v } : x)) };
    next = addAudit(next, { userId: session.id, action: "Cambio de gestión de causal", record: c.id, oldValue: `${c.name}: ${c.gestion || "Normal"}`, newValue: v || "Normal" });
    persist(next);
  };
  // Si la causal aplica para auditoría, los cierres de Extreme con esa causal salen en Monitoreos → Auditorías (sql/107).
  const cambiarAuditoria = (c, v) => {
    let next = { ...db, causales: causales.map((x) => (x.id === c.id ? { ...x, aplicaAuditoria: v } : x)) };
    next = addAudit(next, { userId: session.id, action: "Cambio de auditoría de causal", record: c.id, oldValue: `${c.name}: ${c.aplicaAuditoria ? "Aplica" : "No aplica"}`, newValue: v ? "Aplica" : "No aplica" });
    persist(next);
  };
  const cambiarPago = (c, v) => {
    let next = { ...db, causales: causales.map((x) => (x.id === c.id ? { ...x, paymentType: v } : x)) };
    next = addAudit(next, { userId: session.id, action: "Cambio de tipo de pago de causal", record: c.id, oldValue: `${c.name}: ${c.paymentType || "-"}`, newValue: v || "-" });
    persist(next);
  };

  // Cuántos servicios usan cada causal (como causal auditada o como la que reportó Extreme).
  const usos = useMemo(() => {
    const m = {};
    (db.services || []).forEach((s) => {
      const keys = new Set([s.causalAuditada, s.causalExtreme].filter(Boolean).map(normalize));
      keys.forEach((k) => { m[k] = (m[k] || 0) + 1; });
    });
    return m;
  }, [db.services]);

  // Causales que aparecen en los servicios pero no están en el maestro.
  const sinRegistrar = useMemo(() => {
    const enMaestro = new Set(causales.map((c) => normalize(c.name)));
    const found = {};
    (db.services || []).forEach((s) => {
      [s.causalAuditada, s.causalExtreme].filter(Boolean).forEach((c) => {
        const k = normalize(c);
        if (!enMaestro.has(k)) found[k] = cleanCausalName(c);
      });
    });
    return Object.values(found).sort((a, b) => a.localeCompare(b, "es"));
  }, [db.services, causales]);

  const rows = causales
    .filter((c) => (!estado || (estado === "activa" ? c.active : !c.active)) && (!q.trim() || normalize(c.name).includes(normalize(q))))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  // Devuelve un mensaje de error (para mostrarlo en el modal) o null si se guardó.
  const save = (data) => {
    const name = cleanCausalName(data.name);
    if (!name) return "El nombre es obligatorio.";
    if (causales.some((c) => c.id !== data.id && normalize(c.name) === normalize(name))) return "Ya existe una causal con ese nombre.";
    let next;
    if (data.id) {
      const before = causales.find((c) => c.id === data.id);
      if (before.name === name) { setModal(null); return null; }
      // Al renombrar, los servicios ya auditados con el nombre anterior pasan al nuevo.
      // Lo que reportó Extreme (causalExtreme) no se toca: es el dato original del reporte.
      const oldKey = normalize(before.name);
      let afectados = 0;
      const services = (db.services || []).map((s) => {
        if (s.causalAuditada && normalize(s.causalAuditada) === oldKey) { afectados++; return { ...s, causalAuditada: name }; }
        return s;
      });
      next = { ...db, causales: causales.map((c) => c.id === data.id ? { ...c, name } : c), services };
      next = addAudit(next, { userId: session.id, action: "Edición de causal", record: data.id, oldValue: before.name, newValue: `${name}${afectados ? ` (${afectados} servicios auditados actualizados)` : ""}` });
    } else {
      const nc = { id: uid("cau"), name, active: true, paymentType: "", gestion: "", aplicaAuditoria: false };
      next = { ...db, causales: [...causales, nc] };
      next = addAudit(next, { userId: session.id, action: "Creación de causal", record: nc.id, oldValue: "-", newValue: name });
    }
    persist(next);
    setModal(null);
    return null;
  };

  const changeActive = (c, active) => {
    let next = { ...db, causales: causales.map((x) => x.id === c.id ? { ...x, active } : x) };
    next = addAudit(next, { userId: session.id, action: active ? "Reactivación de causal" : "Anulación de causal", record: c.id, oldValue: c.name, newValue: active ? "Activa" : "Anulada" });
    persist(next);
    setConfirmAction(null);
  };

  const addQuick = (name) => save({ id: null, name });

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 220px" }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input" style={{ paddingLeft: 28 }} placeholder="Buscar causal..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="amg-select" style={{ width: 160 }} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todas</option><option value="activa">Activas</option><option value="anulada">Anuladas</option>
        </select>
        <button className="amg-btn primary" onClick={() => setModal({})}><Plus size={14} /> Nueva causal</button>
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Causal</th><th>Tipo de pago</th><th title="Qué pasa con el registro al auditar esta causal en Carga">Gestión</th><th title="Cuántos minutos suma esta causal en el Reporte de productividad">Productividad</th><th title="Si la marcas, los servicios que Extreme cierre con esta causal salen en Monitoreos → Auditorías para llamar al cliente">Aplica para auditoría</th><th>Estado</th><th>Servicios que la usan</th><th></th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} style={c.active ? undefined : { opacity: 0.6 }}>
                <td>{c.name}</td>
                <td>
                  <select className="amg-select" style={{ width: 160, padding: "3px 4px", fontSize: 12.5 }} value={c.paymentType || ""} onChange={(e) => cambiarPago(c, e.target.value)}>
                    <option value="">Sin tipo de pago</option>
                    {c.paymentType && !tiposPago.includes(c.paymentType) && <option value={c.paymentType}>{c.paymentType}</option>}
                    {tiposPago.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </td>
                <td>
                  <select className="amg-select" style={{ width: 170, padding: "3px 4px", fontSize: 12.5, color: c.gestion === "Pendiente" || c.gestion === "Cancelado" || c.gestion === "Devuelto" ? "var(--red)" : undefined }} value={c.gestion || ""} onChange={(e) => cambiarGestion(c, e.target.value)}
                    title="Normal: la causal cierra la gestión (Realizado). Pendiente: en rojo, sigue En gestión y vuelve a Asignación. Cancelado: en rojo, el registro queda cancelado y el Informe de cierre Jamar lo cuenta como cancelación. Devuelto: en rojo y cancelado en Carga; el informe lo cuenta como devuelto.">
                    <option value="">Normal (cierra la gestión)</option><option value="Pendiente">Pendiente (rojo, reprogramar)</option><option value="Cancelado">Cancelado (rojo)</option><option value="Devuelto">Devuelto (rojo)</option>
                  </select>
                </td>
                <td>
                  <select className="amg-select" style={{ width: 230, padding: "3px 4px", fontSize: 12.5 }} value={Prod.reglaDeCausal(c.name, cfgProd.reglas)} onChange={(e) => cambiarProd(c, e.target.value)}>
                    {Prod.ORDEN_REGLAS.map((k) => <option key={k} value={k}>{Prod.etiquetasRegla(cfgProd.config)[k]}</option>)}
                  </select>
                </td>
                <td>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5 }}>
                    <input type="checkbox" className="amg-causal-auditoria" data-causal={c.name} checked={!!c.aplicaAuditoria} onChange={(e) => cambiarAuditoria(c, e.target.checked)} />
                    {c.aplicaAuditoria ? "Sí" : <span style={{ color: "var(--text-faint)" }}>No</span>}
                  </label>
                </td>
                <td><Badge text={c.active ? "Activa" : "Anulada"} color={c.active ? "green" : "gray"} /></td>
                <td className="amg-mono">{usos[normalize(c.name)] || 0}</td>
                <td style={{ display: "flex", gap: 4 }}>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar" onClick={() => setModal(c)}><Pencil size={13} /></button>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title={c.active ? "Anular" : "Reactivar"} onClick={() => setConfirmAction({ causal: c, to: !c.active })}>
                    {c.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>
                {causales.length === 0 ? "No hay causales cargadas. Si ya corriste el SQL de Maestros en Supabase, recarga la página; si no, créalas con \"Nueva causal\"." : "Sin resultados."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-dim)" }}>{rows.length} causales. Las causales no se eliminan: al anularlas dejan de ofrecerse al auditar, pero los servicios que ya las usan las conservan.</div>

      <div className="amg-card" style={{ padding: 14, marginTop: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Tipos de pago</div>
        <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 10 }}>La lista que se ofrece en la columna "Tipo de pago" de cada causal. Puedes agregar o quitar tipos.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {tiposPago.map((t) => (
            <span key={t} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", border: "1px solid var(--border)", borderRadius: 14, fontSize: 12.5 }}>
              {t}<button className="amg-btn ghost" style={{ padding: 0 }} title="Quitar de la lista" onClick={() => quitarTipo(t)}><X size={12} /></button>
            </span>
          ))}
          <input className="amg-input" style={{ width: 170 }} placeholder="Nuevo tipo de pago..." value={nuevoTipo} onChange={(e) => setNuevoTipo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") agregarTipo(); }} />
          <button className="amg-btn" disabled={!nuevoTipo.trim()} onClick={agregarTipo}><Plus size={13} /> Agregar</button>
        </div>
        {errorTipos && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {errorTipos}</div>}
        {errorProd && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {errorProd}</div>}
      </div>

      {sinRegistrar.length > 0 && (
        <div className="amg-card" style={{ padding: 14, marginTop: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Causales en uso que no están en el maestro</div>
          <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 10 }}>Aparecen en servicios (por ejemplo, las que trae el reporte de Extreme) pero aún no están en esta lista. Agrégalas para poder elegirlas al auditar.</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {sinRegistrar.map((n) => <button key={n} className="amg-btn" onClick={() => addQuick(n)}><Plus size={12} /> {n}</button>)}
          </div>
        </div>
      )}

      {modal !== null && <CausalModal data={modal} onSave={save} onClose={() => setModal(null)} />}
      {confirmAction && (
        <ConfirmModal title={confirmAction.to ? "Reactivar causal" : "Anular causal"} danger={!confirmAction.to}
          confirmLabel={confirmAction.to ? "Reactivar" : "Anular"}
          message={confirmAction.to
            ? `"${confirmAction.causal.name}" volverá a ofrecerse al auditar servicios.`
            : `"${confirmAction.causal.name}" dejará de ofrecerse al auditar servicios. Los servicios que ya la usan la conservan.`}
          onConfirm={() => changeActive(confirmAction.causal, confirmAction.to)} onClose={() => setConfirmAction(null)} />
      )}
    </div>
  );
}

function CausalModal({ data, onSave, onClose }) {
  const [name, setName] = useState(data.name || "");
  const [error, setError] = useState("");
  const submit = () => { const err = onSave({ id: data.id || null, name }); if (err) setError(err); };
  return (
    <Modal title={data.id ? "Editar causal" : "Nueva causal"} onClose={onClose} width={520}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!name.trim()} onClick={submit}>Guardar</button></>}>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <label className="amg-label">Nombre de la causal</label>
      <input className="amg-input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && name.trim() && submit()} />
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>
        Se guarda en mayúsculas, igual que las causales de Extreme.{data.id ? " Si cambias el nombre, los servicios ya auditados con el nombre anterior se actualizan; lo que reportó Extreme no se modifica." : ""}
      </div>
    </Modal>
  );
}

/* ============================================================================
   CARGA (servicios enviados desde Asignación: auditoría/edición + cruce con Reporte de Extreme)
============================================================================ */

function CargaModule({ db, persist, addAudit, session, onGoTech, datosFrescos }) {
  const [tab, setTab] = useState("auditoria");
  const nPorAsignar = useMemo(() => gruposPorAsignar(db.services).length, [db.services]);
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap" }}>
        <div className={`amg-tab ${tab === "auditoria" ? "active" : ""}`} onClick={() => setTab("auditoria")}>Auditoría / Edición</div>
        <div className={`amg-tab ${tab === "extreme" ? "active" : ""}`} onClick={() => setTab("extreme")}>Cargar reporte Extreme</div>
        <div className={`amg-tab amg-tab-por-asignar ${tab === "porasignar" ? "active" : ""}`} onClick={() => setTab("porasignar")}>Por asignar{nPorAsignar ? ` (${nPorAsignar})` : ""}</div>
      </div>
      {tab === "porasignar" && <PorAsignar db={db} persist={persist} addAudit={addAudit} session={session} ui={ASIGNACION_UI} />}
      {tab === "extreme" && <ImportarExtreme db={db} persist={persist} addAudit={addAudit} session={session} />}
      {tab === "auditoria" && <AuditoriaCarga db={db} persist={persist} addAudit={addAudit} session={session} onGoTech={onGoTech} datosFrescos={datosFrescos} />}
    </div>
  );
}

function ImportarExtreme({ db, persist, addAudit, session }) {
  const [parsedRows, setParsedRows] = useState(null);
  const [matriz, setMatriz] = useState(null); // hoja completa del reporte (para guardar el histórico de cierre en línea)
  const zonaCoord = useZonaCoord(db); // coordinador de cada departamento (Maestros → Coordinadores)
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [done, setDone] = useState(null);

  const handleFile = (file) => {
    setFileError(""); setDone(null);
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: "array" });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
        const usados = new Set(); // cada fila del reporte se cruza con un producto distinto (un servicio puede tener productos iguales)
        const parsed = rows.slice(4).map((r, idx) => {
          const clave = String(r[1] || "").trim();
          const dash = clave.indexOf("-");
          const servicio = dash > -1 ? clave.slice(0, dash) : clave;
          const codigo = dash > -1 ? clave.slice(dash + 1) : "";
          // Solo reciben resultado los registros abiertos de Carga (los asignados y en gestión). Lo que ya se cerró (día finalizado) o volvió a Pendiente NO se toca:
          // esas filas del reporte quedan "sin coincidencia", para que no reaparezcan registros de días cerrados ni se pise lo que ya está en el histórico.
          let match = null, razon = "";
          if (servicio) {
            const todos = db.services.filter((s) => s.servicioExterno === servicio && s.productoExternoCodigo === codigo && !(s.asig && s.asig.anulada));
            const abiertos = todos.filter((s) => !s.finalizedAt && s.estadoGestion !== "Pendiente");
            // Las copias canceladas (duplicados, cancelados por Jamar) se usan solo si no queda otro registro.
            const cancelada = (s) => !!(s.asig && s.asig.cancelada);
            const candidatos = [...abiertos.filter((s) => !cancelada(s)), ...abiertos.filter(cancelada)];
            match = candidatos.find((s) => !usados.has(s.id)) || null;
            // Registros antiguos que agrupaban varias unidades: pueden recibir más de una fila del reporte.
            if (!match) match = candidatos.find((s) => Math.round(s.quantity || 1) > 1) || null;
            if (match) usados.add(match.id);
            else if (todos.length && !abiertos.length) razon = todos.some((s) => s.finalizedAt) ? "El día ya se finalizó" : "Volvió a Pendiente (sin asignar)";
          }
          return {
            rowNumber: idx + 5, clave, servicio, codigo,
            estado: String(r[2] || "").trim(), causal: String(r[16] || "").trim(), diagnostico: String(r[17] || "").trim(),
            match, razon, skip: !clave,
          };
        }).filter((r) => !r.skip);
        setParsedRows(parsed);
        setMatriz(rows);
      } catch (err) {
        setFileError("No se pudo leer el archivo. Verifica que sea el Reporte detallado de encuestas de Extreme.");
      }
    };
    reader.onerror = () => setFileError("No se pudo leer el archivo.");
    reader.readAsArrayBuffer(file);
  };

  const matched = (parsedRows || []).filter((r) => r.match);
  const unmatched = (parsedRows || []).filter((r) => !r.match);

  // Filas sin coincidencia en Carga que sí están en el Histórico de asignación (días ya finalizados): también se actualizan con lo que dice Extreme.
  const [histPlan, setHistPlan] = useState([]);
  const [histCargando, setHistCargando] = useState(false);
  const [histError, setHistError] = useState("");
  useEffect(() => {
    setHistPlan([]); setHistError("");
    if (!parsedRows) return;
    const filas = parsedRows.filter((r) => !r.match && r.servicio);
    if (!filas.length) return;
    let vivo = true;
    setHistCargando(true);
    const d = new Date(); d.setDate(d.getDate() - DIAS_HISTORICO_EXTREME);
    const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    historiaDeServicios(filas.map((r) => r.servicio))
      .then((historia) => { if (vivo) setHistPlan(planHistoricoExtreme({ filas, historia, technicians: db.technicians, causales: db.causales, desde })); })
      .catch((e) => { if (vivo) setHistError(e.message); })
      .finally(() => { if (vivo) setHistCargando(false); });
    return () => { vivo = false; };
  }, [parsedRows]);
  const histPorFila = useMemo(() => new Map(histPlan.map((x) => [x.fila.rowNumber, x])), [histPlan]);
  const histCambian = histPlan.filter((x) => x.patch);
  const histIgual = histPlan.length - histCambian.length;
  const sinNada = unmatched.length - histPlan.length;

  const confirmImport = async () => {
    // Primero el histórico de los días finalizados (es lo que no se podía actualizar).
    let histRes = { actualizados: 0, errores: [] };
    if (histCambian.length) histRes = await aplicarPlanHistorico(histCambian);
    let services = [...db.services];
    matched.forEach((r) => {
      services = services.map((s) => s.id === r.match.id
        ? {
            ...s, causalExtreme: r.causal, diagnostico: r.diagnostico, estadoExtreme: r.estado,
            // Servicios que vienen de Asignación: lo que Extreme reporta como realizado pasa a Realizado.
            // Lo no realizado se queda "En gestión" hasta "Finalizar día", que lo registra en el histórico
            // como No realizado y lo devuelve a pendientes.
            // Un registro cancelado no pasa a Realizado por el reporte (seguiría contando como realizado en el histórico).
            estadoGestion: s.asig && !s.asig.cancelada && r.estado === "Realizado" ? "Realizado" : s.estadoGestion,
          }
        : s);
    });
    let next = { ...db, services };
    next = addAudit(next, { userId: session.id, action: "Importación de reporte Extreme", record: fileName, oldValue: "-", newValue: `${matched.length} servicios actualizados con causal/diagnóstico, ${histRes.actualizados} registros del histórico de asignación actualizados, ${unmatched.length - histPlan.length} sin coincidencia` });
    persist(next);
    setDone({ matched: matched.length, unmatched: sinNada, historico: histRes.actualizados, historicoIgual: histIgual, historicoErrores: histRes.errores });
    setParsedRows(null);
    // Histórico de cierre en línea: todas las filas del reporte (no solo las que cruzan con Carga) con su hora fin de trabajo, técnico, coordinador, departamento y municipio.
    try {
      const exactos = new Map(matched.map((r) => [`${r.servicio}|${r.codigo}`, r.match]));
      const porServicio = new Map();
      (db.services || []).forEach((s) => { if (s.servicioExterno && !(s.asig && s.asig.anulada)) { const cur = porServicio.get(s.servicioExterno); if (!cur || (cur.finalizedAt && !s.finalizedAt)) porServicio.set(s.servicioExterno, s); } });
      const filas = filasDeEncuestas(matriz || [], { archivo: fileName, userId: session.id, techs: db.technicians, servicios: (sv, cod) => exactos.get(`${sv}|${cod}`) || porServicio.get(sv) || null, coordDe: (d) => zonaCoord.coordDe(d) });
      const n = await guardarCierres(filas);
      setDone((d) => ({ ...d, cierres: n }));
    } catch (e) {
      setDone((d) => ({ ...d, cierreError: e.message }));
    }
    setMatriz(null);
  };

  return (
    <div>
      {done && (
        <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}>
          <Check size={15} /> Se actualizó causal/diagnóstico en {done.matched} servicios de Carga.
          {done.historico > 0 && <> Se actualizaron {done.historico} registros del Histórico de asignación (días ya finalizados).</>}
          {done.historicoIgual > 0 && <> {done.historicoIgual} del histórico ya estaban iguales a Extreme.</>}
          {done.historicoErrores && done.historicoErrores.length > 0 && <> No se pudieron actualizar {done.historicoErrores.length} del histórico ({done.historicoErrores.slice(0, 3).join("; ")}).</>}
          {" "}{done.unmatched} filas del reporte no tenían un servicio+código coincidente en Carga ni en el histórico de los últimos {DIAS_HISTORICO_EXTREME} días (probablemente ese servicio no se envió desde Asignación).
          {done.cierres != null && <> Además se guardaron {done.cierres} cierres en el histórico del reporte "Cierre en línea".</>}
          {done.cierreError && <> No se pudo guardar el histórico de cierre en línea ({done.cierreError}). Si es la primera vez, falta correr el SQL del cierre en línea (sql/54) en Supabase.</>}
        </div>
      )}

      {!parsedRows && (
        <div className="amg-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.6 }}>
            Sube el archivo <b>"Reporte detallado de encuestas"</b> tal como lo entrega Extreme (.xls). Se cruza automáticamente por la llave Servicio-Código que trae el reporte, y se rellenan Causal, Diagnóstico y Estado en los servicios que ya estén en Carga (enviados desde Asignación o importados desde la Plantilla). No se toca la "Causal auditada" que hayas corregido manualmente. Lo que ya se cerró (día finalizado) no se toca en Carga, pero sí se actualiza en el Histórico de asignación (causal, estado, diagnóstico y resultado de Extreme; la causal auditada corregida a mano no se cambia). Lo que volvió a Pendiente no se toca en Carga.
          </div>
          <label className="amg-btn primary" style={{ cursor: "pointer", width: "fit-content" }}>
            <Upload size={14} /> Seleccionar Reporte de Extreme (.xls)
            <input type="file" accept=".xls,.xlsx" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
          </label>
          {fileError && <div className="amg-alert danger" style={{ marginTop: 12 }}><AlertTriangle size={14} /> {fileError}</div>}
        </div>
      )}

      {parsedRows && (
        <div>
          <div style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 12.5 }}>
            <span style={{ color: "var(--green)" }}>{matched.length} con coincidencia en Carga</span>
            <span style={{ color: "var(--blue, var(--green))" }}>{histCargando ? "Buscando en el histórico…" : `${histPlan.length} en el histórico de asignación (${histCambian.length} cambian)`}</span>
            <span style={{ color: "var(--accent)" }}>{histCargando ? unmatched.length : sinNada} sin coincidencia</span>
          </div>
          {histError && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> No se pudo revisar el histórico de asignación ({histError}). Se actualizará solo Carga.</div>}
          {histCambian.some((x) => x.patch.causal_auditada === "PENDIENTE") && <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 10 }}>En el histórico, lo que no se ha auditado queda con causal auditada <b>PENDIENTE</b> hasta que un administrador la corrija (Histórico de asignación → editar).</div>}
          <div className="amg-card" style={{ maxHeight: 420, overflow: "auto" }}>
            <TablaOrdenable className="amg-table">
              <thead><tr><th>Fila</th><th>Servicio</th><th>Código</th><th>Estado</th><th>Causal</th><th>Diagnóstico</th><th></th></tr></thead>
              <tbody>
                {parsedRows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="amg-mono">{r.rowNumber}</td>
                    <td className="amg-mono">{r.servicio}</td>
                    <td className="amg-mono">{r.codigo}</td>
                    <td>{r.estado}</td>
                    <td>{r.causal}</td>
                    <td><HoverText text={r.diagnostico} /></td>
                    <td>{r.match ? <Badge text="OK" color="green" /> : histPorFila.get(r.rowNumber) ? (() => { const h = histPorFila.get(r.rowNumber); return <><Badge text={`Histórico ${String(h.hist.day).slice(8, 10)}/${String(h.hist.day).slice(5, 7)}`} color={h.patch ? "blue" : "green"} /><div style={{ fontSize: 10.5, color: "var(--text-faint)", marginTop: 2 }}>{h.patch ? "Se actualiza el histórico" : "Ya está igual"}</div></>; })() : <><Badge text="Sin coincidencia" color="amber" />{r.razon && <div style={{ fontSize: 10.5, color: "var(--text-faint)", marginTop: 2 }}>{r.razon}</div>}</>}</td>
                  </tr>
                ))}
              </tbody>
            </TablaOrdenable>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
            <button className="amg-btn" onClick={() => { setParsedRows(null); setFileName(""); }}>Elegir otro archivo</button>
            <button className="amg-btn primary" disabled={histCargando || (matched.length === 0 && histCambian.length === 0 && unmatched.length === 0)} onClick={confirmImport}>Actualizar {matched.length} en Carga{histCambian.length ? ` y ${histCambian.length} del histórico` : ""}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AuditoriaCarga({ db, persist, addAudit, session, onGoTech, datosFrescos }) {
  const L = useLookups(db);
  const [techId, setTechId] = useState("");
  const [servicioQ, setServicioQ] = useState("");
  const [causalQ, setCausalQ] = useState("");
  const [cambiosOpen, setCambiosOpen] = useState(false); // quién modificó los registros (solo administrador)
  const [masivoCarga, setMasivoCarga] = useState(false); // carga masiva de servicios desde la plantilla
  const [asigCsvOpen, setAsigCsvOpen] = useState(false); // cargar a Carga la asignación descargada en CSV (cuando no se envió a Carga)
  const [estadoQ, setEstadoQ] = useState("");
  const [extremeQ, setExtremeQ] = useState(""); // "" = todos · "con" = ya trae reporte de Extreme · "sin" = todavía no · "usar" = los que muestran el botón «Usar Extreme»
  const [auditadoQ, setAuditadoQ] = useState("");
  const [regionQ, setRegionQ] = useState("");
  const [coordQ, setCoordQ] = useState(""); // coordinador (según la región que atiende el registro, Maestros → Coordinadores)
  const [empresaFQ, setEmpresaFQ] = useState(""); // empresa del servicio ("" = todas)
  const [tipoQ, setTipoQ] = useState(""); // tipo de servicio, la OBSERVACION del CSV ("" = todos)
  // Por defecto muestra solo los servicios de hoy (la fecha se toma al abrir la pantalla, así cambia cada día).
  const [dateFrom, setDateFrom] = useState(todayISO());
  const [dateTo, setDateTo] = useState(todayISO());
  // Servicios que el técnico marcó como realizados desde su ruta (con hora y ubicación): solo informativo, el estado oficial lo sigue dando la auditoría.
  const [reportesRuta, setReportesRuta] = useState([]);
  useEffect(() => {
    let alive = true;
    cargarReportesRuta({ from: dateFrom || undefined, to: dateTo || undefined }).then((r) => { if (alive) setReportesRuta(r.filter((x) => x.done)); }).catch(() => { if (alive) setReportesRuta([]); });
    return () => { alive = false; };
  }, [dateFrom, dateTo]);
  const reporteRutaDe = useMemo(() => new Map(reportesRuta.map((r) => [`${r.day}|${r.servicio}|${r.technician_id}`, r])), [reportesRuta]);
  const [fotosDe, setFotosDe] = useState(null); // reporte del técnico cuyas fotos de cierre se están viendo
  const [editing, setEditing] = useState(null);
  const [regionInfo, setRegionInfo] = useState({ byDept: {}, nameOf: {} });
  const [finalizar, setFinalizar] = useState(false);
  const [cierreAuto, setCierreAuto] = useState(null); // cierre automático de las 11:59 pm (null = sin leer)
  useEffect(() => { cargarCierreAuto().then((c) => setCierreAuto(c.activo)).catch(() => setCierreAuto(null)); }, []);
  const [wspAviso, setWspAviso] = useState("");
  const esAdmin = session.role === "admin";
  const [anular, setAnular] = useState(null); // { ids, etiqueta } registros por anular (solo administrador)
  const [motivoAnular, setMotivoAnular] = useState("");
  const [llamarA, setLlamarA] = useState(null); // { cliente, numeros } cuando el registro tiene varios teléfonos y hay que elegir a cuál llamar
  const [cancelarOpen, setCancelarOpen] = useState(false);
  const [mapaOpen, setMapaOpen] = useState(false); // mapa de rutas por región
  const [cambioFecha, setCambioFecha] = useState(null); // fecha elegida para el documento de Cambio de técnico; null = cerrado
  const zona = useZonaCoord(db); // coordinador de cada departamento (filtro y CSV)
  const [sel, setSel] = useState(() => new Set()); // registros marcados para acciones masivas
  const [masivo, setMasivo] = useState(null); // null | "tecnico" | "causal"
  const [devolver, setDevolver] = useState(null); // null = cerrado; { ids } = devolver solo esos registros; {} = devolver un día
  const canFinalizar = session.role === "admin" || session.role === "operador";
  const canDevolver = session.role === "admin";

  // Región de cada servicio: la guarda Asignación; para los demás se deduce del departamento.
  useEffect(() => {
    let alive = true;
    const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
    maestrosApi.fetchAll("geo_abbreviations", "*", "abbr").then((abbr) => {
      if (!alive) return;
      const byDept = {}, nameOf = {};
      abbr.filter((a) => a.level === "MUNICIPIO").forEach((a) => {
        const key = plain(a.name);
        byDept[key] = a.region_id;
        const bonito = DEPARTAMENTOS_CO.find((d) => plain(d) === key || plain(d).replace(/^LA /, "") === key) || key.charAt(0) + key.slice(1).toLowerCase();
        if (!nameOf[a.region_id]) nameOf[a.region_id] = bonito;
      });
      setRegionInfo({ byDept, nameOf, plain, abbr });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const regionOf = (s) => (s.asig && s.asig.region != null ? s.asig.region : (regionInfo.plain ? (regionInfo.byDept[regionInfo.plain(s.departamentoExterno)] ?? null) : null));
  // El coordinador va por región, como en Asignación: se toma el departamento que atiende el registro.
  const deptoAtiende = (s) => deptoPorRegion((s.asig && s.asig.depto) || s.departamentoExterno, regionOf(s), regionInfo.abbr);
  const coordDeRegistro = (depto, s) => zona.coordDe(s ? deptoAtiende(s) : depto);
  // Días anteriores que siguen en Carga (por ejemplo, con causales de Extreme sin auditar): se avisan, porque la tabla muestra por defecto solo hoy.
  // Se avisa de diciembre de 2026 en adelante: lo que quedó de octubre y noviembre no sale en el aviso.
  const diasAtrasados = Object.entries(activosDeCarga(db.services).filter((s) => s.date && s.date >= "2026-12-01" && s.date < todayISO()).reduce((m, s) => {
    const d = m[s.date] || (m[s.date] = { n: 0, sinAuditar: 0 });
    d.n += 1; if (faltaAuditar(s)) d.sinAuditar += 1;
    return m;
  }, {})).sort(([a], [b]) => b.localeCompare(a));
  const regionLabel = (r) => (r === null || r === undefined ? "-" : `Región ${r}${regionInfo.nameOf[r] ? ` (${regionInfo.nameOf[r]})` : ""}`);

  // Carga solo muestra lo enviado desde Asignación y aún no finalizado: lo pendiente está en Asignación
  // y lo finalizado pasó al histórico.
  const registros = (db.services || []).filter((s) => s.servicioExterno && !s.finalizedAt && (s.estadoGestion || "Realizado") !== "Pendiente");
  // Gestión de Instalación de TV de los servicios que están en Carga: lo que el técnico debe saber (instalar, cobrar y el comentario que dejó quien llamó).
  // Se muestra en la tabla y viaja en el WhatsApp al técnico. Sin el módulo de TV listo, la tabla sigue igual.
  const serviciosCarga = useMemo(() => [...new Set(registros.map((s) => String(s.servicioExterno)))].sort().join("|"), [registros]);
  const [ofertasTv, setOfertasTv] = useState(() => new Map());
  useEffect(() => {
    if (!serviciosCarga) { setOfertasTv(new Map()); return undefined; }
    let vivo = true;
    loadOffersByServicio(serviciosCarga.split("|")).then((l) => { if (vivo) setOfertasTv(new Map(l.map((o) => [String(o.servicio), o]))); }).catch(() => { if (vivo) setOfertasTv(new Map()); });
    return () => { vivo = false; };
  }, [serviciosCarga]);
  const textoTvDe = (s) => { const o = ofertasTv.get(String(s.servicioExterno)); return o && (o.estado === "Aceptó" || o.estado === "Indeciso" || String(o.observacion || "").trim()) ? tvTexto(o) : ""; };
  const regionesPresentes = useMemo(() => Array.from(new Set(registros.map(regionOf).filter((r) => r !== null))).sort((a, b) => a - b), [registros, regionInfo]);
  const empresaDeReg = (s) => (s.asig && s.asig.empresa) || "JAMAR"; // misma empresa que muestra la columna Empresa
  // Tipo de servicio = la OBSERVACION del CSV. Las instalaciones de TV son INSTTV, igual que en el Histórico.
  const tipoDeReg = (s) => {
    if (esParticular(s.servicioExterno)) return CODIGO_INSTTV;
    const v = String((s.asig && s.asig.tipo) || s.serviceType || "").trim();
    return /^instalaci[oó]n de tv$/i.test(v) ? CODIGO_INSTTV : v;
  };
  // La instalación de TV de un cliente de Jamar se muestra como un registro aparte (PARTICULAR · INSTTV), igual que en el Histórico.
  const instalacionTvDe = (s) => { const o = ofertasTv.get(String(s.servicioExterno)); return tvLlevaInstalacion(o) && !esParticular(s.servicioExterno) ? o : null; };
  const hayInstalacionesTv = registros.some(instalacionTvDe);
  const empresasPresentes = Array.from(new Set([...registros.map(empresaDeReg), ...(hayInstalacionesTv ? ["PARTICULAR"] : [])])).sort((a, b) => a.localeCompare(b, "es"));
  const tiposPresentes = Array.from(new Set([...registros.map(tipoDeReg), ...(hayInstalacionesTv ? [CODIGO_INSTTV] : [])].filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
  const gestionDe = useMemo(() => gestionDeCausal(db.causales), [db.causales]); // gestión de cada causal (Maestros → Causales): Pendiente, Cancelado o normal
  const causalesDistintas = useMemo(() => Array.from(new Set(registros.map((s) => s.causalAuditada).filter(Boolean))).sort(), [registros]); // filtro por causal auditada

  const pasaEmpresaYTipo = (s) => (!empresaFQ || empresaDeReg(s) === empresaFQ) && (!tipoQ || tipoDeReg(s) === tipoQ);
  const pasaFiltros = (s, conTecnico = true, conEmpresaYTipo = true) =>
    (!conTecnico || !techId || (techId === "__none" ? !s.technicianId : s.technicianId === techId)) &&
    coincideBusqueda(s, servicioQ) &&
    (!causalQ || s.causalAuditada === causalQ) &&
    (!estadoQ || s.estadoExtreme === estadoQ) &&
    (!extremeQ || (extremeQ === "usar" ? !s.causalAuditada && !!s.causalExtreme : tieneReporteExtreme(s) === (extremeQ === "con"))) &&
    (!regionQ || String(regionOf(s)) === regionQ) &&
    (!conEmpresaYTipo || pasaEmpresaYTipo(s)) &&
    (!coordQ || zona.pasa(deptoAtiende(s), "", coordQ)) &&
    (!auditadoQ || (auditadoQ === "si" ? !!s.causalAuditada : !s.causalAuditada)) &&
    (!dateFrom || (s.date || "") >= dateFrom) &&
    (!dateTo || (s.date || "") <= dateTo);
  const base = registros.filter((s) => pasaFiltros(s, true, false)).sort((a, b) => {
    // Por región; dentro de la región, por el orden de la tabla de Personal (Orden 1 primero), luego orden de ruta.
    const ra = regionOf(a), rb = regionOf(b);
    if (ra !== rb) return (ra ?? 999) - (rb ?? 999);
    const ta = L.techById[a.technicianId]?.name || a.tecnico2Nombre || "", tb = L.techById[b.technicianId]?.name || b.tecnico2Nombre || "";
    if (!!ta !== !!tb) return ta ? -1 : 1;
    const oa = L.techById[a.technicianId]?.assignOrder ?? 9999, ob = L.techById[b.technicianId]?.assignOrder ?? 9999;
    if (oa !== ob) return oa - ob;
    return ta.localeCompare(tb, "es") || (a.rutaOrden ?? 999) - (b.rutaOrden ?? 999) || (b.date || "").localeCompare(a.date || "") || String(a.servicioExterno).localeCompare(String(b.servicioExterno)) || 0;
  });

  const rows = base.filter(pasaEmpresaYTipo);
  // Lo que pinta la tabla: los registros y, debajo del último de cada servicio con instalación de TV, la fila de esa instalación. Esa fila es de consulta: no se audita,
  // no se selecciona y no suma en los totales. Con un filtro de causal, de Extreme o de auditado no sale.
  const conTv = !causalQ && !estadoQ && !extremeQ && !auditadoQ && (!empresaFQ || empresaFQ === "PARTICULAR") && (!tipoQ || tipoQ === CODIGO_INSTTV);
  const instalaciones = conTv ? instalacionesPorServicio(base, (servicio) => ofertasTv.get(servicio)) : new Map();
  const enRows = new Set(rows);
  const filasTabla = [];
  base.forEach((s) => {
    if (enRows.has(s)) filasTabla.push({ s });
    const tv = instalaciones.get(String(s.servicioExterno));
    if (tv && tv.s === s) filasTabla.push({ s, tv: tv.o });
  });

  const saveEdit = (data) => {
    let next;
    if (data.id) {
      const before = registros.find((s) => s.id === data.id);
      // Si se cambia el técnico, el registro conserva a quién se lo entregó Asignación (para el cambio de técnico de Carga).
      const asigNueva = before ? asigConOriginal(before, data.technicianId, (id) => L.techById[id]?.name) : undefined;
      next = { ...db, services: db.services.map((s) => {
        if (s.id !== data.id) return s;
        const fusion = { ...s, ...data, ...(asigNueva && asigNueva !== before.asig ? { asig: { ...(data.asig || asigNueva), tecnicoOriginal: asigNueva.tecnicoOriginal } } : {}) };
        // Un servicio devuelto (ALMACEN / SOBRECARGA / EMPAQUE COLCHONES) al que se le asigna técnico deja de estar "devuelto".
        let fin = !s.technicianId && fusion.technicianId ? { ...fusion, ...sinMarcaDevolucion(fusion) } : fusion;
        // Causal auditada a mano: la gestión y el estado cambian según la causal (si no viene de Extreme).
        if ((s.causalAuditada || "") !== (fin.causalAuditada || "") && fin.causalAuditada) fin = { ...fin, ...patchAuditoriaManual(fin, gestionDe) };
        return fin;
      }) };
      if (before && before.causalAuditada !== data.causalAuditada) {
        next = addAudit(next, { userId: session.id, action: "Auditoría de causal", record: data.id, oldValue: before.causalAuditada || "-", newValue: data.causalAuditada || "-" });
      }
      if (before && data.departamentoExterno !== undefined && (before.departamentoExterno || "") !== (data.departamentoExterno || "")) {
        next = addAudit(next, { userId: session.id, action: "Cambio de departamento (Carga)", record: data.id, oldValue: before.departamentoExterno || "-", newValue: data.departamentoExterno || "-" });
      }
      if (before && data.ciudadExterna !== undefined && (before.ciudadExterna || "") !== (data.ciudadExterna || "")) {
        next = addAudit(next, { userId: session.id, action: "Cambio de ciudad (Carga)", record: data.id, oldValue: before.ciudadExterna || "-", newValue: data.ciudadExterna || "-" });
      }
      // Qué cambió, campo por campo (antes → después), para poder validar quién modificó qué.
      const cambios = [];
      if (before) {
        if ((before.technicianId || "") !== (data.technicianId || "")) cambios.push(`técnico: ${L.techById[before.technicianId]?.name || before.tecnico2Nombre || "-"} → ${L.techById[data.technicianId]?.name || "-"}`);
        [["date", "fecha"], ["servicioExterno", "servicio"], ["productoExternoNombre", "producto"], ["clienteNombre", "cliente"], ["tecnico3Nombre", "apoyo"], ["estadoExtreme", "estado Extreme"], ["causalExtreme", "causal Extreme"], ["diagnostico", "diagnóstico"],
          ["departamentoExterno", "departamento"], ["ciudadExterna", "ciudad"], ["direccion", "dirección"]]
          .forEach(([k, n]) => { if (data[k] !== undefined && String(before[k] ?? "") !== String(data[k] ?? "")) cambios.push(`${n}: ${before[k] || "-"} → ${data[k] || "-"}`); });
        if (data.quantity !== undefined && Number(before.quantity || 1) !== Number(data.quantity || 1)) cambios.push(`cantidad: ${before.quantity || 1} → ${data.quantity}`);
      }
      next = addAudit(next, { userId: session.id, action: "Edición de servicio (Carga)", record: data.id, oldValue: before ? `${before.servicioExterno} · ${before.productoExternoNombre || "-"}` : "-", newValue: (cambios.join("; ") || "sin cambios en los datos del servicio").slice(0, 480) });
      // Productos agregados al mismo servicio: registros nuevos con el mismo cliente, dirección, técnico y ruta, sin resultado (quedan En gestión). Los datos propios del producto de
      // Asignación (producto, código, tiempo, notas...) no se copian.
      const extras = data.productosExtra || [];
      if (extras.length) {
        const base = next.services.find((s) => s.id === data.id);
        const PROPIOS = ["producto", "codigo", "tiempo", "tiempoArmado", "tiempoFuente", "linea", "sublinea", "complejidad", "empotrable", "personas", "perfil", "km", "tipoArmado", "unidad", "unidades", "notas", "solucion", "primerPiso", "cancelada", "anulada", "devueltoFecha", "motivoDevolucion", "sinAsignarCierre"];
        const asigBase = Object.fromEntries(Object.entries(base.asig || {}).filter(([k]) => !PROPIOS.includes(k)));
        const nuevos = [];
        extras.forEach((l) => {
          const n = Math.max(1, Math.round(Number(l.quantity)) || 1);
          for (let u = 1; u <= n; u++) {
            nuevos.push({
              ...base, id: uid("srv"), productoExternoCodigo: l.code || "", productoExternoNombre: l.name || "", quantity: 1, tiempoMin: l.tiempoMin ?? null,
              asig: { ...asigBase, ...(n > 1 ? { unidad: u, unidades: n } : {}) },
              estadoGestion: "En gestión", estadoExtreme: "", causalExtreme: "", causalAuditada: "", diagnostico: "", productId: null, observacionTrabajo: null, armado: null, observation: "",
              responsibleUserId: session.id, createdAt: new Date().toISOString(), finalizedAt: null, finalizedBy: null,
            });
          }
        });
        next = { ...next, services: [...nuevos, ...next.services] };
        next = addAudit(next, { userId: session.id, action: "Producto agregado a un servicio (Carga)", record: nuevos[0].id, oldValue: "-", newValue: `${base.servicioExterno} · ${nuevos.length === 1 ? nuevos[0].productoExternoNombre || "-" : `${nuevos.length} productos`}` });
      }
    } else {
      // Un servicio puede traer varios productos (lineas): se crea un registro por cada unidad, igual que en el resto de Carga.
      const { lineas = [], ...base } = data;
      const lista = lineas.length ? lineas : [{ code: base.productoExternoCodigo, name: base.productoExternoNombre, quantity: base.quantity || 1, tiempoMin: base.tiempoMin ?? null }];
      const creados = [];
      lista.forEach((l) => {
        const n = Math.max(1, Math.round(Number(l.quantity)) || 1);
        for (let u = 1; u <= n; u++) {
          const rec = {
            ...base, id: uid("srv"), productoExternoCodigo: l.code || "", productoExternoNombre: l.name || "", quantity: 1, tiempoMin: l.tiempoMin ?? null,
            asig: n > 1 ? { ...(base.asig || {}), unidad: u, unidades: n } : base.asig,
            responsibleUserId: session.id, createdAt: new Date().toISOString(), productId: null, observacionTrabajo: null, armado: null, observation: "",
          };
          // Un servicio agregado a mano nace En gestión, como los que llegan de Asignación (antes nacía Realizado y sin causal: al finalizar el día quedaba en el histórico con ARMADO? vacío).
          // Si al agregarlo ya se eligió una causal, la gestión sigue a la causal (igual que al auditar un registro).
          creados.push(rec.causalAuditada ? { ...rec, ...patchAuditoriaManual(rec, gestionDe) } : { ...rec, estadoGestion: "En gestión" });
        }
      });
      next = { ...db, services: [...creados, ...db.services] };
      next = addAudit(next, { userId: session.id, action: "Servicio agregado manualmente (Carga)", record: creados[0].id, oldValue: "-", newValue: `${base.servicioExterno} · ${creados.length === 1 ? creados[0].productoExternoNombre || "-" : `${creados.length} productos`}` });
    }
    persist(next);
    setEditing(null);
  };

  // Asignación descargada en CSV: se aplica a los servicios que siguen Pendientes (técnico, apoyo, ruta y En gestión), igual que Enviar a Carga. Queda en la auditoría.
  const cargarAsignacionCsv = async (plan, archivo) => {
    const r = aplicarAsignacionCsv(db.services, plan.items);
    if (!r.asignados) throw new Error("No hay nada por asignar: los servicios ya están en Carga o no están en la base.");
    const R = plan.resumen;
    const ok = await persist(addAudit({ ...db, services: r.services }, { userId: session.id, action: "Asignación cargada a Carga desde CSV", record: archivo || "CSV de asignación", oldValue: "-",
      newValue: `${R.porAsignar} servicios (${r.asignados} registros) asignados a ${R.tecnicos} técnicos; ${R.yaEnCarga} ya estaban en Carga, ${R.noEncontrados} no estaban en la base, ${R.sinTecnico} sin técnico, ${R.conError} con error`.slice(0, 480) }));
    if (ok === false) throw new Error("No se pudo guardar en Carga. Revisa tu conexión e inténtalo de nuevo.");
    return `${R.porAsignar} servicios (${r.asignados} registros de producto) pasaron a Carga En gestión con su técnico, apoyo y orden de ruta.${R.conError || R.noEncontrados || R.sinTecnico ? ` Quedaron sin tocar: ${R.conError} con error, ${R.noEncontrados} que no están en la base y ${R.sinTecnico} sin técnico en el CSV.` : ""}`;
  };

  // Carga masiva (plantilla transversal): cada servicio listo entra a Carga En gestión con su técnico (y apoyo), un registro por unidad de producto. La ruta sigue al último del técnico ese día.
  const cargarServiciosMasivo = async (listos, { masters }) => {
    const creados = [], rutas = new Map();
    listos.forEach((g) => {
      if (!g.tecnico) { creados.push(...registrosParaCarga(g, { masters, session, uid })); return; } // sin técnico: también queda En gestión en Carga (se asigna después desde Carga)
      const k = `${g.tecnico.id}|${g.fecha}`;
      const base = rutas.has(k) ? rutas.get(k) : db.services.filter((s) => s.technicianId === g.tecnico.id && s.date === g.fecha && s.estadoGestion === "En gestión").reduce((m, s) => Math.max(m, s.rutaOrden || 0), 0);
      const recs = registrosParaCarga(g, { masters, session, uid, rutaInicial: base + 1 });
      rutas.set(k, base + recs.length); creados.push(...recs);
    });
    // Reprogramaciones de TUGO (mismo número): los pendientes anteriores se anulan para que no queden en Asignación.
    const { services: previos, anulados } = anularPendientesReprogramados(db.services, listos, { userId: session.id, hoy: todayISO() });
    const reprog = listos.filter((g) => g.reprograma);
    const ok = await persist(addAudit({ ...db, services: [...creados, ...previos] }, { userId: session.id, action: "Carga masiva de servicios (Carga)", record: `${listos.length} servicios`, oldValue: "-", newValue: `${listos.length} servicios (${creados.length} registros)${reprog.length ? `, ${reprog.length} reprogramados (${anulados} pendientes anulados)` : ""}: ${listos.slice(0, 12).map((g) => g.servicio).join(", ")}${listos.length > 12 ? "..." : ""}`.slice(0, 480) }));
    if (ok === false) throw new Error("No se pudieron guardar los servicios. Revisa tu conexión e inténtalo de nuevo.");
    const sinTec = listos.filter((g) => !g.tecnico).length;
    return `${listos.length} servicio(s) cargados (${creados.length} registro(s) de producto): ${listos.length - sinTec} En gestión en Carga con su técnico${sinTec ? ` y ${sinTec} En gestión en Carga sin técnico (asígnalos desde Carga con el lápiz o la reasignación masiva)` : ""}.${reprog.length ? ` ${reprog.length} eran reprogramaciones: se anularon ${anulados} registro(s) pendiente(s) anteriores.` : ""}`;
  };

  // Registros antiguos que agrupaban varias unidades iguales: se separan en uno por producto.
  const dividir = (s) => {
    const n = Math.round(s.quantity || 1);
    if (n < 2) return;
    const parte = (i) => ({
      ...s, id: i === 0 ? s.id : uid("srv"), quantity: 1, createdAt: i === 0 ? s.createdAt : new Date().toISOString(),
      tiempoMin: s.tiempoMin ? Math.round(s.tiempoMin / n) : s.tiempoMin,
      asig: s.asig ? { ...s.asig, unidad: i + 1, unidades: n } : s.asig,
    });
    const partes = Array.from({ length: n }, (_, i) => parte(i));
    const services = db.services.flatMap((x) => (x.id === s.id ? partes : [x]));
    persist(addAudit({ ...db, services }, { userId: session.id, action: "División de servicio por producto (Carga)", record: s.id, oldValue: `${s.servicioExterno} · ${s.productoExternoNombre} x${n}`, newValue: `${n} registros de 1 producto` }));
  };

  // Selección múltiple: solo cuenta lo que se ve con los filtros actuales.
  const seleccionados = rows.filter((s) => sel.has(s.id));
  const todosMarcados = rows.length > 0 && seleccionados.length === rows.length;
  const alternar = (id) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const marcarTodos = () => setSel(todosMarcados ? new Set() : new Set(rows.map((s) => s.id)));

  const reasignarMasivo = ({ tecnicoId, apoyo, apoyoId }) => {
    // Sin técnico: los registros seleccionados que tienen técnico quedan en Carga sin técnico, sin apoyo y sin orden de ruta (los que ya no tenían técnico no se tocan).
    if (tecnicoId === SIN_TECNICO_OPC) {
      const ids = new Set(seleccionados.filter((s) => s.technicianId).map((s) => s.id));
      if (!ids.size) { setMasivo(null); return; }
      const services = db.services.map((s) => (ids.has(s.id) ? { ...s, technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, ...(s.asig ? { asig: { ...s.asig, motivoSinTecnico: QUITADO_EN_CARGA } } : {}) } : s));
      persist(addAudit({ ...db, services }, { userId: session.id, action: "Reasignación masiva (Carga)", record: `${ids.size} registros`, oldValue: "-", newValue: "Sin técnico (se quitó el técnico y el apoyo)" }));
      setMasivo(null); setSel(new Set());
      return;
    }
    const tech = db.technicians.find((t) => t.id === tecnicoId), helper = apoyoId ? db.technicians.find((t) => t.id === apoyoId) : null;
    if (!tech) return;
    const ids = new Set(seleccionados.map((s) => s.id));
    const services = db.services.map((s) => (ids.has(s.id) ? { ...s, ...(!s.technicianId ? sinMarcaDevolucion(s) : {}), asig: asigConOriginal(s, tech.id, (id) => L.techById[id]?.name), technicianId: tech.id, tecnico2Nombre: tech.name, tecnico3Nombre: apoyo === "quitar" ? "" : apoyo === "poner" && helper ? helper.name : s.tecnico3Nombre } : s));
    persist(addAudit({ ...db, services }, { userId: session.id, action: "Reasignación masiva (Carga)", record: `${ids.size} registros`, oldValue: "-", newValue: `Técnico ${tech.name}${apoyo === "poner" && helper ? ` · apoyo ${helper.name}` : apoyo === "quitar" ? " · sin apoyo" : ""}` }));
    setMasivo(null); setSel(new Set());
  };
  const auditarMasivo = ({ modo, causal, reemplazar }) => {
    const activa = (n) => (db.causales || []).some((c) => c.active && normalize(c.name) === normalize(n));
    const ids = new Map();
    seleccionados.forEach((s) => {
      if (!reemplazar && s.causalAuditada) return;
      if (modo === "fija") { if (causal) ids.set(s.id, causal); }
      else if (s.causalExtreme && activa(s.causalExtreme)) ids.set(s.id, s.causalExtreme);
    });
    if (!ids.size) { setMasivo(null); return; }
    const services = db.services.map((s) => {
      if (!ids.has(s.id)) return s;
      const r = { ...s, causalAuditada: ids.get(s.id) };
      return { ...r, ...patchAuditoriaManual(r, gestionDe) }; // al auditar la causal (fija o la de Extreme) la gestión cambia según la gestión de la causal
    });
    persist(addAudit({ ...db, services }, { userId: session.id, action: "Auditoría masiva de causal (Carga)", record: `${ids.size} registros`, oldValue: "-", newValue: modo === "fija" ? causal : "Causal de Extreme" }));
    setMasivo(null); setSel(new Set());
  };

  // Enviar a la pestaña Por asignar (administrador y operador): quedan Pendientes y sin técnico, como los SIN ASIGNAR de Asignación.
  const [avisoPorAsignar, setAvisoPorAsignar] = useState(null); // { ok, texto }
  const enviarPorAsignar = async (lista) => {
    setAvisoPorAsignar(null);
    const van = lista.filter((s) => !motivoNoVaAPorAsignar(s));
    const porMotivo = lista.reduce((m, s) => { const k = motivoNoVaAPorAsignar(s); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
    const noVan = Object.entries(porMotivo).map(([k, n]) => `${n} porque ${k}`).join("; ");
    if (!van.length) { setAvisoPorAsignar({ ok: false, texto: `No se envió nada a Por asignar: ${noVan}.` }); return; }
    const conTecnico = van.filter((s) => s.technicianId).length;
    if (!window.confirm(`¿Enviar ${van.length} registro(s) a Por asignar? Quedan Pendientes, sin técnico, apoyo ni orden de ruta${conTecnico ? ` (${conTecnico} tienen técnico y se les quita)` : ""}.${noVan ? `\n\nNo se envían: ${noVan}.` : ""}`)) return;
    const ids = new Set(van.map((s) => s.id));
    const services = db.services.map((s) => (ids.has(s.id) ? aPorAsignar(s) : s));
    const antes = [...new Set(van.map((s) => L.techById[s.technicianId]?.name || "Sin técnico"))].join(", ");
    const ok = await persist(addAudit({ ...db, services }, { userId: session.id, action: "Envío a Por asignar (Carga)", record: [...new Set(van.map((s) => s.servicioExterno))].join(", ").slice(0, 200), oldValue: antes.slice(0, 480), newValue: `${van.length} registros quedaron Por asignar` }));
    if (ok === false) { setAvisoPorAsignar({ ok: false, texto: "No se pudo guardar. Vuelve a intentarlo." }); return; }
    setSel(new Set());
    setAvisoPorAsignar({ ok: true, texto: `${van.length} registro(s) enviados a la pestaña Por asignar.${noVan ? ` No se enviaron: ${noVan}.` : ""}` });
  };

  // Anular registros (solo administrador): salen de Carga, de los reportes y de los conteos de trabajos realizados, pero NO se borran de la base de datos:
  // quedan archivados con la marca de anulado, el motivo, la fecha y quién lo hizo.
  const anularRegistros = () => {
    const set = new Set(anular.ids);
    const ahora = new Date().toISOString();
    const services = db.services.map((s) => (set.has(s.id) ? { ...s, finalizedAt: ahora, finalizedBy: session.id, asig: { ...(s.asig || {}), anulada: { fecha: todayISO(), por: session.id, motivo: motivoAnular.trim() } } } : s));
    persist(addAudit({ ...db, services }, { userId: session.id, action: "Anulación de registros (Carga)", record: `${set.size} registros`, oldValue: anular.etiqueta, newValue: `Motivo: ${motivoAnular.trim()}` }));
    setAnular(null); setMotivoAnular(""); setSel(new Set());
  };

  // Llamar al cliente: el teléfono sale del registro (puede traer varios; con más de uno se elige a cuál llamar). Abre la llamada con el programa
  // telefónico del equipo (celular, Teams, Phone Link...).
  const llamarCliente = (s) => {
    setWspAviso("");
    const numeros = numerosDeTelefono(s.asig && s.asig.telefono);
    if (!numeros.length) { setWspAviso("Este registro no tiene teléfono del cliente. Agrégalo con el lápiz (campo Teléfono del cliente)."); return; }
    if (numeros.length === 1) { window.location.href = urlLlamada(numeros[0]); return; }
    setLlamarA({ cliente: s.clienteNombre || "", numeros });
  };

  // WhatsApp al técnico con el detalle del servicio (todos los productos del servicio que tiene ese técnico). El teléfono sale de Personal.
  const enviarWsp = (s) => {
    setWspAviso("");
    const t = L.techById[s.technicianId];
    if (!t) { setWspAviso("Este registro no tiene técnico: asígnalo primero para enviarle el detalle por WhatsApp."); return; }
    const tel = telefonoWsp(t.phone);
    if (!tel) { setWspAviso(`${t.name} no tiene un teléfono válido en Personal (${t.phone || "vacío"}). Corrígelo allá para poder enviarle el WhatsApp.`); return; }
    const delServicio = registros.filter((x) => String(x.servicioExterno) === String(s.servicioExterno) && x.technicianId === s.technicianId);
    window.open(urlWsp(tel, mensajeServicio(delServicio.length ? delServicio : [s], textoTvDe(s))), "_blank", "noopener");
  };

  // Cancelación masiva (Jamar avisa qué servicios se cancelaron): causal auditada CLIENTE CANCELA, Estado Extreme "No realizado" y marca de cancelado,
  // para que no vuelvan a Asignación. Una sola entrada en la auditoría con la cantidad.
  const cancelarMasivo = (ids, servicios) => {
    const set = new Set(ids);
    const hoy = todayISO();
    const services = db.services.map((s) => (set.has(s.id) ? {
      ...s, estadoExtreme: "No realizado", causalAuditada: CAUSAL_CANCELA, diagnostico: s.diagnostico || `CANCELADO POR JAMAR (notificado ${fmtDate(hoy)})`,
      asig: { ...(s.asig || {}), cancelada: true, canceladaFecha: hoy, canceladaPor: "Jamar" },
    } : s));
    persist(addAudit({ ...db, services }, { userId: session.id, action: "Cancelación masiva (Carga)", record: `${set.size} registros`, oldValue: "-", newValue: `Servicios: ${servicios.join(", ").slice(0, 300)}` }));
  };

  const causalEsActiva = (name) => (db.causales || []).some((c) => c.active && normalize(c.name) === normalize(name));

  const useCausalExtreme = (s) => {
    const next0 = { ...db, services: db.services.map((x) => { if (x.id !== s.id) return x; const r = { ...x, causalAuditada: x.causalExtreme }; return { ...r, ...patchAuditoriaManual(r, gestionDe) }; }) };
    const next = addAudit(next0, { userId: session.id, action: "Auditoría de causal", record: s.id, oldValue: s.causalAuditada || "-", newValue: s.causalExtreme });
    persist(next);
  };

  // CSV con las mismas 22 columnas, en el mismo orden, que el CSV del paso 3 de Asignación (con el técnico y el apoyo que hay hoy en Carga) y,
  // al final, lo propio de Carga: gestión, resultado de Extreme y causal auditada. Las filas van en el orden de Asignación: departamento,
  // orden del técnico en Personal, orden de ruta; lo que no tiene técnico al final.
  const tec = (s) => L.techById[s.technicianId]?.name || s.tecnico2Nombre || "";
  const dep = (s) => String((s.asig && s.asig.depto) || s.departamentoExterno || "");
  const ordTec = (s) => L.techById[s.technicianId]?.assignOrder ?? 9999;
  const ordenarComoAsignacion = (lista) => [...lista].sort((a, b) => (!!tec(a) !== !!tec(b) ? (tec(a) ? -1 : 1) : 0) || dep(a).localeCompare(dep(b)) || ordTec(a) - ordTec(b) || tec(a).localeCompare(tec(b)) || (a.rutaOrden || 0) - (b.rutaOrden || 0) || String(a.servicioExterno).localeCompare(String(b.servicioExterno)));
  // Resumen en formato de tabla dinámica como imagen JPG: departamento → técnico, cuenta de productos y suma de tiempo, de lo que se ve con los filtros.
  const descargarResumenJpg = async () => {
    setWspAviso("");
    try {
      const blob = await pivotJpgBlob(construirPivot(rows.map((s) => ({ depto: dep(s), tecnico: tec(s) || "SIN TECNICO", n: 1, min: s.tiempoMin }))));
      downloadBlob(blob, `Resumen_carga_${dateFrom || "todas"}${dateTo && dateTo !== dateFrom ? `_a_${dateTo}` : ""}.jpg`);
    } catch (e) { setWspAviso(`No se pudo generar la imagen del resumen: ${e.message}`); }
  };
  const exportCSV = async () => {
    // Las instalaciones de TV van como fila aparte, igual que en la tabla. Se vuelven a consultar para que salgan como están ahora.
    let ofertas = ofertasTv;
    try { ofertas = new Map((await loadOffersByServicio(base.map((s) => s.servicioExterno))).map((o) => [String(o.servicio), o])); } catch (e) { /* con las que hay en pantalla */ }
    const instalacionesCsv = conTv ? instalacionesPorServicio(base, (servicio) => ofertas.get(servicio)) : new Map();
    const conInstalacion = new Set([...instalacionesCsv.values()].map((x) => x.s));
    const lista = ordenarComoAsignacion(base.filter((s) => enRows.has(s) || conInstalacion.has(s)));
    const valorTvDe = await cargarValoresTv(lista);
    // Las filas y los encabezados salen de csvCarga.js: el cierre del día guarda la misma fila en el histórico, así el CSV del Histórico de asignación es igual a este.
    const filas = filasCsvCarga({ registros: lista, technicians: db.technicians, causales: db.causales, valorTvDe, regionLabelDe: (s) => regionLabel(regionOf(s)), coordDe: coordDeRegistro });
    const filaDe = new Map(lista.map((s, i) => [s, filas[i]]));
    downloadCSV("auditoria_carga.csv", CSV_CARGA_HEADERS, filasCargaConTv({ lista, filas: filaDe, incluidos: enRows, instalaciones: instalacionesCsv }));
  };

  // PDF de rutas desde Carga: mismo formato que el de Asignación por región, pero con lo que hay hoy en Carga (reasignaciones y cambios incluidos)
  // y respetando los filtros de arriba. Los servicios compartidos (con apoyo) van en azul, para el técnico y para el apoyo; la prioridad en amarillo.
  const [pdfBusy, setPdfBusy] = useState(null);
  const [pdfError, setPdfError] = useState("");
  const tecFiltro = techId ? db.technicians.find((t) => t.id === techId) : null;
  // Con un técnico elegido también entran los servicios donde va de apoyo (aunque el titular sea otro), para que su hoja quede completa.
  const registrosPdf = useMemo(() => registros.filter((s) => pasaFiltros(s, false) && (techId !== "__none" || !s.technicianId) && (!tecFiltro || s.technicianId === tecFiltro.id || normalize(s.tecnico3Nombre) === normalize(tecFiltro.name))),
    [registros, techId, servicioQ, causalQ, estadoQ, extremeQ, regionQ, empresaFQ, tipoQ, coordQ, zona.nombres, auditadoQ, dateFrom, dateTo, regionInfo]);
  const regionesPdf = useMemo(() => Array.from(new Set(registrosPdf.map((s) => regionOf(s) ?? "?"))).sort((a, b) => (a === "?" ? 999 : a) - (b === "?" ? 999 : b)), [registrosPdf, regionInfo]);
  const fechaPdf = dateFrom && dateTo ? (dateFrom === dateTo ? dateFrom : `${dateFrom} a ${dateTo}`) : dateFrom ? `desde ${dateFrom}` : dateTo ? `hasta ${dateTo}` : "todas las fechas";
  // PDF de resumen de la asignación, con lo que hay hoy en Carga (según los filtros).
  const sufijoArchivo = fechaPdf.replace(/[^\w-]+/g, "_");
  const descargarPdfResumen = async () => {
    setPdfError(""); setPdfBusy("resumen");
    try {
      const { plan, techs } = planDesdeCarga({
        records: registrosPdf, technicians: db.technicians, regionOf, regionDeDepto: (d) => (regionInfo.plain ? (regionInfo.byDept[regionInfo.plain(d)] ?? null) : null),
        sinRuta: !tecFiltro, soloTecnicos: tecFiltro ? [tecFiltro.name] : null,
      });
      // El departamento de cada técnico se escribe como el de los servicios para que la capacidad se sume en la fila correcta.
      const deptoDe = new Map(plan.services.map((s) => [normalize(s.depto), s.depto]));
      const techsResumen = [...plan.techs.map((p) => p.t), ...techs].map((t) => ({ ...t, dep: deptoDe.get(normalize(t.dep)) || t.dep }));
      downloadBlob(await buildSummaryPdf({ plan, techs: techsResumen, regionName: regionInfo.nameOf, fecha: fechaPdf }), `Carga_Resumen_asignacion_${sufijoArchivo}.pdf`);
    } catch (e) { setPdfError(`No se pudo generar el PDF de resumen: ${e.message}`); }
    setPdfBusy(null);
  };
  const descargarPdfRutas = async (regiones, etiqueta) => {
    setPdfError(""); setPdfBusy(etiqueta);
    try {
      // Instalación de TV (oferta del servicio); si el módulo no está listo, el PDF sale sin esa columna.
      const tvMap = new Map();
      try {
        (await loadOffersByServicio(registrosPdf.map((s) => s.servicioExterno))).forEach((o) => tvMap.set(String(o.servicio), o));
        const cfgTv = await loadTvConfig();
        registrosPdf.forEach((s) => { const k = String(s.servicioExterno); if (!tvMap.has(k) && esProductoTv(s.asig, cfgTv) && !sinMontajeTv(s.asig)) tvMap.set(k, { estado: "Por llamar" }); });
      } catch (e) { /* sin instalación de TV */ }
      const { plan, techs } = planDesdeCarga({
        records: registrosPdf, technicians: db.technicians, regionOf, tvDe: (servicio) => tvMap.get(String(servicio)) || null,
        regionDeDepto: (d) => (regionInfo.plain ? (regionInfo.byDept[regionInfo.plain(d)] ?? null) : null),
        sinRuta: !tecFiltro, soloTecnicos: tecFiltro ? [tecFiltro.name] : null,
      });
      // Comentario de la confirmación de la gestión preventiva de cada servicio (columna del PDF; si no hay ninguno, el PDF sale como siempre).
      const fechasPdf = registrosPdf.map((s) => s.date).filter(Boolean).sort();
      const coment = await cargarComentariosConfirmacion(registrosPdf.map((s) => s.servicioExterno), { desde: fechasPdf[0], hasta: fechasPdf[fechasPdf.length - 1] });
      const blob = await buildRegionsPdf({ plan, techs, regions: regiones, regionName: regionInfo.nameOf, fecha: fechaPdf, resaltarCompartidos: true, origen: "ACTUALIZADO DESDE CARGA", comentarioDe: (s) => comentarioConfirmacion(coment, s.servicio, s.fecha) });
      const sufijo = regiones.length === 1 ? `Region_${regiones[0]}` : "todas_las_regiones";
      downloadBlob(blob, `Carga_Plan_de_Rutas_${sufijo}_${fechaPdf.replace(/[^\w-]+/g, "_")}.pdf`);
    } catch (e) { setPdfError(`No se pudo generar el PDF: ${e.message}`); }
    setPdfBusy(null);
  };

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <div style={{ minWidth: 200 }}><SearchSelect options={[{ value: "", label: "Todos los técnicos" }, { value: "__none", label: "Sin técnico" }, ...db.technicians.filter((t) => t.status === "Activo" || t.id === techId).map((t) => ({ value: t.id, label: t.name, sublabel: t.code }))]} value={techId} onChange={setTechId} placeholder="Todos los técnicos" /></div>
        <input className="amg-input" style={{ width: 210 }} placeholder="Buscar servicio o cliente..." title="Por número de servicio o por nombre del cliente (sin importar mayúsculas ni tildes; puedes escribir solo una parte del nombre)" value={servicioQ} onChange={(e) => setServicioQ(e.target.value)} />
        <select className="amg-select" style={{ width: 220 }} value={causalQ} title="Filtra por la causal auditada" onChange={(e) => setCausalQ(e.target.value)}>
          <option value="">Todas las causales auditadas</option>{causalesDistintas.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="amg-select amg-filtro-extreme" style={{ width: 215 }} value={extremeQ} title="Si el servicio ya trae resultado del reporte de Extreme cargado (Cargar reporte Extreme) o todavía no" onChange={(e) => setExtremeQ(e.target.value)}>
          <option value="">Reporte Extreme: todos</option><option value="con">Con reporte de Extreme</option><option value="sin">Sin reporte de Extreme</option><option value="usar">Pendientes de «Usar Extreme»</option>
        </select>
        <select className="amg-select" style={{ width: 150 }} value={estadoQ} onChange={(e) => setEstadoQ(e.target.value)}>
          <option value="">Todos los estados</option><option value="Realizado">Realizado</option><option value="No realizado">No realizado</option>
        </select>
        <select className="amg-select" style={{ width: 160 }} value={empresaFQ} title="Filtra por la empresa del servicio" onChange={(e) => setEmpresaFQ(e.target.value)}>
          <option value="">Todas las empresas</option>{empresasPresentes.map((e) => <option key={e} value={e}>{e}</option>)}{empresaFQ && !empresasPresentes.includes(empresaFQ) && <option value={empresaFQ}>{empresaFQ}</option>}
        </select>
        <select className="amg-select amg-carga-tipo" style={{ width: 190 }} value={tipoQ} title="Filtra por el tipo de servicio (la observación)" onChange={(e) => setTipoQ(e.target.value)}>
          <option value="">Todos los tipos de servicio</option>{tiposPresentes.map((x) => <option key={x} value={x}>{x}</option>)}{tipoQ && !tiposPresentes.includes(tipoQ) && <option value={tipoQ}>{tipoQ}</option>}
        </select>
        <select className="amg-select" style={{ width: 190 }} value={regionQ} onChange={(e) => setRegionQ(e.target.value)}>
          <option value="">Todas las regiones</option>{regionesPresentes.map((r) => <option key={r} value={String(r)}>{regionLabel(r)}</option>)}
        </select>
        <select className="amg-select" style={{ width: 190 }} value={coordQ} title="Filtra por la región que atiende cada coordinador (Maestros → Coordinadores), igual que en Asignación" onChange={(e) => setCoordQ(e.target.value)}>
          <option value="">Todos los coordinadores</option>{zona.nombres.map((n) => <option key={n} value={n}>{n}</option>)}<option value={SIN_COORD}>Sin coordinador</option>
        </select>
        <select className="amg-select" style={{ width: 150 }} value={auditadoQ} onChange={(e) => setAuditadoQ(e.target.value)}>
          <option value="">Auditado: todos</option><option value="si">Ya auditado</option><option value="no">Sin auditar</option>
        </select>
        <input type="date" className="amg-input" style={{ width: 150 }} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <input type="date" className="amg-input" style={{ width: 150 }} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        {(dateFrom || dateTo) && <button className="amg-btn ghost" title="Quita el filtro de fechas para ver todos los registros" onClick={() => { setDateFrom(""); setDateTo(""); }}>Ver todas las fechas</button>}
        <button className="amg-btn" title="Ver solo lo de ayer" onClick={() => { const d = new Date(`${todayISO()}T12:00:00`); d.setDate(d.getDate() - 1); const y = d.toISOString().slice(0, 10); setDateFrom(y); setDateTo(y); }}>Ayer</button>
        <button className="amg-btn" title="Ver solo lo de mañana (por ejemplo la asignación que se envía el día anterior)" onClick={() => { const d = new Date(`${todayISO()}T12:00:00`); d.setDate(d.getDate() + 1); const m = d.toISOString().slice(0, 10); setDateFrom(m); setDateTo(m); }}>Mañana</button>
        {dateFrom !== todayISO() || dateTo !== todayISO() ? <button className="amg-btn ghost" onClick={() => { setDateFrom(todayISO()); setDateTo(todayISO()); }}>Solo hoy</button> : null}
        <ExportMenu busy={pdfBusy !== null ? "Generando..." : ""} items={[
          { header: "Datos" },
          { label: "CSV de Carga", title: "Los registros que ves con los filtros", onClick: exportCSV },
          { label: "Resumen en imagen (JPG)", title: "Tabla dinámica (departamento, técnico, cuenta de productos y suma de tiempo) de lo que ves con los filtros", onClick: descargarResumenJpg },
          canFinalizar && { label: "Cambio de técnico (Excel y correo)", title: "Solo los servicios que cambiaron de técnico durante la gestión en Carga (distinto del que entregó Asignación)", onClick: () => setCambioFecha(dateFrom && dateFrom === dateTo ? dateFrom : dateTo || todayISO()) },
          registrosPdf.length > 0 && { header: "PDF de rutas" },
          ...(registrosPdf.length > 0 ? regionesPdf.map((r) => ({ label: `PDF · ${r === "?" ? "Sin región" : regionLabel(r)}`, onClick: () => descargarPdfRutas([r], String(r)) })) : []),
          registrosPdf.length > 0 && regionesPdf.length > 1 && { label: "PDF · todas las regiones", onClick: () => descargarPdfRutas(regionesPdf, "todas") },
          registrosPdf.length > 0 && { label: "PDF · resumen", title: "Resumen por departamento y por región, igual al del paso 3 de Asignación", onClick: descargarPdfResumen },
        ]} nota={<>Respetan los filtros de arriba. En los PDF: <b style={{ color: "#2f5fa8" }}>azul</b> = servicio compartido, <b style={{ color: "#a68500" }}>amarillo</b> = prioridad 1.{tecFiltro ? ` Con ${tecFiltro.name} elegido, el PDF trae solo su hoja.` : ""}</>} />
        <button className="amg-btn" title="Mapa con la ruta de cada técnico por región (un color por técnico), según los filtros de arriba" onClick={() => setMapaOpen(true)}><MapPin size={14} /> Mapa de rutas</button>
        {esAdmin && <button className="amg-btn" title="Solo administrador: quién modificó los registros, qué cambió y cuándo (auditoría)" onClick={() => setCambiosOpen(true)}><History size={14} /> Ver cambios</button>}
        {canFinalizar && <button className="amg-btn" title="Carga muchos servicios de una vez con una plantilla de Excel (Jamar, Tugo, particulares...)" onClick={() => setMasivoCarga(true)}><Upload size={14} /> Carga masiva</button>}
        {canFinalizar && <button className="amg-btn" title="Si la asignación no se envió a Carga pero se descargó su CSV: súbelo aquí y se asigna a los servicios que siguen Pendientes (técnico, apoyo, ruta y En gestión)" onClick={() => setAsigCsvOpen(true)}><Upload size={14} /> Asignación (CSV)</button>}
        {canFinalizar && <button className="amg-btn" title="Pega los números de servicio que Jamar canceló, cancélalos juntos y avisa al técnico por WhatsApp" onClick={() => setCancelarOpen(true)}><Ban size={14} /> Cancelar servicios</button>}
        {canFinalizar && cierreAuto !== null && (
          <label style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5, color: "var(--text-dim)", cursor: esAdmin ? "pointer" : "default" }}
            title={`El día de Carga se finaliza solo a las 11:59 pm (lo realizado y lo cancelado pasa al histórico, lo no realizado vuelve a Pendientes; lo que tenga causal de Extreme sin auditar se queda en Carga). ${esAdmin ? "Puedes apagarlo aquí." : "Solo el administrador lo puede apagar."}`}>
            <input type="checkbox" disabled={!esAdmin} checked={cierreAuto} onChange={async (e) => { const v = e.target.checked; setCierreAuto(v); try { await guardarCierreAuto(v, session.id); persist(addAudit(db, { userId: session.id, action: v ? "Cierre automático de Carga: ENCENDIDO" : "Cierre automático de Carga: APAGADO", record: "carga_cierre_auto", oldValue: v ? "Apagado" : "Encendido", newValue: v ? "Encendido" : "Apagado" })); } catch (er) { setCierreAuto(!v); alert("No se pudo guardar el cambio: " + er.message); } }} /> Cierre automático 11:59 pm
          </label>
        )}
        {canDevolver && <button className="amg-btn" style={{ marginLeft: "auto" }} title="Solo administrador: devuelve a Asignación (Pendiente) lo que está En gestión de un día, para volver a asignarlo" onClick={() => setDevolver({})}><RotateCcw size={14} /> Devolver a Asignación</button>}
        {esAdmin && <button className="amg-btn" title="Solo administrador: cierra el día: lo realizado se archiva y pasa al histórico; lo no realizado vuelve a pendientes; lo que tenga causal de Extreme sin auditar se queda en Carga" onClick={() => setFinalizar(true)}><Check size={14} /> Finalizar día</button>}
        <button className="amg-btn primary" style={esAdmin ? undefined : { marginLeft: "auto" }} onClick={() => setEditing({})}><Plus size={14} /> Agregar servicio</button>
      </div>

      {diasAtrasados.length > 0 && (
        <div className="amg-alert" data-aviso="dias-atrasados" style={{ marginBottom: 12, background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <AlertTriangle size={14} /> <b>Días anteriores sin finalizar:</b>
          {diasAtrasados.slice(0, 6).map(([d, x]) => (
            <button key={d} className="amg-btn" style={{ padding: "2px 8px", fontSize: 12 }} title="Ver los registros de ese día" onClick={() => { setDateFrom(d); setDateTo(d); }}>
              {fmtDate(d)} · {x.n} registro(s){x.sinAuditar ? `, ${x.sinAuditar} sin auditar` : ""}
            </button>
          ))}
          {diasAtrasados.length > 6 && <span>y {diasAtrasados.length - 6} día(s) más</span>}
          <span style={{ fontSize: 12 }}>Audita lo que falte y {esAdmin ? "pulsa" : "pide al administrador que pulse"} «Finalizar día».</span>
        </div>
      )}
      {wspAviso && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {wspAviso}</div>}
      {mapaOpen && (
        <Suspense fallback={null}>
          <MapaRutasModal ui={ASIGNACION_UI} rows={rows} regionOf={regionOf} regionLabel={regionLabel} regionInicial={regionQ}
            techName={(s) => L.techById[s.technicianId]?.name || s.tecnico2Nombre || "Sin técnico"} techOrden={(s) => L.techById[s.technicianId]?.assignOrder ?? 9999} onClose={() => setMapaOpen(false)} />
        </Suspense>
      )}
      {asigCsvOpen && <AsignacionCsvModal ui={ASIGNACION_UI} db={db} onConfirm={cargarAsignacionCsv} onClose={() => setAsigCsvOpen(false)} />}
      {masivoCarga && <CargaMasivaModal ui={ASIGNACION_UI} modulo="carga" {...numerosEnCarga(db.services)} tecnicos={db.technicians.filter((t) => t.status === "Activo" && t.category !== "Administrativo")} onConfirm={cargarServiciosMasivo} onClose={() => setMasivoCarga(false)} />}
      {cambiosOpen && <CambiosRegistros db={db} ui={ASIGNACION_UI} modulo="carga" initialQ={servicioQ} onClose={() => setCambiosOpen(false)} />}
      {anular && (
        <Modal title="Anular registros" onClose={() => setAnular(null)} width={480}
          footer={<><button className="amg-btn" onClick={() => setAnular(null)}>Cancelar</button><button className="amg-btn danger" disabled={!motivoAnular.trim()} onClick={anularRegistros}>Anular {anular.ids.length} registro(s)</button></>}>
          <div style={{ fontSize: 13.5, marginBottom: 10 }}>Vas a anular <b>{anular.ids.length}</b> registro(s): {anular.etiqueta}.</div>
          <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>Salen de Carga, de los reportes y de los conteos de trabajos realizados. No se borran de la base de datos: quedan con la marca de anulado, el motivo, la fecha y quién lo hizo.</div>
          <label className="amg-label">Motivo *</label>
          <textarea className="amg-textarea" rows={3} value={motivoAnular} onChange={(e) => setMotivoAnular(e.target.value)} placeholder="Ej. registro creado por error, duplicado..." />
        </Modal>
      )}
      {llamarA && (
        <Modal title="Llamar al cliente" onClose={() => setLlamarA(null)} width={420} footer={<button className="amg-btn" onClick={() => setLlamarA(null)}>Cerrar</button>}>
          <div style={{ marginBottom: 10 }}><b>{llamarA.cliente || "Cliente"}</b> tiene {llamarA.numeros.length} teléfonos. Elige a cuál llamar:</div>
          {llamarA.numeros.map((n) => (
            <div key={n} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <a className="amg-btn primary" style={{ flex: 1, textDecoration: "none", justifyContent: "center" }} href={urlLlamada(n)} onClick={() => setLlamarA(null)}><Phone size={14} /> Llamar al <span className="amg-mono">{n}</span></a>
              <button className="amg-btn" title="Copiar el número" onClick={() => { try { navigator.clipboard.writeText(n); } catch (e) { /* sin portapapeles */ } }}>Copiar</button>
            </div>
          ))}
          <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>La llamada se abre con el programa de llamadas de este equipo (celular, Teams, Phone Link...). Si no hay ninguno, copia el número.</div>
        </Modal>
      )}
      {pdfError && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {pdfError}</div>}

      {avisoPorAsignar && (
        <div className={`amg-alert amg-aviso-por-asignar ${avisoPorAsignar.ok ? "" : "danger"}`} style={{ marginBottom: 10, ...(avisoPorAsignar.ok ? { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" } : {}) }}>
          {avisoPorAsignar.ok ? <Check size={15} /> : <AlertTriangle size={14} />} <span style={{ flex: 1 }}>{avisoPorAsignar.texto}</span>
          <button className="amg-btn ghost" style={{ padding: 2 }} title="Cerrar aviso" onClick={() => setAvisoPorAsignar(null)}><X size={13} /></button>
        </div>
      )}
      {seleccionados.length > 0 && (
        <div className="amg-card" style={{ padding: "8px 12px", marginBottom: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderLeft: "4px solid var(--accent)" }}>
          <b>{seleccionados.length}</b> registro(s) seleccionado(s)
          <button className="amg-btn primary" onClick={() => setMasivo("tecnico")}><Pencil size={13} /> Reasignar técnico</button>
          <button className="amg-btn primary" onClick={() => setMasivo("causal")}><Check size={13} /> Auditar causal</button>
          {canFinalizar && <button className="amg-btn" title="Quitarles el técnico y dejarlos en la pestaña Por asignar" onClick={() => enviarPorAsignar(seleccionados)}><UserMinus size={13} /> Enviar a Por asignar</button>}
          {esAdmin && <button className="amg-btn danger" title="Solo administrador: anula los registros marcados (no se borran)" onClick={() => { setMotivoAnular(""); setAnular({ ids: seleccionados.map((s) => s.id), etiqueta: `${seleccionados.length} registros seleccionados` }); }}><Ban size={13} /> Anular</button>}
          <button className="amg-btn ghost" onClick={() => setSel(new Set())}>Quitar selección</button>
        </div>
      )}
      <div className="amg-card" style={{ overflow: "auto", maxHeight: "calc(100vh - 250px)" }}>
        <TablaOrdenable className="amg-table compact">
          <thead><tr><th style={{ width: 28 }}><input type="checkbox" title="Seleccionar todos los registros que se ven" checked={todosMarcados} onChange={marcarTodos} /></th><th>Empresa</th><th>Fecha</th><th>Servicio</th><th>Tipo de servicio</th><th>Cliente</th><th>Región</th><th>Producto</th><th>Min</th><th>Dirección</th><th>Zona equivalente</th><th>ID zona</th><th>Técnico</th><th>Apoyo</th><th>Estado Extreme</th><th>Causal Extreme</th><th>Diagnóstico Extreme</th><th>Causal auditada</th><th></th></tr></thead>
          <tbody>
            {filasTabla.map(({ s, tv }) => (tv ? (
              <tr key={`insttv-${s.servicioExterno}`} className="amg-fila-insttv" style={{ background: "rgba(217,141,52,0.05)" }}>
                <td></td>
                <td style={{ whiteSpace: "nowrap" }}>PARTICULAR</td>
                <td className="amg-mono">{fmtDate(s.date)}</td>
                <td className="amg-mono">{tv.numero_insttv || CODIGO_INSTTV}<div style={{ fontSize: 10.5, color: "var(--text-faint)", whiteSpace: "nowrap" }}>Jamar {s.servicioExterno}</div></td>
                <td style={{ whiteSpace: "nowrap" }}>{CODIGO_INSTTV}</td>
                <td style={{ maxWidth: 160 }}><HoverText text={s.clienteNombre} maxChars={22} /></td>
                <td style={{ whiteSpace: "nowrap" }}><HoverText text={regionLabel(regionOf(s))} maxChars={13} /></td>
                <td title={tvTexto(tv)}>Instalación de TV {textoPulgadas(tv)}{tv.estado === "Indeciso" && <span style={{ marginLeft: 6 }}><Badge text="Por confirmar" color="amber" /></span>}</td>
                <td className="amg-mono">{Number(tv.tiempo_min) > 0 ? fmtNum(tv.tiempo_min) : "-"}</td>
                <td><HoverText text={s.direccion} maxChars={24} /></td>
                <td><HoverText text={s.asig?.zona} maxChars={20} /></td>
                <td className="amg-mono">{s.asig?.idzona ?? "-"}</td>
                <td style={{ maxWidth: 130 }}>{s.technicianId ? <span style={{ cursor: "pointer", color: "var(--accent)" }} title={L.techById[s.technicianId]?.name} onClick={() => onGoTech(s.technicianId)}>{recortar(L.techById[s.technicianId]?.name, 16)}</span> : <span title={s.tecnico2Nombre}>{recortar(s.tecnico2Nombre, 16) || "-"}</span>}</td>
                <td style={{ maxWidth: 110 }}><span title={s.tecnico3Nombre}>{recortar(s.tecnico3Nombre, 14) || "-"}</span></td>
                <td>-</td><td>-</td><td>-</td><td>-</td><td></td>
              </tr>
            ) : (
              <tr key={s.id} style={sel.has(s.id) ? { background: "rgba(217,141,52,0.12)" } : undefined}>
                <td><input type="checkbox" checked={sel.has(s.id)} onChange={() => alternar(s.id)} /></td>
                <td style={{ whiteSpace: "nowrap" }}><HoverText text={(s.asig && s.asig.empresa) || "JAMAR"} maxChars={14} /></td>
                <td className="amg-mono">{fmtDate(s.date)}</td>
                <td className="amg-mono">{s.servicioExterno}<div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>{s.productoExternoCodigo}</div>
                  {esFotoReprogramada(s) ? <div style={{ marginTop: 3 }} title={`Reprogramado para el ${fmtDate(s.asig.reprogramado.para)}${s.asig.reprogramado.motivo ? `: ${s.asig.reprogramado.motivo}` : ""}`}><Badge text="Reprogramado" color="amber" /></div> : s.asig && s.asig.cancelada ? <div style={{ marginTop: 3 }}><Badge text={gestionDe(s.causalAuditada) === "Devuelto" ? "Devuelto" : "Cancelado"} color="red" /></div> : null}</td>
                <td style={{ whiteSpace: "nowrap" }}>{tipoDeReg(s) || "-"}</td>
                <td style={{ maxWidth: 160 }}><HoverText text={s.clienteNombre} maxChars={22} /></td>
                <td style={{ whiteSpace: "nowrap" }}><HoverText text={regionLabel(regionOf(s))} maxChars={13} /></td>
                <td>
                  <HoverText text={s.productoExternoNombre} maxChars={30} />
                  {s.asig?.unidades > 1 && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-faint)" }}>· {s.asig.unidad} de {s.asig.unidades}</span>}
                  {Math.round(s.quantity || 1) > 1 && <span style={{ marginLeft: 6 }}><Badge text={`x${Math.round(s.quantity)}`} color="amber" /></span>}
                </td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }} title={`Tiempo Jamar de este registro: ${fmtNum(tiempoJamarDe(s))} min (el mayor entre el de Jamar y el del maestro de Biver)`}>{s.tiempoMin ? fmtNum(s.tiempoMin) : "-"}</td>
                <td><HoverText text={s.direccion} maxChars={24} /></td>
                <td><HoverText text={s.asig?.zona} maxChars={20} /></td>
                <td className="amg-mono">{s.asig?.idzona ?? "-"}</td>
                <td style={{ maxWidth: 130 }}>{s.technicianId ? <span style={{ cursor: "pointer", color: "var(--accent)" }} title={L.techById[s.technicianId]?.name} onClick={() => onGoTech(s.technicianId)}>{recortar(L.techById[s.technicianId]?.name, 16)}</span> : <span title={s.tecnico2Nombre}>{recortar(s.tecnico2Nombre, 16) || "-"}</span>}
                  {!s.technicianId && !s.tecnico2Nombre && s.asig?.motivoSinTecnico && <div className="amg-motivo-sin-tecnico" title={s.asig.motivoSinTecnico} style={{ fontSize: 10.5, color: "var(--text-faint)", whiteSpace: "normal" }}>{recortar(s.asig.motivoSinTecnico, 40)}</div>}
                  {(() => { const rr = reporteRutaDe.get(`${s.date}|${s.servicioExterno}|${s.technicianId}`); if (!rr) return null; const mp = enlaceMapaRuta(rr); const it = rr.cierre && (rr.cierre.items || []).find((x) => x.codigo === String(s.productoExternoCodigo || "")) || (rr.cierre && rr.cierre.items && rr.cierre.items[0]); return <div className="amg-ruta-marca" style={{ fontSize: 10.5, color: "var(--green)", whiteSpace: "normal" }} title={it ? `Cierre del técnico en su ruta · Diagnóstico: ${it.diagnostico} · Solución: ${it.solucion}` : "El técnico lo marcó como realizado desde su ruta"}>Técnico: {it ? it.causal : "realizado"} {new Date(rr.done_at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })} {mp ? <a href={mp} target="_blank" rel="noopener noreferrer">ubicación</a> : <span style={{ color: "var(--red)" }}>sin ubicación</span>}{rr.cierre && rr.cierre.fotos && rr.cierre.fotos.length > 0 && <> <button className="amg-btn ghost amg-carga-fotos" style={{ padding: "0 6px", fontSize: 10.5 }} onClick={() => setFotosDe(rr)}>Fotos ({rr.cierre.fotos.length})</button></>}</div>; })()}</td>
                <td style={{ maxWidth: 110 }}><span title={s.tecnico3Nombre}>{recortar(s.tecnico3Nombre, 14) || "-"}</span></td>
                <td><HoverText text={s.estadoExtreme} maxChars={16} /></td>
                <td><HoverText text={s.causalExtreme} maxChars={22} /></td>
                <td><HoverText text={s.diagnostico} maxChars={24} /></td>
                <td>
                  {s.causalAuditada
                    ? <Badge text={s.causalAuditada} color={gestionDe(s.causalAuditada) ? "red" : "green"} />
                    : (s.causalExtreme
                      ? <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} disabled={!causalEsActiva(s.causalExtreme)}
                          title={causalEsActiva(s.causalExtreme) ? "Aceptar la causal que reportó Extreme" : "Esta causal no está activa en Maestros → Causales; agrégala o elige otra con el lápiz"}
                          onClick={() => useCausalExtreme(s)}>Usar Extreme</button>
                      : <Badge text="Sin auditar" color="gray" />)}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar" onClick={() => setEditing(s)}><Pencil size={13} /></button>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title={s.technicianId ? "Enviar el detalle del servicio al técnico por WhatsApp" : "Sin técnico: asígnalo para enviar el WhatsApp"} disabled={!s.technicianId} onClick={() => enviarWsp(s)}><MessageCircle size={13} color={s.technicianId ? "#25a244" : undefined} /></button>
                  <button className="amg-btn ghost" style={{ padding: 4 }} title="Llamar al cliente" onClick={() => llamarCliente(s)}><Phone size={13} color="#2f5fa8" /></button>
                  {esAdmin && <button className="amg-btn ghost" style={{ padding: 4 }} title="Anular este registro (solo administrador)" onClick={() => { setMotivoAnular(""); setAnular({ ids: [s.id], etiqueta: `${s.servicioExterno} · ${s.productoExternoNombre || "-"}` }); }}><Ban size={13} color="var(--red)" /></button>}
                  {canFinalizar && !motivoNoVaAPorAsignar(s) && (
                    <button className="amg-btn ghost amg-a-por-asignar" style={{ padding: 4 }} title="Enviar este registro a Por asignar" onClick={() => enviarPorAsignar([s])}><UserMinus size={13} color="var(--accent)" /></button>
                  )}
                  {canDevolver && s.estadoGestion === "En gestión" && !esFotoReprogramada(s) && (
                    <button className="amg-btn ghost" style={{ padding: 4 }} title="Devolver este registro a Asignación (Pendiente)" onClick={() => setDevolver({ ids: [s.id] })}><RotateCcw size={13} color="var(--accent)" /></button>
                  )}
                  {canFinalizar && Math.round(s.quantity || 1) > 1 && (
                    <button className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 11 }} title="Separar en un registro por producto, para poder dar una causal distinta a cada uno" onClick={() => dividir(s)}>Dividir</button>
                  )}
                </td>
              </tr>
            )))}
            {filasTabla.length === 0 && <tr><td colSpan={19} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin registros para estos filtros. Aquí solo aparece lo enviado desde Asignación y aún no finalizado. {dateFrom || dateTo ? "Por defecto se muestran solo los de hoy: usa \"Ver todas las fechas\" para ver el resto." : ""}</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-dim)" }}>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "baseline" }}>
          <span><b className="amg-mono">{fmtNum(rows.length)}</b> registros</span>
          <span>Productos: <b className="amg-mono">{fmtNum(rows.reduce((a, s) => a + Math.round(s.quantity || 1), 0))}</b></span>
          <span>Tiempo total: <b className="amg-mono">{fmtTiempo(rows.reduce((a, s) => a + (Number(s.tiempoMin) || 0), 0))}</b></span>
          <span title="Suma, de cada registro, el tiempo más alto entre el que viene de Jamar y el del maestro de Biver">Tiempo Jamar: <b className="amg-mono">{fmtTiempo(tiempoJamarTotal(rows))}</b></span>
          <span>Sin tiempo: <b className="amg-mono">{fmtNum(rows.filter((s) => !(Number(s.tiempoMin) > 0)).length)}</b></span>
          <span>Causal auditada: <b className="amg-mono">{rows.filter((s) => s.causalAuditada).length}</b> de {rows.length} ({rows.length ? Math.round((rows.filter((s) => s.causalAuditada).length / rows.length) * 100) : 0}%)</span>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>El resumen sigue los filtros de arriba. El detalle por departamento y por coordinador está en Reportes → Avance de auditoría.</div>
      </div>

      {masivo === "tecnico" && <ReasignarMasivoModal db={db} rows={seleccionados} onApply={reasignarMasivo} onClose={() => setMasivo(null)} />}
      {masivo === "causal" && <AuditarCausalesMasivoModal db={db} rows={seleccionados} onApply={auditarMasivo} onClose={() => setMasivo(null)} />}
      {cancelarOpen && <CancelarMasivoModal Modal={Modal} db={db} registros={registros} causalActiva={causalEsActiva(CAUSAL_CANCELA)} deptoDe={deptoAtiende} onConfirm={cancelarMasivo} onClose={() => setCancelarOpen(false)} />}
      {cambioFecha && <CambioTecnicoCargaModal ui={{ Modal, fmtDate }} db={db} fecha={cambioFecha} onFecha={setCambioFecha} onClose={() => setCambioFecha(null)} />}
      {editing !== null && <EditarServicioCargaModal db={db} data={editing} region={editing.id ? regionOf(editing) : null} onSave={saveEdit} onClose={() => setEditing(null)} />}
      {fotosDe && <FotosCierre servicio={fotosDe.servicio} cierre={fotosDe.cierre} ui={ASIGNACION_UI} onClose={() => setFotosDe(null)} />}
      {finalizar && esAdmin && <FinalizarDiaModal datosFrescos={datosFrescos} db={db} persist={persist} addAudit={addAudit} session={session} defaultDay={dateTo || dateFrom || todayISO()} regionOfService={regionOf} regionLabel={regionLabel} coordDe={coordDeRegistro} onClose={() => setFinalizar(false)} />}
      {devolver !== null && <DevolverCargaModal db={db} persist={persist} addAudit={addAudit} session={session} defaultDay={dateTo || dateFrom || todayISO()} ids={devolver.ids} onClose={() => setDevolver(null)} />}
    </div>
  );
}

// Solo administrador: devuelve a Asignación (estado Pendiente, sin técnico ni apoyo) lo que está "En gestión",
// ya sea todo un día o registros puntuales, para poder asignarlo de nuevo. Lo realizado o ya finalizado no se toca.
function DevolverCargaModal({ db, persist, addAudit, session, defaultDay, ids, onClose }) {
  const [day, setDay] = useState(defaultDay);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState("");
  // Lo reprogramado no se devuelve: el servicio ya está pendiente en su fecha nueva (quedaría dos veces).
  const enGestion = (db.services || []).filter((s) => s.servicioExterno && !s.finalizedAt && s.estadoGestion === "En gestión" && !esFotoReprogramada(s));
  const lista = ids ? enGestion.filter((s) => ids.includes(s.id)) : enGestion.filter((s) => s.date === day);
  const conResultado = lista.filter((s) => s.estadoExtreme || s.causalAuditada).length;
  const porDia = {};
  enGestion.forEach((s) => { porDia[s.date] = (porDia[s.date] || 0) + 1; });
  const prod = lista.reduce((a, s) => a + (s.quantity || 1), 0);

  const devolverLista = async () => {
    setBusy(true); setError("");
    const set = new Set(lista.map((s) => s.id));
    const services = db.services.map((s) => (set.has(s.id)
      ? { ...s, estadoGestion: "Pendiente", technicianId: null, tecnico2Nombre: "", tecnico3Nombre: "", rutaOrden: null, estadoExtreme: "", causalExtreme: "", diagnostico: "", causalAuditada: "", asig: sinCierreManual(s.asig) }
      : s));
    const ok = await persist(addAudit({ ...db, services }, { userId: session.id, action: "Devolución a Asignación (Carga)", record: ids ? ids.join(",") : day, oldValue: "En gestión", newValue: `${lista.length} registros (${prod} productos) devueltos a Pendiente` }));
    setBusy(false);
    if (ok) setDone(lista.length); else setError("No se pudo guardar. Vuelve a intentarlo.");
  };

  return (
    <Modal title="Devolver a Asignación" onClose={busy ? () => {} : onClose} width={520}
      footer={done !== null ? <button className="amg-btn primary" onClick={onClose}>Cerrar</button> : <>
        <button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button>
        <button className="amg-btn primary" disabled={busy || lista.length === 0} onClick={devolverLista}>{busy ? "Devolviendo..." : `Devolver ${lista.length} registro${lista.length === 1 ? "" : "s"}`}</button>
      </>}>
      {done !== null ? (
        <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}>
          <Check size={15} /> {done} registro{done === 1 ? "" : "s"} devuelto{done === 1 ? "" : "s"} a Asignación como Pendiente. Ya puedes asignarlos de nuevo en Asignación de servicios.
        </div>
      ) : (
        <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>
          {!ids && (
            <div style={{ marginBottom: 12 }}>
              <label className="amg-label">Día a devolver</label>
              <input type="date" className="amg-input" style={{ width: 170 }} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
              {Object.keys(porDia).length > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>Con registros En gestión: {Object.entries(porDia).sort().map(([d, n]) => `${fmtDate(d)} (${n})`).join(" · ")}</div>}
            </div>
          )}
          <div className="amg-card" style={{ padding: 12 }}>
            Se devolverán <b>{lista.length}</b> registros (<b>{prod}</b> productos) que están <b>En gestión</b>: quedan <b>Pendientes</b>, sin técnico, sin apoyo y sin orden de ruta, para asignarlos otra vez.
            Lo ya realizado o finalizado no se toca.
          </div>
          {conResultado > 0 && <div className="amg-alert" style={{ marginTop: 10, background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}><AlertTriangle size={14} /> {conResultado} registro(s) ya tienen resultado de Extreme o causal auditada: al devolverlos se borran esos datos (volverán a venir con el reporte).</div>}
          {lista.length === 0 && <div style={{ color: "var(--text-faint)", marginTop: 8 }}>No hay registros En gestión para esa fecha.</div>}
          {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
        </div>
      )}
    </Modal>
  );
}

// Cierre del día: guarda en el histórico lo que pasó con cada servicio del día, archiva lo realizado
// (sale de Carga) y devuelve a pendientes lo no realizado para que se reasigne.
function FinalizarDiaModal({ datosFrescos, db, persist, addAudit, session, defaultDay, regionOfService, regionLabel, coordDe, onClose }) {
  const [day, setDay] = useState(defaultDay);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  // La misma clasificación del cierre automático: lo que tiene causal de Extreme sin auditar (retenidos) no se cierra.
  const { activos, dayRows, retenidos, realizados, cancelados, noRealizados, reprogramados, sinAsignar } = clasificarDia(db.services, day);
  const sinExtreme = noRealizados.filter((s) => !s.estadoExtreme);
  const otrosDias = activos.filter((s) => s.date !== day);
  const prod = (list) => list.reduce((a, s) => a + (s.quantity || 1), 0);

  const finalizar = async () => {
    setBusy(true); setError("");
    try {
      // La misma función la usa el cierre automático de las 11:59 pm (lib/finalizarDia.js).
      const r = await finalizarDiaCarga({ db: await datosFrescos(), day, session, persist, addAudit, regionOfService, regionLabel, coordDe });
      if (r.ok) setDone({ realizados: r.realizados, noRealizados: r.noRealizados, retenidos: r.retenidos, sinAsignar: r.sinAsignar });
      else setError("No se pudo actualizar Carga. El histórico del día ya quedó guardado; vuelve a pulsar Finalizar día (no se duplica).");
    } catch (e) { setError(`${e.message}.${/assignment_history/i.test(e.message) ? " Si es la primera vez, falta correr el SQL del histórico (sql/18) en Supabase." : ""}`); }
    setBusy(false);
  };

  return (
    <Modal title="Finalizar día" onClose={busy ? () => {} : onClose} width={560}
      footer={done ? <button className="amg-btn primary" onClick={onClose}>Cerrar</button> : <>
        <button className="amg-btn" disabled={busy} onClick={onClose}>Cancelar</button>
        <button className="amg-btn primary" disabled={busy || dayRows.length === 0} onClick={finalizar}>{busy ? "Finalizando..." : "Finalizar día"}</button>
      </>}>
      {done ? (
        <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}>
          <Check size={15} /> <span>Día {fmtDate(day)} finalizado. {done.realizados} registros realizados quedaron archivados en el histórico y {done.noRealizados} no realizados volvieron a pendientes.
          {done.sinAsignar > 0 && <> <b>{done.sinAsignar}</b> quedaron como SIN ASIGNAR y entran a la próxima asignación.</>}
          {done.retenidos > 0 && <> <b>{done.retenidos}</b> sin auditar se quedaron en Carga: audítalos y vuelve a finalizar este día.</>}</span>
        </div>
      ) : (
        <div style={{ fontSize: 13.5, lineHeight: 1.6 }}>
          <div style={{ marginBottom: 12 }}>
            <label className="amg-label">Día a finalizar</label>
            <input type="date" className="amg-input" style={{ width: 170 }} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          </div>
          <div className="amg-card" style={{ padding: 12, marginBottom: 12 }}>
            <div><b>{realizados.length}</b> registros realizados ({prod(realizados)} productos) → se archivan en el histórico y salen de Carga.</div>
            <div><b>{noRealizados.length}</b> registros sin realizar ({prod(noRealizados)} productos) → quedan en el histórico como <i>No realizado</i> y vuelven a Pendientes para reasignarse.</div>
            {sinAsignar.length > 0 && <div className="amg-cierre-sin-asignar"><b>{sinAsignar.length}</b> registros sin asignar, en Por asignar o en Carga sin técnico ({prod(sinAsignar)} productos) → quedan en el histórico como <i>No realizado</i> con causal auditada <b>SIN ASIGNAR</b> y entran a la próxima asignación.</div>}
            {reprogramados.length > 0 && <div><b>{reprogramados.length}</b> registros reprogramados ({prod(reprogramados)} productos) → quedan en el histórico como <i>No realizado</i>; ya están pendientes en su fecha nueva.</div>}
            {cancelados.length > 0 && <div><b>{cancelados.length}</b> registros cancelados por Jamar ({prod(cancelados)} productos) → quedan en el histórico como <i>No realizado</i> y no vuelven a Pendientes.</div>}
          </div>
          {sinExtreme.length > 0 && <div className="amg-alert" style={{ background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}><AlertTriangle size={14} /> {sinExtreme.length} registro(s) no tienen resultado de Extreme: se contarán como No realizados. Carga el reporte de Extreme antes si ya lo tienes.</div>}
          {retenidos.length > 0 && <div className="amg-alert" style={{ background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)" }}><AlertTriangle size={14} /> <span><b>{retenidos.length}</b> registro(s) ({prod(retenidos)} productos) tienen causal de Extreme sin auditar: <b>no se cierran</b>, se quedan en Carga. Audítalos y vuelve a pulsar Finalizar día.</span></div>}
          {otrosDias.length > 0 && <div style={{ fontSize: 12, color: "var(--text-faint)" }}>Hay además {otrosDias.length} registros activos de otras fechas; no se tocan.</div>}
          {dayRows.length === 0 && <div style={{ color: "var(--text-faint)" }}>{retenidos.length ? "No hay nada por cerrar hasta auditar esas causales." : "No hay registros activos para esa fecha."}</div>}
          {error && <div className="amg-alert danger" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {error}</div>}
        </div>
      )}
    </Modal>
  );
}

// Acciones masivas sobre los registros seleccionados en Carga: reasignar técnico (y apoyo) y auditar causales.
function ReasignarMasivoModal({ db, rows, onApply, onClose }) {
  const techOptions = useMemo(() => db.technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code })), [db.technicians]);
  const sinTecnico = (tecnicoId0) => tecnicoId0 === SIN_TECNICO_OPC;
  const [tecnicoId, setTecnicoId] = useState("");
  const [apoyo, setApoyo] = useState("mantener"); // mantener | quitar | poner
  const [apoyoId, setApoyoId] = useState("");
  const realizados = rows.filter((s) => (s.estadoGestion || "Realizado") === "Realizado").length;
  const servicios = new Set(rows.map((s) => s.servicioExterno)).size;
  const listo = tecnicoId && (sinTecnico(tecnicoId) || ((apoyo !== "poner" || apoyoId) && apoyoId !== tecnicoId));
  return (
    <Modal title={`Reasignar ${rows.length} registro(s)`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!listo} onClick={() => onApply({ tecnicoId, apoyo, apoyoId })}>Reasignar {rows.length}</button></>}>
      <div style={{ fontSize: 13, marginBottom: 12, lineHeight: 1.6 }}>Los {rows.length} registros seleccionados ({servicios} servicio(s)) pasan al técnico que elijas. Cada cambio queda en la auditoría.</div>
      {realizados > 0 && <div className="amg-alert" style={{ marginBottom: 12, background: "var(--panel-2)" }}><AlertTriangle size={14} /> {realizados} de los registros ya están en gestión "Realizado": también se reasignan.</div>}
      <label className="amg-label">Nuevo técnico *</label>
      <div style={{ marginBottom: 12 }}><SearchSelect options={[{ value: SIN_TECNICO_OPC, label: "Sin técnico", sublabel: "quita el técnico y el apoyo" }, ...techOptions]} value={tecnicoId} onChange={setTecnicoId} placeholder="Buscar técnico activo o elegir Sin técnico..." /></div>
      {sinTecnico(tecnicoId) && <div className="amg-alert" style={{ marginBottom: 12, background: "var(--panel-2)" }}><AlertTriangle size={14} /> Los registros seleccionados que tienen técnico quedan en Carga <b>sin técnico, sin apoyo y sin orden de ruta</b> (los que ya estaban sin técnico no cambian). Luego los puedes asignar con Reasignar o devolverlos a Asignación.</div>}
      {!sinTecnico(tecnicoId) && <><label className="amg-label">Apoyo</label>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13, marginBottom: 8 }}>
        {[["mantener", "Mantener el apoyo actual"], ["quitar", "Quitar el apoyo"], ["poner", "Poner este apoyo"]].map(([k, l]) => (
          <label key={k} style={{ display: "flex", gap: 5, alignItems: "center" }}><input type="radio" name="apoyo-masivo" checked={apoyo === k} onChange={() => setApoyo(k)} /> {l}</label>
        ))}
      </div>
      {apoyo === "poner" && <SearchSelect options={techOptions} value={apoyoId} onChange={setApoyoId} placeholder="Buscar técnico de apoyo..." />}
      {apoyoId && apoyoId === tecnicoId && <div style={{ color: "var(--red)", fontSize: 12, marginTop: 4 }}>El apoyo no puede ser el mismo técnico.</div>}</>}
    </Modal>
  );
}

function AuditarCausalesMasivoModal({ db, rows, onApply, onClose }) {
  const causalesActivas = useMemo(() => (db.causales || []).filter((c) => c.active).map((c) => c.name).sort((a, b) => a.localeCompare(b, "es")), [db.causales]);
  const [modo, setModo] = useState("extreme"); // extreme: aceptar la causal que reportó Extreme · fija: poner una causal elegida
  const [causal, setCausal] = useState("");
  const [reemplazar, setReemplazar] = useState(false);
  const activa = (n) => causalesActivas.some((x) => normalize(x) === normalize(n));
  const aplicables = rows.filter((s) => (reemplazar || !s.causalAuditada) && (modo === "fija" ? !!causal : !!s.causalExtreme && activa(s.causalExtreme)));
  const yaAuditados = rows.filter((s) => s.causalAuditada).length;
  const sinExtreme = rows.filter((s) => !s.causalExtreme).length;
  const listo = aplicables.length > 0 && (modo === "extreme" || causal);
  return (
    <Modal title={`Auditar causal de ${rows.length} registro(s)`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!listo} onClick={() => onApply({ modo, causal, reemplazar })}>Auditar {aplicables.length}</button></>}>
      <div style={{ display: "grid", gap: 8, fontSize: 13, marginBottom: 12 }}>
        <label style={{ display: "flex", gap: 6, alignItems: "flex-start" }}><input type="radio" name="modo-causal" checked={modo === "extreme"} onChange={() => setModo("extreme")} style={{ marginTop: 3 }} />
          <span><b>Aceptar la causal que reportó Extreme</b><div style={{ fontSize: 12, color: "var(--text-dim)" }}>Cada registro queda con su propia causal de Extreme, siempre que sea una causal activa en Maestros → Causales.</div></span></label>
        <label style={{ display: "flex", gap: 6, alignItems: "flex-start" }}><input type="radio" name="modo-causal" checked={modo === "fija"} onChange={() => setModo("fija")} style={{ marginTop: 3 }} />
          <span><b>Asignar una misma causal a todos</b><div style={{ fontSize: 12, color: "var(--text-dim)" }}>Se pone la causal que elijas en todos los registros.</div></span></label>
      </div>
      {modo === "fija" && <div style={{ marginBottom: 12 }}><label className="amg-label">Causal auditada *</label>
        <select className="amg-select" value={causal} onChange={(e) => setCausal(e.target.value)}><option value="">Seleccionar...</option>{causalesActivas.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>}
      <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, marginBottom: 10 }}><input type="checkbox" checked={reemplazar} onChange={(e) => setReemplazar(e.target.checked)} /> Reemplazar también la causal de los que ya están auditados ({yaAuditados})</label>
      <div className="amg-alert" style={{ background: "var(--panel-2)" }}>Se auditan <b>{aplicables.length}</b> de {rows.length} registro(s).{modo === "extreme" && sinExtreme > 0 ? ` ${sinExtreme} no tienen causal de Extreme.` : ""}{!reemplazar && yaAuditados > 0 ? ` ${yaAuditados} ya estaban auditados y se dejan igual.` : ""}</div>
    </Modal>
  );
}

// Departamentos (con su región) y ciudades del maestro (Maestros → Abreviaturas y Barrios); se leen una sola vez.
let geoMaestro = null;
async function cargarGeo() {
  if (geoMaestro) return geoMaestro;
  const [abbr, filas] = await Promise.all([maestrosApi.fetchAll("geo_abbreviations", "*", "abbr"), maestrosApi.fetchAll("geo_neighborhoods", "city,region,active", "id")]);
  const deptos = abbr.filter((a) => a.level === "MUNICIPIO").map((a) => ({ name: a.name, region: a.region_id })).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const vistos = new Set();
  const ciudades = filas.filter((n) => n.active !== false && n.city).filter((n) => { const k = `${n.region}|${n.city}`; if (vistos.has(k)) return false; vistos.add(k); return true; }).map((n) => ({ city: n.city, region: n.region }));
  geoMaestro = { deptos, ciudades };
  return geoMaestro;
}

function EditarServicioCargaModal({ db, data, region, onSave, onClose }) {
  const causalesActivas = useMemo(() => (db.causales || []).filter((c) => c.active).map((c) => c.name).sort((a, b) => a.localeCompare(b, "es")), [db.causales]);
  const tecnico3Match = data.tecnico3Nombre ? db.technicians.find((t) => normalize(t.name) === normalize(data.tecnico3Nombre)) : null;
  // Solo técnicos activos; al editar se conservan el titular y el apoyo que ya tiene el registro, aunque hoy estén inactivos, para no perderlos.
  const techOptions = db.technicians.filter((t) => t.status === "Activo" || t.id === data.technicianId || (tecnico3Match && t.id === tecnico3Match.id)).map((t) => ({ value: t.id, label: t.name, sublabel: t.status === "Activo" ? t.code : `${t.code} · ${t.status}` }));
  const [f, setF] = useState({
    id: data.id || null, date: data.date || todayISO(), technicianId: data.technicianId || "",
    servicioExterno: data.servicioExterno || "", productoExternoCodigo: data.productoExternoCodigo || "",
    productoExternoNombre: data.productoExternoNombre || "", tecnico2Nombre: data.tecnico2Nombre || "",
    tecnico3Id: tecnico3Match?.id || "", tecnico3Nombre: data.tecnico3Nombre || "",
    clienteNombre: data.clienteNombre || "", quantity: data.quantity || 1,
    causalAuditada: data.causalAuditada || "", diagnostico: data.diagnostico || "", causalExtreme: data.causalExtreme || "",
    estadoExtreme: data.estadoExtreme || "", tiempoMin: data.tiempoMin ?? "",
    ciudad: data.ciudadExterna || (data.asig && data.asig.ciudad) || "",
    depto: data.departamentoExterno || (data.asig && data.asig.depto) || "",
    empresa: (data.asig && data.asig.empresa) || (data.id ? "JAMAR" : ""), tipo: (data.asig && data.asig.tipo) || "", // solo se piden al agregar un servicio
    direccion: data.direccion || (data.asig && data.asig.direccion) || "",
    telefono: (data.asig && data.asig.telefono) || "", senas: (data.asig && data.asig.senas) || "",
    notas: (data.asig && data.asig.notas) || "", solucion: (data.asig && data.asig.solucion) || "", primerPiso: (data.asig && data.asig.primerPiso) || "",
    valorPagarTecnico: data.asig && data.asig.valorPagarTecnico != null ? String(data.asig.valorPagarTecnico) : "",
  });
  const [minUnidad, setMinUnidad] = useState(0); // minutos por unidad del producto elegido del maestro (para calcular el tiempo con la cantidad)
  // Servicio nuevo: puede llevar varios productos (cada uno con su cantidad y minutos por unidad). Al editar, el registro es de un solo producto.
  const nuevo = !data.id;
  // Adicional = servicio agregado a mano en Carga (no viene de Asignación; sus datos de Asignación, como asig.servicio, no existen): ellos llevan empresa y tipo de solicitud.
  const adicional = nuevo || !(data.asig && data.asig.servicio != null);
  const [lineas, setLineas] = useState([]);
  const [extras, setExtras] = useState([]); // al EDITAR: productos que se agregan al mismo servicio (registros nuevos)
  const agregarExtra = (p) => setExtras((l) => (l.some((x) => x.code === p.code) ? l.map((x) => (x.code === p.code ? { ...x, quantity: (Number(x.quantity) || 0) + 1 } : x)) : [...l, { code: p.code, name: p.name, quantity: 1, tiempoMin: p.minutes || "" }]));
  const setExtra = (code, patch) => setExtras((l) => l.map((x) => (x.code === code ? { ...x, ...patch } : x)));
  // Departamento y ciudad salen del maestro; la región (y con ella el coordinador) se deduce del departamento. Lo que ya trae el registro y no está
  // en el maestro se conserva como opción para no perderlo.
  const [geo, setGeo] = useState(null);
  useEffect(() => { cargarGeo().then(setGeo).catch(() => setGeo({ deptos: [], ciudades: [] })); }, []);
  const deptoMatch = geo ? geo.deptos.find((d) => normalize(d.name) === normalize(f.depto)) : null;
  const regionSel = deptoMatch ? deptoMatch.region : (f.depto ? null : (nuevo ? null : (region ?? null)));
  const opcionesDepto = useMemo(() => [...((geo && geo.deptos) || []).map((d) => d.name), ...(f.depto && !deptoMatch ? [f.depto] : [])], [geo, f.depto, deptoMatch]);
  const ciudadesDe = (reg) => [...new Set(((geo && geo.ciudades) || []).filter((c) => reg === null || reg === undefined || c.region === reg).map((c) => c.city))];
  const opcionesCiudad = useMemo(() => {
    const nombres = ciudadesDe(regionSel);
    if (f.ciudad && !nombres.some((n) => normalize(n) === normalize(f.ciudad))) nombres.push(f.ciudad);
    return nombres.sort((a, b) => a.localeCompare(b, "es"));
  }, [geo, regionSel, f.ciudad]);
  // Una ciudad puede atenderse desde otra región que la de su departamento (Caucasia es de Antioquia y se visita desde Montería, región 5). El departamento del servicio es el real
  // (el que va en el CSV) y la región sale de la ciudad en el maestro: si la ciudad no está en la región del departamento y está en UNA sola región, esa es la región.
  const regionesDeCiudad = (c) => ((geo && geo.ciudades) || []).filter((x) => normalize(x.city) === normalize(c)).map((x) => x.region);
  const regionCiudad = (() => {
    if (!f.ciudad || !geo) return null;
    const regs = regionesDeCiudad(f.ciudad);
    if (!regs.length) return null;
    if (regionSel !== null && regionSel !== undefined && regs.includes(regionSel)) return regionSel;
    return regs.length === 1 ? regs[0] : null;
  })();
  const regionFinal = regionCiudad ?? regionSel;
  const otraRegion = regionCiudad !== null && regionSel !== null && regionSel !== undefined && regionCiudad !== regionSel;
  const deptoDeRegion = (r) => ((geo && geo.deptos.find((d) => d.region === r)) || {}).name || "";
  // Ciudades de otras regiones (con su región), para elegirlas bajo el departamento real.
  const ciudadesOtras = useMemo(() => {
    if (!geo || regionSel === null || regionSel === undefined) return [];
    const propias = new Set(ciudadesDe(regionSel).map((c) => normalize(c)));
    const vistas = new Set();
    return geo.ciudades.filter((c) => c.region !== regionSel && !propias.has(normalize(c.city)) && !vistas.has(`${c.region}|${normalize(c.city)}`) && vistas.add(`${c.region}|${normalize(c.city)}`))
      .sort((a, b) => a.city.localeCompare(b.city, "es") || a.region - b.region);
  }, [geo, regionSel]);
  const elegirDepto = (v) => {
    const d = geo && geo.deptos.find((x) => x.name === v);
    const permitidas = d ? ciudadesDe(d.region) : [];
    const enMaestro = !!f.ciudad && regionesDeCiudad(f.ciudad).length > 0; // una ciudad que se atiende desde otra región se conserva al cambiar el departamento
    setF({ ...f, depto: v, ciudad: f.ciudad && (permitidas.some((c) => normalize(c) === normalize(f.ciudad)) || enMaestro) ? f.ciudad : "" });
  };
  const setLinea = (code, patch) => setLineas((l) => l.map((x) => (x.code === code ? { ...x, ...patch } : x)));
  // Un registro que llegó de Asignación sin técnico se puede editar (causal, notas...) sin asignarle uno; los nuevos sí necesitan técnico.
  // Un servicio nuevo necesita además departamento, ciudad y dirección: de ahí salen la región, el coordinador, el CSV y el WhatsApp.
  const canSave = f.servicioExterno.trim() && (f.technicianId || !!data.id) && (!nuevo || (lineas.length > 0 && f.depto && f.ciudad && f.direccion.trim() && f.empresa.trim() && f.tipo));
  const empresasConocidas = useMemo(() => [...new Set(["JAMAR", ...(db.services || []).map((s) => s.asig && s.asig.empresa).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "es")), [db.services]);
  const elegirProducto = (p) => {
    if (nuevo) {
      setLineas((l) => (l.some((x) => x.code === p.code) ? l.map((x) => (x.code === p.code ? { ...x, quantity: (Number(x.quantity) || 0) + 1 } : x)) : [...l, { code: p.code, name: p.name, quantity: 1, tiempoMin: p.minutes || "" }]));
      return;
    }
    const q = parseFloat(f.quantity) || 1;
    setMinUnidad(p.minutes || 0);
    setF({ ...f, productoExternoCodigo: p.code, productoExternoNombre: p.name, tiempoMin: p.minutes ? Math.round(p.minutes * q) : f.tiempoMin });
  };
  const cambiarCantidad = (v) => { const q = parseFloat(v) || 1; setF({ ...f, quantity: v, tiempoMin: minUnidad ? Math.round(minUnidad * q) : f.tiempoMin }); };
  // Si el servicio ya trae una causal que no es una de las activas del maestro
  // (anulada o que nunca se registró), se conserva como opción para no perderla.
  const causalActualFuera = f.causalAuditada && !causalesActivas.some((n) => normalize(n) === normalize(f.causalAuditada))
    ? ((db.causales || []).some((c) => normalize(c.name) === normalize(f.causalAuditada)) ? "anulada" : "fuera del maestro")
    : "";

  const submit = () => {
    const tech = db.technicians.find((t) => t.id === f.technicianId);
    const tech3 = db.technicians.find((t) => t.id === f.tecnico3Id);
    const { tecnico3Id, notas, solucion, primerPiso, valorPagarTecnico, ciudad, depto, direccion, telefono, senas, empresa, tipo, ...rest } = f;
    // Notas, solución, primer piso y valor a pagar al técnico van dentro de asig (jsonb); vacíos se quitan para no ensuciar el registro.
    const asigBase = { ...(data.asig || {}) };
    ["notas", "solucion", "primerPiso", "valorPagarTecnico"].forEach((k) => delete asigBase[k]);
    if (f.technicianId === SIN_TECNICO_OPC && data.technicianId && data.asig) asigBase.motivoSinTecnico = QUITADO_EN_CARGA;
    if (notas.trim()) asigBase.notas = notas.trim();
    if (solucion.trim()) asigBase.solucion = solucion.trim();
    if (primerPiso) asigBase.primerPiso = primerPiso;
    if (String(valorPagarTecnico).trim() !== "" && Number.isFinite(Number(valorPagarTecnico)) && Number(valorPagarTecnico) >= 0) asigBase.valorPagarTecnico = Math.round(Number(valorPagarTecnico));
    // El CSV y la región toman estos datos de asig primero: se mantienen al día junto con los del registro.
    const deptoAntes = data.departamentoExterno || (data.asig && data.asig.depto) || "";
    const ciudadAntes = data.ciudadExterna || (data.asig && data.asig.ciudad) || "";
    if (depto) {
      asigBase.depto = depto;
      if (regionFinal !== null && regionFinal !== undefined && (nuevo || normalize(depto) !== normalize(deptoAntes) || normalize(ciudad) !== normalize(ciudadAntes) || !("region" in asigBase))) asigBase.region = regionFinal;
    }
    if (ciudad) asigBase.ciudad = ciudad;
    // Empresa (columna A del CSV) y tipo de solicitud (columna OBSERVACION del CSV, la N): se piden al agregar un servicio.
    if (adicional) { if (empresa.trim()) asigBase.empresa = empresa.trim(); if (tipo) asigBase.tipo = tipo; }
    else if (empresa.trim() && empresa.trim() !== ((data.asig && data.asig.empresa) || "JAMAR")) asigBase.empresa = empresa.trim(); // registro de Asignación: la empresa se puede corregir al editar
    if ("direccion" in asigBase) asigBase.direccion = direccion.trim();
    if (telefono.trim()) asigBase.telefono = telefono.trim(); else delete asigBase.telefono;
    if (senas.trim()) asigBase.senas = senas.trim(); else delete asigBase.senas;
    onSave({
      ...rest, departamentoExterno: depto || null, ciudadExterna: ciudad || null, direccion: direccion.trim() || null, technicianId: f.technicianId && f.technicianId !== SIN_TECNICO_OPC ? f.technicianId : null, ...(data.id || Object.keys(asigBase).length ? { asig: asigBase } : {}),
      ...(nuevo ? { lineas: lineas.map((l) => ({ code: l.code, name: l.name, quantity: Math.max(1, Math.round(Number(l.quantity)) || 1), tiempoMin: l.tiempoMin === "" || l.tiempoMin === null ? null : Math.round(Number(l.tiempoMin)) || null })) }
        : extras.length ? { productosExtra: extras.map((l) => ({ code: l.code, name: l.name, quantity: Math.max(1, Math.round(Number(l.quantity)) || 1), tiempoMin: l.tiempoMin === "" || l.tiempoMin === null ? null : Math.round(Number(l.tiempoMin)) || null })) } : {}),
      tecnico2Nombre: f.technicianId === SIN_TECNICO_OPC ? "" : tech?.name || f.tecnico2Nombre,
      tecnico3Nombre: f.technicianId === SIN_TECNICO_OPC ? "" : tech3?.name || f.tecnico3Nombre,
      quantity: parseFloat(f.quantity) || 1,
      tiempoMin: f.tiempoMin === "" || f.tiempoMin === null ? null : Math.round(Number(f.tiempoMin)) || null,
    });
  };

  return (
    <Modal title={f.id ? "Editar servicio" : "Agregar servicio"} onClose={onClose} width={680}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!canSave} onClick={submit}>Guardar</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="amg-label">Servicio</label><input className="amg-input amg-mono" value={f.servicioExterno} onChange={(e) => setF({ ...f, servicioExterno: e.target.value })} /></div>
        <div style={{ gridColumn: "1 / -1" }}>
          <label className="amg-label">{nuevo ? "Productos del servicio (se eligen del maestro; puedes agregar varios)" : "Producto de este registro (si eliges otro, REEMPLAZA al actual; para sumar productos usa el cuadro de abajo)"}</label>
          <ProductoPicker onPick={elegirProducto} />
          <ProductoManual onAdd={elegirProducto} />
          {nuevo && lineas.length > 0 && (
            <TablaOrdenable className="amg-table compact" style={{ marginTop: 8 }}>
              <thead><tr><th>Código</th><th>Producto</th><th>Cant.</th><th>Min c/u</th><th></th></tr></thead>
              <tbody>{lineas.map((l) => (
                <tr key={l.code}>
                  <td className="amg-mono">{l.code}</td><td>{l.name}</td>
                  <td><input type="number" min="1" className="amg-input" style={{ width: 64 }} value={l.quantity} onChange={(e) => setLinea(l.code, { quantity: e.target.value })} /></td>
                  <td><input type="number" min="0" className="amg-input" style={{ width: 80 }} value={l.tiempoMin} onChange={(e) => setLinea(l.code, { tiempoMin: e.target.value })} /></td>
                  <td><button className="amg-btn ghost" style={{ padding: 4 }} title="Quitar" onClick={() => setLineas((x) => x.filter((y) => y.code !== l.code))}><X size={13} /></button></td>
                </tr>
              ))}</tbody>
            </TablaOrdenable>
          )}
          {nuevo && lineas.length > 0 && <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 6 }}>Se crea un registro por unidad: {lineas.reduce((s, l) => s + (Math.max(1, Math.round(Number(l.quantity)) || 1)), 0)} en total, {lineas.reduce((s, l) => s + (Math.max(1, Math.round(Number(l.quantity)) || 1)) * (Number(l.tiempoMin) || 0), 0)} min.</div>}
          {!nuevo && (f.productoExternoCodigo || f.productoExternoNombre) && (
            <div style={{ marginTop: 6, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className="amg-mono" style={{ color: "var(--text-faint)" }}>{f.productoExternoCodigo || "sin código"}</span><b>{f.productoExternoNombre || "sin nombre"}</b>
              <button className="amg-btn ghost" style={{ padding: "1px 6px", fontSize: 11, marginLeft: "auto" }} onClick={() => { setMinUnidad(0); setF({ ...f, productoExternoCodigo: "", productoExternoNombre: "" }); }}>Quitar</button>
            </div>
          )}
        </div>
        {!nuevo && (
          <div style={{ gridColumn: "1 / -1", padding: 10, border: "1px dashed var(--border)", borderRadius: 8 }}>
            <label className="amg-label">Agregar más productos al servicio {f.servicioExterno || ""}</label>
            <ProductoPicker onPick={agregarExtra} />
            <ProductoManual onAdd={agregarExtra} />
            {extras.length > 0 && (
              <TablaOrdenable className="amg-table compact" style={{ marginTop: 8 }}>
                <thead><tr><th>Código</th><th>Producto</th><th>Cant.</th><th>Min c/u</th><th></th></tr></thead>
                <tbody>{extras.map((l) => (
                  <tr key={l.code}>
                    <td className="amg-mono">{l.code}</td><td>{l.name}</td>
                    <td><input type="number" min="1" className="amg-input" style={{ width: 64 }} value={l.quantity} onChange={(e) => setExtra(l.code, { quantity: e.target.value })} /></td>
                    <td><input type="number" min="0" className="amg-input" style={{ width: 80 }} value={l.tiempoMin} onChange={(e) => setExtra(l.code, { tiempoMin: e.target.value })} /></td>
                    <td><button className="amg-btn ghost" style={{ padding: 4 }} title="Quitar" onClick={() => setExtras((x) => x.filter((y) => y.code !== l.code))}><X size={13} /></button></td>
                  </tr>
                ))}</tbody>
              </TablaOrdenable>
            )}
            <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Se crean como registros nuevos del mismo servicio, con el mismo cliente, dirección, técnico y orden de ruta, en gestión y sin causal. El producto de arriba no se cambia.{extras.length ? ` Se agregarán ${extras.reduce((s, l) => s + (Math.max(1, Math.round(Number(l.quantity)) || 1)), 0)} registro(s).` : ""}</div>
          </div>
        )}
        <div><label className="amg-label">Técnico</label><SearchSelect options={[{ value: SIN_TECNICO_OPC, label: "Sin técnico", sublabel: "queda en Carga sin técnico" }, ...techOptions]} value={f.technicianId} onChange={(v) => setF({ ...f, technicianId: v })} placeholder="Buscar técnico..." /></div>
        <div><label className="amg-label">Apoyo (opcional)</label>
          {/* "Sin apoyo" quita el apoyo: también borra el nombre que vino de Extreme o de Asignación, aunque no esté en Personal. */}
          <SearchSelect options={[{ value: "", label: "Sin apoyo" }, ...techOptions]} value={f.tecnico3Id} onChange={(v) => setF({ ...f, tecnico3Id: v, ...(v ? {} : { tecnico3Nombre: "" }) })} placeholder="Sin apoyo" />
          {!f.tecnico3Id && f.tecnico3Nombre && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Apoyo actual (no está en Personal): {f.tecnico3Nombre}. Elige "Sin apoyo" para quitarlo.</div>}
        </div>
        <div><label className="amg-label">Cliente</label><input className="amg-input" value={f.clienteNombre} onChange={(e) => setF({ ...f, clienteNombre: e.target.value })} /></div>
        <div><label className="amg-label">Empresa{nuevo ? " *" : ""}</label>
          <select className="amg-select" value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })}>
            <option value="">Seleccionar...</option>
            {empresasConocidas.map((e) => <option key={e} value={e}>{e}</option>)}
            {f.empresa && !empresasConocidas.includes(f.empresa) && <option value={f.empresa}>{f.empresa}</option>}
          </select></div>
        {adicional && <div><label className="amg-label">Tipo de solicitud{nuevo ? " *" : ""}</label>
          <select className="amg-select" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            <option value="">Seleccionar...</option><option value="Adicional">Adicional</option><option value="Ruta Critica">Ruta Critica</option><option value="Pendiente">Pendiente</option>
            {f.tipo && f.tipo !== "Adicional" && f.tipo !== "Ruta Critica" && f.tipo !== "Pendiente" && <option value={f.tipo}>{f.tipo}</option>}
          </select></div>}
        <div><label className="amg-label">Departamento (del maestro){nuevo ? " *" : ""}</label>
          <select className="amg-select" value={deptoMatch ? deptoMatch.name : f.depto} onChange={(e) => elegirDepto(e.target.value)}>
            <option value="">{geo === null ? "Cargando..." : "Sin departamento"}</option>{opcionesDepto.map((d) => <option key={d} value={d}>{d}</option>)}
          </select></div>
        <div><label className="amg-label">Ciudad (del maestro){nuevo ? " *" : ""}</label>
          <select className="amg-select" value={f.ciudad} disabled={nuevo && !f.depto} onChange={(e) => setF({ ...f, ciudad: e.target.value })}>
            <option value="">{geo === null ? "Cargando..." : nuevo && !f.depto ? "Elige primero el departamento" : "Sin ciudad"}</option>{opcionesCiudad.map((c) => <option key={c} value={c}>{c}</option>)}
            {ciudadesOtras.length > 0 && <optgroup label="Atendidas desde otra región">{ciudadesOtras.map((c) => <option key={`${c.region}|${c.city}`} value={c.city}>{c.city} · región {c.region}{deptoDeRegion(c.region) ? ` (${deptoDeRegion(c.region)})` : ""}</option>)}</optgroup>}
          </select>
          {otraRegion && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: 4 }}>{f.ciudad} se atiende desde la región {regionCiudad}{deptoDeRegion(regionCiudad) ? ` (${deptoDeRegion(regionCiudad)})` : ""}: el servicio queda con departamento {f.depto} y región {regionCiudad}.</div>}</div>
        <div style={{ gridColumn: "1 / -1" }}><label className="amg-label">Dirección{nuevo ? " *" : ""}</label><input className="amg-input" value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} /></div>
        <div><label className="amg-label">Teléfono del cliente</label><input className="amg-input" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></div>
        <div><label className="amg-label">Señas</label><input className="amg-input" value={f.senas} onChange={(e) => setF({ ...f, senas: e.target.value })} placeholder="Conjunto, torre, referencia..." /></div>
        {!nuevo && <div><label className="amg-label">Cantidad</label><input type="number" min="1" className="amg-input" value={f.quantity} onChange={(e) => cambiarCantidad(e.target.value)} /></div>}
        {!nuevo && <div><label className="amg-label">Tiempo (min)</label><input type="number" min="0" className="amg-input" value={f.tiempoMin} onChange={(e) => setF({ ...f, tiempoMin: e.target.value })} placeholder="Sale del maestro al elegir el producto" /></div>}
      </div>
      {(f.causalExtreme || f.estadoExtreme) && (
        <div style={{ marginTop: 12, fontSize: 12, color: "var(--text-faint)" }}>Extreme reportó: <b>{f.estadoExtreme}</b> · causal <b>{f.causalExtreme || "-"}</b></div>
      )}
      <div style={{ marginTop: 12 }}>
        <label className="amg-label">Causal auditada (corregida)</label>
        <select className="amg-select" value={f.causalAuditada} onChange={(e) => setF({ ...f, causalAuditada: e.target.value })}>
          <option value="">Sin auditar</option>
          {causalActualFuera && <option value={f.causalAuditada}>{f.causalAuditada} ({causalActualFuera})</option>}
          {causalesActivas.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>La lista se administra en Maestros → Causales.</div>
      </div>
      <div style={{ marginTop: 12 }}><label className="amg-label">Diagnóstico</label><textarea className="amg-textarea" rows={2} value={f.diagnostico} onChange={(e) => setF({ ...f, diagnostico: e.target.value })} /></div>
      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 160px", gap: 12 }}>
        <div><label className="amg-label">Solución</label><input className="amg-input" value={f.solucion} onChange={(e) => setF({ ...f, solucion: e.target.value })} /></div>
        <div><label className="amg-label">Primer piso</label>
          <select className="amg-select" value={f.primerPiso} onChange={(e) => setF({ ...f, primerPiso: e.target.value })}><option value="">-</option><option value="SI">SI</option><option value="NO">NO</option></select></div>
      </div>
      <div style={{ marginTop: 12 }}><label className="amg-label">Valor a pagar técnico ($)</label>
        <input className="amg-input" type="number" min="0" step="1" style={{ width: 200 }} placeholder="Sin valor" value={f.valorPagarTecnico} onChange={(e) => setF({ ...f, valorPagarTecnico: e.target.value })} />
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>Valor en pesos que se le paga al técnico por este registro. Queda guardado en el registro; si el servicio vuelve a pendientes al finalizar el día, se borra (es de esa visita).</div></div>
      <div style={{ marginTop: 12 }}><label className="amg-label">Notas</label><textarea className="amg-textarea" rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>Solución, primer piso y notas salen en el CSV de Carga y se guardan en el histórico al finalizar el día. Las demás columnas de cierre (armado, causales, garantía...) se calculan solas.</div></div>
    </Modal>
  );
}

/* ============================================================================
   INVENTARIO (compras vs. entregas de insumos controlados, p. ej. Vinipel)
============================================================================ */

function Inventario({ db, persist, addAudit, session }) {
  const [scope, setScope] = useState("insumos");
  const [tab, setTab] = useState("stock");
  const canWrite = session.role === "admin" || session.role === "operador";
  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button className={`amg-btn ${scope === "insumos" ? "primary" : ""}`} onClick={() => setScope("insumos")}>Insumos</button>
        <button className={`amg-btn ${scope === "activos" ? "primary" : ""}`} onClick={() => { setScope("activos"); if (tab === "bajas") setTab("stock"); }}>Activos y herramientas</button>
      </div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16, flexWrap: "wrap" }}>
        <div className={`amg-tab ${tab === "stock" ? "active" : ""}`} onClick={() => setTab("stock")}>Stock actual</div>
        <div className={`amg-tab ${tab === "compras" ? "active" : ""}`} onClick={() => setTab("compras")}>Compras (entradas)</div>
        <div className={`amg-tab ${tab === "entregas" ? "active" : ""}`} onClick={() => setTab("entregas")}>Entregas a técnicos (salidas)</div>
        {scope === "insumos" && <div className={`amg-tab ${tab === "bajas" ? "active" : ""}`} onClick={() => setTab("bajas")}>Bajas de técnicos (daños)</div>}
      </div>
      {scope === "insumos" && tab === "bajas" && <BajasTecnico db={db} session={session} ui={ASIGNACION_UI} persist={persist} addAudit={addAudit} />}
      {scope === "insumos" && tab === "stock" && <StockActual db={db} />}
      {scope === "insumos" && tab === "compras" && <MovimientosCompras db={db} persist={persist} addAudit={addAudit} session={session} canWrite={canWrite} />}
      {scope === "insumos" && tab === "entregas" && <MovimientosEntregas db={db} persist={persist} addAudit={addAudit} session={session} canWrite={canWrite} />}
      {scope === "activos" && tab === "stock" && <InventarioActivos db={db} />}
      {scope === "activos" && tab === "compras" && <ComprasActivos db={db} persist={persist} addAudit={addAudit} session={session} canWrite={canWrite} />}
      {scope === "activos" && tab === "entregas" && <EntregasActivos db={db} persist={persist} addAudit={addAudit} session={session} canWrite={canWrite} />}
    </div>
  );
}

function departamentosConTecnicos(db) {
  return Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort();
}

function DepartamentoMatrix({ title, columns, rows, totalLabel = "Total" }) {
  if (rows.length === 0) return null;
  return (
    <div className="amg-card" style={{ padding: 14, marginTop: 16, overflowX: "auto" }}>
      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>{title}</div>
      <TablaOrdenable className="amg-table">
        <thead><tr><th>Departamento</th>{columns.map((c) => <th key={c}>{c}</th>)}<th>{totalLabel}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.depto}>
              <td>{r.depto}</td>
              {columns.map((c) => <td key={c} className="amg-mono">{r.valores[c] || 0}</td>)}
              <td className="amg-mono" style={{ fontWeight: 700 }}>{r.total}</td>
            </tr>
          ))}
        </tbody>
      </TablaOrdenable>
    </div>
  );
}

function StockActual({ db }) {
  const L = useLookups(db);
  const items = useMemo(() => inventoryItems(db, true), [db]);
  // Si dos insumos con inventario se llaman igual, se distingue con su subcategoría.
  const labelOf = useMemo(() => {
    const count = {};
    items.forEach((i) => { count[i.label] = (count[i.label] || 0) + 1; });
    return (i) => (count[i.label] > 1 ? `${i.label} (${i.sublabel})` : i.label);
  }, [items]);
  const subById = Object.fromEntries(db.subcategories.map((s) => [s.id, s]));

  const rows = useMemo(() => {
    const keyOf = movementItemKeyFn(db);
    const acc = {};
    items.forEach((i) => { acc[i.key] = { comprado: 0, entregado: 0 }; });
    (db.stockMovements || []).forEach((m) => {
      if (m.status === "Anulado") return;
      const a = acc[keyOf(m)];
      if (!a) return;
      if (m.type === "Compra") a.comprado += m.quantity;
      else if (m.type === "Entrega") a.entregado += m.quantity;
    });
    return items.map((i) => ({ item: i, label: labelOf(i), ...acc[i.key], disponible: acc[i.key].comprado - acc[i.key].entregado }));
  }, [db, items, labelOf]);

  const techDeptoById = Object.fromEntries(db.technicians.map((t) => [t.id, t.department]));
  const deptoRows = useMemo(() => {
    const keyOf = movementItemKeyFn(db);
    const labelByKey = Object.fromEntries(items.map((i) => [i.key, labelOf(i)]));
    const deptos = departamentosConTecnicos(db);
    return deptos.map((depto) => {
      const valores = {};
      items.forEach((i) => { valores[labelOf(i)] = 0; });
      (db.stockMovements || []).filter((m) => m.type === "Entrega" && m.status !== "Anulado" && (m.technicianId ? techDeptoById[m.technicianId] : m.department) === depto).forEach((m) => {
        const label = labelByKey[keyOf(m)];
        if (label) valores[label] = (valores[label] || 0) + m.quantity;
      });
      const total = Object.values(valores).reduce((a, b) => a + b, 0);
      return { depto, valores, total };
    }).filter((r) => r.total > 0);
  }, [db, items, labelOf]);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px,1fr))", gap: 12, marginBottom: 16 }}>
        {rows.map((r) => (
          <StatCard key={r.item.key} label={r.label} value={r.disponible} sub={`${r.comprado} comprados · ${r.entregado} entregados`} accent={r.disponible <= 5} />
        ))}
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <TablaOrdenable className="amg-table">
          <thead><tr><th>Insumo</th><th>Categoría</th><th>Comprado (total)</th><th>Entregado (total)</th><th>Stock disponible</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.item.key}>
                <td>{r.label}</td>
                <td>{L.catById[subById[r.item.subcategoryId]?.categoryId]?.name}</td>
                <td className="amg-mono">{r.comprado}</td>
                <td className="amg-mono">{r.entregado}</td>
                <td className="amg-mono" style={{ fontWeight: 700, color: r.disponible <= 5 ? "var(--red)" : "var(--text)" }}>{r.disponible}</td>
                <td>{r.disponible <= 5 && <Badge text="Stock bajo" color="red" />}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>
                Ningún insumo lleva inventario todavía. Márcalo con "Controla inventario" en Insumos / elementos → Catálogo de insumos (o en una subcategoría, desde Categorías y subcategorías).
              </td></tr>
            )}
          </tbody>
        </TablaOrdenable>
      </div>

      <DepartamentoMatrix title="Entregas por departamento" columns={items.map(labelOf)} rows={deptoRows} totalLabel="Total entregado" />
    </div>
  );
}

const SIN_DEPARTAMENTO = "Sin departamento";

function InventarioActivos({ db }) {
  const tipos = useMemo(() => Array.from(new Set(db.assets.map((a) => a.type))).sort(), [db.assets]);

  const porTipo = useMemo(() => tipos.map((tipo) => {
    const items = db.assets.filter((a) => a.type === tipo);
    const disponibles = items.filter((a) => a.status === "Disponible").length;
    const asignados = items.filter((a) => a.status === "Asignado").length;
    const otros = items.length - disponibles - asignados;
    return { tipo, total: items.length, disponibles, asignados, otros };
  }), [tipos, db.assets]);

  const techDeptoById = Object.fromEntries(db.technicians.map((t) => [t.id, t.department]));
  const deptoRows = useMemo(() => {
    const deptos = departamentosConTecnicos(db);
    return deptos.map((depto) => {
      const valores = {};
      tipos.forEach((t) => { valores[t] = 0; });
      db.assets.filter((a) => a.status === "Asignado" && a.technicianId && techDeptoById[a.technicianId] === depto).forEach((a) => {
        valores[a.type] = (valores[a.type] || 0) + 1;
      });
      const total = Object.values(valores).reduce((s, n) => s + n, 0);
      return { depto, valores, total };
    }).filter((r) => r.total > 0);
  }, [db, tipos]);

  // Las disponibles no tienen técnico, así que se ubican por el departamento
  // registrado en la propia herramienta ("Sin departamento" si aún no tiene).
  const disponiblesRows = useMemo(() => {
    const grupos = {};
    db.assets.filter((a) => a.status === "Disponible").forEach((a) => {
      const depto = a.department || SIN_DEPARTAMENTO;
      if (!grupos[depto]) { grupos[depto] = {}; tipos.forEach((t) => { grupos[depto][t] = 0; }); }
      grupos[depto][a.type] = (grupos[depto][a.type] || 0) + 1;
    });
    return Object.keys(grupos)
      .sort((a, b) => (a === SIN_DEPARTAMENTO) - (b === SIN_DEPARTAMENTO) || a.localeCompare(b, "es"))
      .map((depto) => ({ depto, valores: grupos[depto], total: Object.values(grupos[depto]).reduce((s, n) => s + n, 0) }));
  }, [db.assets, tipos]);

  const totalGeneral = db.assets.length;
  const totalDisponibles = db.assets.filter((a) => a.status === "Disponible").length;
  const totalAsignados = db.assets.filter((a) => a.status === "Asignado").length;

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px,1fr))", gap: 12, marginBottom: 16 }}>
        <StatCard label="Total de herramientas" value={totalGeneral} />
        <StatCard label="Disponibles" value={totalDisponibles} />
        <StatCard label="Asignadas" value={totalAsignados} />
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Tipo de herramienta</th><th>Total</th><th>Disponibles</th><th>Asignadas</th><th>Otros estados</th></tr></thead>
          <tbody>
            {porTipo.map((r) => (
              <tr key={r.tipo}>
                <td>{r.tipo}</td>
                <td className="amg-mono">{r.total}</td>
                <td className="amg-mono">{r.disponibles}</td>
                <td className="amg-mono">{r.asignados}</td>
                <td className="amg-mono">{r.otros}</td>
              </tr>
            ))}
            {porTipo.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin activos registrados. Regístralos desde Insumos / elementos → Activos y herramientas.</td></tr>}
          </tbody>
        </table>
      </div>

      <DepartamentoMatrix title="Herramientas asignadas por departamento" columns={tipos} rows={deptoRows} totalLabel="Total asignadas" />
      <DepartamentoMatrix title="Herramientas disponibles por departamento" columns={tipos} rows={disponiblesRows} totalLabel="Total disponibles" />

      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 10 }}>
        Las asignadas se ubican por el departamento del técnico que las tiene; las disponibles, por el departamento registrado en cada herramienta (al asignarla pasa a ser el del técnico, y al liberarla se queda ahí). Las que dicen "Sin departamento" aún no tienen uno: asígnaselo con el lápiz en Insumos / elementos → Activos y herramientas. Registra compras y entregas de herramientas en las pestañas "Compras" y "Entregas" de arriba. Para editar una herramienta, cambiar su estado (dañada, perdida, etc.) o ver su historial detallado, ve a Insumos / elementos → Activos y herramientas.
      </div>
    </div>
  );
}

function ComprasActivos({ db, persist, addAudit, session, canWrite }) {
  const fechaPago = useFechaPago(db);
  const [modal, setModal] = useState(null);
  const [typesModal, setTypesModal] = useState(false);
  const [gastoModal, setGastoModal] = useState(null); // herramienta cuya compra se registra como gasto

  const save = (data) => {
    persist(createAssetFromForm(db, data, session, addAudit));
    setModal(null);
  };

  const historial = [...db.assets].sort((a, b) => (b.purchaseDate || "").localeCompare(a.purchaseDate || ""));
  const exportCSV = () => downloadCSV("compras_activos.csv",
    ["Código", "Tipo", "Marca", "Modelo", "Serial", "Valor", "Fecha de compra", "Departamento", "Estado"],
    historial.map((a) => [a.code, a.type, a.brand, a.model, a.serial, a.value, fmtDate(a.purchaseDate), a.department, a.status])
  );

  return (
    <div>
      {canWrite && (
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          <button className="amg-btn primary" onClick={() => setModal({})}><PackagePlus size={14} /> Registrar compra de herramienta</button>
          <button className="amg-btn" onClick={() => setTypesModal(true)}><ListChecks size={14} /> Tipos de herramienta</button>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>Historial de compras de herramientas</div>
        <button className="amg-btn" onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Código</th><th>Tipo</th><th>Marca/Modelo</th><th>Valor</th><th>Fecha de compra</th><th>Departamento</th><th>Estado</th><th>Gasto</th></tr></thead>
          <tbody>
            {historial.map((a) => {
              const g = gastoDeLaHerramienta(db, a);
              return (
              <tr key={a.id}>
                <td className="amg-mono">{a.code}</td><td>{a.type}</td><td>{a.brand} {a.model}</td>
                <td className="amg-mono">{fmtCOP(a.value)}</td><td className="amg-mono">{fmtDate(a.purchaseDate)}</td>
                <td>{a.department || "-"}</td>
                <td><Badge text={a.status} color={statusColor(a.status)} /></td>
                <td>{g ? <Badge text={g.technicianId ? "Registrado (reembolso)" : "Registrado"} color="green" /> : a.value > 0 && canWrite ? <button className="amg-btn" style={{ padding: "2px 8px" }} title="La compra no tiene gasto: crea el gasto para poder pagarla" onClick={() => setGastoModal(a)}>Registrar gasto</button> : <span style={{ color: "var(--text-faint)" }}>-</span>}</td>
              </tr>
              );
            })}
            {historial.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin herramientas registradas.</td></tr>}
          </tbody>
        </table>
      </div>

      {gastoModal && <GastoHerramientaModal db={db} asset={gastoModal} onSave={(tecnicoId, sub) => { persist(addAudit({ ...db, expenses: [gastoDeHerramienta({ asset: gastoModal, tecnicoId, sub, session }), ...db.expenses] }, { userId: session.id, action: "Gasto por compra de herramienta", record: gastoModal.id, oldValue: "-", newValue: `${gastoModal.code}: ${fmtCOP(gastoModal.value)}${tecnicoId ? " a " + (db.technicians.find((t) => t.id === tecnicoId) || {}).name + " (reembolso)" : " (gasto general)"}` })); setGastoModal(null); }} onClose={() => setGastoModal(null)} />}
      {modal !== null && <AssetModal data={modal} assetTypes={db.assetTypes || []} technicians={db.technicians} subcategories={db.subcategories || []} categories={db.categories || []} fechaPago={fechaPago} onSave={save} onManageTypes={() => setTypesModal(true)} onClose={() => setModal(null)} />}
      {typesModal && <AssetTypesModal db={db} persist={persist} onClose={() => setTypesModal(false)} />}
    </div>
  );
}

function EntregasActivos({ db, persist, addAudit, session, canWrite }) {
  const L = useLookups(db);
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState("");

  const disponibles = db.assets.filter((a) => a.status === "Disponible");
  const assetOptions = disponibles.map((a) => ({ value: a.id, label: `${a.code} · ${a.type}`, sublabel: `${a.brand || ""} ${a.model || ""}`.trim() }));
  const techOptions = db.technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code }));

  const assign = (techId) => {
    const asset = db.assets.find((a) => a.id === selectedAssetId);
    if (!asset) return;
    const next0 = {
      ...db,
      assets: db.assets.map((a) => a.id === asset.id ? {
        ...a, technicianId: techId, deliveryDate: todayISO(), status: "Asignado",
        department: L.techById[techId]?.department || a.department || null,
        history: [...closeOpenHistoryEntry(a.history), { technicianId: techId, from: todayISO(), to: "", userId: session.id }],
      } : a),
    };
    const next = addAudit(next0, { userId: session.id, action: "Entrega de herramienta a técnico", record: asset.id, oldValue: "Disponible", newValue: L.techById[techId]?.name });
    persist(next);
    setAssignOpen(false);
    setSelectedAssetId("");
  };

  // El estado que se muestra por fila es el de la herramienta en ese momento:
  // para la entrada más reciente de cada herramienta (si sigue abierta) se
  // muestra su estado actual real (Asignado, En reparación, Dañado...);
  // las entradas anteriores, ya cerradas, muestran cuándo se devolvieron.
  const historial = useMemo(() => {
    const rows = [];
    db.assets.forEach((a) => {
      usosDe(a.history, todayISO()).forEach((h) => rows.push({ asset: a, isCurrent: h.enUso, ...h }));
    });
    return rows.sort((x, y) => {
      const kx = x.createdAt || `${x.from}T00:00`;
      const ky = y.createdAt || `${y.from}T00:00`;
      return ky.localeCompare(kx);
    });
  }, [db.assets]);

  const exportCSV = () => downloadCSV("entregas_activos.csv",
    ["Fecha", "Herramienta", "Código", "Técnico", "Tiempo de uso", "Días de uso", "Estado"],
    historial.map((h) => [fmtDate(h.from), h.asset.type, h.asset.code, L.techById[h.technicianId]?.name, h.tiempo, h.dias ?? "", h.isCurrent ? h.asset.status : `Devuelta ${fmtDate(h.to)}`])
  );

  return (
    <div>
      {canWrite && (
        <div style={{ marginBottom: 16 }}>
          <button className="amg-btn primary" disabled={disponibles.length === 0} onClick={() => setAssignOpen(true)}><PackageMinus size={14} /> Entregar herramienta a técnico</button>
          {disponibles.length === 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>No hay herramientas disponibles para entregar. Regístralas primero en "Compras".</div>}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>Historial de entregas de herramientas</div>
        <button className="amg-btn" onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Fecha</th><th>Herramienta</th><th>Código</th><th>Técnico</th><th>Tiempo de uso</th><th>Estado</th></tr></thead>
          <tbody>
            {historial.map((h, i) => (
              <tr key={i}>
                <td className="amg-mono">{fmtDate(h.from)}</td><td>{h.asset.type}</td><td className="amg-mono">{h.asset.code}</td>
                <td>{L.techById[h.technicianId]?.name}</td>
                <td style={{ whiteSpace: "nowrap" }}>{h.tiempo}{h.isCurrent && <span style={{ color: "var(--text-faint)", fontSize: 11.5 }}> · en uso</span>}</td>
                <td>{h.isCurrent
                  ? <Badge text={h.asset.status} color={statusColor(h.asset.status)} />
                  : <Badge text={`Devuelta ${fmtDate(h.to)}`} color="gray" />}</td>
              </tr>
            ))}
            {historial.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin entregas registradas.</td></tr>}
          </tbody>
        </table>
      </div>

      {assignOpen && (
        <Modal title="Entregar herramienta a técnico" onClose={() => { setAssignOpen(false); setSelectedAssetId(""); }} width={640}>
          <div style={{ minHeight: 380, display: "flex", flexDirection: "column", gap: 14 }}>
            <div><label className="amg-label">Herramienta disponible</label><SearchSelect options={assetOptions} value={selectedAssetId} onChange={setSelectedAssetId} placeholder="Buscar herramienta..." /></div>
            <div><label className="amg-label">Técnico</label><SearchSelect options={techOptions} value="" onChange={assign} placeholder="Buscar técnico activo..." disabled={!selectedAssetId} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function MovimientosCompras({ db, persist, addAudit, session, canWrite }) {
  const L = useLookups(db);
  const isAdmin = session.role === "admin";
  const [distribuir, setDistribuir] = useState(null); // compra que se está repartiendo por departamentos
  // En la compra de insumos no se ofrecen las herramientas o activos (subcategorías de tipo "activo"): esas se registran en Activos y herramientas → Registrar compra de herramienta
  // (cada una con su código HER y su gasto). Las compras que ya se hicieron de esas subcategorías se conservan en el historial y en el stock.
  const subTipo = Object.fromEntries((db.subcategories || []).map((s) => [s.id, s.tipo]));
  const items = inventoryItems(db).filter((i) => subTipo[i.subcategoryId] !== "activo");
  const itemOptions = items.map((i) => ({ value: i.key, label: i.label, sublabel: i.sublabel }));
  // technicianId (opcional): el técnico que recibe lo comprado; entregaQty vacío = se le entrega toda la cantidad comprada.
  // La fecha de la compra es también la del gasto: si el pago de hoy ya se envió al banco, se propone mañana (como en Registrar gasto) para que entre en el siguiente pago.
  const { hoy: hoyCompra, ultimoEnvioHoy, fechaSugerida } = useFechaPago(db);
  // sinGasto: la compra solo entra al inventario (no crea gasto ni reembolso). Por defecto la compra sí queda como gasto.
  // supplierId: proveedor del módulo Proveedores. Con proveedor, el gasto de la compra queda a su nombre y sale en Pagos → Planilla de pago (proveedores) para pagarlo.
  const blank = { date: fechaSugerida, itemKey: items[0]?.key || "", supplierId: "", quantity: 1, unitCost: "", observation: "", technicianId: "", entregaQty: "", sinGasto: false };
  const [form, setForm] = useState(blank);
  const [fechaTocada, setFechaTocada] = useState(false); // si la persona cambia la fecha a mano, ya no se toca
  const fechaDefecto = form.sinGasto ? hoyCompra : fechaSugerida; // sin gasto no hay pago que esperar: la fecha es la de hoy
  useEffect(() => { if (!fechaTocada) setForm((f) => (f.date === fechaDefecto ? f : { ...f, date: fechaDefecto })); }, [fechaDefecto, fechaTocada]);
  const [saved, setSaved] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [annulTarget, setAnnulTarget] = useState(null);
  const [annulReason, setAnnulReason] = useState("");
  // Crear un insumo nuevo sin salir de la compra (solo administrador: así lo exige la base de datos para el catálogo). Si el SQL de Ventas ya está, el modal también pide el precio.
  const [crearInsumo, setCrearInsumo] = useState(false);
  const [ventaListo, setVentaListo] = useState(false);
  const dbRef = useRef(db); dbRef.current = db;
  useEffect(() => {
    if (!crearInsumo) return undefined;
    let alive = true;
    cargarCatalogoVenta().then(() => { if (alive) setVentaListo(true); }).catch(() => { if (alive) setVentaListo(false); });
    return () => { alive = false; };
  }, [crearInsumo]);
  const guardarNuevoInsumo = async (data, v) => {
    setCrearInsumo(false);
    const r = await guardarInsumo({ db, dbRef, persist, addAudit, session, data: { ...data, trackStock: true }, v, origen: "desde Compras" });
    if (r.ok) { setForm((fm) => ({ ...fm, itemKey: `p:${r.id}` })); setSaved(`Insumo «${data.name}» creado${v && v.seVende ? " y puesto en venta" : ""}. Ya está elegido: completa la cantidad y el costo para registrar su primera compra.`); }
  };
  const item = items.find((i) => i.key === form.itemKey);
  const supplierOptions = proveedoresOpciones(db);
  const prov = form.supplierId ? (db.suppliers || []).find((s) => s.id === form.supplierId) : null;
  const techOptions = [{ value: "", label: "Sin técnico (solo compra)" }, ...db.technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code }))];
  const cantEntrega = form.technicianId ? (form.entregaQty === "" ? parseFloat(form.quantity) || 0 : parseFloat(form.entregaQty) || 0) : 0;
  const entregaValida = !form.technicianId || (cantEntrega > 0 && cantEntrega <= (parseFloat(form.quantity) || 0));
  const canSave = item && parseFloat(form.quantity) > 0 && form.unitCost !== "" && parseFloat(form.unitCost) >= 0 && entregaValida;
  const totalCosto = (parseFloat(form.quantity) || 0) * (parseFloat(form.unitCost) || 0);

  const save = () => {
    const sub = db.subcategories.find((s) => s.id === item.subcategoryId);
    const expId = form.sinGasto ? null : uid("e");
    const mov = {
      id: uid("stk"), type: "Compra", date: form.date, subcategoryId: item.subcategoryId, productId: item.productId,
      quantity: parseFloat(form.quantity), technicianId: null, unitCost: parseFloat(form.unitCost), supplier: prov ? prov.name : "",
      observation: form.observation, responsibleUserId: session.id, createdAt: new Date().toISOString(),
      status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: expId,
      consecutive: nextMovementConsecutive(db.stockMovements, "Compra"),
    };
    // La compra normalmente es dinero real de la compañía: también queda como gasto. Sin técnico es un gasto general; con técnico es un reembolso (el técnico la pagó y hay que reponerle el dinero):
    // el gasto queda a su nombre y aparece en la Plantilla de pago. Con proveedor, el gasto queda a nombre del proveedor (se le paga a él) y el técnico solo recibe la entrega. Marcada "sin gasto", solo entra al inventario.
    const exp = form.sinGasto ? null : {
      id: expId, date: form.date, technicianId: prov ? null : form.technicianId || null, supplierId: prov ? prov.id : null, categoryId: sub.categoryId, subcategoryId: item.subcategoryId,
      productId: item.productId, conceptManual: `Compra de stock ${mov.consecutive}${prov ? " — " + prov.name : ""}${!prov && form.technicianId ? " (reembolso)" : ""}`,
      quantity: mov.quantity, unitValue: mov.unitCost, totalValue: mov.quantity * mov.unitCost, observation: form.observation,
      responsibleUserId: session.id, status: "Activo", annulReason: "", annulUserId: "", annulDate: "", createdAt: new Date().toISOString(),
    };
    let next = { ...db, stockMovements: [mov, ...(db.stockMovements || [])], expenses: exp ? [exp, ...db.expenses] : db.expenses };
    next = addAudit(next, { userId: session.id, action: exp ? "Compra de stock" : "Compra de stock sin gasto", record: mov.id, oldValue: "-", newValue: `${mov.consecutive}: ${mov.quantity} × ${item.label} — ${fmtCOP(mov.quantity * mov.unitCost)}${prov ? ` (proveedor ${prov.name})` : ""}` });
    // Con técnico: la misma compra registra también la salida (entrega) por la cantidad indicada. Sale del stock que acaba de entrar, y queda ligada a la compra.
    const tech = form.technicianId ? db.technicians.find((t) => t.id === form.technicianId) : null;
    if (tech) {
      const ent = {
        id: uid("stk"), type: "Entrega", date: form.date, subcategoryId: item.subcategoryId, productId: item.productId,
        quantity: cantEntrega, technicianId: tech.id, unitCost: null, supplier: "",
        observation: `Entrega registrada con la compra ${mov.consecutive}${form.observation ? " · " + form.observation : ""}`, responsibleUserId: session.id, createdAt: new Date().toISOString(),
        status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: null, relatedMovementId: mov.id,
        consecutive: nextMovementConsecutive(next.stockMovements, "Entrega"),
      };
      next = { ...next, stockMovements: [mov, ent, ...(db.stockMovements || [])] }; // la compra primero: la entrega la referencia
      next = addAudit(next, { userId: session.id, action: "Entrega de insumo a técnico (con la compra)", record: ent.id, oldValue: "-", newValue: `${ent.consecutive}: ${ent.quantity} × ${item.label} → ${tech.name} (compra ${mov.consecutive})` });
    }
    persist(next);
    const efectoStock = cantEntrega === mov.quantity ? "; el stock no cambia" : "; al stock entra solo lo no entregado";
    setSaved(!exp
      ? `Compra ${mov.consecutive} registrada SIN gasto${tech ? `, con la entrega a ${tech.name}${efectoStock}` : ". El stock disponible ya se actualizó"}.`
      : prov ? `Compra ${mov.consecutive} registrada${tech ? ` y entregada a ${tech.name}` : ""}. El gasto queda a nombre de ${prov.name} (proveedor) con fecha de pago ${fmtDate(form.date)} y aparece en Pagos → Planilla de pago${tech ? efectoStock : ". El stock disponible ya se actualizó"}.`
      : tech ? `Compra ${mov.consecutive} y entrega a ${tech.name} registradas. El gasto queda a nombre de ${tech.name} (reembolso) y aparece en la Plantilla de pago${efectoStock}.` : "Compra registrada. El stock disponible ya se actualizó.");
    setForm({ ...blank, itemKey: form.itemKey });
  };

  const confirmAnnul = () => {
    if (!annulReason.trim()) return;
    const sub = db.subcategories.find((s) => s.id === annulTarget.subcategoryId);
    let next = {
      ...db,
      stockMovements: db.stockMovements.map((m) => m.id === annulTarget.id
        ? { ...m, status: "Anulado", annulReason, annulUserId: session.id, annulDate: todayISO() } : m),
    };
    next = addAudit(next, { userId: session.id, action: "Anulación de compra de stock", record: annulTarget.id, oldValue: "Activo", newValue: `Anulado: ${annulReason}` });
    const linkedExp = annulTarget.relatedExpenseId ? db.expenses.find((e) => e.id === annulTarget.relatedExpenseId && e.status === "Activo") : null;
    if (linkedExp) {
      next = { ...next, expenses: next.expenses.map((e) => e.id === linkedExp.id
        ? { ...e, status: "Anulado", annulReason: `Anulado automáticamente: compra de inventario anulada (${annulReason})`, annulUserId: session.id, annulDate: todayISO() } : e) };
      next = addAudit(next, { userId: session.id, action: "Anulación automática de gasto vinculado", record: linkedExp.id, oldValue: "Activo", newValue: `Anulado por anulación de compra ${annulTarget.id}` });
    }
    // Las entregas registradas con esta compra también se anulan, para que el stock no quede descuadrado.
    const entregasLigadas = (db.stockMovements || []).filter((x) => x.relatedMovementId === annulTarget.id && x.status === "Activo");
    if (entregasLigadas.length) {
      const ids = new Set(entregasLigadas.map((x) => x.id));
      next = { ...next, stockMovements: next.stockMovements.map((x) => (ids.has(x.id) ? { ...x, status: "Anulado", annulReason: `Anulada automáticamente: compra ${annulTarget.consecutive || ""} anulada (${annulReason})`.replace("  ", " "), annulUserId: session.id, annulDate: todayISO() } : x)) };
      entregasLigadas.forEach((x) => { next = addAudit(next, { userId: session.id, action: "Anulación automática de entrega ligada a la compra", record: x.id, oldValue: "Activo", newValue: `Anulada por anulación de compra ${annulTarget.id}` }); });
    }
    persist(next);
    setAnnulTarget(null); setAnnulReason("");
  };

  const confirmEdit = (data) => {
    const sub = db.subcategories.find((s) => s.id === data.subcategoryId);
    const techNuevo = data.technicianId || null; // técnico que recibe (reembolso): el gasto queda a su nombre
    const oldLabel = movementItemLabel(db, editTarget);
    const newLabel = movementItemLabel(db, { ...editTarget, subcategoryId: data.subcategoryId, productId: data.productId });
    const oldTotal = editTarget.quantity * editTarget.unitCost;
    const newTotal = data.quantity * data.unitCost;
    let next = {
      ...db,
      stockMovements: db.stockMovements.map((m) => m.id === editTarget.id ? {
        ...m, date: data.date, subcategoryId: data.subcategoryId, productId: data.productId || null,
        supplier: data.supplier, quantity: data.quantity, unitCost: data.unitCost, observation: data.observation,
      } : m),
    };
    const linkedExp = editTarget.relatedExpenseId ? db.expenses.find((e) => e.id === editTarget.relatedExpenseId) : null;
    if (linkedExp) {
      next = {
        ...next,
        expenses: next.expenses.map((e) => e.id === linkedExp.id ? {
          ...e, date: data.date, technicianId: data.supplierId ? null : techNuevo, supplierId: data.supplierId || null, categoryId: sub.categoryId, subcategoryId: data.subcategoryId, productId: data.productId || null,
          conceptManual: `Compra de stock${editTarget.consecutive ? " " + editTarget.consecutive : ""}${data.supplier ? " — " + data.supplier : ""}${!data.supplierId && techNuevo ? " (reembolso)" : ""}`,
          quantity: data.quantity, unitValue: data.unitCost, totalValue: newTotal, observation: data.observation,
        } : e),
      };
    }
    next = addAudit(next, {
      userId: session.id, action: "Edición de compra de stock", record: editTarget.id,
      oldValue: `${editTarget.consecutive || ""} ${editTarget.quantity} × ${oldLabel} — ${fmtCOP(oldTotal)}`.trim(),
      newValue: `${editTarget.consecutive || ""} ${data.quantity} × ${newLabel} — ${fmtCOP(newTotal)}`.trim(),
    });
    // Técnico que recibe: crear, cambiar o quitar la entrega ligada a esta compra.
    // Si cambió el insumo de la compra, sus envíos a departamentos cambian con ella.
    next = { ...next, stockMovements: next.stockMovements.map((x) => (x.relatedMovementId === editTarget.id && esDistribucion(x) && x.status === "Activo" ? { ...x, subcategoryId: data.subcategoryId, productId: data.productId || null } : x)) };
    const entActual = (db.stockMovements || []).find((x) => x.relatedMovementId === editTarget.id && x.status === "Activo" && x.technicianId);
    const techObj = techNuevo ? db.technicians.find((tt) => tt.id === techNuevo) : null;
    const nombreTec = (id) => (db.technicians.find((tt) => tt.id === id) || {}).name || "-";
    if (entActual && techNuevo) {
      next = { ...next, stockMovements: next.stockMovements.map((x) => (x.id === entActual.id ? { ...x, date: data.date, subcategoryId: data.subcategoryId, productId: data.productId || null, technicianId: techNuevo, quantity: data.entregaQty } : x)) };
      if (entActual.technicianId !== techNuevo || entActual.quantity !== data.entregaQty) next = addAudit(next, { userId: session.id, action: "Edición de entrega ligada a la compra", record: entActual.id, oldValue: nombreTec(entActual.technicianId) + " (" + entActual.quantity + ")", newValue: techObj.name + " (" + data.entregaQty + ")" });
    } else if (entActual && !techNuevo) {
      next = { ...next, stockMovements: next.stockMovements.map((x) => (x.id === entActual.id ? { ...x, status: "Anulado", annulReason: "Quitada al editar la compra " + (editTarget.consecutive || ""), annulUserId: session.id, annulDate: todayISO() } : x)) };
      next = addAudit(next, { userId: session.id, action: "Anulación de entrega ligada a la compra (se quitó el técnico)", record: entActual.id, oldValue: nombreTec(entActual.technicianId) + " (" + entActual.quantity + ")", newValue: "Anulada" });
    } else if (!entActual && techNuevo) {
      const ent = {
        id: uid("stk"), type: "Entrega", date: data.date, subcategoryId: data.subcategoryId, productId: data.productId || null, quantity: data.entregaQty, technicianId: techNuevo, unitCost: null, supplier: "",
        observation: "Entrega registrada con la compra " + (editTarget.consecutive || ""), responsibleUserId: session.id, createdAt: new Date().toISOString(),
        status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: null, relatedMovementId: editTarget.id, consecutive: nextMovementConsecutive(next.stockMovements, "Entrega"),
      };
      next = { ...next, stockMovements: [...next.stockMovements, ent] };
      next = addAudit(next, { userId: session.id, action: "Entrega de insumo a técnico (al editar la compra)", record: ent.id, oldValue: "-", newValue: ent.consecutive + ": " + ent.quantity + " × " + newLabel + " → " + techObj.name + " (compra " + (editTarget.consecutive || "") + ")" });
    }
    persist(next);
    setEditTarget(null);
  };

  const historial = (db.stockMovements || []).filter((m) => m.type === "Compra").sort((a, b) => b.date.localeCompare(a.date) || (b.consecutive || "").localeCompare(a.consecutive || ""));
  const entregadoDe = (m) => (db.stockMovements || []).filter((x) => x.relatedMovementId === m.id && x.status === "Activo"); // entregas y envíos ligados a la compra
  const quienRecibe = (x) => (x.technicianId ? L.techById[x.technicianId]?.name || "-" : x.department || "-");
  const exportCSV = () => downloadCSV("compras_stock.csv",
    ["Consecutivo", "Fecha", "Insumo", "Proveedor", "Cantidad", "Costo unitario", "Total", "En gastos", "Entregado a", "Responsable", "Estado"],
    historial.map((m) => [m.consecutive, fmtDate(m.date), movementItemLabel(db, m), m.supplier, m.quantity, m.unitCost, m.quantity * m.unitCost, m.relatedExpenseId ? "Sí" : "No", entregadoDe(m).map((x) => `${quienRecibe(x)} (${x.quantity})`).join(", "), L.userById[m.responsibleUserId]?.name, m.status])
  );

  const modalCrear = crearInsumo && <ProductoModal data={{}} categories={db.categories} subcategories={db.subcategories} fila={null} ventaListo={ventaListo} forzarInventario onSave={guardarNuevoInsumo} onClose={() => setCrearInsumo(false)} />;
  if (items.length === 0) {
    return (
      <div className="amg-card" style={{ padding: 16, color: "var(--text-faint)", fontSize: 13 }}>
        Ningún insumo lleva inventario todavía. {isAdmin ? "Créalo aquí mismo o márcalo con \"Controla inventario\" en Insumos / elementos → Catálogo de insumos." : "Pídele a un administrador que lo cree en Insumos / elementos → Catálogo de insumos."}
        {isAdmin && <div style={{ marginTop: 10 }}><button className="amg-btn primary" onClick={() => setCrearInsumo(true)}><Plus size={14} /> Crear insumo nuevo</button></div>}
        {modalCrear}
      </div>
    );
  }

  return (
    <div>
      {canWrite && (
        <div className="amg-card" style={{ padding: 20, marginBottom: 16, maxWidth: 620 }}>
          {saved && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)", marginBottom: 12 }}><Check size={15} /> {typeof saved === "string" ? saved : "Compra registrada. El stock disponible ya se actualizó."}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={form.date} onChange={(e) => { setFechaTocada(true); setForm({ ...form, date: e.target.value }); }} />
              {!form.sinGasto && ultimoEnvioHoy && form.date === fechaSugerida && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 3 }}>El pago de hoy ya se envió al banco ({textoEnvioBanco(ultimoEnvioHoy)}): la fecha propuesta es mañana para que el gasto de la compra entre en el siguiente pago. Puedes cambiarla.</div>}
              {!form.sinGasto && ultimoEnvioHoy && form.date === hoyCompra && <div style={{ fontSize: 11, color: "var(--red)", marginTop: 3 }}>El pago de hoy ya se envió al banco: un gasto con fecha de hoy queda sin pagar hasta que se vuelva a enviar.</div>}</div>
            <div><label className="amg-label">Insumo</label><SearchSelect options={itemOptions} value={form.itemKey} onChange={(v) => setForm({ ...form, itemKey: v })} placeholder="Buscar insumo..." />
              <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Aquí solo insumos. Las herramientas y activos se registran en Activos y herramientas → Registrar compra de herramienta.</div>
              {isAdmin && <button type="button" className="amg-btn ghost" style={{ padding: "2px 6px", fontSize: 12, marginTop: 4 }} title="Si el insumo todavía no existe en el catálogo, créalo aquí sin salir de la compra" onClick={() => { setSaved(false); setCrearInsumo(true); }}><Plus size={12} /> Crear insumo nuevo</button>}</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div><label className="amg-label">Proveedor (opcional)</label>
              <SearchSelect options={supplierOptions} value={form.supplierId} onChange={(v) => setForm({ ...form, supplierId: v })} placeholder={supplierOptions.length > 1 ? "Sin proveedor" : "No hay proveedores activos (módulo Proveedores)"} />
              <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>{prov && !form.sinGasto ? "El gasto queda a nombre del proveedor y sale en Pagos para pagarle." : "Los proveedores se crean en el módulo Proveedores."}</div></div>
            <div><label className="amg-label">Stock actual</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", fontWeight: 600 }}>{item ? stockOfItem(db, item.key) : "-"}</div></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div><label className="amg-label">Cantidad</label><input type="number" min="1" className="amg-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
            <div><label className="amg-label">Costo unitario (COP)</label><input type="number" min="0" className="amg-input" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} /></div>
            <div><label className="amg-label">Total</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--accent)", fontWeight: 600 }}>{fmtCOP(totalCosto)}</div></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div>
              <label className="amg-label">Técnico que recibe (opcional)</label>
              <SearchSelect options={techOptions} value={form.technicianId} onChange={(v) => setForm({ ...form, technicianId: v })} placeholder="Sin técnico (solo compra)" />
            </div>
            {form.technicianId && (
              <div>
                <label className="amg-label">Cantidad a entregar</label>
                <input type="number" min="1" className="amg-input" style={{ borderColor: entregaValida ? undefined : "var(--red)" }} value={form.entregaQty === "" ? form.quantity : form.entregaQty} onChange={(e) => setForm({ ...form, entregaQty: e.target.value })} />
                {!entregaValida && <div style={{ color: "var(--red)", fontSize: 11 }}>Debe ser entre 1 y la cantidad comprada.</div>}
              </div>
            )}
          </div>
          {form.technicianId && prov && !form.sinGasto && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: -6, marginBottom: 14 }}>La compra se le paga al <b>proveedor</b> ({prov.name}). El técnico solo recibe la <b>entrega</b> (no hay reembolso).</div>}
          {form.technicianId && !prov && !form.sinGasto && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: -6, marginBottom: 14 }}>El técnico compró esto y hay que reponerle el dinero: el <b>gasto</b> queda a su nombre y aparece en la <b>Plantilla de pago</b> (reembolso). Además se registra la <b>entrega</b> al técnico, que descuenta lo que entró con la compra: el stock queda igual.</div>}
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginBottom: 14, cursor: "pointer" }}>
            <input type="checkbox" style={{ marginTop: 3 }} checked={form.sinGasto} onChange={(e) => { setSaved(false); setForm({ ...form, sinGasto: e.target.checked }); }} />
            <span><b>No registrar como gasto</b> (solo entra al inventario)
              {form.sinGasto && <span style={{ display: "block", fontSize: 11.5, color: "var(--text-dim)" }}>No aparecerá en Historial de gastos ni en Pagos{prov ? " (no se le paga al proveedor desde aquí)" : ""}.{form.technicianId ? " Al técnico solo se le registra la entrega: no hay reembolso." : ""}</span>}
            </span>
          </label>
          <div style={{ marginBottom: 14 }}><label className="amg-label">Observación</label><textarea className="amg-textarea" rows={2} value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} /></div>
          <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <button className="amg-btn primary" disabled={!canSave} onClick={save}><PackagePlus size={14} /> {form.technicianId ? "Registrar compra y entrega" : "Registrar compra"}</button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>Historial de compras</div>
        <button className="amg-btn" onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Consecutivo</th><th>Fecha</th><th>Insumo</th><th>Proveedor</th><th>Cantidad</th><th>Costo unitario</th><th>Total</th><th>Entregado a</th><th>Responsable</th><th>Estado</th>{isAdmin && <th></th>}</tr></thead>
          <tbody>
            {historial.map((m) => (
              <tr key={m.id} style={m.status === "Anulado" ? { opacity: 0.6 } : undefined}>
                <td className="amg-mono">{m.consecutive || "-"}</td><td className="amg-mono">{fmtDate(m.date)}</td><td>{movementItemLabel(db, m)}</td><td>{m.supplier || "-"}</td>
                <td className="amg-mono">{m.quantity}</td><td className="amg-mono">{fmtCOP(m.unitCost)}</td>
                <td className="amg-mono" style={{ fontWeight: 600 }}>{fmtCOP(m.quantity * m.unitCost)}{!m.relatedExpenseId && <div><Badge text="Sin gasto" color="gray" /></div>}</td>
                <td style={{ fontSize: 12 }}>{entregadoDe(m).map((x) => <div key={x.id}>{quienRecibe(x)} <span className="amg-mono">({x.quantity})</span> <span style={{ color: "var(--text-faint)" }}>{x.consecutive}</span></div>)}</td>
                <td>{L.userById[m.responsibleUserId]?.name}</td>
                <td><Badge text={m.status} color={statusColor(m.status)} />{m.status === "Anulado" && <div style={{ fontSize: 10, color: "var(--text-faint)" }}>{m.annulReason}</div>}</td>
                {isAdmin && (
                  <td style={{ display: "flex", gap: 4 }}>
                    {m.status === "Activo" && <>
                      <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setEditTarget(m)}><Pencil size={13} /></button>
                      <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setAnnulTarget(m)}><Ban size={13} color="var(--red)" /></button>
                      <button className="amg-btn amg-distribuir" style={{ padding: "2px 8px", fontSize: 11 }} title="Distribuir esta compra por departamentos" onClick={() => setDistribuir(m.id)}>Distribuir</button>
                    </>}
                  </td>
                )}
              </tr>
            ))}
            {historial.length === 0 && <tr><td colSpan={11} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin compras registradas.</td></tr>}
          </tbody>
        </table>
      </div>

      {annulTarget && (
        <ConfirmModal title="Anular compra" confirmLabel="Anular" danger onConfirm={confirmAnnul} onClose={() => { setAnnulTarget(null); setAnnulReason(""); }}
          message={annulTarget.relatedExpenseId ? "El movimiento se conserva pero deja de contar en el stock disponible. El gasto vinculado a esta compra también se anulará automáticamente" + ((db.stockMovements || []).some((x) => x.relatedMovementId === annulTarget.id && x.status === "Activo") ? ", y también la entrega al técnico que se registró con ella" : "") + ". Esta acción queda registrada en auditoría." : "El movimiento se conserva pero deja de contar en el stock disponible. Esta acción queda registrada en auditoría."}>
          <label className="amg-label">Motivo de anulación (obligatorio)</label>
          <textarea className="amg-textarea" rows={2} value={annulReason} onChange={(e) => setAnnulReason(e.target.value)} autoFocus />
        </ConfirmModal>
      )}

      {distribuir && <DistribuirCompraModal db={db} compraId={distribuir} persist={persist} addAudit={addAudit} session={session} onClose={() => setDistribuir(null)} />}

      {editTarget && (
        <EditarCompraModal db={db} target={editTarget} onSave={confirmEdit} onClose={() => setEditTarget(null)} />
      )}
      {modalCrear}
    </div>
  );
}

// Proveedores activos del módulo Proveedores para elegir en una compra de stock ("" = sin proveedor); incluye el ya elegido aunque esté inactivo.
const proveedoresOpciones = (db, actualId) => [{ value: "", label: "Sin proveedor" }, ...(db.suppliers || []).filter((s) => s.status === "Activo" || s.id === actualId).map((s) => ({ value: s.id, label: s.name, sublabel: s.idNumber || "Proveedor" }))];

function EditarCompraModal({ db, target, onSave, onClose }) {
  // Se incluyen también los insumos inactivos para que la compra original siempre aparezca en la lista.
  const items = inventoryItems(db, true);
  const itemOptions = items.map((i) => ({ value: i.key, label: i.label, sublabel: i.sublabel }));
  // Entrega registrada junto con la compra (técnico que recibe): si existe, se muestra su técnico y cantidad.
  const entLigada = (db.stockMovements || []).find((x) => x.relatedMovementId === target.id && x.status === "Activo" && x.technicianId);
  const enviado = distribucionesDe(db, target.id).reduce((s, x) => s + x.quantity, 0); // ya repartido por departamentos
  const gastoLigado = target.relatedExpenseId ? db.expenses.find((x) => x.id === target.relatedExpenseId) : null;
  // Proveedor de la compra: el del gasto ligado o, en compras anteriores donde solo se escribió el nombre, el proveedor registrado con ese mismo nombre.
  const nombreProv = (s) => String(s || "").trim().toLowerCase();
  const provInicial = (gastoLigado && gastoLigado.supplierId) || ((db.suppliers || []).find((s) => target.supplier && nombreProv(s.name) === nombreProv(target.supplier)) || {}).id || "";
  const [form, setForm] = useState({
    date: target.date, itemKey: movementItemKeyFn(db)(target),
    supplierId: provInicial, quantity: target.quantity, unitCost: target.unitCost, observation: target.observation || "",
    technicianId: entLigada ? entLigada.technicianId : (gastoLigado && gastoLigado.technicianId) || "", entregaQty: entLigada ? String(entLigada.quantity) : "",
  });
  const item = items.find((i) => i.key === form.itemKey);
  const techOptions = [{ value: "", label: "Sin técnico (solo compra)" }, ...db.technicians.filter((t) => t.status === "Activo" || t.id === form.technicianId).map((t) => ({ value: t.id, label: t.name, sublabel: t.code }))];
  const cantEntrega = form.technicianId ? (form.entregaQty === "" ? parseFloat(form.quantity) || 0 : parseFloat(form.entregaQty) || 0) : 0;
  const entregaValida = !form.technicianId || (cantEntrega > 0 && cantEntrega <= (parseFloat(form.quantity) || 0));
  const cubreEnvios = !enviado || (parseFloat(form.quantity) || 0) >= enviado + cantEntrega;
  const canSave = item && parseFloat(form.quantity) > 0 && form.unitCost !== "" && parseFloat(form.unitCost) >= 0 && entregaValida && cubreEnvios;
  const totalCosto = (parseFloat(form.quantity) || 0) * (parseFloat(form.unitCost) || 0);
  const prov = form.supplierId ? (db.suppliers || []).find((s) => s.id === form.supplierId) : null;
  const conservaTexto = form.supplierId === provInicial; // no se tocó el proveedor: se conserva lo anotado (también el nombre escrito a mano de un proveedor no registrado)

  const submit = () => onSave({
    date: form.date, subcategoryId: item.subcategoryId, productId: item.productId,
    supplierId: form.supplierId || null, supplier: conservaTexto ? (prov ? prov.name : target.supplier || "") : prov ? prov.name : "",
    quantity: parseFloat(form.quantity), unitCost: parseFloat(form.unitCost), observation: form.observation,
    technicianId: form.technicianId || null, entregaQty: cantEntrega,
  });

  return (
    <Modal title={`Editar compra${target.consecutive ? " " + target.consecutive : ""}`} onClose={onClose} width={620}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!canSave} onClick={submit}>Guardar cambios</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
        <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
        <div><label className="amg-label">Insumo</label><SearchSelect options={itemOptions} value={form.itemKey} onChange={(v) => setForm({ ...form, itemKey: v })} placeholder="Buscar insumo..." /></div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <label className="amg-label">Proveedor (opcional)</label>
        <SearchSelect options={proveedoresOpciones(db, provInicial)} value={form.supplierId} onChange={(v) => setForm({ ...form, supplierId: v })} placeholder="Sin proveedor" />
        {!form.supplierId && target.supplier && conservaTexto && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Proveedor anotado en la compra: <b>{target.supplier}</b> (no está en el módulo Proveedores). Elige uno de la lista para que el gasto quede a su nombre y salga en Pagos.</div>}
        {prov && target.relatedExpenseId && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>El gasto de la compra queda a nombre del proveedor y sale en Pagos para pagarle.{gastoLigado && gastoLigado.bankSentAt ? <b style={{ color: "var(--red)" }}> Este gasto ya se marcó como enviado al banco: cambiar el proveedor o el valor no corrige un pago ya hecho.</b> : ""}</div>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 14 }}>
        <div><label className="amg-label">Cantidad</label><input type="number" min="1" className="amg-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
        <div><label className="amg-label">Costo unitario (COP)</label><input type="number" min="0" className="amg-input" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} /></div>
        <div><label className="amg-label">Total</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--accent)", fontWeight: 600 }}>{fmtCOP(totalCosto)}</div></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
        <div>
          <label className="amg-label">Técnico que recibe (opcional)</label>
          <SearchSelect options={techOptions} value={form.technicianId} onChange={(v) => setForm({ ...form, technicianId: v })} placeholder="Sin técnico (solo compra)" />
        </div>
        {form.technicianId && (
          <div>
            <label className="amg-label">Cantidad a entregar</label>
            <input type="number" min="1" className="amg-input" style={{ borderColor: entregaValida ? undefined : "var(--red)" }} value={form.entregaQty === "" ? form.quantity : form.entregaQty} onChange={(e) => setForm({ ...form, entregaQty: e.target.value })} />
            {!entregaValida && <div style={{ color: "var(--red)", fontSize: 11 }}>Debe ser entre 1 y la cantidad comprada.</div>}
          </div>
        )}
      </div>
      {!cubreEnvios && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> De esta compra ya se enviaron {enviado} a departamentos: la cantidad no puede ser menor que {enviado + cantEntrega}. Anula primero algún envío (botón Distribuir).</div>}
      {!target.relatedExpenseId && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: -6, marginBottom: 14 }}>Esta compra <b>no tiene gasto</b>: al editarla no se crea ninguno.{form.technicianId ? " Al técnico solo se le registra la entrega." : ""}</div>}
      {target.relatedExpenseId && !prov && (form.technicianId || (gastoLigado && gastoLigado.technicianId)) && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: -6, marginBottom: 14 }}>Con técnico,el gasto de la compra queda a su nombre (reembolso, aparece en la Plantilla de pago) y se registra la entrega. {gastoLigado && gastoLigado.bankSentAt ? <b style={{ color: "var(--red)" }}>Este gasto ya se marcó como enviado al banco: cambiar el técnico o el valor no corrige un pago ya hecho.</b> : ""}</div>}
      <div><label className="amg-label">Observación</label><textarea className="amg-textarea" rows={2} value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} /></div>
    </Modal>
  );
}

// Reparte una compra de insumos entre departamentos. Cada envío sale del inventario y queda ligado a la compra; se puede hacer por tandas.
function DistribuirCompraModal({ db, compraId, persist, addAudit, session, onClose }) {
  const L = useLookups(db);
  const compra = (db.stockMovements || []).find((x) => x.id === compraId);
  const [cant, setCant] = useState({});
  const [date, setDate] = useState(todayISO());
  const [observation, setObservation] = useState("");
  const [hecho, setHecho] = useState("");
  const [quitar, setQuitar] = useState(null); // envío que se va a anular
  const [motivo, setMotivo] = useState("");
  if (!compra) return null;

  const label = movementItemLabel(db, compra);
  const envios = distribucionesDe(db, compra.id).sort((a, b) => a.date.localeCompare(b.date) || (a.consecutive || "").localeCompare(b.consecutive || ""));
  const enviado = envios.reduce((s, x) => s + x.quantity, 0);
  const aTecnicos = (db.stockMovements || []).filter((x) => x.relatedMovementId === compra.id && x.status === "Activo" && x.technicianId).reduce((s, x) => s + x.quantity, 0);
  const pendiente = compra.quantity - enviado - aTecnicos;
  const enBodega = stockOfItem(db, movementItemKeyFn(db)(compra));
  const maximo = Math.max(0, Math.min(pendiente, enBodega));
  const deptos = Array.from(new Set([...departamentosConTecnicos(db), ...envios.map((x) => x.department)])).sort((a, b) => a.localeCompare(b, "es"));
  const nuevos = deptos.map((depto) => ({ depto, cantidad: parseFloat(cant[depto]) || 0 })).filter((x) => x.cantidad !== 0);
  const total = nuevos.reduce((s, x) => s + x.cantidad, 0);
  const valida = nuevos.length > 0 && nuevos.every((x) => x.cantidad > 0) && total <= maximo;
  const costo = compra.unitCost || 0;

  const guardar = () => {
    if (!valida) return;
    const creados = [];
    nuevos.forEach((x) => {
      creados.push({
        id: uid("stk"), type: "Entrega", date, subcategoryId: compra.subcategoryId, productId: compra.productId || null, quantity: x.cantidad, technicianId: null, department: x.depto,
        unitCost: null, supplier: "", observation: observation.trim() || `Envío de la compra ${compra.consecutive || ""}`.trim(), responsibleUserId: session.id, createdAt: new Date().toISOString(),
        status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: null, relatedMovementId: compra.id,
        consecutive: nextMovementConsecutive([...(db.stockMovements || []), ...creados], "Entrega"),
      });
    });
    let next = { ...db, stockMovements: [...(db.stockMovements || []), ...creados] };
    creados.forEach((m) => { next = addAudit(next, { userId: session.id, action: "Envío de insumo a departamento", record: m.id, oldValue: "-", newValue: `${m.consecutive}: ${m.quantity} × ${label} → ${m.department} (compra ${compra.consecutive || ""})` }); });
    persist(next);
    setCant({}); setObservation("");
    setHecho(`Enviado: ${creados.map((m) => `${m.department} (${m.quantity})`).join(", ")}.`);
  };

  const anular = () => {
    if (!motivo.trim()) return;
    let next = { ...db, stockMovements: db.stockMovements.map((m) => (m.id === quitar ? { ...m, status: "Anulado", annulReason: motivo.trim(), annulUserId: session.id, annulDate: todayISO() } : m)) };
    next = addAudit(next, { userId: session.id, action: "Anulación de envío a departamento", record: quitar, oldValue: "Activo", newValue: `Anulado: ${motivo.trim()}` });
    persist(next);
    setQuitar(null); setMotivo(""); setHecho("Envío anulado: esa cantidad vuelve al inventario.");
  };

  return (
    <Modal title={`Distribuir compra ${compra.consecutive || ""} · ${label}`} onClose={onClose} width={720}
      footer={<><button className="amg-btn" onClick={onClose}>Cerrar</button><button className="amg-btn primary amg-distribuir-guardar" disabled={!valida} onClick={guardar}>Guardar distribución</button></>}>
      <div className="amg-distribuir-resumen" style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 12.5, marginBottom: 12 }}>
        <span>Comprado: <b className="amg-mono">{compra.quantity}</b> · <span className="amg-mono">{fmtCOP(compra.quantity * costo)}</span></span>
        <span>Ya enviado: <b className="amg-mono">{enviado}</b></span>
        {aTecnicos > 0 && <span>Entregado a técnico: <b className="amg-mono">{aTecnicos}</b></span>}
        <span>Por distribuir: <b className="amg-mono" style={{ color: "var(--accent)" }}>{pendiente}</b></span>
      </div>
      {enBodega < pendiente && <div className="amg-alert" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> En inventario quedan {enBodega} de este insumo (ya hay otras entregas registradas): no se puede enviar más que eso.</div>}
      {hecho && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)", marginBottom: 10 }}><Check size={15} /> {hecho}</div>}

      <table className="amg-table amg-distribuir-tabla">
        <thead><tr><th>Departamento</th><th>Ya enviado</th><th>Enviar ahora</th><th>Valor total</th></tr></thead>
        <tbody>
          {deptos.map((depto) => {
            const ya = envios.filter((x) => x.department === depto).reduce((s, x) => s + x.quantity, 0);
            const ahora = parseFloat(cant[depto]) || 0;
            return (
              <tr key={depto}>
                <td>{depto}</td>
                <td className="amg-mono">{ya || "-"}</td>
                <td><input type="number" min="0" className="amg-input" data-depto={depto} style={{ width: 110 }} value={cant[depto] || ""} onChange={(e) => { setHecho(""); setCant({ ...cant, [depto]: e.target.value }); }} /></td>
                <td className="amg-mono">{ya + ahora ? fmtCOP((ya + ahora) * costo) : "-"}</td>
              </tr>
            );
          })}
          {deptos.length === 0 && <tr><td colSpan={4} style={{ color: "var(--text-faint)" }}>No hay departamentos en las fichas de Personal.</td></tr>}
        </tbody>
      </table>
      {total > maximo && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> Estás enviando {total} y solo se pueden enviar {maximo}.</div>}

      <div style={{ display: "grid", gridTemplateColumns: "170px 1fr", gap: 12, marginTop: 12 }}>
        <div><label className="amg-label">Fecha del envío</label><input type="date" className="amg-input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label className="amg-label">Observación (opcional)</label><input className="amg-input amg-distribuir-obs" value={observation} onChange={(e) => setObservation(e.target.value)} placeholder="Ej. guía de transporte, quién recibe" /></div>
      </div>

      {envios.length > 0 && (
        <div className="amg-distribuir-envios" style={{ marginTop: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Envíos registrados</div>
          {envios.map((x) => (
            <div key={x.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, padding: "4px 0", borderBottom: "1px solid var(--border)" }}>
              <span className="amg-mono">{x.consecutive}</span><span className="amg-mono">{fmtDate(x.date)}</span><span>{x.department}</span><b className="amg-mono">{x.quantity}</b>
              <span style={{ color: "var(--text-faint)" }}>{L.userById[x.responsibleUserId]?.name}{x.observation ? " · " + x.observation : ""}</span>
              <span style={{ marginLeft: "auto" }}>
                {quitar === x.id
                  ? <span style={{ display: "inline-flex", gap: 6 }}><input className="amg-input amg-distribuir-motivo" style={{ width: 200 }} placeholder="Motivo (obligatorio)" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
                      <button className="amg-btn" disabled={!motivo.trim()} onClick={anular}>Anular</button><button className="amg-btn ghost" onClick={() => setQuitar(null)}>No</button></span>
                  : <button className="amg-btn ghost amg-distribuir-anular" style={{ padding: 4 }} title="Anular este envío" onClick={() => { setMotivo(""); setQuitar(x.id); }}><Ban size={13} color="var(--red)" /></button>}
              </span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function MovimientosEntregas({ db, persist, addAudit, session, canWrite }) {
  const L = useLookups(db);
  const isAdmin = session.role === "admin";
  const items = inventoryItems(db);
  const itemOptions = items.map((i) => ({ value: i.key, label: i.label, sublabel: i.sublabel }));
  const blank = { date: todayISO(), itemKey: items[0]?.key || "", technicianId: "", quantity: 1, observation: "" };
  const [form, setForm] = useState(blank);
  const [saved, setSaved] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [annulTarget, setAnnulTarget] = useState(null);
  const [annulReason, setAnnulReason] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const techOptions = db.technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code }));
  const item = items.find((i) => i.key === form.itemKey);
  const disponible = item ? stockOfItem(db, item.key) : 0;
  const cantidad = parseFloat(form.quantity) || 0;
  const excedeStock = cantidad > disponible;
  const canSave = item && form.technicianId && cantidad > 0 && !excedeStock;

  const save = () => {
    const tech = db.technicians.find((t) => t.id === form.technicianId);
    const mov = {
      id: uid("stk"), type: "Entrega", date: form.date, subcategoryId: item.subcategoryId, productId: item.productId,
      quantity: cantidad, technicianId: form.technicianId, unitCost: null, supplier: "",
      observation: form.observation, responsibleUserId: session.id, createdAt: new Date().toISOString(),
      status: "Activo", annulReason: "", annulUserId: "", annulDate: "", relatedExpenseId: null,
      consecutive: nextMovementConsecutive(db.stockMovements, "Entrega"),
    };
    let next = { ...db, stockMovements: [mov, ...(db.stockMovements || [])] };
    next = addAudit(next, { userId: session.id, action: "Entrega de insumo a técnico", record: mov.id, oldValue: "-", newValue: `${mov.consecutive}: ${mov.quantity} × ${item.label} → ${tech.name}` });
    persist(next);
    setSaved(true);
    setForm({ ...blank, itemKey: form.itemKey });
  };

  const confirmAnnul = () => {
    if (!annulReason.trim()) return;
    let next = {
      ...db,
      stockMovements: db.stockMovements.map((m) => m.id === annulTarget.id
        ? { ...m, status: "Anulado", annulReason, annulUserId: session.id, annulDate: todayISO() } : m),
    };
    next = addAudit(next, { userId: session.id, action: "Anulación de entrega de insumo", record: annulTarget.id, oldValue: "Activo", newValue: `Anulado: ${annulReason}` });
    persist(next);
    setAnnulTarget(null); setAnnulReason("");
  };

  const confirmEdit = (data) => {
    const tech = db.technicians.find((t) => t.id === data.technicianId);
    const oldLabel = movementItemLabel(db, editTarget);
    const newLabel = movementItemLabel(db, { ...editTarget, subcategoryId: data.subcategoryId, productId: data.productId });
    const oldTech = db.technicians.find((t) => t.id === editTarget.technicianId);
    let next = {
      ...db,
      stockMovements: db.stockMovements.map((m) => m.id === editTarget.id ? {
        ...m, date: data.date, subcategoryId: data.subcategoryId, productId: data.productId || null,
        technicianId: data.technicianId, quantity: data.quantity, observation: data.observation,
      } : m),
    };
    next = addAudit(next, {
      userId: session.id, action: "Edición de entrega de insumo", record: editTarget.id,
      oldValue: `${editTarget.consecutive || ""} ${editTarget.quantity} × ${oldLabel} → ${oldTech?.name}`.trim(),
      newValue: `${editTarget.consecutive || ""} ${data.quantity} × ${newLabel} → ${tech?.name}`.trim(),
    });
    persist(next);
    setEditTarget(null);
  };

  const historial = (db.stockMovements || []).filter((m) => m.type === "Entrega").sort((a, b) => b.date.localeCompare(a.date) || (b.consecutive || "").localeCompare(a.consecutive || ""));
  const exportCSV = () => downloadCSV("entregas_stock.csv",
    ["Consecutivo", "Fecha", "Insumo", "Técnico", "Cantidad", "Responsable", "Observación", "Estado"],
    historial.map((m) => [m.consecutive, fmtDate(m.date), movementItemLabel(db, m), m.technicianId ? L.techById[m.technicianId]?.name : "Departamento: " + (m.department || "-"), m.quantity, L.userById[m.responsibleUserId]?.name, m.observation, m.status])
  );

  if (items.length === 0) {
    return <div className="amg-card" style={{ padding: 16, color: "var(--text-faint)", fontSize: 13 }}>Ningún insumo lleva inventario todavía. Márcalo con "Controla inventario" en Insumos / elementos → Catálogo de insumos (o en una subcategoría, desde Categorías y subcategorías).</div>;
  }

  return (
    <div>
      {canWrite && (
        <div className="amg-card" style={{ padding: 20, marginBottom: 16, maxWidth: 620 }}>
          {saved && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)", marginBottom: 12 }}><Check size={15} /> Entrega registrada. No se generó un nuevo gasto — el costo ya quedó cubierto en la compra.</div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div><label className="amg-label">Insumo</label><SearchSelect options={itemOptions} value={form.itemKey} onChange={(v) => setForm({ ...form, itemKey: v })} placeholder="Buscar insumo..." /></div>
          </div>
          <div style={{ marginBottom: 14 }}>
            <label className="amg-label">Técnico</label><SearchSelect options={techOptions} value={form.technicianId} onChange={(v) => setForm({ ...form, technicianId: v })} placeholder="Buscar técnico activo..." />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 6 }}>
            <div><label className="amg-label">Cantidad a entregar</label><input type="number" min="1" className="amg-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
            <div><label className="amg-label">Stock disponible</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: excedeStock ? "var(--red)" : "var(--text)", fontWeight: 600 }}>{disponible}</div></div>
          </div>
          {excedeStock && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> La cantidad supera el stock disponible ({disponible}). Registra primero una compra.</div>}
          <div style={{ marginBottom: 14 }}><label className="amg-label">Observación</label><textarea className="amg-textarea" rows={2} value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} /></div>
          <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <button className="amg-btn primary" disabled={!canSave} onClick={save}><PackageMinus size={14} /> Registrar entrega</button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>Historial de entregas</div>
        <div style={{ display: "flex", gap: 8 }}>
          {canWrite && <button className="amg-btn" onClick={() => downloadImportEntregasTemplate(db)}><FileDown size={14} /> Plantilla</button>}
          {canWrite && <button className="amg-btn primary" onClick={() => setImportOpen(true)}><Upload size={14} /> Importar entregas</button>}
          <button className="amg-btn" onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
        </div>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Consecutivo</th><th>Fecha</th><th>Insumo</th><th>Técnico</th><th>Cantidad</th><th>Responsable</th><th>Observación</th><th>Estado</th>{isAdmin && <th></th>}</tr></thead>
          <tbody>
            {historial.map((m) => (
              <tr key={m.id} style={m.status === "Anulado" ? { opacity: 0.6 } : undefined}>
                <td className="amg-mono">{m.consecutive || "-"}</td><td className="amg-mono">{fmtDate(m.date)}</td><td>{movementItemLabel(db, m)}</td><td>{m.technicianId ? L.techById[m.technicianId]?.name : <span>{m.department} <Badge text="Departamento" color="blue" /></span>}</td>
                <td className="amg-mono">{m.quantity}</td><td>{L.userById[m.responsibleUserId]?.name}</td><td>{m.observation}</td>
                <td><Badge text={m.status} color={statusColor(m.status)} />{m.status === "Anulado" && <div style={{ fontSize: 10, color: "var(--text-faint)" }}>{m.annulReason}</div>}</td>
                {isAdmin && (
                  <td style={{ display: "flex", gap: 4 }}>
                    {m.status === "Activo" && <>
                      {!esDistribucion(m) && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setEditTarget(m)}><Pencil size={13} /></button>}
                      <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setAnnulTarget(m)}><Ban size={13} color="var(--red)" /></button>
                    </>}
                  </td>
                )}
              </tr>
            ))}
            {historial.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin entregas registradas.</td></tr>}
          </tbody>
        </table>
      </div>

      {annulTarget && (
        <ConfirmModal title="Anular entrega" confirmLabel="Anular" danger onConfirm={confirmAnnul} onClose={() => { setAnnulTarget(null); setAnnulReason(""); }}
          message="El movimiento se conserva pero deja de contar como entregado, devolviendo esa cantidad al stock disponible. Esta acción queda registrada en auditoría.">
          <label className="amg-label">Motivo de anulación (obligatorio)</label>
          <textarea className="amg-textarea" rows={2} value={annulReason} onChange={(e) => setAnnulReason(e.target.value)} autoFocus />
        </ConfirmModal>
      )}

      {editTarget && (
        <EditarEntregaModal db={db} target={editTarget} onSave={confirmEdit} onClose={() => setEditTarget(null)} />
      )}

      {importOpen && (
        <ImportEntregasModal db={db} persist={persist} addAudit={addAudit} session={session} onClose={() => setImportOpen(false)} />
      )}
    </div>
  );
}

function EditarEntregaModal({ db, target, onSave, onClose }) {
  // Se incluyen también los insumos inactivos para que la entrega original siempre aparezca en la lista.
  const items = inventoryItems(db, true);
  const itemOptions = items.map((i) => ({ value: i.key, label: i.label, sublabel: i.sublabel }));
  const [form, setForm] = useState({
    date: target.date, itemKey: movementItemKeyFn(db)(target),
    technicianId: target.technicianId || "", quantity: target.quantity, observation: target.observation || "",
  });
  const techOptions = db.technicians.filter((t) => t.status === "Activo" || t.id === target.technicianId).map((t) => ({ value: t.id, label: t.name, sublabel: t.code }));
  const item = items.find((i) => i.key === form.itemKey);
  const disponible = item ? stockOfItem(db, item.key, target.id) : 0;
  const cantidad = parseFloat(form.quantity) || 0;
  const excedeStock = cantidad > disponible;
  const canSave = item && form.technicianId && cantidad > 0 && !excedeStock;

  const submit = () => onSave({
    date: form.date, subcategoryId: item.subcategoryId, productId: item.productId,
    technicianId: form.technicianId, quantity: cantidad, observation: form.observation,
  });

  return (
    <Modal title={`Editar entrega${target.consecutive ? " " + target.consecutive : ""}`} onClose={onClose} width={620}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!canSave} onClick={submit}>Guardar cambios</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
        <div><label className="amg-label">Fecha</label><input type="date" className="amg-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
        <div><label className="amg-label">Insumo</label><SearchSelect options={itemOptions} value={form.itemKey} onChange={(v) => setForm({ ...form, itemKey: v })} placeholder="Buscar insumo..." /></div>
      </div>
      <div style={{ marginBottom: 14 }}>
        <label className="amg-label">Técnico</label><SearchSelect options={techOptions} value={form.technicianId} onChange={(v) => setForm({ ...form, technicianId: v })} placeholder="Buscar técnico..." />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 6 }}>
        <div><label className="amg-label">Cantidad entregada</label><input type="number" min="1" className="amg-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
        <div><label className="amg-label">Stock disponible (sin contar esta entrega)</label><div className="amg-input amg-mono" style={{ background: "var(--panel)", color: excedeStock ? "var(--red)" : "var(--text)", fontWeight: 600 }}>{disponible}</div></div>
      </div>
      {excedeStock && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> La cantidad supera el stock disponible ({disponible}).</div>}
      <div><label className="amg-label">Observación</label><textarea className="amg-textarea" rows={2} value={form.observation} onChange={(e) => setForm({ ...form, observation: e.target.value })} /></div>
    </Modal>
  );
}

/* ============================================================================
   CATEGORÍAS Y SUBCATEGORÍAS
============================================================================ */

function Categorias({ db, persist, session }) {
  const [expanded, setExpanded] = useState({});
  const [catModal, setCatModal] = useState(null);
  const [subModal, setSubModal] = useState(null);
  const canEdit = session.role === "admin";

  const usedCat = (id) => db.expenses.some((e) => e.categoryId === id);
  const usedSub = (id) => db.expenses.some((e) => e.subcategoryId === id);

  const saveCat = (data) => {
    let next;
    if (data.id) next = { ...db, categories: db.categories.map((c) => c.id === data.id ? data : c) };
    else next = { ...db, categories: [...db.categories, { ...data, id: uid("c") }] };
    persist(next); setCatModal(null);
  };
  const saveSub = (data) => {
    let next;
    if (data.id) next = { ...db, subcategories: db.subcategories.map((s) => s.id === data.id ? data : s) };
    else next = { ...db, subcategories: [...db.subcategories, { ...data, id: uid("s") }] };
    persist(next); setSubModal(null);
  };
  const toggleCat = (c) => persist({ ...db, categories: db.categories.map((x) => x.id === c.id ? { ...x, active: !x.active } : x) });
  const toggleSub = (s) => persist({ ...db, subcategories: db.subcategories.map((x) => x.id === s.id ? { ...x, active: !x.active } : x) });

  return (
    <div>
      {canEdit && <button className="amg-btn primary" style={{ marginBottom: 14 }} onClick={() => setCatModal({})}><Plus size={14} /> Nueva categoría</button>}
      <div className="amg-card">
        {db.categories.map((c) => {
          const subs = db.subcategories.filter((s) => s.categoryId === c.id);
          const open = !!expanded[c.id];
          return (
            <div key={c.id} style={{ borderBottom: "1px solid var(--border)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", cursor: "pointer" }} onClick={() => setExpanded({ ...expanded, [c.id]: !open })}>
                {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <FolderTree size={15} color="var(--accent)" />
                <span style={{ fontWeight: 600, flex: 1 }}>{c.name}</span>
                <span style={{ fontSize: 11, color: "var(--text-faint)" }}>{subs.length} subcategorías</span>
                <Badge text={c.active ? "Activa" : "Inactiva"} color={c.active ? "green" : "gray"} />
                {canEdit && <>
                  <button className="amg-btn ghost" style={{ padding: 4 }} onClick={(e) => { e.stopPropagation(); setCatModal(c); }}><Pencil size={13} /></button>
                  <button className="amg-btn ghost" style={{ padding: 4 }} onClick={(e) => { e.stopPropagation(); toggleCat(c); }} title={usedCat(c.id) ? "Tiene movimientos: solo se puede inactivar" : ""}>
                    {c.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}
                  </button>
                  <button className="amg-btn ghost" style={{ padding: 4 }} onClick={(e) => { e.stopPropagation(); setSubModal({ categoryId: c.id }); }}><Plus size={13} /></button>
                </>}
              </div>
              {open && (
                <div style={{ padding: "0 14px 12px 40px" }}>
                  <table className="amg-table"><thead><tr><th>Subcategoría</th><th>Tipo</th><th>Estado</th><th></th></tr></thead>
                    <tbody>
                      {subs.map((s) => (
                        <tr key={s.id}>
                          <td>{s.name}</td>
                          <td><Badge text={nombreTipoSub(s.tipo)} color={s.tipo === "activo" ? "blue" : s.tipo === "gasto" ? "amber" : "gray"} /> {s.trackStock && <Badge text="Inventario" color="green" />}</td>
                          <td><Badge text={s.active ? "Activa" : "Inactiva"} color={s.active ? "green" : "gray"} /></td>
                          <td style={{ display: "flex", gap: 4 }}>
                            {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setSubModal(s)}><Pencil size={13} /></button>}
                            {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => toggleSub(s)} title={usedSub(s.id) ? "Tiene movimientos: solo se puede inactivar" : ""}>{s.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}</button>}
                          </td>
                        </tr>
                      ))}
                      {subs.length === 0 && <tr><td colSpan={4} style={{ color: "var(--text-faint)" }}>Sin subcategorías.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {catModal !== null && (
        <Modal title={catModal.id ? "Editar categoría" : "Nueva categoría"} onClose={() => setCatModal(null)}
          footer={<CatFooter data={catModal} onSave={saveCat} onClose={() => setCatModal(null)} />}>
          <CatForm data={catModal} onChange={setCatModal} />
        </Modal>
      )}
      {subModal !== null && (
        <SubModal data={subModal} categories={db.categories} onSave={saveSub} onClose={() => setSubModal(null)} />
      )}
      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 10 }}>Las categorías y subcategorías con movimientos históricos nunca se eliminan, solo se inactivan.</div>
    </div>
  );
}

function CatForm({ data, onChange }) {
  return (
    <div>
      <label className="amg-label">Nombre</label>
      <input className="amg-input" value={data.name || ""} onChange={(e) => onChange({ ...data, name: e.target.value, active: data.active !== false })} />
    </div>
  );
}
function CatFooter({ data, onSave, onClose }) {
  return <><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!data.name} onClick={() => onSave({ ...data, active: data.active !== false })}>Guardar</button></>;
}

// Tipo de una subcategoría: Insumo (consumible: se gasta con el uso), Herramienta o activo (se entrega a un técnico y se devuelve) y Gasto (transporte, alimentación...).
const TIPOS_SUB = { consumible: "Insumo", activo: "Herramienta / activo", gasto: "Gasto" };
const nombreTipoSub = (t) => TIPOS_SUB[t] || t;
// Al crear, el tipo se propone según la categoría (Herramientas → herramienta o activo; Insumos → insumo); se puede cambiar.
const tipoSugerido = (nombreCat) => { const n = String(nombreCat || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); return /HERRAMIENTA|ACTIVO/.test(n) ? "activo" : /INSUMO|CONSUMIBLE/.test(n) ? "consumible" : "gasto"; };

function SubModal({ data, categories, onSave, onClose }) {
  const nueva = !data.id;
  const [tipoElegido, setTipoElegido] = useState(!nueva); // al editar se respeta el tipo que ya tiene; al crear se propone y, si lo cambian a mano, ya no se toca
  const [f, setF] = useState({ id: data.id || null, categoryId: data.categoryId || "", name: data.name || "", tipo: data.tipo || tipoSugerido((categories.find((c) => c.id === data.categoryId) || {}).name), active: data.active !== false, trackStock: data.trackStock === true });
  return (
    <Modal title={f.id ? "Editar subcategoría" : "Nueva subcategoría"} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!f.name || !f.categoryId} onClick={() => onSave(f)}>Guardar</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div><label className="amg-label">Categoría</label>
          <select className="amg-select" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value, ...(nueva && !tipoElegido ? { tipo: tipoSugerido((categories.find((c) => c.id === e.target.value) || {}).name) } : {}) })}>
            <option value="">Seleccionar...</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div><label className="amg-label">Nombre</label><input className="amg-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="amg-label">¿Qué es? (tipo)</label>
          <select className="amg-select" value={f.tipo} onChange={(e) => { setTipoElegido(true); setF({ ...f, tipo: e.target.value }); }}>
            <option value="consumible">Insumo (se consume con el uso: cinta, tornillos, guantes...)</option>
            <option value="activo">Herramienta o activo (se entrega a un técnico: taladro, baúl, caja de herramientas...)</option>
            <option value="gasto">Gasto (transporte, alimentación, otros gastos que no se entregan)</option>
          </select>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 3 }}>{nueva && !tipoElegido ? "Propuesto según la categoría; cámbialo si no es." : "Puedes cambiarlo cuando quieras: los gastos ya registrados no se modifican."}</div>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer", fontSize: 13 }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={f.trackStock} onChange={(e) => setF({ ...f, trackStock: e.target.checked })} />
          <span>
            <div style={{ fontWeight: 600 }}>Controla inventario</div>
            <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>La compra y la entrega a un técnico se registran por separado en el módulo Inventario, en vez de un solo "Registrar gasto".</div>
          </span>
        </label>
      </div>
    </Modal>
  );
}

/* ============================================================================
   PRODUCTOS / ELEMENTOS  (catálogo + activos/herramientas)
============================================================================ */

function Productos({ db, persist, addAudit, session, onGoTech }) {
  const [tab, setTab] = useState("catalogo");
  return (
    <div>
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 16 }}>
        <div className={`amg-tab ${tab === "catalogo" ? "active" : ""}`} onClick={() => setTab("catalogo")}>Catálogo de insumos</div>
        <div className={`amg-tab ${tab === "activos" ? "active" : ""}`} onClick={() => setTab("activos")}>Activos y herramientas</div>
      </div>
      {tab === "catalogo" ? <CatalogoProductos db={db} persist={persist} addAudit={addAudit} session={session} /> : <ActivosHerramientas db={db} persist={persist} addAudit={addAudit} session={session} onGoTech={onGoTech} />}
    </div>
  );
}

// Crea o edita un insumo del catálogo y, si el modal pidió precio (v), lo deja en venta o fuera de venta. Lo usan el Catálogo y la compra de inventario ("Crear insumo nuevo").
// dbRef: referencia al estado más reciente de la app (para la auditoría del precio, que se escribe después de guardar el insumo). Devuelve { id, ok }.
async function guardarInsumo({ db: db0, dbRef, persist, addAudit, session, data: data0, v, origen, alGuardarPrecio }) {
  let next, db = db0, data = data0;
  const id = data0.id || uid("p");
  // Subcategoría nueva (creada desde el formulario del insumo): se guarda primero, porque el insumo depende de ella (la base de datos exige que exista antes).
  if (data0.nuevaSubcategoria) {
    const { nuevaSubcategoria, ...resto } = data0;
    const sub = { id: uid("s"), categoryId: resto.categoryId, name: nuevaSubcategoria.name, tipo: nuevaSubcategoria.tipo, active: true, trackStock: false };
    const conSub = addAudit({ ...db0, subcategories: [...db0.subcategories, sub] }, { userId: session.id, action: `Subcategoría creada (${origen || "desde Insumos"})`, record: sub.id, oldValue: "-", newValue: sub.name });
    const ok0 = await persist(conSub);
    if (ok0 === false) return { id, ok: false };
    db = conSub; // exactamente lo que se acaba de guardar: el insumo se arma sobre eso (no sobre una lectura de pantalla que puede no haberse actualizado todavía)
    data = { ...resto, subcategoryId: sub.id };
  }
  if (data.id) {
    const before = db.products.find((p) => p.id === data.id);
    next = { ...db, products: db.products.map((p) => p.id === data.id ? data : p) };
    if (before && !!before.trackStock !== !!data.trackStock) {
      next = addAudit(next, { userId: session.id, action: "Cambio de inventario de insumo", record: data.id, oldValue: before.trackStock ? "Controla inventario" : "Sin inventario", newValue: data.trackStock ? "Controla inventario" : "Sin inventario" });
    }
  } else {
    next = { ...db, products: [...db.products, { ...data, id }] };
    if (origen) next = addAudit(next, { userId: session.id, action: `Insumo creado (${origen})`, record: id, oldValue: "-", newValue: `${data.name}${data.trackStock ? " · controla inventario" : ""}` });
  }
  const ok = await persist(next);
  if (ok === false || !v) return { id, ok: ok !== false };
  // Precio y "Se vende": primero el insumo (la fila de venta depende de él), después el precio. El historial de precios lo guarda la base de datos.
  const f = v.fila;
  const cambia = v.seVende ? (!f || !f.active || Number(f.unit_price) !== Number(v.precio) || Number(f.commission) !== Number(v.comision || 0)) : !!(f && f.active);
  if (!cambia) return { id, ok: true };
  try {
    await guardarPrecioVenta({ productId: id, unitPrice: v.seVende ? v.precio : f.unit_price, commission: v.seVende ? (v.comision === "" ? 0 : v.comision) : f.commission, active: v.seVende, userId: session.id });
    persist(addAudit(next, { userId: session.id, action: !f ? "Producto puesto en venta" : v.seVende ? (f.active ? "Cambio de precio de venta" : "Producto puesto en venta") : "Producto fuera de venta", record: data.name,
      oldValue: f ? `${fmtCOPVenta(f.unit_price)} · comisión ${fmtCOPVenta(f.commission)}${f.active ? "" : " (fuera de venta)"}` : "-",
      newValue: v.seVende ? `${fmtCOPVenta(v.precio)} · comisión ${fmtCOPVenta(v.comision || 0)}` : "fuera de venta" }));
    if (alGuardarPrecio) alGuardarPrecio();
  } catch (e) { window.alert(`El insumo se guardó, pero no se pudo guardar el precio de venta: ${e.message}\n\nPuedes ponerlo en Ventas → Precios y comisiones.`); }
  return { id, ok: true };
}

function CatalogoProductos({ db, persist, addAudit, session }) {
  const [modal, setModal] = useState(null);
  const canEdit = session.role === "admin";
  const L = useLookups(db);
  // Venta: precios y comisiones (sales_products) y el stock por técnico, para decir qué le falta a cada insumo para venderse. Si aún no se corrió el SQL de Ventas (sql/58), la columna no se muestra.
  const [venta, setVenta] = useState({ listo: false, catalogo: [], inventario: [] });
  const [recargaVenta, setRecargaVenta] = useState(0);
  const dbRef = useRef(db); dbRef.current = db;
  useEffect(() => {
    let alive = true;
    Promise.all([cargarCatalogoVenta(), inventarioVentas()])
      .then(([c, i]) => { if (alive) setVenta({ listo: true, catalogo: c, inventario: i }); })
      .catch(() => { if (alive) setVenta({ listo: false, catalogo: [], inventario: [] }); });
    return () => { alive = false; };
  }, [recargaVenta]);
  const estadoDe = (p) => (venta.listo ? estadoVenta({ producto: p, subcategoria: L.subById[p.subcategoryId], catalogo: venta.catalogo, movimientos: db.stockMovements, inventario: venta.inventario }) : null);

  // Insumo con inventario al que pertenece cada fila del catálogo: el propio insumo si lleva
  // inventario, o su subcategoría si es esta la que lo lleva (caso de lo que ya existía).
  const inventoryItemOf = (p) => {
    const sub = L.subById[p.subcategoryId];
    if (p.trackStock) return { key: `p:${p.id}`, label: p.name, sublabel: sub?.name || "", subcategoryId: p.subcategoryId, productId: p.id, propio: true };
    if (sub?.trackStock) return { key: `s:${sub.id}`, label: sub.name, sublabel: "Subcategoría completa", subcategoryId: sub.id, productId: p.id, propio: false };
    return null;
  };

  // v = { seVende, precio, comision, fila } cuando el SQL de Ventas ya está (el modal pide el precio ahí mismo); null si no.
  const save = async (data, v) => {
    setModal(null);
    await guardarInsumo({ db, dbRef, persist, addAudit, session, data, v, alGuardarPrecio: () => setRecargaVenta((n) => n + 1) });
  };
  const toggle = (p) => persist({ ...db, products: db.products.map((x) => x.id === p.id ? { ...x, active: !x.active } : x) });

  // Fotos de los insumos que aplican para catálogo.
  const [fotos, setFotos] = useState(new Map());
  const [subiendo, setSubiendo] = useState("");
  const [errorFoto, setErrorFoto] = useState("");
  const [verFoto, setVerFoto] = useState(null); // id del insumo cuya foto se está viendo
  const rutasFotos = db.products.filter((p) => p.inCatalog && p.photoPath).map((p) => p.photoPath).join("|");
  useEffect(() => {
    let alive = true;
    if (rutasFotos) urlsFotos(rutasFotos.split("|")).then((m) => { if (alive) setFotos(m); }).catch((e) => { if (alive) setErrorFoto(`No se pudieron mostrar las fotos: ${e.message}`); });
    return () => { alive = false; };
  }, [rutasFotos]);
  // Deja la foto (o ninguna) en el insumo y lo registra en auditoría. Se parte del estado más reciente, porque la subida tarda.
  const ponerFoto = async (p, photoPath) => {
    const actual = dbRef.current;
    const ok = await persist(addAudit({ ...actual, products: actual.products.map((x) => (x.id === p.id ? { ...x, photoPath } : x)) },
      { userId: session.id, action: photoPath ? "Foto de insumo cargada" : "Foto de insumo quitada", record: p.name, oldValue: p.photoPath ? "Con foto" : "Sin foto", newValue: photoPath ? "Con foto" : "Sin foto" }));
    if (ok === false) setErrorFoto("No se pudo guardar la foto en el insumo. Revisa tu conexión e inténtalo de nuevo.");
  };
  const cargarFoto = async (p, file) => {
    if (!file) return;
    setErrorFoto(""); setSubiendo(p.id);
    try { await ponerFoto(p, await subirFotoInsumo(p.id, file)); }
    catch (e) { setErrorFoto(`No se pudo cargar la foto de «${p.name}»: ${e.message}`); }
    setSubiendo("");
  };
  const botonFoto = (p) => (
    <label className="amg-btn amg-cargar-foto" style={{ padding: "2px 8px", fontSize: 11.5, cursor: subiendo ? "wait" : "pointer" }}>
      <Upload size={12} /> {subiendo === p.id ? "Cargando..." : p.photoPath ? "Cambiar foto" : "Cargar foto"}
      <input type="file" accept={FOTO_ACCEPT} style={{ display: "none" }} disabled={!!subiendo} onChange={(e) => { const file = e.target.files[0]; e.target.value = ""; cargarFoto(p, file); }} />
    </label>
  );
  const fotoDe = verFoto ? db.products.find((p) => p.id === verFoto) : null;

  return (
    <div>
      {errorFoto && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {errorFoto}</div>}
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        {canEdit && <button className="amg-btn primary" onClick={() => setModal({})}><Plus size={14} /> Nuevo insumo</button>}
        <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Los insumos que llevan inventario muestran su stock actual. Sus compras y entregas a técnicos se registran en el módulo Inventario.</span>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Insumo</th><th>Subcategoría</th><th>Categoría</th><th>Inventario</th>{venta.listo && <th title="Qué le falta a cada insumo para poder venderse en Ventas (pasa el mouse por la etiqueta para ver el detalle)">Venta</th>}<th>Foto catálogo</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {db.products.map((p) => {
              const sub = L.subById[p.subcategoryId];
              const item = inventoryItemOf(p);
              const stock = item ? stockOfItem(db, item.key) : null;
              const ev = estadoDe(p);
              return (
                <tr key={p.id}>
                  <td>{p.name}</td><td>{sub?.name}</td><td>{L.catById[sub?.categoryId]?.name}</td>
                  <td>
                    {item ? (
                      <div>
                        <Badge text={item.propio ? "Controla inventario" : "Por subcategoría"} color={item.propio ? "green" : "gray"} />
                        <div className="amg-mono" style={{ fontSize: 12, marginTop: 3, color: stock <= 5 ? "var(--red)" : "var(--text)", fontWeight: 600 }}>
                          Stock: {stock}{!item.propio && <span style={{ fontWeight: 400, color: "var(--text-faint)" }}> (de todo «{item.label}»)</span>}
                        </div>
                      </div>
                    ) : "-"}
                  </td>
                  {venta.listo && <td>{ev && <span title={ev.pasos.map((x) => `${x.ok ? "✔" : "✖"} ${x.texto}`).join("\n")}><Badge text={ev.etiqueta} color={ev.color} />{ev.precio !== null && <div className="amg-mono" style={{ fontSize: 11.5, marginTop: 3, color: "var(--text-dim)" }}>{fmtCOPVenta(ev.precio)} · comisión {fmtCOPVenta(ev.comision)}</div>}</span>}</td>}
                  <td className="amg-foto-catalogo">
                    {!p.inCatalog ? <span style={{ color: "var(--text-faint)" }}>-</span> : (
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        {p.photoPath && (
                          <button type="button" className="amg-btn ghost" style={{ padding: 0 }} title="Ver foto" onClick={() => setVerFoto(p.id)}>
                            {fotos.get(p.photoPath) ? <img src={fotos.get(p.photoPath)} alt={p.name} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6, display: "block", border: "1px solid var(--border)" }} /> : "Ver foto"}
                          </button>
                        )}
                        {canEdit ? botonFoto(p) : !p.photoPath && <span style={{ color: "var(--text-faint)", fontSize: 12 }}>Sin foto</span>}
                      </div>
                    )}
                  </td>
                  <td><Badge text={p.active ? "Activo" : "Inactivo"} color={p.active ? "green" : "gray"} /></td>
                  <td style={{ display: "flex", gap: 4 }}>
                    {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar" onClick={() => setModal(p)}><Pencil size={13} /></button>}
                    {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} title={p.active ? "Inactivar" : "Activar"} onClick={() => toggle(p)}>{p.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}</button>}
                  </td>
                </tr>
              );
            })}
            {db.products.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin insumos en el catálogo.</td></tr>}
          </tbody>
        </table>
      </div>
      {fotoDe && fotoDe.photoPath && (
        <Modal title={fotoDe.name} onClose={() => setVerFoto(null)} width={640}
          footer={<>{canEdit && <button className="amg-btn" style={{ marginRight: "auto" }} disabled={!!subiendo} onClick={() => { setVerFoto(null); ponerFoto(fotoDe, null); }}>Quitar foto</button>}{canEdit && botonFoto(fotoDe)}<button className="amg-btn" onClick={() => setVerFoto(null)}>Cerrar</button></>}>
          {fotos.get(fotoDe.photoPath) ? <img src={fotos.get(fotoDe.photoPath)} alt={fotoDe.name} style={{ maxWidth: "100%", maxHeight: "65vh", display: "block", margin: "0 auto", borderRadius: 8 }} /> : <div style={{ color: "var(--text-faint)" }}>Cargando foto...</div>}
        </Modal>
      )}
      {modal !== null && <ProductoModal data={modal} categories={db.categories} subcategories={db.subcategories} fila={venta.listo && modal.id ? (venta.catalogo.find((c) => c.product_id === modal.id) || null) : null} ventaListo={venta.listo} onSave={save} onClose={() => setModal(null)} />}
    </div>
  );
}

// forzarInventario: el insumo se crea desde una compra de inventario, así que siempre controla inventario (no se puede quitar la marca).
function ProductoModal({ data, categories, subcategories, fila, ventaListo, forzarInventario = false, onSave, onClose }) {
  const currentSub = subcategories.find((s) => s.id === data.subcategoryId);
  const [f, setF] = useState({
    id: data.id || null, categoryId: currentSub?.categoryId || "", subcategoryId: data.subcategoryId || "",
    name: data.name || "", active: data.active !== false, trackStock: forzarInventario || !!data.trackStock,
    inCatalog: !!data.inCatalog, photoPath: data.photoPath || null,
  });
  // Venta: si el insumo se vende, a qué precio y con qué comisión por unidad (solo el administrador; también se puede en Ventas → Precios y comisiones).
  const [seVende, setSeVende] = useState(!!(fila && fila.active));
  const [precio, setPrecio] = useState(fila ? String(fila.unit_price) : "");
  const [comision, setComision] = useState(fila ? String(fila.commission) : "");
  const ventaMal = seVende && (precio === "" || Number(precio) < 0 || (comision !== "" && Number(comision) < 0));
  // Desde una compra de insumos no se ofrecen las subcategorías de herramienta o activo (esas se compran en Activos y herramientas).
  const subOptions = subcategories.filter((s) => s.active && s.categoryId === f.categoryId && !(forzarInventario && s.tipo === "activo"));
  const subTracks = !!subcategories.find((s) => s.id === f.subcategoryId)?.trackStock;
  // Subcategoría nueva, creada aquí mismo: se crea junto con el insumo, en la categoría elegida (tipo según la categoría: Insumos → insumo que se consume).
  const [nuevaSub, setNuevaSub] = useState("");
  const creando = f.subcategoryId === "__nueva";
  const subRepetida = creando && !!nuevaSub.trim() && subcategories.some((s) => s.categoryId === f.categoryId && normalize(s.name) === normalize(nuevaSub));
  const catElegida = categories.find((c) => c.id === f.categoryId);
  const guardable = !!f.name && !!f.subcategoryId && !ventaMal && (!creando || (!!nuevaSub.trim() && !subRepetida));
  const guardar = () => onSave(creando ? { ...f, subcategoryId: "", nuevaSubcategoria: { name: nuevaSub.trim(), tipo: forzarInventario ? "consumible" : tipoSugerido(catElegida && catElegida.name) } } : f, ventaListo ? { seVende, precio, comision, fila } : null);
  return (
    <Modal title={f.id ? "Editar insumo" : "Nuevo insumo"} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!guardable} onClick={guardar}>Guardar</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div><label className="amg-label">Categoría</label>
          <select className="amg-select" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value, subcategoryId: "" })}>
            <option value="">Seleccionar...</option>{categories.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div><label className="amg-label">Subcategoría</label>
          <select className="amg-select" value={f.subcategoryId} disabled={!f.categoryId} onChange={(e) => setF({ ...f, subcategoryId: e.target.value })}>
            <option value="">{f.categoryId ? "Seleccionar..." : "Elige primero la categoría"}</option>
            {subOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            {f.categoryId && !f.id && <option value="__nueva">➕ Crear subcategoría nueva...</option>}
          </select>
          {creando && (
            <div style={{ marginTop: 8 }}>
              <input className="amg-input" autoFocus placeholder="Nombre de la subcategoría nueva" value={nuevaSub} style={subRepetida ? { borderColor: "var(--red)" } : undefined} onChange={(e) => setNuevaSub(e.target.value)} />
              <div style={{ fontSize: 11.5, color: subRepetida ? "var(--red)" : "var(--text-faint)", marginTop: 4 }}>{subRepetida ? "Ya existe una subcategoría con ese nombre en esta categoría: elígela en la lista." : `Se crea en «${(catElegida && catElegida.name) || ""}» junto con el insumo. También se puede administrar en Administración → Categorías y subcategorías.`}</div>
            </div>
          )}
        </div>
        <div><label className="amg-label">Nombre del insumo / elemento</label><input className="amg-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
            <input type="checkbox" className="amg-aplica-catalogo" checked={f.inCatalog} onChange={(e) => setF({ ...f, inCatalog: e.target.checked })} />
            Aplica para catálogo
          </label>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Con la marca se le puede cargar una foto desde la lista de insumos (columna «Foto catálogo»).</div>
        </div>
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
            <input type="checkbox" checked={f.trackStock} disabled={seVende || forzarInventario} title={forzarInventario ? "Un insumo que se crea desde una compra siempre controla inventario" : seVende ? "Un insumo que se vende necesita controlar inventario" : undefined} onChange={(e) => setF({ ...f, trackStock: e.target.checked })} />
            Controla inventario (stock, compras y entregas con consecutivo)
          </label>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6, lineHeight: 1.5 }}>
            Con la marca, este insumo tiene su propio stock en Inventario, se compra y se entrega a técnicos con su consecutivo (COM-0001, ENT-0001) y se puede asignar desde este catálogo.
            {subTracks && " Su subcategoría ya controla inventario completa: al marcar el insumo, sus movimientos pasan a contarse solo en su propio stock."}
            {f.id && " Si ya tiene compras o entregas y quitas la marca, dejan de contarse en el stock de este insumo."}
          </div>
        </div>
        {ventaListo && (
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
              <input type="checkbox" checked={seVende} onChange={(e) => { setSeVende(e.target.checked); if (e.target.checked) setF({ ...f, trackStock: true }); }} />
              Se vende (los técnicos lo pueden vender en Ventas)
            </label>
            {seVende && (
              <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
                <div><label className="amg-label">Precio de venta ($ por unidad) *</label><input type="number" min="0" step="1" className="amg-input amg-mono" style={{ width: 170 }} value={precio} onChange={(e) => setPrecio(e.target.value)} /></div>
                <div><label className="amg-label">Comisión del técnico ($ por unidad)</label><input type="number" min="0" step="1" className="amg-input amg-mono" style={{ width: 170 }} placeholder="0" value={comision} onChange={(e) => setComision(e.target.value)} /></div>
              </div>
            )}
            <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6, lineHeight: 1.5 }}>
              Para venderse, el insumo debe controlar inventario, comprarse (Inventario → Compras) y entregarse a un técnico (Inventario → Entregas). El precio también se puede cambiar en Ventas → Precios y comisiones; cada venta guarda el precio vigente al venderla.
              {fila && !fila.active && " Hoy está fuera de venta."}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

const ASSET_STATES = ["Disponible", "Asignado", "En reparación", "Dañado", "Perdido", "Dado de baja"];

function nextAssetCode(assets) {
  const nums = (assets || [])
    .filter((a) => (a.code || "").startsWith("HER-"))
    .map((a) => parseInt(a.code.slice(4), 10))
    .filter((n) => !isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `HER-${pad2(next)}`;
}

// Alta de una herramienta nueva (la usan Productos → Activos y herramientas e
// Inventario → Activos → Compras, para que ambos caminos dejen exactamente lo
// mismo): registra la compra en auditoría y, si se eligió un técnico, la
// entrega inmediata (estado Asignado + primera entrada del historial).
// Gasto de la compra de una herramienta: a nombre de quien la pagó (reembolso: sale en la Plantilla de pago) o sin persona (gasto general). La subcategoría es de tipo Activo.
function gastoDeHerramienta({ asset, tecnicoId, sub, session }) {
  const detalle = `${asset.code} — ${asset.type}${asset.brand ? " — " + asset.brand : ""}${asset.model ? " " + asset.model : ""}`;
  return {
    id: uid("e"), date: asset.purchaseDate || todayISO(), technicianId: tecnicoId || null, supplierId: null, categoryId: sub.categoryId, subcategoryId: sub.id, productId: null,
    conceptManual: `Compra de herramienta ${detalle}${tecnicoId ? " (reembolso)" : ""}`, quantity: 1, unitValue: Number(asset.value), totalValue: Number(asset.value),
    observation: asset.serial ? `Serial ${asset.serial}` : "", responsibleUserId: session.id, status: "Activo", annulReason: "", annulUserId: "", annulDate: "", createdAt: new Date().toISOString(),
    attachmentName: "", bankSentAt: null, bankSentBy: null, bankMovementId: null,
  };
}
// ¿La herramienta ya tiene su gasto de compra activo? (se reconoce por el código en el concepto del gasto)
const gastoDeLaHerramienta = (db, asset) => (db.expenses || []).find((e) => e.status === "Activo" && String(e.conceptManual || "").includes(`Compra de herramienta ${asset.code} `));

// Cantidad máxima de herramientas que se pueden comprar de una vez desde el formulario.
const MAX_COMPRA_HERRAMIENTAS = 50;

// Crea la herramienta (o varias, si data.cantidad > 1: compra en masa). Cada unidad queda con su código HER, su entrega y su gasto (uno por herramienta, a nombre de quien la compró:
// en la Plantilla de pago se suman por persona). Con varias unidades el serial queda vacío: es distinto en cada una y se completa editándola.
function createAssetFromForm(db, data, session, addAudit) {
  const assignTo = data.assignTechId ? db.technicians.find((t) => t.id === data.assignTechId) : null;
  const { assignTechId, registrarGasto, pagarA, pagarATocado, subGastoId, cantidad, ...rest } = data;
  const n = Math.max(1, Math.min(MAX_COMPRA_HERRAMIENTAS, Math.round(Number(cantidad)) || 1));
  let next = { ...db };
  for (let i = 0; i < n; i++) {
    const asset = {
      ...rest, serial: n > 1 ? "" : rest.serial, id: uid("a"), code: nextAssetCode(next.assets), value: parseFloat(data.value) || 0,
      department: assignTo?.department || rest.department || null,
      status: assignTo ? "Asignado" : "Disponible",
      technicianId: assignTo ? assignTo.id : null,
      deliveryDate: assignTo ? todayISO() : null,
      history: assignTo ? [{ technicianId: assignTo.id, from: todayISO(), to: "", userId: session.id }] : [],
    };
    next = { ...next, assets: [...next.assets, asset] };
    // Compra registrada como gasto (para pagarla): lo elige quien registra la compra.
    const subGasto = registrarGasto && asset.value > 0 ? (db.subcategories || []).find((s) => s.id === subGastoId) : null;
    const gasto = subGasto ? gastoDeHerramienta({ asset, tecnicoId: pagarA || null, sub: subGasto, session }) : null;
    if (gasto) next = { ...next, expenses: [gasto, ...next.expenses] };
    next = addAudit(next, {
      userId: session.id, action: "Compra de herramienta", record: asset.id, oldValue: "-",
      newValue: `${asset.code} — ${asset.type}${asset.brand ? " — " + asset.brand : ""}${asset.value ? " — " + fmtCOP(asset.value) : ""}${n > 1 ? ` (compra en masa ${i + 1} de ${n})` : ""}`,
    });
    if (assignTo) {
      next = addAudit(next, { userId: session.id, action: "Entrega de herramienta a técnico", record: asset.id, oldValue: "Disponible", newValue: assignTo.name });
    }
    if (gasto) next = addAudit(next, { userId: session.id, action: "Gasto por compra de herramienta", record: gasto.id, oldValue: "-", newValue: `${asset.code}: ${fmtCOP(gasto.totalValue)}${gasto.technicianId ? " a " + (db.technicians.find((t) => t.id === gasto.technicianId) || {}).name + " (reembolso)" : " (gasto general)"}` });
  }
  return next;
}

// Cierra (pone fecha de devolución de hoy) la última entrada del historial
// de una herramienta si quedó abierta, antes de liberarla o reasignarla.
// Sin esto, quedan varias entradas marcadas como "vigentes" a la vez.
function closeOpenHistoryEntry(history) {
  if (!history || history.length === 0) return history || [];
  const last = history[history.length - 1];
  if (last.to) return history;
  return [...history.slice(0, -1), { ...last, to: todayISO() }];
}

function ActivosHerramientas({ db, persist, addAudit, session, onGoTech }) {
  const fechaPago = useFechaPago(db);
  const [modal, setModal] = useState(null);
  const [typesModal, setTypesModal] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [estadoFiltro, setEstadoFiltro] = useState("");
  const canEdit = session.role === "admin" || session.role === "operador";
  const L = useLookups(db);
  const techActivosOpts = db.technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code }));
  const assetsFiltrados = db.assets.filter((a) => !estadoFiltro || a.status === estadoFiltro);

  const save = (data) => {
    let next;
    if (data.id) {
      const before = db.assets.find((a) => a.id === data.id);
      // Se conserva el historial de asignaciones, la fecha de entrega, el estado y el técnico actuales: el formulario solo edita los datos de la herramienta.
      const updated = {
        ...before, type: data.type, brand: data.brand, model: data.model, serial: data.serial,
        value: parseFloat(data.value) || 0, purchaseDate: data.purchaseDate, department: data.department || null,
      };
      next = { ...db, assets: db.assets.map((a) => a.id === data.id ? updated : a) };
      const desc = (a) => `${a.type} · ${a.brand || "-"} ${a.model || ""} · serial ${a.serial || "-"} · ${fmtCOP(a.value)} · compra ${fmtDate(a.purchaseDate)} · depto. ${a.department || "-"}`;
      next = addAudit(next, { userId: session.id, action: "Edición de activo", record: before.id, oldValue: desc(before), newValue: desc(updated) });
    } else {
      next = createAssetFromForm(db, data, session, addAudit);
    }
    persist(next); setModal(null);
  };

  const assign = (asset, techId) => {
    const conflict = db.assets.find((a) => a.id !== asset.id && a.technicianId === techId && a.status === "Asignado" && a.type === asset.type);
    const next0 = {
      ...db,
      assets: db.assets.map((a) => a.id === asset.id ? {
        ...a, technicianId: techId, deliveryDate: todayISO(), status: "Asignado",
        department: L.techById[techId]?.department || a.department || null,
        history: [...closeOpenHistoryEntry(a.history), { technicianId: techId, from: todayISO(), to: "", userId: session.id }],
      } : a),
    };
    const next = addAudit(next0, { userId: session.id, action: "Asignación de herramienta", record: asset.id, oldValue: asset.technicianId ? L.techById[asset.technicianId]?.name : "Disponible", newValue: L.techById[techId]?.name });
    persist(next);
    setAssignTarget(null);
    if (conflict) alert(`Aviso: esta herramienta ya estaba asignada a otro técnico; el registro anterior queda en el historial.`);
  };

  const changeAssetStatus = (asset, status) => {
    const releasing = status !== "Asignado";
    const next0 = {
      ...db,
      assets: db.assets.map((a) => a.id === asset.id ? {
        ...a, status, technicianId: releasing ? null : a.technicianId,
        history: releasing ? closeOpenHistoryEntry(a.history) : a.history,
      } : a),
    };
    const next = addAudit(next0, { userId: session.id, action: "Cambio de estado de activo", record: asset.id, oldValue: asset.status, newValue: status });
    persist(next);
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {canEdit && <button className="amg-btn primary" onClick={() => setModal({})}><Plus size={14} /> Nueva herramienta / activo</button>}
        {canEdit && <button className="amg-btn" onClick={() => setTypesModal(true)}><ListChecks size={14} /> Tipos de herramienta</button>}
        <select className="amg-select" style={{ width: 190, marginLeft: "auto" }} value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
          <option value="">Todos los estados</option>
          {ASSET_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Código</th><th>Tipo</th><th>Marca/Modelo</th><th>Serial</th><th>Valor</th><th>Departamento</th><th>Técnico asignado</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {assetsFiltrados.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin herramientas{estadoFiltro ? ` en estado "${estadoFiltro}"` : ""}.</td></tr>}
            {assetsFiltrados.map((a) => {
              const tech = a.technicianId ? L.techById[a.technicianId] : null;
              return (
                <tr key={a.id}>
                  <td className="amg-mono">{a.code}</td><td>{a.type}</td><td>{a.brand} {a.model}</td><td className="amg-mono">{a.serial}</td><td className="amg-mono">{fmtCOP(a.value)}</td>
                  <td>{a.department || "-"}</td>
                  <td>{tech ? <span style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => onGoTech(tech.id)}>{tech.name}{tech.status === "Retirado" && <AlertTriangle size={12} style={{ marginLeft: 4 }} color="var(--red)" />}</span> : "-"}</td>
                  <td>
                    {canEdit ? (
                      <select className="amg-select" style={{ padding: "4px 6px", fontSize: 12 }} value={a.status} onChange={(e) => changeAssetStatus(a, e.target.value)}>
                        {ASSET_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    ) : <Badge text={a.status} color={statusColor(a.status)} />}
                  </td>
                  <td style={{ display: "flex", gap: 4 }}>
                    {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} title="Editar herramienta" onClick={() => setModal(a)}><Pencil size={13} /></button>}
                    {canEdit && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setAssignTarget(a)}>Asignar</button>}
                    <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => setHistoryTarget(a)}>Historial</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10 }}>
        {assetsFiltrados.length} herramienta{assetsFiltrados.length === 1 ? "" : "s"}. Cada herramienta que registras aquí queda como compra en Inventario → Activos y herramientas (Stock y Compras), y sus entregas a técnicos se ven en Entregas.
      </div>

      {modal !== null && <AssetModal data={modal} assetTypes={db.assetTypes || []} technicians={db.technicians} subcategories={db.subcategories || []} categories={db.categories || []} fechaPago={fechaPago} onSave={save} onManageTypes={() => setTypesModal(true)} onClose={() => setModal(null)} />}
      {typesModal && <AssetTypesModal db={db} persist={persist} onClose={() => setTypesModal(false)} />}
      {assignTarget && (
        <Modal title={`Asignar "${assignTarget.type}" (${assignTarget.code})`} onClose={() => setAssignTarget(null)} width={640}>
          <div style={{ minHeight: 380 }}>
            <label className="amg-label">Técnico</label>
            <SearchSelect options={techActivosOpts} value="" onChange={(v) => assign(assignTarget, v)} placeholder="Buscar técnico activo..." />
          </div>
        </Modal>
      )}
      {historyTarget && (
        <AssetHistoryModal db={db} asset={db.assets.find((a) => a.id === historyTarget.id) || historyTarget} onClose={() => setHistoryTarget(null)} />
      )}
    </div>
  );
}

// Línea de tiempo de una herramienta: asignaciones (con quién las registró) y
// cambios de estado / ediciones (tomados del log de auditoría, que solo puede
// leer un administrador; para otros roles solo se ven las asignaciones).
function AssetHistoryModal({ db, asset, onClose }) {
  const L = useLookups(db);
  const events = [];
  const usos = usosDe(asset.history, todayISO());
  const diasTotales = usos.reduce((s, h) => s + (h.dias || 0), 0);
  usos.forEach((h) => {
    events.push({
      key: `h-${h.from}-${h.technicianId}-${h.createdAt || ""}`,
      sort: h.createdAt || `${h.from}T00:00`,
      when: fmtDate(h.from),
      title: <>Asignada a <b>{L.techById[h.technicianId]?.name || "-"}</b></>,
      detail: <>{h.to ? `desde ${fmtDate(h.from)} hasta ${fmtDate(h.to)}` : `desde ${fmtDate(h.from)}${h.enUso ? " (vigente)" : ""}`} · Tiempo de uso: <b>{h.tiempo}</b></>,
      user: L.userById[h.userId]?.name,
    });
  });
  (db.auditLog || []).filter((a) => a.record === asset.id && (a.action === "Cambio de estado de activo" || a.action === "Edición de activo")).forEach((a) => {
    events.push({
      key: `a-${a.id}`,
      sort: `${a.date}T${a.time}`,
      when: `${fmtDate(a.date)} ${a.time}`,
      title: a.action === "Cambio de estado de activo" ? <>Cambio de estado: <b>{a.oldValue}</b> → <b>{a.newValue}</b></> : <>Edición de datos de la herramienta</>,
      detail: a.action === "Edición de activo" ? `${a.oldValue} → ${a.newValue}` : "",
      user: L.userById[a.userId]?.name,
    });
  });
  events.sort((x, y) => y.sort.localeCompare(x.sort));

  return (
    <Modal title={`Historial de "${asset.code}"`} onClose={onClose} width={640}>
      {events.length === 0 && <div style={{ color: "var(--text-faint)", fontSize: 13 }}>Sin historial registrado.</div>}
      {usos.length > 0 && (
        <div className="amg-uso-total" style={{ fontSize: 13, marginBottom: 6 }}>
          Tiempo total en uso: <b>{diasTotales} día{diasTotales === 1 ? "" : "s"}</b>{diasTotales >= 31 ? ` (≈ ${(diasTotales / 30.44).toLocaleString("es-CO", { maximumFractionDigits: 1 })} meses)` : ""} en {usos.length} entrega{usos.length === 1 ? "" : "s"}.
        </div>
      )}
      {events.map((e) => (
        <div key={e.key} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span>{e.title}</span>
            <span className="amg-mono" style={{ color: "var(--text-faint)", fontSize: 11.5, whiteSpace: "nowrap" }}>{e.when}</span>
          </div>
          {e.detail && <div style={{ color: "var(--text-dim)", fontSize: 12, marginTop: 2 }}>{e.detail}</div>}
          <div style={{ color: "var(--text-faint)", fontSize: 11.5, marginTop: 2 }}>Registrado por: <b style={{ color: "var(--text-dim)" }}>{e.user || "—"}</b></div>
        </div>
      ))}
    </Modal>
  );
}

// fechaPago (opcional): { hoy, ultimoEnvioHoy, fechaSugerida } de useFechaPago. Si el pago de hoy ya se envió al banco, la fecha de compra (que es también la del gasto) se propone para mañana.
function AssetModal({ data, assetTypes, technicians = [], subcategories = [], categories = [], fechaPago = null, onSave, onManageTypes, onClose }) {
  const [f, setF] = useState({
    id: data.id || null, code: data.code || "", type: data.type || "", brand: data.brand || "", model: data.model || "",
    serial: data.serial || "", value: data.value || "", purchaseDate: data.purchaseDate || (fechaPago ? fechaPago.fechaSugerida : todayISO()), status: data.status || "Disponible", technicianId: data.technicianId || null,
    assignTechId: "", department: data.department || "", cantidad: "1", // cantidad: compra en masa (solo al registrar herramientas nuevas)
    registrarGasto: true, pagarA: "", pagarATocado: false, subGastoId: "", // gasto de la compra (solo al registrar una herramienta nueva)
  });
  const subsActivo = subcategories.filter((s) => s.active && s.tipo === "activo");
  const catDe = (id) => (categories.find((c) => c.id === id) || {}).name || "?";
  const pagarEfectivo = f.pagarATocado ? f.pagarA : f.assignTechId; // por defecto, el técnico al que se le entrega
  const generaGasto = !f.id && f.registrarGasto && subsActivo.length > 0 && Number(f.value) > 0;
  const cant = f.id ? 1 : Math.max(1, Math.min(MAX_COMPRA_HERRAMIENTAS, Math.round(Number(f.cantidad)) || 1));
  const cantidadMal = !f.id && (!Number.isInteger(Number(f.cantidad)) || Number(f.cantidad) < 1 || Number(f.cantidad) > MAX_COMPRA_HERRAMIENTAS);
  const [techOpen, setTechOpen] = useState(false);
  const [pagarOpen, setPagarOpen] = useState(false);
  // Sin gasto no hay pago que esperar: la fecha propuesta es la de hoy (con gasto, la del próximo pago). Si la persona la cambia a mano, ya no se toca.
  const [fechaTocada, setFechaTocada] = useState(false);
  const fechaDefecto = fechaPago ? (f.registrarGasto ? fechaPago.fechaSugerida : fechaPago.hoy) : null;
  useEffect(() => { if (!f.id && fechaDefecto && !fechaTocada) setF((x) => (x.purchaseDate === fechaDefecto ? x : { ...x, purchaseDate: fechaDefecto })); }, [fechaDefecto, fechaTocada]);
  const activeTypes = assetTypes.filter((t) => t.active);
  const techOptions = technicians.filter((t) => t.status === "Activo").map((t) => ({ value: t.id, label: t.name, sublabel: t.code }));
  return (
    <Modal title={f.id ? "Editar activo" : "Nuevo activo / herramienta"} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!f.type || cantidadMal || (generaGasto && !f.subGastoId)} onClick={() => onSave({ ...f, cantidad: cant, registrarGasto: generaGasto, pagarA: pagarEfectivo })}>{cant > 1 ? `Guardar ${cant} herramientas` : "Guardar"}</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><label className="amg-label">Código interno</label>
          <div className="amg-input amg-mono" style={{ background: "var(--panel)", color: "var(--text-faint)" }}>{f.code || "Se genera automáticamente al guardar"}</div>
        </div>
        <div>
          <label className="amg-label" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Tipo de herramienta</span>
            <span style={{ color: "var(--accent)", cursor: "pointer", fontWeight: 600 }} onClick={onManageTypes}>+ Nuevo tipo</span>
          </label>
          <select className="amg-select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="">Seleccionar...</option>
            {activeTypes.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
            {f.type && !activeTypes.some((t) => t.name === f.type) && <option value={f.type}>{f.type} (inactivo)</option>}
          </select>
        </div>
        <div><label className="amg-label">Marca</label><input className="amg-input" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></div>
        <div><label className="amg-label">Modelo</label><input className="amg-input" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></div>
        <div><label className="amg-label">Serial</label><input className="amg-input" value={cant > 1 ? "" : f.serial} disabled={cant > 1} placeholder={cant > 1 ? "Se completa en cada una" : ""} title={cant > 1 ? "Cada herramienta tiene su serial: se completa después, editando cada una" : undefined} onChange={(e) => setF({ ...f, serial: e.target.value })} /></div>
        <div><label className="amg-label">Valor por unidad (COP)</label><input type="number" className="amg-input" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></div>
        {!f.id && (
          <div><label className="amg-label">Cantidad de herramientas (compra en masa)</label>
            <input type="number" min="1" max={MAX_COMPRA_HERRAMIENTAS} step="1" className="amg-input amg-mono" style={cantidadMal ? { borderColor: "var(--red)" } : undefined} value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} />
            {cantidadMal && <div style={{ color: "var(--red)", fontSize: 11 }}>Entre 1 y {MAX_COMPRA_HERRAMIENTAS}.</div>}
            {!cantidadMal && cant > 1 && Number(f.value) > 0 && <div style={{ fontSize: 11.5, color: "var(--text-dim)", marginTop: 3 }}>{cant} × {fmtCOP(Number(f.value))} = <b>{fmtCOP(cant * Number(f.value))}</b></div>}
          </div>
        )}
        <div><label className="amg-label">Fecha de compra</label><input type="date" className="amg-input" value={f.purchaseDate} onChange={(e) => { setFechaTocada(true); setF({ ...f, purchaseDate: e.target.value }); }} />
          {!f.id && fechaPago && f.registrarGasto && fechaPago.ultimoEnvioHoy && f.purchaseDate === fechaPago.fechaSugerida && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 3 }}>El pago de hoy ya se envió al banco ({textoEnvioBanco(fechaPago.ultimoEnvioHoy)}): la fecha propuesta es mañana para que el gasto entre en el siguiente pago. Puedes cambiarla.</div>}
          {!f.id && fechaPago && f.registrarGasto && fechaPago.ultimoEnvioHoy && f.purchaseDate === fechaPago.hoy && <div style={{ fontSize: 11, color: "var(--red)", marginTop: 3 }}>El pago de hoy ya se envió al banco: un gasto con fecha de hoy queda sin pagar hasta que se vuelva a enviar.</div>}</div>
        <div>
          <label className="amg-label">Departamento donde está</label>
          <input className="amg-input" list="amg-deptos-activo" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} placeholder="Ej. Atlántico" />
          <datalist id="amg-deptos-activo">{DEPARTAMENTOS_CO.map((d) => <option key={d} value={d} />)}</datalist>
        </div>
      </div>
      {!f.id && (
        <div style={{ marginTop: 14, paddingBottom: techOpen ? 340 : 0 }}>
          <label className="amg-label">Entregar a un técnico ahora (opcional)</label>
          <SearchSelect options={[{ value: "", label: "No entregar todavía (queda Disponible)" }, ...techOptions]} value={f.assignTechId} onChange={(v) => setF({ ...f, assignTechId: v })} placeholder="No entregar todavía (queda Disponible)" onOpenChange={setTechOpen} />
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>
            Si la entregas a un técnico, el departamento pasa a ser el del técnico. Al guardar, {cant > 1 ? "las herramientas quedan registradas" : "la herramienta queda registrada"} como compra en Inventario → Activos y herramientas{f.assignTechId ? " y se registra su entrega al técnico elegido" : ""}. {cant > 1 && !f.assignTechId ? "Quedan Disponibles: después las entregas a cada técnico en Inventario → Activos y herramientas → Entregas a técnicos." : ""}
          </div>
        </div>
      )}
      {!f.id && Number(f.value) > 0 && (
        <div style={{ marginTop: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 8, paddingBottom: pagarOpen ? 340 : 12 }}>
          {subsActivo.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--amber)" }}>No hay subcategorías de tipo "Activo" en Maestros → Categorías, por eso esta compra no se registrará como gasto. Crea una (por ejemplo "Herramientas") y luego usa "Registrar gasto" en el historial de compras.</div>
          ) : (
            <>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" style={{ marginTop: 3 }} checked={!f.registrarGasto} onChange={(e) => setF({ ...f, registrarGasto: !e.target.checked })} />
                <span><b>No registrar como gasto</b> (solo entra al inventario)
                  {!f.registrarGasto && <span style={{ display: "block", fontSize: 11.5, color: "var(--text-dim)" }}>No aparecerá en Historial de gastos ni en Pagos{pagarEfectivo ? " ni en la Plantilla de pago: no hay reembolso" : ""}. Si después lo necesitas, usa «Registrar gasto» en el historial de compras.</span>}
                </span>
              </label>
              {f.registrarGasto && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 10 }}>
                  <div>
                    <label className="amg-label">Pagar a (quién la compró)</label>
                    <SearchSelect options={[{ value: "", label: "Nadie (gasto general de la empresa)" }, ...techOptions]} value={pagarEfectivo} onChange={(v) => setF({ ...f, pagarA: v, pagarATocado: true })} placeholder="Nadie (gasto general de la empresa)" onOpenChange={setPagarOpen} />
                  </div>
                  <div>
                    <label className="amg-label">Categoría › Subcategoría</label>
                    <select className="amg-select" value={f.subGastoId} onChange={(e) => setF({ ...f, subGastoId: e.target.value })}>
                      <option value="">Seleccionar...</option>
                      {subsActivo.map((s) => <option key={s.id} value={s.id}>{catDe(s.categoryId)} › {s.name}</option>)}
                    </select>
                  </div>
                  <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "var(--text-faint)" }}>
                    {pagarEfectivo ? "Queda como reembolso: aparece en el historial de gastos y en la Plantilla de pago de ese técnico." : "Queda como gasto general: aparece en el historial de gastos, sin persona a quien pagar."}
                    {cant > 1 && ` Se crea un gasto por cada herramienta (${cant} de ${fmtCOP(Number(f.value) || 0)}); en la Plantilla de pago se suman a nombre de la misma persona.`}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

// Registrar el gasto de una herramienta que ya se compró (por ejemplo, compras hechas antes de que existiera esta opción).
function GastoHerramientaModal({ db, asset, onSave, onClose }) {
  const subs = (db.subcategories || []).filter((s) => s.active && s.tipo === "activo");
  const [tecnicoId, setTecnicoId] = useState(asset.technicianId || "");
  const [subId, setSubId] = useState("");
  const [open, setOpen] = useState(false);
  const techOptions = [{ value: "", label: "Nadie (gasto general de la empresa)" }, ...db.technicians.filter((t) => t.status === "Activo" || t.id === asset.technicianId).map((t) => ({ value: t.id, label: t.name, sublabel: t.code }))];
  const sub = subs.find((s) => s.id === subId);
  const catDe = (id) => ((db.categories || []).find((c) => c.id === id) || {}).name || "?";
  return (
    <Modal title={`Registrar gasto: ${asset.code}`} onClose={onClose}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!sub} onClick={() => onSave(tecnicoId || null, sub)}>Registrar gasto</button></>}>
      <div style={{ fontSize: 13, marginBottom: 10 }}>{asset.type} {asset.brand} {asset.model} · <b>{fmtCOP(asset.value)}</b> · compra {fmtDate(asset.purchaseDate)}</div>
      {subs.length === 0 && <div style={{ fontSize: 12, color: "var(--amber)", marginBottom: 10 }}>No hay subcategorías de tipo "Activo". Crea una en Maestros → Categorías (por ejemplo "Herramientas") y vuelve a intentarlo.</div>}
      <div style={{ paddingBottom: open ? 300 : 0 }}>
        <label className="amg-label">Pagar a (quién la compró)</label>
        <SearchSelect options={techOptions} value={tecnicoId} onChange={setTecnicoId} placeholder="Nadie (gasto general de la empresa)" onOpenChange={setOpen} />
      </div>
      <div style={{ marginTop: 12 }}>
        <label className="amg-label">Categoría › Subcategoría</label>
        <select className="amg-select" value={subId} onChange={(e) => setSubId(e.target.value)}>
          <option value="">Seleccionar...</option>
          {subs.map((s) => <option key={s.id} value={s.id}>{catDe(s.categoryId)} › {s.name}</option>)}
        </select>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>
        {tecnicoId ? "Queda como reembolso: aparece en el historial de gastos y en la Plantilla de pago de ese técnico." : "Queda como gasto general en el historial de gastos."} Fecha del gasto: la de la compra.
      </div>
    </Modal>
  );
}

function AssetTypesModal({ db, persist, onClose }) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const types = db.assetTypes || [];

  const addType = () => {
    if (!newName.trim()) return;
    persist({ ...db, assetTypes: [...types, { id: uid("at"), name: newName.trim(), active: true }] });
    setNewName("");
  };
  const saveEdit = (id) => {
    if (!editingName.trim()) return;
    persist({ ...db, assetTypes: types.map((t) => t.id === id ? { ...t, name: editingName.trim() } : t) });
    setEditingId(null);
  };
  const toggle = (t) => persist({ ...db, assetTypes: types.map((x) => x.id === t.id ? { ...x, active: !x.active } : x) });
  const usedByAsset = (name) => db.assets.some((a) => a.type === name);

  return (
    <Modal title="Tipos de herramienta" onClose={onClose} width={480}>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input className="amg-input" placeholder="Nombre del nuevo tipo" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addType()} />
        <button className="amg-btn primary" disabled={!newName.trim()} onClick={addType}><Plus size={14} /> Agregar</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {types.map((t) => (
          <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 6 }}>
            {editingId === t.id ? (
              <input className="amg-input" style={{ flex: 1 }} autoFocus value={editingName} onChange={(e) => setEditingName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveEdit(t.id)} />
            ) : (
              <span style={{ flex: 1, fontSize: 13.5, color: t.active ? "var(--text)" : "var(--text-faint)" }}>{t.name}</span>
            )}
            <Badge text={t.active ? "Activo" : "Inactivo"} color={t.active ? "green" : "gray"} />
            {editingId === t.id ? (
              <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => saveEdit(t.id)}><Check size={13} color="var(--green)" /></button>
            ) : (
              <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => { setEditingId(t.id); setEditingName(t.name); }}><Pencil size={13} /></button>
            )}
            <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => toggle(t)} title={usedByAsset(t.name) ? "Hay activos con este tipo; solo se puede inactivar" : ""}>
              {t.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}
            </button>
          </div>
        ))}
        {types.length === 0 && <div style={{ color: "var(--text-faint)", fontSize: 13 }}>Aún no hay tipos creados.</div>}
      </div>
    </Modal>
  );
}

/* ============================================================================
   USUARIOS
============================================================================ */

function UsuariosView({ db, persist, addAudit, reloadAll, session }) {
  const [estado, setEstado] = useState("activos"); // por defecto solo los activos
  const [q, setQ] = useState(""); // buscador por nombre (o usuario), sin importar tildes ni mayúsculas
  const plano = (s) => String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const usuarios = db.users.filter((u) => (estado === "todos" || (estado === "activos" ? u.active : !u.active)) && (!q.trim() || plano(`${u.name} ${u.username}`).includes(plano(q.trim()))));
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async (data) => {
    setErr("");
    if (data.id) {
      const cambiaEmail = data.email.trim() !== "" && (data.emailOriginal == null || data.email.trim().toLowerCase() !== data.emailOriginal.toLowerCase());
      const cambiaClave = !!data.password;
      let auditoria = db;
      if (cambiaEmail || cambiaClave) {
        setBusy(true);
        try {
          await api.adminUpdateUserAuth({ userId: data.id, email: cambiaEmail ? data.email.trim() : undefined, password: cambiaClave ? data.password : undefined });
        } catch (e) { setErr(`${e.message || e}${/Faltan campos/.test(String(e.message || e)) ? ". Falta actualizar la función \"create-user\" en Supabase." : ""}`); setBusy(false); return; }
        setBusy(false);
        // La contraseña nunca se registra; solo se deja constancia de que se cambió.
        if (cambiaEmail) auditoria = addAudit(auditoria, { userId: session.id, action: "Cambio de correo de usuario", record: data.username, oldValue: data.emailOriginal, newValue: data.email.trim() });
        if (cambiaClave) auditoria = addAudit(auditoria, { userId: session.id, action: "Contraseña de usuario restablecida", record: data.username, oldValue: "-", newValue: "Nueva contraseña asignada" });
      }
      const next = { ...auditoria, users: auditoria.users.map((u) => (u.id === data.id ? { ...u, name: data.name, username: data.username, role: data.role, active: data.active, clientName: data.role === "cliente" ? (data.clientName || "").trim().toUpperCase() : "", technicianId: data.role === "tecnico" ? data.technicianId || null : null } : u)) };
      persist(next);
      setModal(null);
      return;
    }
    // El nombre de usuario es único sin importar mayúsculas: se avisa antes de llamar al servidor (incluye usuarios inactivos).
    const repetido = db.users.find((u) => String(u.username || "").trim().toLowerCase() === String(data.username || "").trim().toLowerCase());
    if (repetido) { setErr(`El usuario "${data.username}" ya existe (${repetido.name}${repetido.active ? "" : ", inactivo"}). Usa otro nombre de usuario.`); return; }
    setBusy(true);
    try {
      const created = await api.adminCreateUser({ email: data.email, password: data.password, name: data.name, username: data.username, role: data.role });
      // La empresa (cliente) o la ficha de Personal (técnico) se guardan en el perfil recién creado.
      if (data.role === "cliente" || data.role === "tecnico") {
        const { error } = await supabase.from("profiles").update({ client_name: data.role === "cliente" ? (data.clientName || "").trim().toUpperCase() : null, technician_id: data.role === "tecnico" ? data.technicianId || null : null }).eq("id", created.user.id);
        if (error) throw error;
      }
      await reloadAll();
      setModal(null);
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  // Al editar se lee el correo del usuario (lo guarda Supabase Auth; solo lo entrega la función del servidor al administrador).
  const abrirEditar = (u) => {
    setErr("");
    setModal({ ...u, email: "", emailOriginal: null, password: "", cargandoEmail: true });
    api.adminGetUserEmail(u.id)
      .then((email) => setModal((m) => (m && m.id === u.id ? { ...m, email, emailOriginal: email, cargandoEmail: false } : m)))
      .catch((e) => setModal((m) => (m && m.id === u.id ? { ...m, cargandoEmail: false, emailError: `No se pudo leer el correo: ${e.message || e}${e.message === api.SESION_VENCIDA ? "" : ". Si es la primera vez, falta actualizar la función \"create-user\" en Supabase."}` } : m)));
  };
  const toggle = (u) => persist({ ...db, users: db.users.map((x) => (x.id === u.id ? { ...x, active: !x.active } : x)) });

  return (
    <div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <button className="amg-btn primary" onClick={() => { setErr(""); setModal({}); }}><Plus size={14} /> Nuevo usuario</button>
        <div style={{ position: "relative", flex: "1 1 240px", maxWidth: 360 }}>
          <Search size={14} style={{ position: "absolute", left: 8, top: 10, color: "var(--text-faint)" }} />
          <input className="amg-input" style={{ paddingLeft: 28 }} placeholder="Buscar usuario por nombre..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="amg-select" style={{ width: 170 }} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="activos">Solo activos</option><option value="inactivos">Solo inactivos</option><option value="todos">Todos los estados</option>
        </select>
        <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{usuarios.length} de {db.users.length} usuario(s)</span>
      </div>
      <div className="amg-card" style={{ overflowX: "auto" }}>
        <table className="amg-table">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id}>
                <td>{u.name}{u.id === session.id && <span style={{ color: "var(--text-faint)", fontSize: 11 }}> (tú)</span>}</td>
                <td className="amg-mono">@{u.username}</td>
                <td><Badge text={u.role} color={u.role === "admin" ? "amber" : u.role === "operador" ? "blue" : u.role === "cliente" || u.role === "tecnico" ? "green" : "gray"} />
                  {u.role === "cliente" && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-faint)" }}>{u.clientName || "sin empresa"}</span>}
                  {u.role === "tecnico" && <span style={{ marginLeft: 6, fontSize: 11, color: u.technicianId ? "var(--text-faint)" : "var(--red)" }}>{u.technicianId ? (db.technicians.find((t) => t.id === u.technicianId) || {}).name || "ficha" : "sin ficha de Personal"}</span>}</td>
                <td><Badge text={u.active ? "Activo" : "Inactivo"} color={u.active ? "green" : "gray"} /></td>
                <td style={{ display: "flex", gap: 4 }}>
                  <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => abrirEditar(u)}><Pencil size={13} /></button>
                  {u.id !== session.id && <button className="amg-btn ghost" style={{ padding: 4 }} onClick={() => toggle(u)}>{u.active ? <Ban size={13} color="var(--red)" /> : <RotateCcw size={13} color="var(--green)" />}</button>}
                </td>
              </tr>
            ))}
            {usuarios.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text-faint)", padding: 16 }}>No hay usuarios {estado === "inactivos" ? "inactivos" : "activos"}. Cambia el filtro de estado para ver otros.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 10 }}>Los nuevos usuarios se crean con autenticación real (correo y contraseña) mediante una Edge Function que solo un administrador puede invocar.</div>
      {modal !== null && (
        <Modal title={modal.id ? "Editar usuario" : "Nuevo usuario"} onClose={() => setModal(null)}
          footer={<UserFooter data={modal} busy={busy} onSave={save} onClose={() => setModal(null)} />}>
          {err && <div className="amg-alert danger" style={{ marginBottom: 12 }}><AlertTriangle size={14} /> {err}</div>}
          <UserForm data={modal} onChange={setModal} technicians={db.technicians} />
        </Modal>
      )}
    </div>
  );
}
function UserForm({ data, onChange, technicians = [] }) {
  const isNew = !data.id;
  const f = {
    name: data.name || "", username: data.username || "", role: data.role || "operador",
    active: data.active !== false, id: data.id || null, email: data.email || "", password: data.password || "",
    clientName: data.clientName ?? (data.role === "cliente" ? "JAMAR" : ""), technicianId: data.technicianId || "",
    emailOriginal: data.emailOriginal ?? null, cargandoEmail: !!data.cargandoEmail, emailError: data.emailError || "",
  };
  const [verClave, setVerClave] = useState(false);
  const generarClave = () => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; const v = crypto.getRandomValues(new Uint32Array(10)); onChange({ ...f, password: Array.from(v, (n) => a[n % a.length]).join("") }); setVerClave(true); };
  const personas = technicians.filter((t) => (t.category || "Técnico de campo") !== "Administrativo" && t.status === "Activo").sort((a, b) => a.name.localeCompare(b.name, "es"));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div><label className="amg-label">Nombre completo</label><input className="amg-input" value={f.name} onChange={(e) => onChange({ ...f, name: e.target.value })} /></div>
      <div><label className="amg-label">Usuario</label><input className="amg-input" value={f.username} onChange={(e) => onChange({ ...f, username: e.target.value })} /></div>
      <div><label className="amg-label">Correo electrónico{!isNew && f.cargandoEmail ? " (cargando...)" : ""}</label>
        <input type="email" className="amg-input" value={f.email} disabled={!isNew && f.cargandoEmail} onChange={(e) => onChange({ ...f, email: e.target.value })} />
        {!isNew && f.emailError && <div style={{ fontSize: 11, color: "var(--red)", marginTop: 2 }}>{f.emailError}</div>}
        {!isNew && !f.emailError && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Es el correo con el que la persona inicia sesión. Si lo cambias, deberá entrar con el nuevo.</div>}</div>
      <div><label className="amg-label">{isNew ? "Contraseña temporal" : "Nueva contraseña (opcional)"}</label>
        <div style={{ display: "flex", gap: 6 }}>
          <input type={verClave ? "text" : "password"} className="amg-input" autoComplete="new-password" placeholder={isNew ? "" : "Déjala vacía para no cambiarla"} value={f.password} onChange={(e) => onChange({ ...f, password: e.target.value })} />
          <button type="button" className="amg-btn" title={verClave ? "Ocultar" : "Mostrar"} onClick={() => setVerClave(!verClave)}><Eye size={14} /></button>
          <button type="button" className="amg-btn" title="Generar una contraseña aleatoria" onClick={generarClave}>Generar</button>
        </div>
        {!isNew && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>La contraseña actual no se puede ver: el sistema la guarda cifrada. Aquí puedes asignar una nueva (mínimo 6 caracteres) y comunicársela a la persona.</div>}</div>
      <div><label className="amg-label">Rol</label>
        <select className="amg-select" value={f.role} onChange={(e) => onChange({ ...f, role: e.target.value })}>
          <option value="admin">Administrador</option><option value="operador">Operador</option><option value="consulta">Consulta / Supervisor</option><option value="cliente">Cliente externo (Programación y Armados en almacén)</option><option value="tecnico">Técnico (solo registra armados en almacén)</option>
        </select>
      </div>
      {f.role === "cliente" && (
        <div><label className="amg-label">Empresa del cliente *</label><input className="amg-input" value={f.clientName} placeholder="Ej. JAMAR" onChange={(e) => onChange({ ...f, clientName: e.target.value })} />
          <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Cada cliente solo ve la información de su empresa (la que tengan sus almacenes en Maestros → Almacenes).</div></div>
      )}
      {f.role === "tecnico" && (
        <div><label className="amg-label">Persona de Personal *</label>
          <select className="amg-select" value={f.technicianId} onChange={(e) => onChange({ ...f, technicianId: e.target.value })}>
            <option value="">Seleccionar...</option>{personas.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.code}</option>)}
          </select>
          <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>Sus armados quedan a su nombre y solo ve los suyos.</div></div>
      )}
    </div>
  );
}
function UserFooter({ data, busy, onSave, onClose }) {
  const isNew = !data.id;
  const f = {
    name: data.name || "", username: data.username || "", role: data.role || "operador",
    active: data.active !== false, id: data.id || null, email: data.email || "", password: data.password || "",
    clientName: data.clientName ?? (data.role === "cliente" ? "JAMAR" : ""), technicianId: data.technicianId || "",
    emailOriginal: data.emailOriginal ?? null, cargandoEmail: !!data.cargandoEmail,
  };
  const rolOk = f.role === "cliente" ? !!f.clientName.trim() : f.role === "tecnico" ? !!f.technicianId : true;
  const emailOk = !f.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim());
  const canSave = rolOk && emailOk && (isNew ? (f.name && f.username && f.email && f.password.length >= 6) : (f.name && f.username && !f.cargandoEmail && (!f.password || f.password.length >= 6)));
  return <><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary" disabled={!canSave || busy} onClick={() => onSave(f)}>{busy ? (isNew ? "Creando..." : "Guardando...") : "Guardar"}</button></>;
}

function Reportes({ db, session }) {
  const L = useLookups(db);
  const [active, setActive] = useState(null);
  const activeExp = db.expenses.filter((e) => e.status === "Activo");

  const reports = {
    gastos: { title: "Análisis de gastos (técnico, categoría, mes, año, departamento y más)", custom: true },
    herramientasTecnico: {
      title: "Herramientas entregadas por técnico", headers: ["Técnico", "Herramienta", "Código", "Fecha entrega", "Estado"],
      rows: () => db.assets.filter((a) => a.technicianId).map((a) => [L.techById[a.technicianId]?.name, a.type, a.code, fmtDate(a.deliveryDate), a.status]), noSum: true,
    },
    pendientesDevolucion: {
      title: "Herramientas pendientes de devolución", headers: ["Técnico", "Herramienta", "Código", "Estado técnico"],
      rows: () => db.assets.filter((a) => a.technicianId && L.techById[a.technicianId]?.status !== "Activo").map((a) => [L.techById[a.technicianId]?.name, a.type, a.code, L.techById[a.technicianId]?.status]), noSum: true,
    },
    retiradosConHerramientas: {
      title: "Técnicos retirados con herramientas asignadas", headers: ["Técnico", "Herramienta", "Código"],
      rows: () => db.assets.filter((a) => a.technicianId && L.techById[a.technicianId]?.status === "Retirado").map((a) => [L.techById[a.technicianId]?.name, a.type, a.code]), noSum: true,
    },
    vinipel: { title: "Control de vinipel (tasa de uso)", custom: true },
    stock: { title: "Stock actual de inventario", custom: true },
    asignacion: { title: "Asignación por técnico (servicios, movimientos y tiempo)", custom: true },
    zonasSinCoord: { title: "Zonas sin coordenadas, productos sin tiempo y barrios sin zona", custom: true },
    resumenRutas: { title: "Resumen de rutas del día anterior (PDF por región)", custom: true },
    capacidad: { title: "Capacidad instalada por departamento (técnicos y minutos)", custom: true },
    cierreExtreme: { title: "Cierre en línea (Extreme): cumplimiento del cierre antes de las 5 pm", custom: true },
    csat: { title: "CSAT del cliente (satisfacción por técnico y departamento)", custom: true },
    quejas: { title: "Quejas por incumplimiento (técnico causante, si aplica y % del mes)", custom: true },
    garantias: { title: "Garantías (por técnico, departamento y tendencia, sobre el total de productos armados)", custom: true },
    productividad: { title: "Productividad (minutos por técnico y día frente a la meta de 430)", custom: true },
    malCerrado: { title: "Servicio mal cerrado (por técnico, departamento, causal y tendencia, sobre los cierres de Extreme)", custom: true },
    dimensionamiento: { title: "Dimensionamiento (Tiempo Jamar ÷ 420 = técnicos necesarios, frente a los técnicos solicitados por departamento)", custom: true },
    dimensionamientoMin: { title: "Dimensionamiento en minutos (carga, dimensionamiento solicitado y capacidad Biver con técnicos activos, por departamento y en técnicos)", custom: true },
    diferenciaTiempos: { title: "Diferencia de tiempos (productos con tiempo inferior en Jamar frente al maestro de Biver, por línea, sublínea y producto)", custom: true },
    perfilCarga: { title: "Composición de carga por perfil (Maestro o Aprendiz, por departamento, día, tendencia y producto)", custom: true },
    tecnicoIntegral: { title: "Técnico integral (cierre en línea, garantías, concreción de TV, quejas y CSAT)", custom: true },
    picoplaca: { title: "Pico y placa por día (quién y si tuvo ruta)", custom: true },
    avanceAuditoria: { title: "Cumplimiento (avance de auditoría)", custom: true },
    informeJamar: { title: "Informe de cierre (todas las empresas: resumen, devueltos, pendientes, garantías y primer piso)", custom: true },
    instalaciontv: { title: "Instalación de TV (contactabilidad y concreción)", custom: true },
    descuentosTv: { title: "Descuentos por auditoría de Instalación de TV (los que aplican, por técnico y en detalle)", custom: true },
    gestiones: { title: "Llamadas y gestiones (por día, por proceso y por usuario)", custom: true },
    tableroVentas: { title: "Tablero de ventas y ganancia (productos, instalaciones de TV y descuentos por auditoría)", custom: true },
    armadosInforme: { title: "Informe de armados en almacén", custom: true },
    reporteLeads: { title: "Leads y cotizaciones (gestiones, resultados, valores y tendencias)", custom: true },
    cargueApp: { title: "Cargue a APP de Biver (archivo de los servicios del día para la aplicación)", custom: true },
  };

  const rep = active ? reports[active] : null;
  const rows = rep && !rep.custom ? rep.rows() : [];
  const total = rep && !rep.noSum && !rep.custom ? rows.reduce((s, r) => s + (Number(r[r.length - 1]) || 0), 0) : null;

  return (
    <div>
      {!rep ? <ReportesPanel reports={reports} onAbrir={(key) => { setActive(key); window.scrollTo(0, 0); }} /> : (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <button className="amg-btn amg-volver-reportes" onClick={() => { setActive(null); window.scrollTo(0, 0); }}>← Todos los reportes</button>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{(gruposDe(reports).flatMap((g) => g.items).find((i) => i.key === active) || {}).nombre || rep.title}</div>
        </div>
      )}

      {rep && active === "gastos" && <ReporteGastos db={db} />}
      {rep && active === "vinipel" && <ControlVinipel db={db} />}
      {rep && active === "stock" && <StockActual db={db} />}
      {rep && active === "asignacion" && <ReporteAsignacion db={db} />}
      {rep && active === "zonasSinCoord" && <ReporteZonasSinCoord db={db} ui={ASIGNACION_UI} />}
      {rep && active === "resumenRutas" && <ReporteResumenRutas db={db} ui={ASIGNACION_UI} />}
      {rep && active === "capacidad" && <ReporteCapacidad db={db} ui={ASIGNACION_UI} />}
      {rep && active === "cierreExtreme" && <ReporteCierreExtreme db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "csat" && <ReporteCsat db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "quejas" && <ReporteQuejas db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "garantias" && <ReporteGarantias db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "productividad" && <ReporteProductividad db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "malCerrado" && <ReporteMalCerrado db={db} ui={ASIGNACION_UI} />}
      {rep && active === "dimensionamiento" && <ReporteDimensionamiento db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "diferenciaTiempos" && <ReporteDiferenciaTiempos db={db} ui={ASIGNACION_UI} />}
      {rep && active === "dimensionamientoMin" && <ReporteDimensionamientoMinutos db={db} ui={ASIGNACION_UI} />}
      {rep && active === "perfilCarga" && <ReportePerfilCarga db={db} ui={ASIGNACION_UI} />}
      {rep && active === "tecnicoIntegral" && <ReporteTecnicoIntegral db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "picoplaca" && <ReportePicoPlaca db={db} />}
      {rep && active === "avanceAuditoria" && <ReporteAvance db={db} />}
      {rep && active === "informeJamar" && <ReporteInformeJamar db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "instalaciontv" && <ReporteInstalacionTV db={db} ui={ASIGNACION_UI} session={session} />}
      {rep && active === "gestiones" && <ReporteGestiones db={db} ui={ASIGNACION_UI} />}
      {rep && active === "tableroVentas" && <TableroVentas db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "reporteLeads" && <ReporteLeads ui={ASIGNACION_UI} />}
      {rep && active === "descuentosTv" && <ReporteDescuentosTv ui={ASIGNACION_UI} session={session} technicians={db.technicians} />}
      {rep && active === "armadosInforme" && <ArmadosInforme db={db} session={session} ui={ASIGNACION_UI} />}
      {rep && active === "cargueApp" && <ReporteCargueApp db={db} ui={ASIGNACION_UI} />}

      {rep && !rep.custom && (
        <div className="amg-card" style={{ padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={{ fontWeight: 600 }}>{rep.title}</div>
            <button className="amg-btn" onClick={() => downloadCSV(`${active}.csv`, rep.headers, rows.map((r) => r.map((v) => typeof v === "number" ? v : v)))}><Download size={14} /> Exportar CSV</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <TablaOrdenable className="amg-table">
              <thead><tr>{rep.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === "number" ? "amg-mono" : ""}>{typeof v === "number" ? fmtCOP(v) : (v ?? "-")}</td>)}</tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={rep.headers.length} style={{ color: "var(--text-faint)", textAlign: "center", padding: 16 }}>Sin datos.</td></tr>}
              </tbody>
              {total !== null && <tfoot><tr><td style={{ fontWeight: 700 }}>Total</td>
                {rep.headers.slice(1).map((h, k) => <td key={h} className="amg-mono" style={{ fontWeight: 700, color: "var(--accent)" }}>{fmtCOP(rows.reduce((s, r) => s + (Number(r[k + 1]) || 0), 0))}</td>)}
              </tr></tfoot>}
            </TablaOrdenable>
          </div>
          {rep.note && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>{rep.note}</div>}
        </div>
      )}
      {!rep && <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 10 }}>El histórico individual detallado de cada técnico está disponible en su perfil, dentro del módulo Personal.</div>}
    </div>
  );
}

// Análisis de gastos: reúne en una sola pantalla los reportes de gasto (técnico, categoría, subcategoría, mes, año, usuario, departamento y comparativo mensual).
// Filtros arriba (fechas, categoría, subcategoría, técnico y departamento) y todo se recalcula: tarjetas, gráficos y la tabla de detalle.
// Los gastos son los activos; los insumos entregados a técnicos (valorados al costo promedio de compra) se muestran aparte y solo cuando no se filtra por categoría.
const GASTOS_SIN_TECNICO = "Sin técnico (gasto general)";
const gastosFmtK = (v) => (Math.abs(v) >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${(v / 1000).toFixed(0)}k`);
const GASTOS_TIP = { background: "#F7F1E4", border: "1px solid #E3D8C4" };

function ReporteGastos({ db }) {
  const L = useLookups(db);
  const hoy = todayISO();
  const rangoDe = (p) => {
    const y = Number(hoy.slice(0, 4)), m = Number(hoy.slice(5, 7));
    const iso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    if (p === "mes") return [iso(new Date(y, m - 1, 1)), hoy];
    if (p === "mesAnt") return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m - 1, 0))];
    if (p === "anio") return [`${y}-01-01`, hoy];
    if (p === "12m") return [iso(new Date(y, m - 12, 1)), hoy];
    return ["", ""];
  };
  const [preset, setPreset] = useState("12m");
  const [from, setFrom] = useState(() => rangoDe("12m")[0]);
  const [to, setTo] = useState(() => rangoDe("12m")[1]);
  const [catQ, setCatQ] = useState("");
  const [subQ, setSubQ] = useState("");
  const [techQ, setTechQ] = useState("");
  const [deptQ, setDeptQ] = useState("");
  const [tabla, setTabla] = useState("categoria");
  const aplicarPreset = (p) => { const [a, b] = rangoDe(p); setPreset(p); setFrom(a); setTo(b); };

  const categorias = useMemo(() => [...db.categories].sort((a, b) => a.name.localeCompare(b.name, "es")), [db.categories]);
  const subcategorias = useMemo(() => db.subcategories.filter((s) => !catQ || s.categoryId === catQ).sort((a, b) => a.name.localeCompare(b.name, "es")), [db.subcategories, catQ]);
  const tecnicos = useMemo(() => [...db.technicians].sort((a, b) => a.name.localeCompare(b.name, "es")), [db.technicians]);
  const deptos = useMemo(() => Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es")), [db.technicians]);

  const D = useMemo(() => {
    const enRango = (d) => (!from || (d || "") >= from) && (!to || (d || "") <= to);
    const deptoDe = (id) => (L.techById[id] && L.techById[id].department) || "";
    const okTec = (id) => (!techQ || id === techQ) && (!deptQ || (!!id && deptoDe(id) === deptQ));
    // Una compra distribuida reparte su valor entre departamentos; lo que no se ha enviado sigue como estaba (sin técnico o del técnico del reembolso).
    const nombreDepto = (id) => (id ? deptoDe(id) || "Sin departamento" : GASTOS_SIN_TECNICO);
    const reparto = repartoPorGasto(db);
    const gastos = [];
    db.expenses.filter((e) => e.status === "Activo" && enRango(e.date) && (!catQ || e.categoryId === catQ) && (!subQ || e.subcategoryId === subQ)).forEach((e) => {
      const partes = techQ ? null : reparto[e.id];
      if (!partes) { if (okTec(e.technicianId)) gastos.push(e); return; }
      if (!deptQ) { gastos.push({ ...e, partes }); return; }
      const suyas = partes.filter((p) => (p.depto || (e.technicianId ? deptoDe(e.technicianId) : "")) === deptQ);
      if (suyas.length) gastos.push({ ...e, totalValue: suyas.reduce((s, p) => s + p.valor, 0), partes: suyas });
    });
    const insumos = !catQ && !subQ ? valuedDeliveries(db).filter((m) => enRango(m.date) && okTec(m.technicianId)) : [];
    const suma = (arr, keyFn) => { const m = new Map(); arr.forEach((e) => { const k = keyFn(e); const g = m.get(k) || { k, v: 0, n: 0 }; g.v += e.totalValue; g.n += 1; m.set(k, g); }); return [...m.values()]; };
    const desc = (a, b) => b.v - a.v;
    const total = gastos.reduce((s, e) => s + e.totalValue, 0);
    const totalInsumos = insumos.reduce((s, m) => s + m.value, 0);

    // Por técnico (gastos directos + insumos entregados) y, de ahí, por departamento.
    const tec = new Map();
    const fila = (id) => { const k = id || ""; if (!tec.has(k)) tec.set(k, { id: k, directo: 0, insumos: 0, n: 0 }); return tec.get(k); };
    gastos.forEach((e) => { const f = fila(e.technicianId); f.directo += e.totalValue; f.n += 1; });
    insumos.forEach((m) => { fila(m.technicianId).insumos += m.value; });
    const porTecnico = [...tec.values()].map((f) => ({ ...f, name: f.id ? (L.techById[f.id]?.name || "Técnico eliminado") : GASTOS_SIN_TECNICO, total: f.directo + f.insumos })).sort((a, b) => b.total - a.total);
    const dep = new Map();
    const sumarDepto = (d, campo, valor, n) => {
      const g = dep.get(d) || { name: d, directo: 0, insumos: 0, n: 0, total: 0 };
      g[campo] += valor; g.n += n; g.total += valor; dep.set(d, g);
    };
    gastos.forEach((e) => {
      if (!e.partes) sumarDepto(nombreDepto(e.technicianId), "directo", e.totalValue, 1);
      else e.partes.forEach((p) => sumarDepto(p.depto || nombreDepto(e.technicianId), "directo", p.valor, 1));
    });
    insumos.forEach((m) => sumarDepto(nombreDepto(m.technicianId), "insumos", m.value, 0));
    const porDepto = [...dep.values()].sort((a, b) => b.total - a.total);

    const porCategoria = suma(gastos, (e) => e.categoryId || "").map((g) => ({ name: L.catById[g.k]?.name || "Sin categoría", value: g.v, n: g.n })).sort((a, b) => b.value - a.value);
    const porSub = suma(gastos, (e) => e.subcategoryId || "").map((g) => ({ name: L.subById[g.k]?.name || "Sin subcategoría", cat: L.catById[L.subById[g.k]?.categoryId]?.name || "-", value: g.v, n: g.n })).sort((a, b) => b.value - a.value);
    const porUsuario = suma(gastos, (e) => e.responsibleUserId || "").map((g) => ({ name: L.userById[g.k]?.name || "-", value: g.v, n: g.n })).sort((a, b) => b.value - a.value);
    const porAnio = suma(gastos, (e) => yearOf(e.date) || "Sin fecha").sort((a, b) => String(a.k).localeCompare(String(b.k))).map((g) => ({ name: g.k, value: g.v, n: g.n }));

    // Meses del rango (los meses sin gasto salen en cero, para ver la tendencia completa).
    const mesMap = new Map(suma(gastos, (e) => monthKey(e.date)).map((g) => [g.k, g]));
    const fechas = gastos.map((e) => e.date).filter(Boolean).sort();
    const ini = (from || fechas[0] || "").slice(0, 7), fin = (to || fechas[fechas.length - 1] || "").slice(0, 7);
    const meses = [];
    if (ini && fin && ini <= fin) {
      let [yy, mm] = ini.split("-").map(Number);
      while (meses.length < 120) { const k = `${yy}-${pad2(mm)}`; if (k > fin) break; meses.push(k); mm += 1; if (mm > 12) { mm = 1; yy += 1; } }
    }
    const porMes = meses.map((k) => ({ key: k, name: monthLabel(k), value: (mesMap.get(k) || { v: 0 }).v, n: (mesMap.get(k) || { n: 0 }).n }));
    const mesTop = porMes.reduce((a, b) => (b.value > (a ? a.value : -1) ? b : a), null);
    return { gastos, total, totalInsumos, porTecnico, porDepto, porCategoria, porSub, porUsuario, porAnio, porMes, mesTop, promedioMes: porMes.length ? total / porMes.length : total };
  }, [db, L, from, to, catQ, subQ, techQ, deptQ]);

  // Tablas de detalle (una por reporte original). fmt: txt | int | cop | pct
  const TABLAS = useMemo(() => {
    const pct = (v, s) => (s ? Math.round((v / s) * 1000) / 10 : 0);
    const conPct = (rows, idx) => { const s = rows.reduce((a, r) => a + r[idx], 0); return rows.map((r) => [...r, pct(r[idx], s)]); };
    return {
      categoria: { label: "Categoría", headers: ["Categoría", "Registros", "Total", "% del total"], fmt: ["txt", "int", "cop", "pct"], rows: conPct(D.porCategoria.map((c) => [c.name, c.n, c.value]), 2) },
      subcategoria: { label: "Subcategoría", headers: ["Categoría", "Subcategoría", "Registros", "Total", "% del total"], fmt: ["txt", "txt", "int", "cop", "pct"], rows: conPct(D.porSub.map((c) => [c.cat, c.name, c.n, c.value]), 3) },
      tecnico: {
        label: "Técnico", headers: ["Técnico", "Gastos directos", "Insumos entregados", "Total", "% del total"], fmt: ["txt", "cop", "cop", "cop", "pct"],
        rows: conPct(D.porTecnico.map((c) => [c.name, c.directo, c.insumos, c.total]), 3),
        note: "Los insumos entregados (ej. Vinipel) se valoran con el costo promedio de sus compras. La compra sigue siendo un gasto general, por eso el total de esta tabla no coincide con el total de gastos.",
      },
      departamento: {
        label: "Departamento", headers: ["Departamento", "Gastos directos", "Insumos entregados", "Total", "% del total"], fmt: ["txt", "cop", "cop", "cop", "pct"],
        rows: conPct(D.porDepto.map((c) => [c.name, c.directo, c.insumos, c.total]), 3),
        note: "El departamento sale de la ficha del técnico. Incluye los gastos directos y los insumos entregados a sus técnicos; las compras de insumos distribuidas (botón Distribuir) van al departamento al que se enviaron, y los demás gastos sin técnico quedan en \"Sin técnico (gasto general)\".",
      },
      mes: {
        label: "Mes (comparativo)", headers: ["Mes", "Registros", "Total", "Variación vs mes anterior", "% del total"], fmt: ["txt", "int", "cop", "pct", "pct"],
        rows: D.porMes.map((c, i) => [c.name, c.n, c.value, i > 0 && D.porMes[i - 1].value > 0 ? Math.round(((c.value - D.porMes[i - 1].value) / D.porMes[i - 1].value) * 1000) / 10 : null, pct(c.value, D.total)]),
      },
      anio: { label: "Año", headers: ["Año", "Registros", "Total", "% del total"], fmt: ["txt", "int", "cop", "pct"], rows: conPct(D.porAnio.map((c) => [c.name, c.n, c.value]), 2) },
      usuario: { label: "Usuario responsable", headers: ["Usuario", "Registros", "Total", "% del total"], fmt: ["txt", "int", "cop", "pct"], rows: conPct(D.porUsuario.map((c) => [c.name, c.n, c.value]), 2) },
    };
  }, [D]);

  const T = TABLAS[tabla];
  const celda = (v, f) => (v === null || v === undefined ? "-" : f === "cop" ? fmtCOP(v) : f === "int" ? fmtNum(v) : f === "pct" ? `${v.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : v);
  const totales = T.fmt.map((f, j) => (j === 0 ? "Total" : f === "cop" || f === "int" ? T.rows.reduce((s, r) => s + (Number(r[j]) || 0), 0) : f === "pct" && T.headers[j] === "% del total" ? 100 : null));
  const hayFiltros = !!(catQ || subQ || techQ || deptQ);
  const sinDatos = D.gastos.length === 0;
  const topTec = D.porTecnico.find((t) => t.id);

  return (
    <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
      <div style={{ fontWeight: 600, marginBottom: 10 }}>Análisis de gastos</div>

      {/* Filtros */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 8 }}>
        {[["mes", "Este mes"], ["mesAnt", "Mes anterior"], ["anio", "Este año"], ["12m", "Últimos 12 meses"], ["todo", "Todo"]].map(([k, t]) => (
          <button key={k} className="amg-btn" style={preset === k ? { borderColor: "var(--accent)", color: "var(--accent)", fontWeight: 600 } : undefined} onClick={() => aplicarPreset(k)}>{t}</button>
        ))}
        <input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => { setFrom(e.target.value); setPreset(""); }} title="Desde" />
        <input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => { setTo(e.target.value); setPreset(""); }} title="Hasta" />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 14 }}>
        <select className="amg-select" style={{ width: 200 }} value={catQ} onChange={(e) => { setCatQ(e.target.value); setSubQ(""); }}>
          <option value="">Todas las categorías</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="amg-select" style={{ width: 200 }} value={subQ} onChange={(e) => setSubQ(e.target.value)}>
          <option value="">Todas las subcategorías</option>{subcategorias.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="amg-select" style={{ width: 200 }} value={techQ} onChange={(e) => setTechQ(e.target.value)}>
          <option value="">Todos los técnicos</option>{tecnicos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="amg-select" style={{ width: 200 }} value={deptQ} onChange={(e) => setDeptQ(e.target.value)}>
          <option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        {hayFiltros && <button className="amg-btn" onClick={() => { setCatQ(""); setSubQ(""); setTechQ(""); setDeptQ(""); }}><X size={14} /> Quitar filtros</button>}
      </div>

      {/* Tarjetas */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px,1fr))", gap: 12, marginBottom: 14 }}>
        <StatCard label="Total gastos" value={fmtCOP(D.total)} sub={`${fmtNum(D.gastos.length)} registros`} accent />
        <StatCard label="Promedio por mes" value={fmtCOP(D.promedioMes)} sub={`${D.porMes.length} mes${D.porMes.length === 1 ? "" : "es"} en el rango`} />
        <StatCard label="Mes de mayor gasto" value={D.mesTop && D.mesTop.value > 0 ? D.mesTop.name : "-"} sub={D.mesTop && D.mesTop.value > 0 ? fmtCOP(D.mesTop.value) : ""} />
        <StatCard label="Categoría con mayor gasto" value={D.porCategoria[0] ? D.porCategoria[0].name : "-"} sub={D.porCategoria[0] ? fmtCOP(D.porCategoria[0].value) : ""} />
        <StatCard label="Técnico con mayor gasto" value={topTec ? topTec.name : "-"} sub={topTec ? fmtCOP(topTec.total) : ""} />
        {D.totalInsumos > 0 && <StatCard label="Insumos entregados" value={fmtCOP(D.totalInsumos)} sub="valorados al costo promedio; no suman al total" />}
      </div>

      {sinDatos ? (
        <div style={{ textAlign: "center", color: "var(--text-faint)", padding: 24 }}>No hay gastos con esos filtros.</div>
      ) : (
        <>
          {/* Gráficos */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: 14, marginBottom: 16 }}>
            <ChartPanel title="Gasto por mes">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={D.porMes}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="name" tick={{ fill: "#6B5D4D", fontSize: 11 }} /><YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} />
                  <Bar dataKey="value" name="Gasto" fill="#D98D34" radius={[3, 3, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Tendencia del gasto">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={D.porMes}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="name" tick={{ fill: "#6B5D4D", fontSize: 11 }} /><YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} />
                  <Line type="monotone" dataKey="value" name="Gasto" stroke="#4C7EC9" strokeWidth={2} dot={{ r: 3 }} /></LineChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Participación por categoría">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart><Pie data={D.porCategoria} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label={(e) => `${recortar(e.name, 16)} ${(e.percent * 100).toFixed(0)}%`} labelLine={false}>
                  {D.porCategoria.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie><Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} /></PieChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Top 10 subcategorías">
              <ResponsiveContainer width="100%" height={Math.max(200, Math.min(10, D.porSub.length) * 26 + 40)}>
                <BarChart data={D.porSub.slice(0, 10)} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis type="number" tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} /><YAxis type="category" dataKey="name" width={150} tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => recortar(v, 24)} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} />
                  <Bar dataKey="value" name="Gasto" fill="#A9744F" radius={[0, 3, 3, 0]} /></BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Gasto por departamento">
              <ResponsiveContainer width="100%" height={Math.max(200, Math.min(10, D.porDepto.length) * 30 + 50)}>
                <BarChart data={D.porDepto.slice(0, 10)} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis type="number" tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} /><YAxis type="category" dataKey="name" width={150} tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => recortar(v, 24)} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} /><Legend />
                  <Bar dataKey="directo" name="Gastos directos" stackId="a" fill="#3F9D6E" /><Bar dataKey="insumos" name="Insumos entregados" stackId="a" fill="#4FB8AE" radius={[0, 3, 3, 0]} /></BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Top 10 técnicos">
              <ResponsiveContainer width="100%" height={Math.max(200, Math.min(10, D.porTecnico.length) * 26 + 50)}>
                <BarChart data={D.porTecnico.slice(0, 10)} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis type="number" tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} /><YAxis type="category" dataKey="name" width={150} tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => recortar(v, 24)} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} /><Legend />
                  <Bar dataKey="directo" name="Gastos directos" stackId="a" fill="#D98D34" /><Bar dataKey="insumos" name="Insumos entregados" stackId="a" fill="#E0B84B" radius={[0, 3, 3, 0]} /></BarChart>
              </ResponsiveContainer>
            </ChartPanel>
            {D.porAnio.length > 1 && (
              <ChartPanel title="Gasto por año">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={D.porAnio}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis dataKey="name" tick={{ fill: "#6B5D4D", fontSize: 11 }} /><YAxis tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} />
                    <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} />
                    <Bar dataKey="value" name="Gasto" fill="#4C7EC9" radius={[3, 3, 0, 0]} /></BarChart>
                </ResponsiveContainer>
              </ChartPanel>
            )}
            <ChartPanel title="Top 10 usuarios responsables">
              <ResponsiveContainer width="100%" height={Math.max(180, Math.min(10, D.porUsuario.length) * 26 + 50)}>
                <BarChart data={D.porUsuario.slice(0, 10)} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" /><XAxis type="number" tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={gastosFmtK} /><YAxis type="category" dataKey="name" width={150} tick={{ fill: "#6B5D4D", fontSize: 10 }} tickFormatter={(v) => recortar(v, 24)} />
                  <Tooltip formatter={(v) => fmtCOP(v)} contentStyle={GASTOS_TIP} />
                  <Bar dataKey="value" name="Gasto" fill="#6B5D4D" radius={[0, 3, 3, 0]} /></BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>

          {/* Tabla de detalle */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <div style={{ fontWeight: 600, marginRight: 4 }}>Detalle por:</div>
            {Object.entries(TABLAS).map(([k, t]) => (
              <button key={k} className="amg-btn" style={tabla === k ? { borderColor: "var(--accent)", color: "var(--accent)", fontWeight: 600 } : undefined} onClick={() => setTabla(k)}>{t.label}</button>
            ))}
            <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={() => downloadCSV(`gastos_por_${tabla}.csv`, T.headers, T.rows)}><Download size={14} /> Exportar CSV</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <TablaOrdenable className="amg-table">
              <thead><tr>{T.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {T.rows.map((r, i) => (
                  <tr key={i}>{r.map((v, j) => <td key={j} className={T.fmt[j] === "txt" ? "" : "amg-mono"}>{celda(v, T.fmt[j])}</td>)}</tr>
                ))}
                {T.rows.length === 0 && <tr><td colSpan={T.headers.length} style={{ color: "var(--text-faint)", textAlign: "center", padding: 16 }}>Sin datos.</td></tr>}
              </tbody>
              {T.rows.length > 0 && tabla !== "mes" && (
                <tfoot><tr>{totales.map((v, j) => <td key={j} className={j ? "amg-mono" : ""} style={{ fontWeight: 700, color: j ? "var(--accent)" : undefined }}>{v === null ? "" : celda(v, j === 0 ? "txt" : T.fmt[j])}</td>)}</tr></tfoot>
              )}
            </TablaOrdenable>
          </div>
          {T.note && <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>{T.note}</div>}
        </>
      )}
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 10 }}>Solo gastos activos (los anulados no cuentan). Todo se recalcula con los filtros de arriba. Con filtro de categoría o subcategoría no se incluyen los insumos entregados, porque no pertenecen a una categoría.</div>
    </div>
  );
}

// Avance de auditoría tiene dos pantallas: el cumplimiento y el mapa de calor de cierres por hora (hora fin de trabajo de Extreme).
function ReporteAvance({ db }) {
  const [pantalla, setPantalla] = useState("cumplimiento");
  const zona = useZonaCoord(db);
  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {[["cumplimiento", "Cumplimiento"], ["horas", "Cierres por hora"]].map(([k, t]) => <button key={k} type="button" className={`amg-btn amg-avance-pantalla ${pantalla === k ? "primary" : ""}`} onClick={() => setPantalla(k)}>{t}</button>)}
      </div>
      {pantalla === "cumplimiento" ? <ReporteAvanceAuditoria db={db} /> : <AvanceCierresPorHora db={db} ui={ASIGNACION_UI} coordDe={zona.coordDe} coordVersion={zona.nombres} />}
    </>
  );
}

// Avance de la auditoría: de todos los productos del día, cuántos ya tienen "Causal auditada".
// Suma el día en curso (lo enviado a Carga y no finalizado) y los días ya finalizados (histórico).
// Se puede ver por departamento, por coordinador, por ambos o por técnico.
function ReporteAvanceAuditoria({ db }) {
  const hoy = todayISO();
  const [from, setFrom] = useState(hoy);
  const [to, setTo] = useState(hoy);
  const [vista, setVista] = useState("depto");
  const [byDay, setByDay] = useState(false);
  const [coordQ, setCoordQ] = useState(""); // "" = todos los coordinadores
  const [deptoQ, setDeptoQ] = useState(""); // "" = todos los departamentos
  const [empresaQ, setEmpresaQ] = useState(""); // "" = todas las empresas (Jamar, Tugo, particulares...)
  // Con qué se mide el cumplimiento: "auditoria" = la causal auditada (si no hay, la de Extreme) · "extreme" = solo la causal que reportó Extreme (se ignora lo auditado): el avance de lo cerrado por Extreme.
  const [medirPor, setMedirPor] = useState("auditoria");
  const [regionInfo, setRegionInfo] = useState(null);
  const [hist, setHist] = useState([]);
  const [error, setError] = useState("");
  const zona = useZonaCoord(db); // coordinador de cada departamento (Maestros → Coordinadores)
  useEffect(() => { let alive = true; loadRegionInfo().then((r) => { if (alive) setRegionInfo(r); }).catch(() => {}); return () => { alive = false; }; }, []);
  useEffect(() => {
    let alive = true;
    setError("");
    fetchHistory({ from, to }).then((r) => { if (alive) setHist(r); }).catch((e) => { if (alive) { setHist([]); setError(`${e.message}. Si es la primera vez, falta correr el SQL del histórico (sql/18) en Supabase.`); } });
    return () => { alive = false; };
  }, [from, to]);

  const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
  const bonito = (d) => (d ? (DEPARTAMENTOS_CO.find((x) => plain(x) === plain(d) || plain(x).replace(/^LA /, "") === plain(d)) || d.charAt(0) + d.slice(1).toLowerCase()) : "Sin departamento");
  const { filas, total, coords, deptos, empresas } = useMemo(() => {
    const gestionDePend = gestionDeCausal(db.causales); // la gestión de cada causal sale de Maestros → Causales
    const techById = Object.fromEntries(db.technicians.map((t) => [t.id, t]));
    const activos = (db.services || []).filter((s) => s.servicioExterno && !s.finalizedAt && (s.estadoGestion || "Realizado") !== "Pendiente" && (!from || s.date >= from) && (!to || s.date <= to));
    // Un registro que ya quedó en el histórico (mismo día y mismo registro de servicio) no se cuenta otra vez aunque siga en Carga sin marcar como finalizado.
    const enHistorico = new Set(hist.map((r) => `${r.day}|${r.service_id}`));
    const snap = buildSnapshot(activos, db.technicians, () => null, { id: null }).filter((r) => !enHistorico.has(`${r.day}|${r.service_id}`));
    const m = new Map();
    const coordsSet = new Set();
    const deptosSet = new Set();
    const empresasSet = new Set();
    // Empresa de cada producto: la del CSV guardado al cerrar el día, la del registro de servicio, la del almacén; si no, JAMAR (empresa por defecto).
    const svcById = new Map((db.services || []).map((s) => [s.id, s]));
    // enCurso = el producto sigue en Carga (día sin finalizar): aún no está en el Histórico de asignación.
    [...hist.map((r) => [r, false]), ...snap.map((r) => [r, true])].forEach(([r, enCurso]) => {
      const t = techById[r.technician_id];
      const empresa = empresaDeFila(r, svcById, regionInfo ? regionInfo.empresaDe : undefined);
      empresasSet.add(empresa);
      if (empresaQ && empresa !== empresaQ) return;
      const depto = bonito(r.departamento || (t && t.department));
      // El coordinador sale del DEPARTAMENTO del registro (Maestros → Coordinadores), igual que en el CSV de Carga: así también cuentan los productos sin técnico o con un técnico que no está en Personal.
      // Solo si el departamento no tiene coordinador se usa el de la ficha del técnico en Personal.
      const coord = zona.coordDe(r.departamento || (t && t.department) || "") || (t && t.coordinator) || "Sin coordinador";
      coordsSet.add(coord);
      deptosSet.add(depto);
      if (coordQ && coord !== coordQ) return;
      if (deptoQ && depto !== deptoQ) return;
      // Vista por técnico: una fila por técnico (con su departamento y coordinador de referencia, los de su primer registro en el rango).
      const porTec = vista === "tecnico";
      const tecnico = r.technician_name || (t && t.name) || "Sin técnico";
      const k = porTec ? `${byDay ? r.day : ""}|${r.technician_id || tecnico}` : `${byDay ? r.day : ""}|${vista !== "coord" ? depto : ""}|${vista !== "depto" ? coord : ""}`;
      const g = m.get(k) || { day: byDay ? r.day : "", tec: porTec ? tecnico : "", depto: vista !== "coord" ? depto : "", coord: vista !== "depto" ? coord : "", total: 0, cumplidos: 0, pendCausal: 0, sinCausal: 0, auditados: 0, pendEnCurso: 0, totalEnCurso: 0, conExtreme: 0, cumplAud: 0, cumplExt: 0 };
      const q = Number(r.quantity) || 1;
      g.total += q;
      if (enCurso) g.totalEnCurso += q;
      // Lo que se finalizó sin auditar queda en el histórico con la causal auditada PENDIENTE: sigue contando como por auditar.
      if (r.causal_auditada && (enCurso || plain(r.causal_auditada) !== "PENDIENTE")) g.auditados += q;
      if (r.causal_extreme) g.conExtreme += q; // productos para los que Extreme ya reportó una causal
      // Pendiente = el producto tiene la causal PENDIENTE o todavía no tiene causal; el estado de la gestión no cuenta. Con cualquier otra causal (hecho, cliente cancela, dirección errada...) el producto está cerrado y cumple.
      // Medido por Auditoría: la causal auditada (si no hay, la de Extreme). Medido por Extreme: solo la que reportó Extreme (lo auditado no cuenta). Las dos medidas se calculan siempre, para compararlas.
      const cumple = (c) => !!c && gestionDePend(c) !== "Pendiente";
      const causalAud = r.causal_auditada || r.causal_extreme, causalExt = r.causal_extreme;
      if (cumple(causalAud)) g.cumplAud += q;
      if (cumple(causalExt)) g.cumplExt += q;
      const causal = medirPor === "extreme" ? causalExt : causalAud;
      if (!causal) g.sinCausal += q;
      else if (gestionDePend(causal) === "Pendiente") g.pendCausal += q;
      else g.cumplidos += q;
      if (enCurso && (!causal || gestionDePend(causal) === "Pendiente")) g.pendEnCurso += q;
      m.set(k, g);
    });
    const filas = [...m.values()].sort((a, b) => b.day.localeCompare(a.day) || a.depto.localeCompare(b.depto, "es") || a.coord.localeCompare(b.coord, "es") || a.tec.localeCompare(b.tec, "es"));
    return { filas, total: filas.reduce((a, g) => ({ total: a.total + g.total, cumplidos: a.cumplidos + g.cumplidos, pendCausal: a.pendCausal + g.pendCausal, sinCausal: a.sinCausal + g.sinCausal, auditados: a.auditados + g.auditados, pendEnCurso: a.pendEnCurso + g.pendEnCurso, totalEnCurso: a.totalEnCurso + g.totalEnCurso, conExtreme: a.conExtreme + g.conExtreme, cumplAud: a.cumplAud + g.cumplAud, cumplExt: a.cumplExt + g.cumplExt }), { total: 0, cumplidos: 0, pendCausal: 0, sinCausal: 0, auditados: 0, pendEnCurso: 0, totalEnCurso: 0, conExtreme: 0, cumplAud: 0, cumplExt: 0 }), coords: [...coordsSet].sort((a, b) => a.localeCompare(b, "es")), deptos: [...deptosSet].sort((a, b) => a.localeCompare(b, "es")), empresas: [...empresasSet].sort((a, b) => a.localeCompare(b, "es")) };
  }, [db.services, db.technicians, db.causales, hist, from, to, vista, byDay, coordQ, deptoQ, empresaQ, medirPor, regionInfo, zona.nombres]);

  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  // Cumplimiento con un decimal (290 de 292 = 99,3 %).
  const pct1 = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const txt1 = (n) => n.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const porExtreme = medirPor === "extreme";
  // El avance de lo auditado se trunca (no se redondea): no dice 100 % mientras falte un producto.
  const pctAud = (g) => (g.total ? Math.floor((g.auditados / g.total) * 1000) / 10 : 0);
  const celdaAud = (g, fuerte) => {
    const faltan = g.total - g.auditados;
    return (
      <td className="amg-avance-auditado" data-valor={txt1(pctAud(g))}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, height: 8, background: "var(--panel-2)", borderRadius: 4 }}><div style={{ width: `${Math.min(100, pctAud(g))}%`, height: "100%", borderRadius: 4, background: faltan ? "var(--accent)" : "var(--green)" }} /></div>
          <span className="amg-mono" style={{ fontSize: 12, width: 52, textAlign: "right", fontWeight: fuerte ? 700 : 400 }}>{txt1(pctAud(g))}%</span>
        </div>
        <div style={{ fontSize: 10.5, marginTop: 2, fontWeight: 400, color: faltan ? "var(--red)" : "var(--green)" }}>{faltan ? (faltan === 1 ? "falta 1 por auditar" : `faltan ${faltan.toLocaleString("es-CO")} por auditar`) : "todo auditado"}</div>
      </td>
    );
  };
  const exportCSV = () => downloadCSV(porExtreme ? "cumplimiento_extreme.csv" : "cumplimiento.csv",
    [...(byDay ? ["Fecha"] : []), ...(vista === "tecnico" ? ["Técnico"] : []), ...(vista !== "coord" ? ["Departamento"] : []), ...(vista !== "depto" ? ["Coordinador"] : []), "Total productos", "Cumplidos", "Pendientes", "% cumplimiento", "Auditados", "Por auditar", "% auditado", "Con causal de Extreme", "Medido por"],
    filas.map((g) => [...(byDay ? [fmtDate(g.day)] : []), ...(vista === "tecnico" ? [g.tec] : []), ...(vista !== "coord" ? [g.depto] : []), ...(vista !== "depto" ? [g.coord] : []), g.total, g.cumplidos, g.total - g.cumplidos, `${txt1(pct1(g.cumplidos, g.total))}%`, g.auditados, g.total - g.auditados, `${txt1(pctAud(g))}%`, g.conExtreme, porExtreme ? "Extreme" : "Auditoría"]));
  const cols = (byDay ? 1 : 0) + (vista === "tecnico" ? 1 : 0) + (vista !== "coord" ? 1 : 0) + (vista !== "depto" ? 1 : 0);

  return (
    <div className="amg-card" style={{ padding: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontWeight: 600 }}>Cumplimiento</div>
        <select className="amg-select" style={{ width: 215 }} value={medirPor} title="Auditoría: cuenta la causal auditada (si no hay, la de Extreme). Extreme: cuenta solo la causal que reportó Extreme, para ver el avance de lo cerrado por Extreme sin importar lo auditado." onChange={(e) => setMedirPor(e.target.value)}>
          <option value="auditoria">Medir por: Auditoría</option><option value="extreme">Medir por: Extreme</option>
        </select>
        <input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        <select className="amg-select" style={{ width: 230 }} value={vista} onChange={(e) => setVista(e.target.value)}>
          <option value="depto">Por departamento</option><option value="coord">Por coordinador</option><option value="ambos">Por departamento y coordinador</option><option value="tecnico">Por técnico</option>
        </select>
        <select className="amg-select" style={{ width: 200 }} value={deptoQ} onChange={(e) => setDeptoQ(e.target.value)}>
          <option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d} value={d}>{d}</option>)}{deptoQ && !deptos.includes(deptoQ) && <option value={deptoQ}>{deptoQ}</option>}
        </select>
        <select className="amg-select" style={{ width: 170 }} value={empresaQ} onChange={(e) => setEmpresaQ(e.target.value)}>
          <option value="">Todas las empresas</option>{empresas.map((e) => <option key={e} value={e}>{e}</option>)}{empresaQ && !empresas.includes(empresaQ) && <option value={empresaQ}>{empresaQ}</option>}
        </select>
        <select className="amg-select" style={{ width: 200 }} value={coordQ} onChange={(e) => setCoordQ(e.target.value)}>
          <option value="">Todos los coordinadores</option>{coords.map((c) => <option key={c} value={c}>{c}</option>)}{coordQ && !coords.includes(coordQ) && <option value={coordQ}>{coordQ}</option>}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}><input type="checkbox" checked={byDay} onChange={(e) => setByDay(e.target.checked)} /> Separar por día</label>
        <button className="amg-btn" onClick={() => { const d = new Date(`${hoy}T12:00:00`); d.setDate(d.getDate() - 1); const y = d.toISOString().slice(0, 10); setFrom(y); setTo(y); }}>Ayer</button>
        <button className="amg-btn" onClick={() => { setFrom(hoy); setTo(hoy); }}>Hoy</button>
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 12 }}>
        <StatCard label="Total productos" value={total.total.toLocaleString("es-CO")} />
        <StatCard label="Cumplidos" value={total.cumplidos.toLocaleString("es-CO")} accent />
        <StatCard label="Pendientes" value={(total.total - total.cumplidos).toLocaleString("es-CO")} sub={`${total.pendCausal} con causal PENDIENTE · ${total.sinCausal} sin causal${porExtreme ? " de Extreme" : ""}${total.pendEnCurso ? ` · ${total.pendEnCurso} son de días sin finalizar (aún en Carga, no están en el Histórico)` : ""}`} />
        <StatCard label={porExtreme ? "Cumplimiento (cerrado por Extreme)" : "Cumplimiento"} value={`${txt1(pct1(total.cumplidos, total.total))}%`} sub={`Según ${porExtreme ? "Auditoría" : "Extreme"}: ${txt1(pct1(porExtreme ? total.cumplAud : total.cumplExt, total.total))}% (${(porExtreme ? total.cumplAud : total.cumplExt).toLocaleString("es-CO")} cumplidos)`} />
        <StatCard label="Con causal auditada" value={total.auditados.toLocaleString("es-CO")} sub={`${txt1(pctAud(total))}% auditado${total.total > total.auditados ? ` · faltan ${(total.total - total.auditados).toLocaleString("es-CO")}` : ""}`} />
        <StatCard label="Con causal de Extreme" value={total.conExtreme.toLocaleString("es-CO")} sub={`${pct(total.conExtreme, total.total)}% con resultado de Extreme`} />
      </div>
      <div style={{ overflowX: "auto" }}>
        <TablaOrdenable className="amg-table">
          <thead><tr>{byDay && <th>Fecha</th>}{vista === "tecnico" && <th>Técnico</th>}{vista !== "coord" && <th>Departamento</th>}{vista !== "depto" && <th>Coordinador</th>}<th>Total productos</th><th>Cumplidos</th><th>Pendientes</th><th style={{ minWidth: 180 }}>% cumplimiento{porExtreme ? " (Extreme)" : ""}</th><th>Auditados</th><th style={{ minWidth: 180 }} title="Productos con causal auditada sobre el total de productos">% auditado</th><th title="Productos para los que Extreme ya reportó una causal">Con causal Extreme</th></tr></thead>
          <tbody>
            {filas.map((g) => (
              <tr key={`${g.day}|${g.tec}|${g.depto}|${g.coord}`}>
                {byDay && <td className="amg-mono">{fmtDate(g.day)}</td>}{vista === "tecnico" && <td>{g.tec}</td>}{vista !== "coord" && <td>{g.depto}</td>}{vista !== "depto" && <td>{g.coord}</td>}
                <td className="amg-mono">{g.total}{g.totalEnCurso > 0 && <div title="Productos que siguen en Carga (el día no se ha finalizado o se agregaron después): no están en el Histórico de asignación" style={{ fontSize: 10.5, color: "var(--text-faint)" }}>{g.totalEnCurso} en Carga sin finalizar</div>}</td><td className="amg-mono" style={{ color: "var(--green)" }}>{g.cumplidos}</td><td className="amg-mono" style={{ color: g.total - g.cumplidos ? "var(--red)" : undefined }}>{g.total - g.cumplidos}</td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1, height: 8, background: "var(--panel-2)", borderRadius: 4 }}><div style={{ width: `${Math.min(100, pct1(g.cumplidos, g.total))}%`, height: "100%", borderRadius: 4, background: pct1(g.cumplidos, g.total) >= 100 ? "var(--green)" : "var(--accent)" }} /></div>
                    <span className="amg-mono" style={{ fontSize: 12, width: 52, textAlign: "right" }}>{txt1(pct1(g.cumplidos, g.total))}%</span>
                  </div>
                </td>
                <td className="amg-mono">{g.auditados}</td>{celdaAud(g)}<td className="amg-mono">{g.conExtreme}</td>
              </tr>
            ))}
            {filas.length === 0 && <tr><td colSpan={cols + 7} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{error || "No hay productos para esas fechas. Aquí entra lo enviado desde Asignación (día en curso) y los días ya finalizados."}</td></tr>}
          </tbody>
          {filas.length > 0 && (
            <tfoot><tr><td colSpan={cols || 1} style={{ fontWeight: 700 }}>Total</td>
              <td className="amg-mono" style={{ fontWeight: 700 }}>{total.total}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{total.cumplidos}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{total.total - total.cumplidos}</td>
              <td className="amg-mono" style={{ fontWeight: 700 }}>{txt1(pct1(total.cumplidos, total.total))}%</td><td className="amg-mono" style={{ fontWeight: 700 }}>{total.auditados}</td>{celdaAud(total, true)}<td className="amg-mono" style={{ fontWeight: 700 }}>{total.conExtreme}</td></tr></tfoot>
          )}
        </TablaOrdenable>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Cumplimiento = productos cumplidos ÷ total de productos (se cuenta por producto, no por servicio), con un decimal. {porExtreme ? <><b>Medido por Extreme:</b> cumplido = el producto tiene una causal reportada por Extreme distinta de PENDIENTE (lo auditado no cuenta); pendiente = Extreme reportó PENDIENTE o todavía no ha reportado nada de ese producto.</> : <><b>Medido por Auditoría:</b> cumplido = el producto tiene una causal (la auditada; si no hay, la de Extreme) distinta de PENDIENTE; pendiente = tiene la causal PENDIENTE o todavía no tiene causal.</>} El estado de la gestión no cuenta; lo pendiente es lo que descuenta. La tarjeta de cumplimiento muestra también el otro resultado para compararlos. Auditados = productos que ya tienen "Causal auditada"; % auditado = auditados ÷ total de productos (lo que se finalizó sin auditar, con causal PENDIENTE, cuenta como por auditar). Total = todos los productos enviados desde Asignación para esa fecha. El coordinador sale del departamento del producto (Maestros → Coordinadores); si el departamento no tiene, de la ficha del técnico en Personal. La empresa sale del CSV con que se cargó el servicio (columna EMPRESA); si no la trae, se cuenta como JAMAR.</div>
    </div>
  );
}

// Resumen de lo asignado por técnico: días ya finalizados (histórico) + el día en curso (lo enviado a Carga y no finalizado).
// Pico y placa por día: quién tiene pico y placa ese día (según el día guardado en su ficha de Personal) Y trabajó en una ciudad con
// restricción. En Atlántico aplica a todos los municipios menos Barranquilla (ej. Soledad sí); en Antioquia, Bolívar y Santander,
// a las ciudades de los criterios de asignación. La ruta sale de lo asignado ese día: histórico de Asignación + lo enviado a Carga sin finalizar.
function ReportePicoPlaca({ db }) {
  const hoy = todayISO();
  const sumar = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const [from, setFrom] = useState(hoy);
  const [to, setTo] = useState(hoy);
  const [depto, setDepto] = useState("");
  const [soloMoto, setSoloMoto] = useState(false);
  const [verTodos, setVerTodos] = useState(false); // incluye a los que no trabajaron en una ciudad con pico y placa
  const [pagaCon, setPagaCon] = useState("con"); // "con": auxilio al que trabajó en ciudad con pico y placa · "sin": al que no tuvo ruta
  const [hist, setHist] = useState([]);
  const [almacen, setAlmacen] = useState([]); // armados en almacén del rango (quién armó en almacén cada día)
  const [rules, setRules] = useState(DEFAULT_ASIG_RULES);
  const [auxCfg, setAuxCfg] = useState(AUXILIO_DEFAULT);
  const [error, setError] = useState("");
  const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
  const DIAS = ["DOMINGO", "LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO"];
  const deptos = useMemo(() => Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort(), [db.technicians]);

  useEffect(() => { loadAsignacionRules().then(setRules).catch(() => {}); loadAuxilio().then(setAuxCfg).catch(() => {}); }, []);
  useEffect(() => {
    let alive = true;
    setError("");
    fetchHistory({ from, to }).then((r) => { if (alive) setHist(r); }).catch((e) => { if (alive) setError(`${e.message}. Si es la primera vez, falta correr el SQL del histórico (sql/18) en Supabase.`); });
    cargarArmadosAlmacen({ from, to }).then((r) => { if (alive) setAlmacen(r); }).catch(() => { if (alive) setAlmacen([]); });
    return () => { alive = false; };
  }, [from, to]);

  const rows = useMemo(() => {
    // El cálculo (rutas por día, ciudades con pico y placa y valor del auxilio) está en lib/picoPlaca.js: lo comparte el pago de viáticos.
    const out = calcularPicoPlaca({ hist, services: db.services, technicians: db.technicians, from, to, depto, soloMoto, rules, auxCfg, almacen });
    return out.filter((r) => verTodos || r.estado === "pyp" || r.estado === "almacen")
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.depto.localeCompare(b.depto, "es") || a.nombre.localeCompare(b.nombre, "es"));
  }, [hist, db.services, db.technicians, from, to, depto, soloMoto, verTodos, rules, auxCfg, almacen]);

  const ESTADO_TXT = { pyp: ["Ruta en ciudad con pico y placa", "red"], almacen: ["Armó en almacén (se paga al día siguiente)", "blue"], otra: ["Ruta en ciudad sin pico y placa", "green"], sin: ["Sin ruta", "gray"] };
  const auxilio = (r) => r.estado === "almacen" || (pagaCon === "con" ? r.estado === "pyp" : r.estado === "sin");
  const nPyP = rows.filter((r) => r.estado === "pyp").length;
  const pagan = rows.filter(auxilio);
  const totalAux = pagan.reduce((s, r) => s + (r.valor || 0), 0);
  const sinValor = pagan.filter((r) => r.valor === null).length;
  const money = (v) => (v === null || v === undefined ? "-" : `$${Number(v).toLocaleString("es-CO")}`);
  const exportCSV = () => downloadCSV("pico_y_placa.csv",
    ["Fecha", "Día", "Técnico", "Código", "Departamento", "Contrato", "Transporte", "Placa", "Situación", "Ciudades con pico y placa (servicios)", "Servicios en ciudad con pico y placa", "Servicios en otras ciudades", "Productos", "Minutos", "Auxilio de movilidad", "Valor del auxilio ($)"],
    rows.map((r) => [fmtDate(r.fecha), r.dia, r.nombre, r.codigo, r.depto, r.contrato, r.transporte, r.placa, ESTADO_TXT[r.estado][0], r.ciudadesPyP, r.serviciosPyP, r.serviciosOtras, r.productos, r.minutos, auxilio(r) ? "Sí" : "No", auxilio(r) && r.valor !== null ? r.valor : ""]));

  return (
    <div className="amg-card" style={{ padding: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontWeight: 600 }}>Pico y placa</div>
        <input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        <button className="amg-btn" onClick={() => { setFrom(hoy); setTo(hoy); }}>Hoy</button>
        <button className="amg-btn" onClick={() => { const a = sumar(hoy, -1); setFrom(a); setTo(a); }}>Ayer</button>
        <button className="amg-btn" onClick={() => { setFrom(sumar(hoy, -6)); setTo(hoy); }}>7 días</button>
        <select className="amg-select" style={{ width: 180 }} value={depto} onChange={(e) => setDepto(e.target.value)}><option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d}>{d}</option>)}</select>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}><input type="checkbox" checked={soloMoto} onChange={(e) => setSoloMoto(e.target.checked)} /> Solo moto</label>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }} title="Muestra también a los técnicos que ese día tenían pico y placa pero no trabajaron en una ciudad con restricción"><input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} /> Ver también los que no trabajaron en ciudad con pico y placa</label>
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12, fontSize: 13 }}>
        <span>Auxilio de movilidad: se paga al técnico con pico y placa que</span>
        <select className="amg-select" style={{ width: 280 }} value={pagaCon} onChange={(e) => setPagaCon(e.target.value)}><option value="con">trabajó en una ciudad con pico y placa</option><option value="sin">no tuvo ruta</option></select>
        <span style={{ color: "var(--text-faint)", fontSize: 12 }}>(solo cambia la columna "Auxilio" y el conteo; no se guarda nada)</span>
      </div>
      {error && <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px,1fr))", gap: 12, marginBottom: 14 }}>
        <StatCard label="Con pico y placa y ruta en ciudad con restricción" value={nPyP} sub={from === to ? fmtDate(from) : `${fmtDate(from)} a ${fmtDate(to)}`} accent />
        {verTodos && <StatCard label="Otros con pico y placa" value={rows.length - nPyP} sub="sin ruta o en ciudad sin restricción" />}
        <StatCard label="Auxilio de movilidad" value={pagan.length} sub="días-técnico según el criterio elegido" />
        <StatCard label="Total a pagar" value={money(totalAux)} sub={sinValor ? `${sinValor} día(s) sin valor en la matriz (Maestros)` : "según la matriz de Maestros"} accent />
      </div>
      <div style={{ overflowX: "auto" }}>
        <TablaOrdenable className="amg-table">
          <thead><tr><th>Fecha</th><th>Día</th><th>Técnico</th><th>Departamento</th><th>Contrato</th><th>Transporte</th><th>Placa</th><th>Situación</th><th>Ciudades con pico y placa</th><th>Servicios</th><th>Otras ciudades</th><th>Minutos</th><th>Auxilio</th><th>Valor</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.fecha}|${r.id}`}>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{fmtDate(r.fecha)}</td><td>{r.dia}</td>
                <td>{r.nombre}<div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>{r.codigo}</div></td>
                <td>{r.depto}</td><td>{r.contrato || <span style={{ color: "var(--text-faint)" }}>-</span>}</td><td>{r.transporte}</td><td className="amg-mono">{r.placa || "-"}</td>
                <td><Badge text={ESTADO_TXT[r.estado][0]} color={ESTADO_TXT[r.estado][1]} /></td>
                <td style={{ fontSize: 12 }}>{r.ciudadesPyP || "-"}</td>
                <td className="amg-mono">{r.serviciosPyP}{r.apoyos ? <span style={{ color: "var(--text-faint)", fontSize: 11 }}> (+{r.apoyos} apoyo)</span> : null}</td>
                <td className="amg-mono">{r.serviciosOtras || "-"}</td><td className="amg-mono">{r.minutos || "-"}</td>
                <td><Badge text={auxilio(r) ? "Sí" : "No"} color={auxilio(r) ? "blue" : "gray"} /></td>
                <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{auxilio(r) ? (r.valor !== null ? money(r.valor) : <span style={{ color: "var(--red)", fontSize: 11 }} title="Sin valor en la matriz de Maestros → Auxilio de movilidad (o el técnico no tiene tipo de contrato)">sin valor</span>) : "-"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={14} style={{ color: "var(--text-faint)", textAlign: "center", padding: 16 }}>Ningún técnico con pico y placa trabajó en una ciudad con restricción en estas fechas. El día de pico y placa está en la ficha de cada persona (Personal).</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
      <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--text-faint)" }}>
        Cuenta el día de pico y placa de la ficha de cada técnico activo cuando se le asignó ruta en una ciudad con restricción. Las ciudades con pico y placa de cada departamento se configuran en Maestros → Auxilio de movilidad (por defecto: Atlántico todas menos Barranquilla; Medellín, Cartagena y Bucaramanga). Un técnico solo con servicios en ciudades sin pico y placa no aparece, salvo que marques "Ver también…".
        La ruta sale de lo asignado ese día: histórico de Asignación y lo enviado a Carga sin finalizar, como titular o apoyo.
      </div>
    </div>
  );
}

function ReporteAsignacion({ db }) {
  const hoy = todayISO();
  const hace30 = (() => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toISOString().slice(0, 10); })();
  const [from, setFrom] = useState(hace30);
  const [to, setTo] = useState(hoy);
  const [depto, setDepto] = useState("");
  const [byDay, setByDay] = useState(true);
  const [hist, setHist] = useState([]);
  const [error, setError] = useState("");
  const deptos = useMemo(() => Array.from(new Set(db.technicians.map((t) => t.department).filter(Boolean))).sort(), [db.technicians]);
  useEffect(() => {
    let alive = true;
    setError("");
    fetchHistory({ from, to }).then((r) => { if (alive) setHist(r); }).catch((e) => { if (alive) setError(`${e.message}. Si es la primera vez, falta correr el SQL del histórico (sql/18) en Supabase.`); });
    return () => { alive = false; };
  }, [from, to]);
  const rows = useMemo(() => {
    const techById = Object.fromEntries(db.technicians.map((t) => [t.id, t]));
    // El día en curso: lo enviado desde Asignación que aún no se ha finalizado.
    const activos = (db.services || []).filter((s) => s.asig && s.technicianId && !s.finalizedAt && ["En gestión", "Realizado"].includes(s.estadoGestion) && (!from || s.date >= from) && (!to || s.date <= to));
    const enHistorico = new Set(hist.map((r) => `${r.day}|${r.service_id}`)); // lo que ya está en el histórico no se cuenta otra vez desde Carga
    const snap = buildSnapshot(activos, db.technicians, (s) => (s.asig && s.asig.region != null ? s.asig.region : null), { id: null }).filter((r) => !enHistorico.has(`${r.day}|${r.service_id}`));
    return aggregateHistory([...hist, ...snap].filter((r) => !depto || (techById[r.technician_id] && techById[r.technician_id].department === depto)), { byDay })
      .map((g) => ({ ...g, depto: (techById[g.techId] && techById[g.techId].department) || "" }))
      .sort((a, b) => b.day.localeCompare(a.day) || a.depto.localeCompare(b.depto) || a.name.localeCompare(b.name, "es"));
  }, [hist, db.services, db.technicians, from, to, depto, byDay]);
  const tot = rows.reduce((a, r) => ({ s: a.s + r.servicios, m: a.m + r.movimientos, p: a.p + r.productos, min: a.min + r.minutos, rea: a.rea + r.realizados, no: a.no + r.noRealizados }), { s: 0, m: 0, p: 0, min: 0, rea: 0, no: 0 });
  const exportCSV = () => downloadCSV("asignacion_por_tecnico.csv",
    [...(byDay ? ["Fecha"] : []), "Técnico", "Departamento", "Servicios", "Movimientos (direcciones)", "Productos", "Minutos de producto", "Productos realizados", "No realizados / sin cerrar"],
    rows.map((r) => [...(byDay ? [fmtDate(r.day)] : []), r.name, r.depto, r.servicios, r.movimientos, r.productos, r.minutos, r.realizados, r.noRealizados]));
  return (
    <div className="amg-card" style={{ padding: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontWeight: 600 }}>Asignación por técnico</div>
        <input type="date" className="amg-input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className="amg-input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} />
        <select className="amg-select" style={{ width: 180 }} value={depto} onChange={(e) => setDepto(e.target.value)}>
          <option value="">Todos los departamentos</option>{deptos.map((d) => <option key={d}>{d}</option>)}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}><input type="checkbox" checked={byDay} onChange={(e) => setByDay(e.target.checked)} /> Separar por día</label>
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <TablaOrdenable className="amg-table">
          <thead><tr>{byDay && <th>Fecha</th>}<th>Técnico</th><th>Departamento</th><th>Servicios</th><th>Movimientos</th><th>Productos</th><th>Minutos de producto</th><th>Productos realizados</th><th>No realizados / sin cerrar</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.day}|${r.techId || r.name}`}>
                {byDay && <td className="amg-mono">{fmtDate(r.day)}</td>}
                <td>{r.name}</td><td>{r.depto || "-"}</td>
                <td className="amg-mono">{r.servicios}</td><td className="amg-mono">{r.movimientos}</td><td className="amg-mono">{r.productos}</td>
                <td className="amg-mono">{r.minutos.toLocaleString("es-CO")}</td><td className="amg-mono">{r.realizados}</td><td className="amg-mono">{r.noRealizados}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={byDay ? 9 : 8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>{error || "Sin servicios asignados para estos filtros. Aparecen cuando confirmas una asignación y quedan en el histórico al finalizar el día."}</td></tr>}
          </tbody>
          {rows.length > 0 && (
            <tfoot><tr>{byDay && <td></td>}<td style={{ fontWeight: 700 }}>Total</td><td></td>
              <td className="amg-mono" style={{ fontWeight: 700 }}>{tot.s}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{tot.m}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{tot.p}</td>
              <td className="amg-mono" style={{ fontWeight: 700 }}>{tot.min.toLocaleString("es-CO")}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{tot.rea}</td><td className="amg-mono" style={{ fontWeight: 700 }}>{tot.no}</td></tr></tfoot>
          )}
        </TablaOrdenable>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>Movimientos = direcciones distintas atendidas el mismo día (varios productos en la misma dirección cuentan como un movimiento). Minutos de producto = tiempo de armado de los productos asignados.</div>
    </div>
  );
}

function ControlVinipel({ db }) {
  const L = useLookups(db);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const vinipelSub = db.subcategories.find((s) => normalize(s.name) === "vinipel");
  const services = db.services || [];

  const inRange = (d) => (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);

  const rows = useMemo(() => {
    if (!vinipelSub) return [];
    return db.technicians.map((t) => {
      const rollos = (db.stockMovements || [])
        .filter((m) => m.type === "Entrega" && m.status !== "Anulado" && m.technicianId === t.id && m.subcategoryId === vinipelSub.id && inRange(m.date))
        .reduce((s, m) => s + m.quantity, 0);
      const trabajos = contarTrabajosVinipel(services.filter((s) => s.technicianId === t.id && inRange(s.date)), trabajoCuenta);
      const tasa = trabajos.total > 0 ? rollos / trabajos.total : (rollos > 0 ? null : 0);
      return { tech: t, rollos, ...trabajos, tasa };
    }).filter((r) => r.rollos > 0 || r.total > 0);
  }, [db, dateFrom, dateTo, vinipelSub, services]);

  const tasasValidas = rows.filter((r) => r.tasa !== null).map((r) => r.tasa);
  const promedioTasa = tasasValidas.length ? tasasValidas.reduce((a, b) => a + b, 0) / tasasValidas.length : 0;

  const exportCSV = () => downloadCSV("control_vinipel.csv",
    ["Técnico", "Rollos de vinipel entregados", "Desarmes", "Empaques", "Garantías", "Total trabajos", "Tasa (rollos por trabajo)"],
    rows.map((r) => [r.tech.name, r.rollos, r.desarmes, r.empaques, r.garantias, r.total, r.tasa === null ? "Sin desarmes, empaques ni garantías" : r.tasa.toFixed(2)])
  );

  const chartData = rows.filter((r) => r.tasa !== null).sort((a, b) => b.tasa - a.tasa).slice(0, 10)
    .map((r) => ({ name: r.tech.name, tasa: Number(r.tasa.toFixed(2)) }));

  if (!vinipelSub) {
    return <div className="amg-card" style={{ padding: 16, color: "var(--text-faint)", fontSize: 13 }}>No se encontró la subcategoría "Vinipel". Verifica el módulo de Categorías.</div>;
  }

  return (
    <div>
      <div className="amg-card" style={{ padding: 12, marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <div style={{ fontSize: 12, color: "var(--text-dim)" }}>Periodo:</div>
        <input type="date" className="amg-input" style={{ width: 150 }} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <input type="date" className="amg-input" style={{ width: 150 }} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        <button className="amg-btn ghost" onClick={() => { setDateFrom(""); setDateTo(""); }}>Limpiar</button>
        <button className="amg-btn" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Exportar CSV</button>
      </div>

      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.6 }}>
        Tasa de uso = rollos de vinipel <b>entregados</b> (registrados en Inventario → Entregas, sin las anuladas) ÷ <b>desarmes, empaques y garantías</b> del técnico en el periodo; los armados normales no cuentan. Desarmes y empaques cuentan si se realizaron. Garantías son las visitas de garantía realizadas y los productos cerrados como NO ARMADO POR NOVEDAD o ARMADO CON NOVEDAD. Cada producto cuenta una sola vez. Las compras de stock no afectan este cálculo, solo lo que efectivamente se entregó a cada técnico. Una tasa muy por encima del promedio ({promedioTasa.toFixed(2)} rollos/trabajo) puede indicar sobreconsumo, desperdicio o pérdida de material.
      </div>

      {chartData.length > 0 && (
        <ChartPanel title="Top 10 técnicos por tasa de uso (rollos por trabajo)">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E3D8C4" />
              <XAxis type="number" tick={{ fill: "#6B5D4D", fontSize: 10 }} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fill: "#6B5D4D", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#F7F1E4", border: "1px solid #E3D8C4" }} />
              <Bar dataKey="tasa" radius={[0, 3, 3, 0]}>
                {chartData.map((r, i) => <Cell key={i} fill={r.tasa > promedioTasa * 1.3 ? "#D9534F" : "#D98D34"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      <div className="amg-card" style={{ marginTop: 14, overflowX: "auto" }}>
        <TablaOrdenable className="amg-table">
          <thead><tr><th>Técnico</th><th>Rollos entregados</th><th>Desarmes</th><th>Empaques</th><th>Garantías</th><th>Total trabajos</th><th>Tasa (rollos/trabajo)</th><th></th></tr></thead>
          <tbody>
            {rows.sort((a, b) => (b.tasa ?? -1) - (a.tasa ?? -1)).map((r) => {
              const alerta = r.tasa !== null && r.tasa > promedioTasa * 1.3 && promedioTasa > 0;
              return (
                <tr key={r.tech.id}>
                  <td>{r.tech.name}</td>
                  <td className="amg-mono">{r.rollos}</td>
                  <td className="amg-mono">{r.desarmes}</td>
                  <td className="amg-mono">{r.empaques}</td>
                  <td className="amg-mono">{r.garantias}</td>
                  <td className="amg-mono">{r.total}</td>
                  <td className="amg-mono">{r.tasa === null ? "—" : r.tasa.toFixed(2)}</td>
                  <td>{alerta && <Badge text="Por encima del promedio" color="red" />}{r.tasa === null && r.rollos > 0 && <Badge text="Sin desarmes, empaques ni garantías" color="amber" />}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>Sin datos de vinipel, desarmes, empaques o garantías en este periodo.</td></tr>}
          </tbody>
        </TablaOrdenable>
      </div>
    </div>
  );
}

function groupSum(expenses, field, mapper) {
  const m = {};
  expenses.forEach((e) => { const key = mapper ? mapper(e[field]) : e[field]; m[key] = (m[key] || 0) + e.totalValue; });
  return m;
}

/* ============================================================================
   CONFIGURACIÓN
============================================================================ */

function Configuracion({ db, session }) {
  const L = useLookups(db);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 800 }}>
      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Entorno de producción</div>
        <div style={{ fontSize: 13, color: "var(--text-dim)", lineHeight: 1.6 }}>
          Esta instancia está conectada a un proyecto real de Supabase (PostgreSQL) con autenticación y permisos por rol aplicados en la base de datos (Row Level Security). Los datos maestros y de ejemplo se gestionan mediante los scripts SQL del proyecto, no desde esta pantalla.
        </div>
      </div>

      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Resumen de datos</div>
        <div style={{ fontSize: 13, color: "var(--text-dim)" }}>{db.technicians.length} técnicos · {db.categories.length} categorías · {db.subcategories.length} subcategorías · {db.expenses.length} movimientos · {db.assets.length} activos · {(db.services || []).length} servicios · {(db.stockMovements || []).length} movimientos de inventario · {db.users.length} usuarios.</div>
      </div>

      {session.role === "admin" && (
        <div className="amg-card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>Registro de auditoría</div>
          <div style={{ overflowX: "auto", maxHeight: 320, overflowY: "auto" }} className="amg-scroll">
            <table className="amg-table">
              <thead><tr><th>Fecha</th><th>Hora</th><th>Usuario</th><th>Acción</th><th>Registro</th><th>Valor anterior</th><th>Valor nuevo</th></tr></thead>
              <tbody>
                {db.auditLog.map((l) => (
                  <tr key={l.id}><td className="amg-mono">{fmtDate(l.date)}</td><td className="amg-mono">{l.time}</td><td>{L.userById[l.userId]?.name || l.userId}</td><td>{l.action}</td><td className="amg-mono" style={{ fontSize: 11 }}>{l.record}</td><td>{l.oldValue}</td><td>{l.newValue}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
