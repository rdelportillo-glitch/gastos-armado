// Instalación de TV → Tarifa del mes (solo administrador): sugiere en qué departamento subir o bajar la tarifa por estrato.
// Nada cambia hasta que el administrador toca Aplicar y confirma.
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, RefreshCw } from "lucide-react";
import * as T from "./lib/tv/tvData";
import * as S from "./lib/tv/tvSugerencia";
import { porcentajeBiver } from "./lib/tv/tvCobro";

const ESTADOS = {
  sugerencia: { texto: "Sugerencia", color: "amber" },
  prueba: { texto: "En prueba", color: "blue" },
  funciona: { texto: "Funciona", color: "green" },
  igual: { texto: "Dejar igual", color: "gray" },
  espera: { texto: "En espera", color: "gray" },
  pocos: { texto: "Pocos datos", color: "gray" },
};
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const faltaRevisarTarifa = (cfg) => String(cfg.tarifaRevisada || "") < S.fechaColombia().slice(0, 7);

function Precios({ cfg, regla, comparar }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 4, maxWidth: 520 }}>
      {[1, 2, 3, 4, 5, 6].map((e) => {
        const v = T.cfgEstrato(cfg, T.estratoQueSeCobra(regla, e)).valorMenor, d = v - cfg.valorMenor;
        const cambia = comparar && v !== T.cfgEstrato(cfg, T.estratoQueSeCobra(comparar, e)).valorMenor;
        return (
          <div key={e} style={{ textAlign: "center", padding: "4px 2px", borderRadius: 6, background: "var(--panel-2)", border: `1px solid ${cambia ? "var(--accent)" : "var(--border)"}` }}>
            <div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>E{e}</div>
            <div className="amg-mono" style={{ fontSize: 12.5, fontWeight: d || cambia ? 700 : 400, color: d > 0 ? "var(--blue, #2a6fdb)" : d < 0 ? "var(--green, #3f9d6e)" : undefined }}>{Math.round(v / 1000)}</div>
          </div>
        );
      })}
    </div>
  );
}

export default function TarifaDelMes({ cfg, setCfg, session, ui, db, persist, addAudit }) {
  const hoy = S.fechaColombia();
  const [clientes, setClientes] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [intento, setIntento] = useState(0);
  const [confirmar, setConfirmar] = useState(null); // { ficha, lado }
  const [busy, setBusy] = useState(false);

  const desde = S.desdeParaCargar(cfg, hoy);
  useEffect(() => {
    let vivo = true;
    setClientes(null); setError("");
    T.cargarDatosTarifa(desde).then(
      ({ ofertas, lugares }) => { if (vivo) setClientes(S.clientesDe(ofertas, lugares, hoy)); },
      (e) => { if (vivo) setError(e.message); },
    );
    return () => { vivo = false; };
  }, [desde, hoy, intento]);

  const fichas = useMemo(() => (clientes ? S.sugerencias(clientes, cfg, hoy) : []), [clientes, cfg, hoy]);
  const pendientes = fichas.reduce((s, x) => s + x.pendientes, 0);
  const historial = [...(cfg.tarifaHistorial || [])].reverse();
  const quien = (db.users.find((u) => u.id === session.id) || {}).name || "";

  const aplicar = async () => {
    const { ficha, lado } = confirmar, { campo, valor } = lado.cambio;
    setBusy(true); setError(""); setMsg("");
    try {
      const nueva = await T.actualizarTarifa((actual) => {
        const vigente = T.reglaDepto(actual, ficha.depto);
        if (vigente[campo] !== ficha.regla[campo]) throw new Error("Alguien cambió esta tarifa mientras la mirabas. Recarga la página y revísala otra vez.");
        return S.conCambio(actual, ficha.depto, campo, valor, hoy, quien);
      }, session.id);
      setCfg({ ...cfg, tarifaDeptos: nueva.tarifaDeptos, tarifaHistorial: nueva.tarifaHistorial });
      persist(addAudit(db, { userId: session.id, action: "Cambio de tarifa por departamento (Instalación de TV)", record: ficha.nombre, oldValue: String(ficha.regla[campo]), newValue: String(valor) }));
      setMsg(`Listo: ${ficha.nombre} quedó con la tarifa nueva. Aplica a las cotizaciones desde ahora; los precios ya acordados no cambian.`);
    } catch (e) { setError(e.message); }
    setBusy(false); setConfirmar(null);
  };

  const marcarRevisada = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      const mes = hoy.slice(0, 7);
      await T.actualizarTarifa((actual) => ({ ...actual, tarifaRevisada: mes }), session.id);
      setCfg({ ...cfg, tarifaRevisada: mes });
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const mesActual = MESES[Number(hoy.slice(5, 7)) - 1];
  return (
    <div className="amg-tv-tarifa-mes" style={{ maxWidth: 980 }}>
      <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12 }}>
        Con los clientes contactados en los últimos {S.DIAS_VENTANA} días, por departamento y por estrato del barrio. Se recalcula cada vez que entras. <b>Ningún precio cambia hasta que tú le des Aplicar.</b>
      </div>
      {faltaRevisarTarifa(cfg) && (
        <div className="amg-alert amg-tv-tarifa-aviso" style={{ background: "rgba(217,141,52,0.12)", border: "1px solid rgba(217,141,52,0.4)", flexWrap: "wrap" }}>
          <AlertTriangle size={15} /> Todavía no has revisado la tarifa de {mesActual}.
          <button className="amg-btn" disabled={busy || !clientes} onClick={marcarRevisada}><Check size={14} /> Marcar {mesActual} como revisado</button>
        </div>
      )}
      {msg && <div className="amg-alert" style={{ background: "rgba(63,157,110,0.1)", border: "1px solid rgba(63,157,110,0.3)", color: "var(--green)" }}><Check size={15} /> {msg}</div>}
      {error && <div className="amg-alert danger" style={{ flexWrap: "wrap" }}><AlertTriangle size={14} /> {error}{!clientes && <button className="amg-btn" onClick={() => setIntento((n) => n + 1)}><RefreshCw size={13} /> Reintentar</button>}</div>}
      {!clientes && !error && <div style={{ color: "var(--text-faint)" }}>Calculando con los clientes de los últimos meses...</div>}
      {clientes && (
        <>
          <div className="amg-tv-tarifa-resumen" style={{ fontWeight: 600, marginBottom: 10 }}>{pendientes ? `${pendientes} ${pendientes === 1 ? "sugerencia" : "sugerencias"} por revisar` : "Por ahora no hay cambios que sugerir"}</div>
          {fichas.map((f) => (
            <div key={f.depto} className="amg-card" data-depto={f.depto} style={{ padding: 14, marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 14.5 }}>{f.nombre}</span>
                <span style={{ fontSize: 12, color: "var(--text-faint)" }}>{f.clientes} clientes contactados</span>
              </div>
              <Precios cfg={cfg} regla={f.regla} />
              <div style={{ fontSize: 11, color: "var(--text-faint)", margin: "4px 0 2px" }}>Lo que se cobra hoy, en miles (TV hasta {cfg.umbralPulgadas}")</div>
              {f.lados.map((l) => (
                <div key={l.campo} data-lado={l.campo} data-estado={l.estado} style={{ borderTop: "1px solid var(--border)", marginTop: 10, paddingTop: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                    <b style={{ fontSize: 12.5 }}>{l.titulo}</b>
                    <ui.Badge text={ESTADOS[l.estado].texto} color={ESTADOS[l.estado].color} />
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.45 }}>{l.razon}</div>
                  {l.avance && (
                    <div style={{ height: 6, maxWidth: 260, background: "var(--panel-2)", borderRadius: 3, marginTop: 6 }}>
                      <div style={{ width: `${Math.min(100, (100 * l.avance.van) / l.avance.de)}%`, height: "100%", borderRadius: 3, background: "var(--accent)" }} />
                    </div>
                  )}
                  {l.cambio && <button className="amg-btn primary" style={{ marginTop: 8 }} disabled={busy} onClick={() => setConfirmar({ ficha: f, lado: l })}>{l.cambio.etiqueta}</button>}
                </div>
              ))}
            </div>
          ))}
          <details style={{ marginTop: 16 }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 600 }}>Cómo decide</summary>
            <ul style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.6 }}>
              <li>Sugiere <b>bajar</b> a los estratos 1 y 2 cuando compra menos del 15% y 20% o más dice «lo hago yo mismo».</li>
              <li>Sugiere <b>subir</b> 10% a los estratos 4 a 6 cuando compran al menos 5 puntos más que el estrato 3 del mismo departamento.</li>
              <li>Cuando un precio ya cambió, compara lo que gana Biver por cliente contactado <b>antes y después</b>, y descuenta la temporada con el estrato 3, que nunca cambia. Si gana 10% menos o peor, sugiere devolverlo.</li>
              <li>No opina con menos de {S.MIN_CLIENTES} clientes en el grupo. Con tan pocos clientes un mes bueno o malo pesa mucho: tómalo como una señal.</li>
              <li>Un cliente cuenta cuando su servicio fue hace {S.DIAS_MADURA} días o más. No entran Cundinamarca ni los particulares.</li>
            </ul>
          </details>
          <div className="amg-tv-tarifa-historial" style={{ marginTop: 16 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Cambios de tarifa</div>
            {historial.length ? (
              <div style={{ overflowX: "auto" }}>
                <table className="amg-table" style={{ fontSize: 12.5 }}>
                  <thead><tr><th>Fecha</th><th>Departamento</th><th>Cambio</th><th>Quién</th></tr></thead>
                  <tbody>{historial.map((c, i) => <tr key={i}><td className="amg-mono">{c.fecha}</td><td>{T.DEPTOS_TV[c.depto] || c.depto}</td><td>{S.describirCambio(c)}</td><td>{c.por || "-"}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>Sin cambios desde que empezó la tarifa por departamento (16 dic 2026).</div>}
          </div>
        </>
      )}
      {confirmar && (
        <ui.Modal title={`${confirmar.lado.cambio.etiqueta} · ${confirmar.ficha.nombre}`} onClose={() => !busy && setConfirmar(null)} width={580}
          footer={<><button className="amg-btn" disabled={busy} onClick={() => setConfirmar(null)}>Cancelar</button><button className="amg-btn primary amg-tv-tarifa-aplicar" disabled={busy} onClick={aplicar}>{busy ? "Aplicando..." : "Aplicar"}</button></>}>
          <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 14, lineHeight: 1.45 }}>{confirmar.lado.razon}</div>
          <label className="amg-label">Hoy se cobra</label>
          <Precios cfg={cfg} regla={confirmar.ficha.regla} />
          <label className="amg-label" style={{ marginTop: 14 }}>Se pasaría a cobrar</label>
          <Precios cfg={cfg} regla={{ ...confirmar.ficha.regla, [confirmar.lado.cambio.campo]: confirmar.lado.cambio.valor }} comparar={confirmar.ficha.regla} />
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 12 }}>En miles, TV hasta {cfg.umbralPulgadas}". El de más de {cfg.umbralPulgadas}" se mueve en el mismo porcentaje y {porcentajeBiver(confirmar.ficha.nombre, "9999-12-31") ? `el técnico recibe el ${100 - porcentajeBiver(confirmar.ficha.nombre, "9999-12-31")} % del precio` : "el técnico gana lo mismo"}. Aplica de inmediato a las cotizaciones nuevas; los precios ya acordados no cambian.</div>
        </ui.Modal>
      )}
    </div>
  );
}
