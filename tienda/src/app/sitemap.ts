import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Sitemap de la tienda pública (productos activos + páginas fijas). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.appUrl;
  const [settings, products] = await Promise.all([
    getSettings(),
    db.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true }, orderBy: { sortOrder: "asc" } }).catch(() => []),
  ]);
  const pages: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/productos`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/contacto`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/legales/terminos`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legales/privacidad`, changeFrequency: "yearly", priority: 0.2 },
  ];
  if (settings.features.regretButton.enabled) pages.push({ url: `${base}/arrepentimiento`, changeFrequency: "yearly", priority: 0.2 });
  return [
    ...pages,
    ...products.map((p) => ({ url: `${base}/productos/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
