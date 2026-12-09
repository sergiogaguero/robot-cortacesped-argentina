import { describe, expect, it } from "vitest";
import { LEAD_STATUS_LABEL, ORDER_STATUSES } from "@/lib/format";

const LEAD_STATUSES = Object.keys(LEAD_STATUS_LABEL);
import { leadRowClass, orderRowClass } from "@/lib/panel/row-tone";

describe("color de fila según el estado", () => {
  it("cada estado de lead tiñe la fila con su color", () => {
    expect(leadRowClass("NEW")).toContain("bg-info-soft");
    expect(leadRowClass("QUALIFIED")).toContain("bg-warning-soft");
    expect(leadRowClass("WON")).toContain("bg-success-soft");
    expect(leadRowClass("LOST")).toContain("bg-danger-soft");
  });
  it("los cinco estados de lead se distinguen entre sí", () => {
    expect(new Set(LEAD_STATUSES.map((s) => leadRowClass(s))).size).toBe(LEAD_STATUSES.length);
  });
  it("los pedidos usan el mismo color que su etiqueta de estado", () => {
    expect(orderRowClass("AWAITING_PAYMENT")).toContain("bg-warning-soft");
    expect(orderRowClass("CANCELLED")).toContain("bg-danger-soft");
    for (const s of ORDER_STATUSES) expect(orderRowClass(s)).not.toBe("");
  });
  it("un estado desconocido no tiñe la fila", () => {
    expect(leadRowClass("OTRO")).toBe("");
    expect(orderRowClass("OTRO")).toBe("");
  });
});
