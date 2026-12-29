import { describe, expect, it } from "vitest";
import { accionPendiente, avisoPendientes, contestoUnaPersona, ordenar, resultadoTomar, type EnEspera } from "@/lib/attention-core";

const ahora = new Date("2026-12-30T15:00:00Z");
const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
const e = (id: string, prioridad: EnEspera["prioridad"], min: number): EnEspera => ({ id, prioridad, desde: hace(min), tomadoPor: null });

describe("lista Para atender", () => {
  it("primero la prioridad alta y, dentro de cada una, la que más esperó", () => {
    const xs = [e("media1h", "MEDIUM", 60), e("alta5min", "HIGH", 5), e("alta20min", "HIGH", 20)];
    expect(ordenar(xs).map((x) => x.id)).toEqual(["alta20min", "alta5min", "media1h"]);
    expect(xs[0]!.id).toBe("media1h"); // no cambia la lista original
  });

  it("la toma una sola persona", () => {
    expect(resultadoTomar(1, null, "u1")).toEqual({ ok: true, mensaje: "Lo tomaste vos" });
    expect(resultadoTomar(0, { id: "u2", nombre: "Sergio" }, "u1")).toEqual({ ok: false, mensaje: "Ya lo tomó Sergio" });
    expect(resultadoTomar(0, { id: "u1", nombre: "Juan" }, "u1")).toEqual({ ok: true, mensaje: "Lo tomaste vos" }); // tocó dos veces
    expect(resultadoTomar(0, null, "u1")).toEqual({ ok: false, mensaje: "Ya está resuelto" });
  });
});

describe("segundo aviso", () => {
  const c = { desde: hace(15), tomadoPor: null, avisosExtra: 0 };
  it("insiste a los 15 minutos, una sola vez", () => {
    expect(accionPendiente({ ...c, desde: hace(14) }, ahora, 15)).toBeNull();
    expect(accionPendiente(c, ahora, 15)).toBe("insistir");
    expect(accionPendiente({ ...c, desde: hace(60), avisosExtra: 1 }, ahora, 15)).toBeNull();
  });
  it("no insiste si alguien la tomó o si está apagado (0 minutos)", () => {
    expect(accionPendiente({ ...c, tomadoPor: "u1" }, ahora, 15)).toBeNull();
    expect(accionPendiente(c, ahora, 0)).toBeNull();
  });
  it("con una sola charla, el aviso la abre y se puede tomar", () => {
    const a = avisoPendientes([{ id: "c1", nombre: "Laura", motivo: "Mensaje nuevo" }]);
    expect(a).toMatchObject({ titulo: "Sin atender: Laura", texto: "Mensaje nuevo", url: "/panel/redes?atender=1&c=c1", tag: "conv-c1", tomarId: "c1" });
  });
  it("con varias manda un solo aviso con la cantidad", () => {
    const a = avisoPendientes(["Laura", "Ana", "Juan", "Eva"].map((nombre, i) => ({ id: `c${i}`, nombre, motivo: null })));
    expect(a).toMatchObject({ titulo: "4 charlas para atender", texto: "Laura, Ana, Juan y 1 más", url: "/panel/redes?atender=1", tag: "atender" });
    expect(a.tomarId).toBeUndefined();
  });
});

describe("respuesta automática de Meta", () => {
  const entrante = new Date("2026-12-30T15:00:00Z");
  const alos = (s: number) => new Date(entrante.getTime() + s * 1000);
  it("un mensaje nuestro a los pocos segundos es el saludo automático: la charla sigue pendiente", () => {
    expect(contestoUnaPersona(entrante, alos(2))).toBe(false);
    expect(contestoUnaPersona(entrante, alos(-3))).toBe(false); // llegó desordenado
  });
  it("más tarde, contestó una persona desde Business Suite", () => expect(contestoUnaPersona(entrante, alos(45))).toBe(true));
  it("sin mensajes recibidos no hay nada que dar por contestado", () => expect(contestoUnaPersona(null, alos(45))).toBe(false));
});
