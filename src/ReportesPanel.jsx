import { useState } from "react";
import {
  Search, ArrowRight, Route, Smartphone, Clock, Car, ClipboardCheck, UserCheck, Smile, MessageSquareWarning, ShieldCheck, Gauge, FileWarning,
  ListChecks, Users, Calculator, Timer, Hourglass, MapPinOff, FileText, Tv, PackagePlus, Wallet, Boxes, Package, Wrench, Undo2, UserX, BarChart3, BadgePercent, TrendingUp, PhoneCall, MessageCircle,
} from "lucide-react";

/* ============================================================================
   Panel de Reportes: los reportes agrupados por tema, con buscador. Cada tarjeta abre su reporte.
   Un reporte nuevo que no se agregue a un grupo aparece solo en "Otros", para que nunca quede escondido.
============================================================================ */

export const GRUPOS_REPORTES = [
  { titulo: "Operación del día", sub: "lo de cada día", items: [
    { key: "resumenRutas", nombre: "Resumen de rutas", texto: "Rutas del día anterior, con PDF por región.", icon: Route, color: "#d97a06" },
    { key: "cargueApp", nombre: "Cargue a APP de Biver", texto: "Archivo de los servicios del día para subir a la aplicación.", icon: Smartphone, color: "#b4501a" },
    { key: "cierreExtreme", nombre: "Cierre en línea (Extreme)", texto: "Cumplimiento del cierre antes de las 5 pm.", icon: Clock, color: "#6b4a2b" },
    { key: "picoplaca", nombre: "Pico y placa por día", texto: "Quién tiene pico y placa y si tuvo ruta.", icon: Car, color: "#8a6d3b" },
    { key: "avanceAuditoria", nombre: "Avance de auditoría", texto: "Cumplimiento de la auditoría y mapa de calor de cierres por hora.", icon: ClipboardCheck, color: "#a8620c" },
    { key: "gestiones", nombre: "Llamadas y gestiones", texto: "Por día, por proceso (TV y auditorías) y por usuario, con contactabilidad y tendencias.", icon: PhoneCall, color: "#8b5a2b" },
  ] },
  { titulo: "Calidad y desempeño", sub: "indicadores de los técnicos", items: [
    { key: "tecnicoIntegral", nombre: "Técnico integral", texto: "Cierre en línea, garantías, concreción de TV, quejas y CSAT.", icon: UserCheck, color: "#0f7a55" },
    { key: "productividad", nombre: "Productividad", texto: "Minutos por técnico y día frente a la meta de 430.", icon: Gauge, color: "#0f766e" },
    { key: "csat", nombre: "CSAT del cliente", texto: "Satisfacción por técnico y departamento.", icon: Smile, color: "#0e8fa8" },
    { key: "quejas", nombre: "Quejas por incumplimiento", texto: "Técnico causante, si aplica y porcentaje del mes.", icon: MessageSquareWarning, color: "#c0392b" },
    { key: "garantias", nombre: "Garantías", texto: "Por técnico, departamento y tendencia, sobre el total de productos armados.", icon: ShieldCheck, color: "#2d6a4f" },
    { key: "malCerrado", nombre: "Servicio mal cerrado", texto: "Por técnico, departamento, causal y tendencia, sobre los cierres de Extreme.", icon: FileWarning, color: "#b23a48" },
  ] },
  { titulo: "Asignación y capacidad", sub: "carga, técnicos y tiempos", items: [
    { key: "asignacion", nombre: "Asignación por técnico", texto: "Servicios, movimientos y tiempo.", icon: ListChecks, color: "#2f5fb3" },
    { key: "capacidad", nombre: "Capacidad instalada", texto: "Técnicos y minutos por departamento.", icon: Users, color: "#3b4cb8" },
    { key: "dimensionamiento", nombre: "Dimensionamiento", texto: "Técnicos necesarios (Tiempo Jamar ÷ 420) frente a los solicitados por departamento.", icon: Calculator, color: "#5b3fb3" },
    { key: "dimensionamientoMin", nombre: "Dimensionamiento en minutos", texto: "Carga, solicitado y capacidad Biver con técnicos activos, por departamento.", icon: Timer, color: "#7b3fb3" },
    { key: "perfilCarga", nombre: "Carga por perfil", texto: "Qué parte de la carga necesita Maestro y cuál puede tomar un Aprendiz.", icon: Users, color: "#2a78d6" },
    { key: "diferenciaTiempos", nombre: "Diferencia de tiempos", texto: "Productos con menor tiempo en Jamar que en el maestro de Biver.", icon: Hourglass, color: "#4a6785" },
    { key: "zonasSinCoord", nombre: "Zonas sin coordenadas", texto: "Zonas sin coordenadas, productos sin tiempo y barrios sin zona.", icon: MapPinOff, color: "#52606d" },
  ] },
  { titulo: "Clientes y comercial", sub: "informes por empresa y línea de servicio", items: [
    { key: "tableroVentas", nombre: "Tablero de ventas y ganancia", texto: "Venta y ganancia de Biver: productos (Full Fresh), instalaciones de TV y descuentos, con unidades, márgenes y tendencias.", icon: TrendingUp, color: "#15803d" },
    { key: "reporteLeads", nombre: "Leads y cotizaciones", texto: "Gestiones y resultados, valor cotizado, efectivo, cobrado y por cobrar, por qué escriben, tendencias y comparativos.", icon: MessageCircle, color: "#0f766e" },
    { key: "informeJamar", nombre: "Informe de cierre", texto: "Resumen, devueltos, pendientes, garantías y primer piso de todas las empresas.", icon: FileText, color: "#9d174d" },
    { key: "instalaciontv", nombre: "Instalación de TV", texto: "Contactabilidad, concreción y pendientes por ejecutar.", icon: Tv, color: "#7e22ce" },
    { key: "descuentosTv", nombre: "Descuentos por auditoría de TV", texto: "Los descuentos que aplican a técnicos, por técnico y en detalle, con Excel y PDF.", icon: BadgePercent, color: "#be185d" },
    { key: "armadosInforme", nombre: "Informe de armados en almacén", texto: "Solicitudes de almacén y unidades armadas.", icon: PackagePlus, color: "#a21caf" },
  ] },
  { titulo: "Gastos e inventario", sub: "dinero, insumos y herramientas", items: [
    { key: "gastos", nombre: "Análisis de gastos", texto: "Por técnico, categoría, mes, año, departamento y más.", icon: Wallet, color: "#8a5a14" },
    { key: "stock", nombre: "Stock de inventario", texto: "Existencias actuales de insumos.", icon: Boxes, color: "#6d5a2c" },
    { key: "vinipel", nombre: "Control de vinipel", texto: "Rollos por desarme, empaque y garantía.", icon: Package, color: "#7c6a46" },
    { key: "herramientasTecnico", nombre: "Herramientas por técnico", texto: "Herramientas entregadas y su estado.", icon: Wrench, color: "#44403c" },
    { key: "pendientesDevolucion", nombre: "Pendientes de devolución", texto: "Herramientas en manos de personas que no están activas.", icon: Undo2, color: "#92400e" },
    { key: "retiradosConHerramientas", nombre: "Retirados con herramientas", texto: "Técnicos retirados que aún tienen herramientas asignadas.", icon: UserX, color: "#7f1d1d" },
  ] },
];

const plano = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Grupos con solo los reportes que existen; lo que no esté en ningún grupo va a "Otros".
export function gruposDe(reports) {
  const usados = new Set();
  const grupos = GRUPOS_REPORTES.map((g) => ({ ...g, items: g.items.filter((i) => { if (!reports[i.key]) return false; usados.add(i.key); return true; }) }));
  const otros = Object.keys(reports).filter((k) => !usados.has(k)).map((k) => ({ key: k, nombre: reports[k].title, texto: "", icon: BarChart3, color: "#6b5d4d" }));
  return [...grupos, ...(otros.length ? [{ titulo: "Otros", sub: "", items: otros }] : [])].filter((g) => g.items.length);
}

const ESTILOS = `
  .amg-rep-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; margin: 12px 0 22px; }
  .amg-rep-card { display: flex; flex-direction: column; gap: 10px; text-align: left; padding: 16px; cursor: pointer; font: inherit; color: var(--text); transition: transform .12s ease, box-shadow .12s ease, border-color .12s ease; border-radius: 10px; }
  .amg-rep-card:hover, .amg-rep-card:focus-visible { transform: translateY(-2px); box-shadow: 0 6px 18px rgba(60, 45, 30, 0.14); border-color: var(--accent); }
  .amg-rep-grupo { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: rgba(150, 120, 80, 0.18); border-radius: 8px; padding: 9px 14px; font-size: 11.5px; }
`;

export default function ReportesPanel({ reports, onAbrir }) {
  const [q, setQ] = useState("");
  const buscado = plano(q).trim();
  const grupos = gruposDe(reports)
    .map((g) => ({ ...g, items: g.items.filter((i) => !buscado || plano(`${i.nombre} ${i.texto} ${reports[i.key].title} ${g.titulo}`).includes(buscado)) }))
    .filter((g) => g.items.length);
  return (
    <div>
      <style>{ESTILOS}</style>
      <div style={{ position: "relative", marginBottom: 14 }}>
        <Search size={15} style={{ position: "absolute", left: 12, top: 12, color: "var(--text-faint)" }} />
        <input className="amg-input" style={{ paddingLeft: 36, height: 40 }} placeholder="Buscar reporte..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {grupos.map((g) => (
        <section key={g.titulo} className="amg-rep-seccion">
          <div className="amg-rep-grupo">
            <b style={{ textTransform: "uppercase", letterSpacing: 0.4 }}>{g.titulo} · {g.items.length}</b>
            <span style={{ color: "var(--text-dim)" }}>{g.sub}</span>
          </div>
          <div className="amg-rep-grid">
            {g.items.map((i) => (
              <button type="button" key={i.key} className="amg-card amg-rep-card" onClick={() => onAbrir(i.key)}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 36, height: 36, borderRadius: 9, background: `linear-gradient(135deg, ${i.color}, ${i.color}cc)`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><i.icon size={18} color="#ffffff" /></span>
                  <b style={{ fontSize: 13.5, lineHeight: 1.25 }}>{i.nombre}</b>
                </span>
                <span style={{ fontSize: 12, color: "var(--text-dim)", lineHeight: 1.5, flex: 1 }}>{i.texto}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: 0.5 }}>Abrir <ArrowRight size={13} /></span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {grupos.length === 0 && <div style={{ padding: 24, textAlign: "center", color: "var(--text-faint)" }}>No hay reportes que coincidan con «{q}».</div>}
    </div>
  );
}
