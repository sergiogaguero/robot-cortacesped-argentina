"use server";

import { revalidatePath } from "next/cache";
import { canResolve, isActionType } from "@/lib/assistant/actions-core";
import { executeAction } from "@/lib/assistant/execute";
import type { ChatItem } from "@/lib/assistant/format-core";
import { askAssistant } from "@/lib/assistant/run";
import { loadThread } from "@/lib/assistant/thread";
import { parseToolCall } from "@/lib/assistant/tools-core";
import { audit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { firstName, type ActionState } from "./common";

/** Conversación del usuario de la sesión, para abrir el asistente desde cualquier pantalla sin salir de ella. */
export async function getAssistantThread(): Promise<{ on: boolean; items: ChatItem[]; maxChars: number; name: string }> {
  const user = await requireStaff();
  const settings = await getSettings();
  const on = settings.ai.enabled && settings.assistant.enabled;
  return { on, items: on ? await loadThread(user.id) : [], maxChars: settings.assistant.maxQuestionChars, name: firstName(user.name) };
}

/** Pregunta al asistente del vendedor. Corre con el usuario de la sesión y sus permisos. */
export async function askAssistantAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  if (user.role !== "ADMIN" && user.role !== "SELLER") return { error: "No tenés permiso para usar el asistente." };
  const q = fd.get("q");
  const res = await askAssistant({ id: user.id, name: user.name, role: user.role }, typeof q === "string" ? q : "");
  revalidatePath("/panel/asistente");
  return res.ok ? { ok: true } : { error: res.error };
}

/** Borra la conversación del usuario y sus propuestas. No reinicia el cupo de preguntas por hora. */
export async function newAssistantConversation(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  await db.$transaction([
    db.assistantMessage.deleteMany({ where: { userId: user.id } }),
    // Las tarjetas son parte de la conversación: se van con ella (lo que se ejecutó ya quedó en Auditoría).
    db.assistantAction.deleteMany({ where: { userId: user.id } }),
  ]);
  revalidatePath("/panel/asistente");
  return { ok: true };
}

/** Busca la propuesta y verifica que la pueda resolver quien está en la sesión. */
async function loadOwnAction(fd: FormData) {
  const user = await requireStaff();
  const id = fd.get("actionId");
  if (typeof id !== "string" || !id || id.length > 40) return { error: "Propuesta inválida." } as const;
  const action = await db.assistantAction.findUnique({ where: { id }, select: { id: true, userId: true, type: true, params: true, status: true, createdAt: true } });
  // Mismo mensaje si no existe o si es de otra persona: no se revela que existe.
  if (!action || action.userId !== user.id) return { error: "Esa propuesta no es tuya." } as const;
  const check = canResolve(action, user.id, new Date());
  if (!check.ok) return { error: check.error } as const;
  return { user, action } as const;
}

/**
 * Confirma una propuesta del asistente y recién ahí hace el cambio. Se vuelve a verificar todo: que sea de
 * quien confirma, que siga pendiente, que las acciones sigan permitidas y que los datos sigan siendo válidos
 * para su rol. La propuesta se "reclama" de forma atómica, así dos clics no la ejecutan dos veces.
 */
export async function confirmAssistantAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const found = await loadOwnAction(fd);
  if ("error" in found) return { error: found.error };
  const { user, action } = found;
  if (user.role !== "ADMIN" && user.role !== "SELLER") return { error: "No tenés permiso para eso." };

  const settings = await getSettings();
  if (!settings.ai.enabled || !settings.assistant.enabled || !settings.assistant.allowActions) return { error: "Las acciones del asistente están desactivadas." };

  const call = parseToolCall(action.type, action.params, user.role, { allowActions: true });
  if (!call.ok || call.def.kind !== "action" || !isActionType(action.type)) return { error: "Esa propuesta ya no es válida. Pedila de nuevo." };

  const claimed = await db.assistantAction.updateMany({ where: { id: action.id, userId: user.id, status: "PENDING" }, data: { status: "CONFIRMED", resolvedAt: new Date() } });
  if (claimed.count !== 1) return { error: "Esa propuesta ya fue resuelta." };

  let result: ActionState;
  try {
    result = await executeAction(action.type, call.input as Record<string, unknown>);
  } catch (e) {
    console.error("assistant_action_error", e);
    result = { error: "No se pudo completar la acción." };
  }
  const failed = Boolean(result?.error);
  const text = (result?.error ?? result?.message ?? "Hecho").slice(0, 300);
  await db.assistantAction.update({ where: { id: action.id }, data: { status: failed ? "FAILED" : "CONFIRMED", result: text } });
  await audit(user.id, "assistant.action", "AssistantAction", action.id, { type: action.type, ok: !failed });
  revalidatePath("/panel/asistente");
  return failed ? { error: text } : { ok: true, message: text };
}

export async function cancelAssistantAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const found = await loadOwnAction(fd);
  if ("error" in found) return { error: found.error };
  const done = await db.assistantAction.updateMany({ where: { id: found.action.id, userId: found.user.id, status: "PENDING" }, data: { status: "CANCELLED", resolvedAt: new Date() } });
  revalidatePath("/panel/asistente");
  return done.count === 1 ? { ok: true } : { error: "Esa propuesta ya fue resuelta." };
}
