/** Utilidades para leer FormData en las server actions del admin. */
import type { ZodError } from "zod";

/** Resultado de una server action usada con <ActionForm>. `at` cambia en cada respuesta. */
export type ActionState = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;

export const ok = (message = "Cambios guardados"): ActionState => ({ ok: true, message, at: Date.now() });
export const fail = (error: string): ActionState => ({ ok: false, error, at: Date.now() });

/** Texto recortado ("" si no vino). */
export function text(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
}

/** Texto o null si está vacío. */
export function optText(fd: FormData, name: string): string | null {
  return text(fd, name) || null;
}

/** Checkbox: marcado = "on" (o cualquier valor presente). */
export function checked(fd: FormData, name: string): boolean {
  const v = fd.get(name);
  return v != null && v !== "" && v !== "false" && v !== "off";
}

/** Número (acepta coma decimal). Vacío → undefined; inválido → NaN para que zod lo rechace. */
export function num(fd: FormData, name: string): number | undefined {
  const raw = text(fd, name).replace(/\s/g, "");
  if (!raw) return undefined;
  // "1.234,5" → 1234.5 ; "1234.5" → 1234.5
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  return Number(normalized);
}

/** Número o null si está vacío. */
export function optNum(fd: FormData, name: string): number | null | undefined {
  const v = num(fd, name);
  return v === undefined ? null : v;
}

/** Lista separada por comas, punto y coma o saltos de línea. */
export function list(fd: FormData, name: string): string[] {
  return text(fd, name)
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Primer error de zod en castellano, con la etiqueta del campo si la conocemos. */
export function zodMessage(err: ZodError, labels: Record<string, string> = {}): string {
  const issue = err.issues[0];
  if (!issue) return "Datos inválidos";
  const path = issue.path.join(".");
  const label = labels[path] ?? labels[String(issue.path[issue.path.length - 1] ?? "")] ?? path;
  let msg = issue.message;
  // Mensajes por defecto de zod (en inglés) → castellano
  if (issue.code === "invalid_type") msg = issue.received === "nan" ? "tiene que ser un número" : "es obligatorio o tiene un formato inválido";
  else if (issue.code === "too_small") msg = issue.type === "string" ? `debe tener al menos ${issue.minimum} caracteres` : issue.type === "array" ? "elegí al menos una opción" : `debe ser como mínimo ${issue.minimum}`;
  else if (issue.code === "too_big") msg = issue.type === "string" ? `debe tener como máximo ${issue.maximum} caracteres` : `debe ser como máximo ${issue.maximum}`;
  else if (issue.code === "invalid_string" && issue.validation === "email") msg = "no es un email válido";
  else if (issue.code === "invalid_enum_value") msg = "tiene un valor no permitido";
  return label ? `${label}: ${msg}` : msg;
}
