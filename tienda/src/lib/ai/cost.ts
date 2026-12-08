/**
 * Costo estimado de las llamadas a la IA y tope mensual. Sin dependencias: se prueba con vitest.
 * Precios en dólares por millón de tokens, tomados de platform.claude.com/docs/en/about-claude/pricing
 * el 8/12/2026. Si Anthropic los cambia, se actualizan acá.
 */

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };

type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

const PRICES: Record<string, Price> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
};

/** Un modelo que no está en la tabla se cobra como el más caro, para no estimar de menos. */
const FALLBACK: Price = PRICES["claude-sonnet-5-5"]!;

export function estimateCostUsd(model: string, u: Usage): number {
  const p = PRICES[model] ?? FALLBACK;
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000;
}

/** Tope en 0 = sin tope. */
export function capReached(spentUsd: number, capUsd: number): boolean {
  return capUsd > 0 && spentUsd >= capUsd;
}
