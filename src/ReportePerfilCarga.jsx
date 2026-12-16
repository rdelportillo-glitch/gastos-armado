import { Fragment, useState, useEffect, useMemo } from "react";
import TablaOrdenable from "./TablaOrdenable";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { AlertTriangle, ChevronDown, ChevronRight, Download } from "lucide-react";
import { fetchHistory } from "./lib/asignacion/history";
import { fetchAll } from "./lib/maestrosApi";
import { nombreDepartamento } from "./lib/informeJamar";
import { sumarDias } from "./lib/cierreExtreme";
import { hoyLocal } from "./lib/finalizarDia";
import { registrosDeCarga, plano } from "./lib/dimensionamiento";
import { useZonaCoord } from "./lib/useCoordinadores";
import * as P from "./lib/perfilCarga";

/* ============================================================================
   COMPOSICIÓN DE LA CARGA POR PERFIL (Reportes)
   Qué parte de la carga la puede tomar un Aprendiz y qué parte necesita un Maestro: por departamento (con sus productos y ciudades), por día,
   en tendencia y por producto. La carga es la misma del Dimensionamiento: histórico para los días anteriores, Carga y Asignación para lo que sigue abierto.
============================================================================ */

const COLOR = { Maestro: "#2a78d6", Aprendiz: "#d97a06", "Sin clasificar": "#b9b2a7" };
const TIP = { background: "#fff", border: "1px solid #e2e7f1", borderRadius: 8, fontSize: 12 };
const TABS = [["depto", "Por departamento"], ["dia", "Por día"], ["tendencia", "Tendencia"], ["producto", "Por producto"]];
const PRESETS = [["hoy", "Hoy"], ["manana", "Mañana"], ["7", "7 días"], ["30", "30 días"], ["mes", "Este mes"], ["mesAnt", "Mes anterior"], ["90", "90 días"], ["180", "6 meses"]];
const MAX_COLUMNAS = 31;
const PAGINA = 100;
const textoLeyenda = (v) => <span style={{ color: "var(--text-dim)" }}>{v}</span>;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const fmtInt = (n) => Math.round(n || 0).toLocaleString("es-CO");
const fmtPct = (n) => `${(Math.round((n || 0) * 10) / 10).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const dec = (n) => String(Math.round((n || 0) * 10) / 10).replace(".", ",");
const corta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const larga = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const etiqueta = (clave, por) => (por === "mes" ? `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}` : por === "semana" ? `sem. ${corta(clave)}` : corta(clave));
const unico = (lista) => [...new Set(lista.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

// Barra de composición (100 %): separación de 2 px entre segmentos y el porcentaje dentro cuando cabe.
function Barra({ c, alto = 16 }) {
  const partes = [["Maestro", c.pctM], ["Aprendiz", c.pctA], ["Sin clasificar", c.pctS]].filter(([, p]) => p > 0);
  return (
    <div style={{ display: "flex", gap: 2, height: alto, minWidth: 130, borderRadius: 4, overflow: "hidden" }} title={partes.map(([k, p]) => `${k}: ${fmtPct(p)}`).join(" · ") || "Sin carga"}>
      {partes.map(([k, p]) => <div key={k} style={{ flex: `${p} 1 0`, background: COLOR[k], color: "#fff", fontSize: 10.5, lineHeight: `${alto}px`, textAlign: "center", overflow: "hidden", whiteSpace: "nowrap" }}>{p >= 18 ? `${Math.round(p)}%` : ""}</div>)}
    </div>
  );
}

const Leyenda = ({ conSin }) => (
  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, color: "var(--text-dim)" }}>
    {P.PERFILES.filter((k) => conSin || k !== "Sin clasificar").map((k) => <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i style={{ width: 11, height: 11, borderRadius: 3, background: COLOR[k], display: "inline-block" }} />{k}</span>)}
  </div>
);

// Departamento × período: el color (un solo tono) es el % de carga que necesita Maestro.
function Matriz({ titulo, filas, columnas, por, medida }) {
  const cols = columnas.slice(-MAX_COLUMNAS);
  const celda = (c) => {
    if (!c || !c.total) return <td key="v" style={{ textAlign: "center", color: "var(--text-faint)" }}>-</td>;
    return <td className="amg-mono" style={{ textAlign: "center", background: `rgba(42,120,214,${0.06 + (c.pctM / 100) * 0.9})`, color: c.pctM > 55 ? "#fff" : undefined, padding: "3px 5px" }}>{Math.round(c.pctM)}</td>;
  };
  return (
    <div className="amg-card amg-matriz-perfil" style={{ overflowX: "auto", marginBottom: 14 }}>
      <div style={{ padding: "10px 12px", fontWeight: 600, fontSize: 13 }}>{titulo} <span style={{ fontWeight: 400, fontSize: 11.5, color: "var(--text-faint)" }}>% de la carga que necesita Maestro (el resto es Aprendiz o sin clasificar){columnas.length > MAX_COLUMNAS ? ` · se muestran los últimos ${MAX_COLUMNAS}` : ""}</span></div>
      <TablaOrdenable className="amg-table compact" style={{ fontSize: 11.5 }}>
        <thead><tr><th>Departamento</th>{cols.map((k) => <th key={k} style={{ textAlign: "center" }}>{etiqueta(k, por)}</th>)}</tr></thead>
        <tbody>
          {filas.map((f) => {
            const porClave = new Map(P.agrupar(f.items, (r) => P.periodoDe(r.day, por), medida).map((x) => [x.key, x]));
            return <tr key={f.key}><td style={{ whiteSpace: "nowrap" }}>{f.nombre}</td>{cols.map((k) => <Fragment key={k}>{celda(porClave.get(k))}</Fragment>)}</tr>;
          })}
        </tbody>
      </TablaOrdenable>
    </div>
  );
}

export default function ReportePerfilCarga({ db, ui }) {
  const hoy = hoyLocal();
  const [from, setFrom] = useState(sumarDias(hoy, -29));
  const [to, setTo] = useState(hoy);
  const [preset, setPreset] = useState("30");
  const [maestros, setMaestros] = useState(null);
  const [hist, setHist] = useState(null);
  const [error, setError] = useState("");
  const [errorMaestros, setErrorMaestros] = useState("");
  const [tab, setTab] = useState("depto");
  const [medida, setMedida] = useState("min");
  const [depto, setDepto] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [coord, setCoord] = useState("");
  const [linea, setLinea] = useState("");
  const [sublinea, setSublinea] = useState("");
  const [cancelados, setCancelados] = useState(false);
  const [comoAprendiz, setComoAprendiz] = useState(false);
  const [abiertos, setAbiertos] = useState(() => new Set());
  const [por, setPor] = useState("semana");
  const [perfil, setPerfil] = useState("");
  const [busca, setBusca] = useState("");
  const [agruparPor, setAgruparPor] = useState("producto");
  const [pagina, setPagina] = useState(0);
  const zona = useZonaCoord(db);
  const anterior = useMemo(() => P.rangoAnterior(from, to), [from, to]);

  const aplicarPreset = (p) => {
    setPreset(p);
    const d = (n) => sumarDias(hoy, n);
    const rango = (a, b) => { setFrom(a); setTo(b); };
    if (p === "hoy") rango(hoy, hoy); else if (p === "manana") rango(d(1), d(1)); else if (p === "mes") rango(`${hoy.slice(0, 7)}-01`, hoy);
    else if (p === "mesAnt") { const fin = sumarDias(`${hoy.slice(0, 7)}-01`, -1); rango(`${fin.slice(0, 7)}-01`, fin); }
    else rango(d(1 - Number(p)), hoy);
    if (p === "90" || p === "180") setPor(p === "180" ? "mes" : "semana");
  };

  useEffect(() => {
    Promise.all([fetchAll("assembly_products", "code,name,line,subline", "code"), fetchAll("assembly_complexity", "line,subline,complexity,embeddable", "line")])
      .then(([productos, complejidad]) => setMaestros({ productos, complejidad }))
      .catch((e) => { setMaestros({ productos: [], complejidad: [] }); setErrorMaestros(`No se pudieron leer los maestros de productos y complejidad: ${e.message}. Se usa lo guardado en cada registro.`); });
  }, []);
  useEffect(() => {
    let alive = true;
    setHist(null); setError("");
    // Se pide también el período anterior (para comparar). Hoy sale de Carga, así que el histórico llega hasta ayer.
    fetchHistory({ from: anterior.from, to: to >= hoy ? sumarDias(hoy, -1) : to })
      .then((r) => { if (alive) setHist(r); }).catch((e) => { if (alive) { setHist([]); setError(e.message); } });
    return () => { alive = false; };
  }, [from, to]);

  // Registros clasificados (período elegido y el anterior), antes de los filtros.
  const clasificados = useMemo(() => {
    if (!hist || !maestros) return null;
    const clasificar = P.crearClasificador({ ...maestros, comoAprendiz });
    const porId = new Map((db.services || []).map((s) => [s.id, s]));
    const preparar = (rango) => registrosDeCarga({ ...rango, history: hist, services: db.services }).map((r) => {
      const asig = (porId.get(r.id) || {}).asig || {};
      const x = { ...r, complejidad: asig.complejidad || "", empotrable: asig.empotrable === true || asig.empotrable === "Si" };
      const nombreD = nombreDepartamento(r.depto) || "Sin departamento";
      return { ...x, ...clasificar(x), deptoNombre: nombreD, deptoKey: plano(nombreD) };
    });
    return { actual: preparar({ from, to }), previo: preparar({ from: anterior.from, to: anterior.to }) };
  }, [hist, maestros, comoAprendiz, db.services]);

  const filtrar = (lista) => lista.filter((r) => (cancelados || !r.cancelado) && (!depto || r.deptoKey === depto) && (!ciudad || plano(r.ciudad) === ciudad)
    && (!coord || zona.pasa(r.deptoNombre, "", coord)) && (!linea || r.linea === linea) && (!sublinea || r.sublinea === sublinea));
  const filtros = [clasificados, cancelados, depto, ciudad, coord, linea, sublinea, zona.nombres];
  const lista = useMemo(() => (clasificados ? filtrar(clasificados.actual) : []), filtros);
  const previo = useMemo(() => (clasificados ? filtrar(clasificados.previo) : []), filtros);
  useEffect(() => { setPagina(0); }, [lista, perfil, busca, agruparPor]);

  const total = useMemo(() => P.componer(lista, medida), [lista, medida]);
  const totalPrevio = useMemo(() => P.componer(previo, medida), [previo, medida]);
  const conSin = total.v["Sin clasificar"] > 0;
  const sinValor = useMemo(() => lista.filter((r) => !P.valorDe(r, medida)).length, [lista, medida]);
  const cambio = (actual, antes) => (antes && antes.total && actual.total ? actual.pctM - antes.pctM : null);
  const Cambio = ({ n }) => (n === null ? <span style={{ color: "var(--text-faint)" }}>-</span> : <span className="amg-mono">{n > 0 ? "▲ +" : n < 0 ? "▼ " : ""}{dec(n)} pts</span>);

  const capacidad = useMemo(() => P.capacidadPorPerfil(db.technicians, nombreDepartamento), [db.technicians]);
  const deptos = useMemo(() => {
    const antes = new Map(P.agrupar(previo, (r) => r.deptoKey, medida).map((x) => [x.key, x]));
    return P.agrupar(lista, (r) => r.deptoKey, medida).map((g) => {
      const cap = capacidad.get(g.key) || { maestros: 0, aprendices: 0, minM: 0, minA: 0 };
      const capTotal = cap.minM + cap.minA;
      const pctCapM = capTotal ? (cap.minM / capTotal) * 100 : null;
      return { ...g, nombre: g.items[0].deptoNombre, coord: zona.coordDe(g.items[0].deptoNombre), cap, pctCapM, brecha: pctCapM === null || !g.total ? null : g.pctM - pctCapM, cambio: cambio(g, antes.get(g.key)) };
    }).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  }, [lista, previo, medida, capacidad, zona.nombres]);

  const dias = useMemo(() => P.agrupar(lista, (r) => r.day, medida).sort((a, b) => a.key.localeCompare(b.key)), [lista, medida]);
  const semana = useMemo(() => P.agrupar(lista, (r) => P.diaSemana(r.day), medida).sort((a, b) => a.key - b.key)
    .map((x) => ({ ...x, nDias: new Set(x.items.map((r) => r.day)).size })), [lista, medida]);
  const periodos = useMemo(() => P.agrupar(lista, (r) => P.periodoDe(r.day, por), medida).sort((a, b) => a.key.localeCompare(b.key))
    .map((x, i, a) => ({ ...x, cambio: i ? cambio(x, a[i - 1]) : null })), [lista, medida, por]);
  const productosDe = (items, agr = "producto") => P.agrupar(items, (r) => (agr === "linea" ? `${r.linea}|${r.sublinea}|${r.perfil}` : `${r.codigo || r.nombre}|${r.perfil}`), medida)
    .map((g) => ({ ...g, ...(({ codigo, nombre, linea: l, sublinea: s, perfil: pf, complejidad, empotrable }) => ({ codigo, nombre, linea: l, sublinea: s, perfil: pf, complejidad, empotrable }))(g.items[0]) }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  const productos = useMemo(() => {
    const q = plano(busca);
    return productosDe(lista, agruparPor).filter((x) => (!perfil || x.perfil === perfil) && (!q || plano(agruparPor === "linea" ? `${x.linea} ${x.sublinea}` : `${x.codigo} ${x.nombre} ${x.linea} ${x.sublinea}`).includes(q)));
  }, [lista, medida, perfil, busca, agruparPor]);

  const opciones = useMemo(() => {
    const todos = clasificados ? clasificados.actual : [];
    const enDepto = todos.filter((r) => !depto || r.deptoKey === depto);
    return {
      deptos: [...new Map(todos.map((r) => [r.deptoKey, r.deptoNombre])).entries()].sort((a, b) => a[1].localeCompare(b[1], "es")),
      ciudades: [...new Map(enDepto.filter((r) => r.ciudad).map((r) => [plano(r.ciudad), r.ciudad])).entries()].sort((a, b) => a[1].localeCompare(b[1], "es")),
      lineas: unico(todos.map((r) => r.linea)),
      sublineas: unico(todos.filter((r) => !linea || r.linea === linea).map((r) => r.sublinea)),
    };
  }, [clasificados, depto, linea]);

  const unidadMedida = medida === "und" ? "und" : "min";
  const alternar = (k) => setAbiertos((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const cabCsv = [`Total (${unidadMedida})`, `Maestro (${unidadMedida})`, `Aprendiz (${unidadMedida})`, `Sin clasificar (${unidadMedida})`, "% Maestro", "% Aprendiz", "% Sin clasificar"];
  const filaCsv = (c) => [Math.round(c.total), Math.round(c.v.Maestro), Math.round(c.v.Aprendiz), Math.round(c.v["Sin clasificar"]), dec(c.pctM), dec(c.pctA), dec(c.pctS)];
  const nombreCsv = (n) => `perfil_carga_${n}_${from}_${to}.csv`;
  const exportar = () => {
    if (tab === "depto") return ui.downloadCSV(nombreCsv("departamentos"), ["Departamento", "Coordinador", "Producto o ciudad", "Código", "Perfil", ...cabCsv, "Cambio % Maestro (pts)", "Técnicos Maestro", "Técnicos Aprendiz", "% capacidad Maestro", "Brecha (pts)"],
      deptos.flatMap((d) => [
        [d.nombre, d.coord, "TOTAL", "", "", ...filaCsv(d), d.cambio === null ? "" : dec(d.cambio), d.cap.maestros, d.cap.aprendices, d.pctCapM === null ? "" : dec(d.pctCapM), d.brecha === null ? "" : dec(d.brecha)],
        ...productosDe(d.items).map((x) => [d.nombre, d.coord, x.nombre, x.codigo, x.perfil, ...filaCsv(x), "", "", "", "", ""]),
      ]));
    if (tab === "dia") return ui.downloadCSV(nombreCsv("dias"), ["Fecha", "Día", "Departamento", ...cabCsv],
      dias.slice().reverse().flatMap((d) => [[larga(d.key), P.DIAS_SEMANA[P.diaSemana(d.key)], "TOTAL", ...filaCsv(d)], ...P.agrupar(d.items, (r) => r.deptoNombre, medida).sort((a, b) => b.total - a.total).map((x) => [larga(d.key), P.DIAS_SEMANA[P.diaSemana(d.key)], x.key, ...filaCsv(x)])]));
    if (tab === "tendencia") return ui.downloadCSV(nombreCsv(`tendencia_${por}`), ["Período", "Departamento", ...cabCsv],
      periodos.flatMap((p) => [[etiqueta(p.key, por), "TOTAL", ...filaCsv(p)], ...P.agrupar(p.items, (r) => r.deptoNombre, medida).sort((a, b) => b.total - a.total).map((x) => [etiqueta(p.key, por), x.key, ...filaCsv(x)])]));
    return ui.downloadCSV(nombreCsv(agruparPor === "linea" ? "lineas" : "productos"), ["Código", "Producto", "Línea", "Sublínea", "Complejidad", "Empotrable", "Perfil", "Unidades", `Carga (${unidadMedida})`, "% de la carga"],
      productos.map((x) => [agruparPor === "linea" ? "" : x.codigo, agruparPor === "linea" ? "" : x.nombre, x.linea, x.sublinea, x.complejidad, x.empotrable ? "Si" : "No", x.perfil, x.unidades, Math.round(x.total), dec(total.total ? (x.total / total.total) * 100 : 0)]));
  };

  const cargando = !clasificados;
  const dato = (x) => ({ Maestro: Math.round(x.pctM * 10) / 10, Aprendiz: Math.round(x.pctA * 10) / 10, "Sin clasificar": Math.round(x.pctS * 10) / 10 });
  const series = P.PERFILES.filter((k) => conSin || k !== "Sin clasificar");
  const tooltipPct = (v, nombre, item) => [`${fmtPct(v)} · ${fmtInt(item.payload.valores[nombre])} ${unidadMedida}`, nombre];
  const Celdas = ({ c }) => (<><td className="amg-mono" style={{ fontWeight: 700 }}>{fmtInt(c.total)}</td><td className="amg-mono">{fmtInt(c.v.Maestro)}</td><td className="amg-mono">{fmtInt(c.v.Aprendiz)}</td>{conSin && <td className="amg-mono">{fmtInt(c.v["Sin clasificar"])}</td>}<td style={{ width: 190 }}><Barra c={c} /></td><td className="amg-mono" style={{ fontWeight: 700 }}>{fmtPct(c.pctM)}</td><td className="amg-mono">{fmtPct(c.pctA)}</td></>);
  const cabComp = (<><th>Carga ({unidadMedida})</th><th>Maestro</th><th>Aprendiz</th>{conSin && <th>Sin clasificar</th>}<th>Composición</th><th>% Maestro</th><th>% Aprendiz</th></>);
  const vacio = (n) => <tr><td colSpan={n} style={{ textAlign: "center", color: "var(--text-faint)", padding: 20 }}>No hay carga con esos filtros.</td></tr>;
  const select = (clase, valor, onChange, vacia, items, ancho = 170) => (
    <select className={`amg-select ${clase}`} style={{ width: ancho }} value={valor} onChange={(e) => onChange(e.target.value)}><option value="">{vacia}</option>{items.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
  );
  const hayFiltros = depto || ciudad || coord || linea || sublinea;

  return (
    <div>
      <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
          {PRESETS.map(([k, t]) => <button key={k} className="amg-btn" style={preset === k ? { borderColor: "var(--accent)", color: "var(--accent)", fontWeight: 600 } : undefined} onClick={() => aplicarPreset(k)}>{t}</button>)}
          <input type="date" className="amg-input amg-perfil-desde" style={{ width: 150 }} value={from} onChange={(e) => { if (!e.target.value) return; setFrom(e.target.value); setPreset(""); if (e.target.value > to) setTo(e.target.value); }} />
          <input type="date" className="amg-input amg-perfil-hasta" style={{ width: 150 }} value={to} onChange={(e) => { if (!e.target.value) return; setTo(e.target.value); setPreset(""); if (e.target.value < from) setFrom(e.target.value); }} />
          <button className="amg-btn amg-perfil-exportar" style={{ marginLeft: "auto" }} disabled={!lista.length} onClick={exportar}><Download size={14} /> Exportar CSV</button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {select("amg-perfil-depto", depto, (v) => { setDepto(v); setCiudad(""); }, "Todos los departamentos", opciones.deptos, 220)}
          {select("amg-perfil-ciudad", ciudad, setCiudad, "Todas las ciudades", opciones.ciudades)}
          {zona.nombres.length > 0 && select("amg-perfil-coord", coord, setCoord, "Todos los coordinadores", zona.nombres.map((n) => [n, n]), 215)}
          {select("amg-perfil-linea", linea, (v) => { setLinea(v); setSublinea(""); }, "Todas las líneas", opciones.lineas.map((n) => [n, n]))}
          {select("amg-perfil-sublinea", sublinea, setSublinea, "Todas las sublíneas", opciones.sublineas.map((n) => [n, n]))}
          <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }}>Medir en <select className="amg-select amg-perfil-medida" style={{ width: 190 }} value={medida} onChange={(e) => setMedida(e.target.value)}>{Object.entries(P.MEDIDAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {hayFiltros && <button className="amg-btn ghost" onClick={() => { setDepto(""); setCiudad(""); setCoord(""); setLinea(""); setSublinea(""); }}>Quitar filtros</button>}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", marginTop: 10 }}>
          <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={cancelados} onChange={(e) => setCancelados(e.target.checked)} /> Incluir cancelados</label>
          <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }} title="Asignación trata como Aprendiz lo que no tiene complejidad"><input type="checkbox" className="amg-perfil-comoaprendiz" checked={comoAprendiz} onChange={(e) => setComoAprendiz(e.target.checked)} /> Contar lo sin clasificar como Aprendiz</label>
        </div>
        {error && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {error}</div>}
        {errorMaestros && <div className="amg-alert danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> {errorMaestros}</div>}
      </div>

      {cargando && <div className="amg-card" style={{ padding: 20, textAlign: "center", color: "var(--text-dim)" }}>Calculando la carga...</div>}

      {!cargando && (
        <>
          <div className="amg-perfil-tarjetas" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px,1fr))", gap: 12, marginBottom: 12 }}>
            <ui.StatCard label="Carga del período" value={`${fmtInt(total.total)} ${unidadMedida}`} sub={`${fmtInt(total.unidades)} unidades · ${dias.length} día(s) con carga`} />
            <ui.StatCard label="Necesita Maestro" value={fmtPct(total.pctM)} accent sub={`${fmtInt(total.v.Maestro)} ${unidadMedida}`} />
            <ui.StatCard label="Asignable a Aprendiz" value={fmtPct(total.pctA)} accent sub={`${fmtInt(total.v.Aprendiz)} ${unidadMedida}`} />
            {conSin && <ui.StatCard label="Sin clasificar" value={fmtPct(total.pctS)} sub={`${fmtInt(total.v["Sin clasificar"])} ${unidadMedida} sin complejidad en el maestro`} />}
            <ui.StatCard label="Cambio en % Maestro" value={<Cambio n={cambio(total, totalPrevio)} />} sub={totalPrevio.total ? `antes ${fmtPct(totalPrevio.pctM)} (${larga(anterior.from)} a ${larga(anterior.to)})` : "sin carga en el período anterior"} />
          </div>
          <div className="amg-card" style={{ padding: 12, marginBottom: 14, display: "grid", gap: 8 }}>
            <Barra c={total} alto={24} />
            <Leyenda conSin={conSin} />
            {sinValor > 0 && <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>{fmtInt(sinValor)} registro(s) sin tiempo no pesan en esta medida (elige «Unidades» para contarlos).</div>}
          </div>

          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 12 }}>{TABS.map(([k, n]) => <button key={k} className={`amg-btn amg-perfil-tab-${k} ${tab === k ? "primary" : ""}`} onClick={() => setTab(k)}>{n}</button>)}</div>

          {tab === "depto" && (
            <>
              <div className="amg-card amg-perfil-deptos" style={{ overflowX: "auto" }}>
                <TablaOrdenable className="amg-table compact" style={{ fontSize: 12.5 }}>
                  <thead><tr><th>Departamento</th>{cabComp}<th title="% Maestro frente al período anterior">Cambio</th><th title="Técnicos de campo activos en Personal: Maestro / Aprendiz">Técnicos M / A</th><th title="Minutos de los Maestros ÷ minutos de todos los técnicos activos">% capacidad Maestro</th><th title="% de carga Maestro menos % de capacidad Maestro. Positivo: hay más trabajo de Maestro que capacidad de Maestros">Brecha</th></tr></thead>
                  <tbody>
                    {deptos.map((d) => {
                      const abierto = abiertos.has(d.key);
                      return (
                        <Fragment key={d.key}>
                          <tr>
                            <td style={{ whiteSpace: "nowrap" }}><button className="amg-btn ghost" style={{ padding: 0, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }} onClick={() => alternar(d.key)}>{abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{d.nombre}</button>{d.coord && <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{d.coord}</div>}</td>
                            <Celdas c={d} />
                            <td><Cambio n={d.cambio} /></td>
                            <td className="amg-mono">{d.cap.maestros} / {d.cap.aprendices}</td>
                            <td className="amg-mono">{d.pctCapM === null ? "-" : fmtPct(d.pctCapM)}</td>
                            <td className="amg-mono" style={{ fontWeight: 700, color: d.brecha > 5 ? "var(--red)" : undefined }}>{d.brecha === null ? "-" : `${d.brecha > 0 ? "+" : ""}${dec(d.brecha)} pts`}</td>
                          </tr>
                          {abierto && (
                            <tr><td colSpan={conSin ? 12 : 11} style={{ padding: 0 }}>
                              <div style={{ background: "var(--panel-2)", padding: 8, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
                                <div className="amg-card amg-perfil-productos-depto" style={{ flex: "3 1 520px", maxHeight: 340, overflow: "auto" }}>
                                  <TablaOrdenable className="amg-table compact" style={{ fontSize: 12 }}>
                                    <thead><tr><th>Producto</th><th>Perfil asignable</th><th>Unidades</th><th>Carga ({unidadMedida})</th><th>% de la carga de {d.nombre}</th></tr></thead>
                                    <tbody>{productosDe(d.items).map((x) => <tr key={`${x.codigo}|${x.nombre}|${x.perfil}`}><td>{x.nombre}<div style={{ fontSize: 11, color: "var(--text-faint)" }}>{[x.codigo, x.linea, x.sublinea].filter(Boolean).join(" · ")}</div></td><td><ui.Badge text={x.perfil} color={x.perfil === "Maestro" ? "blue" : x.perfil === "Aprendiz" ? "amber" : "gray"} /></td><td className="amg-mono">{fmtInt(x.unidades)}</td><td className="amg-mono">{fmtInt(x.total)}</td><td className="amg-mono">{fmtPct(d.total ? (x.total / d.total) * 100 : 0)}</td></tr>)}</tbody>
                                  </TablaOrdenable>
                                </div>
                                <div className="amg-card" style={{ flex: "2 1 340px", maxHeight: 340, overflow: "auto" }}>
                                  <TablaOrdenable className="amg-table compact" style={{ fontSize: 12 }}>
                                    <thead><tr><th>Ciudad</th><th>Carga ({unidadMedida})</th><th>Composición</th><th>% Maestro</th></tr></thead>
                                    <tbody>{P.agrupar(d.items, (r) => r.ciudad || "Sin ciudad", medida).sort((a, b) => b.total - a.total).map((x) => <tr key={x.key}><td>{x.key}</td><td className="amg-mono">{fmtInt(x.total)}</td><td><Barra c={x} alto={12} /></td><td className="amg-mono">{fmtPct(x.pctM)}</td></tr>)}</tbody>
                                  </TablaOrdenable>
                                </div>
                              </div>
                            </td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {deptos.length === 0 ? vacio(conSin ? 12 : 11) : (
                      <tr style={{ fontWeight: 700, background: "var(--panel-2)" }}><td>TOTAL</td><Celdas c={total} /><td><Cambio n={cambio(total, totalPrevio)} /></td><td colSpan={3}></td></tr>
                    )}
                  </tbody>
                </TablaOrdenable>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>
                Pulsa un departamento para ver el perfil de cada producto y sus ciudades. <b>Maestro</b> = complejidad Alta o producto empotrable; lo demás lo puede tomar un <b>Aprendiz</b>. Los técnicos y su capacidad son los <b>activos hoy</b> en Personal (senior = Maestro, junior = Aprendiz). La <b>brecha</b> en rojo indica que el peso del trabajo de Maestro supera en más de 5 puntos al peso de los Maestros en la capacidad.
              </div>
            </>
          )}

          {tab === "dia" && (
            <>
              <div className="amg-card amg-perfil-grafica-dia" style={{ padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Composición de la carga por día (%)</div>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={dias.map((d) => ({ d: corta(d.key), valores: d.v, ...dato(d) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e7f1" vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} allowDataOverflow tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={tooltipPct} contentStyle={TIP} /><Legend formatter={textoLeyenda} />
                    {series.map((k) => <Bar key={k} dataKey={k} stackId="c" fill={COLOR[k]} stroke="#fff" strokeWidth={1} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Matriz titulo="Departamento por día" filas={deptos} columnas={dias.map((d) => d.key)} por="dia" medida={medida} />
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
                <div className="amg-card amg-perfil-dias" style={{ flex: "3 1 620px", overflow: "auto", maxHeight: 460 }}>
                  <TablaOrdenable className="amg-table compact" style={{ fontSize: 12.5 }}>
                    <thead><tr><th>Fecha</th>{cabComp}</tr></thead>
                    <tbody>{dias.slice().reverse().map((d) => <tr key={d.key}><td style={{ whiteSpace: "nowrap" }}>{P.DIAS_SEMANA[P.diaSemana(d.key)].slice(0, 3)} {larga(d.key)}</td><Celdas c={d} /></tr>)}{dias.length === 0 && vacio(conSin ? 8 : 7)}</tbody>
                  </TablaOrdenable>
                </div>
                <div className="amg-card amg-perfil-semana" style={{ flex: "2 1 360px", overflowX: "auto" }}>
                  <TablaOrdenable className="amg-table compact" style={{ fontSize: 12.5 }}>
                    <thead><tr><th>Día de la semana</th><th>Promedio por día ({unidadMedida})</th><th>Composición</th><th>% Maestro</th></tr></thead>
                    <tbody>{semana.map((s) => <tr key={s.key}><td>{P.DIAS_SEMANA[s.key]}</td><td className="amg-mono">{fmtInt(s.total / s.nDias)}</td><td><Barra c={s} alto={12} /></td><td className="amg-mono">{fmtPct(s.pctM)}</td></tr>)}{semana.length === 0 && vacio(4)}</tbody>
                  </TablaOrdenable>
                </div>
              </div>
            </>
          )}

          {tab === "tendencia" && (
            <>
              <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>Agrupar por</span>
                {[["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]].map(([k, n]) => <button key={k} className={`amg-btn amg-perfil-por-${k} ${por === k ? "primary" : ""}`} onClick={() => setPor(k)}>{n}</button>)}
                <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Para ver más historia usa «90 días» o «6 meses». El primer y el último período pueden estar incompletos.</span>
              </div>
              <div className="amg-card amg-perfil-grafica-tendencia" style={{ padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Peso de cada perfil en la carga (%)</div>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={periodos.map((d) => ({ d: etiqueta(d.key, por), valores: d.v, ...dato(d) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e7f1" /><XAxis dataKey="d" tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={tooltipPct} contentStyle={TIP} /><Legend formatter={textoLeyenda} />
                    {series.map((k) => <Line key={k} dataKey={k} stroke={COLOR[k]} strokeWidth={2} dot={{ r: 4 }} />)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="amg-card" style={{ padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Carga por perfil ({unidadMedida})</div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={periodos.map((d) => ({ d: etiqueta(d.key, por), ...d.v }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e7f1" vertical={false} /><XAxis dataKey="d" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v) => `${fmtInt(v)} ${unidadMedida}`} contentStyle={TIP} /><Legend formatter={textoLeyenda} />
                    {series.map((k) => <Bar key={k} dataKey={k} stackId="c" fill={COLOR[k]} stroke="#fff" strokeWidth={1} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Matriz titulo="Departamento por período" filas={deptos} columnas={periodos.map((p) => p.key)} por={por} medida={medida} />
              <div className="amg-card amg-perfil-periodos" style={{ overflowX: "auto" }}>
                <TablaOrdenable className="amg-table compact" style={{ fontSize: 12.5 }}>
                  <thead><tr><th>Período</th>{cabComp}<th title="% Maestro frente al período de la fila anterior">Cambio</th></tr></thead>
                  <tbody>{periodos.map((p) => <tr key={p.key}><td style={{ whiteSpace: "nowrap" }}>{etiqueta(p.key, por)}</td><Celdas c={p} /><td><Cambio n={p.cambio} /></td></tr>)}{periodos.length === 0 && vacio(conSin ? 9 : 8)}</tbody>
                </TablaOrdenable>
              </div>
            </>
          )}

          {tab === "producto" && (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
                <button className={`amg-btn amg-perfil-por-producto ${agruparPor === "producto" ? "primary" : ""}`} onClick={() => setAgruparPor("producto")}>Producto</button>
                <button className={`amg-btn amg-perfil-por-linea ${agruparPor === "linea" ? "primary" : ""}`} onClick={() => setAgruparPor("linea")}>Línea y sublínea</button>
                {select("amg-perfil-perfil", perfil, setPerfil, "Todos los perfiles", P.PERFILES.map((n) => [n, n]), 160)}
                <input className="amg-input amg-perfil-busca" style={{ width: 240 }} placeholder="Buscar código, producto o línea..." value={busca} onChange={(e) => setBusca(e.target.value)} />
                <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{fmtInt(productos.length)} {agruparPor === "linea" ? "línea(s)" : "producto(s)"}</span>
              </div>
              <div className="amg-card amg-perfil-tabla-productos" style={{ overflowX: "auto" }}>
                <TablaOrdenable paginar={{ datos: productos, pagina, porPagina: PAGINA, alOrdenar: () => setPagina(0) }} className="amg-table compact" style={{ fontSize: 12.5 }}>
                  <thead><tr>{agruparPor === "producto" && <><th>Código</th><th>Producto</th></>}<th>Línea</th><th>Sublínea</th><th>Complejidad</th><th>Empotrable</th><th>Perfil asignable</th><th>Unidades</th><th>Carga ({unidadMedida})</th><th>% de la carga</th></tr></thead>
                  <tbody>
                    {productos.map((x) => (
                      <tr key={`${x.codigo}|${x.nombre}|${x.linea}|${x.sublinea}|${x.perfil}`}>
                        {agruparPor === "producto" && <><td className="amg-mono">{x.codigo || "-"}</td><td>{x.nombre}</td></>}<td>{x.linea || "-"}</td><td>{x.sublinea || "-"}</td><td>{x.complejidad || "-"}</td><td>{x.empotrable ? "Sí" : "No"}</td>
                        <td><ui.Badge text={x.perfil} color={x.perfil === "Maestro" ? "blue" : x.perfil === "Aprendiz" ? "amber" : "gray"} /></td><td className="amg-mono">{fmtInt(x.unidades)}</td><td className="amg-mono">{fmtInt(x.total)}</td><td className="amg-mono">{fmtPct(total.total ? (x.total / total.total) * 100 : 0)}</td>
                      </tr>
                    ))}
                    {productos.length === 0 && vacio(10)}
                  </tbody>
                </TablaOrdenable>
              </div>
              {productos.length > PAGINA && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 12.5 }}>
                  <button className="amg-btn" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>Anterior</button>
                  <span>Página {pagina + 1} de {Math.ceil(productos.length / PAGINA)}</span>
                  <button className="amg-btn" disabled={(pagina + 1) * PAGINA >= productos.length} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
