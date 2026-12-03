import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

export type SpecGroup = { category: string; items: { label: string; value: string }[] };

const productInclude = {
  images: { orderBy: { sortOrder: "asc" } },
  variants: { where: { active: true }, orderBy: { sortOrder: "asc" } },
  category: true,
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function imageUrl(img: { mediaId: string | null; url: string | null }): string {
  if (img.mediaId) return `/api/media/${img.mediaId}`;
  return img.url ?? "/brand/placeholder.svg";
}

const num = (d: Prisma.Decimal | null | undefined) => (d == null ? null : Number(d));

/** Producto listo para la UI (sin Decimals, con URLs de imágenes). */
export function toPublicProduct(p: ProductRow) {
  const variants = p.variants.map((v) => ({
    id: v.id,
    name: v.name,
    sku: v.sku,
    price: num(v.price) ?? num(p.price),
    compareAtPrice: num(v.compareAtPrice),
    stock: v.stock,
    coverageM2: v.coverageM2,
  }));
  const prices = [num(p.price), ...variants.map((v) => v.price)].filter((n): n is number => n != null);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    model: p.model,
    tagline: p.tagline,
    description: p.description,
    highlights: p.highlights,
    specs: (Array.isArray(p.specs) ? p.specs : []) as SpecGroup[],
    price: variants.length ? Math.min(...prices) : num(p.price),
    compareAtPrice: num(p.compareAtPrice),
    sku: p.sku,
    stock: p.stock,
    inStock: p.inStock,
    status: p.status,
    featured: p.featured,
    coverageM2: p.coverageM2,
    maxSlopeDeg: p.maxSlopeDeg,
    warrantyMonths: p.warrantyMonths,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
    images: p.images.map((i) => ({ id: i.id, src: imageUrl(i), alt: i.alt || p.name })),
    variants,
  };
}

export type PublicProduct = ReturnType<typeof toPublicProduct>;

export async function listActiveProducts(opts: { category?: string; brand?: string; q?: string; sort?: string } = {}) {
  const where: Prisma.ProductWhereInput = { status: "ACTIVE" };
  if (opts.category) where.category = { slug: opts.category };
  if (opts.brand) where.brand = opts.brand;
  if (opts.q) {
    where.OR = [
      { name: { contains: opts.q, mode: "insensitive" } },
      { brand: { contains: opts.q, mode: "insensitive" } },
      { tagline: { contains: opts.q, mode: "insensitive" } },
    ];
  }
  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    opts.sort === "precio-asc"
      ? [{ price: "asc" }]
      : opts.sort === "precio-desc"
        ? [{ price: "desc" }]
        : opts.sort === "superficie"
          ? [{ coverageM2: "asc" }]
          : [{ featured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }];
  const rows = await db.product.findMany({ where, include: productInclude, orderBy });
  return rows.map(toPublicProduct);
}

export async function getActiveProductBySlug(slug: string) {
  const row = await db.product.findFirst({ where: { slug, status: "ACTIVE" }, include: productInclude });
  return row ? toPublicProduct(row) : null;
}

/** Para el carrito/checkout: precios reales desde la base (nunca confiar en el navegador). */
export async function getProductsForCart(ids: string[]) {
  const rows = await db.product.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, include: productInclude });
  return rows.map(toPublicProduct);
}

export async function listBrands(): Promise<string[]> {
  const rows = await db.product.findMany({ where: { status: "ACTIVE" }, distinct: ["brand"], select: { brand: true }, orderBy: { brand: "asc" } });
  return rows.map((r) => r.brand);
}

export async function listCategories() {
  return db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}
