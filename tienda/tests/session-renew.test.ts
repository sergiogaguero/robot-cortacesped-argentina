import { describe, expect, it } from "vitest";
import { shouldRenewSession, signSession, verifySession } from "@/lib/session-token";

const DIA = 86400;

describe("renovación de la sesión del panel", () => {
  it("no renueva antes de un día", () => expect(shouldRenewSession(0, 0.5 * DIA)).toBe(false));
  it("renueva a partir de un día", () => expect(shouldRenewSession(0, 1 * DIA)).toBe(true));
  it("la sesión verificada informa cuándo se firmó", async () => {
    process.env.AUTH_SECRET = "x".repeat(32);
    const antes = Math.floor(Date.now() / 1000);
    const s = await verifySession(await signSession({ sub: "u1", role: "SELLER", name: "Ana", email: "a@b.c" }));
    expect(s).toMatchObject({ sub: "u1", role: "SELLER", name: "Ana", email: "a@b.c" });
    expect(s!.issuedAt).toBeGreaterThanOrEqual(antes);
  });
});
