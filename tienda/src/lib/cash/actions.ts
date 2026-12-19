"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { getExchangeRate } from "@/lib/exchange";
import { CLOSED_WON, orderCode } from "@/lib/format";
import { formObject, type ActionState } from "@/lib/panel/common";
import { getSettings } from "@/lib/settings";
import { commissionAmount, parseEntryForm, parseSettleForm, toUsd } from "./core";

/** Toda acción de la caja exige ser socio (se verifica acá, no solo ocultando el menú). */
const refresh = () => revalidatePath("/panel/caja");

async function isPartnerId(id: string | null): Promise<boolean> {
  if (!id) return true;
  return (await db.user.count({ where: { id, isPartner: true, active: true } })) === 1;
}

/** Alta o edición de un movimiento (gasto, ingreso, aporte o retiro). */
export async function saveCashEntry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requirePartner();
  const parsed = parseEntryForm(formObject(fd));
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  if (!(await isPartnerId(d.partnerId))) return { error: "Esa persona no es socia" };
  const data = {
    date: new Date(`${d.date}T12:00:00Z`),
    type: d.type,
    concept: d.concept,
    category: d.category,
    amount: d.amount,
    currency: d.currency,
    rate: d.rate,
    usd: d.usd,
    partnerId: d.partnerId,
    note: d.note,
  };
  const id = String(fd.get("id") ?? "");
  if (id) {
    const existing = await db.cashEntry.findUnique({ where: { id }, select: { id: true, orderId: true } });
    if (!existing) return { error: "El movimiento ya no existe" };
    // Un ingreso de una venta sigue atado a su pedido.
    await db.cashEntry.update({ where: { id }, data: existing.orderId ? { ...data, type: "INGRESO" } : data });
    await audit(user.id, "cash.update", "CashEntry", id, { type: data.type, usd: d.usd });
    refresh();
    return { ok: true, message: "Movimiento guardado" };
  }
  const created = await db.cashEntry.create({ data: { ...data, createdById: user.id }, select: { id: true } });
  await audit(user.id, "cash.create", "CashEntry", created.id, { type: data.type, usd: d.usd });
  refresh();
  return { ok: true, message: "Movimiento cargado" };
}

export async function deleteCashEntry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requirePartner();
  const id = String(fd.get("id") ?? "");
  const existing = await db.cashEntry.findUnique({ where: { id }, select: { type: true, usd: true, orderId: true } });
  if (!existing) return { error: "El movimiento ya no existe" };
  await db.cashEntry.delete({ where: { id } });
  await audit(user.id, "cash.delete", "CashEntry", id, { type: existing.type, usd: Number(existing.usd), orderId: existing.orderId });
  refresh();
  return { ok: true, message: existing.orderId ? "Movimiento borrado: la venta vuelve a Ventas a asentar" : "Movimiento borrado" };
}

/** Asienta una venta cerrada: venta completa o comisión (porcentaje o monto fijo). */
export async function settleSale(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requirePartner();
  const parsed = parseSettleForm(formObject(fd));
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  if (!(await isPartnerId(d.partnerId))) return { error: "Esa persona no es socia" };
  const order = await db.order.findUnique({
    where: { id: d.orderId },
    select: { number: true, name: true, status: true, total: true, currency: true, exchangeRate: true, cashEntry: { select: { id: true } } },
  });
  if (!order) return { error: "El pedido no existe" };
  if (order.cashEntry) return { error: "Esa venta ya está asentada" };
  if (!CLOSED_WON.includes(order.status)) return { error: "El pedido todavía no está cerrado" };
  const amount = commissionAmount(Number(order.total), d.mode, d.value);
  if (amount == null) return { error: "Revisá el porcentaje o el monto" };
  const currency = order.currency === "ARS" ? "ARS" : "USD";
  const rate = currency === "ARS" ? Number(order.exchangeRate ?? 0) || (await getExchangeRate(await getSettings())).rate : null;
  const usd = toUsd(amount, currency, rate);
  if (usd == null) return { error: "No hay cotización para pasar el monto a dólares" };
  const code = orderCode(order.number);
  const how = d.mode === "PCT" ? ` (comisión ${d.value} %)` : d.mode === "FIXED" ? " (comisión)" : "";
  try {
    const created = await db.cashEntry.create({
      data: {
        date: new Date(`${d.date}T12:00:00Z`),
        type: "INGRESO",
        concept: `Venta ${code} — ${order.name}${how}`,
        category: "Ventas",
        amount,
        currency,
        rate,
        usd,
        partnerId: d.partnerId,
        orderId: d.orderId,
        createdById: user.id,
      },
      select: { id: true },
    });
    await audit(user.id, "cash.settle", "CashEntry", created.id, { orderId: d.orderId, mode: d.mode, usd });
  } catch (e) {
    // Dos socios asentando a la vez: el segundo choca con el pedido ya asentado.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "Esa venta ya está asentada" };
    throw e;
  }
  refresh();
  return { ok: true, message: `Venta ${code} asentada` };
}

async function setDismissed(fd: FormData, dismissed: boolean): Promise<ActionState> {
  const user = await requirePartner();
  const orderId = String(fd.get("orderId") ?? "");
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true } });
  if (!order) return { error: "El pedido no existe" };
  await db.order.update({ where: { id: orderId }, data: { cashDismissedAt: dismissed ? new Date() : null } });
  await audit(user.id, dismissed ? "cash.dismiss" : "cash.restore", "Order", orderId, {});
  refresh();
  return { ok: true, message: dismissed ? "Venta sacada de la lista" : "Venta devuelta a la lista" };
}

export async function dismissSale(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return setDismissed(fd, true);
}

export async function restoreSale(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return setDismissed(fd, false);
}
