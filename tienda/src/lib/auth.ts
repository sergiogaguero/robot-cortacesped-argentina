import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { huellaSesion, sesionVigente } from "./session-fingerprint";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
  verifySession,
  type SessionRole,
} from "./session-token";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function startSession(user: { id: string; role: SessionRole; name: string; email: string; passwordHash: string }) {
  const token = await signSession({ sub: user.id, role: user.role, name: user.name, email: user.email, huella: huellaSesion(user) });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, sessionCookieOptions());
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Usuario logueado (validado contra la base: si se desactiva o cambia su contraseña o su rol, pierde el acceso al instante). */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const session = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, name: true, role: true, active: true, phone: true, mustChangePassword: true, colorMode: true, isPartner: true, partnerShare: true, passwordHash: true },
  });
  if (!user || !user.active || !sesionVigente(session, user)) return null;
  const { passwordHash: _, ...rest } = user;
  return rest;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Corta el request si el usuario no tiene alguno de los roles. Usar en páginas y server actions. */
export async function requireRole(roles: SessionRole[], loginPath = "/ingresar"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(loginPath);
  if (!roles.includes(user.role)) redirect("/");
  // Contraseña inicial o restablecida: primero tiene que elegir una nueva
  if (user.mustChangePassword && user.role !== "CUSTOMER") redirect("/cambiar-clave");
  return user;
}

/** Para rutas de API del panel: devuelve null en lugar de redirigir. */
export async function getStaffUser(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && user.role !== "CUSTOMER" && !user.mustChangePassword ? user : null;
}

export const requireStaff = () => requireRole(["ADMIN", "SELLER"]);
export const requireAdmin = () => requireRole(["ADMIN"]);

/** Solo socios (ven la caja). Cualquier otro usuario del equipo vuelve al panel. */
export async function requirePartner(): Promise<CurrentUser> {
  const user = await requireStaff();
  if (!user.isPartner) redirect("/panel/hoy");
  return user;
}
