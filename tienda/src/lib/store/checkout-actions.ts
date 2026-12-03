"use server";

import { checkoutSchema, CheckoutError, createOrder } from "@/lib/orders";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, clientUserAgent } from "./server";

export type CheckoutResult =
  | { ok: true; token: string; paymentUrl: string | null; number: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Envía la solicitud de compra. Devuelve el resultado al cliente (que vacía el carrito y redirige). */
export async function submitCheckout(raw: unknown): Promise<CheckoutResult> {
  const ip = await clientIp();
  const data = (raw ?? {}) as Record<string, unknown>;

  // Honeypot: los humanos no ven este campo
  if (typeof data.website === "string" && data.website.trim() !== "") {
    return { ok: false, error: "No pudimos procesar la solicitud. Escribinos por WhatsApp." };
  }
  if (!rateLimit(`checkout:${ip}`, 6, 10 * 60_000)) {
    return { ok: false, error: "Hiciste demasiados intentos seguidos. Probá de nuevo en unos minutos o escribinos por WhatsApp." };
  }

  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Revisá los datos marcados.", fieldErrors };
  }

  try {
    const user = await getCurrentUser();
    const order = await createOrder(parsed.data, { userId: user?.role === "CUSTOMER" ? user.id : null, ip, userAgent: await clientUserAgent() });
    return { ok: true, token: order.publicToken, paymentUrl: order.paymentUrl, number: order.number };
  } catch (err) {
    if (err instanceof CheckoutError) return { ok: false, error: err.message };
    console.error("checkout", err);
    return { ok: false, error: "Ocurrió un error al registrar el pedido. Probá de nuevo o escribinos por WhatsApp." };
  }
}
