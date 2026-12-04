import { crmUrl, site } from "@/config/site";
import { fetchJsonWithTimeout, getUsdArsRate, parseTiendaRate, type RateSource } from "@/lib/exchange-rate";

// Cotización guardada en el navegador por site.exchangeRate.ttlMinutes. Primero se usa la del CRM
// (la misma con la que la tienda pasa los precios a pesos); si no responde, el dólar blue.
// La clave cambió de "blue" a "tienda" para no reusar cotizaciones viejas que hayan quedado guardadas.
const STORAGE_KEY = "usd-ars-rate-tienda";
export type CachedRate = { rate: number; source: RateSource; at: number };

let pending: Promise<CachedRate> | null = null;

export function loadRate(): Promise<CachedRate> {
  pending ??= (async () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as CachedRate;
        if (Date.now() - cached.at < site.exchangeRate.ttlMinutes * 60_000) return cached;
      }
    } catch {
      /* localStorage no disponible */
    }
    const tienda = parseTiendaRate(await fetchJsonWithTimeout(`${crmUrl}/api/exchange-rate`, site.exchangeRate.timeoutMs));
    const fresh: { rate: number; source: RateSource } =
      tienda !== null
        ? { rate: tienda, source: "tienda" }
        : await getUsdArsRate({ timeoutMs: site.exchangeRate.timeoutMs, fallback: site.exchangeRate.fallback });
    const cached: CachedRate = { ...fresh, at: Date.now() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
    } catch {
      /* sin persistencia */
    }
    return cached;
  })();
  return pending;
}
