/**
 * Altas y cambios de productos pedidos al asistente (sin acceso a la base: se puede probar solo).
 *
 * El guardado lo hace la misma acción que el formulario del panel, que recibe el producto completo. Para un
 * cambio se parte del producto como está y se reemplazan solo los campos pedidos: el resto (descripción,
 * especificaciones, variantes, SEO…) se conserva tal cual.
 */

export type VariantSnapshot = {
  id: string;
  name: string;
  sku: string | null;
  price: number | null;
  compareAtPrice: number | null;
  stock: number | null;
  coverageM2: number | null;
  active: boolean;
};

export type ProductSnapshot = {
  slug: string;
  name: string;
  brand: string;
  model: string | null;
  categoryId: string | null;
  tagline: string | null;
  description: string;
  highlights: string[];
  specs: unknown;
  price: number | null;
  compareAtPrice: number | null;
  sku: string | null;
  stock: number | null;
  inStock: boolean;
  status: string;
  featured: boolean;
  coverageM2: number | null;
  maxSlopeDeg: number | null;
  warrantyMonths: number | null;
  weightKg: number | null;
  seoTitle: string | null;
  seoDescription: string | null;
  sortOrder: number;
  variants: VariantSnapshot[];
};

export type VariantChange = { varianteId: string; precio?: number; precioAnterior?: number | null; stock?: number; activa?: boolean };

/** Lo que el asistente puede pedir cambiar (o cargar, en un alta). */
export type ProductChanges = {
  nombre?: string;
  marca?: string;
  modelo?: string;
  frase?: string;
  descripcion?: string;
  precio?: number;
  precioAnterior?: number | null;
  sku?: string;
  stock?: number;
  hayStock?: boolean;
  estado?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  destacado?: boolean;
  coberturaM2?: number;
  pendienteMaxima?: number;
  garantiaMeses?: number;
  pesoKg?: number;
  variantes?: VariantChange[];
};

export const PRODUCT_STATUS_LABEL: Record<string, string> = { DRAFT: "Borrador", ACTIVE: "Publicado", ARCHIVED: "Archivado" };

const EMPTY: ProductSnapshot = {
  slug: "",
  name: "",
  brand: "",
  model: null,
  categoryId: null,
  tagline: null,
  description: "",
  highlights: [],
  specs: [],
  price: null,
  compareAtPrice: null,
  sku: null,
  stock: null,
  inStock: true,
  status: "DRAFT",
  featured: false,
  coverageM2: null,
  maxSlopeDeg: null,
  warrantyMonths: null,
  weightKg: null,
  seoTitle: null,
  seoDescription: null,
  sortOrder: 0,
  variants: [],
};

/** Campo simple → [campo del producto, etiqueta para la tarjeta, tipo de valor] */
const FIELDS: [keyof ProductChanges, keyof ProductSnapshot, string, "text" | "money" | "int" | "bool" | "status" | "decimal"][] = [
  ["nombre", "name", "Nombre", "text"],
  ["marca", "brand", "Marca", "text"],
  ["modelo", "model", "Modelo", "text"],
  ["frase", "tagline", "Frase corta", "text"],
  ["descripcion", "description", "Descripción", "text"],
  ["precio", "price", "Precio", "money"],
  ["precioAnterior", "compareAtPrice", "Precio anterior (tachado)", "money"],
  ["sku", "sku", "SKU", "text"],
  ["stock", "stock", "Stock", "int"],
  ["hayStock", "inStock", "Hay stock", "bool"],
  ["estado", "status", "Estado", "status"],
  ["destacado", "featured", "Destacado", "bool"],
  ["coberturaM2", "coverageM2", "Cobertura (m²)", "int"],
  ["pendienteMaxima", "maxSlopeDeg", "Pendiente máxima (°)", "int"],
  ["garantiaMeses", "warrantyMonths", "Garantía (meses)", "int"],
  ["pesoKg", "weightKg", "Peso (kg)", "decimal"],
];

const s = (v: unknown) => (v == null ? "" : String(v));

function show(v: unknown, kind: string, currency: string): string {
  if (v == null || v === "") return "sin dato";
  if (kind === "money") return `${currency} ${Number(v).toLocaleString("es-AR")}`;
  if (kind === "bool") return v ? "sí" : "no";
  if (kind === "status") return PRODUCT_STATUS_LABEL[String(v)] ?? String(v);
  if (kind === "text") {
    const t = String(v);
    return t.length > 80 ? `“${t.slice(0, 80)}…”` : t;
  }
  return Number(v).toLocaleString("es-AR");
}

/** Aplica los cambios pedidos sobre el producto como está (o sobre uno vacío, en un alta). */
function apply(before: ProductSnapshot, c: ProductChanges): ProductSnapshot {
  const after: ProductSnapshot = { ...before, variants: before.variants.map((v) => ({ ...v })) };
  for (const [key, field] of FIELDS) {
    if (c[key] !== undefined) (after as Record<string, unknown>)[field] = c[key];
  }
  for (const vc of c.variantes ?? []) {
    const v = after.variants.find((x) => x.id === vc.varianteId);
    if (!v) continue;
    if (vc.precio !== undefined) v.price = vc.precio;
    if (vc.precioAnterior !== undefined) v.compareAtPrice = vc.precioAnterior;
    if (vc.stock !== undefined) v.stock = vc.stock;
    if (vc.activa !== undefined) v.active = vc.activa;
  }
  return after;
}

/** Campos del formulario de producto del panel, con el producto completo ya modificado. */
export function productFormEntries(productId: string | null, before: ProductSnapshot | null, changes: ProductChanges): Record<string, string> {
  const p = apply(before ?? EMPTY, changes);
  return {
    ...(productId ? { productId } : {}),
    name: p.name,
    slug: p.slug,
    brand: p.brand,
    model: s(p.model),
    categoryId: s(p.categoryId),
    tagline: s(p.tagline),
    description: p.description,
    highlights: p.highlights.join("\n"),
    specs: JSON.stringify(p.specs ?? []),
    variants: JSON.stringify(p.variants),
    price: s(p.price),
    compareAtPrice: s(p.compareAtPrice),
    sku: s(p.sku),
    stock: s(p.stock),
    inStock: p.inStock ? "on" : "",
    status: p.status,
    featured: p.featured ? "on" : "",
    coverageM2: s(p.coverageM2),
    maxSlopeDeg: s(p.maxSlopeDeg),
    warrantyMonths: s(p.warrantyMonths),
    weightKg: s(p.weightKg),
    seoTitle: s(p.seoTitle),
    seoDescription: s(p.seoDescription),
    sortOrder: s(p.sortOrder),
  };
}

/** Renglones "Campo: antes → después" para la tarjeta de un cambio. Solo los que cambian de verdad. */
export function productChangeLines(before: ProductSnapshot, changes: ProductChanges, currency: string): string[] {
  const lines: string[] = [];
  for (const [key, field, label, kind] of FIELDS) {
    if (changes[key] === undefined) continue;
    const a = before[field];
    const b = changes[key];
    if ((a ?? null) === (b ?? null) || (kind !== "text" && a != null && b != null && Number(a) === Number(b))) continue;
    lines.push(`${label}: ${show(a, kind, currency)} → ${show(b, kind, currency)}`);
  }
  for (const vc of changes.variantes ?? []) {
    const v = before.variants.find((x) => x.id === vc.varianteId);
    if (!v) continue;
    const parts: string[] = [];
    if (vc.precio !== undefined && vc.precio !== v.price) parts.push(`precio ${show(v.price, "money", currency)} → ${show(vc.precio, "money", currency)}`);
    if (vc.precioAnterior !== undefined && vc.precioAnterior !== v.compareAtPrice) parts.push(`precio anterior ${show(v.compareAtPrice, "money", currency)} → ${show(vc.precioAnterior, "money", currency)}`);
    if (vc.stock !== undefined && vc.stock !== v.stock) parts.push(`stock ${show(v.stock, "int", currency)} → ${show(vc.stock, "int", currency)}`);
    if (vc.activa !== undefined && vc.activa !== v.active) parts.push(`activa ${show(v.active, "bool", currency)} → ${show(vc.activa, "bool", currency)}`);
    if (parts.length) lines.push(`Variante ${v.name}: ${parts.join(", ")}`);
  }
  return lines;
}

/** Renglones con los datos de un alta. */
export function productCreateLines(changes: ProductChanges, currency: string): string[] {
  const lines: string[] = [];
  for (const [key, , label, kind] of FIELDS) {
    if (key === "estado" || changes[key] === undefined || changes[key] === null) continue;
    lines.push(`${label}: ${show(changes[key], kind, currency)}`);
  }
  const status = changes.estado ?? "DRAFT";
  lines.push(`Estado: ${PRODUCT_STATUS_LABEL[status]}${status === "DRAFT" ? " (no se ve en la tienda)" : ""}`);
  return lines;
}

/** Motivo por el que un cambio no se puede aplicar, o null si está bien. */
export function checkProductEdit(before: ProductSnapshot, changes: ProductChanges): string | null {
  const active = before.variants.filter((v) => v.active);
  if (active.length && (changes.precio !== undefined || changes.precioAnterior !== undefined)) {
    return `Este producto tiene variantes (${active.map((v) => v.name).join(", ")}): el precio se cambia en cada variante.`;
  }
  for (const vc of changes.variantes ?? []) {
    if (!before.variants.some((v) => v.id === vc.varianteId)) return "Una de las variantes no existe en este producto. Buscalo de nuevo con buscar_productos.";
  }
  if (!productChangeLines(before, changes, "").length) return "No hay ningún cambio para hacer.";
  return null;
}
