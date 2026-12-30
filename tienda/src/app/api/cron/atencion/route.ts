import { insistirPendientes } from "@/lib/attention";
import { env } from "@/lib/env";
import { mantenerIa } from "@/lib/social";

/**
 * Cada 5 minutos (GitHub Actions, ver .github/workflows/tienda-atencion.yml): segundo aviso por las charlas "Para atender" que nadie tomó, y el recordatorio y los rescates de la IA.
 * GitHub manda `Authorization: Bearer $CRON_SECRET`; sin esa variable el endpoint queda cerrado.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // Por separado: si falla la parte de la IA, el segundo aviso sale igual.
  const avisos = await insistirPendientes();
  const ia = await mantenerIa().catch((e) => {
    console.error("filter_cron_error", e);
    return null;
  });
  return Response.json({ ...avisos, ia });
}
