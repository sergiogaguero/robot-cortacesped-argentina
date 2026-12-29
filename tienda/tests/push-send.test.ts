import { afterEach, describe, expect, it, vi } from "vitest";
import crypto, { createECDH } from "node:crypto";
import https from "node:https";
import { EventEmitter } from "node:events";

// Se prueba con la librería web-push real: lo único simulado es la red y la base.
const { db, audit, env } = vi.hoisted(() => ({
  db: { pushDevice: { findMany: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() }, pushKey: { findUnique: vi.fn(), create: vi.fn() } },
  audit: vi.fn(),
  env: { vapidPublicKey: "", vapidPrivateKey: "", vapidSubject: "mailto:a@example.com" },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/audit", () => ({ audit }));
vi.mock("@/lib/env", () => ({ env }));

import { clavesPush, pushAlEquipo } from "@/lib/push";

const ec = createECDH("prime256v1");
const p256dh = ec.generateKeys().toString("base64url");
env.vapidPublicKey = p256dh;
env.vapidPrivateKey = ec.getPrivateKey().toString("base64url");
const equipo = [{ id: "d1", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh, auth: crypto.randomBytes(16).toString("base64url") }];
const aviso = { titulo: "Laura · Messenger", texto: "Hola", url: "/panel/redes?c=c1", tag: "conv-c1", silencioso: false };

function responder(statusCode: number) {
  return vi.spyOn(https, "request").mockImplementation(((_o: unknown, cb: (r: EventEmitter) => void) => {
    const req = Object.assign(new EventEmitter(), { write: () => true, destroy: () => {}, end: () => {
      const res = Object.assign(new EventEmitter(), { statusCode, headers: {} });
      cb(res);
      res.emit("end");
    } });
    return req;
  }) as never);
}

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("envío de avisos", () => {
  it("cifra, firma y manda el aviso", async () => {
    db.pushDevice.findMany.mockResolvedValue(equipo);
    const red = responder(201);
    expect(await pushAlEquipo(aviso)).toEqual({ enviados: 1, fallidos: 0 });
    expect(red).toHaveBeenCalledTimes(1);
    expect(audit).not.toHaveBeenCalled();
  });
  it("borra el dispositivo que ya no existe", async () => {
    db.pushDevice.findMany.mockResolvedValue(equipo);
    responder(410);
    expect(await pushAlEquipo(aviso)).toEqual({ enviados: 0, fallidos: 1 });
    expect(db.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["d1"] } } });
  });
  it("si falla, deja el motivo en Auditoría sin el texto del cliente", async () => {
    db.pushDevice.findMany.mockResolvedValue(equipo);
    responder(500);
    expect(await pushAlEquipo(aviso)).toEqual({ enviados: 0, fallidos: 1 });
    expect(JSON.stringify(audit.mock.calls)).toContain("500");
    expect(JSON.stringify(audit.mock.calls)).not.toContain("Hola");
  });
});

describe("claves de los avisos", () => {
  const propias = { publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey };
  const sinVariables = async (fn: () => Promise<void>) => {
    Object.assign(env, { vapidPublicKey: "", vapidPrivateKey: "" });
    try {
      await fn();
    } finally {
      Object.assign(env, { vapidPublicKey: propias.publicKey, vapidPrivateKey: propias.privateKey });
    }
  };
  it("si están en las variables de entorno, usa esas y no toca la base", async () => {
    expect(await clavesPush({ crear: true })).toEqual(propias);
    expect(db.pushKey.findUnique).not.toHaveBeenCalled();
  });
  it("sin variables, las genera una sola vez y las guarda", () =>
    sinVariables(async () => {
      db.pushKey.findUnique.mockResolvedValue(null);
      db.pushKey.create.mockImplementation(async ({ data }: { data: object }) => data);
      const k = await clavesPush({ crear: true });
      expect(Buffer.from(k!.publicKey, "base64url")).toHaveLength(65);
      expect(Buffer.from(k!.privateKey, "base64url")).toHaveLength(32);
    }));
  it("si otra persona las generó al mismo tiempo, usa las que quedaron guardadas", () =>
    sinVariables(async () => {
      db.pushKey.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(propias);
      db.pushKey.create.mockRejectedValue(Object.assign(new Error("ya existe"), { code: "P2002" }));
      expect(await clavesPush({ crear: true })).toEqual(propias);
    }));
  it("al recibir un mensaje no genera claves: si nadie activó avisos, no manda nada", () =>
    sinVariables(async () => {
      db.pushKey.findUnique.mockResolvedValue(null);
      expect(await pushAlEquipo(aviso)).toEqual({ enviados: 0, fallidos: 0 });
      expect(db.pushKey.create).not.toHaveBeenCalled();
    }));
});
