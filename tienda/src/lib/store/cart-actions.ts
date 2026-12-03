"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getProductsForCart } from "@/lib/catalog";
import { couponDiscount, orderTotals, shippingCost, toARS, zoneForProvince, type Currency } from "@/lib/pricing";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, getStore } from "./server";
import type { Quote, QuoteInput, QuoteLine } from "./types";

const quoteSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        variantId: z.string().max(40).nullish(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .max(30),
  couponCode: z.string().trim().toUpperCase().max(40).nullish(),
  shippingMethod: z.enum(["PICKUP", "DELIVERY"]).nullish(),
  province: z.string().trim().max(80).nullish(),
  paymentMethod: z.string().max(20).nullish(),
});

const MAX_QTY = 20;

/**
 * Recalcula el carrito con los precios reales de la base (nunca se confía en el navegador)
 * y marca los productos que ya no se pueden comprar. Lo usan el carrito y el checkout.
 */
export async function quoteCart(raw: QuoteInput): Promise<Quote> {
  const { settings, rate, showArs } = await getStore();
  const f = settings.features;
  const currency = settings.currency.base as Currency;

  const ip = await clientIp();
  const parsed = quoteSchema.safeParse(raw);
  if (!parsed.success || !rateLimit(`quote:${ip}`, 120, 60_000)) {
    return emptyQuote(currency, parsed.success ? "Demasiadas consultas, esperá un momento" : null);
  }
  const input = parsed.data;

  const products = input.items.length ? await getProductsForCart([...new Set(input.items.map((i) => i.productId))]) : [];

  const lines: QuoteLine[] = input.items.map((item) => {
    const variantId = item.variantId ?? null;
    const base: QuoteLine = {
      productId: item.productId,
      variantId,
      quantity: item.quantity,
      status: "ok",
      message: null,
      name: null,
      variantName: null,
      slug: null,
      image: null,
      unitPrice: null,
      lineTotal: null,
      maxQuantity: MAX_QTY,
    };
    const p = products.find((x) => x.id === item.productId);
    if (!p) return { ...base, status: "removed", message: "Este producto ya no está disponible" };
    const line: QuoteLine = { ...base, name: p.name, slug: p.slug, image: p.images[0]?.src ?? null };
    const v = variantId ? p.variants.find((x) => x.id === variantId) : null;
    if (variantId && !v) return { ...line, status: "variant_unavailable", message: "La versión elegida ya no está disponible" };
    if (!variantId && p.variants.length) return { ...line, status: "variant_required", message: "Elegí una versión en la página del producto" };
    line.variantName = v?.name ?? null;
    const price = v ? v.price : p.price;
    if (price == null) return { ...line, status: "no_price", message: "Sin precio publicado: consultanos por WhatsApp" };
    if (!p.inStock) return { ...line, status: "out_of_stock", message: "Sin stock por el momento" };
    if (f.stockTracking.enabled) {
      const stock = v ? v.stock : p.stock;
      if (stock != null) {
        line.maxQuantity = Math.max(0, Math.min(MAX_QTY, stock));
        if (stock <= 0) return { ...line, status: "out_of_stock", message: "Sin stock por el momento" };
        if (stock < item.quantity) {
          return { ...line, unitPrice: price, status: "low_stock", message: `Solo quedan ${stock} unidades` };
        }
      }
    }
    return { ...line, unitPrice: price, lineTotal: Math.round(price * item.quantity * 100) / 100 };
  });

  const okLines = lines.filter((l) => l.status === "ok" && l.unitPrice != null).map((l) => ({ unitPrice: l.unitPrice!, quantity: l.quantity }));
  const subtotal = orderTotals({ lines: okLines }).subtotal;

  // Cupón (misma lógica que al crear el pedido)
  let coupon: Quote["coupon"] = null;
  if (input.couponCode && f.coupons.enabled) {
    const row = await db.coupon.findUnique({ where: { code: input.couponCode } });
    if (!row) coupon = { code: input.couponCode, ok: false, message: "El cupón no existe", discount: 0 };
    else {
      const r = couponDiscount(
        { ...row, value: Number(row.value), minSubtotal: row.minSubtotal == null ? null : Number(row.minSubtotal) },
        subtotal,
      );
      coupon = r.ok
        ? { code: row.code, ok: true, message: null, discount: r.discount }
        : { code: row.code, ok: false, message: r.reason, discount: 0 };
    }
  }
  const couponDisc = coupon?.ok ? coupon.discount : 0;

  // Envío
  let shipping: number | null = 0;
  let shippingZone: Quote["shippingZone"] = null;
  let shippingError: string | null = null;
  if (input.shippingMethod === "DELIVERY") {
    if (!f.shipping.enabled) {
      shipping = null;
      shippingError = "El envío a domicilio no está disponible";
    } else if (!input.province) {
      shipping = null;
    } else {
      const zones = await db.shippingZone.findMany({ orderBy: { sortOrder: "asc" } });
      const zone = zoneForProvince(
        zones.map((z) => ({ ...z, price: Number(z.price), freeFrom: z.freeFrom == null ? null : Number(z.freeFrom) })),
        input.province,
      );
      if (!zone) {
        shipping = null;
        shippingError = "Todavía no hacemos envíos a esa provincia. Elegí retiro o escribinos.";
      } else {
        shipping = shippingCost(zone, subtotal - couponDisc);
        shippingZone = { name: zone.name, eta: zone.eta };
      }
    }
  }

  const pm = input.paymentMethod;
  const paymentDiscountPct = f.transferDiscount.enabled && (pm === "TRANSFER" || pm === "CASH") ? f.transferDiscount.pct : 0;
  const totals = orderTotals({ lines: okLines, discount: couponDisc, shipping: shipping ?? 0, paymentDiscountPct });

  return {
    currency,
    lines,
    valid: lines.length > 0 && lines.every((l) => l.status === "ok"),
    subtotal: totals.subtotal,
    coupon,
    paymentDiscountPct,
    discount: totals.discount,
    shipping,
    shippingZone,
    shippingError,
    total: totals.total,
    ars: showArs ? { rate, subtotal: toARS(totals.subtotal, currency, rate), total: toARS(totals.total, currency, rate) } : null,
  };
}

function emptyQuote(currency: Currency, error: string | null): Quote {
  return {
    currency,
    lines: [],
    valid: false,
    subtotal: 0,
    coupon: null,
    paymentDiscountPct: 0,
    discount: 0,
    shipping: null,
    shippingZone: null,
    shippingError: error,
    total: 0,
    ars: null,
  };
}
