import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatMoney, type Currency } from "@/lib/pricing";
import { formatDate, orderCode, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL, whatsappLink } from "@/lib/format";
import { Alert, buttonClass, Card, ExternalButton, LinkButton, OrderStatusBadge } from "@/components/ui";
import { WhatsAppLink } from "@/components/store/tracker";
import { MailIcon, WhatsAppIcon } from "@/components/store/icons";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{16,64}$/i.test(token)) notFound();
  const [order, settings] = await Promise.all([
    db.order.findUnique({ where: { publicToken: token }, include: { items: true } }),
    getSettings(),
  ]);
  if (!order) notFound();

  const code = orderCode(order.number);
  const cur = order.currency as Currency;
  const m = (n: unknown) => formatMoney(Number(n), cur);
  const isNew = Date.now() - order.createdAt.getTime() < 60 * 60 * 1000 && order.status === "NEW";
  const wa = settings.store.whatsapp;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">{isNew ? "¡Pedido recibido!" : "Estado de tu pedido"}</p>
        <h1 className="mt-1 text-3xl font-bold text-fg">Pedido {code}</h1>
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-muted">
          {formatDate(order.createdAt, true)} · <OrderStatusBadge status={order.status} />
        </p>
        {settings.store.sellerLegend && <p className="mt-2 text-sm font-medium text-fg">{settings.store.sellerLegend}</p>}
      </div>

      {order.status !== "CANCELLED" && settings.checkout.thankYouMessage && (
        <Alert tone="success" className="mb-4 text-base">
          {settings.checkout.thankYouMessage}
        </Alert>
      )}
      {order.regretAt && (
        <Alert tone="warning" className="mb-4">
          Registramos tu solicitud de arrepentimiento el {formatDate(order.regretAt, true)}.
        </Alert>
      )}

      {order.paymentStatus !== "PAID" && order.status !== "CANCELLED" && (
        <Card className="mb-6 p-5">
          <h2 className="mb-2 text-lg font-bold text-fg">Próximos pasos</h2>
          <p className="text-sm font-semibold text-fg">No se cobró nada todavía.</p>
          {settings.checkout.transferInstructions && (
            <p className="mt-2 whitespace-pre-line text-sm text-muted">{settings.checkout.transferInstructions}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {wa && (
              <WhatsAppLink href={whatsappLink(wa, `¡Hola! Te escribo por mi pedido ${code}.`)} className={buttonClass("primary")}>
                <WhatsAppIcon width={18} height={18} /> Escribinos por WhatsApp
              </WhatsAppLink>
            )}
            {settings.store.email && (
              <ExternalButton href={`mailto:${settings.store.email}?subject=${encodeURIComponent(`Pedido ${code}`)}`} variant="outline">
                <MailIcon width={18} height={18} /> Enviar email
              </ExternalButton>
            )}
          </div>
        </Card>
      )}

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold text-fg">Detalle</h2>
        </div>
        <ul className="divide-y divide-line px-5">
          {order.items.map((it) => (
            <li key={it.id} className="flex justify-between gap-4 py-3 text-sm">
              <span>
                <span className="font-medium text-fg">{it.name}</span>
                {it.variantName && <span className="text-muted"> · {it.variantName}</span>}
                <span className="block text-muted">
                  {it.quantity} × {m(it.unitPrice)}
                </span>
              </span>
              <span className="font-semibold tabular-nums text-fg">{m(it.total)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-line px-5 py-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular-nums">{m(order.subtotal)}</dd>
          </div>
          {Number(order.discount) > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted">Descuentos{order.couponCode ? ` (cupón ${order.couponCode})` : ""}</dt>
              <dd className="tabular-nums text-success">−{m(order.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-muted">Envío</dt>
            <dd className="tabular-nums">{order.shippingMethod === "PICKUP" ? "A coordinar" : Number(order.shippingCost) === 0 ? "Gratis" : m(order.shippingCost)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-3">
            <dt className="font-semibold text-fg">Total</dt>
            <dd className="text-right">
              <span className="block text-xl font-bold tabular-nums text-fg">{m(order.total)}</span>
              {cur === "USD" && order.totalARS != null && settings.currency.showARS && (
                <span className="block text-xs text-muted">
                  ≈ {formatMoney(Number(order.totalARS), "ARS")}
                  {order.exchangeRate != null && ` al dólar ${formatMoney(Number(order.exchangeRate), "ARS")}`}
                </span>
              )}
            </dd>
          </div>
        </dl>
        <dl className="grid gap-4 border-t border-line px-5 py-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Entrega</dt>
            <dd className="text-fg">
              {SHIPPING_METHOD_LABEL[order.shippingMethod] ?? order.shippingMethod}
              {order.shippingMethod === "DELIVERY" && (
                <span className="block text-muted">
                  {[order.address, order.city, order.province, order.zip].filter(Boolean).join(", ")}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Medio de pago elegido</dt>
            <dd className="text-fg">{PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}</dd>
          </div>
          <div>
            <dt className="text-muted">A nombre de</dt>
            <dd className="text-fg">{order.name}</dd>
          </div>
          <div>
            <dt className="text-muted">Contacto</dt>
            <dd className="break-all text-fg">
              {order.email} · {order.phone}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <LinkButton href="/productos" variant="outline">
          Seguir mirando
        </LinkButton>
        {settings.features.regretButton.enabled && !order.regretAt && (
          <Link href={`/arrepentimiento?pedido=${code}`} className="text-sm text-muted underline hover:text-fg">
            Botón de arrepentimiento
          </Link>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-muted">Guardá este link para consultar el estado de tu pedido.</p>
    </div>
  );
}
