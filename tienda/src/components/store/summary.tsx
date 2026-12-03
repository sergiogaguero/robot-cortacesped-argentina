import { formatMoney } from "@/lib/pricing";
import type { Quote } from "@/lib/store/types";

/** Totales del pedido (moneda base + equivalente aproximado en pesos). */
export function TotalsSummary({ quote, shippingLabel }: { quote: Quote; shippingLabel?: string | null }) {
  const m = (n: number) => formatMoney(n, quote.currency);
  const couponDisc = quote.coupon?.ok ? quote.coupon.discount : 0;
  const payDisc = Math.round((quote.discount - couponDisc) * 100) / 100;
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between gap-4">
        <dt className="text-muted">Subtotal</dt>
        <dd className="tabular-nums text-fg">{m(quote.subtotal)}</dd>
      </div>
      {couponDisc > 0 && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Cupón {quote.coupon?.code}</dt>
          <dd className="tabular-nums text-success">−{m(couponDisc)}</dd>
        </div>
      )}
      {payDisc > 0 && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Descuento por medio de pago ({quote.paymentDiscountPct}%)</dt>
          <dd className="tabular-nums text-success">−{m(payDisc)}</dd>
        </div>
      )}
      {shippingLabel !== undefined && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Envío</dt>
          <dd className="text-right tabular-nums text-fg">{shippingLabel ?? (quote.shipping === 0 ? "Gratis" : quote.shipping != null ? m(quote.shipping) : "A coordinar")}</dd>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="font-semibold text-fg">Total</dt>
        <dd className="text-right">
          <span className="block text-xl font-bold tabular-nums text-fg">{m(quote.total)}</span>
          {quote.ars && (
            <span className="block text-xs tabular-nums text-muted">
              ≈ {formatMoney(quote.ars.total, "ARS")} al dólar {formatMoney(quote.ars.rate, "ARS")}
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}
