import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getSettings, type Settings } from "@/lib/settings";
import { getExchangeRate } from "@/lib/exchange";
import { priceView, type PriceView } from "@/lib/pricing";
import { PAYMENT_METHOD_LABEL } from "@/lib/format";
import { env } from "@/lib/env";
import type { PublicProduct } from "@/lib/catalog";
import type { PaymentMethod } from "@/lib/settings-schema";

/** IP del visitante (para el límite de envíos de formularios). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export async function clientUserAgent(): Promise<string> {
  return (await headers()).get("user-agent") ?? "";
}

/**
 * Configuración + cotización para la tienda (una vez por request).
 * La cotización solo se busca si hay que mostrar el equivalente en pesos.
 */
export const getStore = cache(async () => {
  const settings = await getSettings();
  const showArs = settings.currency.base === "USD" && settings.currency.showARS;
  const rate = showArs ? (await getExchangeRate(settings)).rate : 1;
  return { settings, rate, showArs };
});

/** Vista de precio de un producto (o de una de sus variantes). null = "Consultar precio". */
export function productPriceView(p: PublicProduct, settings: Settings, rate: number, variantId?: string | null): PriceView | null {
  const v = variantId ? p.variants.find((x) => x.id === variantId) : null;
  const amount = v ? v.price : p.price;
  if (amount == null) return null;
  return priceView(amount, settings, rate, v ? v.compareAtPrice : p.compareAtPrice);
}

/** Medios de pago que se ofrecen en el checkout. */
export function paymentOptions(settings: Settings): { value: PaymentMethod; label: string; discountPct: number | null }[] {
  const f = settings.features;
  const mpOk = f.mercadopago.enabled && Boolean(env.mpAccessToken);
  const list = settings.checkout.paymentMethods.filter((m) => m !== "MERCADOPAGO" || mpOk);
  if (mpOk && !list.includes("MERCADOPAGO")) list.push("MERCADOPAGO");
  return [...new Set(list)].map((m) => ({
    value: m,
    label: PAYMENT_METHOD_LABEL[m] ?? m,
    discountPct: f.transferDiscount.enabled && (m === "TRANSFER" || m === "CASH") ? f.transferDiscount.pct : null,
  }));
}

export function appUrl(): string {
  return env.appUrl;
}
