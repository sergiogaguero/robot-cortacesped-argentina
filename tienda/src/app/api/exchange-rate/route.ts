import { getSettings } from "@/lib/settings";
import { getExchangeRate } from "@/lib/exchange";

export const dynamic = "force-dynamic";

export async function GET() {
  const info = await getExchangeRate(await getSettings());
  return Response.json(info, { headers: { "Cache-Control": "public, max-age=300" } });
}
