import { listActiveProducts } from "@/lib/catalog";
import { env } from "@/lib/env";
import { getExchangeRate } from "@/lib/exchange";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Catálogo público (solo productos activos) para el sitio principal, robotscortacesped.com.ar.
 * El sitio lo lee al publicarse: de acá salen qué modelos se muestran, sus precios, versiones y stock.
 * Son datos públicos (los mismos que muestra la tienda), por eso se permite leerlos desde cualquier origen.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET() {
  const settings = await getSettings();
  const [products, rate] = await Promise.all([listActiveProducts({ sort: "superficie" }), getExchangeRate(settings)]);
  const absolute = (src: string) => (src.startsWith("/") ? `${env.appUrl}${src}` : src);
  return Response.json(
    {
      /** Moneda en la que están los precios (los precios son finales, como los muestra la tienda). */
      currency: settings.currency.base,
      exchangeRate: { rate: rate.rate, source: rate.source, fetchedAt: rate.fetchedAt },
      products: products.map((p) => ({
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        model: p.model,
        tagline: p.tagline,
        description: p.description,
        featured: p.featured,
        highlights: p.highlights,
        specs: p.specs,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        inStock: p.inStock,
        coverageM2: p.coverageM2,
        maxSlopeDeg: p.maxSlopeDeg,
        warrantyMonths: p.warrantyMonths,
        url: `${env.appUrl}/productos/${p.slug}`,
        images: p.images.map((i) => ({ src: absolute(i.src), alt: i.alt })),
        variants: p.variants.map((v) => ({ name: v.name, price: v.price, compareAtPrice: v.compareAtPrice, coverageM2: v.coverageM2 })),
      })),
    },
    { headers: { ...CORS, "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
