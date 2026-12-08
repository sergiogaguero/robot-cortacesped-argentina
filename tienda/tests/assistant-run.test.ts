import { describe, expect, it } from "vitest";
import { checkQuestion, mergeTurns } from "@/lib/assistant/format-core";

describe("pregunta del vendedor", () => {
  it("rechaza una pregunta vacía", () => {
    expect(checkQuestion("   ", 1000)).toEqual({ ok: false, error: "Escribí una pregunta." });
  });
  it("rechaza una pregunta más larga que el máximo", () => {
    expect(checkQuestion("a".repeat(1001), 1000)).toEqual({ ok: false, error: "La pregunta es muy larga (máximo 1000 caracteres)." });
  });
  it("acepta y recorta espacios", () => {
    expect(checkQuestion("  hola  ", 1000)).toEqual({ ok: true, question: "hola" });
  });
});

describe("turnos que se mandan a la IA", () => {
  it("junta dos mensajes seguidos del mismo lado", () => {
    expect(
      mergeTurns([
        { role: "user", text: "a" },
        { role: "user", text: "b" },
        { role: "assistant", text: "c" },
      ]),
    ).toEqual([
      { role: "user", content: "a\n\nb" },
      { role: "assistant", content: "c" },
    ]);
  });
  it("deja igual una conversación que ya alterna", () => {
    expect(mergeTurns([{ role: "user", text: "a" }, { role: "assistant", text: "b" }])).toEqual([
      { role: "user", content: "a" },
      { role: "assistant", content: "b" },
    ]);
  });
});
