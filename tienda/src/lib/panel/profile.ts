"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword, requireStaff, verifyPassword } from "@/lib/auth";
import type { ActionState } from "./common";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Ingresá tu nombre").max(120),
  phone: z.string().trim().max(40).optional(),
});

/** Datos propios del usuario del panel. */
export async function updateProfile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = profileSchema.safeParse({ name: fd.get("name"), phone: fd.get("phone") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  await db.user.update({ where: { id: user.id }, data: { name: parsed.data.name, phone: parsed.data.phone || null } });
  await audit(user.id, "profile_update", "user", user.id);
  return { ok: true, message: "Datos actualizados" };
}

const passwordSchema = z
  .object({
    current: z.string().min(1, "Ingresá tu contraseña actual"),
    next: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres").max(100),
    confirm: z.string(),
  })
  .refine((d) => d.next === d.confirm, { message: "Las contraseñas nuevas no coinciden" });

export async function changePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = passwordSchema.safeParse({ current: fd.get("current"), next: fd.get("next"), confirm: fd.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, row.passwordHash))) return { error: "La contraseña actual no es correcta" };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next), mustChangePassword: false } });
  await audit(user.id, "password_change", "user", user.id);
  return { ok: true, message: "Contraseña actualizada" };
}
