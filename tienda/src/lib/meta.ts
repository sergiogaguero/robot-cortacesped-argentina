import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import type { Settings } from "./settings-schema";
import { parseFieldData, type MetaFieldData } from "./meta-leads-parse";

const graphUrl = (path: string) => `https://graph.facebook.com/${env.metaGraphVersion}/${path}`;

/** Valida la firma X-Hub-Signature-256 que manda Meta en cada webhook. */
export function verifyMetaSignature(rawBody: string, header: string | null): boolean {
  if (!env.metaAppSecret) return false;
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", env.metaAppSecret).update(rawBody).digest("hex");
  const a = Buffer.from(header.slice(7), "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

async function graphGet<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  if (!env.metaAccessToken) throw new Error("Falta META_ACCESS_TOKEN");
  const url = new URL(graphUrl(path));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", env.metaAccessToken);
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  const json = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok || json.error) throw new Error(`Graph API: ${json.error?.message ?? res.status}`);
  return json;
}

type GraphLead = {
  id: string;
  created_time: string;
  field_data: MetaFieldData;
  ad_name?: string;
  campaign_name?: string;
  form_id?: string;
};

const formNames = new Map<string, string>();
async function formName(formId?: string): Promise<string | null> {
  if (!formId) return null;
  if (formNames.has(formId)) return formNames.get(formId)!;
  try {
    const f = await graphGet<{ name: string }>(formId, { fields: "name" });
    formNames.set(formId, f.name);
    return f.name;
  } catch {
    return null;
  }
}

/** Trae un lead por su leadgen_id y lo deja listo para upsertLead(). */
export async function fetchMetaLead(leadgenId: string) {
  const l = await graphGet<GraphLead>(leadgenId, { fields: "id,created_time,field_data,ad_name,campaign_name,form_id" });
  return toLeadInput(l);
}

async function toLeadInput(l: GraphLead) {
  const parsed = parseFieldData(l.field_data ?? []);
  return {
    source: "META_LEAD_ADS" as const,
    externalId: `meta:${l.id}`,
    ...parsed,
    campaign: l.campaign_name ?? null,
    adName: l.ad_name ?? null,
    formName: await formName(l.form_id),
    raw: l as unknown as object,
    createdAt: l.created_time ? new Date(l.created_time) : undefined,
  };
}

/** Sincronización manual: trae los leads recientes de todos los formularios de la página. */
export async function fetchRecentPageLeads(pageId: string, sinceDays = 30) {
  const since = Math.floor(Date.now() / 1000) - sinceDays * 86400;
  const forms = await graphGet<{ data: { id: string; name: string }[] }>(`${pageId}/leadgen_forms`, { fields: "id,name", limit: "100" });
  const out = [];
  for (const form of forms.data) {
    formNames.set(form.id, form.name);
    const leads = await graphGet<{ data: GraphLead[] }>(`${form.id}/leads`, {
      fields: "id,created_time,field_data,ad_name,campaign_name,form_id",
      limit: "200",
      filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]),
    });
    for (const l of leads.data) out.push(await toLeadInput({ ...l, form_id: form.id }));
  }
  return out;
}

const sha256 = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest("hex");

/** Conversions API: manda un evento del servidor (deduplicado con el Píxel por eventId). */
export async function sendCapiEvent(
  settings: Settings,
  e: { eventName: string; eventId: string; email?: string; phone?: string; value?: number; currency?: string; url?: string; ip?: string; userAgent?: string },
) {
  const pixelId = settings.integrations.metaPixel.pixelId;
  if (!pixelId || !env.metaCapiToken) return;
  const phone = e.phone?.replace(/\D/g, "");
  const body = {
    data: [
      {
        event_name: e.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: e.eventId,
        action_source: "website",
        event_source_url: e.url,
        user_data: {
          ...(e.email ? { em: [sha256(e.email)] } : {}),
          ...(phone ? { ph: [sha256(phone)] } : {}),
          ...(e.ip ? { client_ip_address: e.ip } : {}),
          ...(e.userAgent ? { client_user_agent: e.userAgent } : {}),
        },
        custom_data: e.value != null ? { value: e.value, currency: e.currency ?? "USD" } : undefined,
      },
    ],
  };
  const res = await fetch(`${graphUrl(`${pixelId}/events`)}?access_token=${encodeURIComponent(env.metaCapiToken)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) console.error("CAPI:", res.status, await res.text().catch(() => ""));
}
