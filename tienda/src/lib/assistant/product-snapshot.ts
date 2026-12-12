import "server-only";
import { db } from "@/lib/db";
import type { ProductSnapshot } from "./product-core";

const n = (v: { toString(): string } | null) => (v == null ? null : Number(v.toString()));

/** El producto tal como está, con lo necesario para volver a guardarlo completo. */
export async function loadProductSnapshot(id: string): Promise<ProductSnapshot | null> {
  const p = await db.product.findUnique({
    where: { id },
    select: {
      slug: true,
      name: true,
      brand: true,
      model: true,
      categoryId: true,
      tagline: true,
      description: true,
      highlights: true,
      specs: true,
      price: true,
      compareAtPrice: true,
      sku: true,
      stock: true,
      inStock: true,
      status: true,
      featured: true,
      coverageM2: true,
      maxSlopeDeg: true,
      warrantyMonths: true,
      weightKg: true,
      seoTitle: true,
      seoDescription: true,
      sortOrder: true,
      variants: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, sku: true, price: true, compareAtPrice: true, stock: true, coverageM2: true, active: true } },
    },
  });
  if (!p) return null;
  return {
    ...p,
    price: n(p.price),
    compareAtPrice: n(p.compareAtPrice),
    weightKg: n(p.weightKg),
    variants: p.variants.map((v) => ({ ...v, price: n(v.price), compareAtPrice: n(v.compareAtPrice) })),
  };
}
