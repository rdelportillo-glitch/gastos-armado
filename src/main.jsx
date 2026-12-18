import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import AbrirCatalogo from "./AbrirCatalogo.jsx";

// …/catalogo es público y no pasa por el inicio de sesión.
const Pagina = /^\/catalogo\/?$/.test(window.location.pathname) ? AbrirCatalogo : App;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Pagina />
  </React.StrictMode>
);
