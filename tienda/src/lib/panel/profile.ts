"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword, requireStaff, verifyPassword, startSession } from "@/lib/auth";
import { COLOR_MODE_LABEL, parseColorMode } from "./color-mode";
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
  const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next), mustChangePassword: false } });
  await startSession(updated); // las demás sesiones abiertas se cortan; esta sigue
  await audit(user.id, "password_change", "user", user.id);
  return { ok: true, message: "Contraseña actualizada" };
}

/** Guarda el modo claro u oscuro del panel para el usuario de la sesión. */
export async function setColorMode(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const mode = parseColorMode(fd.get("colorMode"));
  await db.user.update({ where: { id: user.id }, data: { colorMode: mode } });
  revalidatePath("/", "layout");
  return { ok: true, message: `Modo ${COLOR_MODE_LABEL[mode].toLowerCase()} activado` };
}

/** Igual que setColorMode, para el botón rápido del menú (formulario sin estado). */
export async function switchColorMode(fd: FormData): Promise<void> {
  await setColorMode(undefined, fd);
}
