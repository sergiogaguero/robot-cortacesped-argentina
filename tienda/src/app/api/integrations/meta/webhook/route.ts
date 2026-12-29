import { after } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { fetchMetaLead, verifyMetaSignature } from "@/lib/meta";
import { upsertLead } from "@/lib/leads";
import { processSocialEvents } from "@/lib/social";
import { parseSocialWebhook } from "@/lib/social-parse";

/** Guardar los mensajes, esperar por si la persona sigue escribiendo y consultar a la IA. */
export const maxDuration = 60;

/**
 * Webhook de Meta (una sola URL para todo):
 * - objeto "page", campo "leadgen": Lead Ads → se trae el lead de la Graph API y se guarda.
 * - objeto "page", campos "messages" / "feed": Messenger y comentarios de la página.
 * - objeto "instagram", campos "messages" / "comments": Instagram Direct y comentarios.
 * GET: verificación de la suscripción. Configuración en docs/META-LEADS.md y docs/REDES.md.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && env.metaVerifyToken && token === env.metaVerifyToken && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const settings = await getSettings();
  const { messages, comments, leadgenIds } = parseSocialWebhook(payload);
  const ids = settings.integrations.metaLeads.enabled ? leadgenIds : [];

  // Meta exige respuesta rápida: se procesa después de responder.
  after(async () => {
    for (const id of ids) {
      try {
        const lead = await fetchMetaLead(id);
        await upsertLead(lead);
      } catch (err) {
        console.error("Meta lead", id, err);
        await db.auditLog.create({ data: { action: "meta_lead_error", entity: "lead", entityId: id, data: { error: String(err) } } }).catch(() => {});
      }
    }
    if (messages.length || comments.length) await processSocialEvents(messages, comments);
  });
  return Response.json({ ok: true, leads: ids.length, messages: messages.length, comments: comments.length });
}
