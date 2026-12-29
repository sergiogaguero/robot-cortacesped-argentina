import { describe, expect, it } from "vitest";
import { commentRow, conversationRow, leadRow, messageRow, orderRow } from "@/lib/assistant/shape-core";

describe("forma de los resultados", () => {
  const lead = {
    id: "l1",
    name: "Ana",
    email: null,
    phone: "2494000000",
    source: "INSTAGRAM",
    status: "NEW",
    productInterest: "V1000",
    message: "x".repeat(900),
    createdAt: new Date("2026-12-01T12:00:00Z"),
    contactedAt: null,
    nextFollowUpAt: null,
    nextFollowUpNote: null,
    assignedTo: { name: "Juan" },
  };
  it("devuelve solo campos elegidos, con enlace y etiquetas", () => {
    const r = leadRow(lead);
    expect(r).toMatchObject({ id: "l1", enlace: "/panel/leads/l1", nombre: "Ana", estado: "Nuevo", origen: "Instagram", asignado: "Juan", contactado: false });
    expect(Object.keys(r)).not.toContain("raw");
  });
  it("no copia campos que no eligió, aunque vengan en el objeto", () => {
    const r = leadRow({ ...lead, raw: { secreto: 1 }, externalId: "x" } as typeof lead);
    expect(JSON.stringify(r)).not.toContain("secreto");
    expect(Object.keys(r)).not.toContain("externalId");
  });
  it("recorta el mensaje del cliente", () => {
    expect(leadRow(lead).mensaje!.length).toBeLessThanOrEqual(301);
  });
  it("un lead sin asignar lo dice", () => {
    expect(leadRow({ ...lead, assignedTo: null }).asignado).toBe("Sin asignar");
  });
  it("una conversación sin responder lo indica", () => {
    const c = {
      id: "c1",
      platform: "INSTAGRAM",
      participantName: "Ana",
      participantUsername: "ana",
      lastInboundAt: new Date("2026-12-08T10:00:00Z"),
      lastMessageAt: new Date("2026-12-08T10:00:00Z"),
      adWindowUntil: null,
      lastMessagePreview: "Hola",
      lead: null,
    };
    expect(conversationRow(c)).toMatchObject({ id: "c1", enlace: "/panel/redes?c=c1", sinResponder: true, red: "Instagram" });
    expect(conversationRow({ ...c, lastMessageAt: new Date("2026-12-08T11:00:00Z") }).sinResponder).toBe(false);
  });
  it("un mensaje indica quién lo escribió", () => {
    expect(messageRow({ direction: "INBOUND", text: "Hola", createdAt: new Date(), sentByName: null })).toMatchObject({ de: "cliente", texto: "Hola" });
    expect(messageRow({ direction: "OUTBOUND", text: "Buenas", createdAt: new Date(), sentByName: "Juan" })).toMatchObject({ de: "Juan" });
    expect(messageRow({ direction: "OUTBOUND", text: "Buenas", createdAt: new Date(), sentByName: null })).toMatchObject({ de: "la tienda" });
  });
  it("un pedido trae código, estado legible y enlace", () => {
    const o = { id: "o1", number: 12, name: "Ana", email: "a@a.com", phone: null, status: "AWAITING_PAYMENT", total: 1500, currency: "USD", createdAt: new Date(), nextFollowUpAt: null, assignedTo: null };
    expect(orderRow(o)).toMatchObject({ id: "o1", enlace: "/panel/pedidos/o1", codigo: "RC-00012", asignado: "Sin asignar" });
    expect(orderRow(o).estado).not.toBe("AWAITING_PAYMENT");
  });
  it("un comentario indica si ya se respondió y si todavía se puede responder por privado", () => {
    const now = new Date("2026-12-15T20:00:00Z");
    const c = { id: "k1", platform: "INSTAGRAM", authorName: "Ana", text: "Precio?", createdAt: new Date("2026-12-15T10:00:00Z"), privateRepliedAt: null, repliedAt: null, isOwn: false };
    expect(commentRow(c, now)).toMatchObject({ respondidoEnPublico: false, respondidoPorPrivado: false, sePuedeResponderPorPrivado: true });
    expect(commentRow({ ...c, createdAt: new Date("2026-12-01T10:00:00Z") }, now).sePuedeResponderPorPrivado).toBe(false);
    expect(commentRow({ ...c, repliedAt: now }, now).respondidoEnPublico).toBe(true);
  });
  it("un comentario recorta el texto y enlaza a la pantalla de comentarios", () => {
    const r = commentRow({ id: "k1", platform: "FACEBOOK", authorName: "Luis", text: "y".repeat(800), createdAt: new Date(), privateRepliedAt: null });
    expect(r).toMatchObject({ id: "k1", enlace: "/panel/comentarios", red: "Facebook", autor: "Luis" });
    expect(r.texto.length).toBeLessThanOrEqual(301);
  });
});
