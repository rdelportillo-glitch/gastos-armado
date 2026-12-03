// Archivo de colaboradores (Excel) → contacto de emergencia y fecha de nacimiento de Personal.
// Cada fila se homologa con una persona de la plataforma. Sin dependencias, para poder probarlo aparte.
// Los datos viajan del Excel directo a la base: no se guardan en el código ni en el repositorio.

const limpio = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const plano = (s) => limpio(String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/_/g, " ")).toUpperCase();
const digitos = (s) => String(s ?? "").replace(/\D/g, "");

export const PARENTESCOS = ["Madre", "Padre", "Esposa", "Esposo", "Cónyuge / Pareja", "Pareja", "Compañera", "Compañero", "Hermana", "Hermano", "Hija", "Hijo", "Novia", "Novio", "Amiga", "Amigo"];
const SINONIMOS = { MAMA: "Madre", PAPA: "Padre", "MI PAREJA": "Pareja", CONYUGE: "Cónyuge / Pareja", CONYUGUE: "Cónyuge / Pareja", "ESPOSO/A": "Esposo/a", "COMPANERA SENTIMENTAL": "Compañera sentimental" };
// "MADRE", "Papá", "Conyugue" → una sola forma de escribirlo; lo que no se reconoce queda como se escribió.
export function parentescoLimpio(v) {
  const k = plano(v);
  if (!k) return "";
  const conocido = PARENTESCOS.find((p) => plano(p) === k);
  if (conocido) return conocido;
  if (SINONIMOS[k]) return SINONIMOS[k];
  const s = limpio(v).toLowerCase();
  return s[0].toUpperCase() + s.slice(1);
}

// "1985-06-14", "14/06/1985" o número de serie de Excel → "1985-06-14". null si no es una fecha creíble de nacimiento.
export function fechaNacimiento(v) {
  let y, m, d;
  if (typeof v === "number") { const x = new Date(Math.round((v - 25569) * 86400000)); y = x.getUTCFullYear(); m = x.getUTCMonth() + 1; d = x.getUTCDate(); }
  else {
    const s = limpio(v);
    let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (r) [y, m, d] = [r[1], r[2], r[3]].map(Number);
    else { r = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); if (!r) return null; [d, m, y] = [r[1], r[2], r[3]].map(Number); }
  }
  const x = new Date(Date.UTC(y, m - 1, d));
  if (y < 1930 || y > new Date().getFullYear() - 14 || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const COLUMNAS = {
  id: ["ID"], nombre: ["NOMBRE", "NOMBRE COMPLETO"], cedula: ["CEDULA", "DOCUMENTO"], nacimiento: ["FECHA DE NACIMIENTO", "FECHA NACIMIENTO"],
  contacto: ["CONTACTO DE EMERGENCIA", "NOMBRE FAMILIAR"], parentesco: ["PARENTESCO"], telefono: ["TELEFONO DE EMERGENCIA", "TELEFONO FAMILIAR"],
};

// aoa: la hoja como arreglo de arreglos (sheet_to_json con header: 1 y raw: true). Las columnas se ubican por su título.
export function leerColaboradores(aoa) {
  const cab = ((aoa || [])[0] || []).map(plano);
  const col = Object.fromEntries(Object.entries(COLUMNAS).map(([k, nombres]) => [k, cab.findIndex((h) => nombres.includes(h))]));
  if (col.nombre < 0 || (col.contacto < 0 && col.telefono < 0 && col.nacimiento < 0)) throw new Error("No encuentro las columnas Nombre y Contacto de emergencia / Teléfono de emergencia / Fecha de nacimiento en la primera hoja.");
  const dato = (r, k) => (col[k] < 0 ? "" : r[col[k]] ?? "");
  return aoa.slice(1).map((r, i) => {
    const nacimiento = fechaNacimiento(dato(r, "nacimiento"));
    return {
      fila: i + 2, id: limpio(dato(r, "id")), nombre: limpio(dato(r, "nombre")), cedula: digitos(dato(r, "cedula")),
      familyContactName: limpio(dato(r, "contacto")), familyContactRelationship: parentescoLimpio(dato(r, "parentesco")), familyContactPhone: digitos(dato(r, "telefono")),
      birthDate: nacimiento || "", fechaRara: !nacimiento && limpio(dato(r, "nacimiento")) !== "",
    };
  }).filter((f) => f.nombre);
}

const RELLENO = new Set(["DE", "DEL", "LA", "LOS", "LAS", "Y"]);
const palabras = (s) => plano(s).split(" ").filter((p) => p && !RELLENO.has(p));
// La misma palabra escrita distinto: Z/S, letras dobles o una letra de más o cambiada (MANJARES / MANJARREZ, HAMINTO / HAMINTON). MARIA y MARIO no son la misma.
const suena = (s) => s.replace(/Z/g, "S").replace(/(.)\1+/g, "$1");
const casiIgual = (a, b) => {
  const x = suena(a), y = suena(b);
  if (x === y) return true;
  const [c, l] = x.length <= y.length ? [x, y] : [y, x];
  if (c.length < 5 || l.length - c.length > 1) return false;
  let i = 0;
  while (i < c.length && c[i] === l[i]) i++;
  if (c.length === l.length) return c.slice(i + 1) === l.slice(i + 1) && !(i === c.length - 1 && /^(AO|OA)$/.test(c[i] + l[i]));
  return c.slice(i) === l.slice(i + 1) && !(i === c.length && /[AO]/.test(l[i]));
};
const comunes = (a, b) => a.filter((p) => b.some((q) => casiIgual(p, q))).length;

// Para cada fila: { tecnicoId, por, sugerido }. Se homologa solo cuando no hay duda: documento, ID de la APP Biver, nombre igual, o un nombre contenido en el otro.
// Compartir apenas dos palabras (p. ej. los dos nombres de pila) queda como sugerencia para elegir a mano. Cada persona se asigna a una sola fila.
export function homologar(filas, tecnicos) {
  const repetida = new Set(filas.map((f) => f.cedula).filter((c, i, a) => c && a.indexOf(c) !== i));
  const res = filas.map(() => ({ tecnicoId: "", por: "", sugerido: "" }));
  const usados = new Set();
  const pasada = (por, candidatos) => filas.forEach((f, i) => {
    if (res[i].tecnicoId) return;
    const c = candidatos(f).filter((t) => !usados.has(t.id));
    const activos = c.filter((t) => t.status === "Activo");
    const uno = c.length === 1 ? c[0] : activos.length === 1 ? activos[0] : null;
    if (uno) { res[i] = { tecnicoId: uno.id, por, sugerido: "" }; usados.add(uno.id); }
  });
  pasada("documento", (f) => (f.cedula && !repetida.has(f.cedula) ? tecnicos.filter((t) => digitos(t.document) === f.cedula) : []));
  pasada("ID APP Biver", (f) => (f.id ? tecnicos.filter((t) => plano(t.appBiverId) === plano(f.id)) : []));
  pasada("nombre", (f) => tecnicos.filter((t) => plano(t.name) === plano(f.nombre)));
  pasada("nombre parecido", (f) => {
    const a = palabras(f.nombre);
    return tecnicos.filter((t) => { const b = palabras(t.name), n = Math.min(a.length, b.length); return n >= 2 && comunes(n === a.length ? a : b, n === a.length ? b : a) === n; });
  });
  filas.forEach((f, i) => {
    if (res[i].tecnicoId) return;
    const a = palabras(f.nombre);
    const puntos = tecnicos.filter((t) => !usados.has(t.id)).map((t) => ({ t, n: comunes(a, palabras(t.name)) })).filter((x) => x.n >= 2).sort((x, y) => y.n - x.n);
    if (puntos.length) res[i].sugerido = puntos[0].t.id;
  });
  return res;
}

export const CAMPOS_CONTACTO = [
  ["familyContactName", "Nombre del familiar"], ["familyContactRelationship", "Parentesco"], ["familyContactPhone", "Teléfono del familiar"], ["birthDate", "Fecha de nacimiento"],
];

// Qué cambiaría en la persona: llena (hoy vacío) y distinto (ya tiene otro valor; solo se reemplaza si se pide).
export function cambiosDe(fila, tecnico) {
  const llena = [], distinto = [];
  CAMPOS_CONTACTO.forEach(([k, label]) => {
    const nuevo = fila[k], actual = limpio(tecnico[k]);
    if (!nuevo) return;
    if (!actual) return llena.push([k, label, nuevo, actual]);
    const igual = k === "familyContactPhone" ? digitos(actual) === nuevo : k === "birthDate" ? actual.slice(0, 10) === nuevo : plano(actual) === plano(nuevo);
    if (!igual) distinto.push([k, label, nuevo, actual]);
  });
  return { llena, distinto };
}
