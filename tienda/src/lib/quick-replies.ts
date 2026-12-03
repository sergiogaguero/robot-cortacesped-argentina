/**
 * Respuestas rápidas: reemplazo de variables (función pura, se usa también en el navegador).
 *
 * Variables:
 *   {nombre}        primer nombre de la persona (vacío si no se sabe)
 *   {vendedor}      primer nombre de quien responde
 *   {tienda}        nombre de la tienda
 *   {tienda_url}    link a la tienda online
 *   {web}           sitio principal
 *   {whatsapp}      link de WhatsApp de la tienda
 *   {productos}     lista de modelos activos con su precio
 *   {precio:slug}   precio de un modelo (ej. {precio:v1000})
 *   {link:slug}     link a la ficha de un modelo (ej. {link:v600})
 */

export type QuickReplyProduct = { slug: string; name: string; price: string | null; url: string };

export type QuickReplyContext = {
  store: string;
  storeUrl: string;
  web: string;
  whatsapp: string;
  products: QuickReplyProduct[];
};

export type QuickReplyTemplate = { id: string; title: string; body: string };

export const QUICK_REPLY_VARIABLES: [string, string][] = [
  ["{nombre}", "Primer nombre de la persona"],
  ["{vendedor}", "Tu primer nombre"],
  ["{tienda}", "Nombre de la tienda"],
  ["{tienda_url}", "Link a la tienda online"],
  ["{web}", "Sitio principal"],
  ["{whatsapp}", "Link de WhatsApp de la tienda"],
  ["{productos}", "Lista de modelos con precio"],
  ["{precio:slug}", "Precio de un modelo, ej. {precio:v1000}"],
  ["{link:slug}", "Link a un modelo, ej. {link:v600}"],
];

export const firstNameOf = (name: string | null | undefined) =>
  (name ?? "")
    .replace(/^@/, "")
    .trim()
    .split(/\s+/)[0] ?? "";

/** Reemplaza las variables. Las desconocidas quedan como están para que se note el error. */
export function renderQuickReply(body: string, ctx: QuickReplyContext, who: { name?: string | null; seller?: string | null } = {}): string {
  const bySlug = new Map(ctx.products.map((p) => [p.slug.toLowerCase(), p]));
  const name = firstNameOf(who.name);
  let out = body.replace(/\{(precio|link):([a-z0-9-]+)\}/gi, (m, kind: string, slug: string) => {
    const p = bySlug.get(slug.toLowerCase());
    if (!p) return m;
    return kind.toLowerCase() === "precio" ? (p.price ?? "consultar") : p.url;
  });
  const simple: Record<string, string> = {
    nombre: name,
    vendedor: firstNameOf(who.seller),
    tienda: ctx.store,
    tienda_url: ctx.storeUrl,
    web: ctx.web,
    whatsapp: ctx.whatsapp,
    productos: ctx.products.map((p) => `• ${p.name}: ${p.price ?? "consultar"}`).join("\n"),
  };
  out = out.replace(/\{([a-z_]+)\}/gi, (m, key: string) => (key.toLowerCase() in simple ? simple[key.toLowerCase()]! : m));
  // "¡Hola !" cuando no se sabe el nombre → "¡Hola!"
  return out.replace(/ +([!,.?])/g, "$1").replace(/[ \t]+\n/g, "\n");
}

/** Respuestas que se cargan la primera vez (se pueden editar en Admin → Respuestas rápidas). */
export const DEFAULT_QUICK_REPLIES: { title: string; body: string }[] = [
  {
    title: "Precios",
    body: "¡Hola {nombre}! Gracias por escribirnos 🙌 Estos son los precios actuales:\n{productos}\n\n¿Cuántos m² de césped tenés? Así te recomendamos el modelo ideal.",
  },
  {
    title: "Pedir m² y terreno",
    body: "¡Hola {nombre}! Para recomendarte el modelo justo: ¿cuántos m² tiene tu césped y tiene pendientes o zonas separadas? Lo podés medir en Google Maps en 2 minutos.",
  },
  {
    title: "Sin cable perimetral",
    body: "No necesita cable perimetral: arma su propio mapa del terreno y vuelve solo a cargarse. Hace cortes cortitos y frecuentes, así que los restos quedan como abono y no hace falta juntarlos.",
  },
  {
    title: "Garantía y envíos",
    body: "Todos los robots tienen garantía del fabricante, gestionada por nosotros en Argentina. Hacemos envíos a todo el país y también podés coordinar el retiro.",
  },
  {
    title: "Link a la tienda",
    body: "Podés ver todos los modelos y pedir online acá: {tienda_url}\nCualquier duda escribinos por WhatsApp: {whatsapp}",
  },
];
