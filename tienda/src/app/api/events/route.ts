import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

/** Eventos de analítica propios (embudo): vistas de producto, agregar al carrito, inicio de checkout. */
const schema = z.object({
  type: z.enum(["page_view", "product_view", "add_to_cart", "begin_checkout", "whatsapp_click"]),
  path: z.string().max(300).optional(),
  productId: z.string().max(40).optional(),
  sessionId: z.string().max(64).optional(),
  referrer: z.string().max(300).optional(),
  utm: z.object({ source: z.string().max(100).optional(), medium: z.string().max(100).optional(), campaign: z.string().max(100).optional() }).optional(),
});

const BOT = /bot|crawler|spider|crawling|preview|headless|lighthouse/i;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (BOT.test(ua)) return new Response(null, { status: 204 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`ev:${ip}`, 120, 60_000)) return new Response(null, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const e = parsed.data;
  const productExists = e.productId ? await db.product.count({ where: { id: e.productId } }) : 0;
  await db.analyticsEvent.create({
    data: {
      type: e.type,
      path: e.path,
      productId: productExists ? e.productId : null,
      sessionId: e.sessionId,
      referrer: e.referrer,
      utmSource: e.utm?.source,
      utmMedium: e.utm?.medium,
      utmCampaign: e.utm?.campaign,
      device: /mobile|android|iphone/i.test(ua) ? "mobile" : "desktop",
    },
  });
  return new Response(null, { status: 204 });
}
