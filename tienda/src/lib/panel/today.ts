import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ordenar } from "@/lib/attention-core";
import { plazoRespuesta } from "@/lib/social-parse";
import { awaitingReply } from "@/lib/panel/social-search";
import { addDays, arDay, arMidnight } from "@/lib/admin/period";

/**
 * Datos de la lista "Hoy" del vendedor (y del resumen diario por email).
 * `userId` = solo lo asignado a esa persona (más lo sin asignar); null = todo el equipo.
 */
/** Días hacia atrás que se consideran "recientes" para los mensajes sin responder de la lista Hoy. */
export const UNANSWERED_RECENT_DAYS = 7;

export async function getTodayData(userId: string | null) {
  const today = arDay(new Date());
  const endOfToday = arMidnight(addDays(today, 1));
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const mineLead: Prisma.LeadWhereInput = userId ? { OR: [{ assignedToId: userId }, { assignedToId: null }] } : {};
  const mineOrder: Prisma.OrderWhereInput = userId ? { OR: [{ assignedToId: userId }, { assignedToId: null }] } : {};

  const [leadFollowUps, orderFollowUps, newLeads, newOrders, inAttention, conversations, pendingComments, pendingCommentsCount] = await Promise.all([
    db.lead.findMany({
      where: { AND: [mineLead, { nextFollowUpAt: { lt: endOfToday } }, { status: { notIn: ["WON", "LOST"] } }] },
      orderBy: { nextFollowUpAt: "asc" },
      take: 50,
      select: { id: true, name: true, email: true, phone: true, source: true, status: true, nextFollowUpAt: true, nextFollowUpNote: true, productInterest: true, assignedTo: { select: { name: true } }, socialConversation: { select: { id: true } } },
    }),
    db.order.findMany({
      where: { AND: [mineOrder, { nextFollowUpAt: { lt: endOfToday } }, { status: { notIn: ["DELIVERED", "CANCELLED"] } }] },
      orderBy: { nextFollowUpAt: "asc" },
      take: 50,
      select: { id: true, number: true, name: true, email: true, phone: true, status: true, nextFollowUpAt: true, nextFollowUpNote: true, assignedTo: { select: { name: true } } },
    }),
    db.lead.findMany({
      // Los que ya están en "Para atender" no se cuentan dos veces.
      where: { AND: [mineLead, { status: "NEW", contactedAt: null }, { OR: [{ socialConversation: { is: null } }, { socialConversation: { stage: { not: "ATTENTION" } } }] }] },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, name: true, email: true, phone: true, source: true, productInterest: true, createdAt: true, assignedTo: { select: { name: true } }, socialConversation: { select: { id: true } } },
    }),
    db.order.findMany({
      where: { AND: [mineOrder, { status: "NEW", contactedAt: null }] },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, number: true, name: true, email: true, phone: true, createdAt: true, assignedTo: { select: { name: true } } },
    }),
    db.socialConversation.findMany({
      where: { stage: "ATTENTION", ...(userId ? { OR: [{ claimedById: userId }, { claimedById: null }] } : {}) },
      orderBy: { attentionAt: "asc" },
      take: 300,
      select: { id: true, platform: true, participantName: true, participantUsername: true, lastInboundAt: true, adWindowUntil: true, lastMessagePreview: true, attentionPriority: true, attentionReason: true, attentionAt: true, claimedById: true, claimedBy: { select: { name: true } } },
    }),
    // Las que están en "Para atender" ya se muestran en su lista. Primero las más nuevas: si hay más de 200, las viejas no tapan lo de hoy.
    db.socialConversation.findMany({
      where: { lastInboundAt: { not: null }, stage: { not: "ATTENTION" } },
      orderBy: { lastInboundAt: "desc" },
      take: 200,
      select: { id: true, platform: true, participantName: true, participantUsername: true, lastInboundAt: true, adWindowUntil: true, lastMessageAt: true, resolvedAt: true, lastMessagePreview: true, lead: { select: { assignedToId: true } } },
    }),
    db.socialComment.findMany({
      where: { handled: false, isOwn: false, createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, platform: true, authorName: true, text: true, createdAt: true, privateRepliedAt: true, isOwn: true },
    }),
    db.socialComment.count({ where: { handled: false, isOwn: false } }),
  ]);

  const attention = ordenar(inAttention.map((c) => ({ ...c, prioridad: c.attentionPriority ?? ("MEDIUM" as const), desde: c.attentionAt ?? new Date(), tomadoPor: c.claimedById })));

  // Sin responder = el último mensaje de la conversación es de la persona.
  const allUnanswered = conversations.filter(
    (c) =>
      awaitingReply(c) &&
      (!userId || !c.lead?.assignedToId || c.lead.assignedToId === userId),
  );
  // En la lista del día solo cuentan los recientes: los viejos ya no se pueden responder desde el panel
  // y tapan lo urgente. Primero los que todavía están dentro del plazo de Meta (el que vence antes, arriba).
  const recentFrom = Date.now() - UNANSWERED_RECENT_DAYS * 24 * 60 * 60 * 1000;
  const unanswered = allUnanswered
    .filter((c) => c.lastInboundAt!.getTime() >= recentFrom)
    .sort((a, b) => {
      const aHasta = plazoRespuesta(a)!.getTime();
      const bHasta = plazoRespuesta(b)!.getTime();
      const aOpen = aHasta > Date.now();
      const bOpen = bHasta > Date.now();
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      return aOpen ? aHasta - bHasta : b.lastInboundAt!.getTime() - a.lastInboundAt!.getTime();
    });
  const unansweredOlder = allUnanswered.length - unanswered.length;

  return {
    today,
    dayAgo,
    leadFollowUps,
    orderFollowUps,
    newLeads,
    newOrders,
    attention,
    unanswered,
    unansweredOlder,
    pendingComments,
    pendingCommentsCount,
    total: leadFollowUps.length + orderFollowUps.length + newLeads.length + newOrders.length + attention.length + unanswered.length + pendingCommentsCount,
  };
}

export type TodayData = Awaited<ReturnType<typeof getTodayData>>;
