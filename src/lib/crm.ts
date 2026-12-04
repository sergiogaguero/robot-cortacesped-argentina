/**
 * Productos desde el CRM (la tienda, tienda/ en este repo).
 *
 * El CRM manda qué modelos se publican, su precio, sus versiones y si hay stock. Los textos, fotos y
 * fichas técnicas siguen en src/content/products/<slug>.json: un producto del CRM aparece en la web
 * solo si tiene su ficha ahí. Los precios del CRM son finales (IVA incluido) y se muestran tal cual.
 *
 * Si el CRM no responde al publicar, se usan los JSON como están (aviso en el log del build).
 */

/** Tienda/CRM por defecto. Se puede cambiar con PUBLIC_CRM_URL (o PUBLIC_STORE_URL). */
export const DEFAULT_CRM_URL = "https://robots-cortacesped-tienda.vercel.app";

export type CrmVariant = { name: string; price: number | null; coverageM2: number | null };
export type CrmProduct = {
  slug: string;
  name: string;
  price: number | null;
  inStock: boolean;
  coverageM2: number | null;
  variants: CrmVariant[];
};

type LocalVariant = { id: string; label: string; coverageM2: number; priceUSD: number | null };
/** Ficha de src/content/products (solo los campos que toca el CRM; el resto pasa igual). */
export type LocalProduct = {
  slug: string;
  priceUSD: number | null;
  inStock: boolean;
  coverageM2: number;
  variants?: LocalVariant[];
  [key: string]: unknown;
};

const positive = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Valida la respuesta de /api/public/products. null = respuesta inválida. */
export function parseCrmResponse(json: unknown): CrmProduct[] | null {
  const list = (json as { products?: unknown } | null)?.products;
  if (!Array.isArray(list)) return null;
  const out: CrmProduct[] = [];
  for (const raw of list) {
    const p = raw as Record<string, unknown> | null;
    const slug = text(p?.slug);
    if (!p || !/^[a-z0-9-]+$/.test(slug)) continue;
    const variants = Array.isArray(p.variants) ? p.variants : [];
    out.push({
      slug,
      name: text(p.name),
      price: positive(p.price),
      inStock: p.inStock !== false,
      coverageM2: positive(p.coverageM2),
      variants: variants.map((v) => {
        const x = (v ?? {}) as Record<string, unknown>;
        return { name: text(x.name), price: positive(x.price), coverageM2: positive(x.coverageM2) };
      }),
    });
  }
  return out;
}

export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Versiones del CRM con la etiqueta e id de la ficha cuando coinciden (por superficie o por nombre). */
function mergeVariants(local: LocalVariant[], crm: CrmVariant[], slug: string, warnings: string[]): LocalVariant[] {
  const out: LocalVariant[] = [];
  for (const v of crm) {
    if (v.coverageM2 === null) {
      warnings.push(`${slug}: la versión "${v.name}" no tiene superficie en el CRM; no se publica.`);
      continue;
    }
    const match =
      local.find((l) => l.coverageM2 === v.coverageM2) ?? local.find((l) => l.label.toLowerCase() === v.name.toLowerCase());
    out.push({
      id: match?.id ?? (slugify(v.name) || String(v.coverageM2)),
      label: match?.label ?? v.name,
      coverageM2: v.coverageM2,
      priceUSD: v.price,
    });
  }
  return out.sort((a, b) => a.coverageM2 - b.coverageM2);
}

/**
 * Cruza las fichas locales con el CRM.
 * - Se publican los productos activos del CRM que tienen ficha (en el orden de las fichas).
 * - Precio, versiones, superficie y stock salen del CRM.
 * - crm = null (no respondió): quedan las fichas como están.
 */
export function mergeWithCrm(local: LocalProduct[], crm: CrmProduct[] | null): { products: LocalProduct[]; warnings: string[] } {
  const warnings: string[] = [];
  if (crm === null) {
    warnings.push("No se pudo leer el CRM: se publican los productos con los datos de src/content/products.");
    return { products: local, warnings };
  }
  const bySlug = new Map(crm.map((p) => [p.slug, p]));
  for (const p of crm) {
    if (!local.some((l) => l.slug === p.slug)) {
      warnings.push(`${p.slug}: está activo en el CRM pero no tiene ficha en src/content/products/${p.slug}.json; no se publica.`);
    }
  }
  const products: LocalProduct[] = [];
  for (const l of local) {
    const c = bySlug.get(l.slug);
    if (!c) {
      warnings.push(`${l.slug}: no está activo en el CRM; no se publica.`);
      continue;
    }
    const variants = mergeVariants(l.variants ?? [], c.variants, l.slug, warnings);
    if (variants.length >= 2) {
      const prices = variants.map((v) => v.priceUSD).filter((x): x is number => x !== null);
      products.push({
        ...l,
        variants,
        priceUSD: prices.length ? Math.min(...prices) : null,
        coverageM2: Math.max(...variants.map((v) => v.coverageM2)),
        inStock: c.inStock,
      });
    } else {
      const { variants: _omit, ...rest } = l;
      void _omit;
      products.push({
        ...rest,
        priceUSD: variants[0]?.priceUSD ?? c.price,
        coverageM2: variants[0]?.coverageM2 ?? c.coverageM2 ?? l.coverageM2,
        inStock: c.inStock,
      });
    }
  }
  return { products, warnings };
}

/** Lee el catálogo del CRM. null si no responde a tiempo o la respuesta no sirve. */
export async function fetchCrmProducts(baseUrl: string, fetchFn: typeof fetch = fetch, timeoutMs = 10_000): Promise<CrmProduct[] | null> {
  try {
    const res = await fetchFn(`${baseUrl.replace(/\/$/, "")}/api/public/products`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return parseCrmResponse(await res.json());
  } catch {
    return null;
  }
}
