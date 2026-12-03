import { site } from "@/config/site";

const formatter = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export const CONSULT_LABEL = "Consultar precio";

export function formatNumber(n: number): string {
  return formatter.format(n);
}

export function formatDecimal(n: number, digits = 1): string {
  return new Intl.NumberFormat("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(n);
}

export function formatUSD(usd: number | null): string {
  return usd === null ? CONSULT_LABEL : `USD ${formatter.format(usd)}`;
}

export function formatARS(ars: number): string {
  return `$ ${formatter.format(ars)}`;
}

export function usdToArs(usd: number, rate: number): number {
  return Math.round(usd * rate);
}

/** Precio sin IVA (como está en src/content/products) → precio final con IVA, redondeado al dólar. */
export function conIva(usd: number): number {
  return Math.round(usd * (1 + site.iva));
}
