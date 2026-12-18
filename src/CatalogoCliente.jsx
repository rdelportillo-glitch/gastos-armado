import { useEffect, useState } from "react";
import { Download, ExternalLink, Send, Copy, Check, AlertTriangle, Share2, FileText } from "lucide-react";
import { loadTvConfig } from "./lib/tv/tvData";
import { urlCatalogo, enlaceCatalogo, NOMBRE_DESCARGA } from "./lib/tv/catalogoPdf";
import { telefonoWsp, urlWsp } from "./lib/whatsapp";

/* ============================================================================
   CATÁLOGO PARA EL CLIENTE
   El PDF que el administrador sube en Maestros → Instalación de TV, a la mano de quien vende (técnicos incluidos): verlo, descargarlo,
   copiar el enlace o mandarlo por WhatsApp al cliente. El enlace es público: el cliente lo abre sin iniciar sesión.
   En el celular, «Enviar el PDF» abre el menú de compartir del teléfono con el archivo adjunto (WhatsApp incluido).
============================================================================ */

const mensajePorDefecto = (cliente, url) => `Hola${cliente ? ` ${cliente}` : ""}, le comparto el catálogo de productos y servicios de Biver: ${url}`;
const fechaCorta = (iso) => { try { return new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch (e) { return ""; } };

export default function CatalogoCliente() {
  const [cfg, setCfg] = useState(null);
  const [error, setError] = useState("");
  const [cliente, setCliente] = useState("");
  const [telefono, setTelefono] = useState("");
  const [editado, setEditado] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [archivo, setArchivo] = useState(null); // el PDF ya descargado, listo para compartir como archivo (solo si el equipo lo permite)
  const [aviso, setAviso] = useState("");

  useEffect(() => { loadTvConfig().then(setCfg).catch((e) => setError(`No se pudo leer el catálogo: ${e.message}`)); }, []);
  const catalogo = cfg && cfg.catalogo;
  const url = urlCatalogo(catalogo);
  const urlDescarga = urlCatalogo(catalogo, true);
  const corto = enlaceCatalogo(catalogo); // el que se envía

  // Para compartir el archivo (no solo el enlace) el navegador exige que el menú de compartir se abra justo al pulsar: por eso el PDF se baja antes.
  useEffect(() => {
    setArchivo(null);
    if (!url || typeof navigator === "undefined" || typeof navigator.canShare !== "function" || typeof File === "undefined") return undefined;
    let vivo = true;
    fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("sin archivo")))).then((b) => {
      const f = new File([b], NOMBRE_DESCARGA, { type: "application/pdf" });
      if (vivo && navigator.canShare({ files: [f] })) setArchivo(f);
    }).catch(() => { /* sin compartir archivo: quedan el enlace y la descarga */ });
    return () => { vivo = false; };
  }, [url]);

  const texto = editado === null ? mensajePorDefecto(cliente.trim(), corto) : editado;
  const numero = telefonoWsp(telefono);
  const telefonoMal = !!telefono.trim() && !numero;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(corto); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch (e) { setAviso("No se pudo copiar. Mantenga pulsado el enlace de abajo para copiarlo."); }
  };
  const enviarArchivo = async () => {
    setAviso("");
    try { await navigator.share({ files: [archivo], text: `Catálogo de productos y servicios de Biver${cliente.trim() ? ` para ${cliente.trim()}` : ""}` }); }
    catch (e) { if (e && e.name !== "AbortError") setAviso("No se pudo abrir el menú de compartir. Use «Enviar por WhatsApp» (con el enlace) o descargue el PDF."); }
  };

  if (error) return <div className="amg-alert danger"><AlertTriangle size={14} /> {error}</div>;
  if (!cfg) return <div style={{ color: "var(--text-faint)" }}>Cargando...</div>;
  if (!url) return <div className="amg-card" style={{ padding: 16, fontSize: 13, color: "var(--text-dim)" }}>Todavía no hay catálogo cargado. Lo sube el administrador en Maestros → Instalación de TV.</div>;

  return (
    <div style={{ maxWidth: 760 }}>
      <div className="amg-card" style={{ padding: 16, marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <FileText size={22} color="var(--accent)" />
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontWeight: 600 }}>Catálogo de productos y servicios</div>
            <div style={{ fontSize: 12, color: "var(--text-faint)" }}>{catalogo.nombre || NOMBRE_DESCARGA}{catalogo.subido ? ` · actualizado el ${fechaCorta(catalogo.subido)}` : ""}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <a className="amg-btn primary amg-catalogo-ver" style={{ textDecoration: "none" }} href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Ver catálogo</a>
          <a className="amg-btn amg-catalogo-descargar" style={{ textDecoration: "none" }} href={urlDescarga} target="_blank" rel="noreferrer"><Download size={14} /> Descargar PDF</a>
          <button type="button" className="amg-btn amg-catalogo-copiar" onClick={copiar}>{copiado ? <Check size={14} /> : <Copy size={14} />} {copiado ? "Enlace copiado" : "Copiar enlace"}</button>
        </div>
      </div>

      <div className="amg-card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Enviar al cliente por WhatsApp</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 12 }}>
          <div><label className="amg-label">Nombre del cliente (opcional)</label><input className="amg-input amg-catalogo-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} /></div>
          <div><label className="amg-label">Celular del cliente (opcional)</label>
            <input className="amg-input amg-catalogo-celular" inputMode="tel" placeholder="300 123 4567" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            {telefonoMal && <div style={{ fontSize: 11.5, color: "var(--red)", marginTop: 3 }}>Escriba un celular de 10 dígitos.</div>}
          </div>
        </div>
        <label className="amg-label">Mensaje</label>
        <textarea className="amg-textarea amg-catalogo-mensaje" rows={4} style={{ width: "100%", fontSize: 13 }} value={texto} onChange={(e) => setEditado(e.target.value)} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {telefonoMal
            ? <button type="button" className="amg-btn primary" disabled><Send size={14} /> Enviar por WhatsApp</button>
            : <a className="amg-btn primary amg-catalogo-wsp" style={{ textDecoration: "none" }} href={numero ? urlWsp(numero, texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Send size={14} /> Enviar por WhatsApp</a>}
          {archivo && <button type="button" className="amg-btn amg-catalogo-archivo" onClick={enviarArchivo}><Share2 size={14} /> Enviar el PDF</button>}
          {editado !== null && <button type="button" className="amg-btn ghost" onClick={() => setEditado(null)}>Restablecer mensaje</button>}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginTop: 8, lineHeight: 1.5 }}>
          Con el celular escrito, WhatsApp abre el chat de ese cliente con el mensaje listo; sin celular, deja elegir el contacto. El mensaje lleva el enlace del catálogo, que el cliente abre sin iniciar sesión.
          {archivo ? " «Enviar el PDF» abre el menú de compartir del teléfono con el archivo adjunto: elija WhatsApp y el cliente." : " Si prefiere mandar el archivo, descargue el PDF y adjúntelo en el chat."}
        </div>
        {aviso && <div className="amg-alert warn" style={{ marginTop: 10 }}><AlertTriangle size={14} /> {aviso}</div>}
      </div>
    </div>
  );
}
