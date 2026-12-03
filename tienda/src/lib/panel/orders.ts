"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActivityType, OrderStatus, Prisma } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { emailEnabled, emailLayout, escapeHtml, sendMail } from "@/lib/email";
import { ACTIVITY_LABEL, CONTACT_TYPES, formObject, zodState, type ActionState } from "./common";
import { ORDER_STATUS_LABEL, orderCode } from "@/lib/format";
import { getSettings } from "@/lib/settings";

const STATUS = z.enum(["NEW", "CONTACTED", "AWAITING_PAYMENT", "PAID", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"]);
const id = z.string().min(1).max(40);

function refresh(orderId: string) {
  revalidatePath(`/panel/pedidos/${orderId}`);
  revalidatePath("/panel/pedidos");
  revalidatePath("/panel");
}

const statusSchema = z.object({ orderId: id, status: STATUS, note: z.string().trim().max(2000).optional() });

/** Cambia el estado de un pedido y registra el cambio en la línea de tiempo. */
export async function updateOrderStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = statusSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { orderId, status, note } = parsed.data;
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return { error: "El pedido no existe" };
  if (order.status === status) return { error: "El pedido ya está en ese estado" };

  const now = new Date();
  const data: Prisma.OrderUpdateInput = { status: status as OrderStatus };
  if (order.status === "NEW" && !order.contactedAt) data.contactedAt = now;
  if (status === "PAID") {
    data.paymentStatus = "PAID";
    if (!order.paidAt) data.paidAt = now;
  }
  if (status === "CANCELLED" && !order.cancelledAt) data.cancelledAt = now;

  const message = `Estado: ${ORDER_STATUS_LABEL[order.status]} → ${ORDER_STATUS_LABEL[status]}${note ? ` — ${note}` : ""}`;
  await db.$transaction([
    db.order.update({ where: { id: orderId }, data }),
    db.activity.create({ data: { type: "STATUS_CHANGE", orderId, userId: user.id, message, data: { from: order.status, to: status } } }),
  ]);
  await audit(user.id, "order.status", "Order", orderId, { from: order.status, to: status });
  refresh(orderId);
  return { ok: true, message: `Estado actualizado a "${ORDER_STATUS_LABEL[status]}"` };
}

const assignSchema = z.object({ orderId: id, assignedToId: z.string().max(40).optional() });

export async function assignOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = assignSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { orderId } = parsed.data;
  const assignedToId = parsed.data.assignedToId || null;
  const assignee = assignedToId
    ? await db.user.findFirst({ where: { id: assignedToId, active: true, role: { in: ["ADMIN", "SELLER"] } } })
    : null;
  if (assignedToId && !assignee) return { error: "Vendedor inválido" };
  const order = await db.order.findUnique({ where: { id: orderId }, select: { assignedToId: true } });
  if (!order) return { error: "El pedido no existe" };
  if (order.assignedToId === assignedToId) return { ok: true, message: "Sin cambios" };
  await db.$transaction([
    db.order.update({ where: { id: orderId }, data: { assignedToId } }),
    db.activity.create({
      data: { type: "SYSTEM", orderId, userId: user.id, message: assignee ? `Asignado a ${assignee.name}` : "Sin asignar" },
    }),
  ]);
  await audit(user.id, "order.assign", "Order", orderId, { assignedToId });
  refresh(orderId);
  return { ok: true, message: assignee ? `Asignado a ${assignee.name}` : "Pedido sin asignar" };
}

const activitySchema = z.object({
  orderId: id,
  type: z.enum(CONTACT_TYPES),
  message: z.string().trim().min(1, "Escribí un comentario").max(5000),
});

/** Agrega una nota interna o registra un contacto (llamada, email, WhatsApp). */
export async function addOrderActivity(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = activitySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { orderId, type, message } = parsed.data;
  const order = await db.order.findUnique({ where: { id: orderId }, select: { contactedAt: true } });
  if (!order) return { error: "El pedido no existe" };
  const isContact = type !== "NOTE";
  await db.$transaction([
    db.activity.create({ data: { type: type as ActivityType, orderId, userId: user.id, message } }),
    ...(isContact && !order.contactedAt ? [db.order.update({ where: { id: orderId }, data: { contactedAt: new Date() } })] : []),
  ]);
  await audit(user.id, isContact ? "order.contact" : "order.note", "Order", orderId, { type });
  refresh(orderId);
  return { ok: true, message: `${ACTIVITY_LABEL[type]} registrada` };
}

const emailSchema = z.object({
  orderId: id,
  subject: z.string().trim().min(3, "Escribí un asunto").max(200),
  body: z.string().trim().min(5, "Escribí el mensaje").max(10000),
});

/** Envía un email al comprador desde el panel y lo deja registrado. */
export async function sendOrderEmail(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  if (!emailEnabled()) return { error: "El envío de emails no está configurado (RESEND_API_KEY o SMTP_URL)." };
  const parsed = emailSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { orderId, subject, body } = parsed.data;
  const order = await db.order.findUnique({ where: { id: orderId }, select: { email: true, number: true, contactedAt: true } });
  if (!order) return { error: "El pedido no existe" };
  const settings = await getSettings();
  const html = emailLayout({
    storeName: settings.store.name,
    title: subject,
    body:
      body
        .split(/\n{2,}/)
        .map((p) => `<p style="margin:0 0 12px;color:#14210f;line-height:1.5">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
        .join("") +
      `<p style="margin:16px 0 0;color:#5b6b55;font-size:13px">${escapeHtml(user.name)} · ${escapeHtml(settings.store.name)}<br>Pedido ${orderCode(order.number)}</p>`,
  });
  const res = await sendMail({ to: order.email, subject, html, replyTo: user.email });
  if (!res.sent) return { error: `No se pudo enviar el email${res.error ? `: ${res.error}` : ""}` };
  await db.$transaction([
    db.activity.create({
      data: { type: "EMAIL", orderId, userId: user.id, message: `Email enviado: ${subject}\n\n${body}`, data: { subject, to: order.email, provider: res.provider } },
    }),
    ...(!order.contactedAt ? [db.order.update({ where: { id: orderId }, data: { contactedAt: new Date() } })] : []),
  ]);
  await audit(user.id, "order.email", "Order", orderId, { subject });
  refresh(orderId);
  return { ok: true, message: `Email enviado a ${order.email}` };
}
