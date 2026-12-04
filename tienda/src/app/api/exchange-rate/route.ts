import { getSettings } from "@/lib/settings";
import { getExchangeRate } from "@/lib/exchange";

export const dynamic = "force-dynamic";

// El sitio principal (robotscortacesped.com.ar) usa esta misma cotización para mostrar los precios en pesos.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET() {
  const info = await getExchangeRate(await getSettings());
  return Response.json(info, { headers: { ...CORS, "Cache-Control": "public, max-age=300" } });
}
