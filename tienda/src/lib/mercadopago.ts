import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import { orderCode } from "./format";
import type { Settings } from "./settings-schema";

/**
 * Integración con Mercado Pago Checkout Pro (opcional).
 * Se activa con MP_ACCESS_TOKEN + Admin → Configuración → Mercado Pago.
 * Se cobra en ARS (Mercado Pago Argentina opera en pesos): se usa totalARS del pedido.
 */
type OrderForMp = {
  id: string;
  number: number;
  email: string;
  name: string;
  publicToken: string;
  currency: string;
  total: unknown;
  totalARS: unknown;
};

export async function createMpPreference(order: OrderForMp, settings: Settings): Promise<{ id: string; initPoint: string }> {
  if (!env.mpAccessToken) throw new Error("Falta MP_ACCESS_TOKEN");
  const amount = Number(order.currency === "ARS" ? order.total : order.totalARS);
  if (!amount || amount <= 0) throw new Error("Importe inválido para Mercado Pago");
  const back = `${env.appUrl}/pedido/${order.publicToken}`;
  const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.mpAccessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": `pref-${order.id}` },
    body: JSON.stringify({
      items: [{ id: order.id, title: `Pedido ${orderCode(order.number)} — ${settings.store.name}`, quantity: 1, unit_price: Math.round(amount), currency_id: "ARS" }],
      payer: { email: order.email, name: order.name },
      external_reference: order.id,
      back_urls: { success: back, pending: back, failure: back },
      auto_return: "approved",
      notification_url: `${env.appUrl}/api/payments/mercadopago/webhook`,
      statement_descriptor: settings.store.name.slice(0, 22),
    }),
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json()) as { id?: string; init_point?: string; message?: string };
  if (!res.ok || !json.id || !json.init_point) throw new Error(`Mercado Pago: ${json.message ?? res.status}`);
  return { id: json.id, initPoint: json.init_point };
}

export async function getMpPayment(paymentId: string) {
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${env.mpAccessToken}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Mercado Pago: ${res.status}`);
  return (await res.json()) as { id: number; status: string; external_reference?: string; transaction_amount?: number };
}

/** Valida el header x-signature de las notificaciones (si se configuró MP_WEBHOOK_SECRET). */
export function verifyMpSignature(headers: Headers, dataId: string): boolean {
  if (!env.mpWebhookSecret) return true;
  const sig = headers.get("x-signature") ?? "";
  const reqId = headers.get("x-request-id") ?? "";
  const parts = Object.fromEntries(sig.split(",").map((p) => p.trim().split("=") as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${reqId};ts:${parts.ts};`;
  const expected = createHmac("sha256", env.mpWebhookSecret).update(manifest).digest("hex");
  const a = Buffer.from(parts.v1, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
