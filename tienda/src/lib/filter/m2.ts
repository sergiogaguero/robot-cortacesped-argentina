/** Lectura de los m² que escribe un cliente. Sin dependencias: se prueba con vitest. */

export type Alcance = "cesped" | "total" | "dudoso";

const NUM = String.raw`(?:\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)(?:\s*mil\b)?`;
const POR = String.raw`\s*(?:m|mts?|metros)?\.?\s*(?:x|por|\*)\s*`;
const CUADRADOS = String.raw`(?:m2|m²|mts?\.?\s*2|mts?²|mt2s?|mts?\.?\s*cuadrados|metros?\s*(?:cuadrados?|2)|m\s*cuadrados)`;
const CONSTRUIDO = String.raw`(?:casa|pileta|piscina|quincho|construcci[oó]n|galp[oó]n|garage|garaje|cochera|edificaci[oó]n|edificad\w*|construid\w*)`;
const CUBIERTOS = String.raw`(?:cubiertos?|construidos?|edificados?|de\s+casa|de\s+construcci[oó]n)`;
const CESPED = String.raw`(?:c[eé]sped|pasto|parque|jard[ií]n|verde|grama)`;
const MIN = 10;
const MAX = 1_000_000;

/** "1.500" → 1500 · "8,66" → 8.66 · "6 mil" → 6000 */
function numero(s: string): number {
  const mil = /mil/i.test(s);
  const n = s.replace(/\s*mil\b/i, "").trim();
  const v = /^\d{1,3}(\.\d{3})+$/.test(n) ? Number(n.replace(/\./g, "")) : Number(n.replace(",", "."));
  return mil ? v * 1000 : v;
}

export const m2Valido = (n: number | null): number | null => (n != null && Number.isFinite(n) && Math.round(n) >= MIN && n <= MAX ? Math.round(n) : null);

/** m² que figuran en el texto, o null si no se entiende con seguridad. No adivina: un número suelto dentro de una frase no alcanza. */
export function leerM2(texto: string): number | null {
  // Se saca lo construido con su medida ("una casa de 120 m2", "pileta de 8x4"): no es césped.
  const t = texto
    .toLowerCase()
    .replace(new RegExp(`${CONSTRUIDO}\\s*(?:que\\s+)?(?:es\\s+|tiene\\s+|mide\\s+|ocupa\\s+)?(?:de\\s+)?${NUM}(?:${POR}${NUM})?\\s*${CUADRADOS}?`, "g"), " ")
    .replace(new RegExp(`${NUM}\\s*${CUADRADOS}?\\s*${CUBIERTOS}`, "g"), " ")
    .replace(/24\s*x\s*7/g, " ");
  const todos = (re: string) => [...t.matchAll(new RegExp(re, "g"))];

  const rango = t.match(new RegExp(`entre\\s+(${NUM})\\s*(?:${CUADRADOS})?\\s*y\\s+(${NUM})`));
  if (rango && !/a[ñn]os|meses|d[ií]as|usd|d[oó]lares|pesos/.test(t)) return m2Valido(Math.max(numero(rango[1]!), numero(rango[2]!)));

  const cuadrados = todos(`(${NUM})\\s*${CUADRADOS}`).map((m) => numero(m[1]!));
  if (cuadrados.length > 1 && /lote|terreno|total|propiedad/.test(t)) {
    // "Un lote de 800 m2, 500 m2 de césped": no se suman. Si no se sabe cuál es el césped, lo resuelve la IA.
    const deCesped = todos(`(${NUM})\\s*${CUADRADOS}\\s*(?:son\\s+)?(?:de\\s+)?${CESPED}`);
    return deCesped.length === 1 ? m2Valido(numero(deCesped[0]![1]!)) : null;
  }
  if (cuadrados.length) return m2Valido(/\d\D{0,12}(?<!\p{L})[oa](?!\p{L})\s*\d|hasta/u.test(t) ? Math.max(...cuadrados) : cuadrados.reduce((a, b) => a + b, 0));

  const lados = todos(`(${NUM})${POR}(${NUM})`).map((m) => numero(m[1]!) * numero(m[2]!));
  if (lados.length) return m2Valido(lados.reduce((a, b) => a + b, 0));

  if (/hect[aá]reas?|\bhas?\b/.test(t)) {
    const H = String.raw`(?:hect[aá]reas?|has?\b)`;
    const fraccion = t.match(new RegExp(`(\\d)\\s*/\\s*(\\d)\\s*(?:de\\s+)?${H}`));
    if (fraccion) return m2Valido((Number(fraccion[1]) / Number(fraccion[2])) * 10000);
    if (new RegExp(`media\\s+${H}`).test(t)) return 5000;
    if (new RegExp(`cuarto\\s+de\\s+${H}`).test(t)) return 2500;
    const n = t.match(new RegExp(`(${NUM})\\s*${H}`));
    const enteras = n ? numero(n[1]!) : /\bdos\s+hect/.test(t) ? 2 : new RegExp(`(?:una?|de|la)\\s+${H}|^\\s*${H}`).test(t) ? 1 : null;
    return enteras == null ? null : m2Valido((enteras + (new RegExp(`${H}\\s+y\\s+media`).test(t) ? 0.5 : 0)) * 10000);
  }

  // "5000 metros de pasto" sí; "35 m de fondo" es un solo lado.
  const metros = todos(`(${NUM})\\s*(?:metros|mts?|m)\\b(?!\\s*(?:de\\s+)?(?:fondo|frente|largo|ancho|lado|alto|distancia))`);
  if (metros.length === 1 && !/fondo|de frente|de largo|de ancho|per[ií]metr|pendiente|desnivel|cable|ruta|(?<!\p{L})a\s+(?:unos\s+)?\d+\s*(?:m|mts?|metros)(?!\p{L})/u.test(t)) return m2Valido(numero(metros[0]![1]!));

  const solo = t.trim().match(new RegExp(`^(?:son|unos|aprox\\.?|mas o menos|más o menos|tengo)?\\s*(${NUM})\\s*(?:aprox\\.?|mas o menos|más o menos)?[.!]?$`));
  return solo ? m2Valido(numero(solo[1]!)) : null;
}

/** ¿El mensaje es la medida y poco más? "Hola, tengo 800 m2 de césped" sí; "precio del robot de 800 m2" no. */
function soloMedida(texto: string): boolean {
  const resto = texto
    .toLowerCase()
    .replace(new RegExp(`${NUM}|${CUADRADOS}|${CESPED}`, "g"), " ")
    .replace(/[^\p{L}]+/gu, " ")
    .replace(/(?<!\p{L})(?:hola|buenas?|buen|d[ií]as?|tardes|noches|tengo|son|es|unos|aprox|aproximadamente|m[aá]s|o|menos|de|y|x|por|para|un|una|mi|el|m|mts?|metros|cuadrados|entre|media|medio|cuarto|hect[aá]reas?|has?|terreno|lote|adelante|atr[aá]s|precio|gracias)(?!\p{L})/gu, " ");
  return !resto.trim();
}

/**
 * Une lo que leyó el código con lo que leyó la IA. Manda el código sobre el mensaje sin contestar, salvo que el cliente
 * nombre algo construido y la IA dé menos: ya lo restó. Si no coinciden, se toma la mayor y queda "dudoso".
 * Si la IA no vio una medida del terreno, la del código solo vale cuando el mensaje es únicamente la medida.
 */
export function resolverM2(o: { pendiente: string; /** De un mensaje ya contestado */ anterior: number | null; ia: number | null; alcance: Alcance }): { m2: number | null; alcance: Alcance } {
  const ia = m2Valido(o.ia);
  const leido = leerM2(o.pendiente);
  const referencia = leido ?? o.anterior;
  if (ia != null && referencia != null && ia < referencia && new RegExp(`${CONSTRUIDO}|${CUBIERTOS}`, "i").test(o.pendiente)) return { m2: ia, alcance: "cesped" };
  if (leido == null) return { m2: ia ?? o.anterior, alcance: o.alcance };
  if (ia == null) return { m2: soloMedida(o.pendiente) ? leido : o.anterior, alcance: o.alcance };
  if (ia === leido) return { m2: leido, alcance: o.alcance };
  return { m2: Math.max(leido, ia), alcance: "dudoso" };
}
