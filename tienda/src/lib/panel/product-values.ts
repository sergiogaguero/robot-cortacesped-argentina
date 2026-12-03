import "server-only";
import type { Prisma } from "@prisma/client";
import type { ProductFormValues, SpecGroup } from "@/components/panel/product-form";

const s = (v: unknown) => (v == null ? "" : String(Number.isFinite(Number(v)) && typeof v === "object" ? Number(v) : v));

type ProductWithVariants = Prisma.ProductGetPayload<{ include: { variants: true } }>;

/** Producto de la base → valores iniciales del formulario (sin Decimals). */
export function productToFormValues(p: ProductWithVariants): ProductFormValues {
  const specs = (Array.isArray(p.specs) ? p.specs : []) as unknown as SpecGroup[];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    brand: p.brand,
    model: p.model ?? "",
    categoryId: p.categoryId ?? "",
    tagline: p.tagline ?? "",
    description: p.description,
    highlights: p.highlights,
    specs: specs.map((g) => ({ category: String(g?.category ?? ""), items: (Array.isArray(g?.items) ? g.items : []).map((i) => ({ label: String(i?.label ?? ""), value: String(i?.value ?? "") })) })),
    price: s(p.price),
    compareAtPrice: s(p.compareAtPrice),
    sku: p.sku ?? "",
    stock: s(p.stock),
    inStock: p.inStock,
    status: p.status,
    featured: p.featured,
    coverageM2: s(p.coverageM2),
    maxSlopeDeg: s(p.maxSlopeDeg),
    warrantyMonths: s(p.warrantyMonths),
    weightKg: s(p.weightKg),
    seoTitle: p.seoTitle ?? "",
    seoDescription: p.seoDescription ?? "",
    sortOrder: String(p.sortOrder),
    variants: [...p.variants]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku ?? "",
        price: s(v.price),
        compareAtPrice: s(v.compareAtPrice),
        stock: s(v.stock),
        coverageM2: s(v.coverageM2),
        active: v.active,
      })),
  };
}

export const emptyProductValues: ProductFormValues = {
  name: "",
  slug: "",
  brand: "",
  model: "",
  categoryId: "",
  tagline: "",
  description: "",
  highlights: [],
  specs: [],
  price: "",
  compareAtPrice: "",
  sku: "",
  stock: "",
  inStock: true,
  status: "DRAFT",
  featured: false,
  coverageM2: "",
  maxSlopeDeg: "",
  warrantyMonths: "",
  weightKg: "",
  seoTitle: "",
  seoDescription: "",
  sortOrder: "0",
  variants: [],
};
