import { beforeAll, describe, expect, it } from "vitest";
import { huellaSesion, sesionVigente } from "@/lib/session-fingerprint";
import { debeRenovar, shouldRenewSession, signSession, verifySession } from "@/lib/session-token";

const DIA = 86400;

describe("renovación de la sesión del panel", () => {
  beforeAll(() => void (process.env.AUTH_SECRET = "x".repeat(32)));
  it("no renueva antes de un día", () => expect(shouldRenewSession(0, 0.5 * DIA)).toBe(false));
  it("renueva a partir de un día", () => expect(shouldRenewSession(0, 1 * DIA)).toBe(true));
  it("la sesión verificada informa cuándo se firmó y su huella", async () => {
    const antes = Math.floor(Date.now() / 1000);
    const s = await verifySession(await signSession({ sub: "u1", role: "SELLER", name: "Ana", email: "a@b.c", huella: "h1" }));
    expect(s).toMatchObject({ sub: "u1", role: "SELLER", name: "Ana", email: "a@b.c", huella: "h1" });
    expect(s!.issuedAt).toBeGreaterThanOrEqual(antes);
  });

  const s = { sub: "u1", role: "SELLER" as const, name: "Ana", email: "a@b.c", huella: "h1", issuedAt: 0 };
  const pagina = { method: "GET", dest: "document" };
  it("solo renueva al abrir una página, para el equipo", () => {
    expect(debeRenovar(s, pagina, DIA)).toBe(true);
    expect(debeRenovar({ ...s, role: "CUSTOMER" }, pagina, DIA)).toBe(false);
    expect(debeRenovar(s, { method: "GET", dest: "empty" }, DIA)).toBe(false); // precarga
    expect(debeRenovar(s, { method: "POST", dest: "document" }, DIA)).toBe(false);
  });
  it("una sesión anterior a este cambio no se renueva: vence a los 14 días como hasta ahora", () => {
    expect(debeRenovar({ ...s, huella: undefined }, pagina, DIA)).toBe(false);
  });
});

describe("la sesión se corta al cambiar la contraseña o el rol", () => {
  const u = { role: "SELLER", passwordHash: "hash-1" };
  const huella = huellaSesion(u);
  it("sigue vigente si no cambió nada", () => expect(sesionVigente({ huella }, u)).toBe(true));
  it("se corta con otra contraseña", () => expect(sesionVigente({ huella }, { ...u, passwordHash: "hash-2" })).toBe(false));
  it("se corta con otro rol", () => expect(sesionVigente({ huella }, { ...u, role: "ADMIN" })).toBe(false));
  it("no echa a quien ya había ingresado antes de este cambio", () => expect(sesionVigente({}, u)).toBe(true));
});
