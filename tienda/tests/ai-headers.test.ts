import { describe, expect, it } from "vitest";
import { anthropicHeaders } from "@/lib/ai/headers";

describe("encabezados de la API de Anthropic", () => {
  it("manda la clave, la versión y el tipo de contenido", () => {
    expect(anthropicHeaders({ key: "sk-test", version: "2023-06-01", workspaceId: "" })).toEqual({
      "content-type": "application/json",
      "x-api-key": "sk-test",
      "anthropic-version": "2023-06-01",
    });
  });

  it("con una clave de toda la organización suma el espacio de trabajo", () => {
    const h = anthropicHeaders({ key: "sk-test", version: "2023-06-01", workspaceId: " wrkspc_123 " });
    expect(h["anthropic-workspace-id"]).toBe("wrkspc_123");
  });

  it("sin espacio de trabajo no manda ese encabezado", () => {
    expect("anthropic-workspace-id" in anthropicHeaders({ key: "k", version: "v", workspaceId: "   " })).toBe(false);
  });
});
