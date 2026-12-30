import { describe, expect, it } from "vitest";
import { textoDePrueba } from "@/lib/filter/preview";

const base = { ok: true as const, prioridad: null, textos: [], mensajes: [], m2: null, zona: null, modelo: null, precio: null };

describe("textoDePrueba", () => {
  it("muestra qué hace, qué leyó y todos los mensajes", () => {
    const t = textoDePrueba({ ...base, estado: "SIGUE", motivo: "Le pasa el precio", m2: 1500, zona: "Tandil", modelo: "Hookii Neomow L Pro", precio: 2450, mensajes: ["Uno", "Dos"] });
    expect(t).toBe("Sigue la charla: Le pasa el precio\nLeyó: 1.500 m² · Tandil · Hookii Neomow L Pro · US$ 2.450\n\nContestaría:\nUno\n\nDos");
  });
  it("sin datos ni texto no deja renglones vacíos", () => {
    expect(textoDePrueba({ ...base, estado: "PASA", motivo: "Quiere comprar" })).toBe("Se la pasa a una persona: Quiere comprar\n\nNo propone ningún texto.");
  });
});
