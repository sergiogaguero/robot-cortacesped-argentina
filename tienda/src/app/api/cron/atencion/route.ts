import { insistirPendientes } from "@/lib/attention";
import { env } from "@/lib/env";

/**
 * Cada 5 minutos (GitHub Actions, ver .github/workflows/tienda-atencion.yml): segundo aviso por las charlas "Para atender" que nadie tomó.
 * GitHub manda `Authorization: Bearer $CRON_SECRET`; sin esa variable el endpoint queda cerrado.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await insistirPendientes());
}
