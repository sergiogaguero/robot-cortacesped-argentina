import { describe, expect, it } from "vitest";
import { settingsSchema } from "@/lib/settings-schema";

describe("configuración de IA", () => {
  it("trae los valores por defecto", () => {
    expect(settingsSchema.parse({}).ai).toEqual({
      enabled: false,
      model: "claude-haiku-5-5",
      tone: "Cercano y claro, de vos, sin tecnicismos. Respuestas cortas.",
      instructions: "",
      monthlyCapUsd: 15,
      triage: true,
      drafts: true,
      extractContact: true,
      dailyBrief: true,
      triageMinIntervalSec: 60,
      maxMessages: 30,
      maxKnowledgeChars: 24000,
      draftMaxChars: 600,
      briefMaxItems: 20,
    });
  });

  it("rechaza un modelo que no está en la lista", () => {
    expect(() => settingsSchema.parse({ ai: { model: "otro" } })).toThrow();
  });

  it("rechaza un tope negativo", () => {
    expect(() => settingsSchema.parse({ ai: { monthlyCapUsd: -1 } })).toThrow();
  });

  it("acepta el modelo Sonnet y un tope en 0 (sin tope)", () => {
    const ai = settingsSchema.parse({ ai: { model: "claude-sonnet-5-5", monthlyCapUsd: 0 } }).ai;
    expect(ai.model).toBe("claude-sonnet-5-5");
    expect(ai.monthlyCapUsd).toBe(0);
  });
});
