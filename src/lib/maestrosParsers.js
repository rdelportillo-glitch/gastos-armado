// Lectura de los Excel de maestros de Asignación (zonas, barrios, distancias, productos de armado).
// Funciones puras: reciben un libro de SheetJS y devuelven filas listas para Supabase + un reporte.
import * as XLSX from "xlsx";

const U = (v) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
const txt = (v) => (v === null || v === undefined ? "" : String(v)).replace(/ /g, " ").trim();
const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const x = Number(String(v).replace(",", "."));
  return Number.isFinite(x) ? x : null;
};
const int = (v) => { const x = num(v); return x === null ? null : Math.round(x); };
const validLL = (lat, lng) => lat !== null && lng !== null && lat > -5 && lat < 14 && lng > -80 && lng < -66;

// Hoja → objetos. Los encabezados se limpian de espacios (el Excel de distancias los trae con espacios).
function sheetObjects(wb, name) {
  const ws = wb.Sheets[name];
  if (!ws) return null;
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  if (!rows.length) return [];
  const head = rows[0].map((h) => txt(h));
  return rows.slice(1).filter((r) => r && r.some((c) => c !== null && c !== "")).map((r) => {
    const o = {};
    head.forEach((h, i) => { if (h) o[h] = r[i] ?? null; });
    return o;
  });
}

export function readWorkbook(arrayBuffer) {
  return XLSX.read(arrayBuffer, { type: "array", cellDates: true });
}

// "Distancia en Tiempo" viene mezclada: 24 / 55 son minutos y 1.06 / 2.18 son horas.minutos.
function travelMinutes(v) {
  const x = num(v);
  if (x === null) return null;
  if (x >= 10) return Math.round(x);
  const h = Math.floor(x);
  const m = Math.round((x - h) * 100);
  return h * 60 + m;
}

// ---------------------------------------------------------------------------
// Zonas equivalentes + barrios (+ distancias de municipios)
// ---------------------------------------------------------------------------
export function parseZonasBarrios(wbBarrios, wbDist) {
  const report = { warnings: [] };

  const abRows = sheetObjects(wbBarrios, "Abreviatura");
  const zRows = sheetObjects(wbBarrios, "Zonas Equivalentes");
  const bRows = sheetObjects(wbBarrios, "Barrios");
  if (!abRows || !zRows || !bRows) throw new Error("El archivo debe tener las hojas Barrios, Zonas Equivalentes y Abreviatura.");

  // Abreviaturas (departamentos/ciudades con su región)
  const abbreviations = [];
  const seenAb = new Set();
  abRows.forEach((r) => {
    const abbr = txt(r["Abreviatura"]);
    if (!abbr || seenAb.has(abbr)) return;
    seenAb.add(abbr);
    abbreviations.push({ abbr, name: txt(r["Nombre"]), region_id: int(r["ID Región"]), level: U(r["A nivel de"]) || "MUNICIPIO", dept_abbr: txt(r["Abreviatura del Dpto"]) || null });
  });
  const deptAbbrByName = {};
  abbreviations.filter((a) => a.level === "MUNICIPIO").forEach((a) => { deptAbbrByName[U(a.name)] = a.abbr; });

  // Zonas equivalentes (nombre único; si se repite, queda la primera)
  const zones = [];
  const zoneByName = new Map();
  let zonasRepetidas = 0, zonasSinCoordenadas = 0;
  zRows.forEach((r) => {
    const name = txt(r["ZONA EQUIVALENTE"]);
    if (!name) return;
    if (zoneByName.has(U(name))) { zonasRepetidas++; return; }
    let lat = num(r["Latitud"]), lng = num(r["Longitud"]);
    if (!validLL(lat, lng)) { lat = null; lng = null; zonasSinCoordenadas++; }
    const z = {
      name, latitude: lat, longitude: lng, zone_id: int(r["IDZona"]), cluster: int(r["Cluster"]), head: txt(r["Cabecera"]) || null,
      region: int(r["Región"]), compatibility: int(r["Z.Compatibilidad"]), danger: txt(r["Peligrosidad"]) || null,
      zone_type: U(r["Tipo de Zona Equivalente"]) || null, dept_abbr: txt(r["Abreviatura del Dpto"]) || null,
      distance_km: null, travel_time: null, viatico: null, distance_value: null,
    };
    zones.push(z);
    zoneByName.set(U(name), z);
  });
  report.zonas = zones.length; report.zonasRepetidas = zonasRepetidas; report.zonasSinCoordenadas = zonasSinCoordenadas;

  // Distancias de municipios → se pegan a la zona de tipo municipio
  report.distancias = 0; report.distanciasSinZona = [];
  if (wbDist) {
    const dRows = sheetObjects(wbDist, "Hoja1") || [];
    const munByKey = new Map();
    const byName = new Map();
    zones.filter((z) => z.zone_type === "MUNICIPIO").forEach((z) => {
      const base = U(z.name.replace(/^[A-Za-z]{2,4}\s*-\s*/, ""));
      munByKey.set(`${z.dept_abbr}|${base}`, z);
      byName.set(base, [...(byName.get(base) || []), z]);
    });
    dRows.forEach((r) => {
      const dep = U(r["DEPARTAMENTO"]), mun = U(r["MUNICIPIO"]);
      if (!dep || !mun) return;
      let z = munByKey.get(`${deptAbbrByName[dep]}|${mun}`);
      // El archivo de distancias trae algunos municipios con departamento equivocado (ej. Caucasia en Córdoba):
      // si el nombre del municipio es único entre todas las zonas, se usa igual.
      if (!z && byName.get(mun) && byName.get(mun).length === 1) z = byName.get(mun)[0];
      if (!z) { report.distanciasSinZona.push(`${txt(r["DEPARTAMENTO"])} · ${txt(r["MUNICIPIO"])}`); return; }
      z.distance_km = num(r["Distancia en Kilometros"]);
      z.travel_time = travelMinutes(r["Distancia en Tiempo"]);
      z.distance_value = num(r["Valor por distancia"]);
      const via = num(r["GASTO VIATICO"]); // en el archivo trae el texto "ENVIAR": solo se guarda si es un número
      if (via !== null) z.viatico = via;
      report.distancias++;
    });
  }

  // Barrios: la llave es región + ciudad + barrio (un mismo nombre puede existir en departamentos distintos)
  const neighborhoods = [];
  const seenKey = new Map();
  let exactRepeats = 0, conflicts = [], sinZona = [], sinRegion = 0;
  bRows.forEach((r) => {
    const city = txt(r["NOMBRE CIUDAD"]), barrio = txt(r["BARRIO"]), zoneName = txt(r["ZONA EQUIVALENTE"]);
    if (!city || !barrio) return;
    const z = zoneByName.get(U(zoneName));
    if (!z) { sinZona.push(`${city} · ${barrio} → ${zoneName || "(vacía)"}`); return; }
    // La región se toma de la zona: la columna REGIÓN de la hoja Barrios tiene errores
    // (ej. Cascajal de Bolívar aparece con región 6).
    const region = z.region !== null ? z.region : int(r["REGIÓN"]);
    if (region === null) { sinRegion++; return; }
    const key = `${region}|${U(city)}|${U(barrio)}`;
    if (seenKey.has(key)) {
      if (U(seenKey.get(key).zoneName) === U(zoneName)) exactRepeats++;
      else conflicts.push(`${city} · ${barrio}: ${seenKey.get(key).zoneName} / ${zoneName}`);
      return;
    }
    const row = { city, neighborhood: barrio, zoneName: z.name, region, zone_type: U(r["Tipo de Zona Equivalente"]) || null };
    seenKey.set(key, row);
    neighborhoods.push(row);
  });
  report.barrios = neighborhoods.length; report.barriosRepetidos = exactRepeats;
  report.barriosEnConflicto = conflicts; report.barriosSinZona = sinZona; report.barriosSinRegion = sinRegion;

  return { abbreviations, zones, neighborhoods, report };
}

// ---------------------------------------------------------------------------
// Productos de armado + complejidad por línea/sublínea
// ---------------------------------------------------------------------------
const capital = (s) => { const t = txt(s).toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };

// Columnas opcionales de la hoja de productos. Solo se escribe lo que el archivo trae: una columna que no está, o una celda vacía,
// deja el dato que ya tiene el producto (en uno nuevo queda sin dato; personas = 1).
const COLUMNAS_PRODUCTO = [
  { campo: "code2", columna: "CÓDIGO2", leer: (v) => txt(v) || null },
  { campo: "price_single", columna: "PRECIO ARMADO INDIVIDUAL", leer: num },
  { campo: "price_pair", columna: "PRECIO ARMADO ENTRE DOS", leer: num },
  { campo: "minutes", columna: "TIEMPOS", leer: (v) => int(v) || null },
  { campo: "supplier", columna: "PROVEEDOR", leer: (v) => txt(v) || null },
  { campo: "persons", columna: "# Personas Armado", leer: (v) => { const n = int(v); return n ? (n >= 2 ? 2 : 1) : null; } },
];
const ETIQUETA_CAMPO = { name: "nombre", code2: "código 2", price_single: "precio individual", price_pair: "precio entre dos", minutes: "tiempo", supplier: "proveedor", persons: "# de personas" };

const encabezados = (wb, name) => ((XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true })[0]) || []).map(txt);
const esHojaDeProductos = (wb, name) => { const h = encabezados(wb, name).map(U); return h.includes("CODIGO") && h.includes("PRODUCTO"); };

export function parseProductos(wb) {
  // La hoja "Productos" de la plantilla o, si el archivo no la tiene, la primera hoja con columnas CÓDIGO y PRODUCTO (ej. "Hoja1").
  const hojaProductos = wb.Sheets["Productos"] ? "Productos" : wb.SheetNames.find((n) => !["Complejidad", "Instrucciones"].includes(n) && esHojaDeProductos(wb, n));
  const cRows = sheetObjects(wb, "Complejidad");
  if (!hojaProductos && !cRows) throw new Error("El archivo debe tener una hoja de productos con las columnas CÓDIGO y PRODUCTO, y/o la hoja Complejidad.");
  if (hojaProductos && !esHojaDeProductos(wb, hojaProductos)) throw new Error(`La hoja ${hojaProductos} debe tener las columnas CÓDIGO y PRODUCTO.`);
  const report = { warnings: [] };

  // Encabezado real de cada columna (sin importar tildes ni mayúsculas).
  const head = hojaProductos ? encabezados(wb, hojaProductos) : [];
  const real = (columna) => head.find((h) => U(h) === U(columna));
  const colCodigo = real("CÓDIGO"), colNombre = real("PRODUCTO");
  const presentes = COLUMNAS_PRODUCTO.map((c) => ({ ...c, en: real(c.columna) })).filter((c) => c.en);

  const products = [];
  const porCodigo = new Map();
  const distintos = [];
  let repetidos = 0;
  const describir = (p) => `"${p.name}"${p.price_single != null ? ` $${p.price_single.toLocaleString("es-CO")}` : ""}`;
  (hojaProductos ? sheetObjects(wb, hojaProductos) : []).forEach((r) => {
    const code = txt(r[colCodigo]);
    const name = txt(r[colNombre]);
    if (!code || !name) return;
    const p = { code, name };
    presentes.forEach((c) => { const v = c.leer(r[c.en]); if (v !== null) p[c.campo] = v; });
    const primero = porCodigo.get(code);
    if (primero) {
      repetidos++;
      if (Object.keys(p).some((k) => p[k] !== primero[k])) distintos.push(`${code}: se toma ${describir(primero)} y se omite ${describir(p)}`);
      return;
    }
    porCodigo.set(code, p);
    products.push(p);
  });
  report.productos = products.length; report.productosRepetidos = repetidos; report.productosDistintos = distintos;
  report.columnas = hojaProductos ? ["PRODUCTO", ...presentes.map((c) => c.columna)] : [];
  report.columnasAusentes = hojaProductos ? COLUMNAS_PRODUCTO.filter((c) => !real(c.columna)).map((c) => ETIQUETA_CAMPO[c.campo]) : [];

  const complexity = [];
  const seenC = new Set();
  let cRepetidas = 0, cInvalidas = [];
  (cRows || []).forEach((r) => {
    const line = txt(r["Linea"]), subline = txt(r["Sub Linea"]);
    if (!line || !subline) return;
    const comp = capital(r["Complejidad"]);
    if (!["Baja", "Media", "Alta"].includes(comp)) { cInvalidas.push(`${line} · ${subline}: "${txt(r["Complejidad"])}"`); return; }
    const key = `${U(line)}|${U(subline)}`;
    if (seenC.has(key)) { cRepetidas++; return; }
    seenC.add(key);
    complexity.push({ line, subline, complexity: comp, embeddable: U(r["Empotrable"]) === "SI" });
  });
  report.complejidad = complexity.length; report.complejidadRepetida = cRepetidas; report.complejidadInvalida = cInvalidas;

  return { products, complexity, report };
}

// Qué va a pasar al importar, comparando con lo que ya hay en el maestro: cuántos son nuevos, cuántos cambian y en qué.
export function compararProductos(products, existentes) {
  const actual = new Map(existentes.map((e) => [e.code, e]));
  const igual = (a, b) => (typeof b === "number" ? a !== null && a !== undefined && Number(a) === b : String(a ?? "") === String(b));
  const ver = (v) => (v === null || v === undefined || v === "" ? "(vacío)" : typeof v === "number" ? v.toLocaleString("es-CO") : String(v));
  const res = { nuevos: [], nuevosSinTiempo: 0, conCambios: 0, sinCambios: 0, porCampo: {}, cambios: [] };
  products.forEach((p) => {
    const e = actual.get(p.code);
    if (!e) {
      res.nuevos.push(`${p.code} · ${p.name}`);
      if (!p.minutes) res.nuevosSinTiempo++;
      return;
    }
    const campos = Object.keys(p).filter((k) => k !== "code" && !igual(e[k], p[k]));
    if (!campos.length) { res.sinCambios++; return; }
    res.conCambios++;
    campos.forEach((k) => { res.porCampo[ETIQUETA_CAMPO[k]] = (res.porCampo[ETIQUETA_CAMPO[k]] || 0) + 1; });
    res.cambios.push(`${p.code} · ${campos.map((k) => `${ETIQUETA_CAMPO[k]}: ${ver(e[k])} → ${ver(p[k])}`).join(" · ")}`);
  });
  return res;
}
