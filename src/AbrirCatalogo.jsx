import { useEffect, useState } from "react";
import { catalogoVigente } from "./lib/tv/catalogoPdf";

// …/catalogo: lo abre el cliente desde WhatsApp, sin iniciar sesión, y va directo al PDF vigente.
export default function AbrirCatalogo() {
  const [url, setUrl] = useState("");
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    catalogoVigente().then((u) => { if (!u) { setFallo(true); return; } setUrl(u); window.location.replace(u); }).catch(() => setFallo(true));
  }, []);
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif", color: "#3b2f26", background: "#f5efe4" }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 20, marginBottom: 8 }}>Catálogo Biver</div>
        {fallo ? <div>No pudimos abrir el catálogo. Escríbenos por WhatsApp y te lo enviamos.</div>
          : <div>Abriendo el catálogo...{url && <> <a href={url}>Tocar aquí si no abre</a></>}</div>}
      </div>
    </div>
  );
}
