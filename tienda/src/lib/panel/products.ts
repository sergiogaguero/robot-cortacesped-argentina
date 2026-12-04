"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma, ProductStatus } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";
import { saveUpload } from "@/lib/media";
import { rebuildWeb } from "@/lib/web-sync";
import { checkbox, formObject, optNum, optStr, zodState, type ActionState } from "./common";

const id = z.string().min(1).max(40);

const specsSchema = z
  .array(
    z.object({
      category: z.string().trim().max(80),
      items: z.array(z.object({ label: z.string().trim().max(120), value: z.string().trim().max(500) })).max(100),
    }),
  )
  .max(30)
  // Se descartan filas y grupos vacíos
  .transform((groups) =>
    groups
      .map((g) => ({ category: g.category, items: g.items.filter((i) => i.label || i.value) }))
      .filter((g) => g.category || g.items.length),
  );

const variantSchema = z.object({
  id: z.string().max(40).optional().nullable(),
  name: z.string().trim().min(1, "Cada variante necesita un nombre").max(120),
  sku: optStr(60),
  price: optNum({ min: 0 }),
  compareAtPrice: optNum({ min: 0 }),
  stock: optNum({ min: 0, int: true }),
  coverageM2: optNum({ min: 0, int: true }),
  active: z.boolean().default(true),
});

const jsonField = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => {
    if (typeof v !== "string" || !v.trim()) return [];
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  }, schema);

const productSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre").max(160),
  slug: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => slugify(v ?? "")),
  brand: z.string().trim().min(1, "Ingresá la marca").max(80),
  model: optStr(80),
  categoryId: optStr(40),
  tagline: optStr(200),
  description: z.string().max(50000).default(""),
  highlights: z
    .string()
    .max(5000)
    .optional()
    .transform((v) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 20)),
  specs: jsonField(specsSchema),
  variants: jsonField(z.array(variantSchema).max(50)),
  price: optNum({ min: 0 }),
  compareAtPrice: optNum({ min: 0 }),
  sku: optStr(60),
  stock: optNum({ min: 0, int: true }),
  inStock: checkbox,
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]),
  featured: checkbox,
  coverageM2: optNum({ min: 0, int: true }),
  maxSlopeDeg: optNum({ min: 0, max: 90, int: true }),
  warrantyMonths: optNum({ min: 0, max: 240, int: true }),
  weightKg: optNum({ min: 0, max: 9999 }),
  seoTitle: optStr(60),
  seoDescription: optStr(160),
  sortOrder: optNum({ int: true, min: -100000, max: 100000 }),
});

function refresh(productId?: string) {
  revalidatePath("/panel/productos");
  if (productId) revalidatePath(`/panel/productos/${productId}`);
  // La tienda muestra el catálogo: se revalida todo el árbol
  revalidatePath("/", "layout");
}

/** Crea o actualiza un producto (con sus variantes). */
export async function saveProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const obj = formObject(fd);
  const productId = obj.productId ? id.safeParse(obj.productId) : null;
  if (productId && !productId.success) return { error: "Producto inválido" };
  const parsed = productSchema.safeParse(obj);
  if (!parsed.success) return zodState(parsed.error);
  const { variants, ...p } = parsed.data;
  if (variants == null) return { error: "No se pudieron leer las variantes" };
  if (p.specs == null) return { error: "No se pudieron leer las especificaciones" };

  const slug = p.slug || slugify(p.name);
  if (!slug) return { error: "Revisá los datos marcados", fieldErrors: { slug: "Slug inválido" } };
  const clash = await db.product.findFirst({ where: { slug, ...(productId ? { NOT: { id: productId.data } } : {}) }, select: { id: true } });
  if (clash) return { error: "Revisá los datos marcados", fieldErrors: { slug: "Ya hay otro producto con ese slug" } };
  if (p.categoryId && !(await db.category.count({ where: { id: p.categoryId } }))) {
    return { error: "Revisá los datos marcados", fieldErrors: { categoryId: "Categoría inválida" } };
  }

  // Con variantes: el precio del producto es el de la variante activa más barata
  const variantPrices = variants.filter((v) => v.active && v.price != null).map((v) => v.price as number);
  const price = variantPrices.length ? Math.min(...variantPrices) : p.price;

  const data = {
    name: p.name,
    slug,
    brand: p.brand,
    model: p.model,
    categoryId: p.categoryId,
    tagline: p.tagline,
    description: p.description,
    highlights: p.highlights,
    specs: p.specs as Prisma.InputJsonValue,
    price,
    compareAtPrice: p.compareAtPrice,
    sku: p.sku,
    stock: p.stock,
    inStock: p.inStock,
    status: p.status as ProductStatus,
    featured: p.featured,
    coverageM2: p.coverageM2,
    maxSlopeDeg: p.maxSlopeDeg,
    warrantyMonths: p.warrantyMonths,
    weightKg: p.weightKg,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    sortOrder: p.sortOrder ?? 0,
  };

  const variantData = (v: (typeof variants)[number], i: number) => ({
    name: v.name,
    sku: v.sku,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    stock: v.stock,
    coverageM2: v.coverageM2,
    active: v.active,
    sortOrder: i,
  });

  if (!productId) {
    const created = await db.product.create({ data: { ...data, variants: { create: variants.map(variantData) } } });
    await audit(user.id, "product.create", "Product", created.id, { name: created.name, slug });
    await rebuildWeb("producto creado");
    refresh();
    redirect(`/panel/productos/${created.id}?creado=1`);
  }

  const pid = productId.data;
  const existing = await db.product.findUnique({ where: { id: pid }, include: { variants: { select: { id: true } } } });
  if (!existing) return { error: "El producto no existe" };
  const existingIds = new Set(existing.variants.map((v) => v.id));
  const keepIds = new Set(variants.map((v) => v.id).filter((v): v is string => !!v && existingIds.has(v)));
  await db.$transaction([
    db.product.update({ where: { id: pid }, data }),
    db.productVariant.deleteMany({ where: { productId: pid, id: { notIn: [...keepIds] } } }),
  ]);
  // Las variantes se guardan en orden para devolver sus IDs al formulario
  const variantIds: string[] = [];
  for (const [i, v] of variants.entries()) {
    const row =
      v.id && keepIds.has(v.id)
        ? await db.productVariant.update({ where: { id: v.id }, data: variantData(v, i), select: { id: true } })
        : await db.productVariant.create({ data: { ...variantData(v, i), productId: pid }, select: { id: true } });
    variantIds.push(row.id);
  }
  const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => {
    const before = existing[k as keyof typeof existing];
    const after = data[k];
    return JSON.stringify(before == null ? null : typeof before === "object" && "toNumber" in (before as object) ? Number(before) : before) !== JSON.stringify(after ?? null);
  });
  await audit(user.id, "product.update", "Product", pid, { changed, variants: variants.length });
  await rebuildWeb("producto actualizado");
  refresh(pid);
  if (existing.slug !== slug) revalidatePath(`/productos/${existing.slug}`);
  return { ok: true, message: "Producto guardado", data: { variantIds } };
}

/** Duplica un producto (queda en borrador). */
export async function duplicateProduct(fd: FormData): Promise<void> {
  const user = await requireStaff();
  const pid = id.parse(fd.get("productId"));
  const src = await db.product.findUniqueOrThrow({ where: { id: pid }, include: { variants: true, images: true } });
  let slug = `${src.slug}-copia`;
  for (let n = 2; await db.product.count({ where: { slug } }); n++) slug = `${src.slug}-copia-${n}`;
  const { id: _id, createdAt: _c, updatedAt: _u, variants, images, ...rest } = src;
  void _id; void _c; void _u;
  const copy = await db.product.create({
    data: {
      ...rest,
      specs: (src.specs ?? []) as Prisma.InputJsonValue,
      slug,
      name: `${src.name} (copia)`,
      status: "DRAFT",
      featured: false,
      variants: {
        create: variants.map((v) => ({
          name: v.name, sku: v.sku, price: v.price, compareAtPrice: v.compareAtPrice, stock: v.stock, coverageM2: v.coverageM2, active: v.active, sortOrder: v.sortOrder,
        })),
      },
      images: { create: images.map((i) => ({ mediaId: i.mediaId, url: i.url, alt: i.alt, sortOrder: i.sortOrder })) },
    },
  });
  await audit(user.id, "product.duplicate", "Product", copy.id, { from: pid });
  refresh();
  redirect(`/panel/productos/${copy.id}?duplicado=1`);
}

/** Elimina el producto, o lo archiva si hay pedidos que lo referencian. */
export async function deleteProduct(fd: FormData): Promise<void> {
  const user = await requireStaff();
  const pid = id.parse(fd.get("productId"));
  const product = await db.product.findUniqueOrThrow({ where: { id: pid }, select: { slug: true, name: true } });
  const used = await db.orderItem.count({ where: { productId: pid } });
  if (used) {
    await db.product.update({ where: { id: pid }, data: { status: "ARCHIVED", featured: false } });
    await audit(user.id, "product.archive", "Product", pid, { name: product.name, orderItems: used });
    await rebuildWeb("producto archivado");
    refresh(pid);
    redirect(`/panel/productos/${pid}?archivado=1`);
  }
  const images = await db.productImage.findMany({ where: { productId: pid }, select: { mediaId: true } });
  await db.product.delete({ where: { id: pid } });
  await cleanupMedia(images.map((i) => i.mediaId));
  await audit(user.id, "product.delete", "Product", pid, { name: product.name, slug: product.slug });
  await rebuildWeb("producto eliminado");
  refresh();
  redirect("/panel/productos?eliminado=1");
}

/** Borra archivos subidos que ya no usa ninguna imagen. */
async function cleanupMedia(mediaIds: (string | null)[]) {
  for (const mediaId of new Set(mediaIds.filter((m): m is string => !!m))) {
    const inUse = await db.productImage.count({ where: { mediaId } });
    if (!inUse) await db.media.delete({ where: { id: mediaId } }).catch(() => null);
  }
}

async function nextImageOrder(productId: string) {
  const last = await db.productImage.findFirst({ where: { productId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  return (last?.sortOrder ?? -1) + 1;
}

export async function uploadProductImages(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const pid = id.safeParse(fd.get("productId"));
  if (!pid.success) return { error: "Producto inválido" };
  const product = await db.product.findUnique({ where: { id: pid.data }, select: { name: true } });
  if (!product) return { error: "El producto no existe" };
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Elegí al menos una imagen" };
  if (files.length > 20) return { error: "Máximo 20 imágenes por vez" };
  let order = await nextImageOrder(pid.data);
  const errors: string[] = [];
  let ok = 0;
  for (const file of files) {
    try {
      const mediaId = await saveUpload(file);
      await db.productImage.create({ data: { productId: pid.data, mediaId, alt: product.name, sortOrder: order++ } });
      ok++;
    } catch (err) {
      errors.push(`${file.name}: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  if (ok) await audit(user.id, "product.images.upload", "Product", pid.data, { count: ok });
  refresh(pid.data);
  if (errors.length) return { ok: ok > 0, error: `${ok} subidas, ${errors.length} con error: ${errors.join(" · ")}` };
  return { ok: true, message: ok === 1 ? "Imagen subida" : `${ok} imágenes subidas` };
}

const urlSchema = z.object({
  productId: id,
  url: z
    .string()
    .trim()
    .max(1000)
    .refine((u) => u.startsWith("/") || /^https?:\/\//i.test(u), "Ingresá una URL que empiece con https:// o /")
    .refine((u) => u.startsWith("/") || z.string().url().safeParse(u).success, "URL inválida"),
  alt: optStr(200),
});

export async function addProductImageUrl(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = urlSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error, parsed.error.issues[0]?.message);
  const { productId, url, alt } = parsed.data;
  const product = await db.product.findUnique({ where: { id: productId }, select: { name: true } });
  if (!product) return { error: "El producto no existe" };
  await db.productImage.create({ data: { productId, url, alt: alt ?? product.name, sortOrder: await nextImageOrder(productId) } });
  await audit(user.id, "product.images.url", "Product", productId, { url });
  refresh(productId);
  return { ok: true, message: "Imagen agregada" };
}

const altSchema = z.object({ imageId: id, alt: z.string().trim().max(200) });

export async function updateImageAlt(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = altSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const img = await db.productImage.update({ where: { id: parsed.data.imageId }, data: { alt: parsed.data.alt } }).catch(() => null);
  if (!img) return { error: "La imagen no existe" };
  await audit(user.id, "product.images.alt", "Product", img.productId, { imageId: img.id });
  refresh(img.productId);
  return { ok: true, message: "Guardado" };
}

/** Mueve una imagen una posición (arriba / abajo). La primera es la portada. */
export async function moveProductImage(fd: FormData): Promise<void> {
  const user = await requireStaff();
  const imageId = id.parse(fd.get("imageId"));
  const dir = z.enum(["up", "down"]).parse(fd.get("dir"));
  const img = await db.productImage.findUniqueOrThrow({ where: { id: imageId } });
  const list = await db.productImage.findMany({ where: { productId: img.productId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const i = list.findIndex((x) => x.id === imageId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((x, n) => db.productImage.update({ where: { id: x.id }, data: { sortOrder: n } })));
  await audit(user.id, "product.images.reorder", "Product", img.productId, { imageId, dir });
  refresh(img.productId);
}

export async function deleteProductImage(fd: FormData): Promise<void> {
  const user = await requireStaff();
  const imageId = id.parse(fd.get("imageId"));
  const img = await db.productImage.findUnique({ where: { id: imageId } });
  if (!img) return;
  await db.productImage.delete({ where: { id: imageId } });
  await cleanupMedia([img.mediaId]);
  await audit(user.id, "product.images.delete", "Product", img.productId, { imageId });
  refresh(img.productId);
}
