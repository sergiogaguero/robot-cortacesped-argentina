import { describe, expect, it } from "vitest";
import { capReached, estimateCostUsd } from "@/lib/ai/cost";

const M = 1_000_000;
const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

describe("costo estimado de la IA", () => {
  it("Haiku 5.5: US$ 0,10 por millón de entrada y US$ 0,50 de salida", () => {
    expect(estimateCostUsd("claude-haiku-5-5", { ...none, input: M, output: M })).toBeCloseTo(0.6, 6);
  });

  it("la lectura de caché de Haiku cuesta US$ 0,01 por millón y la escritura US$ 0,125", () => {
    expect(estimateCostUsd("claude-haiku-5-5", { ...none, cacheRead: M })).toBeCloseTo(0.01, 6);
    expect(estimateCostUsd("claude-haiku-5-5", { ...none, cacheWrite: M })).toBeCloseTo(0.125, 6);
  });

  it("Sonnet 5.5: US$ 2 de entrada, US$ 10 de salida y US$ 0,10 la lectura de caché", () => {
    expect(estimateCostUsd("claude-sonnet-5-5", { ...none, input: M, output: M })).toBeCloseTo(12, 6);
    expect(estimateCostUsd("claude-sonnet-5-5", { ...none, cacheRead: M })).toBeCloseTo(0.1, 6);
  });

  it("un modelo desconocido se cobra como Sonnet, para no estimar de menos", () => {
    expect(estimateCostUsd("modelo-nuevo", { ...none, input: M })).toBeCloseTo(2, 6);
  });

  it("sin tokens no hay costo", () => {
    expect(estimateCostUsd("claude-haiku-5-5", none)).toBe(0);
  });
});

describe("tope mensual", () => {
  it("se alcanza al igualar o superar el tope", () => {
    expect(capReached(15, 15)).toBe(true);
    expect(capReached(15.01, 15)).toBe(true);
    expect(capReached(14.99, 15)).toBe(false);
  });

  it("tope 0 significa sin tope", () => {
    expect(capReached(999, 0)).toBe(false);
  });
});
