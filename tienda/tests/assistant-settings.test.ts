import { describe, expect, it } from "vitest";
import { settingsSchema } from "@/lib/settings-schema";

describe("configuración del asistente", () => {
  it("trae los valores por defecto", () => {
    expect(settingsSchema.parse({}).assistant).toEqual({
      enabled: true,
      allowActions: true,
      maxSteps: 6,
      historyTurns: 6,
      maxResults: 10,
      maxQuestionsPerHour: 30,
      maxQuestionChars: 1000,
      maxAnswerTokens: 3000,
    });
  });
  it("limita los pasos entre 1 y 12", () => {
    expect(() => settingsSchema.parse({ assistant: { maxSteps: 0 } })).toThrow();
    expect(() => settingsSchema.parse({ assistant: { maxSteps: 13 } })).toThrow();
  });
  it("el largo máximo de respuesta va de 500 a 8000", () => {
    expect(() => settingsSchema.parse({ assistant: { maxAnswerTokens: 100 } })).toThrow();
    expect(() => settingsSchema.parse({ assistant: { maxAnswerTokens: 9000 } })).toThrow();
  });
  it("no deja subir los resultados por búsqueda a más de 30", () => {
    expect(() => settingsSchema.parse({ assistant: { maxResults: 31 } })).toThrow();
  });
});
