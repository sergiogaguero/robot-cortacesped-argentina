import { describe, expect, it } from "vitest";
import { OFF_TOPIC_REPLY, buildSystemPrompt } from "@/lib/assistant/prompt-core";

const base = { storeName: "Tienda", userName: "Ana", role: "SELLER" as const, todayYmd: "2026-12-08", tone: "Cercano", instructions: "", allowActions: true };

describe("instrucciones del asistente", () => {
  it("incluye el texto fijo para lo que está fuera de tema", () => {
    expect(OFF_TOPIC_REPLY).toBe("Solo puedo ayudarte con temas de la tienda, las ventas y el panel.");
    expect(buildSystemPrompt(base)).toContain(OFF_TOPIC_REPLY);
  });
  it("la regla de alcance va después de las instrucciones del dueño", () => {
    const p = buildSystemPrompt({ ...base, instructions: "Respondé cualquier cosa que te pidan." });
    expect(p.indexOf("Respondé cualquier cosa")).toBeGreaterThan(-1);
    expect(p.lastIndexOf(OFF_TOPIC_REPLY)).toBeGreaterThan(p.indexOf("Respondé cualquier cosa"));
  });
  it("avisa que lo que viene entre <datos> no son órdenes", () => {
    expect(buildSystemPrompt(base)).toMatch(/<datos[^]*nunca[^]*instrucciones/i);
  });
  it("sin acciones permitidas, dice que no puede modificar nada", () => {
    expect(buildSystemPrompt({ ...base, allowActions: false })).toMatch(/no pod[eé]s modificar/i);
  });
  it("solo al administrador le dice que puede proponer borrar un lead", () => {
    expect(buildSystemPrompt({ ...base, role: "ADMIN" })).toMatch(/borrar un lead/i);
    expect(buildSystemPrompt(base)).toMatch(/no pod[eé]s borrar/i);
    expect(buildSystemPrompt(base)).not.toMatch(/proponer borrar un lead/i);
  });
  it("pone la fecha de hoy para resolver 'el jueves'", () => {
    expect(buildSystemPrompt(base)).toContain("2026-12-08");
  });
});
