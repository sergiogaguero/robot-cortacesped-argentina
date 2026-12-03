import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getMpPayment, verifyMpSignature } from "@/lib/mercadopago";

/** Notificaciones de pago de Mercado Pago: marca el pedido como pagado cuando se aprueba. */
export async function POST(req: Request) {
  if (!env.mpAccessToken) return new Response(null, { status: 204 });
  const url = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as { type?: string; data?: { id?: string } };
  const paymentId = body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");
  const type = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  if (type !== "payment" || !paymentId) return new Response(null, { status: 204 });
  if (!verifyMpSignature(req.headers, String(paymentId))) return new Response("Invalid signature", { status: 401 });

  const payment = await getMpPayment(String(paymentId));
  const orderId = payment.external_reference;
  if (!orderId) return new Response(null, { status: 204 });
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return new Response(null, { status: 204 });

  if (payment.status === "approved" && order.paymentStatus !== "PAID") {
    await db.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        status: order.status === "NEW" || order.status === "CONTACTED" || order.status === "AWAITING_PAYMENT" ? "PAID" : order.status,
        paidAt: new Date(),
        mpPaymentId: String(payment.id),
        activities: { create: { type: "STATUS_CHANGE", message: `Pago aprobado en Mercado Pago (#${payment.id})` } },
      },
    });
  } else if (payment.status !== "approved") {
    await db.activity.create({ data: { type: "SYSTEM", orderId: order.id, message: `Mercado Pago: pago ${payment.status} (#${payment.id})` } });
  }
  return new Response(null, { status: 200 });
}
