// Objetivo diario de llamadas: de cuántos clientes había que llamar un día, a cuántos se llamó. Sin acceso a la base: recibe las filas ya leídas.
// Se reconstruye con lo que ya queda guardado (servicios, llamadas, cierres de Extreme y auditorías), así que sirve también para días pasados. Un cliente entra al objetivo de un día si:
//  - estaba por llamar ese día (nuevo que llegó antes de HORA_CORTE, o rellamada que ya le tocaba), o
//  - se le llamó ese día.
// Se cuentan clientes (servicios), no llamadas: dos llamadas al mismo cliente el mismo día son un gestionado.
import { esProductoTv } from "../tv/tvData";
import { sinMontajeTv } from "../tv/tvText";
import { agruparCancelados, causalesAuditables, llaveDe, CAUSAL_CANCELA, CAUSAL_NO_ARMADO, CAUSAL_ARMADO_NOVEDAD } from "../auditoriaCancelacion";
import { soloBiver } from "../cierreExtreme";
import { INICIO_COLA } from "../colaTelefonica";
import { diasEntre, sumarDias } from "../tablero/tableroVentas";
import { momento, PROCESOS } from "./reporteGestiones";

export const INICIO = INICIO_COLA;
export const HORA_CORTE = 17; // lo que llega desde las 5 p. m. ya es trabajo del día siguiente

const PROCESO_DE_CAUSAL = { [CAUSAL_CANCELA]: "cancela", [CAUSAL_NO_ARMADO]: "noArmado", [CAUSAL_ARMADO_NOVEDAD]: "armadoNovedad" };
export const procesoDeCausal = (causal) => (causal ? PROCESO_DE_CAUSAL[causal] || "otras" : "cancela");

// Primer día en que algo que llegó en ese momento cuenta como trabajo pendiente.
export function diaDeLlegada(ts) {
  const m = momento(ts);
  if (!m) return "";
  return m.hora >= HORA_CORTE ? sumarDias(m.dia, 1) : m.dia;
}
const diaDe = (ts) => { const m = momento(ts); return m ? m.dia : ""; };
const agrupar = (filas, clave) => {
  const m = new Map();
  (filas || []).forEach((x) => { const k = clave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return m;
};

// Cada tema por llamar: { proceso, llave, dias: Set(días en que hubo llamada), pendiente(dia) → ¿había que llamarlo ese día? }
function temasTv({ services, ofertas, llamadasTv, cfg }) {
  const porServicio = new Map();
  (services || []).forEach((s) => {
    if (!s.servicioExterno || !s.asig || s.asig.anulada) return;
    const k = String(s.servicioExterno);
    const g = porServicio.get(k) || { tv: false, fecha: "", llego: "", abierto: false, cerrado: "", cancelado: false };
    if (esProductoTv(s.asig, cfg) && !sinMontajeTv(s.asig)) g.tv = true;
    if (s.asig.cancelada) g.cancelado = true;
    if (s.date && (!g.fecha || s.date < g.fecha)) g.fecha = s.date;
    if (s.createdAt && (!g.llego || s.createdAt < g.llego)) g.llego = s.createdAt;
    if (!s.finalizedAt) g.abierto = true;
    else if (diaDe(s.finalizedAt) > g.cerrado) g.cerrado = diaDe(s.finalizedAt);
    porServicio.set(k, g);
  });
  const oferta = new Map((ofertas || []).map((o) => [String(o.servicio), o]));
  const llamadas = agrupar(llamadasTv, (c) => String(c.servicio));
  const max = Number(cfg.maxIntentos) || 3;
  const out = [];
  new Set([...porServicio.keys(), ...llamadas.keys()]).forEach((k) => {
    const g = porServicio.get(k), o = oferta.get(k);
    const lista = (llamadas.get(k) || []).map((c) => ({ ...c, dia: diaDe(c.called_at) })).sort((a, b) => String(a.called_at).localeCompare(String(b.called_at)));
    if (!lista.length && !(g && g.tv && !g.cancelado)) return;
    const fecha = String((o && o.fecha_prog) || (g && g.fecha) || "");
    const llego = diaDeLlegada((g && g.llego) || (o && o.created_at));
    const pendiente = (dia) => {
      if (!g || (fecha && fecha < INICIO)) return false;
      if (!g.abierto && g.cerrado < dia) return false; // el servicio ya salió de Carga
      if (o && o.ejecucion && diaDe(o.ejecucion_at) < dia) return false;
      const antes = lista.filter((c) => c.dia < dia);
      if (!antes.length) return !g.cancelado && !!llego && llego <= dia && fecha >= dia; // nunca llamado: hasta el día del armado
      const u = antes[antes.length - 1], prox = diaDe(u.proxima_llamada);
      if (u.resultado !== "Contactado") return antes.length < max && (!prox || prox <= dia);
      if (u.decision === "Indeciso") return !!prox && prox <= dia;
      if (u.decision) return false; // aceptó o no aceptó
      return !prox || prox <= dia;
    };
    out.push({ proceso: "tv", llave: k, dias: new Set(lista.map((c) => c.dia)), pendiente });
  });
  return out;
}

function temasCierres({ cierres, auditorias, causales, technicians }) {
  const lista = causalesAuditables(causales);
  const grupos = agruparCancelados(soloBiver(cierres || [], technicians).filas, lista).filter((g) => lista.includes(g.tipo));
  const porLlave = agrupar(auditorias, (a) => llaveDe(a.servicio, a.fecha_cierre, a.causal));
  const info = new Map(grupos.map((g) => [g.llave, { causal: g.tipo, fecha: g.dia, llego: g.cargado ? diaDeLlegada(g.cargado) : g.dia }]));
  porLlave.forEach((l, k) => { if (!info.has(k)) info.set(k, { causal: l[0].causal, fecha: String(l[0].fecha_cierre || "").slice(0, 10), llego: "" }); }); // auditado sin cierre a la vista: cuenta el día que se llamó
  return [...info].map(([k, x]) => {
    const l = porLlave.get(k) || [];
    const resuelto = l.filter((a) => a.resultado !== "No contesta").map((a) => diaDe(a.created_at)).sort()[0] || "";
    return {
      proceso: procesoDeCausal(x.causal), llave: k, dias: new Set(l.map((a) => diaDe(a.created_at))),
      pendiente: (dia) => !!x.llego && x.fecha >= INICIO && x.llego <= dia && (!resuelto || resuelto >= dia),
    };
  });
}

function temasAuditoriaTv({ noRealizadas, auditoriasTv, llamadasAudTv }) {
  const porOferta = new Map((auditoriasTv || []).map((a) => [a.offer_id, a]));
  const llamadas = agrupar(llamadasAudTv, (c) => String(c.servicio));
  const vistos = new Set();
  const out = (noRealizadas || []).map((o) => {
    const k = String(o.servicio), a = porOferta.get(o.id);
    vistos.add(k);
    const resuelto = a && a.resultado && a.resultado !== "No contesta" ? diaDe(a.auditado_at) : "";
    const llego = o.ejecucion_at ? diaDeLlegada(o.ejecucion_at) : String(o.fecha_prog || "");
    return {
      proceso: "audTv", llave: k, dias: new Set((llamadas.get(k) || []).map((c) => diaDe(c.created_at))),
      pendiente: (dia) => !!llego && String(o.fecha_prog || llego) >= INICIO && llego <= dia && (!resuelto || resuelto >= dia),
    };
  });
  llamadas.forEach((l, k) => { if (!vistos.has(k)) out.push({ proceso: "audTv", llave: k, dias: new Set(l.map((c) => diaDe(c.created_at))), pendiente: () => false }); });
  return out;
}

export const armarTemas = (datos) => [...temasTv(datos), ...temasCierres(datos), ...temasAuditoriaTv(datos)];

const vacio = () => ({ objetivo: 0, gestionados: 0 });
// Un renglón por día, del más reciente al más antiguo: { dia, objetivo, gestionados, procesos: { tv: { objetivo, gestionados }, ... } }.
// Los días anteriores a INICIO no tienen objetivo y no se devuelven.
export function porDia(temas, desde, hasta, proceso = "") {
  const inicio = desde > INICIO ? desde : INICIO;
  if (inicio > hasta) return [];
  const out = [];
  for (let i = diasEntre(inicio, hasta) - 1; i >= 0; i--) {
    const dia = sumarDias(inicio, i);
    const r = { dia, ...vacio(), procesos: Object.fromEntries(PROCESOS.map((p) => [p.key, vacio()])) };
    temas.forEach((t) => {
      if (proceso && t.proceso !== proceso) return;
      const llamado = t.dias.has(dia);
      if (!llamado && !t.pendiente(dia)) return;
      const p = r.procesos[t.proceso];
      p.objetivo++; r.objetivo++;
      if (llamado) { p.gestionados++; r.gestionados++; }
    });
    out.push(r);
  }
  return out;
}

export const avance = (x) => (x && x.objetivo ? x.gestionados / x.objetivo : null);
