import { useState } from "react";

// Guion de apoyo para una llamada al cliente (Instalación de TV y Monitoreos → Auditorías). Elegir lo que responde el cliente marca el resultado.
// ramas: [{ resultado, boton, preguntas, aviso?, cierre?, anote }]
export default function GuionLlamada({ saludo, tono, ramas, resultado, onResultado, inicial }) {
  const [abierto, setAbierto] = useState(inicial);
  const rama = ramas.find((r) => r.resultado === resultado);
  return (
    <div className="amg-guion-aud" style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 14, fontSize: 13, lineHeight: 1.6, background: "var(--panel-2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <b>Guion de la llamada</b>
        <button type="button" className="amg-btn ghost" style={{ padding: "1px 8px", fontSize: 11.5 }} onClick={() => setAbierto(!abierto)}>{abierto ? "Ocultar" : "Mostrar"}</button>
      </div>
      {abierto && (
        <>
          <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>{tono}</div>
          <div style={{ fontWeight: 600 }}>1 · Saludo</div>
          <div style={{ marginBottom: 8 }}>{saludo}</div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>2 · ¿Qué responde el cliente?</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {ramas.map((r) => <button type="button" key={r.resultado} className={`amg-btn ${resultado === r.resultado ? "primary" : ""}`} style={{ padding: "3px 10px", fontSize: 12 }} title={`Resultado: ${r.resultado}`} onClick={() => onResultado(r.resultado)}>{r.boton}</button>)}
          </div>
          {rama && (
            <div style={{ marginTop: 8 }}>
              {rama.preguntas.length > 0 && <><div style={{ fontWeight: 600 }}>3 · Siga preguntando</div>
                <ul style={{ margin: "4px 0 6px", paddingLeft: 18 }}>{rama.preguntas.map((p) => <li key={p}>{p}</li>)}</ul></>}
              {rama.aviso && <div className="amg-alert warn amg-aviso-guion" style={{ display: "block", marginBottom: 6 }}><b>Coméntele al cliente:</b> {rama.aviso}</div>}
              {rama.cierre && <div style={{ marginBottom: 6 }}><b>Despedida:</b> {rama.cierre}</div>}
              <div style={{ fontSize: 12, color: "var(--accent)" }}>{rama.anote}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
