"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/pricing";
import { quoteCart } from "@/lib/store/cart-actions";
import { Alert, Button, Card, EmptyState, Input, LinkButton } from "@/components/ui";
import { cartKey, MAX_LINE_QTY, useCart } from "./cart";
import { useQuote } from "./use-quote";
import { TotalsSummary } from "./summary";
import { ProductImage } from "./product-image";
import { TrashIcon } from "./icons";

/** Página del carrito: líneas, cantidades, cupón y paso al checkout. */
export function CartView({ couponsEnabled }: { couponsEnabled: boolean }) {
  const cart = useCart();
  const input = useMemo(
    () =>
      cart.ready && cart.items.length
        ? {
            items: cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
            couponCode: couponsEnabled ? cart.couponCode : null,
          }
        : null,
    [cart.ready, cart.items, cart.couponCode, couponsEnabled],
  );
  const { quote, loading, error } = useQuote(input);

  if (!cart.ready) return <p className="py-10 text-center text-muted">Cargando carrito…</p>;
  if (!cart.items.length) {
    return (
      <Card>
        <EmptyState
          title="Tu carrito está vacío"
          description="Elegí tu robot cortacésped y agregalo al carrito."
          action={<LinkButton href="/productos">Ver productos</LinkButton>}
        />
      </Card>
    );
  }

  const fresh = quote && quote.lines.length === cart.items.length;
  const lineFor = (key: string) => (fresh ? quote.lines.find((l) => cartKey(l) === key) : undefined);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <Card>
        <ul className="divide-y divide-line">
          {cart.items.map((item) => {
            const key = cartKey(item);
            const line = lineFor(key);
            const problem = line && line.status !== "ok" ? line.message : null;
            return (
              <li key={key} className="flex gap-4 p-4">
                <Link href={`/productos/${item.slug}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2 sm:h-24 sm:w-24">
                  <ProductImage src={line?.image ?? item.image} alt={item.name} className="p-1.5" />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/productos/${item.slug}`} className="font-semibold text-fg hover:underline">
                        {line?.name ?? item.name}
                      </Link>
                      {(line?.variantName ?? item.variantName) && <p className="text-sm text-muted">{line?.variantName ?? item.variantName}</p>}
                      {line?.unitPrice != null && quote && (
                        <p className="text-sm text-muted tabular-nums">{formatMoney(line.unitPrice, quote.currency)} c/u</p>
                      )}
                    </div>
                    <p className="shrink-0 text-right font-semibold tabular-nums text-fg">
                      {line?.lineTotal != null && quote ? formatMoney(line.lineTotal, quote.currency) : line ? "—" : "…"}
                    </p>
                  </div>
                  {problem && (
                    <Alert tone={line?.status === "low_stock" ? "warning" : "danger"} className="mt-2 py-2">
                      {problem}
                    </Alert>
                  )}
                  <div className="mt-3 flex items-center gap-3">
                    {line?.status !== "removed" && (
                      <>
                        <label htmlFor={`q-${key}`} className="sr-only">
                          Cantidad de {item.name}
                        </label>
                        <select
                          id={`q-${key}`}
                          value={item.quantity}
                          onChange={(e) => cart.setQuantity(key, Number(e.target.value))}
                          className="h-9 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-sm text-fg"
                        >
                          {Array.from({ length: Math.max(item.quantity, line?.maxQuantity || MAX_LINE_QTY) }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => cart.remove(key)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-sm text-muted hover:bg-surface-2 hover:text-danger"
                    >
                      <TrashIcon width={16} height={16} /> Quitar
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="p-5 lg:sticky lg:top-24">
        <h2 className="mb-4 text-lg font-bold text-fg">Resumen</h2>
        {couponsEnabled && <CouponBox invalid={quote?.coupon && !quote.coupon.ok ? quote.coupon.message : null} />}
        {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
        {quote ? (
          <div className={loading ? "opacity-60 transition-opacity" : undefined} aria-busy={loading}>
            <TotalsSummary quote={quote} />
          </div>
        ) : (
          <p className="text-sm text-muted">Calculando…</p>
        )}
        <p className="mt-3 text-xs text-muted">El envío y los descuentos por medio de pago se calculan en el siguiente paso.</p>
        {fresh && !quote.valid && (
          <Alert tone="warning" className="mt-3">
            Hay productos que no se pueden comprar. Quitalos para continuar.
          </Alert>
        )}
        {fresh && quote.valid ? (
          <LinkButton href="/checkout" size="lg" className="mt-4 w-full">
            Continuar con el pedido
          </LinkButton>
        ) : (
          <Button size="lg" className="mt-4 w-full" disabled>
            Continuar con el pedido
          </Button>
        )}
        <Link href="/productos" className="mt-3 block text-center text-sm font-semibold text-primary hover:underline">
          Seguir mirando
        </Link>
      </Card>
    </div>
  );
}

function CouponBox({ invalid }: { invalid: string | null }) {
  const cart = useCart();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (cart.couponCode) {
    return (
      <div className={`mb-4 flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-sm ${invalid ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>
        <span>
          Cupón <strong>{cart.couponCode}</strong> {invalid ? `no aplicado: ${invalid}` : "aplicado"}
        </span>
        <button type="button" className="font-semibold underline" onClick={() => cart.setCoupon(null)}>
          Quitar
        </button>
      </div>
    );
  }

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setMsg(null);
    try {
      const q = await quoteCart({ items: cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })), couponCode: c });
      if (q.coupon?.ok) {
        cart.setCoupon(c);
        setCode("");
      } else setMsg({ tone: "danger", text: q.coupon?.message ?? "No pudimos validar el cupón" });
    } catch {
      setMsg({ tone: "danger", text: "No pudimos validar el cupón. Probá de nuevo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={apply} className="mb-4">
      <label htmlFor="cupon" className="mb-1 block text-sm font-medium text-fg">
        ¿Tenés un cupón?
      </label>
      <div className="flex gap-2">
        <Input id="cupon" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CÓDIGO" autoComplete="off" className="uppercase" maxLength={40} />
        <Button type="submit" variant="outline" disabled={busy || !code.trim()}>
          {busy ? "…" : "Aplicar"}
        </Button>
      </div>
      {msg && <p className={`mt-1 text-xs ${msg.tone === "danger" ? "text-danger" : "text-success"}`} role="alert">{msg.text}</p>}
    </form>
  );
}
