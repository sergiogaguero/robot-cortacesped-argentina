import { syncCatalogFromSource } from "@/lib/catalog-sync";
import { db } from "@/lib/db";
import { sendDailyDigest } from "@/lib/digest";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { syncSocialMetrics } from "@/lib/social-metrics";

/**
 * Tarea diaria (Vercel Cron, ver vercel.json): sincroniza redes y el catálogo compartido, y manda el resumen "Para hoy".
 * Vercel manda `Authorization: Bearer $CRON_SECRET`; sin esa variable el endpoint queda cerrado.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const settings = await getSettings();
  const social = settings.integrations.social.enabled ? await syncSocialMetrics().catch((e) => ({ ok: false, error: String(e) })) : { skipped: true };
  const catalogOn = settings.integrations.catalogSource.enabled;
  const catalog = catalogOn ? await syncCatalogFromSource().catch((e) => ({ ok: false, error: String(e) })) : { skipped: true };
  if (catalogOn) await db.auditLog.create({ data: { action: "catalog.sync", entity: "cron", data: catalog as object } }).catch(() => {});
  const digest = await sendDailyDigest().catch((e) => ({ error: String(e) }));
  await db.auditLog.create({ data: { action: "daily_digest", entity: "cron", data: digest as object } }).catch(() => {});
  return Response.json({ social, catalog, digest });
}
