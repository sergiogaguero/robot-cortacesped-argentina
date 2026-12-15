import { describe, expect, it } from "vitest";
import { HELP, searchHelp } from "@/lib/assistant/help";

describe("ayuda de la app", () => {
  it("encuentra cómo agendar un seguimiento", () => {
    expect(searchHelp("como agendo un seguimiento")[0]?.text).toMatch(/próximo contacto/i);
  });
  it("ignora mayúsculas y acentos", () => {
    expect(searchHelp("EXPORTAR CLIENTES").length).toBeGreaterThan(0);
  });
  it("sin coincidencias devuelve vacío", () => {
    expect(searchHelp("zzzz qqqq")).toEqual([]);
  });
  it("respeta el máximo de resultados", () => {
    expect(searchHelp("lead pedido mensaje comentario cliente", 2).length).toBeLessThanOrEqual(2);
  });
  it("explica qué puede hacer el asistente", () => {
    const [hit] = searchHelp("que puede hacer el asistente");
    expect(hit?.text).toMatch(/confirm/i);
    expect(hit?.text).toMatch(/aparece entero en la tarjeta antes de confirmar/i);
  });
  it("no describe pantallas de administración", () => {
    for (const h of HELP) expect(h.text).not.toMatch(/\/admin|Configuración →|token|clave/i);
  });
});
