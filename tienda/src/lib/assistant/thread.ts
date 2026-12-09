import "server-only";
import { db } from "@/lib/db";
import { buildTimeline, type ChatItem } from "./format-core";

/** Conversación del asistente de un usuario: sus últimos mensajes y propuestas, en orden. */
export async function loadThread(userId: string): Promise<ChatItem[]> {
  const [messages, actions] = await Promise.all([
    db.assistantMessage.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, role: true, text: true, createdAt: true } }),
    db.assistantAction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, type: true, summary: true, status: true, result: true, createdAt: true } }),
  ]);
  return buildTimeline(messages, actions);
}
