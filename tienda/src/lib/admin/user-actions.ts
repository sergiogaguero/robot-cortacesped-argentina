"use server";

/** Server actions de Admin → Usuarios. */
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { soltarLasDe } from "@/lib/attention";
import { audit } from "@/lib/audit";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { checked, fail, ok, text, zodMessage, type ActionState } from "./form";

const password = z.string().min(8, "debe tener al menos 8 caracteres").max(100);

const createSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).nullable(),
  role: z.enum(["ADMIN", "SELLER"]),
  password,
});

const LABELS = { name: "Nombre", email: "Email", phone: "Teléfono", role: "Rol", password: "Contraseña" };

export async function createStaffUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = createSchema.safeParse({
    name: text(fd, "name"),
    email: text(fd, "email").toLowerCase(),
    phone: text(fd, "phone") || null,
    role: text(fd, "role"),
    password: String(fd.get("password") ?? ""),
  });
  if (!parsed.success) return fail(zodMessage(parsed.error, LABELS));
  const { password: plain, ...data } = parsed.data;
  try {
    const mustChangePassword = checked(fd, "mustChange");
    const u = await db.user.create({ data: { ...data, mustChangePassword, passwordHash: await hashPassword(plain) } });
    await audit(me.id, "user.create", "User", u.id, { ...data, mustChangePassword });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return fail("Ya existe un usuario con ese email");
    throw err;
  }
  revalidatePath("/admin/usuarios");
  return ok(`Usuario ${data.email} creado. Pasale la contraseña inicial por un canal seguro${checked(fd, "mustChange") ? "; al ingresar le vamos a pedir que la cambie" : ""}.`);
}

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(120),
  phone: z.string().max(40).nullable(),
  role: z.enum(["ADMIN", "SELLER", "CUSTOMER"]),
  active: z.boolean(),
  /** Socio del negocio: ve la caja. Un cliente no puede ser socio. */
  isPartner: z.boolean(),
  partnerShare: z.number().min(0).max(100),
});

/** Cuántos administradores activos quedarían si se excluye a este usuario. */
async function otherActiveAdmins(excludeId: string) {
  return db.user.count({ where: { role: "ADMIN", active: true, id: { not: excludeId } } });
}

export async function updateUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = updateSchema.safeParse({
    id: text(fd, "id"),
    name: text(fd, "name"),
    phone: text(fd, "phone") || null,
    role: text(fd, "role"),
    active: checked(fd, "active"),
    isPartner: checked(fd, "isPartner"),
    partnerShare: Number(String(fd.get("partnerShare") ?? "0").replace(",", ".") || 0),
  });
  if (!parsed.success) return fail(zodMessage(parsed.error, { ...LABELS, partnerShare: "Participación" }));
  if (parsed.data.isPartner && parsed.data.role === "CUSTOMER") return fail("Un cliente no puede ser socio");
  if (!parsed.data.isPartner) parsed.data.partnerShare = 0;
  const { id, ...data } = parsed.data;
  const target = await db.user.findUnique({ where: { id } });
  if (!target) return fail("El usuario ya no existe");

  // Protecciones: no podés quitarte el acceso a vos mismo ni dejar la tienda sin administradores
  if (id === me.id && (data.role !== "ADMIN" || !data.active)) return fail("No podés desactivarte ni quitarte el rol de administrador a vos mismo");
  const losesAdmin = target.role === "ADMIN" && target.active && (data.role !== "ADMIN" || !data.active);
  if (losesAdmin && (await otherActiveAdmins(id)) === 0) return fail("Tiene que quedar al menos un administrador activo");

  await db.user.update({ where: { id }, data });
  if (!data.active || data.role === "CUSTOMER") await soltarLasDe(id);
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of ["name", "phone", "role", "active", "isPartner"] as const) if (target[k] !== data[k]) changes[k] = { from: target[k], to: data[k] };
  if (Number(target.partnerShare) !== data.partnerShare) changes.partnerShare = { from: Number(target.partnerShare), to: data.partnerShare };
  await audit(me.id, "user.update", "User", id, changes as never);
  revalidatePath("/admin/usuarios");
  redirect("/admin/usuarios");
}

export async function resetUserPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const id = text(fd, "id");
  const parsed = password.safeParse(String(fd.get("password") ?? ""));
  if (!parsed.success) return fail(zodMessage(parsed.error, { "": "Contraseña" }));
  const target = await db.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!target) return fail("El usuario ya no existe");
  const mustChangePassword = id !== me.id && checked(fd, "mustChange");
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(parsed.data), mustChangePassword } });
  await audit(me.id, "user.reset_password", "User", id, { email: target.email, mustChangePassword });
  return ok(
    mustChangePassword
      ? "Contraseña actualizada. Al ingresar le vamos a pedir que elija una nueva."
      : "Contraseña actualizada. Las sesiones abiertas siguen activas hasta que venzan.",
  );
}

