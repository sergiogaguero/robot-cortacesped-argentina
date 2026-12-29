import { createHash } from "node:crypto";

/** Resumen de la contraseña (ya cifrada) y el rol. Va en la sesión: si alguno cambia, las sesiones abiertas dejan de valer. */
export function huellaSesion(u: { role: string; passwordHash: string }): string {
  return createHash("sha256").update(`${u.role}:${u.passwordHash}`).digest("base64url").slice(0, 22);
}

/** Las sesiones firmadas antes de que existiera la huella siguen valiendo hasta que vencen (no se renuevan). */
export function sesionVigente(s: { huella?: string }, u: { role: string; passwordHash: string }): boolean {
  return !s.huella || s.huella === huellaSesion(u);
}
