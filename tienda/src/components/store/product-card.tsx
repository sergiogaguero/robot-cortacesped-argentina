import Link from "next/link";
import type { PublicProduct } from "@/lib/catalog";
import type { PriceView } from "@/lib/pricing";
import { Badge } from "@/components/ui";
import { PriceBlock } from "./price";
import { ProductImage } from "./product-image";

/** Tarjeta de producto para grillas (home y catálogo). */
export function ProductCard({ product, view, rate, priority = false }: { product: PublicProduct; view: PriceView | null; rate: number; priority?: boolean }) {
  const img = product.images[0];
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[var(--radius)] border border-line bg-surface shadow-[var(--shadow)] transition-shadow focus-within:ring-2 focus-within:ring-primary">
      <div className="relative aspect-square bg-surface-2">
        <ProductImage src={img?.src} alt={img?.alt ?? product.name} loading={priority ? "eager" : "lazy"} className="p-4 transition-transform duration-300 group-hover:scale-[1.03]" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.featured && <Badge tone="accent">Destacado</Badge>}
          {!product.inStock && <Badge tone="warning">Sin stock</Badge>}
          {view?.compareAt != null && <Badge tone="danger">Oferta</Badge>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{product.brand}</p>
          <h3 className="mt-0.5 text-base font-bold leading-snug text-fg">
            <Link href={`/productos/${product.slug}`} className="after:absolute after:inset-0 focus:outline-none">
              {product.name}
            </Link>
          </h3>
          {product.tagline && <p className="mt-1 line-clamp-2 text-sm text-muted">{product.tagline}</p>}
        </div>
        <SpecChips product={product} small />
        <div className="mt-auto flex items-end justify-between gap-3 pt-1">
          <PriceBlock view={view} rate={rate} variant="compact" fromLabel={product.variants.length > 1} />
          <span aria-hidden className="shrink-0 text-sm font-semibold text-primary">
            Ver →
          </span>
        </div>
      </div>
    </article>
  );
}

/** Chips de superficie, pendiente y garantía. */
export function SpecChips({ product, small = false }: { product: Pick<PublicProduct, "coverageM2" | "maxSlopeDeg" | "warrantyMonths">; small?: boolean }) {
  const chips = [
    product.coverageM2 ? `Hasta ${product.coverageM2.toLocaleString("es-AR")} m²` : null,
    product.maxSlopeDeg ? `Pendiente ${product.maxSlopeDeg}°` : null,
    product.warrantyMonths ? `Garantía ${product.warrantyMonths >= 12 && product.warrantyMonths % 12 === 0 ? `${product.warrantyMonths / 12} ${product.warrantyMonths === 12 ? "año" : "años"}` : `${product.warrantyMonths} meses`}` : null,
  ].filter(Boolean) as string[];
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Características principales">
      {chips.map((c) => (
        <li key={c} className={`rounded-full bg-primary-soft font-medium text-primary ${small ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"}`}>
          {c}
        </li>
      ))}
    </ul>
  );
}
