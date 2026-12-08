/**
 * Arma el texto con lo que la IA puede saber de la tienda: catálogo, precios, stock, envíos, medios de pago,
 * respuestas rápidas e instrucciones del dueño. La IA solo puede afirmar lo que está acá.
 * Sin dependencias de servidor: se prueba con vitest.
 */

export type KnowledgeInput = {
  store: { name: string; /** Una línea por dato de contacto que la tienda tenga cargado */ contact: string[] };
  /** Moneda en la que están los precios (ej. "USD") */
  currency: string;
  products: {
    name: string;
    brand: string;
    price: number | null;
    inStock: boolean;
    tagline: string | null;
    coverageM2: number | null;
    warrantyMonths: number | null;
    url: string;
    variants: { name: string; price: number | null }[];
  }[];
  shipping: string[];
  payments: string[];
  quickReplies: { title: string; body: string }[];
  instructions: string;
  tone: string;
};

const money = (currency: string, n: number) => `${currency} ${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n)}`;
const price = (currency: string, n: number | null) => (n == null ? "precio a consultar" : money(currency, n));

function productLine(p: KnowledgeInput["products"][number], currency: string): string {
  const parts = [`${p.name} (${p.brand})`, price(currency, p.price)];
  if (!p.inStock) parts.push("sin stock");
  if (p.coverageM2) parts.push(`hasta ${p.coverageM2} m²`);
  if (p.warrantyMonths) parts.push(`garantía ${p.warrantyMonths} meses`);
  if (p.tagline) parts.push(p.tagline);
  if (p.variants.length) parts.push(`versiones: ${p.variants.map((v) => `${v.name}: ${price(currency, v.price)}`).join("; ")}`);
  parts.push(p.url);
  return `- ${parts.join(" · ")}`;
}

const section = (title: string, lines: string[]) => (lines.length ? `## ${title}\n${lines.join("\n")}` : "");

/**
 * Devuelve el conocimiento en no más de `maxChars` caracteres. Si no entra, se recorta de lo menos a lo más
 * importante: primero respuestas rápidas, después productos, y por último el resto. Las instrucciones del
 * dueño se conservan siempre que entren en el límite.
 */
export function buildKnowledge(input: KnowledgeInput, maxChars: number): string {
  const instructions = input.instructions.trim() ? `## Instrucciones del dueño\n${input.instructions.trim()}` : "";
  const head = section(`Tienda: ${input.store.name}`, [...input.store.contact.map((c) => `- ${c}`), ...(input.tone.trim() ? [`- Tono: ${input.tone}`] : [])]);
  const shipping = section("Envíos", input.shipping.map((s) => `- ${s}`));
  const payments = section("Medios de pago", input.payments.map((s) => `- ${s}`));
  const replyLines = input.quickReplies.map((r) => `- ${r.title}: ${r.body.replace(/\s+/g, " ").trim()}`);
  const productLines = input.products.map((p) => productLine(p, input.currency));

  const assemble = (products: string[], replies: string[], rest: string[]) =>
    [
      instructions,
      ...rest,
      section(`Productos y precios (en ${input.currency}, finales)`, products),
      section("Respuestas habituales del equipo (lo que va entre llaves se completa al enviar)", replies),
    ]
      .filter(Boolean)
      .join("\n\n");

  let replies = replyLines;
  let products = productLines;
  let rest = [head, shipping, payments];
  let out = assemble(products, replies, rest);
  while (out.length > maxChars && replies.length) out = assemble(products, (replies = replies.slice(0, -1)), rest);
  while (out.length > maxChars && products.length) out = assemble((products = products.slice(0, -1)), replies, rest);
  while (out.length > maxChars && rest.length) out = assemble(products, replies, (rest = rest.slice(0, -1)));
  return out.length > maxChars ? out.slice(0, maxChars) : out;
}
