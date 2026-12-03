/** Firma y verificación del token de sesión. Sin dependencias de Node: se usa también en el middleware (edge). */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "rc_session";
export const SESSION_DAYS = 14;

export type SessionRole = "ADMIN" | "SELLER" | "CUSTOMER";
export type SessionPayload = { sub: string; role: SessionRole; name: string; email: string };

function key(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET falta o tiene menos de 32 caracteres");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, name: payload.name, email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.role !== "string") return null;
    return {
      sub: payload.sub,
      role: payload.role as SessionRole,
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
    };
  } catch {
    return null;
  }
}

/** Roles con acceso al panel de ventas y al de administración. */
export const PANEL_ROLES: SessionRole[] = ["ADMIN", "SELLER"];
export const ADMIN_ROLES: SessionRole[] = ["ADMIN"];
