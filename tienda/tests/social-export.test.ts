import { describe, expect, it } from "vitest";
import { conversationExportRows, CONVERSATION_EXPORT_HEADERS } from "@/lib/panel/social-export";

describe("exportar conversaciones de redes", () => {
  const conv = {
    id: "c1",
    platform: "INSTAGRAM",
    participantName: "Ana",
    participantUsername: "ana.ok",
    lead: { id: "l1", status: "NEW" },
    messages: [
      { direction: "INBOUND", text: "¿Precio?", createdAt: new Date("2026-12-08T15:00:00Z"), sentByName: null },
      { direction: "OUTBOUND", text: "Hola", createdAt: new Date("2026-12-08T15:01:00Z"), sentByName: "Juan" },
      { direction: "OUTBOUND", text: null, createdAt: new Date("2026-12-08T15:02:00Z"), sentByName: null },
    ],
  };
  it("una fila por mensaje, con quién lo escribió", () => {
    const rows = conversationExportRows([conv]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(["c1", "Instagram", "Ana", "ana.ok", "l1", "Nuevo", "2026-12-08T15:00:00.000Z", "cliente", "¿Precio?"]);
    expect(rows[1][7]).toBe("Juan");
    expect(rows[2].slice(7)).toEqual(["tienda", "(adjunto)"]);
  });
  it("una conversación sin lead deja esas columnas vacías", () => {
    expect(conversationExportRows([{ ...conv, lead: null }])[0].slice(4, 6)).toEqual(["", ""]);
  });
  it("los encabezados coinciden con las columnas", () => {
    expect(CONVERSATION_EXPORT_HEADERS).toHaveLength(conversationExportRows([conv])[0].length);
  });
});
