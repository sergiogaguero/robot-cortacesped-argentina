"use server";

/** Server actions de Admin → Envíos, Cupones y Categorías. */
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";
import { PROVINCES } from "@/lib/pricing";
import { arMidnight, addDays } from "./period";
import { checked, fail, num, ok, optNum, text, zodMessage, type ActionState } from "./form";

const isUnique = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
const notFound = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";

/** La tienda lee zonas, cupones y categorías: se revalida todo el sitio. */
function revalidate(adminPath: string) {
  revalidatePath(adminPath);
  revalidatePath("/", "layout");
}

// ─────────────────────────── Zonas de envío ───────────────────────────

const zoneSchema = z.object({
  name: z.string().min(2).max(80),
  provinces: z.array(z.enum(PROVINCES)),
  price: z.number().min(0),
  freeFrom: z.number().min(0).nullable(),
  eta: z.string().max(80).nullable(),
  active: z.boolean(),
  sortOrder: z.number().int(),
});

const ZONE_LABELS = { name: "Nombre", provinces: "Provincias", price: "Precio", freeFrom: "Envío gratis desde", eta: "Plazo de entrega", sortOrder: "Orden" };

export async function saveShippingZone(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const parsed = zoneSchema.safeParse({
    name: text(fd, "name"),
    provinces: fd.getAll("provinces").map(String),
    price: num(fd, "price") ?? 0,
    freeFrom: optNum(fd, "freeFrom"),
    eta: text(fd, "eta") || null,
    active: checked(fd, "active"),
    sortOrder: num(fd, "sortOrder") ?? 0,
  });
  if (!parsed.success) return fail(zodMessage(parsed.error, ZONE_LABELS));
  const data = parsed.data;
  if (id) {
    const zone = await db.shippingZone.update({ where: { id }, data }).catch(() => null);
    if (!zone) return fail("La zona ya no existe");
    await audit(user.id, "shipping_zone.update", "ShippingZone", id, data as never);
  } else {
    const zone = await db.shippingZone.create({ data });
    await audit(user.id, "shipping_zone.create", "ShippingZone", zone.id, data as never);
  }
  revalidate("/admin/envios");
  if (id) redirect("/admin/envios");
  return ok("Zona creada");
}

export async function deleteShippingZone(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const zone = await db.shippingZone.delete({ where: { id } }).catch(() => null);
  if (!zone) return fail("La zona ya no existe");
  await audit(user.id, "shipping_zone.delete", "ShippingZone", id, { name: zone.name });
  revalidate("/admin/envios");
  return ok("Zona eliminada");
}

// ─────────────────────────── Cupones ───────────────────────────

const couponSchema = z
  .object({
    code: z
      .string()
      .min(3)
      .max(30)
      .regex(/^[A-Z0-9_-]+$/, "solo letras, números, guion y guion bajo (sin espacios)"),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.number().positive(),
    minSubtotal: z.number().min(0).nullable(),
    maxUses: z.number().int().positive().nullable(),
    active: z.boolean(),
    startsAt: z.date().nullable(),
    endsAt: z.date().nullable(),
  })
  .refine((c) => c.type !== "PERCENT" || c.value <= 100, { message: "un porcentaje no puede superar 100", path: ["value"] })
  .refine((c) => !c.startsAt || !c.endsAt || c.endsAt > c.startsAt, { message: "tiene que ser posterior a la fecha de inicio", path: ["endsAt"] });

const COUPON_LABELS = { code: "Código", type: "Tipo", value: "Valor", minSubtotal: "Compra mínima", maxUses: "Usos máximos", startsAt: "Desde", endsAt: "Hasta" };

/** Fecha YYYY-MM-DD → inicio (o fin) de ese día en hora argentina. */
function dateField(fd: FormData, name: string, endOfDay = false): Date | null {
  const v = text(fd, name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return endOfDay ? new Date(arMidnight(addDays(v, 1)).getTime() - 1) : arMidnight(v);
}

export async function saveCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const parsed = couponSchema.safeParse({
    code: text(fd, "code").toUpperCase().replace(/\s+/g, ""),
    type: text(fd, "type"),
    value: num(fd, "value"),
    minSubtotal: optNum(fd, "minSubtotal"),
    maxUses: optNum(fd, "maxUses"),
    active: checked(fd, "active"),
    startsAt: dateField(fd, "startsAt"),
    endsAt: dateField(fd, "endsAt", true),
  });
  if (!parsed.success) return fail(zodMessage(parsed.error, COUPON_LABELS));
  const data = parsed.data;
  try {
    if (id) {
      await db.coupon.update({ where: { id }, data });
      await audit(user.id, "coupon.update", "Coupon", id, { ...data, startsAt: data.startsAt?.toISOString() ?? null, endsAt: data.endsAt?.toISOString() ?? null });
    } else {
      const c = await db.coupon.create({ data });
      await audit(user.id, "coupon.create", "Coupon", c.id, { ...data, startsAt: data.startsAt?.toISOString() ?? null, endsAt: data.endsAt?.toISOString() ?? null });
    }
  } catch (err) {
    if (isUnique(err)) return fail(`Ya existe un cupón con el código ${data.code}`);
    if (notFound(err)) return fail("El cupón ya no existe");
    throw err;
  }
  revalidate("/admin/cupones");
  if (id) redirect("/admin/cupones");
  return ok(`Cupón ${data.code} creado`);
}

export async function deleteCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const c = await db.coupon.delete({ where: { id } }).catch(() => null);
  if (!c) return fail("El cupón ya no existe");
  await audit(user.id, "coupon.delete", "Coupon", id, { code: c.code, uses: c.uses });
  revalidate("/admin/cupones");
  return ok("Cupón eliminado");
}

// ─────────────────────────── Categorías ───────────────────────────

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "solo minúsculas, números y guiones"),
  description: z.string().max(500).nullable(),
  sortOrder: z.number().int(),
});

export async function saveCategory(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const name = text(fd, "name");
  const parsed = categorySchema.safeParse({
    name,
    slug: slugify(text(fd, "slug") || name),
    description: text(fd, "description") || null,
    sortOrder: num(fd, "sortOrder") ?? 0,
  });
  if (!parsed.success) return fail(zodMessage(parsed.error, { name: "Nombre", slug: "Slug (URL)", description: "Descripción", sortOrder: "Orden" }));
  const data = parsed.data;
  try {
    if (id) {
      await db.category.update({ where: { id }, data });
      await audit(user.id, "category.update", "Category", id, data);
    } else {
      const c = await db.category.create({ data });
      await audit(user.id, "category.create", "Category", c.id, data);
    }
  } catch (err) {
    if (isUnique(err)) return fail(`Ya existe una categoría con el slug "${data.slug}"`);
    if (notFound(err)) return fail("La categoría ya no existe");
    throw err;
  }
  revalidate("/admin/categorias");
  if (id) redirect("/admin/categorias");
  return ok("Categoría creada");
}

export async function deleteCategory(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const count = await db.product.count({ where: { categoryId: id } });
  if (count > 0) return fail(`No se puede borrar: la usan ${count} ${count === 1 ? "producto" : "productos"}. Cambiales la categoría primero.`);
  const c = await db.category.delete({ where: { id } }).catch(() => null);
  if (!c) return fail("La categoría ya no existe");
  await audit(user.id, "category.delete", "Category", id, { name: c.name, slug: c.slug });
  revalidate("/admin/categorias");
  return ok("Categoría eliminada");
}
