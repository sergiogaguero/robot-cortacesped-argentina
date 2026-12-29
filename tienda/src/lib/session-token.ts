/** Firma y verificación del token de sesión. Sin dependencias de Node: se usa también en el middleware (edge). */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "rc_session";
export const SESSION_DAYS = 14;

export type SessionRole = "ADMIN" | "SELLER" | "CUSTOMER";
export type SessionPayload = { sub: string; role: SessionRole; name: string; email: string; /** Ver session-fingerprint.ts */ huella?: string };
/** Sesión leída de la cookie, con la fecha de firma (segundos). */
export type VerifiedSession = SessionPayload & { issuedAt: number };

/** La sesión del panel se vuelve a firmar como mucho una vez por día de uso. */
const RENEW_AFTER_SEC = 24 * 60 * 60;

export function shouldRenewSession(issuedAtSec: number, nowSec: number): boolean {
  return nowSec - issuedAtSec >= RENEW_AFTER_SEC;
}

/**
 * El equipo no tiene que volver a ingresar mientras use el panel (si no, un aviso del celular abriría el login).
 * Solo al abrir una página: una precarga en curso podría pisar una salida.
 */
export function debeRenovar(s: VerifiedSession, req: { method: string; dest: string | null }, nowSec: number): boolean {
  return s.role !== "CUSTOMER" && Boolean(s.huella) && req.method === "GET" && req.dest === "document" && shouldRenewSession(s.issuedAt, nowSec);
}

/** Opciones de la cookie de sesión (ingreso y renovación usan las mismas). */
export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
});

function key(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET falta o tiene menos de 32 caracteres");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, name: payload.name, email: payload.email, huella: payload.huella })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<VerifiedSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.role !== "string") return null;
    return {
      sub: payload.sub,
      role: payload.role as SessionRole,
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
      huella: typeof payload.huella === "string" ? payload.huella : undefined,
      issuedAt: payload.iat ?? 0,
    };
  } catch {
    return null;
  }
}

/** Roles con acceso al panel de ventas y al de administración. */
export const PANEL_ROLES: SessionRole[] = ["ADMIN", "SELLER"];
export const ADMIN_ROLES: SessionRole[] = ["ADMIN"];
