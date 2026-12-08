/**
 * La IA a veces envuelve el JSON pedido en prosa o en un bloque de código. Esto busca el primer objeto
 * JSON completo del texto y lo devuelve; si no hay ninguno válido, null. Sin dependencias.
 */
export function extractJson(text: string): unknown | null {
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    const end = matchingBrace(text, start);
    if (end === -1) return null;
    try {
      const value: unknown = JSON.parse(text.slice(start, end + 1));
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch {
      // no era JSON: se prueba desde la siguiente llave
    }
  }
  return null;
}

/** Posición de la llave que cierra la abierta en `start`, salteando las que están dentro de textos. */
function matchingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}
