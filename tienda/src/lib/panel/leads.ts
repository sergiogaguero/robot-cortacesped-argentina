"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActivityType, LeadStatus, Prisma } from "@prisma/client";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { LEAD_STATUS_LABEL } from "@/lib/format";
import { convertLeadToCustomer, upsertLead } from "@/lib/leads";
import { fetchRecentPageLeads } from "@/lib/meta";
import { csvRowToLead, parseDelimited } from "@/lib/meta-leads-parse";
import { getSettings } from "@/lib/settings";
import { ACTIVITY_LABEL, CONTACT_TYPES, decodeCsvBytes, formObject, optStr, zodState, type ActionState } from "./common";

const id = z.string().min(1).max(40);
const STATUS = z.enum(["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"]);

function refresh(leadId?: string) {
  revalidatePath("/panel/leads");
  revalidatePath("/panel");
  if (leadId) revalidatePath(`/panel/leads/${leadId}`);
}

const newLeadSchema = z
  .object({
    source: z.enum(["MANUAL", "WHATSAPP", "INSTAGRAM"]),
    name: optStr(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(160)
      .optional()
      .transform((v) => v || null)
      .refine((v) => v == null || z.string().email().safeParse(v).success, "Email inválido"),
    phone: optStr(40),
    productInterest: optStr(160),
    campaign: optStr(160),
    message: optStr(5000),
    assignToMe: z.string().optional(),
  })
  .refine((d) => d.name || d.email || d.phone, { message: "Cargá al menos nombre, email o teléfono", path: ["name"] });

export async function createLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = newLeadSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { assignToMe, ...input } = parsed.data;
  const { lead } = await upsertLead(input, { notify: false });
  if (assignToMe === "on") await db.lead.update({ where: { id: lead.id }, data: { assignedToId: user.id } });
  await db.activity.create({ data: { type: "SYSTEM", leadId: lead.id, userId: user.id, message: "Lead cargado a mano desde el panel" } });
  await audit(user.id, "lead.create", "Lead", lead.id, { source: input.source });
  refresh();
  redirect(`/panel/leads/${lead.id}`);
}

const statusSchema = z.object({ leadId: id, status: STATUS });

export async function updateLeadStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = statusSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { leadId, status } = parsed.data;
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) return { error: "El lead no existe" };
  if (lead.status === status) return { error: "El lead ya está en ese estado" };
  const data: Prisma.LeadUpdateInput = { status: status as LeadStatus };
  if (status !== "NEW" && !lead.contactedAt) data.contactedAt = new Date();
  await db.$transaction([
    db.lead.update({ where: { id: leadId }, data }),
    db.activity.create({
      data: {
        type: "STATUS_CHANGE",
        leadId,
        userId: user.id,
        message: `Estado: ${LEAD_STATUS_LABEL[lead.status]} → ${LEAD_STATUS_LABEL[status]}`,
        data: { from: lead.status, to: status },
      },
    }),
  ]);
  await audit(user.id, "lead.status", "Lead", leadId, { from: lead.status, to: status });
  refresh(leadId);
  return { ok: true, message: `Estado actualizado a "${LEAD_STATUS_LABEL[status]}"` };
}

const assignSchema = z.object({ leadId: id, assignedToId: z.string().max(40).optional() });

export async function assignLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = assignSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { leadId } = parsed.data;
  const assignedToId = parsed.data.assignedToId || null;
  const assignee = assignedToId
    ? await db.user.findFirst({ where: { id: assignedToId, active: true, role: { in: ["ADMIN", "SELLER"] } } })
    : null;
  if (assignedToId && !assignee) return { error: "Vendedor inválido" };
  const lead = await db.lead.findUnique({ where: { id: leadId }, select: { assignedToId: true } });
  if (!lead) return { error: "El lead no existe" };
  if (lead.assignedToId === assignedToId) return { ok: true, message: "Sin cambios" };
  await db.$transaction([
    db.lead.update({ where: { id: leadId }, data: { assignedToId } }),
    db.activity.create({ data: { type: "SYSTEM", leadId, userId: user.id, message: assignee ? `Asignado a ${assignee.name}` : "Sin asignar" } }),
  ]);
  await audit(user.id, "lead.assign", "Lead", leadId, { assignedToId });
  refresh(leadId);
  return { ok: true, message: assignee ? `Asignado a ${assignee.name}` : "Lead sin asignar" };
}

const activitySchema = z.object({
  leadId: id,
  type: z.enum(CONTACT_TYPES),
  message: z.string().trim().min(1, "Escribí un comentario").max(5000),
});

export async function addLeadActivity(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = activitySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { leadId, type, message } = parsed.data;
  const lead = await db.lead.findUnique({ where: { id: leadId }, select: { contactedAt: true, status: true } });
  if (!lead) return { error: "El lead no existe" };
  const isContact = type !== "NOTE";
  const ops: Prisma.PrismaPromise<unknown>[] = [db.activity.create({ data: { type: type as ActivityType, leadId, userId: user.id, message } })];
  // Primer contacto: se registra la fecha y, si seguía como nuevo, pasa a "Contactado"
  if (isContact && !lead.contactedAt) {
    ops.push(db.lead.update({ where: { id: leadId }, data: { contactedAt: new Date(), ...(lead.status === "NEW" ? { status: "CONTACTED" } : {}) } }));
    if (lead.status === "NEW") {
      ops.push(
        db.activity.create({
          data: { type: "STATUS_CHANGE", leadId, userId: user.id, message: "Estado: Nuevo → Contactado", data: { from: "NEW", to: "CONTACTED" } },
        }),
      );
    }
  }
  await db.$transaction(ops);
  await audit(user.id, isContact ? "lead.contact" : "lead.note", "Lead", leadId, { type });
  refresh(leadId);
  return { ok: true, message: `${ACTIVITY_LABEL[type]} registrada` };
}

export async function convertLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const leadId = id.safeParse(fd.get("leadId"));
  if (!leadId.success) return { error: "Lead inválido" };
  const lead = await db.lead.findUnique({ where: { id: leadId.data }, select: { customerId: true } });
  if (!lead) return { error: "El lead no existe" };
  if (lead.customerId) return { ok: true, message: "El lead ya está vinculado a un cliente", data: { customerId: lead.customerId } };
  const customerId = await convertLeadToCustomer(leadId.data);
  await db.activity.create({ data: { type: "SYSTEM", leadId: leadId.data, customerId, userId: user.id, message: "Lead convertido en cliente" } });
  await audit(user.id, "lead.convert", "Lead", leadId.data, { customerId });
  refresh(leadId.data);
  revalidatePath("/panel/clientes");
  return { ok: true, message: "Cliente creado", data: { customerId } };
}

const MAX_ROWS = 5000;

/** Importa leads desde un CSV/TSV exportado de Meta Business Suite / Ads Manager. */
export async function importLeadsCsv(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo CSV o TSV" };
  if (file.size > 10 * 1024 * 1024) return { error: "El archivo supera los 10 MB" };
  let rows: Record<string, string>[];
  try {
    rows = parseDelimited(decodeCsvBytes(new Uint8Array(await file.arrayBuffer())));
  } catch {
    return { error: "No se pudo leer el archivo. ¿Es un CSV/TSV?" };
  }
  if (!rows.length) return { error: "El archivo no tiene filas" };
  if (rows.length > MAX_ROWS) return { error: `El archivo tiene ${rows.length} filas; el máximo por importación es ${MAX_ROWS}` };

  let created = 0;
  let duplicates = 0;
  const errors: string[] = [];
  for (const [i, row] of rows.entries()) {
    const line = i + 2; // la fila 1 es el encabezado
    try {
      const lead = csvRowToLead(row);
      if (!lead.name && !lead.email && !lead.phone) {
        errors.push(`Fila ${line}: sin nombre, email ni teléfono`);
        continue;
      }
      const res = await upsertLead({ source: "CSV_IMPORT", ...lead, raw: row }, { notify: false });
      if (res.created) created++;
      else duplicates++;
    } catch (err) {
      errors.push(`Fila ${line}: ${err instanceof Error ? err.message.slice(0, 160) : "error"}`);
    }
  }
  await audit(user.id, "lead.import", "Lead", undefined, { file: file.name, rows: rows.length, created, duplicates, errors: errors.length });
  refresh();
  return {
    ok: true,
    message: `Importación terminada: ${created} nuevos, ${duplicates} duplicados, ${errors.length} con error.`,
    data: { total: rows.length, created, duplicates, errors: errors.slice(0, 50) },
  };
}

/** Sincronización manual con Meta Lead Ads (últimos 30 días). */
export async function syncMetaLeads(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const settings = await getSettings();
  const { enabled, pageId } = settings.integrations.metaLeads;
  if (!enabled || !pageId || !process.env.META_ACCESS_TOKEN) {
    return { error: "La integración con Meta Lead Ads no está configurada (Admin → Configuración y META_ACCESS_TOKEN)." };
  }
  let inputs: Awaited<ReturnType<typeof fetchRecentPageLeads>>;
  try {
    inputs = await fetchRecentPageLeads(pageId, 30);
  } catch (err) {
    return { error: `No se pudo consultar Meta: ${err instanceof Error ? err.message : "error desconocido"}` };
  }
  let created = 0;
  let duplicates = 0;
  const errors: string[] = [];
  for (const input of inputs) {
    try {
      const res = await upsertLead(input, { notify: false });
      if (res.created) created++;
      else duplicates++;
    } catch (err) {
      errors.push(`${input.externalId}: ${err instanceof Error ? err.message.slice(0, 160) : "error"}`);
    }
  }
  await audit(user.id, "lead.meta_sync", "Lead", undefined, { total: inputs.length, created, duplicates, errors: errors.length });
  refresh();
  return {
    ok: true,
    message: `Sincronización con Meta: ${inputs.length} leads leídos, ${created} nuevos, ${duplicates} ya cargados${errors.length ? `, ${errors.length} con error` : ""}.`,
    data: { total: inputs.length, created, duplicates, errors: errors.slice(0, 50) },
  };
}

// ───────── Edición, borrado y acciones en lote ─────────

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(160)
  .optional()
  .transform((v) => v || null)
  .refine((v) => v == null || z.string().email().safeParse(v).success, "Email inválido");

const editSchema = z
  .object({
    leadId: id,
    name: optStr(120),
    email: emailField,
    phone: optStr(40),
    productInterest: optStr(160),
    campaign: optStr(160),
    message: optStr(5000),
  })
  .refine((d) => d.name || d.email || d.phone, { message: "Dejá al menos nombre, email o teléfono", path: ["name"] });

const EDIT_LABELS: Record<string, string> = { name: "nombre", email: "email", phone: "teléfono", productInterest: "interés", campaign: "campaña", message: "mensaje" };

export async function updateLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = editSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodState(parsed.error);
  const { leadId, ...data } = parsed.data;
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) return { error: "El lead no existe" };
  const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => (lead[k] ?? null) !== (data[k] ?? null));
  if (!changed.length) return { ok: true, message: "Sin cambios" };
  const changes = Object.fromEntries(changed.map((k) => [k, { from: lead[k] ?? null, to: data[k] ?? null }]));
  await db.$transaction([
    db.lead.update({ where: { id: leadId }, data }),
    db.activity.create({ data: { type: "SYSTEM", leadId, userId: user.id, message: `Datos editados: ${changed.map((k) => EDIT_LABELS[k]).join(", ")}` } }),
  ]);
  await audit(user.id, "lead.update", "Lead", leadId, changes as Prisma.InputJsonValue);
  refresh(leadId);
  return { ok: true, message: "Datos guardados" };
}

/** Borra un lead (solo administradores). Su historial se borra con él; el cliente, si tiene, queda. */
export async function deleteLead(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const leadId = id.safeParse(fd.get("leadId"));
  if (!leadId.success) return { error: "Lead inválido" };
  if (fd.get("confirm") !== "on") return { error: "Marcá la casilla para confirmar el borrado" };
  const lead = await db.lead.findUnique({ where: { id: leadId.data } });
  if (!lead) return { error: "El lead ya no existe" };
  await db.lead.delete({ where: { id: lead.id } });
  await audit(user.id, "lead.delete", "Lead", lead.id, {
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    source: lead.source,
    status: lead.status,
    createdAt: lead.createdAt.toISOString(),
  });
  refresh();
  redirect("/panel/leads");
}

const bulkSchema = z.object({
  ids: z.array(id).min(1, "Elegí al menos un lead").max(200),
  op: z.string().regex(/^(assign:.*|status:(NEW|CONTACTED|QUALIFIED|WON|LOST)|delete)$/, "Elegí qué hacer con los leads"),
});

/** Acciones sobre varios leads a la vez: asignar, cambiar estado o borrar (este último, solo admin). */
export async function bulkLeads(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = bulkSchema.safeParse({ ids: fd.getAll("ids").map(String), op: String(fd.get("op") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { ids, op } = parsed.data;
  const leads = await db.lead.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, assignedToId: true, contactedAt: true, name: true, email: true, phone: true } });
  if (!leads.length) return { error: "Los leads elegidos ya no existen" };
  const n = leads.length;
  const plural = (x: number) => `${x} lead${x === 1 ? "" : "s"}`;

  if (op === "delete") {
    if (user.role !== "ADMIN") return { error: "Solo un administrador puede borrar leads" };
    if (fd.get("confirmDelete") !== "on") return { error: "Para borrar, marcá también la casilla de confirmación" };
    await db.lead.deleteMany({ where: { id: { in: leads.map((l) => l.id) } } });
    await audit(user.id, "lead.delete_bulk", "Lead", undefined, { leads: leads.map((l) => ({ id: l.id, name: l.name, email: l.email, phone: l.phone })) });
    refresh();
    return { ok: true, message: `${plural(n)} borrado${n === 1 ? "" : "s"}` };
  }

  if (op.startsWith("assign:")) {
    const assignedToId = op.slice(7) || null;
    const assignee = assignedToId ? await db.user.findFirst({ where: { id: assignedToId, active: true, role: { in: ["ADMIN", "SELLER"] } } }) : null;
    if (assignedToId && !assignee) return { error: "Vendedor inválido" };
    const targets = leads.filter((l) => l.assignedToId !== assignedToId);
    if (targets.length) {
      await db.$transaction([
        db.lead.updateMany({ where: { id: { in: targets.map((l) => l.id) } }, data: { assignedToId } }),
        db.activity.createMany({
          data: targets.map((l) => ({ type: "SYSTEM" as const, leadId: l.id, userId: user.id, message: assignee ? `Asignado a ${assignee.name}` : "Sin asignar" })),
        }),
      ]);
      await audit(user.id, "lead.assign_bulk", "Lead", undefined, { ids: targets.map((l) => l.id), assignedToId });
    }
    refresh();
    return { ok: true, message: `${plural(targets.length)} ${assignee ? `asignado${targets.length === 1 ? "" : "s"} a ${assignee.name}` : `sin asignar`}` };
  }

  const status = op.slice(7) as LeadStatus;
  const targets = leads.filter((l) => l.status !== status);
  if (targets.length) {
    const now = new Date();
    await db.$transaction([
      ...targets.map((l) =>
        db.lead.update({ where: { id: l.id }, data: { status, ...(status !== "NEW" && !l.contactedAt ? { contactedAt: now } : {}) } }),
      ),
      db.activity.createMany({
        data: targets.map((l) => ({
          type: "STATUS_CHANGE" as const,
          leadId: l.id,
          userId: user.id,
          message: `Estado: ${LEAD_STATUS_LABEL[l.status]} → ${LEAD_STATUS_LABEL[status]}`,
          data: { from: l.status, to: status },
        })),
      }),
    ]);
    await audit(user.id, "lead.status_bulk", "Lead", undefined, { ids: targets.map((l) => l.id), to: status });
  }
  refresh();
  return { ok: true, message: `${plural(targets.length)} pasado${targets.length === 1 ? "" : "s"} a "${LEAD_STATUS_LABEL[status]}"` };
}
