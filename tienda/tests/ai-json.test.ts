import { describe, expect, it } from "vitest";
import { extractJson } from "@/lib/ai/json";

describe("extraer el JSON de la respuesta de la IA", () => {
  it("JSON puro", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("JSON dentro de un bloque de código", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('```\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("JSON con prosa antes y después", () => {
    expect(extractJson('Claro: {"a":1} ¡listo!')).toEqual({ a: 1 });
  });

  it("respeta llaves dentro de textos", () => {
    expect(extractJson('Va: {"reply":"usá {nombre} y listo","ok":true} fin')).toEqual({ reply: "usá {nombre} y listo", ok: true });
  });

  it("sin JSON devuelve null", () => {
    expect(extractJson("no hay json")).toBeNull();
    expect(extractJson("")).toBeNull();
  });

  it("JSON cortado devuelve null", () => {
    expect(extractJson('{"a":')).toBeNull();
  });

  it("un arreglo o un valor suelto no cuentan: se espera un objeto", () => {
    expect(extractJson("[1,2]")).toBeNull();
    expect(extractJson("42")).toBeNull();
  });
});
