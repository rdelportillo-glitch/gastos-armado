import { useState, useMemo, useRef, useEffect } from "react";
import { AlertTriangle, Ban, Check, Plus, X, CalendarPlus, Copy, MessageCircle, ChevronLeft, ChevronRight } from "lucide-react";
import * as T from "./lib/tarifas";
import * as G from "./lib/leads";
import * as C from "./lib/causalesParticulares";
import { buscarServicios, cargados } from "./lib/consultaServicio";
import LeadConsulta from "./LeadConsulta";
import { llenar, nombreAsesor, PASOS_SIN_RESPUESTA, cuentasDePago } from "./lib/guiones";
import { enlaceCatalogo } from "./lib/tv/catalogoPdf";
import { DEPARTAMENTOS_CO, CITIES_BY_DEPARTMENT } from "./lib/colombiaData";
import { enlaceChat, usuarioWsp } from "./lib/whatsapp";
import * as TV from "./lib/tv/tvData";
import { precioDe } from "./lib/tv/particulares";
import { locate } from "./lib/asignacion/engine.js";
import TvLista from "./TvLista";
import { useEstrato, TarifaEstrato, avisoEstrato } from "./TvEstrato";

/* ============================================================================
   CONVERSACIÓN GUIADA (Comercial → Leads): saludo → ubicación → cotización → diagnóstico → objeciones → cierre y programación → cobro.
   Cada paso trae el mensaje sugerido (se puede ajustar antes de enviarlo) y los datos que hay que anotar.
   WhatsApp se abre con el texto escrito; quien atiende lo envía.
============================================================================ */

const PASOS = [["saludo", "Saludo"], ["ubicacion", "Ubicación"], ["cotizacion", "Cotización"], ["diagnostico", "Diagnóstico"], ["objeciones", "Objeciones"], ["sinrespuesta", "Sin respuesta"], ["cierre", "Cierre"], ["cobro", "Cobro"]];
const okBox = { background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" };
// Estos resultados salen de «¿Por qué escribe?» (o de Ubicación, «Sin cobertura»): en Cierre no se repiten.
// Diagnóstico: visita gratuita antes de instalar. [clave, botón, cómo se dice en el mensaje]
const OBJETIVOS_VISITA = [["confirmar", "Confirmar la cotización", "para confirmar en el sitio la cotización que te enviamos"], ["medir", "Medir antes de instalar", "para tomar medidas y decirte a tiempo si debes hacer alguna remodelación o ajuste antes de la instalación"]];
const FUERA_DE_CIERRE = ["Sin cobertura", "No prestamos el servicio", G.VACANTE, G.CONSULTA];
const vacio = () => ({ linea: "", sublinea: "", cantidad: 1, detalle: "" });
const primero = (s) => String(s || "").trim().split(/\s+/)[0] || "";
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "");
const grid = { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 };

// Mensaje sugerido: editable antes de copiarlo o abrirlo en WhatsApp.
function Guion({ titulo, texto, telefono, clave, onUsar }) {
  const [propio, setPropio] = useState(null); // lo ajustado a mano para este cliente
  const [copiado, setCopiado] = useState(false);
  const valor = propio && propio.de === texto ? propio.texto : texto;
  const usuario = usuarioWsp(telefono);
  const enlace = enlaceChat(telefono, valor);
  const copiar = async () => { if (onUsar) onUsar(); try { await navigator.clipboard.writeText(valor); setCopiado(true); setTimeout(() => setCopiado(false), 1500); } catch (e) { window.prompt("Copia el mensaje:", valor); } };
  return (
    <div className="amg-guion" data-guion={clave} style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 10, background: "var(--panel-2)", marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-dim)" }}>Mensaje sugerido · {titulo}</span>
        <span style={{ display: "flex", gap: 6 }}>
          <button type="button" className="amg-btn ghost amg-guion-copiar" style={{ fontSize: 12, padding: "2px 8px" }} onClick={copiar}>{copiado ? <Check size={12} /> : <Copy size={12} />} {copiado ? "Copiado" : "Copiar"}</button>
          {enlace
            ? <a className="amg-btn amg-guion-wsp" style={{ fontSize: 12, padding: "2px 8px", textDecoration: "none" }} href={enlace} target="_blank" rel="noreferrer" onClick={usuario ? copiar : onUsar}><MessageCircle size={12} /> Abrir en WhatsApp</a>
            : <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Escribe el teléfono o @usuario para abrir WhatsApp</span>}
        </span>
      </div>
      <textarea className="amg-textarea amg-guion-texto" rows={Math.min(["gracias", "jamarOtro", "jamarNoEsta", "diagnostico"].includes(clave) ? 18 : 7, Math.max(2, valor.split("\n").length + Math.floor(valor.length / 110)))} style={{ fontSize: 12.5 }} value={valor} onChange={(e) => setPropio({ de: texto, texto: e.target.value })} />
      {usuario && <div className="amg-guion-usuario" style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Si el enlace no abre el chat, busca @{usuario} en WhatsApp y pega el mensaje: al abrir queda copiado.</div>}
    </div>
  );
}

export default function LeadModal({ ui, session, leads, services, technicians, lead, pasoInicial, aviso, tarifas, causales, insumosVenta = [], geo, masters, tvCfg, guiones, orden, estadoServicio, visitaOrden, onClose, onSave, onCobro }) {
  // Al volver a abrir se sigue en la etapa donde se guardó (sql/117). Los registros anteriores se ubican por lo que ya tienen anotado.
  const etapaGuardada = PASOS.some(([k]) => k === lead?.etapa) ? lead.etapa : "";
  const [paso, setPaso] = useState(pasoInicial || etapaGuardada || (!lead ? "saludo" : lead.orden_no ? "cobro" : lead.productos?.length ? "cierre" : lead.ciudad ? "cotizacion" : "saludo"));
  const [f, setF] = useState(() => ({
    fecha: lead?.fecha || G.hoyLocal(), canal: lead?.canal || "WhatsApp", nombre: lead?.nombre || "", telefono: lead?.telefono || "",
    departamento: lead?.departamento || "", ciudad: lead?.ciudad || "", barrio: lead?.barrio || "", direccion: lead?.direccion || "",
    resultado: lead?.resultado || "En seguimiento", motivo: lead?.motivo || "", nota: "",
  }));
  // Un renglón nuevo empieza con la primera causal activa (normalmente Armado); los guardados antes de las causales no la traen.
  const nuevo = () => ({ ...vacio(), causal: C.activas(causales)[0]?.nombre || "" });
  const [productos, setProductos] = useState(() => { const m = G.muebles(lead?.productos); return m.length ? m.map((p) => ({ ...p })) : [nuevo()]; });
  // Instalación de TV y soporte dentro de la misma cotización. valorEd: el valor ya cotizado o ajustado a mano (null = el de la tarifa).
  // Insumos para la venta (Full Fresh...) y, si aplica, el cobro del domicilio.
  const [insumos, setInsumos] = useState(() => G.insumosDe(lead?.productos).map((p) => ({ ...p })));
  const [domicilio, setDomicilio] = useState(() => G.domicilioDe(lead?.productos) || "");
  const tvGuardada = G.itemTv(lead?.productos);
  const [tvCot, setTvCot] = useState(() => ({ quiere: tvGuardada?.tv.quiere || "", tvs: tvGuardada?.tv.tvs?.length ? tvGuardada.tv.tvs : TV.tvsDeOferta(null), valorEd: tvGuardada?.tv.quiere === "si" ? String(tvGuardada.valor ?? "") : null }));
  const [descuento, setDescuento] = useState(() => G.descuentoDe(lead?.productos)); // % ofrecido sobre el armado (no aplica a TV, insumos ni domicilio)
  const [objeciones, setObjeciones] = useState(() => [...(lead?.objeciones || [])]);
  const [abierta, setAbierta] = useState(() => (lead?.objeciones || []).slice(-1)[0] || "");
  const [cobro, setCobro] = useState(() => ({ pagos: lead?.pagos || [], valor_cobrar: lead?.valor_cobrar ?? null }));
  const [enviados, setEnviados] = useState({}); // recordatorios copiados o abiertos en WhatsApp en esta visita
  // La visita queda anotada en el historial (sin columnas nuevas): se retoma lo último que se guardó.
  const visitaGuardada = [...(lead?.gestiones || [])].reverse().find((g) => g.paso === "diagnostico" && g.diagnostico)?.diagnostico;
  const [visita, setVisita] = useState(() => ({ para: visitaGuardada?.para || "confirmar", fecha: visitaGuardada?.fecha || "" }));
  const [visitaEnviada, setVisitaEnviada] = useState("");
  // La inspección ya programada (servicio particular aparte del que se vende): mientras siga abierta no se programa otra.
  const ordenVisita = [...(lead?.gestiones || [])].reverse().find((g) => g.diagnostico?.orden_no)?.diagnostico;
  const visitaAbierta = !!ordenVisita && !(visitaOrden && ["Cancelada", "Realizada"].includes(visitaOrden.estado));
  const [error, setError] = useState(aviso || "");
  const [busy, setBusy] = useState(false);

  // Cada renglón cruza el tarifario igual que en Programación.
  const eleccion = (p) => T.eleccionDe(tarifas, { tarifa: { linea: p.linea, sublinea: p.sublinea, ...(p.tamano !== undefined ? { tamano: p.tamano } : {}), ...(p.valor !== undefined ? { valor: p.valor } : {}), manual: p.manual } });
  // Valor de un renglón: el ya cotizado o escrito a mano; si no, el del tarifario por el porcentaje de su causal.
  const calculo = (p) => {
    const e = eleccion(p);
    const guardado = !T.sinValor(p.valor);
    const porcentaje = guardado && p.pct !== undefined ? p.pct : C.porcentajeDe(causales, p.causal);
    return { e, porcentaje, valor: e.manual || guardado ? e.valor : C.valorConPorcentaje(e.deTarifa, porcentaje) };
  };
  const causalDe = (p, porcentaje) => (p.causal ? { causal: p.causal, pct: porcentaje } : {});
  const completos = productos.filter((p) => p.linea).map((p) => {
    if (p.linea === G.OTRA_LINEA) return { ...causalDe(p, C.porcentajeDe(causales, p.causal)), linea: p.linea, sublinea: "", tamano: "", cantidad: Number(p.cantidad) || 1, detalle: (p.detalle || "").trim(), valor: T.sinValor(p.valor) ? null : Number(p.valor), ...(T.sinValor(p.valor) ? {} : { manual: true, ...(descuento ? { desc: descuento } : {}) }) };
    const { e, porcentaje, valor } = calculo(p);
    return { ...causalDe(p, porcentaje), linea: p.linea, sublinea: p.sublinea, ...(e.tamano !== undefined ? { tamano: e.tamano } : {}), cantidad: Number(p.cantidad) || 1, detalle: (p.detalle || "").trim(), valor, ...(e.manual && valor !== null ? { manual: true } : {}), ...(descuento && valor !== null ? { desc: descuento } : {}) };
  });
  // Tarifa de la instalación según las pulgadas y el estrato del barrio, igual que en Instalación de TV.
  const lugar = geo ? G.ubicacionEnMaestro(geo, f) : null;
  const zona = masters && lugar?.city ? locate(masters.M, masters.idx, lugar.department, lugar.city, lugar.neighborhood).zona || "" : "";
  const est = useEstrato(zona, null, lugar?.department || f.departamento, tvCfg);
  const cfgTv = TV.cfgEstrato(tvCfg, est.estrato);
  const defsTv = TV.accionesDisponibles(tvCfg, null);
  const precioTv = precioDe(tvCfg, null, { tvs: tvCot.tvs, estrato: est.estrato });
  const valorTv = tvCot.valorEd ?? (precioTv.total ? String(precioTv.total) : "");
  const tvProgramada = tvGuardada?.tv.servicio || "";
  const conTv = G.llevaTv(completos, tvCfg.sublineas);
  const detalleTv = tvCot.tvs.map((x) => [x.pulgadas ? `${x.pulgadas}"` : "", ...defsTv.filter((a) => (x.acciones || {})[a.key]).map((a) => a.nombre)].filter(Boolean).join(" + ")).filter(Boolean).join("; ");
  const renglonTv = tvProgramada ? tvGuardada : !tvCot.quiere ? null : {
    linea: G.TV_LINEA, sublinea: "", tamano: "", cantidad: 1, detalle: tvCot.quiere === "si" ? detalleTv : "",
    valor: tvCot.quiere === "si" && Number(valorTv) > 0 ? Number(valorTv) : null,
    tv: { quiere: tvCot.quiere, ...(tvCot.quiere === "si" ? { tvs: tvCot.tvs, estrato: est.estrato ?? null } : {}) },
  };
  const insumosElegidos = insumos.filter((p) => p.productId).map((p) => ({ insumo: true, productId: p.productId, nombre: p.nombre, cantidad: Math.max(1, Math.floor(Number(p.cantidad) || 1)), valor: Number(p.valor) || 0 }));
  const conInsumos = [...completos, ...insumosElegidos, ...(insumosElegidos.length && Number(domicilio) > 0 ? [{ domicilio: true, cantidad: 1, valor: Number(domicilio) }] : [])];
  const todos = renglonTv ? [...conInsumos, renglonTv] : conInsumos;
  const total = G.valorDeProductos(todos);
  const ahorro = G.ahorroDe(todos);
  const renglonDescuento = ahorro > 0 ? `\n🎁 Descuento del ${descuento} % en el armado: ahorras ${G.cop(ahorro)} (antes ${G.cop(total + ahorro)}).` : "";
  const ficha = { ...(lead || {}), resultado: f.resultado, valor_cotizado: total, pagos: cobro.pagos, valor_cobrar: cobro.valor_cobrar };
  const aCobrar = G.valorCobrar(ficha);
  const repetidos = G.mismoTelefono(leads, f.telefono, lead?.id);
  const fueraDeZona = geo && f.ciudad && f.departamento && !G.ubicacionEnMaestro(geo, f).city;
  const barrios = geo && f.ciudad ? (() => { const u = G.ubicacionEnMaestro(geo, f); const d = geo.deptos.find((x) => x.name === u.department); return d && u.city ? geo.barrios(d.region, u.city) : []; })() : [];

  const datosGuion = {
    nombre: capital(primero(f.nombre)), asesor: nombreAsesor(session.name) || "tu asesor", ciudad: f.ciudad || "tu zona",
    productos: G.cotizados(todos).map((p) => `• ${p.domicilio ? "" : `${p.cantidad} x `}${G.nombreDe(p)}${T.sinValor(p.valor) ? "" : `: ${G.cop(G.valorNeto(p) * p.cantidad)}`}`).join("\n") + renglonDescuento,
    web: guiones.web || "", catalogo: guiones.catalogo || enlaceCatalogo(tvCfg.catalogo),
    departamento: f.departamento || "tu departamento",
    direccion: [orden?.address || f.direccion, orden?.neighborhood || f.barrio, orden?.city || f.ciudad].map((x) => String(x || "").trim()).filter(Boolean).join(", "),
    recibe: String(orden?.customer_name || f.nombre || "").trim(), cuentas: cuentasDePago(guiones, tvCfg.datosPago),
    valor: G.cop(aCobrar), saldo: G.cop(G.saldo(ficha)), pagado: G.cop(G.cobrado(ficha)), orden: lead?.orden_no || "", fecha: orden ? ui.fmtDate(orden.scheduled_date) : "",
  };
  const guion = (key, titulo, extra) => <Guion key={key} clave={key} titulo={titulo} telefono={f.telefono} texto={llenar(guiones.pasos[key], extra ? { ...datosGuion, ...extra } : datosGuion)} />;

  const faltanCuentas = !datosGuion.cuentas && <div className="amg-m-sincuentas" style={{ fontSize: 12, color: "var(--accent)", marginTop: 6 }}>Este mensaje todavía no lleva las cuentas ni las llaves: el administrador las escribe en la pestaña Guiones o en Instalación de TV → Configuración.</div>;
  const cambiar = (i, cambios) => setProductos((l) => l.map((p, k) => (k === i ? { ...p, ...cambios } : p)));
  const elegir = (i, sel) => setProductos((l) => l.map((p, k) => (k === i ? { cantidad: p.cantidad, detalle: p.detalle, causal: p.causal, ...sel } : p))); // al cambiar la elección, el valor vuelve a salir del tarifario
  // Al cambiar la causal, el valor del tarifario se recalcula; el escrito a mano se respeta.
  const cambiarCausal = (i, causal) => setProductos((l) => l.map((p, k) => { if (k !== i) return p; const { valor, pct, ...resto } = p; return { ...resto, causal, ...(p.manual || p.linea === G.OTRA_LINEA ? { valor } : {}) }; }));
  const cambiarInsumo = (i, cambios) => setInsumos((l) => l.map((p, k) => (k === i ? { ...p, ...cambios } : p)));
  const elegirInsumo = (i, id) => { const x = insumosVenta.find((v) => v.id === id); cambiarInsumo(i, { productId: id, nombre: x?.nombre || "", valor: x?.precio || 0 }); }; // el precio queda como se cotizó
  const activas = guiones.objeciones.filter((o) => o.activo !== false);
  const marcar = (titulo) => { setObjeciones((l) => (l.includes(titulo) ? l : [...l, titulo])); setAbierta(titulo); };
  const quitar = (titulo) => { setObjeciones((l) => l.filter((x) => x !== titulo)); setAbierta(""); };
  // «Abandono» es No efectiva con ese motivo.
  // «Vacante» es No prestamos el servicio con su motivo.
  const cambiarResultado = (r) => setF((x) => {
    if (r === G.ABANDONO) return { ...x, resultado: "No efectiva", motivo: G.MOTIVO_ABANDONO };
    if (r === G.VACANTE) return { ...x, resultado: "No prestamos el servicio", motivo: G.MOTIVO_VACANTE };
    if (r === G.CONSULTA) return { ...x, resultado: "No prestamos el servicio", motivo: G.MOTIVO_CONSULTA };
    if (r === G.MOTIVO_FABRICACION) return { ...x, resultado: "No prestamos el servicio", motivo: G.MOTIVO_FABRICACION };
    if (r === G.MOTIVO_SIN_DEPARTAMENTO) return { ...x, resultado: "Sin cobertura", motivo: G.MOTIVO_SIN_DEPARTAMENTO };
    if (r === G.MOTIVO_OTRO_SERVICIO) return { ...x, resultado: "No prestamos el servicio", motivo: `${G.MOTIVO_OTRO_SERVICIO}: ` };
    const antes = [G.MOTIVO_ABANDONO, G.MOTIVO_VACANTE, G.MOTIVO_CONSULTA, G.MOTIVO_FABRICACION, G.MOTIVO_SIN_DEPARTAMENTO].includes(x.motivo) || G.servicioPedido(x.motivo) !== null ? "" : x.motivo;
    return { ...x, resultado: r, motivo: r === "No efectiva" ? antes || objeciones.slice(-1)[0] || "" : antes };
  });
  const enviadoAntes = (k) => [...(lead?.gestiones || [])].reverse().find((g) => g.paso === k);
  const abandono = G.estadoDe(f) === G.ABANDONO;
  const vacante = G.estadoDe(f) === G.VACANTE; // pregunta por trabajo: sin ubicación, cotización ni cobro
  const puedeSerVacante = !lead?.orden_no && !cobro.pagos.length;
  const consulta = G.estadoDe(f) === G.CONSULTA; // ya es cliente de Jamar y pregunta por su servicio
  const fabricacion = f.resultado === "No prestamos el servicio" && f.motivo === G.MOTIVO_FABRICACION; // pide fabricar: solo se le responde con el catálogo
  const sinDepartamento = f.resultado === "Sin cobertura" && f.motivo === G.MOTIVO_SIN_DEPARTAMENTO; // no llegamos a su departamento: solo se le responde
  const pedido = G.servicioPedido(f.motivo);
  const otroServicio = f.resultado === "No prestamos el servicio" && pedido !== null; // pide un trabajo que no hacemos
  const noPrestamos = sinDepartamento || otroServicio;
  const aparte = vacante || consulta || fabricacion || noPrestamos; // sin pasos de cotización
  // Mientras no escriban otra cosa, se busca por el teléfono del contacto.
  const [busqueda, setBusqueda] = useState(null);
  const textoBuscado = busqueda ?? (usuarioWsp(f.telefono) || G.soloDigitos(f.telefono).length < 10 ? "" : f.telefono);
  const hallados = useMemo(() => (consulta ? buscarServicios(services, textoBuscado, technicians, G.hoyLocal()) : []), [consulta, services, textoBuscado, technicians]);
  const [elegido, setElegido] = useState("");
  const servicioSel = hallados.find((h) => h.clave === elegido) || hallados[0] || null;

  const guardar = async (yProgramar, yVisita) => {
    setError("");
    const falta = (p, texto) => { setPaso(p); setError(texto); };
    if (!f.fecha) return falta("saludo", "Falta la fecha.");
    const conArroba = f.telefono.includes("@");
    if (conArroba && !usuarioWsp(f.telefono)) return falta("saludo", "Revisa el usuario de WhatsApp: @ seguido de letras, números, punto o guion bajo, sin espacios.");
    if (!conArroba && G.soloDigitos(f.telefono).length < 7) return falta("saludo", "Falta el teléfono del cliente. Si solo tienes su usuario de WhatsApp, escríbelo con @ al inicio.");
    if (sinDepartamento && !f.departamento) return falta("saludo", "Elige el departamento desde donde escriben: sirve para saber dónde falta cobertura.");
    if (f.resultado === "Sin cobertura" && !sinDepartamento && !f.ciudad.trim()) return falta("ubicacion", "Escribe la ciudad desde donde escriben: sirve para saber dónde falta cobertura.");
    if (otroServicio && !pedido.trim()) return falta("saludo", "Escribe qué servicio pide: sirve para saber qué más nos están buscando.");
    const malo = !aparte && completos.find((p) => (p.linea === G.OTRA_LINEA ? !p.detalle : !p.sublinea));
    if (malo) return falta("cotizacion", malo.linea === G.OTRA_LINEA ? "Escribe qué producto piden en «OTRO»." : `Falta la sublínea de ${malo.linea}.`);
    if (!aparte && renglonTv && !tvProgramada && tvCot.quiere === "si") {
      if (tvCot.tvs.some((x) => !(Number(x.pulgadas) > 0))) return falta("cotizacion", "Escribe las pulgadas del TV para cotizar la instalación.");
      if (avisoEstrato(est)) return falta("cotizacion", avisoEstrato(est));
      if (!(Number(valorTv) > 0)) return falta("cotizacion", "Falta el valor de la instalación de TV.");
    }
    if (yProgramar && conTv && !renglonTv) return falta("cotizacion", "Pregúntale si requiere la instalación del TV y el soporte, y marca Sí o No.");
    if (f.resultado === "No efectiva" && !f.motivo) return falta("cierre", "Elige el motivo por el que no quiso el servicio.");
    const cambio = !lead || G.estadoDe(lead) !== G.estadoDe(f) || f.nota.trim();
    const recordatorios = PASOS_SIN_RESPUESTA.filter(([k]) => enviados[k]).map(([k, t]) => ({ fecha: enviados[k], usuario: session.name || "", resultado: G.estadoDe(f), nota: `${t} enviado`, paso: k }));
    // En una consulta de Jamar queda anotado qué servicio se revisó (sin guardar la cédula).
    const revisado = !consulta || textoBuscado.replace(/\D/g, "").length < 5 ? ""
      : servicioSel ? `Consultó el servicio ${servicioSel.servicio} del ${ui.fmtDate(servicioSel.fecha)}: ${servicioSel.etiqueta}` : "Consultó un servicio que no aparece en la plataforma";
    const yaAnotado = revisado && (lead?.gestiones || []).some((g) => String(g.nota || "").startsWith(revisado));
    const gestiones = [...(lead?.gestiones || []), ...recordatorios, ...(cambio || (revisado && !yaAnotado) ? [{ fecha: new Date().toISOString(), usuario: session.name || "", resultado: G.estadoDe(f), nota: [revisado, f.nota.trim()].filter(Boolean).join(". "), ...(consulta && servicioSel ? { servicio: servicioSel.servicio } : {}) }] : [])];
    // La visita de diagnóstico: cuando se envió el mensaje o cambió la fecha o el objetivo.
    if (!aparte && (visitaEnviada || (visita.fecha && (visita.fecha !== visitaGuardada?.fecha || visita.para !== visitaGuardada?.para)))) {
      const objetivo = OBJETIVOS_VISITA.find(([k]) => k === visita.para)[1].toLowerCase();
      gestiones.push({ fecha: visitaEnviada || new Date().toISOString(), usuario: session.name || "", resultado: G.estadoDe(f), paso: "diagnostico", diagnostico: visita, nota: `Diagnóstico gratuito (${objetivo})${visita.fecha ? ` para el ${ui.fmtDate(visita.fecha)}` : ""}${visitaEnviada ? ": mensaje enviado" : ""}` });
    }
    if (descuento !== G.descuentoDe(lead?.productos)) gestiones.push({ fecha: new Date().toISOString(), usuario: session.name || "", resultado: G.estadoDe(f), paso: "descuento", nota: descuento ? `Descuento ofrecido: ${descuento} % en el armado (ahorra ${G.cop(ahorro)})` : "Se quitó el descuento" });
    const { nota, ...datos } = f;
    setBusy(true);
    try {
      await onSave({ ...datos, nombre: f.nombre.trim() || null, telefono: f.telefono.trim(), departamento: f.departamento || null, ciudad: f.ciudad.trim() || null, barrio: f.barrio.trim() || null, direccion: f.direccion.trim() || null, motivo: f.resultado === "No efectiva" || aparte ? f.motivo.trim() : null, productos: todos, valor_cotizado: total, objeciones, gestiones, etapa: aparte ? null : paso }, yProgramar, yVisita ? visita : null);
    } catch (e) { setError(`No se pudo guardar: ${e.message}`); setBusy(false); }
    return undefined;
  };

  const lbl = (t, req) => <label className="amg-label">{t}{req ? " *" : ""}</label>;
  const puedeProgramar = !lead?.orden_no && !["Sin cobertura", "No prestamos el servicio", "No efectiva"].includes(f.resultado);
  const sel = { fontSize: 12, padding: "3px 6px" };
  const indice = PASOS.findIndex(([k]) => k === paso);
  return (
    <ui.Modal title={lead ? `Conversación ${G.numeroDe(lead)}` : "Nueva conversación"} onClose={onClose} width={900}
      footer={<>
        {!aparte && <><button className="amg-btn amg-l-anterior" style={{ marginRight: "auto" }} disabled={indice === 0} onClick={() => setPaso(PASOS[indice - 1][0])}><ChevronLeft size={14} /> Anterior</button>
        <button className="amg-btn amg-l-siguiente" disabled={indice === PASOS.length - 1} onClick={() => setPaso(PASOS[indice + 1][0])}>Siguiente <ChevronRight size={14} /></button></>}
        <button className="amg-btn" onClick={onClose}>Cerrar</button>
        {puedeProgramar && <button className="amg-btn amg-l-guardar-programar" disabled={busy || !geo} onClick={() => guardar(true)}><CalendarPlus size={14} /> Guardar y programar</button>}
        <button className="amg-btn primary amg-l-guardar" disabled={busy} onClick={() => guardar(false)}>{busy ? "Guardando..." : "Guardar"}</button></>}>
      {puedeSerVacante && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12, alignItems: "center", fontSize: 12.5 }}>
          <span style={{ color: "var(--text-dim)", marginRight: 4 }}>¿Por qué escribe?</span>
          <button type="button" className={`amg-btn amg-l-motivo-servicio ${aparte ? "" : "primary"}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { if (aparte) { setError(""); cambiarResultado("En seguimiento"); setPaso("saludo"); } }}>Quiere un servicio</button>
          <button type="button" className={`amg-btn amg-l-motivo-vacante ${vacante ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { setError(""); cambiarResultado(G.VACANTE); setPaso("saludo"); }}>Pregunta por vacantes</button>
          <button type="button" className={`amg-btn amg-l-motivo-jamar ${consulta ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { setError(""); cambiarResultado(G.CONSULTA); setPaso("saludo"); }}>Consulta su servicio (Jamar)</button>
          <button type="button" className={`amg-btn amg-l-motivo-fabricacion ${fabricacion ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { setError(""); cambiarResultado(G.MOTIVO_FABRICACION); setPaso("saludo"); }}>Pide fabricación</button>
          <button type="button" className={`amg-btn amg-l-motivo-departamento ${noPrestamos ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { if (!noPrestamos) { setError(""); cambiarResultado(G.MOTIVO_SIN_DEPARTAMENTO); setPaso("saludo"); } }}>No prestamos el servicio</button>
        </div>
      )}
      {puedeSerVacante && noPrestamos && (
        <div className="amg-m-porquenoprestamos" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12, alignItems: "center", fontSize: 12.5 }}>
          <span style={{ color: "var(--text-dim)", marginRight: 4 }}>¿Por qué no lo prestamos?</span>
          <button type="button" className={`amg-btn amg-l-no-cobertura ${sinDepartamento ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { if (!sinDepartamento) { setError(""); cambiarResultado(G.MOTIVO_SIN_DEPARTAMENTO); } }}>No llegamos a su departamento</button>
          <button type="button" className={`amg-btn amg-l-no-servicio ${otroServicio ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => { if (!otroServicio) { setError(""); cambiarResultado(G.MOTIVO_OTRO_SERVICIO); } }}>No tenemos ese servicio</button>
        </div>
      )}
      <div style={{ display: aparte ? "none" : "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {PASOS.map(([k, t], i) => <button type="button" key={k} data-paso={k} className={`amg-btn amg-paso ${paso === k ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => setPaso(k)}>{i + 1}. {t}</button>)}
      </div>
      {lead?.orden_no && <div className="amg-alert" style={{ marginBottom: 10, ...okBox }}><Check size={14} /> Servicio programado: {lead.orden_no}{orden ? ` para el ${ui.fmtDate(orden.scheduled_date)}` : ""}{estadoServicio ? ` · ${estadoServicio}` : ""}.</div>}
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}

      {(aparte || paso === "saludo") && (<>
        <div style={grid}>
          <div>{lbl("Fecha", true)}<input type="date" className="amg-input amg-m-fecha" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
          <div>{lbl("Canal", true)}<select className="amg-select amg-m-canal" value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}>{G.CANALES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div>{lbl("Teléfono o usuario WhatsApp", true)}<input className="amg-input amg-mono amg-m-telefono" placeholder="3001234567 o @usuario" value={f.telefono} onChange={(e) => { setError(""); setF({ ...f, telefono: e.target.value }); }} />
            {usuarioWsp(f.telefono) && <div className="amg-m-usuario" style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 3 }}>Para programar la visita se pide además un celular.</div>}</div>
          <div style={{ gridColumn: "1 / -1" }}>{lbl("Nombre del cliente")}<input className="amg-input amg-m-nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></div>
        </div>
        {repetidos.length > 0 && <div className="amg-m-repetido" style={{ fontSize: 12, color: "var(--accent)", marginTop: 5 }}>Este {usuarioWsp(f.telefono) ? "usuario" : "teléfono"} ya tiene {repetidos.length} registro(s): {repetidos.slice(0, 4).map((l) => `${G.numeroDe(l)} (${ui.fmtDate(l.fecha)}, ${l.resultado})`).join(" · ")}</div>}
        {!nombreAsesor(session.name) && <div className="amg-m-sinnombre" style={{ fontSize: 12, color: "var(--accent)", marginTop: 8 }}>Tu usuario no tiene nombre y apellido registrados. El administrador los pone en Usuarios → Editar → Nombre completo; después recarga la página.</div>}
        {vacante ? (<>
          {guion("vacantes", "Trabaja con nosotros")}
          <div style={{ marginTop: 10 }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Cargo que busca, ciudad..." /></div>
          <div className="amg-m-vacante" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Queda como <b>Vacante</b>: no cuenta en las cifras de ventas.</div>
        </>) : sinDepartamento ? (<>
          <div style={{ ...grid, marginTop: 10 }}>
            <div>{lbl("Departamento", true)}<select className="amg-select amg-m-depto" value={f.departamento} onChange={(e) => { setError(""); setF({ ...f, departamento: e.target.value, ciudad: "", barrio: "" }); }}><option value="">Seleccionar...</option>{DEPARTAMENTOS_CO.map((d) => <option key={d}>{d}</option>)}</select></div>
            <div>{lbl("Ciudad o municipio")}<input className="amg-input amg-m-ciudad" list="amg-lead-ciudades-depto" value={f.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })} />
              <datalist id="amg-lead-ciudades-depto">{(CITIES_BY_DEPARTMENT[f.departamento] || []).map((c) => <option key={c} value={c} />)}</datalist></div>
          </div>
          {guion("sinDepartamento", "No prestamos el servicio en su departamento")}
          <div style={{ marginTop: 10 }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Qué necesitaba..." /></div>
          <div className="amg-m-sindepto" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Queda como <b>Sin cobertura</b>.</div>
        </>) : otroServicio ? (<>
          <div style={{ marginTop: 10 }}>{lbl("¿Qué servicio pide?", true)}<input className="amg-input amg-m-servicio-pedido" list="amg-lead-no-hacemos" value={pedido} placeholder="Revisión de gas, fugas u otro" onChange={(e) => { setError(""); setF({ ...f, motivo: `${G.MOTIVO_OTRO_SERVICIO}: ${e.target.value}` }); }} />
            <datalist id="amg-lead-no-hacemos">{G.SERVICIOS_QUE_NO_HACEMOS.map((s) => <option key={s} value={s} />)}</datalist></div>
          {guion("otroServicio", "No manejamos ese servicio", {
            servicio: pedido.trim() ? pedido.trim().replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()) : "ese servicio",
          })}
          <div style={{ marginTop: 10 }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Qué necesitaba, desde dónde escribe..." /></div>
          <div className="amg-m-otroservicio" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Queda como <b>No prestamos el servicio</b> (no tenemos ese servicio).</div>
        </>) : fabricacion ? (<>
          {guion("fabricacion", "No manejamos fabricación")}
          <div style={{ marginTop: 10 }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Qué mueble quiere fabricar..." /></div>
          <div className="amg-m-fabricacion" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Queda como <b>No prestamos el servicio</b> (pide fabricación).</div>
        </>) : consulta ? (<>
          <LeadConsulta ui={ui} Guion={Guion} telefono={f.telefono} guiones={guiones} datos={datosGuion} texto={textoBuscado} onTexto={(t) => { setBusqueda(t); setElegido(""); }} hallados={hallados} sel={servicioSel} onSel={setElegido} cargado={cargados(services, G.hoyLocal())} />
          <div style={{ marginTop: 10 }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Qué preguntó y qué se le respondió..." /></div>
          <div className="amg-m-consulta" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Queda como <b>Consulta Jamar</b>: no cuenta en las cifras de ventas.</div>
        </>) : guion("saludo", "Saludo")}
        {(lead?.gestiones || []).length > 0 && (
          <div className="amg-m-historial" style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 10, maxHeight: 130, overflow: "auto" }}>
            <b>Historial</b>
            {[...lead.gestiones].reverse().map((g, i) => <div key={i} style={{ padding: "3px 0", borderTop: "1px solid var(--border)" }}><b>{String(g.fecha).slice(0, 10)}</b> · {g.usuario || "-"} · {g.resultado}{g.nota ? ` — ${g.nota}` : ""}</div>)}
          </div>
        )}
      </>)}

      {!aparte && paso === "ubicacion" && (<>
        <div style={grid}>
          <div>{lbl("Departamento")}<select className="amg-select amg-m-depto" value={f.departamento} onChange={(e) => setF({ ...f, departamento: e.target.value, ciudad: "", barrio: "" })}><option value="">Seleccionar...</option>{DEPARTAMENTOS_CO.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div>{lbl("Ciudad o municipio", f.resultado === "Sin cobertura")}<input className="amg-input amg-m-ciudad" list="amg-lead-ciudades" value={f.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })} />
            <datalist id="amg-lead-ciudades">{(CITIES_BY_DEPARTMENT[f.departamento] || []).map((c) => <option key={c} value={c} />)}</datalist></div>
          <div>{lbl("Barrio")}<input className="amg-input amg-m-barrio" list="amg-lead-barrios" value={f.barrio} onChange={(e) => setF({ ...f, barrio: e.target.value })} />
            <datalist id="amg-lead-barrios">{barrios.map((b) => <option key={b} value={b} />)}</datalist></div>
          <div style={{ gridColumn: "1 / -1" }}>{lbl("Dirección")}<input className="amg-input amg-m-direccion" value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} placeholder="Si ya la dio" /></div>
        </div>
        {fueraDeZona && <div className="amg-m-zona" style={{ fontSize: 12, color: "var(--accent)", marginTop: 5 }}>{f.ciudad} no está en el maestro de zonas: puede que no haya cobertura.</div>}
        {guion("ubicacion", "Pedir la ubicación")}
        {(fueraDeZona || f.resultado === "Sin cobertura") && guion("sinCobertura", "Sin cobertura")}
        {f.resultado === "Sin cobertura" ? <div style={{ fontSize: 12, marginTop: 6 }}>Marcado como <b>Sin cobertura</b>. Pulsa Guardar.</div>
          : f.ciudad.trim() && !lead?.orden_no && <button type="button" className="amg-btn amg-l-sincobertura" style={{ marginTop: 8 }} onClick={() => cambiarResultado("Sin cobertura")}>{fueraDeZona ? "Marcar «Sin cobertura»" : "No llegamos allí: marcar «Sin cobertura»"}</button>}
      </>)}

      {!aparte && paso === "cotizacion" && (<>
        {guion("productos", "Preguntar qué necesita")}
        <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", margin: "12px 0 6px" }}>Productos que pide</div>
        {productos.map((p, i) => {
          const otra = p.linea === G.OTRA_LINEA;
          const c = otra || !p.linea ? null : calculo(p);
          const e = c && c.e;
          const sinTarifa = e && e.sublinea && e.tamano !== undefined && e.deTarifa === null;
          const con = (lista, v) => (v && !lista.includes(v) ? [...lista, v] : lista);
          return (
            <div key={i} className="amg-m-producto" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 6 }}>
              <select className="amg-select amg-p-causal" style={{ ...sel, width: 108 }} title="Qué necesita el cliente" value={p.causal || ""} onChange={(ev) => cambiarCausal(i, ev.target.value)}>
                {!p.causal && <option value="">¿Qué necesita?</option>}{con(C.activas(causales).map((x) => x.nombre), p.causal).map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <select className="amg-select amg-p-linea" style={{ ...sel, width: 160 }} value={p.linea} onChange={(ev) => elegir(i, { linea: ev.target.value, sublinea: "" })}>
                <option value="">Línea</option>{con(T.lineasDe(tarifas), otra ? "" : p.linea).map((l) => <option key={l} value={l}>{l}</option>)}<option value={G.OTRA_LINEA}>OTRO (no está en la lista)</option>
              </select>
              {!otra && <select className="amg-select amg-p-sublinea" style={{ ...sel, width: 170 }} value={p.sublinea} disabled={!p.linea} onChange={(ev) => elegir(i, { linea: p.linea, sublinea: ev.target.value })}>
                <option value="">Sublínea</option>{con(p.linea ? T.sublineasDe(tarifas, p.linea) : [], p.sublinea).map((l) => <option key={l} value={l}>{l}</option>)}
              </select>}
              {e && e.tamanos.length > 1 && <select className="amg-select amg-p-tamano" style={{ ...sel, width: 130 }} value={e.tamano === undefined ? "__" : e.tamano} onChange={(ev) => elegir(i, ev.target.value === "__" ? { linea: p.linea, sublinea: p.sublinea } : { linea: p.linea, sublinea: p.sublinea, tamano: ev.target.value })}>
                <option value="__">Tamaño</option>{con(e.tamanos, e.tamano).map((x) => <option key={x} value={x}>{x || "Sin tamaño"}</option>)}
              </select>}
              <input className="amg-input amg-p-detalle" style={{ ...sel, flex: "1 1 120px", minWidth: 0 }} placeholder={otra ? "¿Qué piden? *" : "Detalle (color, referencia...)"} value={p.detalle || ""} onChange={(ev) => cambiar(i, { detalle: ev.target.value })} />
              <input type="number" min="1" className="amg-input amg-p-cantidad" style={{ ...sel, width: 62 }} title="Cantidad" value={p.cantidad} onChange={(ev) => cambiar(i, { cantidad: ev.target.value })} />
              {(otra || sinTarifa)
                ? <input type="number" min="0" className="amg-input amg-p-manual" style={{ ...sel, width: 104 }} placeholder="Valor c/u" title="No está en el tarifario: escribe el valor cotizado" value={p.valor ?? ""} onChange={(ev) => cambiar(i, { valor: ev.target.value === "" ? undefined : Math.max(0, Number(ev.target.value)), manual: true })} />
                : <span className="amg-mono amg-p-valor" style={{ fontSize: 12.5, fontWeight: 700, width: 104, textAlign: "right" }}>{c && c.valor !== null && e.tamano !== undefined ? (descuento ? <><s style={{ fontWeight: 400, color: "var(--text-faint)", marginRight: 4 }}>{G.cop(c.valor)}</s>{G.cop(G.valorNeto({ valor: c.valor, desc: descuento }))}</> : `${G.cop(c.valor)} c/u`) : ""}</span>}
              <button type="button" className="amg-btn ghost" style={{ padding: 3 }} title="Quitar" onClick={() => setProductos((l) => (l.length > 1 ? l.filter((_, k) => k !== i) : [nuevo()]))}><X size={13} /></button>
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="amg-btn ghost amg-p-agregar" style={{ fontSize: 12, padding: "2px 6px" }} onClick={() => setProductos((l) => [...l, nuevo()])}><Plus size={12} /> Otro producto</button>
          <button type="button" className="amg-btn ghost amg-i-agregar" style={{ fontSize: 12, padding: "2px 6px", marginRight: "auto" }} onClick={() => setInsumos((l) => [...l, { productId: "", nombre: "", cantidad: 1, valor: 0 }])}><Plus size={12} /> Insumo para la venta</button>
          <div className="amg-m-total" style={{ fontSize: 13.5 }}>Valor cotizado: <b>{G.cop(total)}</b>{ahorro > 0 && <span style={{ fontSize: 12, color: "var(--green)", marginLeft: 6 }}>con {descuento} % de descuento (ahorra {G.cop(ahorro)})</span>}</div>
        </div>
        <div className="amg-m-descuento" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginTop: 8, fontSize: 12.5 }}>
          Descuento en el armado
          {[0, ...G.DESCUENTOS].map((d) => <button type="button" key={d} className={`amg-btn amg-p-desc-${d} ${descuento === d ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => setDescuento(d)}>{d ? `${d} %` : "Sin descuento"}</button>)}
          <span style={{ fontSize: 11.5, color: "var(--text-faint)" }}>No aplica a la instalación de TV, insumos ni domicilio.{lead?.orden_no ? " El servicio ya está programado: cambia lo que se cobra, no la orden." : ""}</span>
        </div>
        {insumos.length > 0 && (
          <div className="amg-m-insumos" style={{ borderTop: "1px solid var(--border)", marginTop: 10, paddingTop: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)", marginBottom: 6 }}>Insumos para la venta</div>
            {!insumosVenta.length && <div style={{ fontSize: 12, color: "var(--accent)", marginBottom: 6 }}>No hay insumos en venta: actívalos en Ventas → Precios y comisiones.</div>}
            {insumos.map((p, i) => (
              <div key={i} className="amg-m-insumo" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 6 }}>
                <select className="amg-select amg-i-producto" style={{ ...sel, flex: "1 1 220px" }} value={p.productId} onChange={(ev) => elegirInsumo(i, ev.target.value)}>
                  <option value="">Insumo</option>{insumosVenta.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {G.cop(x.precio)}</option>)}
                  {p.productId && !insumosVenta.some((x) => x.id === p.productId) && <option value={p.productId}>{p.nombre}</option>}
                </select>
                <input type="number" min="1" className="amg-input amg-i-cantidad" style={{ ...sel, width: 62 }} title="Cantidad" value={p.cantidad} onChange={(ev) => cambiarInsumo(i, { cantidad: ev.target.value })} />
                <span className="amg-mono amg-i-valor" style={{ fontSize: 12.5, fontWeight: 700, width: 104, textAlign: "right" }}>{p.productId ? `${G.cop(p.valor)} c/u` : ""}</span>
                <button type="button" className="amg-btn ghost amg-i-quitar" style={{ padding: 3 }} title="Quitar" onClick={() => setInsumos((l) => l.filter((_, k) => k !== i))}><X size={13} /></button>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
              Cobro de domicilio (si aplica) <input type="number" min="0" className="amg-input amg-i-domicilio" style={{ ...sel, width: 120 }} placeholder="$0" value={domicilio} onChange={(ev) => setDomicilio(ev.target.value)} />
            </div>
          </div>
        )}
        {(conTv || renglonTv) ? (
          <div className="amg-m-tv" style={{ borderTop: "1px solid var(--border)", marginTop: 12, paddingTop: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--text-dim)" }}>Instalación del TV y soporte</div>
            {tvProgramada ? <div style={{ fontSize: 12.5, marginTop: 6 }}>Ya está programada en Instalación de TV: <b>{tvProgramada}</b>. Los cambios se hacen en ese módulo.</div> : (<>
              {guion("tv", "Ofrecer instalación de TV y soporte")}
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10, fontSize: 12.5 }}>
                ¿Requiere la instalación?
                <button type="button" className={`amg-btn amg-tv-si ${tvCot.quiere === "si" ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 14px" }} onClick={() => setTvCot((x) => ({ ...x, quiere: "si" }))}>Sí</button>
                <button type="button" className={`amg-btn amg-tv-no ${tvCot.quiere === "no" ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 14px" }} onClick={() => setTvCot((x) => ({ ...x, quiere: "no" }))}>No</button>
              </div>
              {tvCot.quiere === "si" && (<div style={{ marginTop: 10 }}>
                <TarifaEstrato est={est} cfg={cfgTv} style={{ marginBottom: 8 }} />
                <TvLista lista={tvCot.tvs} cfg={cfgTv} defs={defsTv} onChange={(tvs) => setTvCot((x) => ({ ...x, tvs, valorEd: null }))} />
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 12.5 }}>
                  Valor de la instalación <input type="number" min="0" className="amg-input amg-tv-valor" style={{ width: 130 }} value={valorTv} onChange={(e) => setTvCot((x) => ({ ...x, valorEd: e.target.value }))} />
                  {tvCot.valorEd !== null && precioTv.total > 0 && Number(tvCot.valorEd) !== precioTv.total && <span style={{ color: "var(--accent)" }}>La tarifa es {G.cop(precioTv.total)} <button type="button" className="amg-btn ghost" style={{ padding: "0 4px", fontSize: 11 }} onClick={() => setTvCot((x) => ({ ...x, valorEd: null }))}>usar tarifa</button></span>}
                </div>
                {defsTv.some((a) => a.key === "soporte_tv" && !Number(a.valor)) && <div className="amg-tv-soporte0" style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 4 }}>«Soporte de TV» no tiene precio en Instalación de TV → Configuración: si lo cobras aparte, ponlo allí o súmalo al valor.</div>}
              </div>)}
            </>)}
          </div>
        ) : (
          <button type="button" className="amg-btn ghost amg-tv-ofrecer" style={{ fontSize: 12, padding: "2px 6px", marginTop: 6 }} onClick={() => setTvCot((x) => ({ ...x, quiere: "si" }))}><Plus size={12} /> Instalación de TV y soporte</button>
        )}
        {G.cotizados(todos).length > 0 && guion("cotizacion", "Enviar la cotización")}
      </>)}

      {!aparte && paso === "diagnostico" && (<>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 8 }}>Visita para revisar en el sitio antes de instalar. <b>La inspección es gratuita</b>; para confirmar el servicio se pide el 50 % de lo cotizado.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12.5 }}>
          ¿Para qué es la visita?
          {OBJETIVOS_VISITA.map(([k, t]) => <button type="button" key={k} className={`amg-btn amg-d-para-${k} ${visita.para === k ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => setVisita((x) => ({ ...x, para: k }))}>{t}</button>)}
          <span style={{ marginLeft: 8 }}>Fecha de la visita</span>
          <input type="date" className="amg-input amg-d-fecha" style={{ width: 150 }} value={visita.fecha} onChange={(e) => setVisita((x) => ({ ...x, fecha: e.target.value }))} />
        </div>
        {ordenVisita && <div className="amg-alert amg-d-orden" style={{ marginTop: 10, ...okBox }}><Check size={14} /> Inspección programada: {ordenVisita.orden_no} para el {ui.fmtDate(visitaOrden?.scheduled_date || ordenVisita.fecha)}{visitaOrden?.estado ? ` · ${visitaOrden.estado}` : ""}.</div>}
        {!visitaAbierta && !["Sin cobertura", "No prestamos el servicio", "No efectiva"].includes(f.resultado) && (
          <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="amg-btn primary amg-d-programar" disabled={busy || !geo} onClick={() => guardar(false, true)}><CalendarPlus size={14} /> Guardar y programar la inspección</button>
            <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Entra como servicio particular «{G.TIPO_DIAGNOSTICO}», sin costo.</span>
          </div>
        )}
        {aCobrar > 0 ? (<>
          <div className="amg-d-valores" style={{ fontSize: 13.5, marginTop: 10 }}>Valor cotizado: <b>{G.cop(aCobrar)}</b> · Anticipo (50 %): <b>{G.cop(aCobrar / 2)}</b></div>
          <Guion clave="diagnostico" titulo="Visita de diagnóstico" telefono={f.telefono} onUsar={() => setVisitaEnviada(new Date().toISOString())} texto={llenar(guiones.pasos.diagnostico, { ...datosGuion, anticipo: G.cop(aCobrar / 2), objetivo: OBJETIVOS_VISITA.find(([k]) => k === visita.para)[2], agenda: visitaAbierta ? `Tu visita quedó programada para el ${ui.fmtDate(visitaOrden?.scheduled_date || ordenVisita.fecha)}. El técnico se comunicará contigo antes de llegar.` : visita.fecha ? `Tu visita queda para el ${ui.fmtDate(visita.fecha)}. ¿Te queda bien?` : "¿Qué día te queda bien para la visita?" })} />
          {faltanCuentas}
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Cuando pague el anticipo: en <b>Cierre</b> márcala <b>Efectiva</b>, guarda y regístralo en <b>Cobro</b> (queda como Abono).</div>
        </>) : (
          <div className="amg-d-sinvalor" style={{ fontSize: 12.5, color: "var(--accent)", marginTop: 10 }}>Falta el valor cotizado: el mensaje pide el 50 %. <button type="button" className="amg-btn ghost" style={{ padding: "0 4px", fontSize: 12 }} onClick={() => setPaso("cotizacion")}>Ir a Cotización</button></div>
        )}
      </>)}

      {!aparte && paso === "objeciones" && (<>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 8 }}>¿Qué objetó? Marca lo que dijo: sale la respuesta sugerida y queda anotado.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {activas.map((o) => <button type="button" key={o.id} className={`amg-btn amg-objecion ${objeciones.includes(o.titulo) ? "primary" : ""}`} style={{ fontSize: 12, padding: "3px 10px" }} onClick={() => marcar(o.titulo)}>{o.titulo}</button>)}
        </div>
        {objeciones.length > 0 && <div className="amg-m-objeciones" style={{ fontSize: 12, marginTop: 8 }}>Anotadas: {objeciones.map((o) => <span key={o} style={{ marginRight: 8, whiteSpace: "nowrap" }}>{o} <button type="button" className="amg-btn ghost amg-objecion-quitar" style={{ padding: 1 }} title="Quitar" onClick={() => quitar(o)}><X size={11} /></button></span>)}</div>}
        {abierta && guiones.objeciones.filter((o) => o.titulo === abierta).map((o) => <Guion key={o.id} clave={`obj-${o.id}`} titulo={o.titulo} telefono={f.telefono} texto={llenar(o.texto, datosGuion)} />)}
      </>)}

      {!aparte && paso === "sinrespuesta" && (<>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)" }}>El cliente dejó de responder: envía los mensajes en orden. Si no contesta, despídelo y ciérralo como <b>Abandono</b>.</div>
        {PASOS_SIN_RESPUESTA.map(([k, t, cuando]) => (
          <div key={k} className="amg-sr" data-sr={k}>
            <Guion clave={k} titulo={`${t} (${cuando.toLowerCase()})`} telefono={f.telefono} texto={llenar(guiones.pasos[k], datosGuion)} onUsar={() => setEnviados((x) => ({ ...x, [k]: new Date().toISOString() }))} />
            {enviados[k] ? <div className="amg-sr-estado" style={{ fontSize: 11.5, color: "var(--green)", marginTop: 3 }}><Check size={11} /> Enviado. Queda registrado al pulsar Guardar.</div>
              : enviadoAntes(k) ? <div className="amg-sr-estado" style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 3 }}>Ya se envió el {ui.fmtDate(String(enviadoAntes(k).fecha).slice(0, 10))}{enviadoAntes(k).usuario ? ` · ${enviadoAntes(k).usuario}` : ""}.</div> : null}
          </div>
        ))}
        {abandono
          ? <div className="amg-sr-cerrado" style={{ fontSize: 12.5, marginTop: 10 }}>Queda como <b>Abandono</b>. Pulsa <b>Guardar</b>. Si vuelve a escribir, cambia el resultado en Cierre.</div>
          : !lead?.orden_no && <button type="button" className="amg-btn amg-l-abandono" style={{ marginTop: 10 }} onClick={() => cambiarResultado(G.ABANDONO)}><Ban size={13} /> Cerrar como Abandono</button>}
      </>)}

      {!aparte && paso === "cierre" && (<>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>{lbl("Resultado", true)}<select className="amg-select amg-m-resultado" value={G.estadoDe(f)} onChange={(e) => cambiarResultado(e.target.value)}>{G.ESTADOS.filter((r) => !FUERA_DE_CIERRE.includes(r) || r === G.estadoDe(f)).map((r) => <option key={r}>{r}</option>)}</select></div>
          {f.resultado === "No efectiva" && !abandono ? <div>{lbl("¿Por qué no quiso el servicio?", true)}<select className="amg-select amg-m-motivo" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })}><option value="">Seleccionar...</option>{[...activas.map((o) => o.titulo), ...(f.motivo && !activas.some((o) => o.titulo === f.motivo) ? [f.motivo] : [])].map((m) => <option key={m}>{m}</option>)}</select></div> : <div />}
          <div style={{ gridColumn: "1 / -1" }}>{lbl("Nota de esta gestión")}<textarea className="amg-textarea amg-m-nota" rows={2} value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Qué se habló, cuándo volver a escribir..." /></div>
        </div>
        {lead?.orden_no ? <>{guion("programado", "Confirmar la programación")}{faltanCuentas}</>
          : abandono ? guion("inactividad", "Despedida por inactividad")
          : f.resultado === "No efectiva" ? guion("despedida", "Despedida")
            : f.resultado === "Sin cobertura" ? guion("sinCobertura", "Sin cobertura")
              : (<>{guion("cierre", "Cierre")}{f.resultado === "En seguimiento" && lead && guion("seguimiento", "Seguimiento")}</>)}
        {puedeProgramar && <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 8 }}>Cuando acepte, pulsa <b>Guardar y programar</b>: se abre el servicio particular con estos datos.</div>}
      </>)}

      {!aparte && paso === "cobro" && (
        lead && G.seCobra({ ...ficha, resultado: lead.resultado })
          ? <Cobro lead={{ ...lead, ...cobro }} session={session} ui={ui} onCobro={async (cambios, detalle) => { const out = await onCobro(lead, cambios, detalle); setCobro({ pagos: out.pagos || [], valor_cobrar: out.valor_cobrar ?? null }); }}>{G.saldo(ficha) > 0 ? <>{guion("cobro", "Cobro")}{faltanCuentas}</> : G.cobrado(ficha) > 0 && <div className="amg-c-gracias"><div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--green)", marginTop: 10 }}>Pago completo: envíale el agradecimiento para cerrar la conversación.</div>{guion("gracias", "Agradecimiento por el pago")}</div>}</Cobro>
          : <div className="amg-m-sincobro" style={{ fontSize: 12.5, color: "var(--text-faint)" }}>El cobro se habilita cuando la conversación queda guardada como <b>Efectiva</b> o con el servicio programado.</div>
      )}
    </ui.Modal>
  );
}

/* ----------------------------------- Control de cobro ----------------------------------- */
// Cada pago se guarda al momento. No se borra: el administrador puede anularlo y queda el rastro.
function Cobro({ lead, session, ui, onCobro, children }) {
  const esAdmin = session.role === "admin";
  const [p, setP] = useState(() => ({ fecha: G.hoyLocal(), valor: "", referencia: "" }));
  const [acordado, setAcordado] = useState(null); // valor que se está editando
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = G.valorCobrar(lead), pagado = G.cobrado(lead), pendiente = G.saldo(lead), estado = G.estadoCobro(lead);
  const pie = useRef(null), saldoAntes = useRef(pendiente);
  useEffect(() => {
    if (saldoAntes.current > 0 && pendiente === 0) pie.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    saldoAntes.current = pendiente;
  }, [pendiente]);

  const hacer = async (cambios, detalle) => {
    setBusy(true); setError("");
    try { await onCobro(cambios, detalle); } catch (e) { setError(`No se pudo guardar: ${e.message}`); setBusy(false); return false; }
    setBusy(false); return true;
  };
  const registrar = async () => {
    const valor = Number(p.valor);
    if (!(valor > 0)) { setError("Escribe el valor recibido."); return; }
    if (total > 0 && valor > pendiente && !window.confirm(`El pago (${G.cop(valor)}) es mayor que el saldo (${G.cop(pendiente)}). ¿Registrarlo así?`)) return;
    const pago = { id: `p${Date.now().toString(36)}`, fecha: p.fecha, valor, forma: "Transferencia", recibio: "Biver", referencia: p.referencia.trim(), usuario: session.name || "" };
    if (await hacer((a) => ({ pagos: [...(a.pagos || []), pago] }), `Pago de ${G.cop(valor)} (${pago.forma}, recibe ${pago.recibio})`)) setP({ ...p, valor: "", referencia: "" });
  };
  const marcar = (id, cambios, detalle) => hacer((a) => ({ pagos: (a.pagos || []).map((x) => (x.id === id ? { ...x, ...cambios } : x)) }), detalle);
  const anular = (x) => {
    const motivo = window.prompt(`Anular el pago de ${G.cop(x.valor)} del ${ui.fmtDate(x.fecha)}. Queda registrado como anulado.\n\nMotivo:`);
    if (motivo === null) return;
    if (!motivo.trim()) { setError("Para anular escribe el motivo."); return; }
    marcar(x.id, { anulado: true, anulado_motivo: motivo.trim() }, `Pago anulado: ${G.cop(x.valor)}. ${motivo.trim()}`);
  };

  const dato = (t, v, clase) => <div className="amg-card" style={{ padding: "8px 12px", minWidth: 140 }}><div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>{t}</div><div className={`amg-mono ${clase}`} style={{ fontSize: 16, fontWeight: 700 }}>{v}</div></div>;
  return (
    <div className="amg-cobro">
      {error && <div className="amg-alert danger" style={{ marginBottom: 8 }}><AlertTriangle size={14} /> {error}</div>}
      {Number(lead.cobrado_tv) > 0 && <div className="amg-c-tv" style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>Incluye {G.cop(lead.cobrado_tv)} ya registrados en Instalación de TV ({G.itemTv(lead.productos)?.tv.servicio}). No los registres otra vez aquí.</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
        {dato("Valor a cobrar", G.cop(total), "amg-c-total")}{dato("Recibido", G.cop(pagado), "amg-c-pagado")}{dato("Saldo", G.cop(pendiente), "amg-c-saldo")}
        <span className="amg-c-estado"><ui.Badge text={estado} color={G.COLOR_COBRO[estado]} /></span>
        {acordado === null
          ? <button type="button" className="amg-btn ghost amg-c-ajustar" style={{ fontSize: 12 }} onClick={() => setAcordado(String(total))}>Ajustar valor acordado</button>
          : <span style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="number" min="0" className="amg-input amg-c-acordado" style={{ width: 120 }} value={acordado} onChange={(e) => setAcordado(e.target.value)} />
              <button type="button" className="amg-btn primary amg-c-acordar" disabled={busy || !(Number(acordado) >= 0) || acordado === ""} onClick={async () => { if (await hacer(() => ({ valor_cobrar: Number(acordado) }), `Valor acordado: ${G.cop(acordado)} (antes ${G.cop(total)})`)) setAcordado(null); }}>Aplicar</button></span>}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "flex-end" }}>
        <div><label className="amg-label">Fecha</label><input type="date" className="amg-input amg-c-fecha" style={{ width: 140 }} value={p.fecha} onChange={(e) => setP({ ...p, fecha: e.target.value })} /></div>
        <div><label className="amg-label">Valor recibido</label><input type="number" min="0" className="amg-input amg-c-valor" style={{ width: 120 }} value={p.valor} placeholder={String(pendiente)} onChange={(e) => setP({ ...p, valor: e.target.value })} /></div>
        <div><label className="amg-label">Forma de pago</label><input className="amg-input amg-c-forma" style={{ width: 150 }} value="Transferencia" readOnly disabled title="No se recibe efectivo: el pago va directo a la empresa" /></div>
        <div style={{ flex: "1 1 130px" }}><label className="amg-label">Comprobante o referencia</label><input className="amg-input amg-c-referencia" value={p.referencia} onChange={(e) => setP({ ...p, referencia: e.target.value })} /></div>
        <button type="button" className="amg-btn primary amg-c-registrar" disabled={busy} onClick={registrar}><Plus size={13} /> Registrar pago</button>
      </div>

      {(lead.pagos || []).length > 0 && (
        <table className="amg-table compact amg-c-pagos" style={{ marginTop: 10 }}>
          <thead><tr><th>Fecha</th><th style={{ textAlign: "right" }}>Valor</th><th>Forma</th><th>Recibe</th><th>Referencia</th><th></th></tr></thead>
          <tbody>{lead.pagos.map((x) => (
            <tr key={x.id} style={x.anulado ? { opacity: 0.5, textDecoration: "line-through" } : undefined} title={x.anulado ? `Anulado: ${x.anulado_motivo}` : undefined}>
              <td>{ui.fmtDate(x.fecha)}</td><td className="amg-mono" style={{ textAlign: "right" }}>{G.cop(x.valor)}</td><td>{x.forma}</td>
              <td>{x.recibio}{x.recibio === "Técnico" && !x.anulado && (x.entregado ? <span style={{ fontSize: 11, color: "var(--green)" }}> · entregado a Biver</span> : <span style={{ fontSize: 11, color: "var(--red)" }}> · por entregar</span>)}</td>
              <td>{x.referencia || "-"}</td>
              <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                {!x.anulado && x.recibio === "Técnico" && !x.entregado && <button type="button" className="amg-btn ghost amg-c-entregado" style={{ fontSize: 11.5, padding: "1px 6px" }} disabled={busy} onClick={() => marcar(x.id, { entregado: true, entregado_fecha: G.hoyLocal() }, `El técnico entregó ${G.cop(x.valor)} a Biver`)}><Check size={11} /> Ya lo entregó</button>}
                {!x.anulado && esAdmin && <button type="button" className="amg-btn ghost amg-c-anular" style={{ fontSize: 11.5, padding: "1px 6px" }} disabled={busy} onClick={() => anular(x)}>Anular</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <div ref={pie}>{children}</div>
    </div>
  );
}
