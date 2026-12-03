import "server-only";
import { db } from "./db";
import { env } from "./env";
import { getExchangeRate } from "./exchange";
import { formatMoney, toARS, type Currency } from "./pricing";
import { DEFAULT_QUICK_REPLIES, type QuickReplyContext, type QuickReplyTemplate } from "./quick-replies";
import { getSettings } from "./settings";

/** Carga las respuestas por defecto si todavía no hay ninguna. */
export async function ensureDefaultQuickReplies() {
  if ((await db.quickReply.count()) > 0) return;
  await db.quickReply.createMany({ data: DEFAULT_QUICK_REPLIES.map((r, i) => ({ ...r, sortOrder: (i + 1) * 10 })) });
}

/** Respuestas activas + datos para completar las variables (precios del catálogo con la cotización vigente). */
export async function getQuickReplyData(): Promise<{ templates: QuickReplyTemplate[]; ctx: QuickReplyContext }> {
  await ensureDefaultQuickReplies().catch(() => {});
  const settings = await getSettings();
  const [templates, products, rate] = await Promise.all([
    db.quickReply.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, body: true } }),
    db.product.findMany({ where: { status: "ACTIVE" }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { slug: true, name: true, price: true } }),
    getExchangeRate(settings),
  ]);
  const base = settings.currency.base as Currency;
  const showArs = base === "USD" && settings.currency.showARS;
  const price = (n: number | null) => {
    if (n == null) return null;
    const main = formatMoney(n, base);
    return showArs ? `${main} (≈ ${formatMoney(toARS(n, base, rate.rate), "ARS")})` : main;
  };
  const wa = settings.store.whatsapp.replace(/\D/g, "");
  return {
    templates,
    ctx: {
      store: settings.store.name,
      storeUrl: env.appUrl,
      web: settings.store.mainSiteUrl || env.appUrl,
      whatsapp: wa ? `https://wa.me/${wa}` : "",
      products: products.map((p) => ({ slug: p.slug, name: p.name, price: price(p.price == null ? null : Number(p.price)), url: `${env.appUrl}/productos/${p.slug}` })),
    },
  };
}
