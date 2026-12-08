import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { env } from "./env";
import { getSettings } from "./settings";

/**
 * Catálogo compartido entre marcas: esta tienda puede tomar modelos, precios y stock de otra
 * instalación (el "catálogo de origen"), leyendo su catálogo público (/api/public/products).
 * Así dos marcas que venden lo mismo muestran siempre el mismo producto al mismo precio.
 *
 * Qué pisa: nombre, textos, especificaciones, precios, versiones y "en stock".
 * Qué respeta: el estado del producto (activo / borrador / archivado), sus fotos si ya tiene,
 * su categoría y su SEO. Los productos propios que no están en el origen no se tocan.
 */

const optInt = z.number().int().nullish();
const optPrice = z.number().nonnegative().nullish();

const remoteSchema = z.object({
  currency: z.string(),
  products: z
    .array(
      z.object({
        slug: z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        name: z.string().min(1).max(200),
        brand: z.string().max(120).default(""),
        model: z.string().max(120).nullish(),
        tagline: z.string().max(300).nullish(),
        description: z.string().max(50000).nullish(),
        highlights: z.array(z.string().max(300)).max(40).default([]),
        specs: z.unknown().optional(),
        price: optPrice,
        compareAtPrice: optPrice,
        inStock: z.boolean().default(true),
        featured: z.boolean().optional(),
        coverageM2: optInt,
        maxSlopeDeg: optInt,
        warrantyMonths: optInt,
        images: z.array(z.object({ src: z.string().url().max(1000), alt: z.string().max(300).default("") })).max(30).default([]),
        variants: z
          .array(z.object({ name: z.string().min(1).max(120), price: optPrice, compareAtPrice: optPrice, coverageM2: optInt }))
          .max(30)
          .default([]),
      }),
    )
    .max(500),
});

export type CatalogSyncResult =
  | { ok: true; total: number; created: number; updated: number; notInSource: number }
  | { ok: false; error: string };

const norm = (s: string) => s.trim().toLowerCase();

export async function syncCatalogFromSource(): Promise<CatalogSyncResult> {
  const settings = await getSettings();
  const source = settings.integrations.catalogSource;
  if (!source.url) return { ok: false, error: "Falta la dirección de la tienda de origen" };

  let origin: URL;
  try {
    origin = new URL(source.url);
  } catch {
    return { ok: false, error: "La dirección de la tienda de origen no es válida" };
  }
  if (origin.protocol !== "https:") return { ok: false, error: "La dirección de la tienda de origen tiene que empezar con https://" };
  try {
    if (origin.host === new URL(env.appUrl).host) return { ok: false, error: "La tienda de origen no puede ser esta misma tienda" };
  } catch {
    /* APP_URL sin formato de URL: se sigue */
  }

  let json: unknown;
  try {
    const res = await fetch(`${origin.origin}/api/public/products`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { ok: false, error: `La tienda de origen respondió ${res.status}` };
    json = await res.json();
  } catch {
    return { ok: false, error: "No se pudo leer el catálogo de la tienda de origen" };
  }
  const parsed = remoteSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "El catálogo de origen tiene un formato que no se reconoce" };
  const remote = parsed.data;
  if (remote.currency !== settings.currency.base) {
    return { ok: false, error: `El catálogo de origen está en ${remote.currency} y esta tienda carga precios en ${settings.currency.base}. Igualá la moneda en Configuración → Moneda.` };
  }

  let created = 0;
  let updated = 0;
  for (const [index, p] of remote.products.entries()) {
    const fields = {
      name: p.name,
      brand: p.brand,
      model: p.model ?? null,
      tagline: p.tagline ?? null,
      highlights: p.highlights,
      specs: (Array.isArray(p.specs) ? p.specs : []) as Prisma.InputJsonValue,
      price: p.price ?? null,
      compareAtPrice: p.compareAtPrice ?? null,
      inStock: p.inStock,
      coverageM2: p.coverageM2 ?? null,
      maxSlopeDeg: p.maxSlopeDeg ?? null,
      warrantyMonths: p.warrantyMonths ?? null,
      ...(p.description != null ? { description: p.description } : {}),
    };
    const existing = await db.product.findUnique({
      where: { slug: p.slug },
      select: { id: true, variants: { select: { id: true, name: true } }, _count: { select: { images: true } } },
    });

    if (!existing) {
      await db.product.create({
        data: {
          ...fields,
          slug: p.slug,
          status: "ACTIVE",
          featured: p.featured ?? false,
          sortOrder: index,
          images: { create: p.images.map((img, i) => ({ url: img.src, alt: img.alt, sortOrder: i })) },
          variants: {
            create: p.variants.map((v, i) => ({ name: v.name, price: v.price ?? null, compareAtPrice: v.compareAtPrice ?? null, coverageM2: v.coverageM2 ?? null, sortOrder: i })),
          },
        },
      });
      created++;
      continue;
    }

    const remoteNames = new Set(p.variants.map((v) => norm(v.name)));
    await db.$transaction([
      db.product.update({ where: { id: existing.id }, data: fields }),
      // Versiones que ya no están en el origen: se desactivan (no se borran porque pueden tener pedidos).
      ...existing.variants.filter((v) => !remoteNames.has(norm(v.name))).map((v) => db.productVariant.update({ where: { id: v.id }, data: { active: false } })),
      ...p.variants.map((v, i) => {
        const local = existing.variants.find((l) => norm(l.name) === norm(v.name));
        const data = { price: v.price ?? null, compareAtPrice: v.compareAtPrice ?? null, coverageM2: v.coverageM2 ?? null, sortOrder: i, active: true };
        return local
          ? db.productVariant.update({ where: { id: local.id }, data })
          : db.productVariant.create({ data: { ...data, name: v.name, productId: existing.id } });
      }),
      ...(existing._count.images === 0 && p.images.length
        ? [db.productImage.createMany({ data: p.images.map((img, i) => ({ productId: existing.id, url: img.src, alt: img.alt, sortOrder: i })) })]
        : []),
    ]);
    updated++;
  }

  const notInSource = await db.product.count({ where: { status: "ACTIVE", slug: { notIn: remote.products.map((p) => p.slug) } } });
  return { ok: true, total: remote.products.length, created, updated, notInSource };
}
