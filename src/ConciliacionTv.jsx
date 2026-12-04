// Instalación de TV → Conciliación: se carga el reporte del banco (o el archivo de las transferencias recibidas) y se cruza con las instalaciones realizadas. Solo administrador.
import { useState, useEffect, useMemo } from "react";
import * as XLSX from "xlsx";
import { AlertTriangle, Check, Download, Paperclip, RefreshCw, Upload, Camera } from "lucide-react";
import * as C from "./lib/tv/conciliacion";
import * as D from "./lib/tv/conciliacionData";
import * as T from "./lib/tv/tvData";

const finDeMes = (iso) => { const [y, m] = iso.split("-").map(Number); return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10); };
const suma = (lista, k = "valor") => lista.reduce((s, x) => s + (Number(x[k]) || 0), 0);
const chico = { padding: "2px 8px", fontSize: 11.5 };

export default function ConciliacionTv({ db, session, ui, onMsg }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [vista, setVista] = useState("inst");
  const [filtro, setFiltro] = useState("");
  const [manual, setManual] = useState(null); // { t: [ids], i: [ids] }

  const tecNombre = useMemo(() => Object.fromEntries(db.technicians.map((t) => [t.id, t.name])), [db.technicians]);
  const usuarios = useMemo(() => Object.fromEntries(db.users.map((u) => [u.id, u])), [db.users]);

  const leer = async () => {
    try {
      const d = await D.cargarConciliacion();
      setDatos(d); setError("");
      return d;
    } catch (e) { setError(e.message); setDatos((x) => x || { transferencias: [], enlaces: [], hashes: [], ofertas: [] }); return null; }
  };
  const verMes = (d) => {
    const ultima = d && d.transferencias.length ? d.transferencias[d.transferencias.length - 1].fecha : null;
    if (ultima) { setDesde(`${ultima.slice(0, 7)}-01`); setHasta(finDeMes(ultima)); }
  };
  useEffect(() => { leer().then(verMes); }, []);

  // Cada acción: avisa qué se está haciendo, la ejecuta y vuelve a leer.
  const hacer = async (texto, fn) => {
    setError(""); setAviso(""); setOcupado(texto);
    try { const msg = await fn(); await leer(); if (msg) setAviso(msg); }
    catch (e) { setError(e.message); await leer(); }
    setOcupado("");
  };

  const cargar = (file) => file && hacer("Cargando el archivo...", async () => {
    // raw: en un CSV las fechas quedan como texto (día/mes/año) y no se leen al revés.
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true });
    const hoja = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
    const verFechas = (fechas) => { setDesde(`${fechas[0].slice(0, 7)}-01`); setHasta(finDeMes(fechas[fechas.length - 1])); setVista("inst"); setFiltro(""); };
    const noCargadas = (errores) => (errores.length ? ` No se cargaron ${errores.length} fila(s): ${errores.slice(0, 3).join(" ")}` : "");
    if (C.esReporteBanco(hoja)) {
      const { filas, errores, omitidas } = C.leerReporteBanco(hoja, ui.todayISO());
      if (!filas.length) throw new Error(errores[0] || "El reporte no trae pagos recibidos por la llave.");
      const fechas = filas.map((f) => f.fecha).sort();
      // El nombre lleva las fechas: el banco descarga cada mes un archivo con el mismo nombre.
      const nombre = `${file.name} (${ui.fmtDate(fechas[0])} a ${ui.fmtDate(fechas[fechas.length - 1])})`;
      const r = await D.cargarReporteBanco({ movimientos: filas, archivo: nombre, tecnicos: db.technicians, userId: session.id });
      verFechas(fechas);
      return `Reporte del banco: ${filas.length} pago(s). Confirman ${r.confirmadas} que ya estaban cargadas, ${r.nuevas} nueva(s)${r.repetidas ? `, ${r.repetidas} ya venían de un reporte anterior` : ""}. Conciliadas solas: ${r.conciliadas}. Por nómina: ${r.nomina}.${r.sinIdentificar ? ` Sin identificar el técnico: ${r.sinIdentificar}.` : ""}${omitidas ? ` Omitidos ${omitidas} movimiento(s) que no son pagos a la llave.` : ""}${noCargadas(errores)}`;
    }
    const { filas, errores } = C.leerExtracto(hoja, ui.todayISO());
    if (!filas.length) throw new Error(errores[0] || "El archivo no trae transferencias.");
    const r = await D.cargarExtracto({ filas, archivo: file.name, tecnicos: db.technicians, userId: session.id });
    verFechas(filas.map((f) => f.fecha).sort());
    return `${file.name}: ${r.nuevas} transferencia(s) nueva(s)${r.repetidas ? `, ${r.repetidas} ya estaban cargadas` : ""}. Conciliadas solas: ${r.conciliadas}. Por nómina: ${r.nomina}.${noCargadas(errores)}`;
  });

  const m = useMemo(() => {
    if (!datos) return null;
    const e = D.estado(datos);
    const enRango = (f) => (!desde || f >= desde) && (!hasta || f <= hasta);
    const porT = new Map(datos.transferencias.map((t) => [t.id, t]));
    const porO = new Map(datos.ofertas.map((o) => [o.id, o]));
    const huellas = D.huellasDe(datos.hashes);
    const primera = datos.transferencias.length ? datos.transferencias[0].fecha : null;
    const ultima = datos.transferencias.length ? datos.transferencias[datos.transferencias.length - 1].fecha : null;

    // Grupos conciliados: transferencias e instalaciones unidas entre sí.
    const padre = new Map();
    const raiz = (k) => { let x = k; while (padre.has(x) && padre.get(x) !== x) x = padre.get(x); return x; };
    e.activos.forEach((l) => { const a = raiz(`t${l.transferencia_id}`), b = raiz(`o${l.offer_id}`); padre.set(a, a); padre.set(b, a); });
    const grupos = new Map();
    e.activos.forEach((l) => {
      const k = raiz(`t${l.transferencia_id}`);
      const g = grupos.get(k) || { id: k, enlaces: [], t: new Map(), i: new Map(), huerfanas: 0 };
      g.enlaces.push(l);
      g.t.set(l.transferencia_id, porT.get(l.transferencia_id));
      if (porO.has(l.offer_id)) g.i.set(l.offer_id, D.instalacionDe(porO.get(l.offer_id), huellas)); else g.huerfanas++;
      grupos.set(k, g);
    });
    const todos = [...grupos.values()].map((g) => {
      const t = [...g.t.values()], i = [...g.i.values()];
      const recibido = suma(t), debia = suma(i);
      // Si llegó de más es saldo a favor del técnico (salvo que el valor de la instalación esté mal digitado); si llegó de menos, es una novedad.
      const sobra = recibido - debia, malDigitado = i.some((x) => !(x.valor >= 1000));
      const problema = g.huerfanas ? "La instalación ya no está disponible" : i.some((x) => x.oferta.ejecucion !== "Realizada") ? "La instalación ya no figura como realizada"
        : sobra < 0 ? `Falta ${T.fmtCOP(-sobra)}` : sobra > 0 && malDigitado ? `Diferencia de ${T.fmtCOP(sobra)}` : "";
      return { ...g, t, i, recibido, debia, problema, saldo: !problema && sobra > 0 ? sobra : 0, manual: g.enlaces.some((l) => l.tipo === "manual") };
    });
    const conciliadas = todos.filter((g) => g.t.some((x) => enRango(x.fecha)) || g.i.some((x) => enRango(x.fecha)))
      .sort((a, b) => String(a.t[0].fecha).localeCompare(String(b.t[0].fecha)));

    const revisar = e.libresT.filter((t) => enRango(t.fecha));

    const otros = datos.transferencias.filter((t) => t.otro_concepto && enRango(t.fecha));
    const recibidas = datos.transferencias.filter((t) => enRango(t.fecha));

    // El eje es lo registrado en la app: cada instalación realizada con su estado frente al dinero recibido.
    // Sin fecha «desde» se toman desde la primera transferencia cargada (antes no hay contra qué cruzar).
    const grupoDe = new Map();
    grupos.forEach((g) => g.enlaces.forEach((l) => grupoDe.set(l.offer_id, g.id)));
    const completa = new Map(todos.map((g) => [g.id, g]));
    const nominaDe = new Map(e.nomina.map((l) => [l.offer_id, l]));
    const realizadas = datos.ofertas.filter((o) => o.ejecucion === "Realizada");
    // Un mismo comprobante (referencia o foto) en varios servicios: ¿lo que llegó alcanza para todos?
    const clusters = C.comprobantesCompartidos(realizadas.map((o) => D.instalacionDe(o, huellas)));
    const mismos = new Map(clusters.flatMap((items) => items.map((i) => [i.id, items])));
    const compartidos = clusters.filter((items) => items.some((i) => enRango(i.fecha)))
      .map((items) => C.revisarCompartido(items, (id) => completa.get(grupoDe.get(id)), (id) => nominaDe.has(id)));
    const instalaciones = datos.ofertas
      .filter((o) => o.ejecucion === "Realizada" && enRango(o.fecha_prog) && (desde || (primera && o.fecha_prog >= primera)))
      .map((o) => {
        const g = completa.get(grupoDe.get(o.id)) || null, enlaceNomina = nominaDe.get(o.id) || null;
        // Si el soporte quedó adjunto en otro servicio del mismo pago o comprobante, ese cubre a este.
        const companeros = [...((g && !g.problema && g.i) || []), ...(mismos.get(o.id) || [])].filter((x) => x.id !== o.id);
        const soporteDe = o.soporte_pago_path ? o : ((companeros.find((x) => x.oferta.soporte_pago_path) || {}).oferta || null);
        const comparte = [...new Set((mismos.get(o.id) || []).filter((x) => x.id !== o.id).map((x) => x.oferta.servicio))];
        return { ...D.instalacionDe(o, huellas), grupo: g, enlaceNomina, estado: g ? "conciliada" : enlaceNomina ? "nomina" : "sin", soporte: !!soporteDe, soporteDe, comparte };
      })
      .sort((a, b) => String(tecNombre[a.tecnicoId] || "").localeCompare(String(tecNombre[b.tecnicoId] || ""), "es") || String(a.fecha).localeCompare(String(b.fecha)));

    // Alertas
    const sinRevisar = realizadas.filter((o) => enRango(o.fecha_prog) && o.soporte_pago_path && !huellas.has(o.soporte_pago_path)).length;
    const refTransf = C.repetidos(datos.transferencias, (t) => C.normRef(t.referencia)).filter((g) => g.items.some((t) => enRango(t.fecha)));
    const malValor = realizadas.filter((o) => enRango(o.fecha_prog) && !(Number(o.valor_facturado) >= 1000));
    const sinPago = instalaciones.filter((i) => i.estado === "sin"), nomina = instalaciones.filter((i) => i.estado === "nomina");
    const aFavor = conciliadas.filter((g) => g.saldo > 0);
    return { e, porT, porO, ultima, conciliadas, aFavor, instalaciones, revisar, sinPago, nomina, otros, recibidas, compartidos, sinRevisar, refTransf, malValor, enRango };
  }, [datos, desde, hasta, tecNombre]);

  if (!m) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;

  const nombreDe = (id) => tecNombre[id] || "sin técnico";
  // Lo que dice el banco de una transferencia (fila de tv_transferencias): quién pagó, según su cédula.
  const pagadorDe = (t) => (t.banco_pagador ? C.tecnicoPorDocumento(t.banco_pagador, db.technicians) : null);
  const textoPagador = (t) => { const p = pagadorDe(t); return p ? p.name : t.banco_pagador ? `CC ${t.banco_pagador}` : ""; };
  const pagoOtro = (t) => { const p = pagadorDe(t); return p && t.tecnico_id && p.id !== t.tecnico_id ? p : null; };
  const notaBanco = (t) => (t.banco_documento ? (
    <div className="amg-conc-banco" style={{ fontSize: 10.5, color: "var(--green)" }}>✓ en el banco · doc. {t.banco_documento}
      {pagoOtro(t) && <span style={{ color: "var(--accent)" }}> · pagó {pagoOtro(t).name}</span>}</div>
  ) : null);
  const reciente = (i) => m.ultima && C.diasEntre(i.fecha, m.ultima) < 3;
  const verSoporte = async (o) => { try { window.open(await T.urlSoporte(o.soporte_pago_path), "_blank", "noopener"); } catch (e) { setError(`No se pudo abrir el soporte: ${e.message}`); } };
  const botonSoporte = (o) => (o.soporte_pago_path ? <button className="amg-btn ghost" style={chico} onClick={() => verSoporte(o)}><Paperclip size={11} /> Ver soporte</button> : <span style={{ color: "var(--red)", fontSize: 11.5 }}>Sin soporte</span>);

  const conciliar = (tIds, iIds) => hacer("Conciliando...", async () => {
    await D.enlazar(tIds.flatMap((t) => iIds.map((i) => ({ transferenciaId: t, offerId: i }))), "manual", session.id);
    setManual(null);
    return "Conciliación guardada.";
  });
  const porNomina = (i) => window.confirm(`¿Marcar el servicio ${i.oferta.servicio} (${T.fmtCOP(i.valor)}) como descontado por nómina?`) && hacer("Guardando...", async () => { await D.conciliarPorNomina([i.id], "manual", session.id); return `Servicio ${i.oferta.servicio}: descontado por nómina.`; });
  const otroConcepto = (t) => {
    const nota = window.prompt("¿A qué corresponde esta transferencia? (venta de insumos, otro cobro...)", "");
    if (nota && nota.trim()) hacer("Guardando...", async () => { await D.cambiarTransferencias([t.id], { otro_concepto: nota.trim() }); return "Marcada como otro concepto."; });
  };
  const anular = (t) => window.confirm(`¿Anular la transferencia de ${t.usuario} por ${T.fmtCOP(t.valor)} del ${ui.fmtDate(t.fecha)}? Úsalo solo si se cargó por error.`) && hacer("Anulando...", async () => { await D.cambiarTransferencias([t.id], { anulada: true }); return "Transferencia anulada."; });
  const asignarNombre = (usuario, tecnicoId) => tecnicoId && hacer("Guardando...", async () => {
    await D.cambiarTransferencias(datos.transferencias.filter((t) => t.usuario === usuario).map((t) => t.id), { tecnico_id: tecnicoId });
    const r = await D.cruzarPendientes(session.id);
    return `${usuario} quedó como ${nombreDe(tecnicoId)}. Conciliadas solas: ${r.conciliadas}.`;
  });

  const ESTADO = { conciliada: "Conciliada", nomina: "Descontada por nómina", sin: "Sin transferencia" };
  const textoEstado = (i) => (i.grupo && i.grupo.problema ? `Conciliada con novedad: ${i.grupo.problema}` : i.grupo && i.grupo.saldo ? "Conciliada con saldo a favor" : i.estado === "sin" && reciente(i) ? "Sin transferencia (reciente)" : ESTADO[i.estado]);
  const exportar = () => {
    const filaT = (ts) => (ts.length ? [ts.map((t) => ui.fmtDate(t.fecha)).join(" + "), suma(ts), ts.map((t) => t.usuario).join(" + "), ts.map((t) => t.referencia || "").filter(Boolean).join(" + ")] : ["", "", "", ""]);
    const filaB = (ts) => [ts.map((t) => t.banco_documento || "").filter(Boolean).join(" + "), ts.map(textoPagador).filter(Boolean).join(" + ")];
    const filas = [
      // El saldo es del pago: se escribe una sola vez por conciliación para que la suma de la columna cuadre.
      ...m.instalaciones.map((i, k) => [i.oferta.servicio, ui.fmtDate(i.fecha), nombreDe(i.tecnicoId), i.valor, textoEstado(i), i.grupo && i.grupo.saldo && m.instalaciones.findIndex((x) => x.grupo === i.grupo) === k ? i.grupo.saldo : "", !i.soporte ? "No" : i.soporteDe.id === i.id ? "Sí" : `Compartido con ${i.soporteDe.servicio}`, ...filaT(i.grupo ? i.grupo.t : []), i.oferta.comprobante_ref || "", i.oferta.ejecucion_nota || "", ...filaB(i.grupo ? i.grupo.t : [])]),
      ...m.revisar.map((t) => ["", "", nombreDe(t.tecnicoId), "", "Transferencia sin instalación", "", "", ...filaT([t.fila]), "", "", ...filaB([t.fila])]),
      ...m.otros.map((t) => ["", "", nombreDe(t.tecnico_id), "", `Otro concepto: ${t.otro_concepto}`, "", "", ...filaT([t]), "", "", ...filaB([t])]),
    ];
    ui.downloadCSV(`conciliacion_tv_${desde || "todo"}_${hasta || ui.todayISO()}.csv`, ["Servicio", "Fecha servicio", "Técnico", "Valor a recibir", "Estado", "Saldo a favor", "Soporte", "Fecha transferencia", "Valor recibido", "Usuario", "Referencia recibida", "Referencia registrada", "Observación", "Documento banco", "Pagó (según banco)"], filas);
  };
  const deshacer = (g) => window.confirm(`¿Deshacer esta conciliación${g.i.length > 1 ? ` (incluye ${g.i.map((i) => i.oferta.servicio).join(" y ")})` : ""}? Vuelve a quedar pendiente.`) && hacer("Deshaciendo...", async () => { await D.deshacerEnlaces(g.enlaces.map((l) => l.id)); return "Conciliación deshecha."; });
  const sinSoporte = m.instalaciones.filter((i) => !i.soporte && i.estado !== "nomina");
  const conciliadasInst = m.instalaciones.filter((i) => i.estado === "conciliada");
  const FILTROS = [["", "Todos los registros", () => true], ["sin", "Sin transferencia", (i) => i.estado === "sin"], ["sinsoporte", "Sin soporte", (i) => !i.soporte && i.estado !== "nomina"], ["conciliada", "Conciliadas", (i) => i.estado === "conciliada"], ["novedad", "Con novedad", (i) => !!(i.grupo && i.grupo.problema)], ["afavor", "Con saldo a favor", (i) => !!(i.grupo && i.grupo.saldo)], ["nomina", "Por nómina", (i) => i.estado === "nomina"]];
  const visibles = m.instalaciones.filter((FILTROS.find((x) => x[0] === filtro) || FILTROS[0])[2]);
  const archivos = [...datos.transferencias.reduce((mp, t) => mp.set(t.archivo || "-", [...(mp.get(t.archivo || "-") || []), t]), new Map())];
  const anularArchivo = (nombre, lista) => window.confirm(`¿Anular las ${lista.length} transferencias del archivo "${nombre}"? Sus conciliaciones se deshacen.`) && hacer("Anulando...", async () => {
    const ids = new Set(lista.map((t) => t.id));
    await D.deshacerEnlaces(datos.enlaces.filter((l) => !l.anulada && ids.has(l.transferencia_id)).map((l) => l.id));
    await D.cambiarTransferencias([...ids], { anulada: true });
    return `Archivo "${nombre}" anulado.`;
  });

  const porTecnico = [...m.sinPago.reduce((mp, i) => { const k = nombreDe(i.tecnicoId); const g = mp.get(k) || { n: 0, valor: 0 }; g.n++; g.valor += i.valor; return mp.set(k, g); }, new Map())].sort((a, b) => b[1].valor - a[1].valor);
  const servicios = (lista) => lista.map((o) => <span key={o.id} style={{ marginRight: 10, whiteSpace: "nowrap" }}><b className="amg-mono">{o.servicio}</b> · {nombreDe(o.tecnico_id)} · {ui.fmtDate(o.fecha_prog)} {botonSoporte(o)}</span>);
  const conProblema = m.conciliadas.filter((g) => g.problema);
  const verificadasSinPago = m.sinPago.filter((i) => i.oferta.comprobante_ok);
  const nominaDeTecnico = m.nomina.filter((i) => (usuarios[i.oferta.ejecucion_by] || {}).role === "tecnico");
  const conSoporteFaltante = m.instalaciones.filter((i) => !i.soporte && i.estado !== "nomina");
  // Un comprobante repetido solo es normal si un pago cubre la suma de todos sus servicios.
  const alertaComprobante = (c) => {
    if (!c.descubierto && !c.variosTecnicos && c.pagos < 2) return null;
    const que = c.referencia ? `El comprobante con referencia ${c.referencia}` : "La misma foto de soporte";
    const motivo = c.descubierto ? `suman ${T.fmtCOP(c.debe)} y ${!c.recibido ? "no hay ningún pago conciliado" : c.recibido < c.debe ? `solo llegaron ${T.fmtCOP(c.recibido)}` : `falta conciliar ${c.sinPago.map((i) => i.oferta.servicio).join(", ")}`}`
      : c.variosTecnicos ? "son de técnicos distintos" : `se pagaron con ${c.pagos} transferencias distintas`;
    return { rojo: c.descubierto || c.variosTecnicos, titulo: `${que} está en ${c.items.length} servicios: ${motivo}`, detalle: servicios(c.items.map((i) => i.oferta)) };
  };
  const noEnBanco = C.sinConfirmarEnBanco(m.recibidas);
  const deOtro = m.recibidas.filter(pagoOtro);
  const alertas = [
    noEnBanco.length && { rojo: true, titulo: `${noEnBanco.length} transferencia(s) cargadas no aparecen en el reporte del banco: ${T.fmtCOP(suma(noEnBanco))}`, detalle: noEnBanco.slice(0, 12).map((t) => `${ui.fmtDate(t.fecha)} ${t.usuario} ${T.fmtCOP(t.valor)}`).join(" · ") },
    deOtro.length && { titulo: `${deOtro.length} pago(s) hechos con la cédula de otra persona`, detalle: deOtro.slice(0, 12).map((t) => `${ui.fmtDate(t.fecha)} ${T.fmtCOP(t.valor)}: anotado a ${nombreDe(t.tecnico_id)}, pagó ${pagoOtro(t).name}`).join(" · ") },
    ...m.compartidos.map(alertaComprobante).filter(Boolean),
    ...m.refTransf.map((g) => ({ rojo: true, titulo: `La referencia ${g.items[0].referencia} aparece ${g.items.length} veces en lo cargado`, detalle: g.items.map((t) => `${ui.fmtDate(t.fecha)} ${t.usuario} ${T.fmtCOP(t.valor)}`).join(" · ") })),
    m.sinPago.length && { rojo: true, titulo: `${m.sinPago.length} instalación(es) realizadas sin pago recibido: ${T.fmtCOP(suma(m.sinPago))}`, detalle: porTecnico.slice(0, 8).map(([n, g]) => `${n}: ${g.n} (${T.fmtCOP(g.valor)})`).join(" · ") },
    conSoporteFaltante.length && { rojo: true, titulo: `${conSoporteFaltante.length} registro(s) sin soporte de pago`, detalle: conSoporteFaltante.slice(0, 15).map((i) => `${i.oferta.servicio} (${nombreDe(i.tecnicoId)})`).join(" · ") },
    verificadasSinPago.length && { titulo: `${verificadasSinPago.length} de ellas están marcadas como "Comprobante verificado"`, detalle: verificadasSinPago.slice(0, 12).map((i) => i.oferta.servicio).join(" · ") },
    m.revisar.length && { titulo: `${m.revisar.length} transferencia(s) sin instalación: ${T.fmtCOP(suma(m.revisar))}`, detalle: "Revísalas abajo, en «Transferencias sin instalación»." },
    m.aFavor.length && { titulo: `${m.aFavor.length} pago(s) con saldo a favor del técnico: ${T.fmtCOP(suma(m.aFavor, "saldo"))}`, detalle: m.aFavor.map((g) => `${nombreDe(g.i[0].tecnicoId)}: ${T.fmtCOP(g.saldo)} (servicio ${g.i.map((i) => i.oferta.servicio).join(" y ")})`).join(" · ") },
    conProblema.length && { rojo: true, titulo: `${conProblema.length} conciliación(es) con novedad`, detalle: conProblema.map((g) => `${g.i.map((i) => i.oferta.servicio).join("+") || "-"}: ${g.problema}`).join(" · ") },
    m.malValor.length && { titulo: `${m.malValor.length} instalación(es) sin valor enviado a Biver o mal digitado`, detalle: m.malValor.slice(0, 12).map((o) => `${o.servicio} (${o.valor_facturado === null || o.valor_facturado === undefined ? "sin valor" : T.fmtCOP(o.valor_facturado)})`).join(" · ") },
    m.nomina.length && { titulo: `${m.nomina.length} por nómina (${T.fmtCOP(suma(m.nomina))}): verifica que se hayan descontado`, detalle: nominaDeTecnico.length ? `En ${nominaDeTecnico.length} la observación la escribió el mismo técnico: ${nominaDeTecnico.map((i) => i.oferta.servicio).join(", ")}.` : "Se toman de la observación de la instalación o se marcan a mano." },
    m.sinRevisar && { titulo: `${m.sinRevisar} soporte(s) sin revisar contra fotos repetidas`, detalle: "Pulsa «Revisar fotos repetidas»." },
  ].filter(Boolean);

  const VISTAS = [["inst", "Registros de la app", m.instalaciones.length], ["revisar", "Transferencias sin instalación", m.revisar.length], ["otros", "Otro concepto", m.otros.length]];

  return (
    <div className="amg-conciliacion">
      <div className="amg-card" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label className="amg-btn primary" style={{ cursor: "pointer" }}><Upload size={14} /> Cargar reporte del banco o transferencias
            <input className="amg-input-extracto" type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} disabled={!!ocupado} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; cargar(f); }} /></label>
          <button className="amg-btn" disabled={!!ocupado || !datos.transferencias.length} title="Cruza otra vez lo pendiente (por si ya registraron más instalaciones)" onClick={() => hacer("Cruzando...", async () => { const r = await D.cruzarPendientes(session.id); return `Conciliadas ahora: ${r.conciliadas}. Por nómina: ${r.nomina}.`; })}><RefreshCw size={14} /> Volver a cruzar</button>
          <button className="amg-btn" disabled={!!ocupado || !m.sinRevisar} onClick={() => hacer("Revisando fotos...", async () => {
            const paths = datos.ofertas.filter((o) => o.ejecucion === "Realizada" && m.enRango(o.fecha_prog)).map((o) => o.soporte_pago_path).filter(Boolean);
            const r = await D.calcularHuellas(paths, datos.hashes, (k, n) => setOcupado(`Revisando fotos ${k} de ${n}...`));
            const cruce = await D.cruzarPendientes(session.id);
            return `Fotos revisadas: ${r.nuevas.length}.${r.fallidas ? ` No se pudieron leer ${r.fallidas}.` : ""} Conciliadas ahora: ${cruce.conciliadas}. Las repetidas que no estén cubiertas salen en las alertas.`;
          })}><Camera size={14} /> Revisar fotos repetidas</button>
          <button className="amg-btn" disabled={!datos.transferencias.length} onClick={exportar}><Download size={14} /> Exportar (CSV)</button>
          {ocupado && <span style={{ fontSize: 12.5, color: "var(--accent)" }}>{ocupado}</span>}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 6 }}>Sube el <b>reporte de movimientos de la llave</b> tal como lo descarga el banco (identifica al técnico por la cédula de quien pagó) o tu archivo con <b>FECHA</b>, <b>VALOR</b>, <b>USUARIO</b> y, opcional, <b>REFERENCIA</b>. Se compara con el «valor enviado a Biver» de las instalaciones realizadas. Cargar lo mismo otra vez no duplica nada.</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10, fontSize: 12.5 }}>
          <label>Desde <input type="date" className="amg-input amg-conc-desde" style={{ width: 145 }} value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
          <label>hasta <input type="date" className="amg-input amg-conc-hasta" style={{ width: 145 }} value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          <button className="amg-btn" onClick={() => { setDesde(""); setHasta(""); }}>Todo</button>
        </div>
      </div>

      {aviso && <div className="amg-alert amg-conc-aviso" style={{ marginBottom: 10, background: "rgba(63,157,110,0.12)" }}><Check size={14} /> {aviso}</div>}
      {error && <div className="amg-alert danger" style={{ marginBottom: 10 }}><AlertTriangle size={14} /> {error}</div>}

      <div className="amg-conc-resumen" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px,1fr))", gap: 12, marginBottom: 6 }}>
        <ui.StatCard label="Registros en la app" value={m.instalaciones.length} sub={`debe llegar ${T.fmtCOP(suma(m.instalaciones))}`} accent />
        <ui.StatCard label="Con transferencia" value={conciliadasInst.length} sub={T.fmtCOP(suma(conciliadasInst))} />
        <ui.StatCard label="Por nómina" value={m.nomina.length} sub={T.fmtCOP(suma(m.nomina))} />
        <ui.StatCard label="Sin transferencia" value={m.sinPago.length} sub={T.fmtCOP(suma(m.sinPago))} />
        <ui.StatCard label="Sin soporte" value={sinSoporte.length} sub="registros sin comprobante" />
        <ui.StatCard label="Saldo a favor" value={T.fmtCOP(suma(m.aFavor, "saldo"))} sub={`${m.aFavor.length} pago(s) enviados de más`} />
      </div>
      <div className="amg-conc-recibido" style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 14 }}>Archivo: {m.recibidas.length} transferencias recibidas por {T.fmtCOP(suma(m.recibidas))} · {m.revisar.length} sin instalación ({T.fmtCOP(suma(m.revisar))}){m.otros.length ? ` · ${m.otros.length} de otro concepto` : ""}. Un pago puede cubrir varias instalaciones (se compara con la suma), o dos pagos una sola, por eso las cantidades no tienen que coincidir.</div>
      {datos.transferencias.length > 0 && alertas.length > 0 && (
        <div className="amg-card amg-conc-alertas" style={{ padding: 12, marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Alertas</div>
          {alertas.map((a, k) => (
            <div key={k} style={{ display: "flex", gap: 8, padding: "6px 0", borderTop: k ? "1px solid var(--border)" : "none" }}>
              <AlertTriangle size={14} style={{ color: a.rojo ? "var(--red)" : "var(--accent)", flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 12.5 }}><b>{a.titulo}</b><div style={{ color: "var(--text-dim)", fontSize: 12 }}>{a.detalle}</div></div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 10, flexWrap: "wrap" }}>
        {VISTAS.map(([k, nombre, n]) => <div key={k} className={`amg-tab ${vista === k ? "active" : ""}`} onClick={() => setVista(k)}>{nombre} ({n})</div>)}
      </div>

      <div className="amg-card" style={{ overflowX: "auto" }}>
        {vista === "revisar" && (
          <table className="amg-table amg-conc-revisar" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Fecha</th><th>Valor</th><th>Usuario</th><th>Referencia</th><th>Posibles cruces</th><th></th></tr></thead>
            <tbody>
              {m.revisar.map((t) => {
                const sug = C.sugerencias(t, m.e.libresT, m.e.libresI);
                return (
                  <tr key={t.id}>
                    <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(t.fecha)}</td>
                    <td className="amg-mono">{T.fmtCOP(t.valor)}</td>
                    <td>{t.fila.usuario}
                      {t.tecnicoId ? <div style={{ fontSize: 11, color: "var(--text-faint)" }}>{nombreDe(t.tecnicoId)}</div>
                        : <select className="amg-select amg-conc-nombre" style={{ display: "block", width: 190, marginTop: 3 }} value="" disabled={!!ocupado} onChange={(e) => asignarNombre(t.fila.usuario, e.target.value)}>
                            <option value="">¿Qué técnico es?</option>{[...db.technicians].sort((a, b) => a.name.localeCompare(b.name, "es")).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                          </select>}
                    </td>
                    <td className="amg-mono">{t.referencia || "-"}{notaBanco(t.fila)}</td>
                    <td style={{ minWidth: 260 }}>
                      {sug.length === 0 && <span style={{ color: "var(--text-faint)" }}>Sin sugerencias</span>}
                      {sug.map((s, k) => {
                        const inst = s.instalaciones.map((id) => m.e.libresI.find((i) => i.id === id));
                        return (
                          <div key={k} style={{ marginBottom: 4 }}>
                            <button className="amg-btn amg-conc-sugerencia" style={chico} disabled={!!ocupado} onClick={() => conciliar(s.transferencias, s.instalaciones)}>Conciliar</button>{" "}
                            <span>{inst.map((i) => `${i.oferta.servicio} (${nombreDe(i.tecnicoId)}, ${ui.fmtDate(i.fecha)}, ${T.fmtCOP(i.valor)})`).join(" + ")}</span>
                            <div style={{ fontSize: 11, color: "var(--accent)" }}>{s.motivo}{s.transferencias.length > 1 ? ` (con ${s.transferencias.length} pagos)` : ""}</div>
                          </div>
                        );
                      })}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="amg-btn amg-conc-elegir" style={chico} disabled={!!ocupado} onClick={() => setManual({ t: [t.id], i: [] })}>Elegir</button>{" "}
                      <button className="amg-btn ghost amg-conc-otro" style={chico} disabled={!!ocupado} onClick={() => otroConcepto(t)}>Otro concepto</button>{" "}
                      <button className="amg-btn ghost" style={chico} disabled={!!ocupado} onClick={() => anular(t.fila)}>Anular</button>
                    </td>
                  </tr>
                );
              })}
              {!m.revisar.length && <tr><td colSpan={6} style={{ textAlign: "center", padding: 20, color: "var(--text-faint)" }}>{datos.transferencias.length ? "No hay transferencias por revisar en estas fechas." : "Carga el archivo de transferencias para empezar."}</td></tr>}
            </tbody>
          </table>
        )}
        {vista === "inst" && (
          <>
            <div style={{ padding: 8 }}>
              <select className="amg-select amg-conc-filtro" style={{ width: 260 }} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                {FILTROS.map(([k, nombre, pasa]) => <option key={k} value={k}>{nombre} ({m.instalaciones.filter(pasa).length})</option>)}
              </select>
            </div>
            <table className="amg-table amg-conc-inst" style={{ fontSize: 12.5 }}>
              <thead><tr><th>Servicio</th><th>Fecha serv.</th><th>Técnico</th><th>Debe llegar</th><th>Estado</th><th>Transferencia recibida</th><th>Referencia / observación</th><th>Soporte</th><th></th></tr></thead>
              <tbody>
                {visibles.map((i) => (
                  <tr key={i.id}>
                    <td className="amg-mono">{i.oferta.servicio}</td>
                    <td className="amg-mono" style={{ whiteSpace: "nowrap" }}>{ui.fmtDate(i.fecha)}</td>
                    <td>{nombreDe(i.tecnicoId)}</td>
                    <td className="amg-mono">{T.fmtCOP(i.valor)}</td>
                    <td>
                      <ui.Badge text={i.estado === "conciliada" ? "Conciliada" : i.estado === "nomina" ? "Por nómina" : "Sin transferencia"} color={i.grupo && i.grupo.problema ? "amber" : i.estado === "conciliada" ? "green" : i.estado === "nomina" ? "blue" : "red"} />
                      {i.grupo && i.grupo.problema && <div style={{ fontSize: 11, color: "var(--red)" }}>{i.grupo.problema}</div>}
                      {i.grupo && i.grupo.saldo > 0 && <div className="amg-conc-saldo" style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>Saldo a favor {T.fmtCOP(i.grupo.saldo)}</div>}
                      {i.estado === "sin" && reciente(i) && <div style={{ fontSize: 10.5, color: "var(--accent)" }}>reciente: puede venir en el próximo archivo</div>}
                      {i.estado === "sin" && i.oferta.comprobante_ok && <div style={{ fontSize: 10.5, color: "var(--red)" }}>marcado como verificado</div>}
                    </td>
                    <td style={{ fontSize: 11.5 }}>
                      {i.grupo ? i.grupo.t.map((t) => <div key={t.id}>{ui.fmtDate(t.fecha)} · {t.usuario} · {T.fmtCOP(t.valor)}{t.referencia ? ` · ref. ${t.referencia}` : ""}{notaBanco(t)}</div>) : "-"}
                      {i.grupo && <div style={{ color: "var(--text-faint)" }}>{i.grupo.manual ? "cruce manual" : "cruce automático"}{i.grupo.i.length > 1 ? ` · compartida con ${i.grupo.i.filter((x) => x.id !== i.id).map((x) => x.oferta.servicio).join(", ")}` : ""}</div>}
                      {i.enlaceNomina && <div style={{ color: "var(--text-faint)" }}>{i.enlaceNomina.tipo === "manual" ? "marcado a mano" : "según la observación"}{(usuarios[i.oferta.ejecucion_by] || {}).name ? ` · registró: ${usuarios[i.oferta.ejecucion_by].name}` : ""}</div>}
                    </td>
                    <td style={{ fontSize: 11.5, maxWidth: 220 }}>{[i.oferta.comprobante_ref, i.oferta.ejecucion_nota].filter(Boolean).join(" · ") || "-"}</td>
                    <td>{botonSoporte(i.soporteDe || i.oferta)}
                      {i.soporteDe && i.soporteDe.id !== i.id && <div className="amg-conc-soporte-de" style={{ fontSize: 10.5, color: "var(--text-faint)" }}>es el del servicio {i.soporteDe.servicio}</div>}
                      {i.comparte.length > 0 && <div className="amg-conc-mismo" style={{ fontSize: 10.5, color: "var(--accent)" }}>mismo comprobante que {i.comparte.join(", ")}</div>}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {i.estado === "sin" && <><button className="amg-btn amg-conc-elegir-pago" style={chico} disabled={!!ocupado || !m.e.libresT.length} onClick={() => setManual({ t: [], i: [i.id] })}>Elegir pago</button>{" "}
                        <button className="amg-btn ghost amg-conc-por-nomina" style={chico} disabled={!!ocupado} onClick={() => porNomina(i)}>Por nómina</button></>}
                      {i.grupo && <button className="amg-btn ghost amg-conc-deshacer" style={chico} disabled={!!ocupado} onClick={() => deshacer(i.grupo)}>Deshacer</button>}
                      {i.enlaceNomina && <button className="amg-btn ghost amg-conc-no-nomina" style={chico} disabled={!!ocupado} onClick={() => hacer("Guardando...", async () => { await D.deshacerEnlaces([i.enlaceNomina.id]); return `Servicio ${i.oferta.servicio} ya no cuenta como nómina.`; })}>No es nómina</button>}
                    </td>
                  </tr>
                ))}
                {!visibles.length && <tr><td colSpan={9} style={{ textAlign: "center", padding: 20, color: "var(--text-faint)" }}>{datos.transferencias.length ? "No hay registros para este filtro y estas fechas." : "Carga el archivo de transferencias para empezar."}</td></tr>}
              </tbody>
            </table>
          </>
        )}
        {vista === "otros" && (
          <table className="amg-table amg-conc-otros" style={{ fontSize: 12.5 }}>
            <thead><tr><th>Fecha</th><th>Valor</th><th>Usuario</th><th>Concepto</th><th></th></tr></thead>
            <tbody>
              {m.otros.map((t) => (
                <tr key={t.id}><td className="amg-mono">{ui.fmtDate(t.fecha)}</td><td className="amg-mono">{T.fmtCOP(t.valor)}</td><td>{t.usuario}</td><td>{t.otro_concepto}</td>
                  <td><button className="amg-btn ghost" style={chico} disabled={!!ocupado} onClick={() => hacer("Guardando...", async () => { await D.cambiarTransferencias([t.id], { otro_concepto: null }); return "Devuelta a revisión."; })}>Devolver a revisión</button></td></tr>
              ))}
              {!m.otros.length && <tr><td colSpan={5} style={{ textAlign: "center", padding: 20, color: "var(--text-faint)" }}>Nada marcado como otro concepto.</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {archivos.length > 0 && (
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8 }}>
          Archivos cargados: {archivos.map(([nombre, lista]) => <span key={nombre} style={{ marginRight: 12 }}>{nombre} ({lista.length}) <button className="amg-btn ghost" style={chico} disabled={!!ocupado} onClick={() => anularArchivo(nombre, lista)}>Anular archivo</button></span>)}
        </div>
      )}

      {manual && <CruceManual inicial={manual} transferencias={m.e.libresT} instalaciones={m.e.libresI} nombreDe={nombreDe} ui={ui} ocupado={!!ocupado} onClose={() => setManual(null)} onGuardar={conciliar} />}
    </div>
  );
}

// Elegir a mano qué pagos corresponden a qué instalaciones (puede ser más de uno de cada lado).
function CruceManual({ inicial, transferencias, instalaciones, nombreDe, ui, ocupado, onClose, onGuardar }) {
  const [t, setT] = useState(() => new Set(inicial.t));
  const [i, setI] = useState(() => new Set(inicial.i));
  const [q, setQ] = useState("");
  const base = transferencias.find((x) => x.id === inicial.t[0]) || instalaciones.find((x) => x.id === inicial.i[0]);
  const orden = (lista) => [...lista].sort((a, b) => (a.tecnicoId !== base.tecnicoId) - (b.tecnicoId !== base.tecnicoId) || Math.abs(C.diasEntre(base.fecha, a.fecha)) - Math.abs(C.diasEntre(base.fecha, b.fecha)));
  const pasa = (texto) => !q.trim() || texto.toLowerCase().includes(q.trim().toLowerCase());
  const cambiar = (set, id) => set((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const totalT = suma(transferencias.filter((x) => t.has(x.id))), totalI = suma(instalaciones.filter((x) => i.has(x.id)));
  const malDigitado = instalaciones.some((x) => i.has(x.id) && !(x.valor >= 1000));
  const diferencia = !t.size || !i.size || totalT === totalI ? null : malDigitado ? <span style={{ color: "var(--red)" }}> · diferencia {T.fmtCOP(totalT - totalI)} (quedará señalada)</span>
    : totalT > totalI ? <span style={{ color: "var(--accent)" }}> · saldo a favor del técnico {T.fmtCOP(totalT - totalI)}</span>
    : <span style={{ color: "var(--red)" }}> · faltan {T.fmtCOP(totalI - totalT)} (quedará señalada)</span>;
  const lista = (titulo, items, marcadas, set, texto, clase) => (
    <div style={{ flex: "1 1 280px", minWidth: 0 }}>
      <div className="amg-label">{titulo}</div>
      <div className={clase} style={{ maxHeight: 300, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 6, padding: 6 }}>
        {orden(items).filter((x) => marcadas.has(x.id) || pasa(texto(x))).slice(0, 60).map((x) => (
          <label key={x.id} style={{ display: "flex", gap: 6, alignItems: "flex-start", padding: "3px 0", fontSize: 12 }}>
            <input type="checkbox" checked={marcadas.has(x.id)} onChange={() => cambiar(set, x.id)} /> <span>{texto(x)}</span>
          </label>
        ))}
        {!items.length && <span style={{ fontSize: 12, color: "var(--text-faint)" }}>No hay pendientes.</span>}
      </div>
    </div>
  );
  return (
    <ui.Modal title="Conciliar a mano" onClose={onClose} width={760}
      footer={<><button className="amg-btn" onClick={onClose}>Cancelar</button><button className="amg-btn primary amg-conc-guardar" disabled={ocupado || !t.size || !i.size} onClick={() => onGuardar([...t], [...i])}><Check size={14} /> Conciliar</button></>}>
      <input className="amg-input" style={{ width: "100%", marginBottom: 8 }} placeholder="Buscar por técnico, servicio, cliente o valor..." value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {lista("Transferencias sin conciliar", transferencias, t, setT, (x) => `${ui.fmtDate(x.fecha)} · ${x.fila.usuario} · ${T.fmtCOP(x.valor)}${x.referencia ? ` · ref. ${x.referencia}` : ""}${x.fila.banco_documento ? ` · doc. banco ${x.fila.banco_documento}` : ""}`, "amg-conc-lista-t")}
        {lista("Instalaciones sin pago", instalaciones, i, setI, (x) => `${x.oferta.servicio} · ${nombreDe(x.tecnicoId)} · ${ui.fmtDate(x.fecha)} · ${T.fmtCOP(x.valor)} · ${x.oferta.cliente || ""}`, "amg-conc-lista-i")}
      </div>
      <div style={{ marginTop: 8, fontSize: 13 }}>Recibido <b>{T.fmtCOP(totalT)}</b> · debía llegar <b>{T.fmtCOP(totalI)}</b>{diferencia}</div>
    </ui.Modal>
  );
}
