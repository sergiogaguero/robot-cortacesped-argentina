"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { getCurrentUser, hashPassword, verifyPassword, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ActionState } from "@/lib/panel/common";

const schema = z
  .object({
    current: z.string().min(1, "Ingresá la contraseña que te pasaron"),
    next: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres").max(100),
    confirm: z.string(),
  })
  .refine((d) => d.next === d.confirm, { message: "Las contraseñas nuevas no coinciden" })
  .refine((d) => d.next !== d.current, { message: "Elegí una contraseña distinta de la inicial" });

/** Cambio obligatorio de la contraseña inicial (no usa requireStaff, que redirigiría acá mismo). */
export async function forcedPasswordChange(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/ingresar");
  const parsed = schema.safeParse({ current: fd.get("current"), next: fd.get("next"), confirm: fd.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, row.passwordHash))) return { error: "La contraseña actual no es correcta" };
  const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next), mustChangePassword: false } });
  await startSession(updated); // las demás sesiones abiertas se cortan; esta sigue
  await audit(user.id, "password_change", "user", user.id, { forced: true });
  redirect(user.role === "CUSTOMER" ? "/" : "/panel/hoy");
}
