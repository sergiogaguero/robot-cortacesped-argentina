"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { formObject, zodState, type ActionState } from "./common";

const schema = z.object({
  entity: z.enum(["lead", "order"]),
  id: z.string().min(1).max(40),
  date: z.string().optional(),
  note: z.string().trim().max(300).optional(),
  clear: z.string().optional(),
});

/** Programa (o quita) el próximo contacto de un lead o pedido. La fecha se guarda a las 9 h de Argentina. */
export async function setFollowUp(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = schema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { entity, id, note, clear } = parsed.data;
  const date = parsed.data.date ?? "";
  let at: Date | null = null;
  if (clear !== "1") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Elegí una fecha", fieldErrors: { date: "Elegí una fecha" } };
    at = new Date(`${date}T09:00:00-03:00`);
    if (Number.isNaN(at.getTime())) return { error: "Fecha inválida", fieldErrors: { date: "Fecha inválida" } };
  }
  const data = { nextFollowUpAt: at, nextFollowUpNote: at ? note || null : null };
  const message = at ? `Próximo contacto: ${formatDate(at)}${note ? ` — ${note}` : ""}` : "Se quitó el próximo contacto";
  if (entity === "lead") {
    const exists = await db.lead.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return { error: "El lead no existe" };
    await db.$transaction([db.lead.update({ where: { id }, data }), db.activity.create({ data: { type: "NOTE", leadId: id, userId: user.id, message } })]);
    revalidatePath(`/panel/leads/${id}`);
  } else {
    const exists = await db.order.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return { error: "El pedido no existe" };
    await db.$transaction([db.order.update({ where: { id }, data }), db.activity.create({ data: { type: "NOTE", orderId: id, userId: user.id, message } })]);
    revalidatePath(`/panel/pedidos/${id}`);
  }
  await audit(user.id, `${entity}.follow_up`, entity === "lead" ? "Lead" : "Order", id, { at: at?.toISOString() ?? null });
  revalidatePath("/panel/hoy");
  return { ok: true, message: at ? `Agendado para el ${formatDate(at)}` : "Próximo contacto quitado" };
}
