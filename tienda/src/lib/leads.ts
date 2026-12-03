import "server-only";
import type { LeadSource, Prisma } from "@prisma/client";
import { db } from "./db";
import { getSettings } from "./settings";
import { notifyNewLead } from "./notify";

export type LeadInput = {
  source: LeadSource;
  externalId?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  message?: string | null;
  productInterest?: string | null;
  campaign?: string | null;
  adName?: string | null;
  formName?: string | null;
  raw?: Prisma.InputJsonValue;
  createdAt?: Date;
};

/**
 * Crea (o actualiza, si ya existe el externalId) un lead y lo vincula a un cliente existente
 * con el mismo email o teléfono. Devuelve null si era un duplicado.
 */
export async function upsertLead(input: LeadInput, opts: { notify?: boolean } = {}) {
  const email = input.email?.trim().toLowerCase() || null;
  const phone = input.phone?.trim() || null;
  if (input.externalId) {
    const dup = await db.lead.findUnique({ where: { externalId: input.externalId } });
    if (dup) return { lead: dup, created: false };
  }
  const customer =
    email || phone
      ? await db.customer.findFirst({ where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] } })
      : null;

  const settings = await getSettings();
  const autoAssign = input.source === "META_LEAD_ADS" ? settings.integrations.metaLeads.autoAssignToId : "";
  const assignee = autoAssign ? await db.user.findFirst({ where: { id: autoAssign, active: true } }) : null;

  const lead = await db.lead.create({
    data: {
      source: input.source,
      externalId: input.externalId ?? null,
      name: input.name?.trim() || null,
      email,
      phone,
      message: input.message?.trim() || null,
      productInterest: input.productInterest || null,
      campaign: input.campaign || null,
      adName: input.adName || null,
      formName: input.formName || null,
      raw: input.raw,
      customerId: customer?.id ?? null,
      assignedToId: assignee?.id ?? null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      activities: { create: { type: "SYSTEM", customerId: customer?.id ?? null, message: "Lead recibido" } },
    },
  });
  if (opts.notify !== false) await notifyNewLead(lead.id).catch((e) => console.error("notifyNewLead", e));
  return { lead, created: true };
}

/** Convierte un lead en cliente del CRM (o lo vincula al existente). */
export async function convertLeadToCustomer(leadId: string) {
  const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } });
  if (lead.customerId) return lead.customerId;
  const customer = await db.customer.create({
    data: {
      name: lead.name ?? lead.email ?? lead.phone ?? "Sin nombre",
      email: lead.email,
      phone: lead.phone,
      source: lead.source === "META_LEAD_ADS" ? `meta (${lead.campaign ?? lead.formName ?? "lead ads"})` : lead.source.toLowerCase(),
    },
  });
  await db.lead.update({ where: { id: leadId }, data: { customerId: customer.id } });
  return customer.id;
}
