// Conciliación de las transferencias recibidas (extracto en Excel) con las instalaciones de TV realizadas.
// Lo que debe llegar por cada instalación es el «valor enviado a Biver». Sin dependencias, para poder probarlo aparte.
//
// Un solo comprobante puede pagar varias instalaciones: se comparan contra la SUMA, y el dinero recibido es el que manda.
//
// Cruce automático (solo lo que no deja dudas):
//   1) misma referencia del comprobante y valor igual a la instalación (o a la suma de las que llevan esa referencia);
//   2) instalaciones con el mismo comprobante (referencia o foto) cuya suma es la transferencia;
//   3) mismo técnico, mismo valor y fecha de la transferencia entre 1 día antes y 7 días después del servicio;
//   4) mismo técnico y fecha, y una única combinación de 2 o 3 instalaciones que suma la transferencia;
//   5) dos transferencias del técnico que juntas suman una instalación, si no hay otra pareja posible;
//   6) el técnico envió de más (hasta SALDO_MAX): queda conciliado con saldo a favor, si no hay otra posibilidad de ningún lado.
// Las instalaciones que se descontaron por nómina quedan de últimas y no entran en las sumas (4 y 5).
// Si la transferencia y la instalación tienen referencias distintas, no se cruzan solas. Todo lo demás queda para revisión manual.
//
// El reporte del banco (pagos a la llave) trae la cédula de quien pagó y un número de documento del banco. No es otra plata:
// completa las transferencias que ya estaban cargadas y agrega solo las que faltaban (ver integrarBanco).

export const DIAS_ANTES = 1;
export const DIAS_DESPUES = 7;
export const SALDO_MAX = 10000; // lo máximo que puede venir de más para conciliarlo solo

const plano = (s) => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[_\s]+/g, " ").trim().toUpperCase();
export const normRef = (s) => plano(s).replace(/[^A-Z0-9]/g, "").replace(/^0+/, "");
export const diasEntre = (desde, hasta) => Math.round((new Date(`${hasta}T12:00:00Z`) - new Date(`${desde}T12:00:00Z`)) / 864e5);

// Observación que dice que la instalación se cobró por nómina ("descontado por nómina", "descuento de nómina"). "No descontar..." no cuenta.
export function esNomina(texto) {
  const s = plano(texto);
  return /(DESCONT\w*|DESCUENTO)[^.;]{0,20}NOMINA|NOMINA[^.;]{0,20}DESCONT/.test(s) && !/\b(NO|SIN)\b[^.;]{0,12}(DESCONT|DESCUENT)/.test(s);
}

// Referencia de una transferencia: un número o código (al menos 4 dígitos), no una frase ni un valor en pesos.
export function referenciaValida(texto) {
  const s = String(texto ?? "").trim();
  if (/^\$?\s*\d{1,3}([.,]\d{3})+$/.test(s) || s.split(/\s+/).length > 3) return false;
  return (s.match(/\d/g) || []).length >= 4;
}

/* ------------------------------ Lectura del archivo ------------------------------ */

const iso = (y, m, d) => {
  const f = new Date(Date.UTC(y, m - 1, d, 12));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? f.toISOString().slice(0, 10) : null;
};
const MESES = { ENE: 1, JAN: 1, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, AUG: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12, DEC: 12 };

// Acepta la fecha como la guarda Excel (número), como fecha, o escrita: 2026-11-03, 03/11/2026, 3-Nov (sin año: el más reciente que no sea futuro).
export function leerFecha(v, hoy) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === "number") return v > 20000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30, 12) + Math.floor(v) * 864e5).toISOString().slice(0, 10) : null;
  const s = plano(v);
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/ ](\d{1,2}|[A-Z]{3,})(?:[-/ ](\d{2,4}))?/);
  if (!m) return null;
  const mes = /^\d+$/.test(m[2]) ? +m[2] : MESES[m[2].slice(0, 3)];
  if (!mes) return null;
  if (m[3]) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], mes, +m[1]);
  const anio = +String(hoy).slice(0, 4);
  const f = iso(anio, mes, +m[1]);
  return f && f > hoy ? iso(anio - 1, mes, +m[1]) : f;
}

// Pesos sin decimales: " 40,000 ", "$ 40.000", "40000,00" → 40000.
export function leerValor(v) {
  if (typeof v === "number") return Math.round(v);
  const s = String(v ?? "").replace(/[^\d.,-]/g, "").replace(/[.,]\d{1,2}$/, "");
  return s.startsWith("-") ? -Number(s.slice(1).replace(/[.,]/g, "")) : Number(s.replace(/[.,]/g, "")) || 0;
}

// filas: la hoja como arreglo de arreglos (sheet_to_json con header: 1 y raw: true). Columnas FECHA, VALOR, USUARIO y, opcional, REFERENCIA.
export function leerExtracto(filas, hoy) {
  const encabezado = (filas || []).findIndex((f) => (f || []).some((c) => plano(c) === "FECHA") && (f || []).some((c) => plano(c) === "VALOR"));
  if (encabezado < 0) throw new Error("No encontré los encabezados FECHA, VALOR y USUARIO en la primera hoja.");
  const cab = filas[encabezado].map(plano);
  const col = { fecha: cab.indexOf("FECHA"), valor: cab.indexOf("VALOR"), usuario: cab.findIndex((c) => c === "USUARIO" || c === "TECNICO"), referencia: cab.findIndex((c) => c.startsWith("REFERENCIA")) };
  if (col.usuario < 0) throw new Error("Falta la columna USUARIO.");
  const out = [], errores = [];
  filas.slice(encabezado + 1).forEach((f, i) => {
    const fila = encabezado + i + 2;
    const [rf, rv, ru, rr] = [col.fecha, col.valor, col.usuario, col.referencia].map((c) => (c < 0 ? "" : (f || [])[c] ?? ""));
    if ([rf, rv, ru, rr].every((x) => String(x).trim() === "")) return;
    const fecha = leerFecha(rf, hoy), valor = leerValor(rv), usuario = String(ru).replace(/\s+/g, " ").trim();
    const falta = !fecha ? "la fecha" : !(valor > 0) ? "el valor" : !usuario ? "el usuario" : "";
    if (falta) return errores.push(`Fila ${fila}: no se entiende ${falta}.`);
    out.push({ fecha, valor, usuario, referencia: String(rr).trim() || null });
  });
  return { filas: out, errores };
}

// Solo lo que aún no está cargado. Dos transferencias iguales el mismo día son válidas: se compara cuántas veces aparece cada una.
// Las que entraron primero por el reporte del banco se reconocen por técnico, valor y fecha (tecnicoDe: nombre del archivo → id).
const claveFila = (t) => [t.fecha, Number(t.valor), plano(t.usuario), normRef(t.referencia)].join("|");
export function filasNuevas(filas, yaCargadas, tecnicoDe = () => null) {
  const libres = [...(yaCargadas || [])];
  const gastar = (cumple) => { const k = libres.findIndex(cumple); if (k < 0) return false; libres.splice(k, 1); return true; };
  const resto = filas.filter((f) => !gastar((t) => claveFila(t) === claveFila(f))).map((f) => ({ f, tec: tecnicoDe(f.usuario) }));
  const delBanco = libres.filter((t) => t.banco_archivo && t.archivo === t.banco_archivo);
  const ya = emparejar(resto, delBanco, (x) => Number(x.f.valor), (x, e) => diasEntre(x.f.fecha, e.banco_fecha));
  return resto.filter((x) => !ya.has(x)).map((x) => x.f);
}

// Une dos listas del mismo dinero (lo anotado y lo del banco), primero las parejas seguras.
// xs: [{ tec }]; es: filas de tv_transferencias; dias(x, e): fecha del banco − fecha anotada.
function emparejar(xs, es, valorDe, dias) {
  const pareja = new Map(), libres = new Set(es);
  const pases = [
    (x, e, d) => d === 0 && x.tec && e.tecnico_id === x.tec,
    (x, e, d) => enDiasDeBanco(d) && x.tec && e.tecnico_id === x.tec,
    (x, e, d) => d === 0 && (!x.tec || !e.tecnico_id),
    (x, e, d) => enDiasDeBanco(d) && (!x.tec || !e.tecnico_id),
    (x, e, d) => d === 0, // pagó otra persona
  ];
  pases.forEach((cumple) => xs.forEach((x) => {
    if (pareja.has(x)) return;
    const c = [...libres].filter((e) => Number(e.valor) === valorDe(x) && cumple(x, e, dias(x, e)))
      .sort((a, b) => Math.abs(dias(x, a)) - Math.abs(dias(x, b)))[0];
    if (c) { pareja.set(x, c); libres.delete(c); }
  }));
  return pareja;
}

/* ------------------------------ Reporte del banco ------------------------------ */

// La fecha de sistema del banco puede ir desde un día antes hasta tres después de la que se anotó (fines de semana).
const enDiasDeBanco = (d) => d >= -1 && d <= 3;
const soloDigitos = (v) => String(v ?? "").replace(/\D/g, "").replace(/^0+/, "");
const CAB_BANCO = { fecha: "FECHA DE SISTEMA", documento: "DOCUMENTO", motivo: "DESCRIPCION MOTIVO", transaccion: "TRANSACCION", pagador: "ID ORIGEN/DESTINO", valor: "VALOR TOTAL" };
const encabezadoBanco = (filas) => (filas || []).findIndex((f) => { const c = (f || []).map(plano); return c.includes(CAB_BANCO.fecha) && c.includes(CAB_BANCO.pagador); });
export const esReporteBanco = (filas) => encabezadoBanco(filas) >= 0;

// Solo entran los pagos recibidos por la llave (notas crédito); lo demás se cuenta como omitido.
export function leerReporteBanco(filas, hoy) {
  const encabezado = encabezadoBanco(filas);
  if (encabezado < 0) throw new Error("No es el reporte de movimientos del banco.");
  const cab = filas[encabezado].map(plano);
  const col = Object.fromEntries(Object.entries(CAB_BANCO).map(([k, nombre]) => [k, cab.indexOf(nombre)]));
  if (col.documento < 0 || col.valor < 0) throw new Error("Al reporte del banco le faltan las columnas Documento o Valor Total.");
  const out = [], errores = [];
  let omitidas = 0;
  filas.slice(encabezado + 1).forEach((f, i) => {
    const dato = (c) => (c < 0 ? "" : (f || [])[c] ?? "");
    if ((f || []).every((x) => String(x ?? "").trim() === "")) return;
    if ((col.transaccion >= 0 && !plano(dato(col.transaccion)).includes("CREDITO")) || (col.motivo >= 0 && !plano(dato(col.motivo)).includes("LLAVE"))) { omitidas++; return; }
    const fecha = leerFecha(dato(col.fecha), hoy), valor = leerValor(dato(col.valor)), documento = soloDigitos(dato(col.documento));
    const falta = !fecha ? "la fecha" : !(valor > 0) ? "el valor" : !documento ? "el documento" : "";
    if (falta) return errores.push(`Fila ${encabezado + i + 2}: no se entiende ${falta}.`);
    out.push({ fecha, valor, documento, pagador: soloDigitos(dato(col.pagador)) });
  });
  return { filas: out, errores, omitidas };
}

// Persona de Personal con ese documento (si está repetido, la activa). null si no hay una sola.
export function tecnicoPorDocumento(documento, tecnicos) {
  const d = soloDigitos(documento);
  if (!d) return null;
  let m = (tecnicos || []).filter((t) => soloDigitos(t.document) === d);
  if (m.length > 1) m = m.filter((t) => t.status === "Activo");
  return m.length === 1 ? m[0] : null;
}

const claveBanco = (fecha, valor, documento, pagador) => [fecha, Number(valor), soloDigitos(documento), soloDigitos(pagador)].join("|");

// movs: lo leído del reporte. existentes: filas de tv_transferencias sin anular.
// Devuelve { actualizar: [{ id, patch }], insertar: [filas], repetidas }.
export function integrarBanco(movs, existentes, tecnicos, archivo) {
  const vistas = new Set(existentes.filter((e) => e.banco_documento).map((e) => claveBanco(e.banco_fecha, e.valor, e.banco_documento, e.banco_pagador)));
  const nuevos = movs.filter((m) => { const k = claveBanco(m.fecha, m.valor, m.documento, m.pagador); if (vistas.has(k)) return false; vistas.add(k); return true; })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  // Cédulas que no están en Personal pero ya se sabe de quién son (por cargues anteriores).
  const aprendidos = new Map();
  const aprender = (pagador, tec) => { if (pagador && tec) aprendidos.set(pagador, aprendidos.has(pagador) && aprendidos.get(pagador) !== tec ? null : tec); };
  existentes.forEach((e) => aprender(e.banco_pagador, e.tecnico_id));
  const lista = nuevos.map((m) => { const persona = tecnicoPorDocumento(m.pagador, tecnicos); return { m, persona, tec: (persona && persona.id) || aprendidos.get(m.pagador) || null, e: null }; });

  // Cada pago del banco busca la transferencia que ya estaba cargada.
  const pareja = emparejar(lista, existentes.filter((e) => !e.banco_documento), (x) => x.m.valor, (x, e) => diasEntre(e.fecha, x.m.fecha));
  lista.forEach((x) => { x.e = pareja.get(x) || null; });
  lista.forEach((x) => { if (x.e && !x.persona) aprender(x.m.pagador, x.e.tecnico_id); });

  const banco = (m) => ({ banco_documento: m.documento, banco_pagador: m.pagador || null, banco_fecha: m.fecha, banco_archivo: archivo });
  const nombres = new Map((tecnicos || []).map((t) => [t.id, String(t.name || "").replace(/_/g, " ").trim()]));
  return {
    // El técnico que ya tenía no se cambia; si no tenía, lo pone la cédula.
    actualizar: lista.filter((x) => x.e).map((x) => ({ id: x.e.id, patch: { ...banco(x.m), ...(!x.e.tecnico_id && x.tec ? { tecnico_id: x.tec } : {}) } })),
    insertar: lista.filter((x) => !x.e).map((x) => {
      const tec = x.tec || aprendidos.get(x.m.pagador) || null;
      return { fecha: x.m.fecha, valor: x.m.valor, usuario: (tec && nombres.get(tec)) || (x.m.pagador ? `CC ${x.m.pagador}` : `Documento ${x.m.documento}`), referencia: null, tecnico_id: tec, archivo, ...banco(x.m) };
    }),
    repetidas: movs.length - nuevos.length,
  };
}

// Transferencias cargadas que el banco no trae, dentro de las fechas que cubre cada reporte (por archivo y mes).
export function sinConfirmarEnBanco(transferencias) {
  const rangos = new Map();
  transferencias.filter((t) => t.banco_archivo && t.banco_fecha).forEach((t) => {
    const k = `${t.banco_archivo}|${t.banco_fecha.slice(0, 7)}`, r = rangos.get(k) || { desde: t.banco_fecha, hasta: t.banco_fecha };
    rangos.set(k, { desde: t.banco_fecha < r.desde ? t.banco_fecha : r.desde, hasta: t.banco_fecha > r.hasta ? t.banco_fecha : r.hasta });
  });
  return transferencias.filter((t) => !t.banco_documento && [...rangos.values()].some((r) => t.fecha >= r.desde && t.fecha <= r.hasta));
}

/* ------------------------------ Nombre → técnico ------------------------------ */

const RELLENO = new Set(["DE", "DEL", "LA", "LOS", "LAS"]);
const palabras = (s) => plano(s).split(" ").filter((p) => p && !RELLENO.has(p));
const casiIgual = (a, b) => { // una letra distinta en palabras largas (BRUGES / BRUJES)
  if (a === b) return true;
  if (a.length !== b.length || a.length < 5) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++dif > 1) return false;
  return true;
};

// Técnico cuyo nombre contiene (al menos dos) palabras del nombre del archivo. null si no hay o si hay más de uno.
export function buscarTecnico(usuario, tecnicos) {
  const u = palabras(usuario);
  if (u.length < 2) return null;
  const puntos = (tecnicos || []).map((t) => { const n = palabras(t.name); return { id: t.id, activo: t.status !== "Inactivo", n: u.filter((p) => n.some((q) => casiIgual(p, q))).length }; })
    .filter((x) => x.n >= 2);
  const max = Math.max(0, ...puntos.map((x) => x.n));
  let mejores = puntos.filter((x) => x.n === max);
  if (mejores.length > 1) mejores = mejores.filter((x) => x.activo);
  return mejores.length === 1 ? mejores[0].id : null;
}

/* ---------------------------------- Cruce ---------------------------------- */

const enVentana = (t, i) => { const d = diasEntre(i.fecha, t.fecha); return d >= -DIAS_ANTES && d <= DIAS_DESPUES; };

const sumar = (lista) => lista.reduce((s, x) => s + (Number(x.valor) || 0), 0);
const refCompatible = (t, i) => !normRef(t.referencia) || !normRef(i.referencia) || normRef(t.referencia) === normRef(i.referencia);
const mismoTecnico = (lista) => new Set(lista.map((x) => x.tecnicoId)).size === 1;

// Instalaciones que presentan el mismo comprobante: misma referencia o el mismo archivo de soporte (huella).
export function comprobantesCompartidos(instalaciones) {
  const padre = new Map();
  const raiz = (k) => { let x = k; while (padre.get(x) !== x) x = padre.get(x); return x; };
  const unir = (a, b) => { [a, b].forEach((k) => { if (!padre.has(k)) padre.set(k, k); }); padre.set(raiz(a), raiz(b)); };
  instalaciones.forEach((i) => {
    if (referenciaValida(i.referencia)) unir(`i${i.id}`, `r${normRef(i.referencia)}`);
    if (i.huella) unir(`i${i.id}`, `h${i.huella}`);
  });
  const m = new Map();
  instalaciones.forEach((i) => { if (!padre.has(`i${i.id}`)) return; const r = raiz(`i${i.id}`); m.set(r, [...(m.get(r) || []), i]); });
  return [...m.values()].filter((g) => g.length > 1);
}

// ¿El dinero recibido cubre todas las instalaciones que presentan ese comprobante?
// grupoDe(id): la conciliación { id, t: [transferencias], i: [instalaciones] } de la instalación, si tiene.
export function revisarCompartido(items, grupoDe, porNomina = () => false) {
  const deben = items.filter((i) => !porNomina(i.id));
  const grupos = [...new Map(deben.map((i) => grupoDe(i.id)).filter(Boolean).map((g) => [g.id, g])).values()];
  const ids = new Set(items.map((i) => i.id));
  // De cada conciliación se descuenta lo que paga instalaciones ajenas a este comprobante.
  const recibido = grupos.reduce((s, g) => s + sumar(g.t) - sumar(g.i.filter((i) => !ids.has(i.id))), 0);
  const debe = sumar(deben), sinPago = deben.filter((i) => !grupoDe(i.id));
  const refs = new Set(items.map((i) => normRef(i.referencia)));
  return {
    items, debe, recibido: Math.max(0, recibido), sinPago, pagos: grupos.length,
    descubierto: sinPago.length > 0 || recibido < debe,
    variosTecnicos: !mismoTecnico(items),
    referencia: refs.size === 1 && referenciaValida(items[0].referencia) ? items[0].referencia : null,
  };
}

// transferencias: { id, fecha, valor, referencia, tecnicoId }; instalaciones: { id, fecha, valor, referencia, tecnicoId, huella, nomina }.
// Solo se pasan las que aún no están conciliadas. Devuelve los pares { transferenciaId, offerId } que no dejan dudas.
// vetados: pares "transferenciaId|offerId" que alguien deshizo (no se vuelven a cruzar solos).
export function cruzar(transferencias, instalaciones, vetados = new Set()) {
  const pares = [], usadasT = new Set(), usadasI = new Set();
  const vetado = (t, i) => vetados.has(`${t.id}|${i.id}`);
  const unir = (t, i) => { pares.push({ transferenciaId: t.id, offerId: i.id }); usadasT.add(t.id); usadasI.add(i.id); };

  // 1) Referencia: una sola transferencia con ella, y su valor es el de la instalación (o la suma de las que la llevan).
  const contar = (lista) => lista.reduce((m, x) => { const r = normRef(x.referencia); if (r) m.set(r, [...(m.get(r) || []), x]); return m; }, new Map());
  const porRefI = contar(instalaciones);
  contar(transferencias).forEach((ts, r) => {
    const is = porRefI.get(r) || [];
    if (ts.length !== 1 || !is.length || (is.length > 1 && !mismoTecnico(is))) return;
    if (Number(ts[0].valor) === sumar(is) && !is.some((i) => vetado(ts[0], i))) is.forEach((i) => unir(ts[0], i));
  });
  // La referencia registrada es el número de documento del banco (solo suma: si no coincide, no impide otro cruce).
  transferencias.forEach((t) => {
    if (usadasT.has(t.id) || !t.docBanco) return;
    const is = (porRefI.get(t.docBanco) || []).filter((i) => !usadasI.has(i.id));
    if (!is.length || (is.length > 1 && !mismoTecnico(is))) return;
    if (Number(t.valor) === sumar(is) && !is.some((i) => vetado(t, i))) is.forEach((i) => unir(t, i));
  });

  // 2) Mismo comprobante en varias instalaciones y una transferencia del técnico por la suma.
  comprobantesCompartidos(instalaciones.filter((i) => !usadasI.has(i.id))).forEach((is) => {
    if (!mismoTecnico(is) || !is[0].tecnicoId) return;
    const posibles = transferencias.filter((t) => !usadasT.has(t.id) && t.tecnicoId === is[0].tecnicoId && Number(t.valor) === sumar(is) && is.every((i) => enVentana(t, i) && refCompatible(t, i) && !vetado(t, i)))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    if (posibles.length) is.forEach((i) => unir(posibles[0], i));
  });

  // 3) Técnico + valor + fecha. Los candidatos más cercanos en fecha primero; los de antes del servicio, después.
  const candidatos = [];
  transferencias.forEach((t) => {
    if (usadasT.has(t.id) || !t.tecnicoId) return;
    instalaciones.forEach((i) => {
      if (usadasI.has(i.id) || i.tecnicoId !== t.tecnicoId || Number(i.valor) !== Number(t.valor) || !enVentana(t, i) || vetado(t, i)) return;
      if (!refCompatible(t, i)) return;
      candidatos.push({ t, i, d: diasEntre(i.fecha, t.fecha) });
    });
  });
  candidatos.sort((a, b) => !!a.i.nomina - !!b.i.nomina || (a.d < 0) - (b.d < 0) || Math.abs(a.d) - Math.abs(b.d) || String(a.i.fecha).localeCompare(String(b.i.fecha)) || String(a.t.fecha).localeCompare(String(b.t.fecha)));
  candidatos.forEach(({ t, i }) => { if (!usadasT.has(t.id) && !usadasI.has(i.id)) unir(t, i); });

  // 4) Un pago por 2 o 3 instalaciones sin comprobante repetido: solo si no hay otra combinación posible.
  [...transferencias].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach((t) => {
    if (usadasT.has(t.id) || !t.tecnicoId) return;
    const libres = instalaciones.filter((i) => !usadasI.has(i.id) && !i.nomina && i.tecnicoId === t.tecnicoId && Number(i.valor) > 0 && enVentana(t, i) && refCompatible(t, i) && !vetado(t, i));
    const combos = [];
    libres.forEach((a, x) => libres.slice(x + 1).forEach((b, y) => {
      if (sumar([a, b]) === Number(t.valor)) combos.push([a, b]);
      libres.slice(x + y + 2).forEach((c) => { if (sumar([a, b, c]) === Number(t.valor)) combos.push([a, b, c]); });
    }));
    // Con referencias distintas son comprobantes distintos. Se prefiere la combinación de un mismo día.
    const validas = combos.filter((c) => new Set(c.filter((i) => referenciaValida(i.referencia)).map((i) => normRef(i.referencia))).size <= 1);
    const mismoDia = validas.filter((c) => c.every((i) => i.fecha === c[0].fecha));
    const elegibles = mismoDia.length ? mismoDia : validas;
    if (elegibles.length === 1) elegibles[0].forEach((i) => unir(t, i));
  });

  // 5) Dos pagos por una instalación (el técnico completó el valor en una segunda transferencia).
  const parejas = [];
  instalaciones.forEach((i) => {
    if (usadasI.has(i.id) || i.nomina || !i.tecnicoId) return;
    const libres = transferencias.filter((t) => !usadasT.has(t.id) && t.tecnicoId === i.tecnicoId && Number(t.valor) < Number(i.valor) && enVentana(t, i) && !vetado(t, i));
    const combos = [];
    libres.forEach((a, x) => libres.slice(x + 1).forEach((b) => {
      // La instalación guarda una sola referencia: basta con que no contradiga a los dos pagos.
      if (sumar([a, b]) === Number(i.valor) && Math.abs(diasEntre(a.fecha, b.fecha)) <= 3 && (refCompatible(a, i) || refCompatible(b, i))) combos.push([a, b]);
    }));
    const mismoDia = combos.filter(([a, b]) => a.fecha === b.fecha);
    const elegibles = mismoDia.length ? mismoDia : combos;
    if (elegibles.length === 1) parejas.push({ i, ts: elegibles[0], d: Math.max(...elegibles[0].map((t) => Math.abs(diasEntre(i.fecha, t.fecha)))) });
  });
  parejas.sort((a, b) => a.d - b.d || String(a.i.fecha).localeCompare(String(b.i.fecha)));
  parejas.forEach(({ i, ts }) => { if (!usadasI.has(i.id) && ts.every((t) => !usadasT.has(t.id))) ts.forEach((t) => unir(t, i)); });

  // 6) Envió de más. Un valor de instalación menor que 1.000 está mal digitado: no cuenta como saldo a favor.
  const sobrantes = [];
  transferencias.forEach((t) => {
    if (usadasT.has(t.id) || !t.tecnicoId) return;
    instalaciones.forEach((i) => {
      const extra = Number(t.valor) - Number(i.valor);
      if (usadasI.has(i.id) || i.nomina || i.tecnicoId !== t.tecnicoId || !(Number(i.valor) >= 1000) || !(extra > 0 && extra <= SALDO_MAX) || !enVentana(t, i) || !refCompatible(t, i) || vetado(t, i)) return;
      sobrantes.push({ t, i });
    });
  });
  sobrantes.filter(({ t, i }) => sobrantes.filter((x) => x.t === t).length === 1 && sobrantes.filter((x) => x.i === i).length === 1).forEach(({ t, i }) => unir(t, i));
  return pares;
}

// Posibles cruces para revisar a mano. Cada sugerencia: { transferencias: [ids], instalaciones: [ids], motivo }.
export function sugerencias(t, transferenciasLibres, instalacionesLibres) {
  const out = [];
  const cerca = (i) => Math.abs(diasEntre(i.fecha, t.fecha)) <= 15;
  const ref = normRef(t.referencia);
  const refs = [ref, t.docBanco].filter(Boolean);
  if (refs.length) instalacionesLibres.filter((i) => refs.includes(normRef(i.referencia))).forEach((i) => out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: "Misma referencia, pero el valor no coincide" }));
  // Un valor como 70 o 100 en la app casi siempre es 70.000 o 100.000 mal digitado.
  const pesos = (i) => (Number(i.valor) > 0 && Number(i.valor) < 1000 ? Number(i.valor) * 1000 : Number(i.valor));
  const delTec = instalacionesLibres.filter((i) => t.tecnicoId && i.tecnicoId === t.tecnicoId && cerca(i));
  const otras = transferenciasLibres.filter((x) => x.id !== t.id && t.tecnicoId && x.tecnicoId === t.tecnicoId && Math.abs(diasEntre(x.fecha, t.fecha)) <= 3);
  // Un solo pago por dos instalaciones
  delTec.forEach((a, k) => delTec.slice(k + 1).forEach((b) => { if (pesos(a) + pesos(b) === Number(t.valor)) out.push({ transferencias: [t.id], instalaciones: [a.id, b.id], motivo: "Un pago que suma dos instalaciones" }); }));
  // Dos pagos por una instalación
  delTec.forEach((i) => otras.forEach((x) => { if (Number(x.valor) + Number(t.valor) === pesos(i)) out.push({ transferencias: [t.id, x.id], instalaciones: [i.id], motivo: "Dos pagos que suman la instalación" }); }));
  delTec.forEach((i) => {
    if (Number(i.valor) === Number(t.valor)) out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: ref && normRef(i.referencia) && normRef(i.referencia) !== ref ? "Mismo técnico y valor, pero la referencia es otra" : "Mismo técnico y valor, con la fecha más separada" });
    else if (pesos(i) === Number(t.valor)) out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: "El valor de la instalación parece digitado en miles" });
    else if (pesos(i) >= 1000 && Number(t.valor) > pesos(i) && Number(t.valor) - pesos(i) <= SALDO_MAX) out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: `Envió de más: quedaría saldo a favor de $ ${(Number(t.valor) - pesos(i)).toLocaleString("es-CO")}` });
    else if (enVentana(t, i) && Number(t.valor) >= 20000) out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: "Mismo técnico y fecha, pero otro valor" });
  });
  if (!t.tecnicoId) instalacionesLibres.filter((i) => Number(i.valor) === Number(t.valor) && Math.abs(diasEntre(i.fecha, t.fecha)) <= 1).forEach((i) => out.push({ transferencias: [t.id], instalaciones: [i.id], motivo: "Mismo valor y fecha (nombre sin identificar)" }));
  const peso = (s) => ["Misma referencia", "Un pago", "Dos pagos", "El valor", "Mismo técnico y valor", "Envió de más", "Mismo técnico y fecha", "Mismo valor"].findIndex((p) => s.motivo.startsWith(p));
  const vistas = new Set();
  return out.sort((a, b) => peso(a) - peso(b)).filter((s) => { const k = [...s.transferencias].sort().join() + ">" + [...s.instalaciones].sort().join(); if (vistas.has(k)) return false; vistas.add(k); return true; }).slice(0, 4);
}

// Valores repetidos entre registros: [{ clave, items }] solo cuando hay más de uno.
export function repetidos(lista, claveDe) {
  const m = new Map();
  lista.forEach((x) => { const k = claveDe(x); if (k) m.set(k, [...(m.get(k) || []), x]); });
  return [...m].filter(([, items]) => items.length > 1).map(([clave, items]) => ({ clave, items }));
}
