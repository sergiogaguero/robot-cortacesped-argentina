"use server";

import { revalidatePath } from "next/cache";
import { askAssistant } from "@/lib/assistant/run";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ActionState } from "./common";

/** Pregunta al asistente del vendedor. Corre con el usuario de la sesión y sus permisos. */
export async function askAssistantAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  if (user.role !== "ADMIN" && user.role !== "SELLER") return { error: "No tenés permiso para usar el asistente." };
  const q = fd.get("q");
  const res = await askAssistant({ id: user.id, name: user.name, role: user.role }, typeof q === "string" ? q : "");
  revalidatePath("/panel/asistente");
  return res.ok ? { ok: true } : { error: res.error };
}

/** Borra la conversación del usuario y descarta las propuestas que no confirmó. */
export async function newAssistantConversation(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  await db.$transaction([
    db.assistantMessage.deleteMany({ where: { userId: user.id } }),
    db.assistantAction.updateMany({ where: { userId: user.id, status: "PENDING" }, data: { status: "CANCELLED", resolvedAt: new Date() } }),
  ]);
  revalidatePath("/panel/asistente");
  return { ok: true };
}
