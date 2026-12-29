import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

/** Carga public/panel-sw.js con un navegador simulado. */
function montar(responder: () => Promise<{ status: number; json: () => Promise<unknown> }>) {
  const eventos: Record<string, (e: unknown) => void> = {};
  const showNotification = vi.fn(async (_titulo: string, _opciones: Record<string, unknown>) => {});
  const openWindow = vi.fn(async (_url: string) => {});
  const fetch = vi.fn(responder);
  const self = {
    addEventListener: (n: string, f: (e: unknown) => void) => void (eventos[n] = f),
    location: { origin: "https://crm.test" },
    registration: { showNotification },
    clients: { matchAll: async () => [], openWindow },
  };
  runInNewContext(readFileSync("public/panel-sw.js", "utf8"), { self, fetch, URL });
  const disparar = async (n: string, e: object) => {
    const esperas: Promise<unknown>[] = [];
    eventos[n]!({ ...e, waitUntil: (p: Promise<unknown>) => esperas.push(p) });
    await Promise.all(esperas);
  };
  const tocar = (action: string) =>
    disparar("notificationclick", { action, notification: { title: "Laura", tag: "conv-c1", data: { url: "/panel/redes?c=c1", tomarId: "c1" }, close() {} } });
  return { showNotification, openWindow, fetch, tocar, disparar };
}
const responde = (status: number, mensaje: string) => async () => ({ status, json: async () => ({ mensaje }) });

describe("botón “Lo tomo yo” del aviso", () => {
  it("aparece solo si la charla se puede tomar", async () => {
    const sw = montar(responde(200, ""));
    await sw.disparar("push", { data: { json: () => ({ titulo: "Laura", tomarId: "c1" }) } });
    await sw.disparar("push", { data: { json: () => ({ titulo: "Ana" }) } });
    expect(sw.showNotification.mock.calls.map((c) => (c[1].actions as unknown[]).length)).toEqual([1, 0]);
  });
  it.each([[200, "Lo tomaste vos"], [409, "Ya lo tomó Sergio"]])("con %i muestra el resultado y no abre nada", async (status, mensaje) => {
    const sw = montar(responde(status, mensaje));
    await sw.tocar("tomar");
    expect(sw.showNotification).toHaveBeenCalledWith("Laura", expect.objectContaining({ body: mensaje, tag: "conv-c1", silent: true }));
    expect(sw.openWindow).not.toHaveBeenCalled();
  });
  it("con la sesión vencida abre la charla, que pide ingresar", async () => {
    const sw = montar(responde(401, ""));
    await sw.tocar("tomar");
    expect(sw.openWindow).toHaveBeenCalledWith("https://crm.test/panel/redes?c=c1");
  });
  it("sin conexión lo dice en el aviso", async () => {
    const sw = montar(async () => Promise.reject(new Error("offline")));
    await sw.tocar("tomar");
    expect(sw.showNotification.mock.calls[0]![1].body).toBe("No se pudo tomar. Tocá para abrir la charla");
  });
  it("tocar el aviso, sin el botón, abre la charla y no la toma", async () => {
    const sw = montar(responde(200, ""));
    await sw.tocar("");
    expect(sw.fetch).not.toHaveBeenCalled();
    expect(sw.openWindow).toHaveBeenCalled();
  });
});
