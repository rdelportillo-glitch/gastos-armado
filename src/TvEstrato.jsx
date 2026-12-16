import { useEffect, useState } from "react";
import * as T from "./lib/tv/tvData";

// Estrato con el que se cotiza la instalación de TV. Una oferta que ya tiene valor acordado conserva el suyo (fijo);
// las demás toman el del barrio, por su zona equivalente, ajustado por la regla de su departamento (Maestros → Instalación de TV).
// `barrio` es el estrato real; `estrato` es con el que se cobra (null = tarifa base).
export function useEstrato(zona, offer, departamento, cfg) {
  const fijo = !!offer && Number(offer.valor_total) > 0;
  const regla = T.reglaDepto(cfg, departamento);
  const excluido = !fijo && !regla.baja && !regla.tope;
  const [r, setR] = useState({ zona: null, estrato: null, error: "" });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (fijo || excluido || !zona) return undefined;
    let vivo = true;
    T.estratoDeZona(zona).then(
      (estrato) => { if (vivo) setR({ zona, estrato, error: "" }); },
      (e) => { if (vivo) setR({ zona, estrato: null, error: e.message }); },
    );
    return () => { vivo = false; };
  }, [zona, fijo, excluido, intento]);
  if (fijo) return { fijo, estrato: offer.estrato || null, cargando: false, error: "" };
  if (excluido) return { fijo, excluido, estrato: null, cargando: false, error: "" };
  if (!zona) return { fijo, estrato: null, cargando: false, error: "" };
  const listo = r.zona === zona;
  const barrio = listo ? r.estrato : null;
  return { fijo, barrio, estrato: T.estratoQueSeCobra(regla, barrio), cargando: !listo, error: listo ? r.error : "", reintentar: () => { setR({ zona: null, estrato: null, error: "" }); setIntento((n) => n + 1); } };
}

// Por qué todavía no se puede guardar un valor ("" si se puede).
export const avisoEstrato = (est) => (est.cargando ? "Espera un momento: se está consultando el estrato del barrio para calcular la tarifa." : est.error ? `No se pudo consultar el estrato del barrio (${est.error}). Toca Reintentar antes de guardar, para no cobrar una tarifa equivocada.` : "");

export function TarifaEstrato({ est, cfg, style }) {
  const tarifas = <>hasta {cfg.umbralPulgadas}" <b>{T.fmtCOP(cfg.valorMenor)}</b> · más de {cfg.umbralPulgadas}" <b>{T.fmtCOP(cfg.valorMayor)}</b></>;
  let texto;
  if (est.cargando) texto = "Consultando el estrato del barrio...";
  else if (est.error) texto = <>No se pudo consultar el estrato del barrio. <button type="button" className="amg-btn" style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={est.reintentar}>Reintentar</button></>;
  else if (!est.fijo && est.barrio && est.barrio !== 3 && est.barrio !== est.estrato) texto = <><b>Estrato {est.barrio}</b> · en este departamento {est.estrato ? <>se cobra como estrato {est.estrato}</> : "se cobra la tarifa base"} · {tarifas}</>;
  else if (est.estrato) texto = <><b>Estrato {est.estrato}</b> · {tarifas}{est.fijo ? <span style={{ color: "var(--text-faint)" }}> (la de cuando se acordó)</span> : null}</>;
  else if (est.fijo) texto = <>Esta oferta ya tenía valor acordado: conserva la <b>tarifa base</b>.</>;
  else if (est.excluido) texto = <><b>Sin tarifa por estrato en este departamento</b>: tarifa base · {tarifas}</>;
  else texto = <><b>Barrio sin estrato</b>: tarifa base · {tarifas}</>;
  return <div className="amg-tv-estrato" style={{ fontSize: 12.5, padding: "6px 10px", borderRadius: 6, background: "var(--panel-2)", border: "1px solid var(--border)", ...style }}>{texto}</div>;
}
