import { describe, expect, it } from "vitest";
import { buildKnowledge, type KnowledgeInput } from "@/lib/ai/knowledge-core";

const base: KnowledgeInput = {
  store: { name: "Tienda Demo", contact: ["WhatsApp: 5491100000000", "Email: ventas@demo.com"] },
  currency: "USD",
  products: [
    { name: "TerraMow V1000", brand: "TerraMow", price: 2100, inStock: true, tagline: "Para jardines grandes", coverageM2: 1200, warrantyMonths: 24, url: "https://demo.com/productos/v1000", variants: [] },
    { name: "TerraMow V600", brand: "TerraMow", price: 1500, inStock: false, tagline: null, coverageM2: 600, warrantyMonths: null, url: "https://demo.com/productos/v600", variants: [{ name: "Con garaje", price: 1650 }] },
    { name: "Robot Sin Precio", brand: "Otra", price: null, inStock: true, tagline: null, coverageM2: null, warrantyMonths: null, url: "https://demo.com/productos/x", variants: [] },
  ],
  shipping: ["Todo el país: USD 50, gratis desde USD 1000, 3 a 5 días"],
  payments: ["Transferencia bancaria", "Efectivo"],
  quickReplies: [{ title: "Garantía", body: "Hola {nombre}, la garantía es de 2 años." }],
  instructions: "Nunca prometas entrega en el día.",
  tone: "Cercano, de vos.",
};

describe("conocimiento de la tienda para la IA", () => {
  it("incluye nombre y precio de cada producto con la moneda", () => {
    const k = buildKnowledge(base, 24000);
    expect(k).toContain("TerraMow V1000");
    expect(k).toContain("USD 2.100");
    expect(k).toContain("Con garaje: USD 1.650");
    expect(k).toContain("1200 m²");
  });

  it("marca los productos sin stock", () => {
    const k = buildKnowledge(base, 24000);
    const line = k.split("\n").find((l) => l.includes("TerraMow V600"))!;
    expect(line).toContain("sin stock");
    expect(k.split("\n").find((l) => l.includes("TerraMow V1000"))!).not.toContain("sin stock");
  });

  it("sin precio dice 'precio a consultar' y nunca inventa un número", () => {
    const line = buildKnowledge(base, 24000).split("\n").find((l) => l.includes("Robot Sin Precio"))!;
    expect(line).toContain("precio a consultar");
    expect(line).not.toMatch(/USD\s*\d/);
  });

  it("incluye tienda, contacto, envíos, medios de pago, respuestas rápidas e instrucciones del dueño", () => {
    const k = buildKnowledge(base, 24000);
    expect(k).toContain("Tienda Demo");
    expect(k).toContain("WhatsApp: 5491100000000");
    expect(k).toContain("gratis desde USD 1000");
    expect(k).toContain("Transferencia bancaria");
    expect(k).toContain("la garantía es de 2 años");
    expect(k).toContain("## Instrucciones del dueño");
    expect(k).toContain("Nunca prometas entrega en el día.");
  });

  it("si no entra, recorta primero las respuestas rápidas y conserva las instrucciones", () => {
    const many = { ...base, quickReplies: Array.from({ length: 80 }, (_, i) => ({ title: `Respuesta ${i}`, body: "x".repeat(200) })) };
    const k = buildKnowledge(many, 1500);
    expect(k.length).toBeLessThanOrEqual(1500);
    expect(k).toContain("Nunca prometas entrega en el día.");
    expect(k).toContain("TerraMow V1000");
    expect(k).not.toContain("Respuesta 79");
  });

  it("con muy poco lugar igual respeta el límite y conserva las instrucciones", () => {
    const k = buildKnowledge(base, 300);
    expect(k.length).toBeLessThanOrEqual(300);
    expect(k).toContain("Nunca prometas entrega en el día.");
  });

  it("sin instrucciones no agrega la sección", () => {
    expect(buildKnowledge({ ...base, instructions: "" }, 24000)).not.toContain("## Instrucciones del dueño");
  });
});
