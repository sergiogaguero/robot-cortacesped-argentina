/**
 * Filtros del buscador de "Mensajes de redes" y "Comentarios" (sin acceso a la base: se puede probar solo).
 */
import type { Prisma } from "@prisma/client";

const MAX_QUERY = 80;

/** Texto de búsqueda listo para usar: sin espacios de más, sin la arroba inicial y con largo acotado. */
export function cleanQuery(q: string): string {
  return q.trim().replace(/^@+/, "").slice(0, MAX_QUERY).trim();
}

const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });

/** Conversaciones cuyo nombre, cuenta o algún mensaje contiene el texto. */
export function conversationSearchWhere(raw: string): Prisma.SocialConversationWhereInput {
  const q = cleanQuery(raw);
  if (!q) return {};
  const c = contains(q);
  return { OR: [{ participantName: c }, { participantUsername: c }, { lastMessagePreview: c }, { messages: { some: { text: c } } }] };
}

/** Comentarios cuyo autor, texto o publicación contiene el texto. */
export function commentSearchWhere(raw: string): Prisma.SocialCommentWhereInput {
  const q = cleanQuery(raw);
  if (!q) return {};
  const c = contains(q);
  return { OR: [{ authorName: c }, { text: c }, { mediaCaption: c }] };
}

/** La conversación espera respuesta nuestra: lo último que hay es un mensaje de la persona, y nadie la dio por resuelta después. */
export function awaitingReply(c: { lastInboundAt: Date | null; lastMessageAt: Date; resolvedAt?: Date | null }): boolean {
  return Boolean(c.lastInboundAt && c.lastMessageAt <= c.lastInboundAt && !(c.resolvedAt && c.resolvedAt >= c.lastInboundAt));
}

/** Enlace al chat de redes de un lead, o null si el lead no vino de una conversación. */
export function chatHref(conversation: { id: string } | null | undefined): string | null {
  return conversation ? `/panel/redes?c=${conversation.id}` : null;
}
