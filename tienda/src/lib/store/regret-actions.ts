"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { orderCode } from "@/lib/format";
import { emailLayout, sendMail } from "@/lib/email";
import { clientIp } from "./server";
import type { FormState } from "./types";

const schema = z.object({
  code: z.string().trim().min(1, "Ingresá el número de pedido").max(20),
  email: z.string().trim().toLowerCase().email("Email inválido").max(160),
  reason: z.string().trim().max(1000).optional(),
});

/** Acepta "RC-00012", "rc00012", "12" … */
function parseOrderNumber(code: string): number | null {
  const digits = code.replace(/\D/g, "");
  const n = Number(digits);
  return digits && Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Botón de arrepentimiento (Res. 424/2020): registra la revocación y devuelve un código de trámite. */
export async function regretAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await getSettings();
  if (!settings.features.regretButton.enabled) return { error: "Esta función no está disponible." };
  if (String(form.get("website") ?? "").trim() !== "") return { error: "No pudimos procesar la solicitud." };
  const ip = await clientIp();
  if (!rateLimit(`regret:${ip}`, 5, 15 * 60_000)) return { error: "Hiciste varios intentos seguidos. Probá de nuevo en unos minutos." };

  const parsed = schema.safeParse({ code: form.get("code") ?? "", email: form.get("email") ?? "", reason: form.get("reason") || undefined });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Revisá los datos marcados.", fieldErrors };
  }
  const number = parseOrderNumber(parsed.data.code);
  const order = number
    ? await db.order.findFirst({ where: { number, email: { equals: parsed.data.email, mode: "insensitive" } } })
    : null;
  if (!order) return { error: "No encontramos un pedido con ese número y email. Revisá los datos o escribinos." };

  const code = `ARR-${String(order.number).padStart(5, "0")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  await db.$transaction([
    db.order.update({ where: { id: order.id }, data: { regretAt: order.regretAt ?? new Date() } }),
    db.activity.create({
      data: {
        type: "SYSTEM",
        orderId: order.id,
        customerId: order.customerId,
        message: "Botón de arrepentimiento",
        data: { code, reason: parsed.data.reason ?? null, ip },
      },
    }),
  ]);

  // Aviso por email (al comprador y al equipo). Si falla, el trámite igual queda registrado.
  const oc = orderCode(order.number);
  const html = emailLayout({
    storeName: settings.store.name,
    title: "Recibimos tu solicitud de arrepentimiento",
    intro: `Registramos la revocación de la compra ${oc}. Te vamos a contactar para coordinar la devolución.`,
    rows: [
      ["Pedido", oc],
      ["Código de trámite", code],
    ],
  });
  const team = settings.store.notifyEmails.length ? settings.store.notifyEmails : [settings.store.email];
  await Promise.allSettled([
    sendMail({ to: order.email, subject: `Arrepentimiento de compra ${oc} — código ${code}`, html }),
    sendMail({ to: team, subject: `Botón de arrepentimiento: ${oc}`, html, replyTo: order.email }),
  ]);

  return { ok: true, code };
}
