import { env } from "@/lib/env";
import { syncSocialMetrics } from "@/lib/social-metrics";

/**
 * Sincronización diaria de métricas de redes (Vercel Cron, ver vercel.json).
 * Vercel manda `Authorization: Bearer $CRON_SECRET`; sin esa variable el endpoint queda cerrado.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await syncSocialMetrics();
  return Response.json(result);
}
