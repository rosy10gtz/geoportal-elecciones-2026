import { createHash } from "node:crypto";

export const COLORES_CONOCIDOS = {
  ADN: "#2563eb",
  Pachakutik: "#16a34a",
  PSC: "#eab308",
  "Centro Dem.": "#7c3aed",
  Avanza: "#ea580c",
  PSE: "#dc2626",
  "21 Enero": "#0891b2",
  "Unidad Popular": "#db2777",
  CREO: "#92400e",
  Crecer: "#65a30d",
  "Alianza Ciudadana": "#475569",
  Minga: "#0d9488",
  "Fuerza Ciudadana": "#78350f",
  Futuro: "#0284c7",
  "Conservador Carchi": "#1e293b",
  "La Provincia Marcha": "#0369a1",
  "Somos Semilla": "#15803d",
  "Frente Peninsular": "#0f766e",
  MOA: "#c2410c",
  "Juntos Transformación": "#a21caf",
  "Unidos Somos Más": "#1e40af",
};

export const REGLAS = [
  ["ACCION DEMOCRATICA", "ADN"],
  ["PACHAKUTIK", "Pachakutik"],
  ["SOCIAL CRISTIANO", "PSC"],
  ["CENTRO DEMOCRATICO", "Centro Dem."],
  ["AVANZA", "Avanza"],
  ["SOCIALISTA ECUATORIANO", "PSE"],
  ["21 DE ENERO", "21 Enero"],
  ["UNIDAD POPULAR", "Unidad Popular"],
  ["CREO", "CREO"],
  ["CRECER", "Crecer"],
  ["ALIANZA CIUDADANA", "Alianza Ciudadana"],
  ["MINGA", "Minga"],
  ["FUERZA CIUDADANA", "Fuerza Ciudadana"],
  ["SOCIAL CONSERVADOR DEL CARCHI", "Conservador Carchi"],
  ["MOVIMIENTO FUTURO", "Futuro"],
  ["JUNTOS POR LA TRANSFORMACION", "Juntos Transformación"],
  ["UNIDOS SOMOS MAS", "Unidos Somos Más"],
  ["FRENTE DE LUCHA PENINSULAR", "Frente Peninsular"],
  ["SOMOS SEMILLA", "Somos Semilla"],
  ["ORELLANENSE", "MOA"],
  ["LA PROVINCIA EN MARCHA", "La Provincia Marcha"],
  ["UNIDOS PARA PROGRESAR", "Unidos Progresar"],
];

function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function titulo(texto) {
  // Equivale a str.title() de Python: mayúscula tras cualquier carácter
  // que no sea letra (incluye puntos, paréntesis y signos).
  let salida = "";
  let anteriorEsLetra = false;
  for (const caracter of texto) {
    const esLetra = /\p{L}/u.test(caracter);
    salida += esLetra
      ? anteriorEsLetra
        ? caracter.toLocaleLowerCase("es")
        : caracter.toLocaleUpperCase("es")
      : caracter;
    anteriorEsLetra = esLetra;
  }
  return salida;
}

export function shortOrg(org) {
  const normalizado = normalizar(org);
  for (const [clave, etiqueta] of REGLAS) {
    if (normalizado.includes(clave)) return etiqueta;
  }
  let texto = String(org ?? "").replace(/^(MOVIMIENTO|PARTIDO|ALIANZA|FRENTE)\s+/i, "");
  texto = texto.split(",")[0];
  texto = texto.replace(/\s+/g, " ").trim();
  texto = titulo(texto);
  if (texto.length > 26) texto = texto.slice(0, 25).trimEnd() + "…";
  return texto || "Sin organización";
}

export function orgColor(org) {
  const etiqueta = shortOrg(org);
  if (COLORES_CONOCIDOS[etiqueta]) return COLORES_CONOCIDOS[etiqueta];
  if (etiqueta === "Otros") return "#94a3b8";
  const valor = org == null ? "None" : String(org);
  const hash = parseInt(createHash("md5").update(valor, "utf8").digest("hex").slice(0, 8), 16) % 360;
  return `hsl(${hash}, 62%, 42%)`;
}
