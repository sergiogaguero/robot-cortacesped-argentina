import { describe, expect, it } from "vitest";
import { canReply, messagePreview, parseSocialWebhook, toDate } from "@/lib/social-parse";

const IG = "17841400000000000";
const PAGE = "1308202005717410";

describe("webhooks de redes", () => {
  it("mensaje entrante de Instagram", () => {
    const r = parseSocialWebhook({
      object: "instagram",
      entry: [{ id: IG, time: 1796332139, messaging: [{ sender: { id: "999" }, recipient: { id: IG }, timestamp: 1796332139123, message: { mid: "m1", text: "Hola, precio del V1000?" } }] }],
    });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ platform: "INSTAGRAM", accountId: IG, participantId: "999", direction: "INBOUND", mid: "m1", text: "Hola, precio del V1000?" });
    expect(r.messages[0]!.timestamp.getTime()).toBe(1796332139123);
  });

  it("eco (respuesta nuestra) se toma como saliente hacia la otra persona", () => {
    const r = parseSocialWebhook({
      object: "page",
      entry: [{ id: PAGE, messaging: [{ sender: { id: PAGE }, recipient: { id: "555" }, timestamp: 1, message: { mid: "m2", text: "¡Hola!", is_echo: true } }] }],
    });
    expect(r.messages[0]).toMatchObject({ platform: "FACEBOOK", participantId: "555", direction: "OUTBOUND" });
  });

  it("ignora lecturas y reacciones, y lee adjuntos", () => {
    const r = parseSocialWebhook({
      object: "instagram",
      entry: [
        {
          id: IG,
          messaging: [
            { sender: { id: "1" }, recipient: { id: IG }, timestamp: 1, read: { mid: "x" } },
            { sender: { id: "1" }, recipient: { id: IG }, timestamp: 1, message: { mid: "m3", attachments: [{ type: "image", payload: { url: "https://x/y.jpg" } }] } },
          ],
        },
      ],
    });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]!.attachments).toEqual([{ type: "image", url: "https://x/y.jpg" }]);
    expect(messagePreview(r.messages[0]!.text, r.messages[0]!.attachments)).toBe("📷 Foto");
  });

  it("comentario de Instagram", () => {
    const r = parseSocialWebhook({
      object: "instagram",
      entry: [{ id: IG, time: 1796332139, changes: [{ field: "comments", value: { id: "c1", text: "Info!", from: { id: "77", username: "juan" }, media: { id: "med1" } } }] }],
    });
    expect(r.comments[0]).toMatchObject({ platform: "INSTAGRAM", commentId: "c1", mediaId: "med1", authorName: "juan", parentId: null, verb: "add" });
  });

  it("comentario de Facebook (feed) y lead en el mismo webhook", () => {
    const r = parseSocialWebhook({
      object: "page",
      entry: [
        {
          id: PAGE,
          changes: [
            { field: "feed", value: { item: "comment", verb: "add", comment_id: "p_c2", post_id: "p", parent_id: "p", message: "Cuánto sale?", from: { id: "8", name: "Ana" }, created_time: 1796332000 } },
            { field: "feed", value: { item: "reaction", verb: "add" } },
            { field: "leadgen", value: { leadgen_id: "L1" } },
          ],
        },
      ],
    });
    expect(r.comments).toHaveLength(1);
    expect(r.comments[0]).toMatchObject({ platform: "FACEBOOK", commentId: "p_c2", mediaId: "p", parentId: null, authorName: "Ana" });
    expect(r.leadgenIds).toEqual(["L1"]);
  });

  it("ventana de 24 h y fechas en segundos o milisegundos", () => {
    const now = Date.now();
    expect(canReply(new Date(now - 3600_000), now)).toBe(true);
    expect(canReply(new Date(now - 25 * 3600_000), now)).toBe(false);
    expect(canReply(null, now)).toBe(false);
    expect(toDate(1796332139).getTime()).toBe(1796332139000);
    expect(toDate(1796332139000).getTime()).toBe(1796332139000);
  });

  it("descarta objetos desconocidos", () => {
    expect(parseSocialWebhook({ object: "whatsapp_business_account", entry: [] })).toEqual({ messages: [], comments: [], leadgenIds: [] });
    expect(parseSocialWebhook(null).messages).toEqual([]);
  });
});
