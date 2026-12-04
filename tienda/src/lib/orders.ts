import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { getSettings } from "./settings";
import { getExchangeRate } from "./exchange";
import { couponDiscount, orderTotals, shippingCost, toARS, zoneForProvince, type Currency } from "./pricing";
import { notifyNewOrder } from "./notify";
import { sendCapiEvent } from "./meta";
import { createMpPreference } from "./mercadopago";
import { env } from "./env";
import { PAYMENT_METHODS } from "./settings-schema";

export const checkoutSchema = z.object({
  items: z
    .array(z.object({ productId: z.string().min(1), variantId: z.string().nullish(), quantity: z.number().int().min(1).max(20) }))
    .min(1, "El carrito está vacío")
    .max(30),
  name: z.string().trim().min(2, "Ingresá tu nombre").max(120),
  email: z.string().trim().toLowerCase().email("Email inválido").max(160),
  phone: z.string().trim().min(6, "Ingresá un teléfono").max(40),
  docType: z.enum(["DNI", "CUIT", "CUIL"]).nullish(),
  docNumber: z.string().trim().max(20).nullish(),
  taxCondition: z.string().trim().max(60).nullish(),
  shippingMethod: z.enum(["PICKUP", "DELIVERY"]),
  province: z.string().trim().max(80).nullish(),
  city: z.string().trim().max(80).nullish(),
  address: z.string().trim().max(200).nullish(),
  zip: z.string().trim().max(12).nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  couponCode: z.string().trim().toUpperCase().max(40).nullish(),
  notes: z.string().trim().max(1000).nullish(),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "Tenés que aceptar los términos" }) }),
  utm: z.object({ source: z.string().max(100).nullish(), medium: z.string().max(100).nullish(), campaign: z.string().max(100).nullish() }).nullish(),
  sessionId: z.string().max(64).nullish(),
  /** Para deduplicar con el Píxel de Meta */
  eventId: z.string().max(64).nullish(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export class CheckoutError extends Error {}

/**
 * Crea una solicitud de compra. Los precios se toman SIEMPRE de la base.
 * No cobra: deja el pedido en estado NEW para que el equipo contacte al comprador
 * (o genera el link de Mercado Pago si esa opción está activa y elegida).
 */
/** Pedido cargado por el equipo desde el panel (no desde la tienda). */
export type PanelOrderOptions = {
  sellerId: string;
  sellerName: string;
  /** Cliente del CRM a usar (ej. el del lead); si no, se busca por email o se crea */
  customerId?: string | null;
  /** Descuento extra acordado con el comprador, en la moneda base */
  extraDiscount?: number;
};

export async function createOrder(
  input: CheckoutInput,
  ctx: { userId?: string | null; ip?: string; userAgent?: string; panel?: PanelOrderOptions } = {},
) {
  const panel = ctx.panel;
  const settings = await getSettings();
  const f = settings.features;
  const base = settings.currency.base as Currency;

  if (panel) {
    // Desde el panel no se generan cobros online: el pago se coordina con el comprador
    if (input.paymentMethod === "MERCADOPAGO") throw new CheckoutError("Desde el panel elegí otro medio de pago");
  } else if (!settings.checkout.paymentMethods.includes(input.paymentMethod) && !(input.paymentMethod === "MERCADOPAGO" && f.mercadopago.enabled)) {
    throw new CheckoutError("Medio de pago no disponible");
  }
  if (input.paymentMethod === "MERCADOPAGO" && (!f.mercadopago.enabled || !env.mpAccessToken)) {
    throw new CheckoutError("Mercado Pago no está disponible");
  }
  if (input.shippingMethod === "DELIVERY" && !f.shipping.enabled && !panel) throw new CheckoutError("El envío a domicilio no está disponible");
  if (input.shippingMethod === "DELIVERY" && (!input.province || !input.city || !input.address)) {
    throw new CheckoutError("Completá provincia, localidad y dirección para el envío");
  }

  // Productos y precios reales
  const ids = [...new Set(input.items.map((i) => i.productId))];
  const products = await db.product.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, include: { variants: true } });
  const lines = input.items.map((item) => {
    const p = products.find((x) => x.id === item.productId);
    if (!p) throw new CheckoutError("Un producto del carrito ya no está disponible. Revisá el carrito.");
    const v = item.variantId ? p.variants.find((x) => x.id === item.variantId && x.active) : null;
    if (item.variantId && !v) throw new CheckoutError(`La versión elegida de ${p.name} ya no está disponible`);
    if (!item.variantId && p.variants.some((x) => x.active)) throw new CheckoutError(`Elegí una versión de ${p.name}`);
    const price = v?.price ?? p.price;
    if (price == null) throw new CheckoutError(`${p.name} no tiene precio publicado: consultanos por WhatsApp`);
    if (!p.inStock) throw new CheckoutError(`${p.name} está sin stock`);
    if (f.stockTracking.enabled) {
      const stock = v ? v.stock : p.stock;
      if (stock != null && stock < item.quantity) throw new CheckoutError(`Stock insuficiente de ${p.name}${v ? ` (${v.name})` : ""}`);
    }
    return { product: p, variant: v ?? null, quantity: item.quantity, unitPrice: Number(price) };
  });

  const subtotal = orderTotals({ lines }).subtotal;

  // Cupón
  let couponDisc = 0;
  let couponCode: string | null = null;
  let couponId: string | null = null;
  if (input.couponCode && f.coupons.enabled) {
    const coupon = await db.coupon.findUnique({ where: { code: input.couponCode } });
    if (!coupon) throw new CheckoutError("El cupón no existe");
    const r = couponDiscount(
      { ...coupon, value: Number(coupon.value), minSubtotal: coupon.minSubtotal == null ? null : Number(coupon.minSubtotal) },
      subtotal,
    );
    if (!r.ok) throw new CheckoutError(r.reason);
    couponDisc = r.discount;
    couponCode = coupon.code;
    couponId = coupon.id;
  }

  // Envío
  let ship = 0;
  let zoneName: string | null = null;
  if (input.shippingMethod === "DELIVERY") {
    const zones = await db.shippingZone.findMany({ orderBy: { sortOrder: "asc" } });
    const zone = zoneForProvince(
      zones.map((z) => ({ ...z, price: Number(z.price), freeFrom: z.freeFrom == null ? null : Number(z.freeFrom) })),
      input.province!,
    );
    if (!zone) throw new CheckoutError("Todavía no hacemos envíos a esa provincia. Elegí retiro o escribinos.");
    ship = shippingCost(zone, subtotal - couponDisc);
    zoneName = zone.name;
  }

  const payDiscPct = f.transferDiscount.enabled && (input.paymentMethod === "TRANSFER" || input.paymentMethod === "CASH") ? f.transferDiscount.pct : 0;
  const extra = panel?.extraDiscount && panel.extraDiscount > 0 ? panel.extraDiscount : 0;
  const totals = orderTotals({ lines, discount: couponDisc + extra, shipping: ship, paymentDiscountPct: payDiscPct });

  const rateInfo = base === "USD" ? await getExchangeRate(settings) : null;
  const totalARS = rateInfo ? toARS(totals.total, base, rateInfo.rate) : totals.total;

  // Cliente (CRM): se reutiliza por email
  const existing = panel?.customerId
    ? await db.customer.findUnique({ where: { id: panel.customerId } })
    : input.email
      ? await db.customer.findFirst({ where: { email: input.email }, orderBy: { createdAt: "asc" } })
      : null;
  const customerData = {
    name: input.name,
    phone: input.phone,
    docType: input.docType ?? undefined,
    docNumber: input.docNumber || undefined,
    taxCondition: input.taxCondition || undefined,
    province: input.province || undefined,
    city: input.city || undefined,
    address: input.address || undefined,
    zip: input.zip || undefined,
  };

  const publicToken = randomBytes(16).toString("hex");
  const invoiceType = f.invoicing.enabled ? (input.taxCondition === "Responsable Inscripto" ? "A" : "B") : null;

  const order = await db.$transaction(async (tx) => {
    const customer = existing
      ? await tx.customer.update({ where: { id: existing.id }, data: { ...customerData, userId: existing.userId ?? ctx.userId ?? undefined } })
      : await tx.customer.create({
          data: {
            ...customerData,
            email: input.email || null,
            source: panel ? "panel" : input.utm?.source ? `web (${input.utm.source})` : "web",
            userId: ctx.userId ?? undefined,
          },
        });

    const created = await tx.order.create({
      data: {
        publicToken,
        customerId: customer.id,
        name: input.name,
        email: input.email,
        phone: input.phone,
        docType: input.docType ?? null,
        docNumber: input.docNumber || null,
        taxCondition: input.taxCondition || null,
        invoiceType,
        shippingMethod: input.shippingMethod,
        shippingZone: zoneName,
        province: input.province || null,
        city: input.city || null,
        address: input.address || null,
        zip: input.zip || null,
        paymentMethod: input.paymentMethod,
        currency: base,
        exchangeRate: rateInfo?.rate ?? null,
        subtotal: totals.subtotal,
        discount: totals.discount,
        shippingCost: totals.shipping,
        total: totals.total,
        totalARS,
        couponCode,
        notes: input.notes || null,
        utmSource: input.utm?.source || null,
        utmMedium: input.utm?.medium || null,
        utmCampaign: input.utm?.campaign || null,
        ...(panel ? { assignedToId: panel.sellerId, contactedAt: new Date() } : {}),
        items: {
          create: lines.map((l) => ({
            productId: l.product.id,
            variantId: l.variant?.id ?? null,
            name: l.product.name,
            variantName: l.variant?.name ?? null,
            sku: l.variant?.sku ?? l.product.sku ?? null,
            unitPrice: l.unitPrice,
            quantity: l.quantity,
            total: l.unitPrice * l.quantity,
          })),
        },
        activities: {
          create: {
            type: "SYSTEM",
            customerId: customer.id,
            userId: panel?.sellerId ?? null,
            message: panel
              ? `Pedido cargado desde el panel por ${panel.sellerName}${extra ? ` (descuento acordado: ${extra})` : ""}`
              : `Solicitud de compra recibida desde la tienda (${input.paymentMethod.toLowerCase()})`,
          },
        },
      },
      include: { items: true },
    });

    if (couponId) await tx.coupon.update({ where: { id: couponId }, data: { uses: { increment: 1 } } });
    if (f.stockTracking.enabled) {
      for (const l of lines) {
        if (l.variant && l.variant.stock != null) await tx.productVariant.update({ where: { id: l.variant.id }, data: { stock: { decrement: l.quantity } } });
        else if (!l.variant && l.product.stock != null) await tx.product.update({ where: { id: l.product.id }, data: { stock: { decrement: l.quantity } } });
      }
    }
    return created;
  });

  // Pedido del panel: no es una compra de la web (sin métricas de la tienda, Píxel, Mercado Pago ni avisos)
  if (panel) return { id: order.id, number: order.number, publicToken, paymentUrl: null, customerId: order.customerId };

  // Efectos secundarios: nunca deben romper el pedido ya creado
  await db.analyticsEvent
    .create({ data: { type: "purchase_request", orderId: order.id, sessionId: input.sessionId ?? null, value: totals.total, utmSource: input.utm?.source ?? null, utmMedium: input.utm?.medium ?? null, utmCampaign: input.utm?.campaign ?? null } })
    .catch(() => {});

  let paymentUrl: string | null = null;
  if (input.paymentMethod === "MERCADOPAGO") {
    try {
      const pref = await createMpPreference(order, settings);
      paymentUrl = pref.initPoint;
      await db.order.update({ where: { id: order.id }, data: { mpPreferenceId: pref.id, status: "AWAITING_PAYMENT" } });
    } catch (err) {
      console.error("Mercado Pago:", err);
      await db.activity.create({ data: { type: "SYSTEM", orderId: order.id, message: "No se pudo generar el link de Mercado Pago; contactar al comprador." } });
    }
  }

  await Promise.allSettled([
    notifyNewOrder(order.id),
    settings.integrations.metaPixel.capiEnabled
      ? sendCapiEvent(settings, {
          eventName: "Purchase",
          eventId: input.eventId ?? `order-${order.id}`,
          email: input.email,
          phone: input.phone,
          value: totals.total,
          currency: base,
          url: `${env.appUrl}/checkout`,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
        })
      : Promise.resolve(),
  ]);

  return { id: order.id, number: order.number, publicToken, paymentUrl, customerId: order.customerId };
}
