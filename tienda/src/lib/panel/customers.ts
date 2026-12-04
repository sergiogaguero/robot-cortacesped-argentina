"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActivityType } from "@prisma/client";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ACTIVITY_LABEL, CONTACT_TYPES, formObject, optStr, zodState, type ActionState } from "./common";

const customerSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .optional()
    .transform((v) => v || null)
    .refine((v) => v == null || z.string().email().safeParse(v).success, "Email inválido"),
  phone: optStr(40),
  docType: optStr(20),
  docNumber: optStr(30),
  taxCondition: optStr(60),
  province: optStr(80),
  city: optStr(120),
  address: optStr(200),
  zip: optStr(20),
  source: optStr(80),
  tags: z
    .string()
    .max(500)
    .optional()
    .transform((v) =>
      [...new Set((v ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20),
    ),
  notes: optStr(5000),
});

function refresh(id?: string) {
  revalidatePath("/panel/clientes");
  if (id) revalidatePath(`/panel/clientes/${id}`);
}

export async function createCustomer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = customerSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const data = parsed.data;
  if (data.email) {
    const dup = await db.customer.findFirst({ where: { email: data.email }, select: { id: true, name: true } });
    if (dup) return { error: `Ya existe un cliente con ese email (${dup.name}).`, data: { duplicateId: dup.id } };
  }
  const customer = await db.customer.create({
    data: { ...data, source: data.source ?? "carga manual", activities: { create: { type: "SYSTEM", userId: user.id, message: "Cliente creado desde el panel" } } },
  });
  await audit(user.id, "customer.create", "Customer", customer.id, { name: customer.name });
  refresh();
  redirect(`/panel/clientes/${customer.id}`);
}

export async function updateCustomer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const obj = formObject(fd);
  const customerId = z.string().min(1).max(40).safeParse(obj.customerId);
  if (!customerId.success) return { error: "Cliente inválido" };
  const parsed = customerSchema.safeParse(obj);
  if (!parsed.success) return zodState(parsed.error);
  const existing = await db.customer.findUnique({ where: { id: customerId.data } });
  if (!existing) return { error: "El cliente no existe" };
  const { source: _ignored, ...data } = parsed.data;
  void _ignored;
  await db.customer.update({ where: { id: existing.id }, data });
  const changed = Object.keys(data).filter((k) => JSON.stringify(existing[k as keyof typeof existing]) !== JSON.stringify(data[k as keyof typeof data]));
  await audit(user.id, "customer.update", "Customer", existing.id, { changed });
  refresh(existing.id);
  return { ok: true, message: "Datos guardados" };
}

const activitySchema = z.object({
  customerId: z.string().min(1).max(40),
  type: z.enum(CONTACT_TYPES),
  message: z.string().trim().min(1, "Escribí un comentario").max(5000),
});

export async function addCustomerActivity(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = activitySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { customerId, type, message } = parsed.data;
  const exists = await db.customer.count({ where: { id: customerId } });
  if (!exists) return { error: "El cliente no existe" };
  await db.activity.create({ data: { type: type as ActivityType, customerId, userId: user.id, message } });
  await audit(user.id, type === "NOTE" ? "customer.note" : "customer.contact", "Customer", customerId, { type });
  refresh(customerId);
  return { ok: true, message: `${ACTIVITY_LABEL[type]} registrada` };
}

/** Borra un cliente (solo administradores). No se puede si tiene pedidos: el historial de ventas se conserva. */
export async function deleteCustomer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const customerId = z.string().min(1).max(40).safeParse(fd.get("customerId"));
  if (!customerId.success) return { error: "Cliente inválido" };
  if (fd.get("confirm") !== "on") return { error: "Marcá la casilla para confirmar el borrado" };
  const c = await db.customer.findUnique({ where: { id: customerId.data }, include: { _count: { select: { orders: true, leads: true } } } });
  if (!c) return { error: "El cliente ya no existe" };
  if (c._count.orders > 0) {
    return { error: `No se puede borrar: tiene ${c._count.orders} pedido${c._count.orders === 1 ? "" : "s"}. Cancelalos o dejalo como está.` };
  }
  await db.customer.delete({ where: { id: c.id } });
  await audit(user.id, "customer.delete", "Customer", c.id, { name: c.name, email: c.email, phone: c.phone, leads: c._count.leads });
  revalidatePath("/panel/clientes");
  revalidatePath("/panel/leads");
  redirect("/panel/clientes");
}
