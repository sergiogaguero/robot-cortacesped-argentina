import { describe, expect, it } from "vitest";
import { awaitingReply, chatHref, cleanQuery, commentSearchWhere, conversationSearchWhere } from "@/lib/panel/social-search";
import { settingsSchema } from "@/lib/settings-schema";

describe("buscador de mensajes y comentarios", () => {
  it("sin texto no filtra nada", () => {
    expect(conversationSearchWhere("  ")).toEqual({});
    expect(commentSearchWhere("")).toEqual({});
  });
  it("limpia espacios, la arroba inicial y los textos larguísimos", () => {
    expect(cleanQuery("  @martin  ")).toBe("martin");
    expect(cleanQuery("x".repeat(300)).length).toBe(80);
  });
  it("en mensajes busca por nombre, cuenta, último mensaje y texto de cualquier mensaje", () => {
    const c = { contains: "precio", mode: "insensitive" };
    expect(conversationSearchWhere("precio")).toEqual({
      OR: [{ participantName: c }, { participantUsername: c }, { lastMessagePreview: c }, { messages: { some: { text: c } } }],
    });
  });
  it("en comentarios busca por autor, texto del comentario y texto de la publicación", () => {
    const c = { contains: "garantía", mode: "insensitive" };
    expect(commentSearchWhere("garantía")).toEqual({ OR: [{ authorName: c }, { text: c }, { mediaCaption: c }] });
  });
});

describe("leads desde mensajes de redes", () => {
  it("por defecto no se crean solos: los crea la persona desde la conversación", () => {
    expect(settingsSchema.parse({}).integrations.social.createLeads).toBe(false);
  });
});

describe("conversaciones esperando respuesta", () => {
  const t = (s: string) => new Date(`2026-12-08T${s}:00Z`);
  it("espera respuesta si lo último que hay es un mensaje de la persona", () => {
    expect(awaitingReply({ lastInboundAt: t("10:00"), lastMessageAt: t("10:00") })).toBe(true);
  });
  it("no espera si después respondimos nosotros", () => {
    expect(awaitingReply({ lastInboundAt: t("10:00"), lastMessageAt: t("10:05") })).toBe(false);
  });
  it("no espera si la persona nunca escribió", () => {
    expect(awaitingReply({ lastInboundAt: null, lastMessageAt: t("10:05") })).toBe(false);
    // "Resuelto" sin contestar (el cliente cerró con un "gracias"): deja de esperar hasta que vuelva a escribir
    expect(awaitingReply({ lastInboundAt: t("10:00"), lastMessageAt: t("10:00"), resolvedAt: t("10:01") })).toBe(false);
    expect(awaitingReply({ lastInboundAt: t("10:02"), lastMessageAt: t("10:02"), resolvedAt: t("10:01") })).toBe(true);
  });
});

describe("enlace del lead a su chat", () => {
  it("arma el enlace a la conversación de redes", () => {
    expect(chatHref({ id: "c1" })).toBe("/panel/redes?c=c1");
  });
  it("un lead que no vino de redes no tiene chat", () => {
    expect(chatHref(null)).toBeNull();
    expect(chatHref(undefined)).toBeNull();
  });
});
