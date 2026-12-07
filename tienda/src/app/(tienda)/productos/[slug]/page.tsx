import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { marked } from "marked";
import { getActiveProductBySlug } from "@/lib/catalog";
import { getStore, productPriceView, appUrl } from "@/lib/store/server";
import { Gallery } from "@/components/store/gallery";
import { PurchaseBox } from "@/components/store/purchase-box";
import { SpecChips } from "@/components/store/product-card";
import { TrackProductView } from "@/components/store/tracker";
import { CheckIcon } from "@/components/store/icons";
import type { PriceView } from "@/lib/pricing";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getActiveProductBySlug(slug);
  if (!p) return { title: "Producto no encontrado" };
  const title = p.seoTitle || `${p.name}${p.brand && !p.name.includes(p.brand) ? ` — ${p.brand}` : ""}`;
  const description = p.seoDescription || p.tagline || `${p.name}: precio, características y especificaciones.`;
  const images = p.images.slice(0, 1).map((i) => ({ url: i.src, alt: i.alt }));
  return {
    title,
    description,
    alternates: { canonical: `/productos/${p.slug}` },
    openGraph: { title, description, images, url: `/productos/${p.slug}` },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, { settings, rate }] = await Promise.all([getActiveProductBySlug(slug), getStore()]);
  if (!product) notFound();

  // Un precio por versión (se calcula acá para no mandar la configuración al navegador)
  const views: Record<string, PriceView | null> = { "": productPriceView(product, settings, rate) };
  for (const v of product.variants) views[v.id] = productPriceView(product, settings, rate, v.id);

  // Descripción en Markdown (la escribe el administrador)
  const descriptionHtml = product.description ? await marked.parse(product.description, { async: true, gfm: true }) : "";
  const specs = product.specs.filter((g) => g?.items?.length);

  // Datos estructurados (Google)
  const url = `${appUrl()}/productos/${product.slug}`;
  const prices = [product.price, ...product.variants.map((v) => v.price)].filter((n): n is number => n != null);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    brand: { "@type": "Brand", name: product.brand },
    ...(product.model ? { model: product.model, mpn: product.model } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    description: product.seoDescription || product.tagline || undefined,
    image: product.images.map((i) => (i.src.startsWith("http") ? i.src : `${appUrl()}${i.src}`)),
    url,
    ...(prices.length
      ? {
          offers:
            product.variants.length > 1
              ? {
                  "@type": "AggregateOffer",
                  priceCurrency: settings.currency.base,
                  lowPrice: Math.min(...prices),
                  highPrice: Math.max(...prices),
                  offerCount: product.variants.length,
                  availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                }
              : {
                  "@type": "Offer",
                  priceCurrency: settings.currency.base,
                  price: Math.min(...prices),
                  availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                  url,
                  seller: { "@type": "Organization", name: settings.store.name },
                },
        }
      : {}),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <TrackProductView productId={product.id} name={product.name} value={product.price} currency={settings.currency.base} />

      <nav aria-label="Ruta de navegación" className="mb-4 text-sm text-muted">
        <Link href="/" className="hover:underline">Inicio</Link> <span aria-hidden>/</span>{" "}
        <Link href="/productos" className="hover:underline">Productos</Link> <span aria-hidden>/</span>{" "}
        <span className="text-fg">{product.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Gallery images={product.images} name={product.name} />

        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-muted">{product.brand}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight text-fg">{product.name}</h1>
          {product.tagline && <p className="mt-2 text-lg text-muted">{product.tagline}</p>}
          <div className="mt-4">
            <SpecChips product={product} />
          </div>
          <div className="mt-6 rounded-[var(--radius)] border border-line bg-surface p-5 shadow-[var(--shadow)]">
            <PurchaseBox
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                image: product.images[0]?.src ?? null,
                inStock: product.inStock,
                stock: product.stock,
                variants: product.variants.map((v) => ({ id: v.id, name: v.name, stock: v.stock, coverageM2: v.coverageM2 })),
              }}
              views={views}
              rate={rate}
              whatsapp={settings.store.whatsapp}
              stockTracking={settings.features.stockTracking.enabled}
            />
          </div>
          {settings.store.sellerLegend && <p className="mt-3 text-xs font-medium text-muted">{settings.store.sellerLegend}</p>}
          {product.highlights.length > 0 && (
            <ul className="mt-6 space-y-2">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2 text-sm text-fg">
                  <CheckIcon className="mt-0.5 shrink-0 text-primary" width={18} height={18} />
                  {h}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[3fr_2fr]">
        {descriptionHtml && (
          <section aria-labelledby="desc-title">
            <h2 id="desc-title" className="mb-2 text-2xl font-bold text-fg">Descripción</h2>
            <div className="prose-theme" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
          </section>
        )}
        {specs.length > 0 && (
          <section aria-labelledby="specs-title">
            <h2 id="specs-title" className="mb-4 text-2xl font-bold text-fg">Especificaciones</h2>
            <div className="space-y-4">
              {specs.map((g) => (
                <div key={g.category} className="overflow-hidden rounded-[var(--radius)] border border-line bg-surface">
                  <h3 className="border-b border-line bg-surface-2 px-4 py-2 text-sm font-semibold text-fg">{g.category}</h3>
                  <dl className="divide-y divide-line">
                    {g.items.map((it) => (
                      <div key={it.label} className="grid grid-cols-2 gap-3 px-4 py-2 text-sm">
                        <dt className="text-muted">{it.label}</dt>
                        <dd className="text-fg">{it.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
