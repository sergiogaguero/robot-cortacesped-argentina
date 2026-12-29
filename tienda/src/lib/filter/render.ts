import type { Texto } from "./decide";
import { TEXTO_AYUDA } from "./defaults";
import type { Elegida } from "./models";

/** Arma los mensajes con los textos de la tienda y controla que no salga nada inventado. Funciones puras. */

export type DatosTexto = {
  nombre: string | null;
  saludo: string;
  m2: number | null;
  oferta: Elegida | null;
  chico: Elegida | null;
  /** El precio en pesos ya formateado, si la tienda lo muestra */
  pesos: { oferta: string | null; chico: string | null };
  /** Lo único que escribe la IA */
  respuesta: string | null;
  whatsapp: string;
  /** Direcciones que pueden salir en un link */
  sitios: string[];
  /** Último mensaje que mandamos, para no repetirlo */
  anterior: string | null;
};

const VARIABLES = ["nombre", "saludo", "m2", "modelo", "m2_max", "precio", "detalle", "link", "chico", "chico_m2", "precio_chico", "respuesta", "whatsapp"];
const OBLIGATORIAS: Partial<Record<Texto, string[]>> = { precio: ["modelo", "precio"], respuesta: ["respuesta"], mas_chico: ["chico", "precio_chico"] };
export const MAX_RESPUESTA = 400;

export const miles = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
const conPesos = (o: Elegida, pesos: string | null) => `US$ ${miles(o.precio)}${pesos ? ` (≈ ${pesos})` : ""}`;

/** Un nombre de pila que se pueda usar en un saludo; si no parece un nombre, null. */
export function nombreDePila(nombre: string | null): string | null {
  const n = nombre?.trim().split(/\s+/)[0] ?? "";
  return /^\p{Lu}?[\p{Ll}\p{Lu}'’-]{1,19}$/u.test(n) && n.length > 1 ? n : null;
}

export function saludoPorHora(ahora: Date): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hourCycle: "h23" }).format(ahora));
  return h >= 5 && h < 13 ? "buen día" : h >= 13 && h < 20 ? "buenas tardes" : "buenas noches";
}

/** Un mensaje por texto; una línea en blanco lo parte en dos. */
export function armar(textos: Texto[], d: DatosTexto, plantillas: Record<Texto, string>): string[] {
  const v: Record<string, string | null> = {
    nombre: nombreDePila(d.nombre) ?? "",
    saludo: d.saludo,
    m2: d.m2 == null ? null : miles(d.m2),
    modelo: d.oferta?.nombre ?? null,
    m2_max: d.oferta ? miles(d.oferta.hastaM2) : null,
    precio: d.oferta ? conPesos(d.oferta, d.pesos.oferta) : null,
    detalle: d.oferta?.detalle ?? "",
    link: d.oferta?.url ?? null,
    chico: d.chico?.nombre ?? null,
    chico_m2: d.chico ? miles(d.chico.hastaM2) : null,
    precio_chico: d.chico ? conPesos(d.chico, d.pesos.chico) : null,
    respuesta: d.respuesta,
    whatsapp: d.whatsapp ? `+${d.whatsapp}` : null,
  };
  return textos
    .flatMap((t) => plantillas[t].split(/\n\s*\n/))
    // Lo que no se pudo completar queda entre llaves, y `controlar` lo frena.
    .map((s) => s.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m).replace(/[ \t]+([.,!?])/g, "$1").replace(/[ \t]{2,}/g, " ").trim())
    .filter(Boolean);
}

/** Primer problema en los textos que carga un administrador, o null. */
export function errorEnTextos(p: Record<Texto, string>): string | null {
  for (const t of Object.keys(p) as Texto[]) {
    if (!p[t].trim()) return `“${TEXTO_AYUDA[t]}” está vacío`;
    const mala = [...p[t].matchAll(/\{([^}]*)\}/g)].find((m) => !VARIABLES.includes(m[1]!));
    if (mala) return `“${TEXTO_AYUDA[t]}” usa ${mala[0]}, que no existe`;
    const falta = OBLIGATORIAS[t]?.find((k) => !p[t].includes(`{${k}}`));
    if (falta) return `A “${TEXTO_AYUDA[t]}” le falta {${falta}}`;
  }
  return null;
}

const digitos = (s: string) => s.replace(/\D/g, "");
const plano = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Último control antes de proponer. Si algo no cierra, el mensaje no se usa. */
export function controlar(mensajes: string[], d: DatosTexto): { ok: true } | { ok: false; motivo: string } {
  const no = (motivo: string) => ({ ok: false as const, motivo });
  const usd = [d.oferta, d.chico].filter((o): o is Elegida => o != null).map((o) => digitos(miles(o.precio)));
  const ars = [d.pesos.oferta, d.pesos.chico].filter((p): p is string => p != null).map(digitos);
  if (!mensajes.length) return no("no hay texto");
  // Se envía todo en un solo mensaje, y Meta acepta hasta 1000 caracteres.
  if (mensajes.join("\n\n").length > 1000) return no("es demasiado largo");
  for (const m of mensajes) {
    if (!m.trim()) return no("hay un mensaje vacío");
    if (/[[\]{}]|\bundefined\b|\bnull\b|\bNaN\b/.test(m)) return no("quedó algo sin completar");
    if (d.anterior && plano(m) === plano(d.anterior)) return no("repite el último mensaje");

    for (const [url] of m.matchAll(/(?:https?:\/\/|www\.)\S+/gi)) {
      if (url.includes("?") || !d.sitios.some((s) => url === s || url.startsWith(`${s.replace(/\/$/, "")}/`))) return no("tiene un link que no es de la tienda");
    }
    let resto = m.replace(/(?:https?:\/\/|www\.)\S+/gi, " ");
    const importe = (re: RegExp, validos: string[]) => {
      let bien = true;
      resto = resto.replace(re, (_t, n: string) => {
        if (!validos.includes(digitos(n))) bien = false;
        return " ";
      });
      return bien;
    };
    const N = String.raw`(\d[\d.,]*\d|\d)`;
    if (!importe(new RegExp(String.raw`(?:US\$|U\$S|USD)\s*${N}`, "gi"), usd)) return no("el precio no es el del catálogo");
    if (!importe(new RegExp(String.raw`${N}\s*(?:usd|d[oó]lares|u\$s)`, "gi"), usd)) return no("el precio no es el del catálogo");
    if (!importe(new RegExp(String.raw`\$\s*${N}`, "g"), ars)) return no("el precio en pesos no es el del catálogo");
    if (!importe(new RegExp(String.raw`${N}\s*(?:mil\s+)?pesos`, "gi"), ars)) return no("el precio en pesos no es el del catálogo");
    for (const [tel] of resto.matchAll(/\+?\d[\d\s().-]{6,}\d/g)) {
      const t = digitos(tel);
      if (t.length >= 8 && (!d.whatsapp || !digitos(d.whatsapp).endsWith(t.slice(-10)) || t.length < 10)) return no("tiene un teléfono que no es el de la tienda");
    }
  }
  if (d.respuesta) {
    if (d.respuesta.length > MAX_RESPUESTA) return no("la respuesta de la IA es demasiado larga");
    if (/\$|\busd\b|d[oó]lares|\bpesos\b/i.test(d.respuesta)) return no("la IA habló de precios");
    if (/@|(?<!\p{L})[\w-]+\.(?:com|ar|net|org|me|shop|store|io|app|co|info|site|online|link|ly)(?![\p{L}\d])/iu.test(d.respuesta)) return no("la IA puso un link o una cuenta");
    if (/descuento|rebaja|promo|gratis|sin cargo|(?<!\p{L})(?:mil|lucas|palos|millones)(?!\p{L})/iu.test(d.respuesta)) return no("la IA habló de precios");
    if (/\d[\d.,]*\d{2}(?!\d)(?!\s*(?:m2|m²|mts?|metros|mm|cm|min|minutos|horas))/i.test(d.respuesta)) return no("la IA puso un número que no se puede controlar");
    if (/garant[ií]a/i.test(d.respuesta) && /\d|\b(un|dos|tres)\s+a[ñn]os?\b/i.test(d.respuesta)) return no("la IA dio un plazo de garantía");
  }
  return { ok: true };
}
