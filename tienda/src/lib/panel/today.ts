import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, arDay, arMidnight } from "@/lib/admin/period";

/**
 * Datos de la lista "Hoy" del vendedor (y del resumen diario por email).
 * `userId` = solo lo asignado a esa persona (más lo sin asignar); null = todo el equipo.
 */
export async function getTodayData(userId: string | null) {
  const today = arDay(new Date());
  const endOfToday = arMidnight(addDays(today, 1));
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const mineLead: Prisma.LeadWhereInput = userId ? { OR: [{ assignedToId: userId }, { assignedToId: null }] } : {};
  const mineOrder: Prisma.OrderWhereInput = userId ? { OR: [{ assignedToId: userId }, { assignedToId: null }] } : {};

  const [leadFollowUps, orderFollowUps, newLeads, newOrders, conversations, pendingComments, pendingCommentsCount] = await Promise.all([
    db.lead.findMany({
      where: { AND: [mineLead, { nextFollowUpAt: { lt: endOfToday } }, { status: { notIn: ["WON", "LOST"] } }] },
      orderBy: { nextFollowUpAt: "asc" },
      take: 50,
      select: { id: true, name: true, email: true, phone: true, source: true, status: true, nextFollowUpAt: true, nextFollowUpNote: true, productInterest: true, assignedTo: { select: { name: true } } },
    }),
    db.order.findMany({
      where: { AND: [mineOrder, { nextFollowUpAt: { lt: endOfToday } }, { status: { notIn: ["DELIVERED", "CANCELLED"] } }] },
      orderBy: { nextFollowUpAt: "asc" },
      take: 50,
      select: { id: true, number: true, name: true, email: true, phone: true, status: true, nextFollowUpAt: true, nextFollowUpNote: true, assignedTo: { select: { name: true } } },
    }),
    db.lead.findMany({
      where: { AND: [mineLead, { status: "NEW", contactedAt: null }] },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, name: true, email: true, phone: true, source: true, productInterest: true, createdAt: true, assignedTo: { select: { name: true } } },
    }),
    db.order.findMany({
      where: { AND: [mineOrder, { status: "NEW", contactedAt: null }] },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, number: true, name: true, email: true, phone: true, createdAt: true, assignedTo: { select: { name: true } } },
    }),
    db.socialConversation.findMany({
      where: { lastInboundAt: { not: null } },
      orderBy: { lastInboundAt: "asc" },
      take: 200,
      select: { id: true, platform: true, participantName: true, participantUsername: true, lastInboundAt: true, lastMessageAt: true, lastMessagePreview: true, lead: { select: { assignedToId: true } } },
    }),
    db.socialComment.findMany({
      where: { handled: false, isOwn: false, createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, platform: true, authorName: true, text: true, createdAt: true, privateRepliedAt: true, isOwn: true },
    }),
    db.socialComment.count({ where: { handled: false, isOwn: false } }),
  ]);

  // Sin responder = el último mensaje de la conversación es de la persona.
  const unanswered = conversations.filter(
    (c) =>
      c.lastInboundAt &&
      c.lastMessageAt.getTime() <= c.lastInboundAt.getTime() &&
      (!userId || !c.lead?.assignedToId || c.lead.assignedToId === userId),
  );

  return {
    today,
    dayAgo,
    leadFollowUps,
    orderFollowUps,
    newLeads,
    newOrders,
    unanswered,
    pendingComments,
    pendingCommentsCount,
    total: leadFollowUps.length + orderFollowUps.length + newLeads.length + newOrders.length + unanswered.length + pendingCommentsCount,
  };
}

export type TodayData = Awaited<ReturnType<typeof getTodayData>>;
