import { describe, expect, it } from "vitest";
import { actionSummary, canResolve, toFormEntries } from "@/lib/assistant/actions-core";

const now = new Date("2026-12-08T15:00:00Z");
const pend = { userId: "u1", status: "PENDING", createdAt: new Date("2026-12-08T14:00:00Z") };

describe("propuestas del asistente", () => {
  it("la puede resolver quien la pidió", () => {
    expect(canResolve(pend, "u1", now)).toEqual({ ok: true });
  });
  it("otro usuario no puede confirmarla", () => {
    expect(canResolve(pend, "u2", now)).toEqual({ ok: false, error: "Esa propuesta no es tuya." });
  });
  it.each(["CONFIRMED", "CANCELLED", "FAILED"])("no se resuelve dos veces (%s)", (status) => {
    expect(canResolve({ ...pend, status }, "u1", now)).toEqual({ ok: false, error: "Esa propuesta ya fue resuelta." });
  });
  it("vence a las 24 horas", () => {
    expect(canResolve({ ...pend, createdAt: new Date("2026-12-07T14:59:00Z") }, "u1", now)).toEqual({ ok: false, error: "Esa propuesta venció. Pedila de nuevo." });
  });
  it("resume cada acción en palabras", () => {
    expect(actionSummary("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: "Llamar" }, { target: "Ana Pérez" })).toBe("Agendar seguimiento de Ana Pérez para el 10/12/2026 — Llamar");
    expect(actionSummary("agendar_seguimiento", { entidad: "pedido", id: "o1", fecha: "2026-12-10" }, { target: "el pedido RC-00012" })).toBe("Agendar seguimiento de el pedido RC-00012 para el 10/12/2026");
    expect(actionSummary("cambiar_estado_lead", { leadId: "l1", estado: "QUALIFIED" }, { target: "Ana Pérez" })).toBe("Pasar a Ana Pérez a “Calificado”");
    expect(actionSummary("asignar_lead", { leadId: "l1", vendedorId: null }, { target: "Ana Pérez", seller: null })).toBe("Dejar a Ana Pérez sin asignar");
    expect(actionSummary("asignar_lead", { leadId: "l1", vendedorId: "u9" }, { target: "Ana Pérez", seller: "Juan" })).toBe("Asignar a Ana Pérez a Juan");
    expect(actionSummary("agregar_nota", { leadId: "l1", texto: "Pidió precio" }, { target: "Ana Pérez" })).toBe("Agregar nota a Ana Pérez: “Pidió precio”");
    expect(actionSummary("marcar_comentario_atendido", { comentarioId: "c1" }, { target: "comentario de Luis" })).toBe("Marcar como atendido el comentario de Luis");
  });
  it("muestra entero el texto que se va a guardar, para que se confirme sabiendo qué es", () => {
    const largo = `${"x".repeat(500)} FIN`;
    expect(actionSummary("agregar_nota", { leadId: "l1", texto: largo }, { target: "Ana" })).toContain(largo);
    expect(actionSummary("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: largo.slice(0, 300) }, { target: "Ana" })).toContain(largo.slice(0, 300));
  });
  it("el borrado avisa que no se puede deshacer y usa el borrado del panel", () => {
    expect(actionSummary("borrar_lead", { leadId: "l1" }, { target: "Ana Pérez" })).toBe("Borrar el lead de Ana Pérez con todo su historial. No se puede deshacer.");
    expect(toFormEntries("borrar_lead", { leadId: "l1" })).toEqual({ ids: "l1", op: "delete", confirmDelete: "on" });
  });
  it("traduce a los campos del panel", () => {
    expect(toFormEntries("agendar_seguimiento", { entidad: "pedido", id: "o1", fecha: "2026-12-10" })).toEqual({ entity: "order", id: "o1", date: "2026-12-10", note: "" });
    expect(toFormEntries("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: "Llamar" })).toEqual({ entity: "lead", id: "l1", date: "2026-12-10", note: "Llamar" });
    expect(toFormEntries("cambiar_estado_lead", { leadId: "l1", estado: "WON" })).toEqual({ leadId: "l1", status: "WON" });
    expect(toFormEntries("agregar_nota", { leadId: "l1", texto: "Pidió precio" })).toEqual({ leadId: "l1", type: "NOTE", message: "Pidió precio" });
    expect(toFormEntries("marcar_comentario_atendido", { comentarioId: "c1" })).toEqual({ commentId: "c1", handled: "1" });
    expect(toFormEntries("asignar_lead", { leadId: "l1", vendedorId: null })).toEqual({ leadId: "l1", assignedToId: "" });
    expect(toFormEntries("asignar_lead", { leadId: "l1", vendedorId: "u9" })).toEqual({ leadId: "l1", assignedToId: "u9" });
  });
});
