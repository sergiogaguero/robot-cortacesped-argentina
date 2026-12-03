import { after } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { fetchMetaLead, verifyMetaSignature } from "@/lib/meta";
import { upsertLead } from "@/lib/leads";

/**
 * Webhook de Meta Lead Ads (objeto "page", campo "leadgen").
 * GET: verificación de la suscripción. POST: un lead nuevo → se trae de la Graph API y se guarda.
 * Configuración paso a paso en docs/META-LEADS.md.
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

type LeadgenPayload = {
  object?: string;
  entry?: { id: string; changes?: { field: string; value: { leadgen_id?: string; form_id?: string; page_id?: string; created_time?: number } }[] }[];
};

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const settings = await getSettings();
  if (!settings.integrations.metaLeads.enabled) return Response.json({ ok: true, ignored: "disabled" });

  const payload = JSON.parse(raw) as LeadgenPayload;
  const ids = (payload.entry ?? []).flatMap((e) => (e.changes ?? []).filter((c) => c.field === "leadgen").map((c) => c.value.leadgen_id).filter(Boolean)) as string[];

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
  });
  return Response.json({ ok: true, received: ids.length });
}
