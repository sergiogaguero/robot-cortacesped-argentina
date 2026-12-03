import "server-only";
import { db } from "./db";
import { effectiveRate } from "./pricing";
import type { Settings } from "./settings-schema";

const TTL_MS = 60 * 60 * 1000;
const SOURCES: Record<"oficial" | "blue", { dolarapi: string; bluelytics: "oficial" | "blue" }> = {
  oficial: { dolarapi: "https://dolarapi.com/v1/dolares/oficial", bluelytics: "oficial" },
  blue: { dolarapi: "https://dolarapi.com/v1/dolares/blue", bluelytics: "blue" },
};

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

/** Valor de venta del dólar desde dolarapi.com, con bluelytics de respaldo. */
async function fetchRate(kind: "oficial" | "blue"): Promise<{ rate: number; source: string }> {
  try {
    const d = (await fetchJson(SOURCES[kind].dolarapi)) as { venta?: number };
    if (typeof d.venta === "number" && d.venta > 0) return { rate: d.venta, source: `dolarapi:${kind}` };
  } catch {}
  const b = (await fetchJson("https://api.bluelytics.com.ar/v2/latest")) as Record<string, { value_sell?: number }>;
  const v = b[SOURCES[kind].bluelytics]?.value_sell;
  if (typeof v === "number" && v > 0) return { rate: v, source: `bluelytics:${kind}` };
  throw new Error("sin cotización");
}

export type RateInfo = { rate: number; source: string; fetchedAt: Date; stale: boolean };

/** Cotización vigente según la configuración (cacheada 1 h en la base). Nunca falla: cae a la manual. */
export async function getExchangeRate(settings: Settings): Promise<RateInfo> {
  const { rateSource, manualRate, markupPct } = settings.currency;
  if (rateSource === "manual") {
    return { rate: effectiveRate(manualRate, markupPct), source: "manual", fetchedAt: new Date(), stale: false };
  }
  const id = rateSource;
  try {
    const cached = await db.exchangeRate.findUnique({ where: { id } });
    if (cached && Date.now() - cached.fetchedAt.getTime() < TTL_MS) {
      return { rate: effectiveRate(Number(cached.rate), markupPct), source: cached.source, fetchedAt: cached.fetchedAt, stale: false };
    }
    try {
      const fresh = await fetchRate(rateSource);
      const fetchedAt = new Date();
      await db.exchangeRate.upsert({
        where: { id },
        create: { id, rate: fresh.rate, source: fresh.source, fetchedAt },
        update: { rate: fresh.rate, source: fresh.source, fetchedAt },
      });
      return { rate: effectiveRate(fresh.rate, markupPct), source: fresh.source, fetchedAt, stale: false };
    } catch {
      if (cached) return { rate: effectiveRate(Number(cached.rate), markupPct), source: cached.source, fetchedAt: cached.fetchedAt, stale: true };
    }
  } catch {}
  return { rate: effectiveRate(manualRate, markupPct), source: "manual (respaldo)", fetchedAt: new Date(), stale: true };
}
