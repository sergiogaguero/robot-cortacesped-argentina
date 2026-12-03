"use server";

import { z } from "zod";
import { upsertLead } from "@/lib/leads";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "./server";
import type { FormState } from "./types";

const contactSchema = z
  .object({
    name: z.string().trim().min(2, "Ingresá tu nombre").max(120),
    email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Email inválido").max(160)]),
    phone: z.string().trim().max(40),
    productInterest: z.string().trim().max(120).optional(),
    message: z.string().trim().min(5, "Contanos en qué te podemos ayudar").max(2000),
  })
  .refine((d) => d.email !== "" || d.phone.length >= 6, { message: "Dejanos un email o un teléfono", path: ["email"] });

/** Formulario de contacto → lead en el CRM (origen "Formulario web"). */
export async function contactAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (String(form.get("website") ?? "").trim() !== "") return { ok: true }; // honeypot: se descarta en silencio
  const ip = await clientIp();
  if (!rateLimit(`contact:${ip}`, 5, 10 * 60_000)) return { error: "Enviaste varios mensajes seguidos. Probá de nuevo en unos minutos." };

  const parsed = contactSchema.safeParse({
    name: form.get("name") ?? "",
    email: form.get("email") ?? "",
    phone: form.get("phone") ?? "",
    productInterest: form.get("productInterest") || undefined,
    message: form.get("message") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Revisá los datos marcados.", fieldErrors };
  }
  const d = parsed.data;
  try {
    await upsertLead({
      source: "WEB_CONTACT",
      name: d.name,
      email: d.email || null,
      phone: d.phone || null,
      message: d.message,
      productInterest: d.productInterest || null,
      formName: "Contacto (tienda)",
    });
  } catch (err) {
    console.error("contacto", err);
    return { error: "No pudimos enviar tu mensaje. Probá de nuevo o escribinos por WhatsApp." };
  }
  return { ok: true };
}
