import "server-only";
import { listActiveProducts } from "@/lib/catalog";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PAYMENT_METHOD_LABEL } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { buildKnowledge } from "./knowledge-core";

/** Lee de la base todo lo que la IA puede saber de la tienda y lo devuelve como texto. */
export async function loadKnowledge(opts: { /** false = sin las instrucciones del dueño ni el tono (el asistente del vendedor los recibe por otro lado) */ owner?: boolean } = {}): Promise<string> {
  const owner = opts.owner ?? true;
  const settings = await getSettings();
  const [products, zones, replies] = await Promise.all([
    listActiveProducts({ sort: "superficie" }),
    db.shippingZone.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.quickReply.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { title: true, body: true } }),
  ]);
  const s = settings.store;
  const currency = settings.currency.base;
  const contact = [
    s.phone && `Teléfono: ${s.phone}`,
    s.whatsapp && `WhatsApp: ${s.whatsapp}`,
    s.email && `Email: ${s.email}`,
    s.address && `Ubicación: ${s.address}`,
    `Tienda online: ${env.appUrl}`,
    s.sellerLegend,
  ].filter((x): x is string => Boolean(x));

  return buildKnowledge(
    {
      store: { name: s.name, contact },
      currency,
      products: products.map((p) => ({
        name: p.name,
        brand: p.brand,
        price: p.price,
        inStock: p.inStock,
        tagline: p.tagline,
        coverageM2: p.coverageM2,
        warrantyMonths: p.warrantyMonths,
        url: `${env.appUrl}/productos/${p.slug}`,
        variants: p.variants.map((v) => ({ name: v.name, price: v.price })),
      })),
      shipping: zones.map((z) => {
        const where = z.provinces.length ? z.provinces.join(", ") : "Todo el país";
        const free = z.freeFrom != null ? `, gratis desde ${currency} ${Number(z.freeFrom)}` : "";
        return `${z.name} (${where}): ${currency} ${Number(z.price)}${free}${z.eta ? `, ${z.eta}` : ""}`;
      }),
      payments: settings.checkout.paymentMethods.map((m) => PAYMENT_METHOD_LABEL[m] ?? m),
      quickReplies: replies,
      instructions: owner ? settings.ai.instructions : "",
      tone: owner ? settings.ai.tone : "",
    },
    settings.ai.maxKnowledgeChars,
  );
}
