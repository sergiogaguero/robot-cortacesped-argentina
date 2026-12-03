"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PriceView } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { Alert, Button, buttonClass, cn } from "@/components/ui";
import { MAX_LINE_QTY, useCart } from "./cart";
import { PriceBlock } from "./price";
import { track, WhatsAppLink } from "./tracker";
import { CheckIcon, WhatsAppIcon } from "./icons";

export type PurchaseProduct = {
  id: string;
  slug: string;
  name: string;
  image: string | null;
  inStock: boolean;
  stock: number | null;
  variants: { id: string; name: string; stock: number | null; coverageM2: number | null }[];
};

/**
 * Caja de compra de la ficha: versión, precio, cantidad y botones.
 * Los precios llegan calculados desde el servidor (uno por versión).
 */
export function PurchaseBox({
  product,
  views,
  rate,
  whatsapp,
  stockTracking,
}: {
  product: PurchaseProduct;
  /** clave "" = producto sin versión; si no, el id de la versión */
  views: Record<string, PriceView | null>;
  rate: number;
  whatsapp: string;
  stockTracking: boolean;
}) {
  const router = useRouter();
  const cart = useCart();
  const hasVariants = product.variants.length > 0;
  const [variantId, setVariantId] = useState<string | null>(hasVariants ? product.variants[0].id : null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const variant = product.variants.find((v) => v.id === variantId) ?? null;
  const view = views[variantId ?? ""] ?? null;
  const stock = stockTracking ? (variant ? variant.stock : product.stock) : null;
  const available = product.inStock && (stock == null || stock > 0);
  const maxQty = Math.max(1, Math.min(MAX_LINE_QTY, stock ?? MAX_LINE_QTY));
  const canBuy = available && view != null;

  const waText = `¡Hola! Quiero consultar por ${product.name}${variant ? ` (${variant.name})` : ""}.`;

  function addToCart() {
    cart.add({ productId: product.id, variantId, name: product.name, variantName: variant?.name ?? null, image: product.image, slug: product.slug }, qty);
    track("add_to_cart", { productId: product.id, name: product.name, value: view ? view.amount * qty : undefined, currency: view?.currency, quantity: qty });
  }

  return (
    <div className="space-y-5">
      {hasVariants && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-fg">Elegí la versión</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {product.variants.map((v) => (
              <label
                key={v.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                  v.id === variantId ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-surface-2",
                )}
              >
                <input
                  type="radio"
                  name="variant"
                  value={v.id}
                  checked={v.id === variantId}
                  onChange={() => {
                    setVariantId(v.id);
                    setAdded(false);
                  }}
                  className="sr-only"
                />
                <span className="flex-1">
                  <span className="block font-semibold text-fg">{v.name}</span>
                  {v.coverageM2 && <span className="block text-xs text-muted">Hasta {v.coverageM2.toLocaleString("es-AR")} m²</span>}
                </span>
                {v.id === variantId && <CheckIcon className="text-primary" />}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div aria-live="polite">
        <PriceBlock view={view} rate={rate} />
      </div>

      {!available ? (
        <Alert tone="warning">Sin stock — consultanos y te avisamos cuando ingrese.</Alert>
      ) : view == null ? (
        <Alert tone="info">Consultanos por WhatsApp para conocer el precio y la disponibilidad.</Alert>
      ) : null}

      {canBuy && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <label htmlFor="qty" className="text-sm font-medium text-fg">
              Cantidad
            </label>
            <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-line bg-surface">
              <button type="button" className="h-10 w-10 text-lg text-fg hover:bg-surface-2 disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Restar uno">
                −
              </button>
              <input
                id="qty"
                type="number"
                inputMode="numeric"
                min={1}
                max={maxQty}
                value={qty}
                onChange={(e) => setQty(Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)))}
                className="h-10 w-12 border-x border-line bg-surface text-center text-sm text-fg [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button type="button" className="h-10 w-10 text-lg text-fg hover:bg-surface-2 disabled:opacity-40" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="Sumar uno">
                +
              </button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                addToCart();
                setAdded(true);
              }}
            >
              Agregar al carrito
            </Button>
            <Button
              size="lg"
              onClick={() => {
                addToCart();
                router.push("/checkout");
              }}
            >
              Comprar ahora
            </Button>
          </div>
          {added && (
            <Alert tone="success" className="flex flex-wrap items-center justify-between gap-2">
              <span>¡Listo! Lo agregaste al carrito.</span>
              <Link href="/carrito" className="font-semibold underline">
                Ver carrito
              </Link>
            </Alert>
          )}
        </div>
      )}

      {whatsapp && (
        <WhatsAppLink href={whatsappLink(whatsapp, waText)} productId={product.id} className={buttonClass(canBuy ? "ghost" : "primary", "lg", "w-full border border-line")}>
          <WhatsAppIcon width={20} height={20} /> {available ? "Consultar por WhatsApp" : "Sin stock — consultanos"}
        </WhatsAppLink>
      )}

      <p className="rounded-[var(--radius-sm)] bg-surface-2 px-3 py-2 text-xs text-muted">
        No se cobra nada al hacer el pedido: te contactamos para confirmar el precio final y coordinar el pago y la entrega.
      </p>
    </div>
  );
}
