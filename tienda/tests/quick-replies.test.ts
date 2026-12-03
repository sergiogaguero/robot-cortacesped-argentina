import { describe, expect, it } from "vitest";
import { renderQuickReply, type QuickReplyContext } from "@/lib/quick-replies";
import { canPrivateReply } from "@/lib/social-parse";

const ctx: QuickReplyContext = {
  store: "Robots Cortacésped Argentina",
  storeUrl: "https://tienda.test",
  web: "https://www.test",
  whatsapp: "https://wa.me/5492494028837",
  products: [
    { slug: "v600", name: "TerraMow V600", price: "US$ 1.750", url: "https://tienda.test/productos/v600" },
    { slug: "v1000", name: "TerraMow V1000", price: null, url: "https://tienda.test/productos/v1000" },
  ],
};

describe("respuestas rápidas", () => {
  it("reemplaza nombre, precios y links", () => {
    expect(renderQuickReply("¡Hola {nombre}! El V600 está {precio:v600}: {link:v600}", ctx, { name: "Ana Pérez" })).toBe(
      "¡Hola Ana! El V600 está US$ 1.750: https://tienda.test/productos/v600",
    );
  });
  it("sin nombre no deja un espacio suelto, y sin precio dice consultar", () => {
    expect(renderQuickReply("¡Hola {nombre}! V1000: {precio:v1000}", ctx, {})).toBe("¡Hola! V1000: consultar");
  });
  it("lista de productos, usuario de Instagram y variables desconocidas", () => {
    expect(renderQuickReply("{productos}", ctx)).toBe("• TerraMow V600: US$ 1.750\n• TerraMow V1000: consultar");
    expect(renderQuickReply("Hola {nombre}", ctx, { name: "@juan.perez" })).toBe("Hola juan.perez");
    expect(renderQuickReply("{precio:x9} {cualquiera}", ctx)).toBe("{precio:x9} {cualquiera}");
  });
  it("respuesta privada: una sola, dentro de 7 días, no a comentarios propios", () => {
    const now = Date.now();
    expect(canPrivateReply({ createdAt: new Date(now - 86400000), isOwn: false, privateRepliedAt: null }, now)).toBe(true);
    expect(canPrivateReply({ createdAt: new Date(now - 8 * 86400000), isOwn: false, privateRepliedAt: null }, now)).toBe(false);
    expect(canPrivateReply({ createdAt: new Date(now), isOwn: true, privateRepliedAt: null }, now)).toBe(false);
    expect(canPrivateReply({ createdAt: new Date(now), isOwn: false, privateRepliedAt: new Date() }, now)).toBe(false);
  });
});
